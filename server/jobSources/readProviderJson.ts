export const PROVIDER_MAX_BYTES = 5 * 1024 * 1024;
export const PROVIDER_TIMEOUT_MS = 15_000;
export class ProviderResponseTooLarge extends Error {
  constructor() { super('Provider response exceeds limit'); this.name = 'ProviderResponseTooLarge'; }
}

export function createProviderSignal(caller?: AbortSignal, timeoutMs = PROVIDER_TIMEOUT_MS): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return caller ? AbortSignal.any([caller, timeout]) : timeout;
}

/** Count decoded bytes while streaming. Cancellation never waits for a stalled peer. */
export async function readProviderJson(response: Response, signal: AbortSignal, limit = PROVIDER_MAX_BYTES): Promise<any> {
  if (!Number.isSafeInteger(limit) || limit <= 0) throw new TypeError('Invalid response limit');
  signal.throwIfAborted();
  const declared = response.headers.get('content-length');
  if (declared && /^\d+$/.test(declared) && Number(declared) > limit) {
    void response.body?.cancel().catch(() => {});
    throw new ProviderResponseTooLarge();
  }
  if (!response.body) return JSON.parse('');
  const reader = response.body.getReader();
  const read = () => new Promise<ReadableStreamReadResult<Uint8Array>>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) {
      signal.removeEventListener('abort', onAbort);
      reject(signal.reason);
      return;
    }
    reader.read().then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
  // Fixed-size storage avoids unbounded per-chunk array overhead.
  const bytes = Buffer.allocUnsafe(limit);
  let total = 0;
  try {
    while (true) {
      const { value, done } = await read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) throw new ProviderResponseTooLarge();
      bytes.set(value, total - value.byteLength);
    }
    signal.throwIfAborted();
    return JSON.parse(bytes.subarray(0, total).toString('utf8'));
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
