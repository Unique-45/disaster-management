const endpoints = {
  health: { path: '/v1/health', requestBytes: 0, responseBytes: 8 * 1024 },
  validation: { path: '/v1/validation', requestBytes: 24 * 1024, responseBytes: 24 * 1024 },
  priority: { path: '/v1/priority', requestBytes: 2048, responseBytes: 8192 },
  ground: { path: '/v1/ground-assessment', requestBytes: 8 * 1024 * 1024, responseBytes: 128 * 1024 },
  area: { path: '/v1/area-assessment', requestBytes: 512 * 1024, responseBytes: 128 * 1024 },
  sos: { path: '/v1/sos-model-preview', requestBytes: 128 * 1024, responseBytes: 24 * 1024 },
  routeExercise: { path: '/v1/route-exercise', requestBytes: 8192, responseBytes: 24 * 1024 },
  assignedRoute: { path: '/routes', requestBytes: 8192, responseBytes: 2 * 1024 * 1024 }
} as const;

export type ModelOperation = keyof typeof endpoints;
type Failure = 'UNAVAILABLE' | 'TIMEOUT' | 'INVALID_OUTPUT' | 'REJECTED';

export class PrivateModelTransportError extends Error {
  constructor(readonly reason: Failure) {
    super(reason);
  }
}

export async function invokePrivateModel(
  operation: ModelOperation,
  configuration: { base: string; key: string; timeoutMs: number },
  input?: unknown
): Promise<unknown> {
  const endpoint = endpoints[operation];
  const { base, key, timeoutMs } = configuration;
  let url: URL;
  try { url = new URL(base); }
  catch { throw new PrivateModelTransportError('UNAVAILABLE'); }
  if (!endpoint || url.username || url.password || url.search || url.hash || key.length < 32 ||
      !Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 10_000 ||
      !(url.protocol === 'https:' || url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    throw new PrivateModelTransportError('UNAVAILABLE');
  }
  const body = input === undefined ? undefined : JSON.stringify(input);
  if (endpoint.requestBytes === 0 ? body !== undefined : body === undefined || Buffer.byteLength(body) > endpoint.requestBytes) {
    throw new PrivateModelTransportError('REJECTED');
  }
  url.pathname = url.pathname.replace(/\/$/, '') + endpoint.path;
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body, signal, redirect: 'error'
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new PrivateModelTransportError(response.status >= 500 ? 'UNAVAILABLE' : 'REJECTED');
    }
    const reader = response.body?.getReader();
    if (!reader) throw new PrivateModelTransportError('INVALID_OUTPUT');
    const chunks: Buffer[] = [];
    let bytes = 0;
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > endpoint.responseBytes) {
          await reader.cancel();
          throw new PrivateModelTransportError('INVALID_OUTPUT');
        }
        chunks.push(Buffer.from(chunk.value));
      }
    } finally {
      reader.releaseLock();
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw new PrivateModelTransportError('INVALID_OUTPUT'); }
  } catch (error) {
    if (error instanceof PrivateModelTransportError) throw error;
    throw new PrivateModelTransportError(signal.aborted ? 'TIMEOUT' : 'UNAVAILABLE');
  }
}
