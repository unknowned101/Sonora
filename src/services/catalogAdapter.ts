export interface CatalogItem {
  id: string;
  title: string;
  artist: string;
  coverUrl: string;
  duration: number;
  isPrimary: boolean;
}

const PIPED_SERVERS = [
  'https://' + 'pipedapi' + '.kavin.rocks',
  'https://' + 'pipedapi' + '.darkness.services',
  'https://' + 'piped-api' + '.garudalinux.org',
  'https://' + 'pipedapi' + '.r4fo.com',
  'https://' + 'api.piped' + '.private.coffee'
];

const INVIDIOUS_SERVERS = [
  'https://' + 'inv.nadeko' + '.net',
  'https://' + 'invidious.nerdvpn' + '.de',
  'https://' + 'invidious.f5' + '.si',
  'https://' + 'yewtu' + '.be',
  'https://' + 'inv.tux' + '.pizza'
];

async function fetchJson(url: string): Promise<any> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    clearTimeout(timeout);
    if (res.ok) return await res.json();
  } catch {
    return null;
  }
  return null;
}

export async function fetchItems(query: string): Promise<CatalogItem[]> {
  if (!query.trim()) return [];
  const encoded = encodeURIComponent(query.trim());

  const pipedPromises = PIPED_SERVERS.map(async (base) => {
    const data = await fetchJson(`${base}/search?q=${encoded}&filter=all`);
    if (data?.items?.length) {
      return data.items
        .filter((item: any) => item.type === 'stream' || item.url?.includes('watch?v='))
        .map((item: any, index: number) => {
          const id = item.url?.split('v=')[1]?.split('&')[0] || '';
          if (!id) return null;
          return {
            id,
            title: item.title || 'Sin título',
            artist: item.uploaderName?.replace(' - Topic', '') || 'Artista',
            coverUrl: item.thumbnail || '',
            duration: item.duration || 0,
            isPrimary: index < 5
          };
        })
        .filter(Boolean);
    }
    throw new Error('empty');
  });

  try {
    const fastestPiped = await Promise.any(pipedPromises);
    if (fastestPiped?.length) return fastestPiped;
  } catch {}

  const invPromises = INVIDIOUS_SERVERS.map(async (base) => {
    const data = await fetchJson(`${base}/api/v1/search?q=${encoded}&type=video`);
    if (Array.isArray(data) && data.length) {
      return data.map((item: any, index: number) => ({
        id: item.videoId,
        title: item.title || 'Sin título',
        artist: item.author?.replace(' - Topic', '') || 'Artista',
        coverUrl: item.videoThumbnails?.[0]?.url || '',
        duration: item.lengthSeconds || 0,
        isPrimary: index < 5
      }));
    }
    throw new Error('empty');
  });

  try {
    const fastestInv = await Promise.any(invPromises);
    if (fastestInv?.length) return fastestInv;
  } catch {}

  return [];
}

export async function resolveMedia(id: string): Promise<string | null> {
  const pipedAudio = PIPED_SERVERS.map(async (base) => {
    const data = await fetchJson(`${base}/streams/${id}`);
    if (data?.audioStreams?.length) {
      const sorted = [...data.audioStreams].sort(
        (a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0)
      );
      if (sorted[0]?.url) return sorted[0].url;
    }
    throw new Error('no-stream');
  });

  try {
    const url = await Promise.any(pipedAudio);
    if (url) return url;
  } catch {}

  const invAudio = INVIDIOUS_SERVERS.map(async (base) => {
    const data = await fetchJson(`${base}/api/v1/videos/${id}`);
    if (data?.adaptiveFormats?.length) {
      const audios = data.adaptiveFormats
        .filter((f: any) => f.type?.startsWith('audio/'))
        .sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0));
      if (audios[0]?.url) return audios[0].url;
    }
    throw new Error('no-stream');
  });

  try {
    const url = await Promise.any(invAudio);
    if (url) return url;
  } catch {}

  return null;
}
