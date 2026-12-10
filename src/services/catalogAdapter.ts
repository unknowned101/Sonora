import {Capacitor,CapacitorHttp} from '@capacitor/core';

export interface CatalogItem {
  id: string;
  title: string;
  artist: string;
  coverUrl: string;
  duration: number;
  isPrimary: boolean;
  audioUrl?: string;
}

// JioSaavn's public wrapper returns direct, static CDN links (aac.saavncdn.com).
// Those links are HTTPS, support Range requests and send CORS headers, so they
// play natively in Android WebView without proxying or IP-bound tokens.
const JIOSAAVN_APIS = [
  'https://jiosavan-api-with-playlist.vercel.app',
  'https://saavn.dev'
];

// YouTube extraction is only a fallback: public instances are unstable, but
// Piped and Invidious both expose CORS-enabled JSON APIs.
const PIPED_APIS = [
  'https://pipedapi.ducks.party',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.private.coffee',
  'https://pipedapi.minionflo.net',
  'https://pipedapi.ngn.tf',
  'https://pipedapi.codespace.cz'
];

const INVIDIOUS_APIS = [
  'https://yt.chocolatemoo53.com',
  'https://invidious.nerdvpn.de',
  'https://inv.nadeko.net'
];

const TIMEOUT = 9000;
const cache = new Map<string,{url:string;at:number}>();
const CACHE_TTL = 5 * 60 * 1000;

// Search results come from YouTube, but YouTube extraction is fragile on
// mobile (public Piped/Invidious instances return 403). Remember the
// title/artist for every YouTube result so resolveMedia() can match a direct
// JioSaavn stream (stable CDN URL) before falling back to YouTube extraction.
const ytMeta = new Map<string,{title:string;artist:string}>();

const isNative = () => {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
};

function parseData(data: unknown): any {
  if (typeof data === 'string') {
    try { return JSON.parse(data); } catch { return null; }
  }
  return data;
}

