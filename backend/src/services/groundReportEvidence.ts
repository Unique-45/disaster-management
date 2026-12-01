import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { openEvidence, sealEvidence } from './exerciseEvidence.js';
import { ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const maximumBytes = 600_000;
const maximumPixels = 12_000_000;
export const maximumGroundRequestBytes = 4_032_000;
export const maximumPhotoBase64Length = 800_000;
export const evidenceHash = (content: Buffer) => createHash('sha256').update(content).digest('hex');

export const photoMetadata = {
  reportId: true, position: true, sourceFormat: true, sourceBytes: true, sourceWidth: true,
  sourceHeight: true, sourceSha256: true, derivativeSha256: true
} as const;

export async function validateGroundPhotos(encoded: string[]) {
  const sources = encoded.map((value, index) => {
    const bytes = Buffer.from(value, 'base64');
    if (bytes.length > maximumBytes || bytes.toString('base64') !== value) {
      throw photoError(index);
    }
    return bytes;
  });
  if (sources.reduce((total, bytes) => total + bytes.length, 0) > 3_000_000) {
    throw new ValidationError('The selected photographs exceed 3,000,000 bytes in total.');
  }
  const photos = [];
  for (const [index, bytes] of sources.entries()) {
    try {
      const decoder = sharp(bytes, { failOn: 'warning', limitInputPixels: maximumPixels });
      const { format, width, height, pages } = await decoder.metadata();
      if ((format !== 'jpeg' && format !== 'png') || !width || !height ||
          width * height > maximumPixels || (pages ?? 1) !== 1) {
        throw photoError(index);
      }
      const jpeg = await decoder.autoOrient().resize({
        width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true
      }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer();
      photos.push({
        originalBase64: encoded[index], position: index + 1, sourceFormat: format, sourceBytes: bytes.length,
        sourceWidth: width, sourceHeight: height, sourceSha256: evidenceHash(bytes),
        derivativeSha256: evidenceHash(jpeg), jpegBase64: jpeg.toString('base64')
      });
    } catch {
      throw photoError(index);
    }
  }
  return photos;
}

function photoError(index: number) {
  const message = 'Use a valid JPEG or PNG of at most 600,000 bytes and 12,000,000 decoded pixels.';
  return new ValidationError(`Photograph ${index + 1}: ${message}`, [
    { field: `imagesBase64.${index}`, message }
  ]);
}

function context(reportId: string, position: number, hash: string) {
  return `ground-photo/${reportId}/${position}/${hash}`;
}

export function protectGroundPhoto(reportId: string, photo: Awaited<ReturnType<typeof validateGroundPhotos>>[number]) {
  const { originalBase64, jpegBase64, ...metadata } = photo;
  return { ...metadata, sealedOriginal: sealEvidence(originalBase64,
    context(reportId, photo.position, 'original/' + photo.sourceSha256), 'ground'), sealedJpeg: sealEvidence(jpegBase64,
    context(reportId, photo.position, photo.derivativeSha256), 'ground') };
}

export function readGroundPhoto(photo: { reportId: string; position: number; derivativeSha256: string; sealedJpeg: Uint8Array }) {
  const jpegBase64 = openEvidence(photo.sealedJpeg,
    context(photo.reportId, photo.position, photo.derivativeSha256), 'ground');
  if (evidenceHash(Buffer.from(jpegBase64, 'base64')) !== photo.derivativeSha256) {
    throw new ServiceUnavailableError('Ground photograph integrity could not be verified.');
  }
  return jpegBase64;
}
