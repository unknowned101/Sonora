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
  'https://' + 'api.piped' + '.private.coffee'
];

const INVIDIOUS_SERVERS = [
  'https://' + 'inv.nadeko' + '.net',
  'https://' + 'invidious.nerdvpn' + '.de',
  'https://' + 'yewtu' + '.be'
];

const AUDIO_BRIDGES = [
  'https://' + 'api.cobalt' + '.tools',
  'https://' + 'cobalt' + '.api.timelessnesses.me'
];

async function fetchJson(url: string, options?: RequestInit): Promise<any> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options?.headers || {})
      }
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

  for (const base of PIPED_SERVERS) {
    const data = await fetchJson(`${base}/search?q=${encoded}&filter=all`);
    if (data?.items?.length) {
      const list = data.items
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
      if (list.length) return list;
    }
  }

  for (const base of INVIDIOUS_SERVERS) {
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
  }

  return [];
}

export async function resolveMedia(id: string): Promise<string | null> {
  const ytUrl = 'https://' + 'youtu.be/' + id;

  for (const bridge of AUDIO_BRIDGES) {
    const data = await fetchJson(`${bridge}/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        url: ytUrl,
        downloadMode: 'audio',
        audioFormat: 'mp3'
      })
    });
    if (data?.url) return data.url;
  }

  for (const base of INVIDIOUS_SERVERS) {
    const data = await fetchJson(`${base}/api/v1/videos/${id}?local=true`);
    if (data?.adaptiveFormats?.length) {
      const m4a = data.adaptiveFormats.find((f: any) => f.type?.includes('audio/mp4'));
      if (m4a?.url) {
        return m4a.url.startsWith('/') ? `${base}${m4a.url}` : m4a.url;
      }
    }
  }

  return null;
}
