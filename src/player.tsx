import {createContext,useContext,useEffect,useRef,useState,ReactNode} from 'react';
import {Track} from './lib/types';import {getBlob,useStored} from './lib/store';import {resolveMedia} from './services/catalogAdapter';
export const playable=(t:Track)=>!!(t.audio||t.local||t.resolve||t.src==='adapter');
type Rep='off'|'one'|'all';
type P={cur?:Track;playing:boolean;loading:boolean;t:number;dur:number;queue:Track[];shuffle:boolean;repeat:Rep;err:string;
 play:(t:Track,q?:Track[])=>void;toggle:()=>void;next:()=>void;prev:()=>void;seek:(s:number)=>void;vol:(v:number)=>void;
 setShuffle:(b:boolean)=>void;cycle:()=>void;enqueue:(t:Track)=>void};
const Ctx=createContext<P>(null!);export const usePlayer=()=>useContext(Ctx);
export function PlayerProvider({children}:{children:ReactNode}){
 const a=useRef(new Audio()).current,seq=useRef(0),obj=useRef(''),[cur,setCur]=useState<Track>(),[playing,setPlaying]=useState(false),[loading,setLoading]=useState(false),
 [t,setT]=useState(0),[dur,setDur]=useState(0),[queue,setQueue]=useState<Track[]>([]),[shuffle,setShuffle]=useState(false),
 [repeat,setRepeat]=useState<Rep>('off'),[err,setErr]=useState(''),[,setHist]=useStored<Track[]>('history',[]);
 const s=useRef({queue,cur,shuffle,repeat});s.current={queue,cur,shuffle,repeat};
 async function load(x:Track){
  const n=++seq.current;
  // Publish the selection synchronously so the dock appears before network resolution.
  setCur(x);setLoading(true);setPlaying(false);setErr('');setT(0);setDur(0);
  a.pause();
  // Leave crossOrigin unset: some third-party stream hosts do not send CORS headers.
  a.removeAttribute('crossorigin');
  a.removeAttribute('src');a.load();
  if(obj.current){URL.revokeObjectURL(obj.current);obj.current=''}
  try{
   const b=await getBlob(x.id);
   const src=b?undefined:(x.resolve===true||x.src==='adapter')?await resolveMedia(x.id).catch(()=>null):x.audio;
   if(n!==seq.current)return;
   const url=b?URL.createObjectURL(b):src;
   if(!url){setErr('Audio no disponible para esta canción');return}
   if(b)obj.current=url;
   a.src=url;
   setHist(h=>[x,...h.filter(y=>y.id!==x.id)].slice(0,50));
   try{await a.play()}catch{if(n===seq.current)setErr('No se pudo reproducir. Revisa tu conexión y toca reproducir para volver a intentar.')}
  }catch{
   if(n===seq.current)setErr('No se pudo cargar el audio. Revisa tu conexión y vuelve a intentarlo.');
  }finally{
   if(n===seq.current)setLoading(false);
  }
 }
 function step(dir:1|-1,auto=false){
  const {queue:q,cur:c,shuffle:sh,repeat:rp}=s.current;if(!q.length)return;
  if(auto&&rp==='one'){a.currentTime=0;void a.play().catch(()=>setErr('No se pudo reanudar el audio.'));return}
  if(auto&&localStorage.getItem('autoplay')==='0')return;
  let j=sh&&dir===1?Math.floor(Math.random()*q.length):q.findIndex(x=>x.id===c?.id)+dir;
  if(j>=q.length){if(rp==='all')j=0;else{setPlaying(false);return}}if(j<0)j=q.length-1;void load(q[j]);
 }
 useEffect(()=>{
  const e:[string,()=>void][]=[['ended',()=>step(1,true)],['timeupdate',()=>setT(a.currentTime)],['loadedmetadata',()=>setDur(a.duration||0)],['play',()=>setPlaying(true)],['pause',()=>setPlaying(false)]];
  e.forEach(([n,f])=>a.addEventListener(n,f));return()=>e.forEach(([n,f])=>a.removeEventListener(n,f))},[]);
 useEffect(()=>{if(!cur||!('mediaSession' in navigator))return;
  navigator.mediaSession.metadata=new MediaMetadata({title:cur.title,artist:cur.artist,album:cur.album||'',artwork:cur.cover?[{src:cur.cover}]:[]});
  navigator.mediaSession.setActionHandler('previoustrack',()=>step(-1));navigator.mediaSession.setActionHandler('nexttrack',()=>step(1))},[cur]);
 const v:P={cur,playing,loading,t,dur,queue,shuffle,repeat,err,
  play:(x,q)=>{if(q)setQueue(q.filter(playable));else if(!s.current.queue.some(y=>y.id===x.id))setQueue([x]);s.current.queue=q?q.filter(playable):s.current.queue;void load(x)},
  toggle:()=>{if(!cur||loading)return;if(a.paused)void a.play().then(()=>setErr('')).catch(()=>setErr('No se pudo reproducir. Revisa tu conexión.'));else a.pause()},next:()=>step(1),prev:()=>{if(a.currentTime>3)a.currentTime=0;else step(-1)},
  seek:n=>{a.currentTime=n},vol:n=>{a.volume=n},setShuffle,cycle:()=>setRepeat(r=>r==='off'?'all':r==='all'?'one':'off'),
  enqueue:x=>playable(x)&&setQueue(q=>q.some(y=>y.id===x.id)?q:[...q,x])};
 return <Ctx.Provider value={v}>{children}</Ctx.Provider>}
