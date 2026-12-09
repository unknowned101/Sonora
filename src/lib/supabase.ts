import {createClient} from '@supabase/supabase-js';
import {Track} from './types';
const u=import.meta.env.VITE_SUPABASE_URL,k=import.meta.env.VITE_SUPABASE_ANON_KEY;
export const sb=u&&k?createClient(u,k):null;
const pub=(b:string,p:string)=>sb!.storage.from(b).getPublicUrl(p).data.publicUrl;
const Q='*,artists(name),albums(title)';
export const mapRow=(r:any):Track=>{const a=pub('audio',r.audio_path);return{id:'sb:'+r.id,title:r.title,artist:r.artists?.name||'',album:r.albums?.title,genre:r.genre,src:'sonora',downloadable:r.downloadable,audio:a,dl:a,cover:r.cover_path?pub('covers',r.cover_path):undefined}};
export async function latest():Promise<Track[]>{if(!sb)return[];const {data}=await sb.from('tracks').select(Q).eq('hidden',false).order('created_at',{ascending:false}).limit(20);return(data||[]).map(mapRow)}
export async function sbSearch(q:string,pg=0):Promise<Track[]>{if(!sb)return[];const s=q.replace(/[%_,]/g,' ');const {data}=await sb.from('tracks').select(Q).eq('hidden',false).ilike('title','%'+s+'%').range(pg*30,pg*30+29);return(data||[]).map(mapRow)}
