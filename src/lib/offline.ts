export interface PwaManifestData {
  buildId: string;
  shellAssets: string[];
  grades: Record<
    string,
    {
      pages: string[];
      audio: string[];
    }
  >;
}

export const OFFLINE_CACHE_NAME = 'hcc-offline-packs-v1';

export async function fetchPwaManifestData(): Promise<PwaManifestData> {
  const res = await fetch('/pwa-manifest-data.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('Không tải được danh sách gói offline.');
  return (await res.json()) as PwaManifestData;
}

export async function getCachedCount(urls: string[]): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  const cache = await caches.open(OFFLINE_CACHE_NAME);
  let count = 0;
  for (const url of urls) {
    const match = await cache.match(url);
    if (match) count++;
  }
  return count;
}

export async function downloadOfflineUrls(
  urls: string[],
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal
): Promise<{ ok: number; failed: number }> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    throw new Error('Trình duyệt không hỗ trợ Cache Storage.');
  }
  const cache = await caches.open(OFFLINE_CACHE_NAME);
  let done = 0;
  let ok = 0;
  let failed = 0;
  const total = urls.length;
  const concurrency = 6;

  let index = 0;
  async function worker() {
    while (index < total) {
      if (signal?.aborted) return;
      const current = urls[index++];
      const isImmutable = current.startsWith('/audio/') || current.startsWith('/_astro/');
      try {
        const existing = isImmutable ? await cache.match(current) : undefined;
        if (existing) {
          ok++;
        } else {
          const res = await fetch(current, {
            signal,
            cache: isImmutable ? 'default' : 'no-cache',
          });
          if (res.ok) {
            await cache.put(current, res);
            ok++;
          } else {
            failed++;
          }
        }
      } catch {
        failed++;
      } finally {
        done++;
        onProgress?.(done, total);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));
  return { ok, failed };
}

export async function clearOfflinePack(urls?: string[]): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  if (!urls) {
    await caches.delete(OFFLINE_CACHE_NAME);
    return;
  }
  const cache = await caches.open(OFFLINE_CACHE_NAME);
  await Promise.all(urls.map((u) => cache.delete(u)));
}
