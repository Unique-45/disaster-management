import { createHash } from 'node:crypto';
import { request } from 'node:http';
import { isAbsolute } from 'node:path';
import { z } from 'zod';
import { ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const maximumBytes = 600 * 1024;
const maximumResultBytes = 128 * 1024;
const workerResult = z.object({
  parserVersion: z.string().regex(/^pypdf-\d+\.\d+\.\d+$/),
  quality: z.enum(['TEXT_EXTRACTED', 'PARTIAL_TEXT']),
  pages: z.array(z.string().max(32_000)).min(1).max(12)
}).strict().refine(value => {
  const length = value.pages.reduce((total, page) => total + Array.from(page).length, 0);
  return length > 0 && length <= 16_000;
});

export function decodeCasePdf(base64: string) {
  const data = Buffer.from(base64, 'base64');
  if (data.length > maximumBytes || data.toString('base64') !== base64 ||
      !/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(data.subarray(0, 10).toString('latin1'))) {
    throw new ValidationError('Choose a valid PDF of at most 600 KB.');
  }
  return data;
}

let inFlight = 0;

export async function extractCasePdf(data: Buffer) {
  const socketPath = process.env.RESQ_CASE_PDF_SOCKET ?? '';
  if (!isAbsolute(socketPath) || inFlight >= 2) throw new ServiceUnavailableError('PDF processing is temporarily unavailable.');
  inFlight++;
  try {
    const text = await new Promise<string>((resolve, reject) => {
      const req = request({
        socketPath, path: '/extract', method: 'POST', agent: false,
        signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/pdf', 'Content-Length': data.length }
      }, response => {
        if (response.statusCode !== 200) {
          response.resume();
          reject(response.statusCode === 422
            ? new ValidationError('Provide a readable, unencrypted PDF with selectable text and without interactive content.')
            : new ServiceUnavailableError('PDF processing is temporarily unavailable.'));
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        response.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > maximumResultBytes) {
            response.destroy(new Error('PDF response exceeded its limit.'));
          } else chunks.push(chunk);
        });
        response.on('error', reject);
        response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      });
      req.on('error', reject);
      req.end(data);
    });
    const parsed = workerResult.parse(JSON.parse(text));
    return { ...parsed, sourceSha256: createHash('sha256').update(data).digest('hex') };
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ServiceUnavailableError('PDF processing is temporarily unavailable.');
  } finally {
    inFlight--;
  }
}
