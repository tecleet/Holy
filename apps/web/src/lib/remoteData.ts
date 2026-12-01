const DEFAULT_REMOTE_DATA_BASE = 'https://holy.web.app';

interface CapacitorLike {
  isNativePlatform?: () => boolean;
}

/**
 * Returns true when running inside a native Capacitor WebView shell.
 */
export function isCapacitorNative(): boolean {
  const cap = (globalThis as { Capacitor?: CapacitorLike }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

/**
 * Resolves the configured remote Firebase Hosting origin for on-demand corpus fetches
 * when the Capacitor starter bundle does not include a book or search shard locally.
 */
export function getRemoteDataBase(): string {
  const configured = import.meta.env.VITE_REMOTE_DATA_BASE as string | undefined;
  const raw = configured && configured.trim().length > 0 ? configured.trim() : DEFAULT_REMOTE_DATA_BASE;
  return raw.replace(/\/+$/, '');
}

/**
 * Fetches `/data/v1/<relativePath>` (or non-JSON root media such as `/audio/begena.mp3`)
 * locally first, falling back on 404 (or HTML SPA fallback for JSON) inside native Capacitor
 * to `VITE_REMOTE_DATA_BASE`.
 */
export async function fetchDataWithFallback(
  relativePath: string,
  options?: RequestInit & { nativeFallback?: boolean; cacheBustVersion?: string }
): Promise<Response> {
  const clean = relativePath.replace(/^\/+/, '');
  const isRootMedia = clean.startsWith('audio/') && !clean.endsWith('.json');
  const baseAssetPath =
    clean.startsWith('data/v1/') || isRootMedia ? `/${clean}` : `/data/v1/${clean}`;

  const { nativeFallback, cacheBustVersion, ...fetchInit } = options ?? {};
  const assetPath =
    cacheBustVersion && !isRootMedia
      ? `${baseAssetPath}?v=${encodeURIComponent(cacheBustVersion)}`
      : baseAssetPath;
  const shouldFallback = nativeFallback ?? isCapacitorNative();
  const expectsJson = baseAssetPath.endsWith('.json');

  try {
    const localRes = await fetch(assetPath, fetchInit);
    const localHtml =
      expectsJson && (localRes.headers.get('content-type') ?? '').toLowerCase().includes('text/html');
    if (localRes.ok && !localHtml) {
      return localRes;
    }
    if ((localRes.status === 404 || localHtml) && shouldFallback) {
      return await fetch(`${getRemoteDataBase()}${assetPath}`, {
        ...fetchInit,
        mode: 'cors'
      });
    }
    return localRes;
  } catch (err) {
    if (shouldFallback && !(err instanceof DOMException && err.name === 'AbortError')) {
      return await fetch(`${getRemoteDataBase()}${assetPath}`, {
        ...fetchInit,
        mode: 'cors'
      });
    }
    throw err;
  }
}

/**
 * Parses a JSON Response while rejecting HTML SPA fallback responses (`200 text/html`)
 * so missing data routes never silently pass as valid JSON.
 */
export async function parseJsonResponseWithBytes<T>(
  res: Response,
  pathLabel: string
): Promise<{ data: T; byteCount: number }> {
  const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error(`Unexpected HTML response (expected JSON) for ${pathLabel}`);
  }
  const text = await res.text();
  if (text.trimStart().startsWith('<')) {
    throw new Error(`Unexpected HTML payload (expected JSON) for ${pathLabel}`);
  }
  const byteCount = new TextEncoder().encode(text).byteLength;
  return { data: JSON.parse(text) as T, byteCount };
}

export async function parseJsonResponse<T>(res: Response, pathLabel: string): Promise<T> {
  const { data } = await parseJsonResponseWithBytes<T>(res, pathLabel);
  return data;
}
