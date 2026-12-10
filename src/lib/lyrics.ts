import {useEffect,useState} from 'react';import {Track} from './types';
export type Line={t:number;s:string};
export type Lyr={synced?:Line[];plain?:string};
const TAG=/[\(\[][^\)\]]*(official|video|audio|lyrics?|visuali[sz]er|\bhd\b|4k|remaster|slowed|sped up|reverb|music video|en vivo|live)[^\)\]]*[\)\]]/gi;
export const cleanTitle=(s:string)=>s.replace(TAG,'').replace(/\s*[-–|]\s*(official|lyrics?|audio|video|\d{4} remaster|remaster|slowed|sped|en vivo|live).*$/i,'').replace(/\s{2,}/g,' ').trim()||s;
export const cleanArtist=(s:string)=>s.split(/ & |\bfeat\.?|\bft\.?| x | \/ /i)[0].trim();
export function parseLrc(l:string):Line[]{const out:Line[]=[];
 for(const row of l.split(/\r?\n/)){const ts=[...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];if(!ts.length)continue;
  const s=row.replace(/\[[^\]]*\]/g,'').trim();for(const m of ts)out.push({t:+m[1]*60+ +m[2],s})}
 return out.sort((a,b)=>a.t-b.t)}
const B='https://lrclib.net/api';
async function j(u:string,sig:AbortSignal){const r=await fetch(u,{signal:sig});if(r.status===404)return null;if(!r.ok)throw new Error('lrclib '+r.status);return r.json()}
const shape=(d:any):Lyr|null=>{if(!d)return null;if(d.instrumental)return{plain:'♪ Instrumental'};
 const synced=d.syncedLyrics?parseLrc(d.syncedLyrics):[];if(synced.length)return{synced,plain:d.plainLyrics||undefined};return d.plainLyrics?{plain:d.plainLyrics}:null};
export async function fetchLyrics(t:Track,dur:number,sig:AbortSignal):Promise<Lyr|null>{
 const title=cleanTitle(t.title),artist=cleanArtist(t.artist),d=Math.round(dur||t.dur||0);
 // Cache per track AND duration: the first render may have dur=0, and a
 // duration-less lookup can return a different (unsynced) version.
 const k='ly:'+t.id+':'+d;try{const c=localStorage.getItem(k);if(c)return JSON.parse(c)}catch{}
 const q=`track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`,w=artist.toLowerCase().split(/[\s,]+/)[0];
 let res=shape(await j(`${B}/get?${q}${d?`&duration=${d}`:''}`,sig));
 if(!res){
  let list=(await j(`${B}/search?${q}`,sig))||[];
  if(!Array.isArray(list)||!list.length)list=(await j(`${B}/search?track_name=${encodeURIComponent(title)}`,sig))||[];
  const distance=(x:any)=>d?Math.abs((x.duration||0)-d):0;
  const near=(x:any)=>(!d||distance(x)<=10)&&(w.length<3||(x.artistName||'').toLowerCase().includes(w));
  // Prefer synced versions, then the one whose duration is closest.
  list=[...list].sort((a:any,b:any)=>(b.syncedLyrics?1:0)-(a.syncedLyrics?1:0)||distance(a)-distance(b));
  res=shape(list.find(near))||shape(list.find((x:any)=>(x.plainLyrics||x.syncedLyrics)&&near(x)));
 }
 if(res)try{localStorage.setItem(k,JSON.stringify(res))}catch{}return res}
export function useLyrics(t:Track|undefined,dur:number,on:boolean){
 const [s,setS]=useState<{id?:string;r:Lyr|null;st:'idle'|'load'|'ok'|'err'}>({r:null,st:'idle'});
 useEffect(()=>{if(!t||!on)return;const ac=new AbortController(),to=setTimeout(()=>ac.abort(),9000);setS({id:t.id,r:null,st:'load'});
  fetchLyrics(t,dur,ac.signal).then(r=>setS({id:t.id,r,st:'ok'})).catch(()=>setS({id:t.id,r:null,st:'err'})).finally(()=>clearTimeout(to));
  return()=>{ac.abort();clearTimeout(to)}},[t?.id,on,dur>0]);
 return s.id===t?.id?s:{r:null,st:'idle' as const}}
