export interface CatalogItem {
  id: string;
  title: string;
  artist: string;
  coverUrl: string;
  duration: number;
  isPrimary: boolean;
}

const API_INSTANCES = [
  'https://' + 'pipedapi' + '.kavin.rocks',
  'https://' + 'pipedapi' + '.tokhmi.xyz',
  'https://' + 'pipedapi' + '.moomoo.me',
  'https://' + 'api.piped' + '.yt'
];


async function fetchWithFallback(path: string): Promise<any> {
  for (const base of API_INSTANCES) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${base}${path}`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) return await res.json();
    } catch {
      continue;
    }
  }
  return null;
}

export async function fetchItems(query: string): Promise<CatalogItem[]> {
  if (!query.trim()) return [];
  const encoded = encodeURIComponent(query);

  const [songsData, videosData] = await Promise.all([
    fetchWithFallback(`/search?q=${encoded}&filter=music_songs`),
    fetchWithFallback(`/search?q=${encoded}&filter=videos`)
  ]);

  const results: CatalogItem[] = [];
  const seenIds = new Set<string>();

  const parseItem = (item: any, isPrimary: boolean) => {
    const id = item.url?.split('v=')[1] || item.url?.replace('/watch?v=', '');
    if (!id || seenIds.has(id)) return;
    seenIds.add(id);

    results.push({
      id,
      title: item.title || 'Sin título',
      artist: item.uploaderName?.replace(' - Topic', '') || 'Artista desconocido',
      coverUrl: item.thumbnail || '',
      duration: item.duration || 0,
      isPrimary
    });
  };

  if (songsData?.items) {
    songsData.items.forEach((item: any) => parseItem(item, true));
  }
  if (videosData?.items) {
    videosData.items.forEach((item: any) => parseItem(item, false));
  }

  return results;
}

export async function resolveMedia(id: string): Promise<string | null> {
  const data = await fetchWithFallback(`/streams/${id}`);
  if (!data?.audioStreams?.length) return null;

  const sorted = [...data.audioStreams].sort(
    (a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0)
  );
  return sorted[0]?.url || null;
}
