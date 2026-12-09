import {Track} from './types';
const JID=import.meta.env.VITE_JAMENDO_CLIENT_ID;
export async function jamendo(p:Record<string,string|number>={}):Promise<Track[]>{
 if(!JID)return[];
 const q=new URLSearchParams({client_id:JID,format:'json',limit:'30',imagesize:'400',audioformat:'mp32',...Object.fromEntries(Object.entries(p).map(([k,v])=>[k,String(v)]))});
 const r=await fetch('https://api.jamendo.com/v3.0/tracks/?'+q);if(!r.ok)return[];
 const j=await r.json();
 return(j.results||[]).map((x:any):Track=>({id:'jm:'+x.id,title:x.name,artist:x.artist_name,album:x.album_name,cover:x.album_image||x.image,audio:x.audio,dl:x.audiodownload,src:'jamendo',downloadable:!!x.audiodownload_allowed&&!!x.audiodownload}))}
export async function mb(q:string,pg=0):Promise<Track[]>{
 const r=await fetch(`https://musicbrainz.org/ws/2/recording/?fmt=json&limit=25&offset=${pg*25}&query=`+encodeURIComponent(q));
 if(!r.ok)return[];const j=await r.json();
 return(j.recordings||[]).map((x:any):Track=>{const rel=x.releases?.[0];return{id:'mb:'+x.id,title:x.title,artist:(x['artist-credit']||[]).map((c:any)=>c.name).join(', '),album:rel?.title,cover:rel?`https://coverartarchive.org/release/${rel.id}/front-250`:undefined,src:'meta'}})}
export const dedupe=(l:Track[])=>{const m=new Map<string,Track>();for(const t of l){const k=(t.title+'|'+t.artist).toLowerCase().replace(/[^a-z0-9|]/g,'');const o=m.get(k);if(!o||(!(o.audio||o.local)&&(t.audio||t.local)))m.set(k,t)}return[...m.values()]};
const AU='https://api.audius.co/v1',APP='app_name=SONORA';
const au=(x:any):Track=>({id:'au:'+x.id,title:x.title,artist:x.user?.name||'',genre:x.genre,dur:x.duration,src:'audius',
 cover:x.artwork?.['480x480']||x.artwork?.['150x150'],audio:x.is_streamable===false?undefined:`${AU}/tracks/${x.id}/stream?${APP}`,ext:x.permalink?'https://audius.co'+x.permalink:undefined});
async function auGet(p:string):Promise<Track[]>{const r=await fetch(`${AU}${p}${p.includes('?')?'&':'?'}${APP}`);if(!r.ok)return[];const j=await r.json();return(j.data||[]).map(au)}
export const audius=(q:string,pg=0)=>auGet(`/tracks/search?query=${encodeURIComponent(q)}&limit=25&offset=${pg*25}`);
export const audiusTrending=(genre?:string)=>auGet(`/tracks/trending?time=week${genre?'&genre='+encodeURIComponent(genre):''}`);
export const youtubeLink=(t:Track)=>'https://www.youtube.com/results?search_query='+encodeURIComponent(t.title+' '+t.artist);
