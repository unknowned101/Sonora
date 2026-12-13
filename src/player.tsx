import {createContext,useContext,useEffect,useRef,useState,ReactNode} from 'react';
import {Track} from './lib/types';
import {getBlob,useStored} from './lib/store';
import {resolveMedia} from './services/catalogAdapter';
import {MediaSession} from '@jofr/capacitor-media-session';

export const playable=(t:Track)=>!!(t.audio||t.local||t.resolve||t.src==='adapter');
type Rep='off'|'one'|'all';
type P={cur?:Track;playing:boolean;loading:boolean;t:number;dur:number;queue:Track[];shuffle:boolean;repeat:Rep;err:string;
 play:(t:Track,q?:Track[])=>void;toggle:()=>void;next:()=>void;prev:()=>void;seek:(s:number)=>void;vol:(v:number)=>void;
 setShuffle:(b:boolean)=>void;cycle:()=>void;enqueue:(t:Track)=>void;jump:(i:number)=>void;
 moveInQueue:(from:number,to:number)=>void;removeFromQueue:(id:string)=>void;playNext:(t:Track)=>void};
const Ctx=createContext<P>(null!);export const usePlayer=()=>useContext(Ctx);

// 120 ms of silence. Android WebView only grants media playback after a real
// user gesture; playing this once on the first tap unlocks the <audio> element
// so later async resolutions (network) can start playback without being blocked.
const SILENT_WAV='data:audio/wav;base64,UklGRuQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YcADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA=';

function playError(error:unknown):string{
 const name=(error as DOMException|null)?.name;
 if(name==='NotAllowedError')return 'Toca reproducir para iniciar el audio.';
 if(name==='NotSupportedError')return 'Audio no disponible para esta pista.';
 return 'No se pudo reproducir. Revisa tu conexión y toca reproducir para volver a intentar.';
}