// On Android, CapacitorHttp performs the request in native code, bypassing
// WebView CORS and mixed-content restrictions. On the web build it falls back
// to the regular fetch API.
async function requestJson(url: string, timeout = TIMEOUT): Promise<any> {
  let nativeError: unknown = null;
  if (isNative()) {
    try {
      const res = await CapacitorHttp.request({
        url,
        method: 'GET',
        headers: {Accept: 'application/json'},
        responseType: 'json',
        connectTimeout: timeout,
        readTimeout: timeout
      });
      if (res.status >= 200 && res.status < 300) {
        const data = parseData(res.data);
        if (data) return data;
      }
      nativeError = new Error(`HTTP ${res.status}`);
    } catch (error) {
      nativeError = error;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {signal: controller.signal, headers: {Accept: 'application/json'}});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (error) {
    if (nativeError) throw nativeError;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url: string, timeout = TIMEOUT): Promise<any> {
  try { return await requestJson(url, timeout); } catch { return null; }
}

// Resolve the first URL that answers correctly, in parallel, instead of
// waiting for every dead public instance one by one.
async function firstSuccess<T>(tasks: (() => Promise<T>)[]): Promise<T | null> {
  if (!tasks.length) return null;
  try { return await Promise.any(tasks.map(task => task())); } catch { return null; }
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

const clean = (value: unknown) => decodeEntities(String(value || '')).trim();

function secureUrl(value: unknown): string {
  const url = String(value || '').trim();
  if (!url) return '';
  if (url.startsWith('//')) return 'https:' + url;
  return url.replace(/^http:\/\//i, 'https://');
}

function qualityScore(label: unknown): number {
  const match = String(label || '').match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

function bestUrl(value: unknown): string {
  if (Array.isArray(value)) {
    const list = value
      .map(entry => ({quality: qualityScore(entry?.quality), url: secureUrl(entry?.url || entry?.link)}))
      .filter(entry => entry.url);
    list.sort((a, b) => b.quality - a.quality);
    return list[0]?.url || '';
  }
  return secureUrl(value);
}

function bestCover(song: any): string {
  const image = song?.image ?? song?.images;
  if (Array.isArray(image)) {
    const list = image
      .map(entry => ({quality: qualityScore(entry?.quality), url: secureUrl(entry?.url || entry?.link)}))
      .filter(entry => entry.url);
    list.sort((a, b) => b.quality - a.quality);
    return list[0]?.url || '';
  }
  const url = secureUrl(image || song?.coverUrl || '');
  return url.replace(/\/(50x50|150x150)\//, '/500x500/');
}

function artistOf(song: any): string {
  const primary = song?.artists?.primary;
  if (Array.isArray(primary) && primary.length) {
    return primary.map((artist: any) => clean(artist?.name)).filter(Boolean).join(', ');
  }
  if (typeof song?.primaryArtists === 'string') return clean(song.primaryArtists);
  if (Array.isArray(song?.primaryArtists)) {
    return song.primaryArtists.map((artist: any) => clean(artist?.name)).filter(Boolean).join(', ');
  }
  if (typeof song?.artist === 'string') return clean(song.artist);
  if (typeof song?.subtitle === 'string') return clean(song.subtitle);
  return 'Artista';
}

function audioOf(song: any): string {
  return bestUrl(song?.downloadUrl ?? song?.downloadUrls ?? song?.media_url ?? song?.mediaUrl);
}

function toCatalogItem(song: any, index: number): CatalogItem | null {
  const id = clean(song?.id);
  if (!id) return null;
  return {
    id: 'saavn:' + id,
    title: clean(song?.name ?? song?.title) || 'Sin título',
    artist: artistOf(song).replace(/\s*-\s*Topic$/i, '') || 'Artista',
    coverUrl: bestCover(song),
    duration: Number(song?.duration) || 0,
    isPrimary: index < 5,
    audioUrl: audioOf(song)
  };
}

async function searchJiosaavn(query: string): Promise<CatalogItem[]> {
  for (const base of JIOSAAVN_APIS) {
    const data = await fetchJson(`${base}/api/search/songs?query=${encodeURIComponent(query)}&page=1&limit=30`);
    const songs = data?.data?.results ?? data?.data?.songs ?? data?.results ?? (Array.isArray(data) ? data : []);
    if (!Array.isArray(songs) || !songs.length) continue;
    const list = songs
      .map((song: any, index: number) => toCatalogItem(song, index))
      .filter((item: CatalogItem | null): item is CatalogItem => !!item && !!item.audioUrl);
    if (list.length) return list;
  }
  return [];
}

function norm(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokens(value: unknown): Set<string> {
  return new Set(norm(value).split(' ').filter(word => word.length > 2));
}

function overlap(a: Set<string>, b: Set<string>): number {
  let count = 0;
  a.forEach(word => { if (b.has(word)) count++; });
  return count;
}

// Match a YouTube search result to a direct JioSaavn stream. JioSaavn links
// are static, CORS-enabled and Range-capable, so they play reliably in
// Android WebView even when public YouTube extractors are rate limited.
// Prefer the candidate whose title/artist best matches the YouTube result.
async function resolveJiosaavnMatch(title: string, artist: string): Promise<CatalogItem | null> {
  const list = await searchJiosaavn(`${title} ${artist}`.trim());
  if (!list.length) return null;
  const titleTokens = tokens(title);
  const artistTokens = tokens(artist);
  let best: CatalogItem | null = null;
  let bestScore = -1;
  for (const item of list) {
    const titleHit = overlap(titleTokens, tokens(item.title));
    if (!titleHit) continue;
    const score = titleHit * 3 + overlap(artistTokens, tokens(item.artist)) * 2;
    if (score > bestScore) { bestScore = score; best = item; }
  }
  return best;
}

// YouTube thumbnails from Piped/Invidious default to hqdefault (480x360).
// Ask for the highest-resolution frame instead so the large player looks sharp.
function hdThumb(url: string, videoId: string): string {
  const id = videoId || youtubeId(url);
  return id ? `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` : url;
}

// Resolve a direct audio URL for every search result up front. This is what
// lets Android start playback synchronously inside the tap gesture; resolving
// after an await can be blocked by the WebView autoplay policy.
async function enrichAudio(items: CatalogItem[]): Promise<CatalogItem[]> {
  const out = items.map(item => ({...item}));
  let next = 0;
  const worker = async () => {
    while (next < out.length) {
      const item = out[next++];
      try {
        const match = await resolveJiosaavnMatch(item.title, item.artist);
        if (match?.audioUrl) item.audioUrl = match.audioUrl;
        if (match?.coverUrl) item.coverUrl = match.coverUrl;
      } catch {}
    }
  };
  await Promise.all(Array.from({length: out.length}, worker));
  return out;
}

function youtubeId(url: unknown): string {
  const value = String(url || '');
  const match = value.match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : '';
}

async function searchPiped(query: string): Promise<CatalogItem[]> {
  const result = await firstSuccess(PIPED_APIS.map(base => async () => {
    const data = await requestJson(`${base}/search?q=${encodeURIComponent(query)}&filter=music_songs`);
    const items = Array.isArray(data?.items) ? data.items : [];
    const list = items
      .filter((item: any) => item.type === 'stream' || item.url?.includes('watch?v='))
      .map((item: any, index: number) => {
        const id = youtubeId(item.url) || clean(item.url).split('v=')[1]?.split('&')[0] || '';
        if (!id) return null;
        const title = clean(item.title) || 'Sin título';
        const artist = clean(item.uploaderName).replace(/ - Topic$/i, '') || 'Artista';
        ytMeta.set('yt:' + id, {title, artist});
        return {
          id: 'yt:' + id,
          title,
          artist,
          coverUrl: hdThumb(secureUrl(item.thumbnail), id),
          duration: Number(item.duration) || 0,
          isPrimary: index < 5
        } as CatalogItem;
      })
      .filter((item: CatalogItem | null): item is CatalogItem => !!item);
    if (!list.length) throw new Error('Piped sin resultados');
    return list;
  }));
  if (result?.length) return result;

  const invidious = await firstSuccess(INVIDIOUS_APIS.map(base => async () => {
    const data = await requestJson(`${base}/api/v1/search?q=${encodeURIComponent(query)}&type=video`);
    const items = Array.isArray(data) ? data : [];
    const list = items
      .filter((item: any) => item.videoId)
      .map((item: any, index: number) => {
        const title = clean(item.title) || 'Sin título';
        const artist = clean(item.author).replace(/ - Topic$/i, '') || 'Artista';
        ytMeta.set('yt:' + item.videoId, {title, artist});
        return {
          id: 'yt:' + item.videoId,
          title,
          artist,
          coverUrl: hdThumb(secureUrl(item.videoThumbnails?.[0]?.url), item.videoId),
          duration: Number(item.lengthSeconds) || 0,
          isPrimary: index < 5
        } as CatalogItem;
      });
    if (!list.length) throw new Error('Invidious sin resultados');
    return list;
  }));
  return invidious || [];
}

const searchCache = new Map<string,{items:CatalogItem[];at:number}>();
const SEARCH_TTL = 3 * 60 * 1000;

export async function fetchItems(query: string): Promise<CatalogItem[]> {
  if (!query.trim()) return [];
  const q = query.trim();
  const key = q.toLowerCase();
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.at < SEARCH_TTL) return hit.items;

  // The catalog is YouTube-only: Piped + Invidious index the full YouTube
  // library, including Argentine and international artists that JioSaavn
  // does not carry ("Super Quinteto", "Luck Ra", "Hola Perdida", etc.).
  // Audio is resolved up front so a tap can start it synchronously.
  const items = await enrichAudio(await searchPiped(q));
  searchCache.set(key, {items, at: Date.now()});
  return items;
}

async function resolveJiosaavn(id: string): Promise<string | null> {
  return firstSuccess(JIOSAAVN_APIS.map(base => async () => {
    const data = await requestJson(`${base}/api/songs/${encodeURIComponent(id)}`);
    const payload = data?.data ?? data;
    const song = Array.isArray(payload) ? payload[0] : payload;
    const url = audioOf(song);
    if (!url) throw new Error('JioSaavn sin audio');
    return url;
  }));
}

async function resolvePiped(id: string): Promise<string | null> {
  return firstSuccess(PIPED_APIS.map(base => async () => {
    const data = await requestJson(`${base}/streams/${encodeURIComponent(id)}`, 12000);
    const audio = Array.isArray(data?.audioStreams) ? data.audioStreams : [];
    const videos = Array.isArray(data?.videoStreams) ? data.videoStreams : [];

    const candidates = [
      ...audio.filter((stream: any) => stream?.url),
      // Some Piped instances have YouTube audio-only extraction blocked but
      // still proxy itag 18, which contains both audio and video. It can be
      // played through an <audio> element.
      ...videos.filter((stream: any) => Number(stream?.itag) === 18 && stream?.url)
    ];
    if (!candidates.length) throw new Error('Piped sin audio');

    candidates.sort((a: any, b: any) => {
      const score = (stream: any) => {
        const mime = String(stream?.mimeType || '');
        return (mime.includes('audio/mp4') || mime.includes('audio/aac') ? 1e9 : 0) + (Number(stream?.bitrate) || 0);
      };
      return score(b) - score(a);
    });

    const url = secureUrl(candidates[0]?.url);
    if (!url) throw new Error('Piped sin URL');
    return url;
  }));
}

async function resolveInvidious(id: string): Promise<string | null> {
  return firstSuccess(INVIDIOUS_APIS.map(base => async () => {
    const data = await requestJson(`${base}/api/v1/videos/${encodeURIComponent(id)}?local=true`, 12000);
    const formats = Array.isArray(data?.adaptiveFormats)
      ? data.adaptiveFormats.filter((format: any) => String(format?.type || '').includes('audio') && format?.url)
      : [];
    if (!formats.length) throw new Error('Invidious sin audio');

    formats.sort((a: any, b: any) => {
      const score = (format: any) => {
        const mime = String(format?.type || '');
        return (mime.includes('audio/mp4') ? 1e9 : 0) + (Number(format?.bitrate) || 0);
      };
      return score(b) - score(a);
    });

    const format = formats[0];
    let url = secureUrl(format?.url);
    // Absolute googlevideo URLs are tied to the IP that requested them. Use
    // the instance-local proxy instead so the phone receives the bytes.
    if (/googlevideo\.com/i.test(url) && !/local=true/i.test(url)) {
      const itag = Number(format?.itag) || 140;
      url = `${base}/latest_version?id=${encodeURIComponent(id)}&itag=${itag}&local=true`;
    }
    if (url.startsWith('/')) url = base + url;
    return url;
  }));
}

async function resolveUncached(rawId: string, hint?: {title?: string;artist?: string}): Promise<string | null> {
  const id = decodeURIComponent(String(rawId || '').trim());
  if (!id) return null;

  if (id.startsWith('saavn:')) {
    return resolveJiosaavn(id.slice(6));
  }

  const fromUrl = youtubeId(id);
  const ytId = fromUrl || (id.startsWith('yt:') ? id.slice(3) : id);
  if (!/^[A-Za-z0-9_-]{11}$/.test(ytId)) return null;

  // Prefer a matched direct JioSaavn stream for reliability; fall back to
  // extracting the actual YouTube audio when no match exists.
  const meta = hint?.title ? {title: hint.title, artist: hint.artist || ''} : ytMeta.get(id);
  if (meta?.title) {
    const match = await resolveJiosaavnMatch(meta.title, meta.artist).catch(() => null);
    if (match?.audioUrl) return match.audioUrl;
  }

  return (await resolvePiped(ytId)) || (await resolveInvidious(ytId));
}

export async function resolveMedia(id: string, hint?: {title?: string;artist?: string}): Promise<string | null> {
  const key = String(id || '');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.url;

  const url = await resolveUncached(key, hint);
  if (url) cache.set(key, {url, at: Date.now()});
  return url;
}
