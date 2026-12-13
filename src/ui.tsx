import {useEffect,useState,ReactNode} from 'react';
import {pushBack} from './lib/back';
import {Track,PL} from './lib/types';import {useStored,putBlob,delBlob} from './lib/store';import {usePlayer,playable} from './player';import {youtubeLink} from './lib/catalog';import {resolveMedia} from './services/catalogAdapter';

const P:Record<string,string>={home:'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',explore:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm3.5 5.5-2 5-5 2 2-5z',
 search:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4-4',library:'M4 4v16M9 4v16M14 4l6 16',play:'M7 4.5v15l13-7.5z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',
 next:'M5 5v14l10-7zM18 5v14',prev:'M19 5v14L9 12zM6 5v14',shuffle:'M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3',
 repeat:'M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3',heart:'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
 more:'M12 5h.01M12 12h.01M12 19h.01',down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6',plus:'M12 5v14M5 12h14',download:'M12 4v11m-5-5 5 5 5-5M5 20h14',check:'m5 12 5 5 9-10',
 music:'M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm10-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
 back:'m15 5-7 7 7 7',gear:'M4 7h8M16 7h4M4 17h4M12 17h8M14 4v6M10 14v6',
 lyrics:'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',queue:'M4 6h16M4 12h10M4 18h10M18 14v6l4-3z',trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',close:'M6 6l12 12M18 6 6 18'};
const SOLID=['play','pause','next','prev'];
export const I=({n,s=24,fill}:{n:string;s?:number;fill?:boolean})=><svg width={s} height={s} viewBox="0 0 24 24" aria-hidden fill={fill||SOLID.includes(n)?'currentColor':'none'} stroke="currentColor" strokeWidth={n==='more'?3:1.8} strokeLinecap="round" strokeLinejoin="round"><path d={P[n]}/></svg>;
export const fmt=(s:number)=>isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
// Read an image from the gallery/file picker and shrink it to a compact JPEG
// data URL so it can live with the playlist in localStorage.
export function imageFromFile(file:File,max=640):Promise<string>{
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(new Error('No se pudo leer la imagen'));
  reader.onload=()=>{
   const img=new Image();
   img.onerror=()=>reject(new Error('Imagen no válida'));
   img.onload=()=>{
    const scale=Math.min(1,max/Math.max(img.width,img.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.width*scale));
    canvas.height=Math.max(1,Math.round(img.height*scale));
    const ctx=canvas.getContext('2d');
    if(!ctx)return reject(new Error('Canvas no disponible'));
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    resolve(canvas.toDataURL('image/jpeg',0.82));
   };
   img.src=String(reader.result);
  };
  reader.readAsDataURL(file);
 });
}
export const Cover=({src,s=52,t='',r=6}:{src?:string;s?:number|string;t?:string;r?:number})=><div className="cv" style={{width:s,height:s,borderRadius:r,backgroundImage:src?`url("${src}")`:undefined}}>{!src&&<span>{(t[0]||'♪').toUpperCase()}</span>}</div>;
export function PlaylistCover({list,s=52,r=6}:{list:PL;s?:number|string;r?:number}){
 const covers=[...new Set(list.tracks.map(t=>t.cover).filter(Boolean))].slice(0,4) as string[];
 if(list.cover)return <Cover src={list.cover} s={s} t={list.name} r={r}/>;
 if(!covers.length)return <Cover s={s} t={list.name} r={r}/>;
 if(covers.length===1)return <Cover src={covers[0]} s={s} t={list.name} r={r}/>;
 return <div className="cv mosaic" style={{width:s,height:s,borderRadius:r}}>{Array.from({length:4}).map((_,i)=><i key={i} style={covers[i]?{backgroundImage:`url("${covers[i]}")`}:undefined}/>)}</div>;
}
export function Sheet({title,close,children}:{title?:string;close:()=>void;children:ReactNode}){useEffect(()=>pushBack(close),[close]);return <div className="scrim" onClick={close}><div className="sheet" onClick={e=>e.stopPropagation()}><i className="grab"/>{title&&<h3>{title}</h3>}{children}</div></div>}
export function PlaylistOptions({track,onDone}:{track:Track;onDone:()=>void}){
 const [pls,setPls]=useStored<PL[]>('playlists',[]);
 const toggle=(list:PL)=>setPls(p=>p.map(x=>x.id===list.id?{...x,tracks:list.tracks.some(y=>y.id===track.id)?x.tracks.filter(y=>y.id!==track.id):[...x.tracks,track]}:x));
 return <>{pls.length?<>
  {pls.map(l=>{const inside=l.tracks.some(y=>y.id===track.id);return <button key={l.id} className="opt" onClick={()=>toggle(l)}><PlaylistCover list={l} s={40}/><span style={{flex:1}}>{l.name}</span>{inside&&<span className="lit"><I n="check" s={18}/></span>}</button>})}
  <button className="btn ghost" onClick={onDone}>Listo</button>
 </>:<p className="muted">Creá una playlist desde Biblioteca.</p>}</>;
}
export function Ask({title,init='',ok,close,cta='Guardar'}:{title:string;init?:string;ok:(v:string)=>void;close:()=>void;cta?:string}){const [v,setV]=useState(init);return <Sheet title={title} close={close}><input autoFocus value={v} onChange={e=>setV(e.target.value)}/><button className="btn" disabled={!v.trim()} onClick={()=>{ok(v.trim());close()}}>{cta}</button></Sheet>}
export function Confirm({title,ok,close,cta}:{title:string;ok:()=>void;close:()=>void;cta:string}){return <Sheet title={title} close={close}><button className="btn danger" onClick={()=>{ok();close()}}>{cta}</button><button className="opt" onClick={close}>Cancelar</button></Sheet>}
export async function download(t:Track,prog:(n:number)=>void){
 const src=t.dl||t.audio||((t.resolve||t.src==='adapter')?await resolveMedia(t.id,t):null);
 if(!src)throw new Error('Sin audio para descargar');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),45000);
 try{
  const r=await fetch(src,{signal:ctrl.signal});if(!r.ok||!r.body)throw new Error('Descarga no permitida');
  const tot=+(r.headers.get('content-length')||0),rd=r.body.getReader(),ch:Uint8Array[]=[];let n=0;
  for(;;){const {done,value}=await rd.read();if(done)break;ch.push(value);n+=value.length;prog(tot?n/tot:.5)}
  await putBlob(t.id,new Blob(ch as BlobPart[],{type:r.headers.get('content-type')||'audio/mpeg'}))
 }finally{clearTimeout(timer)}
}
export function useFav(t?:Track){const [favs,setFavs]=useStored<Track[]>('favs',[]);const on=!!t&&favs.some(x=>x.id===t.id);return [on,()=>t&&setFavs(f=>on?f.filter(x=>x.id!==t.id):[t,...f])] as const}
export function Row({t,q,extra,n,onRemove}:{t:Track;q:Track[];extra?:(close:()=>void)=>ReactNode;n?:number;onRemove?:()=>void}){
 const P=usePlayer(),[fav,toggleFav]=useFav(t),[dls,setDls]=useStored<Track[]>('downloads',[]),[menu,setMenu]=useState(false),[pick,setPick]=useState(false),[pr,setPr]=useState<number|null>(null),[e,setE]=useState(''),ok=playable(t),dl=dls.some(x=>x.id===t.id),close=()=>{setMenu(false);setPick(false)};
 const why=t.src==='meta'?'Solo información, sin audio':!ok?'Audio no disponible':'';
 const canDownload=!t.local&&(t.downloadable||!!t.audio||!!t.resolve||t.src==='adapter');
 return <div className={'row'+(ok?'':' off')+(P.cur?.id===t.id?' on':'')}>
  {n!==undefined&&<span className="num">{n}</span>}
  <button className="hit" onClick={()=>{if(ok)P.play(t,q)}} aria-label={'Reproducir '+t.title}><Cover src={t.cover} t={t.title}/><span className="meta"><b>{t.title}</b><small>{t.artist}{why&&<em> · {why}</em>}{dl&&<em> · Descargada</em>}{pr!==null&&<em> · {Math.round(pr*100)}%</em>}{e&&<em> · {e}</em>}</small></span></button>
  {ok?<button className="ic" aria-label="Más opciones" onClick={()=>setMenu(true)}><I n="more" s={20}/></button>:<a className="ext" href={t.ext||youtubeLink(t)} target="_blank" rel="noreferrer">{t.ext?'Abrir':'YouTube'}</a>}
  {menu&&<Sheet title={t.title} close={close}>{!pick?<>
    <button className="opt" onClick={()=>{toggleFav();close()}}><I n="heart" fill={fav}/>{fav?'Quitar de favoritos':'Agregar a favoritos'}</button>
    <button className="opt" onClick={()=>{location.hash='#/artist/'+encodeURIComponent(t.artist);close()}}><I n="search"/>Ver artista</button>
    <button className="opt" onClick={()=>{P.playNext(t);close()}}><I n="next"/>Reproducir a continuación</button>
    <button className="opt" onClick={()=>{P.enqueue(t);close()}}><I n="queue"/>Agregar al final de la cola</button>
    <button className="opt" onClick={()=>setPick(true)}><I n="plus"/>Agregar a una playlist</button>
    {onRemove&&<button className="opt" onClick={()=>{onRemove();close()}}><I n="trash"/>Quitar de esta playlist</button>}
    {canDownload&&(dl?<button className="opt" onClick={async()=>{await delBlob(t.id);setDls(d=>d.filter(x=>x.id!==t.id));close()}}><I n="trash"/>Eliminar del dispositivo</button>:<button className="opt" onClick={async()=>{close();setPr(0);setE('');try{await download(t,setPr);setDls(d=>[t,...d.filter(x=>x.id!==t.id)])}catch{setE('No se pudo descargar')}setPr(null)}}><I n="download"/>Descargar</button>)}
    {extra?.(close)}
   </>:<PlaylistOptions track={t} onDone={close}/>}</Sheet>}
 </div>
}
export const List=({items,num,onRemove}:{items:Track[];num?:boolean;onRemove?:(t:Track)=>void})=><div>{items.map((t,i)=><Row key={t.id} t={t} q={items} n={num?i+1:undefined} onRemove={onRemove?()=>onRemove(t):undefined}/>)}</div>;
export function Shelf({title,items}:{title:string;items:Track[]}){const P=usePlayer(),ok=items.filter(playable);return ok.length?<section><h2>{title}</h2><div className="shelf">{ok.map(t=><button key={t.id} className="tile" onClick={()=>P.play(t,ok)}><Cover src={t.cover} s="100%" t={t.title} r={8}/><b>{t.title}</b><small>{t.artist}</small></button>)}</div></section>:null}