export function PlayerProvider({children}:{children:ReactNode}){
 const audioRef=useRef<HTMLAudioElement|null>(null);
 if(!audioRef.current)audioRef.current=new Audio();
 const a=audioRef.current;
 // A second, hidden element keeps the next track's bytes in the HTTP cache so
 // advancing feels instant (no silence between songs).
 const preRef=useRef<HTMLAudioElement|null>(null);
 if(!preRef.current)preRef.current=new Audio();
 const pre=preRef.current;
 const warmed=useRef('');
 const seq=useRef(0),obj=useRef(''),unlocked=useRef(false),retried=useRef(false);
 const [cur,setCur]=useState<Track>(),[playing,setPlaying]=useState(false),[loading,setLoading]=useState(false),
  [t,setT]=useState(0),[dur,setDur]=useState(0),[queue,setQueue]=useState<Track[]>([]),[shuffle,setShuffle]=useState(false),
  [repeat,setRepeat]=useState<Rep>('off'),[err,setErr]=useState(''),[,setHist]=useStored<Track[]>('history',[]),[downloaded]=useStored<Track[]>('downloads',[]);
 const dls=useRef<Set<string>>(new Set());
 dls.current=new Set(downloaded.map(t=>t.id));
 const s=useRef({queue,cur,shuffle,repeat});s.current={queue,cur,shuffle,repeat};

 function upNext():Track|undefined{
  const {queue:q,cur:c,repeat:rp}=s.current;
  if(!q.length)return;
  const i=q.findIndex(x=>x.id===c?.id);
  if(i<0)return q[0];
  if(i+1<q.length)return q[i+1];
  if(rp==='all')return q[0];
  return undefined;
 }

 function warm(x?:Track){
  if(!x||x.local||!navigator.onLine)return;
  const use=(url:string|null)=>{
   if(!url||warmed.current===url)return;
   warmed.current=url;
   pre.src=url;
   try{pre.load()}catch{}
  };
  if(x.audio){getBlob(x.id).then(b=>{if(!b)use(x.audio!)}).catch(()=>use(x.audio!));return}
  if(x.resolve===true||x.src==='adapter')resolveMedia(x.id,x).then(use).catch(()=>{});
 }


 // Keep the element attached to the document. Some Android WebView builds
 // pause or reject playback for detached/media elements when the app is
 // backgrounded. crossOrigin is deliberately left unset: media elements can
 // play cross-origin streams without CORS, while setting it to "anonymous"
 // makes streams without CORS headers fail.
 useEffect(()=>{
  a.preload='auto';
  a.setAttribute('playsinline','');
  a.style.display='none';
  document.body.appendChild(a);
  pre.preload='auto';
  pre.muted=true;
  pre.setAttribute('playsinline','');
  pre.style.display='none';
  document.body.appendChild(pre);
  const unlock=()=>{
   if(unlocked.current||a.currentSrc||a.src)return;
   unlocked.current=true;
   try{
    a.src=SILENT_WAV;
    const p=a.play();
    if(p&&typeof p.then==='function')p.then(()=>{
     // Only clean up if load() has not replaced the silent source meanwhile.
     if(a.src===SILENT_WAV){a.pause();a.removeAttribute('src');a.load()}
    }).catch(()=>{});
   }catch{}
  };
  document.addEventListener('pointerdown',unlock,true);
  document.addEventListener('touchstart',unlock,true);
  return()=>{
   document.removeEventListener('pointerdown',unlock,true);
   document.removeEventListener('touchstart',unlock,true);
   a.pause();a.remove();
   pre.pause();pre.removeAttribute('src');pre.load();pre.remove();
  };
 },[]);

 function unlockAudio(){
  if(unlocked.current)return;
  unlocked.current=true;
  try{
   if(a.currentSrc||a.src)return;
   a.src=SILENT_WAV;
   const p=a.play();
   if(p&&typeof p.then==='function')p.then(()=>{
    if(a.src===SILENT_WAV){a.pause();a.removeAttribute('src');a.load()}
   }).catch(()=>{});
  }catch{}
 }

 async function load(x:Track){
  const n=++seq.current;
  retried.current=false;
  // Publish the selection synchronously so the dock appears immediately.
  setCur(x);setLoading(true);setPlaying(false);setErr('');setT(0);setDur(0);
  s.current.cur=x;
  a.pause();
  a.removeAttribute('crossorigin');
  unlockAudio();
  if(obj.current){URL.revokeObjectURL(obj.current);obj.current=''}

  // Adapter tracks carry a direct CDN URL. Start it inside the click handler
  // (before any await) so Android's user-gesture requirement is satisfied.
  // If this exact track is downloaded, or we are offline, use the saved blob.
  const saved=dls.current.has(x.id);
  const direct=(!saved&&navigator.onLine)?x.audio:undefined;
  if(direct){
   a.src=direct;
   a.load();
   void a.play().catch(e=>{if(n===seq.current&&(e as DOMException)?.name!=='AbortError')setErr(playError(e))});
   setHist(h=>[x,...h.filter(y=>y.id!==x.id)].slice(0,50));
  }else{
   a.removeAttribute('src');
   a.load();
  }

  try{
   const b=await getBlob(x.id);
   if(n!==seq.current)return;
   if(b){
    // A downloaded copy always wins so playback also works offline.
    const url=URL.createObjectURL(b);
    obj.current=url;
    a.src=url;
    a.load();
    setErr('');
    setHist(h=>[x,...h.filter(y=>y.id!==x.id)].slice(0,50));
    try{await a.play()}catch(e){if(n===seq.current)setErr(playError(e))}
    return;
   }
   if(direct)return;

   if(!navigator.onLine){
    setErr('No hay WiFi. Esta canción no está descargada.');
    setLoading(false);
    return;
   }
   const src=(x.resolve===true||x.src==='adapter')?await resolveMedia(x.id,x).catch(()=>null):x.audio;
   if(n!==seq.current)return;
   if(!src){setErr('No hay WiFi o el audio no está disponible. Descargala para escucharla sin conexión.');return}
   a.src=src;
   a.load();
   setHist(h=>[x,...h.filter(y=>y.id!==x.id)].slice(0,50));
   try{await a.play()}catch(e){if(n===seq.current)setErr(playError(e))}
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
  if(j>=q.length){if(rp==='all')j=0;else{setPlaying(false);return}}if(j<0)j=q.length-1;
  if(!navigator.onLine&&!dls.current.has(q[j].id)){setPlaying(false);setErr('No hay WiFi. La siguiente canción no está descargada.');return}
  void load(q[j]);
 }

 useEffect(()=>{
  const ended=()=>{if(a.src!==SILENT_WAV)step(1,true)};
  const e:[string,()=>void][]=[
   ['ended',ended],
   ['timeupdate',()=>setT(a.currentTime)],
   ['loadedmetadata',()=>setDur(isFinite(a.duration)?a.duration:0)],
   ['durationchange',()=>setDur(isFinite(a.duration)?a.duration:0)],
   ['play',()=>setPlaying(true)],
   ['playing',()=>{setPlaying(true);setLoading(false)}],
   ['pause',()=>setPlaying(false)],
   ['waiting',()=>setLoading(true)],
   ['canplay',()=>setLoading(false)]
  ];
  e.forEach(([n,f])=>a.addEventListener(n,f));
  return()=>e.forEach(([n,f])=>a.removeEventListener(n,f))
 },[]);

 // Preload the upcoming track whenever the queue or current song changes.
 useEffect(()=>{warm(upNext())},[cur,queue,repeat]);

 // If a direct CDN link is rejected (expired token, regional block, etc.)
 // transparently resolve a fresh media URL once before surfacing an error.
 useEffect(()=>{
  const recover=()=>{
   const c=s.current.cur;
   if(!c||retried.current)return;
   if(!navigator.onLine){if(!dls.current.has(c.id))setErr('No hay WiFi. Esta canción no está descargada.');return}
   if(!a.currentSrc&&!a.src)return;
   const code=a.error?.code;
   if(code===1)return; // MEDIA_ERR_ABORTED: caused by us changing the source.
   if(c.src!=='adapter'&&!c.resolve)return;
   retried.current=true;
   const id=c.id;
   setLoading(true);
   resolveMedia(id,c).then(url=>{
    if(!url||s.current.cur?.id!==id||url===a.src)return;
    a.src=url;
    a.load();
    void a.play().catch(()=>{});
   }).catch(()=>{}).finally(()=>{if(s.current.cur?.id===id)setLoading(false)});
  };
  a.addEventListener('error',recover);
  return()=>a.removeEventListener('error',recover);
 },[]);

 // Keep BOTH the Web Media Session API (Chrome/PWA/iOS) and the native Android
 // MediaSessionCompat service in sync. The native side is what produces the
 // MediaStyle notification and the HyperOS/HyperIsland media card, which the
 // plain WebView Media Session API cannot do inside a Capacitor app.
 useEffect(()=>{if(!cur)return;
  const meta={title:cur.title,artist:cur.artist,album:cur.album||'',artwork:(cur.cover&&(cur.cover.startsWith('data:')||navigator.onLine))?[{src:cur.cover}]:[]};
  try{
   if('mediaSession' in navigator)navigator.mediaSession.metadata=new MediaMetadata(meta);
  }catch{}
  try{MediaSession.setMetadata(meta).catch(()=>{})}catch{}
 },[cur]);

 useEffect(()=>{
  try{MediaSession.setPlaybackState({playbackState:playing?'playing':'paused'}).catch(()=>{})}catch{}
  try{if('mediaSession' in navigator)navigator.mediaSession.playbackState=playing?'playing':'paused'}catch{}
 },[playing]);

 useEffect(()=>{
  if(!dur)return;
  try{MediaSession.setPositionState({duration:dur,position:Math.min(t,dur),playbackRate:1}).catch(()=>{})}catch{}
 },[t,dur]);

 // Register native media-button / notification actions once.
 useEffect(()=>{
  const on=(action:'play'|'pause'|'previoustrack'|'nexttrack'|'stop'|'seekbackward'|'seekforward'|'seekto',handler:(d:{seekTime?:number|null})=>void)=>{
   try{MediaSession.setActionHandler({action},handler).catch(()=>{})}catch{}
  };
  on('play',()=>{void a.play().catch(()=>{})});
  on('pause',()=>a.pause());
  on('previoustrack',()=>{if(s.current.cur)step(-1)});
  on('nexttrack',()=>step(1));
  on('stop',()=>a.pause());
  on('seekbackward',()=>{a.currentTime=Math.max(0,a.currentTime-10)});
  on('seekforward',()=>{a.currentTime=a.currentTime+10});
  on('seekto',d=>{if(d.seekTime!=null&&isFinite(d.seekTime))a.currentTime=Math.max(0,d.seekTime)});
 },[]);

 // Legacy Web Media Session action handlers (browsers / PWA on web).
 useEffect(()=>{if(!cur||!('mediaSession' in navigator))return;
  try{
   navigator.mediaSession.setActionHandler('previoustrack',()=>step(-1));
   navigator.mediaSession.setActionHandler('nexttrack',()=>step(1));
   navigator.mediaSession.setActionHandler('play',()=>{void a.play().catch(()=>{})});
   navigator.mediaSession.setActionHandler('pause',()=>a.pause());
  }catch{}
 },[cur]);

 const v:P={cur,playing,loading,t,dur,queue,shuffle,repeat,err,
  play:(x,q)=>{
   const list=q?q.filter(playable):(s.current.queue.some(y=>y.id===x.id)?s.current.queue:[x]);
   setQueue(list);s.current.queue=list;void load(x)
  },
  toggle:()=>{
   if(!cur||loading)return;
   if(!a.currentSrc||a.error){void load(cur);return}
   if(a.paused)void a.play().then(()=>setErr('')).catch(e=>setErr(playError(e)));else a.pause()
  },
  next:()=>step(1),prev:()=>{if(a.currentTime>3)a.currentTime=0;else step(-1)},
  seek:n=>{if(isFinite(n))a.currentTime=Math.max(0,Math.min(n,dur||n))},
  vol:n=>{a.volume=Math.max(0,Math.min(1,n))},
  setShuffle,cycle:()=>setRepeat(r=>r==='off'?'all':r==='all'?'one':'off'),
  enqueue:x=>{
   if(!playable(x))return;
   const list=s.current.queue.some(y=>y.id===x.id)?s.current.queue:[...s.current.queue,x];
   setQueue(list);s.current.queue=list
  },
  jump:i=>{const q=s.current.queue;if(q[i])void load(q[i])},
  moveInQueue:(from,to)=>{
   const q=[...s.current.queue];
   if(from<0||from>=q.length||to<0||to>=q.length||from===to)return;
   const [item]=q.splice(from,1);
   q.splice(to,0,item);
   s.current.queue=q;setQueue(q)
  },
  removeFromQueue:id=>{
   const q=s.current.queue.filter(x=>x.id!==id);
   s.current.queue=q;setQueue(q)
  },
  playNext:x=>{
   if(!playable(x))return;
   const q=s.current.queue.filter(y=>y.id!==x.id);
   const i=q.findIndex(y=>y.id===s.current.cur?.id);
   q.splice(i<0?0:i+1,0,x);
   s.current.queue=q;setQueue(q)
  }};
 return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}
