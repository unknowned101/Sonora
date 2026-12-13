import {useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {Track,PL} from './lib/types';
import {PlayerProvider,usePlayer} from './player';
import {useStored,usage,delBlob,putBlob,getBlob} from './lib/store';
import {fetchItems} from './services/catalogAdapter';
import type {CatalogItem} from './services/catalogAdapter';
import {useLyrics} from './lib/lyrics';
import {LocalNotifications} from '@capacitor/local-notifications';
import {App as NativeApp} from '@capacitor/app';
import {pushBack,runBack} from './lib/back';
import {I,Cover,List,Shelf,Sheet,Ask,Confirm,fmt,useFav,PlaylistCover,download,imageFromFile,PlaylistOptions} from './ui';

const go=(hash:string)=>{location.hash=hash};
const toTrack=(item:CatalogItem):Track=>({
 id:item.id,title:item.title,artist:item.artist,cover:item.coverUrl||undefined,
 dur:item.duration,src:'adapter',resolve:true,audio:item.audioUrl||undefined
});

function useOnline(){const [online,setOnline]=useState(navigator.onLine);
 useEffect(()=>{const update=()=>setOnline(navigator.onLine);addEventListener('online',update);addEventListener('offline',update);
  return()=>{removeEventListener('online',update);removeEventListener('offline',update)}},[]);
 return online}

function useCatalog(query:string){
 const [items,setItems]=useState<Track[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),online=useOnline();
 useEffect(()=>{
  let active=true;
  if(!query.trim()||!online){setItems([]);setBusy(false);return}
  const timer=setTimeout(()=>{
   setBusy(true);setError('');
   fetchItems(query).then(results=>{if(active)setItems(results.map(toTrack))})
    .catch(()=>{if(active){setItems([]);setError('No se pudo completar la búsqueda. Revisá tu conexión.')}})
    .finally(()=>{if(active)setBusy(false)});
  },300);
  return()=>{active=false;clearTimeout(timer)};
 },[query,online]);
 return {items,busy,error,online};
}

function CatalogSearch({query,placeholder='Buscar canciones o artistas'}:{query:string;placeholder?:string}){
 const {items,busy,error,online}=useCatalog(query);
 return <>
  {!online&&<p className="note">La búsqueda necesita conexión a Internet.</p>}
  {busy&&<p className="note">Buscando…</p>}
  {error&&<p className="note">{error}</p>}
  {!busy&&!error&&query.trim()&&items.length===0&&online&&<p className="note">Sin resultados para “{query}”.</p>}
  {items.length>0&&<List items={items}/>}
 </>;
}

export type ArtistGroup={name:string;cover?:string;tracks:Track[]};
export function artistsOf(items:Track[]):ArtistGroup[]{
 const map=new Map<string,ArtistGroup>();
 items.forEach(t=>{
  const name=(t.artist||'Artista desconocido').replace(/\s*-\s*Topic$/i,'').trim();
  const key=name.toLowerCase();
  const cur=map.get(key);
  if(cur){cur.tracks.push(t);if(!cur.cover&&t.cover)cur.cover=t.cover}
  else map.set(key,{name,cover:t.cover,tracks:[t]});
 });
 return [...map.values()].sort((a,b)=>b.tracks.length-a.tracks.length);
}

function ArtistRow({artist}:{artist:ArtistGroup}){
 return <button className="lrow" onClick={()=>go('#/artist/'+encodeURIComponent(artist.name))}>
  <Cover src={artist.cover} s={52} t={artist.name} r={26}/>
  <span className="meta"><b>{artist.name}</b><small>Artista · {artist.tracks.length} canciones</small></span>
 </button>;
}

function PlaylistRow({list}:{list:PL}){
 return <button className="lrow" onClick={()=>go('#/playlist/'+encodeURIComponent(list.id))}>
  <PlaylistCover list={list} s={52}/>
  <span className="meta"><b>{list.name}</b><small>Playlist · {list.tracks.length} canciones</small></span>
 </button>;
}

function Search(){
 const [query,setQuery]=useState(''),[tab,setTab]=useState<'songs'|'artists'|'playlists'>('songs');
 const {items,busy,error,online}=useCatalog(query);
 const [playlists]=useStored<PL[]>('playlists',[]);
 const artists=artistsOf(items);
 const q=query.trim().toLowerCase();
 const matchedPlaylists=playlists.filter(l=>!q||l.name.toLowerCase().includes(q)||l.tracks.some(t=>t.title.toLowerCase().includes(q)||t.artist.toLowerCase().includes(q)));
 return <><header className="top"><h1>Buscar</h1></header>
  <label className="field"><I n="search" s={20}/><input autoFocus placeholder="Canciones o artistas" value={query} onChange={e=>setQuery(e.target.value)}/>
   {query&&<button className="ic" aria-label="Borrar" onClick={()=>setQuery('')}><I n="close" s={18}/></button>}
  </label>
  <div className="chips"><button className={tab==='songs'?'on':''} onClick={()=>setTab('songs')}>Canciones</button><button className={tab==='artists'?'on':''} onClick={()=>setTab('artists')}>Artistas</button><button className={tab==='playlists'?'on':''} onClick={()=>setTab('playlists')}>Playlists</button></div>
  {tab==='songs'&&<>
   {!online&&<p className="note">La búsqueda necesita conexión a Internet.</p>}
   {busy&&<p className="note">Buscando…</p>}
   {error&&<p className="note">{error}</p>}
   {!busy&&!error&&query.trim()&&items.length===0&&online&&<p className="note">Sin resultados para “{query}”.</p>}
   {items.length>0&&<List items={items}/>}
  </>}
  {tab==='artists'&&<>
   {busy&&<p className="note">Buscando artistas…</p>}
   {!busy&&query.trim()&&!artists.length&&<p className="note">Sin artistas para “{query}”.</p>}
   {!query.trim()&&<p className="note">Escribí un artista para buscarlo.</p>}
   <div>{artists.map(a=><ArtistRow key={a.name} artist={a}/>)}</div>
  </>}
  {tab==='playlists'&&<>
   {matchedPlaylists.length?<div>{matchedPlaylists.map(l=><PlaylistRow key={l.id} list={l}/>)}</div>:<p className="note">No hay playlists que coincidan.</p>}
  </>}
 </>;
}

const GENRES=['Phonk','Electrónica','Slowed','Indie','Alternative','Hip-Hop','Lo-fi','Experimental','Videojuegos','Anime','Rock','Ambient'];
function Explore(){const [genre,setGenre]=useState('');
 if(!genre)return <><header className="top"><h1>Explorar</h1></header>
  <div className="genres">{GENRES.map((name,index)=><button key={name} className={'g'+(index%4)} onClick={()=>setGenre(name)}>{name}</button>)}</div>
 </>;
 return <><header className="top"><button className="ic" aria-label="Volver" onClick={()=>setGenre('')}><I n="back"/></button><h1>{genre}</h1></header>
  <CatalogSearch query={genre}/>
 </>;
}

function ArtistPage({name}:{name:string}){
 const {items,busy,error}=useCatalog(name),P=usePlayer();
 const key=name.toLowerCase().replace(/\s*-\s*topic$/i,'').trim();
 const exact=items.filter(t=>(t.artist||'').toLowerCase().replace(/\s*-\s*topic$/i,'').trim()===key);
 const tracks=exact.length>=3?exact:items;
 const cover=tracks.find(t=>t.cover)?.cover;
 const inList=!!P.cur&&tracks.some(t=>t.id===P.cur?.id),isPlaying=inList&&P.playing;
 return <><header className="top"><button className="ic" aria-label="Volver" onClick={()=>history.length>1?history.back():go('#/library')}><I n="back"/></button><h1>Artista</h1></header>
  <div className="hero" style={{'--img':cover?`url("${cover}")`:undefined} as CSSProperties}><Cover src={cover} s="min(46vw,190px)" t={name} r={95}/><h1>{name}</h1><small>{tracks.length} canciones</small></div>
  <div className="actions"><button className="play" aria-label={isPlaying?'Pausar':'Reproducir todo'} disabled={!tracks.length} onClick={()=>{if(!tracks.length)return;if(inList)P.toggle();else P.play(tracks[0],tracks)}}><I n={isPlaying?'pause':'play'} s={26}/></button></div>
  {busy&&<p className="note">Buscando canciones…</p>}
  {error&&<p className="note">{error}</p>}
  {!busy&&!error&&!tracks.length&&<p className="note">No encontramos canciones de este artista.</p>}
  <List items={tracks}/>
 </>;
}

function PlaylistPage({id}:{id:string}){
 const [playlists,setPlaylists]=useStored<PL[]>('playlists',[]),P=usePlayer();
 const [showEdit,setShowEdit]=useState(false),[rename,setRename]=useState(false),[editCover,setEditCover]=useState(false),[del,setDel]=useState(false);
 const [downloads,setDownloads]=useStored<Track[]>('downloads',[]),[dlProg,setDlProg]=useState<{done:number;total:number;frac:number}|null>(null),[dlMsg,setDlMsg]=useState('');
 const list=playlists.find(x=>x.id===id);
 if(!list)return <><header className="top"><button className="ic" aria-label="Volver" onClick={()=>go('#/library')}><I n="back"/></button><h1>Playlist</h1></header><p className="note">Esta playlist ya no existe.</p></>;
 const update=(f:(l:PL)=>PL)=>setPlaylists(p=>p.map(l=>l.id===id?f(l):l));
 const runDownload=async()=>{
  if(!list||dlProg)return;
  if(!navigator.onLine){setDlMsg('No hay WiFi. Conectate para descargar.');return}
  const have=new Set(downloads.map(t=>t.id)),seen=new Set<string>(),targets:Track[]=[];
  for(const t of list.tracks){
   if(t.local||seen.has(t.id))continue;seen.add(t.id);
   if(have.has(t.id)){const b=await getBlob(t.id).catch(()=>null);if(b)continue}
   targets.push(t);
  }
  if(!targets.length){setDlMsg(list.tracks.length?'Las canciones de esta playlist ya están descargadas.':'Esta playlist no tiene canciones.');return}
  setDlMsg('');setDlProg({done:0,total:targets.length,frac:0});
  let saved=downloads.slice(),ok=0,fail=0;
  for(let i=0;i<targets.length;i++){
   const t=targets[i];
   try{await download(t,f=>setDlProg({done:i,total:targets.length,frac:f}));saved=[t,...saved.filter(x=>x.id!==t.id)];setDownloads(()=>[...saved]);ok++}
   catch{fail++}
   setDlProg({done:i+1,total:targets.length,frac:0});
  }
  setDlProg(null);
  setDlMsg(fail?`${ok} descargadas y ${fail} no se pudieron descargar.`:`${ok} canciones descargadas.`);
 };
 const inList=!!P.cur&&list.tracks.some(t=>t.id===P.cur?.id),isPlaying=inList&&P.playing;
 return <><header className="top"><button className="ic" aria-label="Volver" onClick={()=>history.length>1?history.back():go('#/library')}><I n="back"/></button><h1>Playlist</h1><button className="ic" aria-label="Opciones" onClick={()=>setShowEdit(true)}><I n="more"/></button></header>
  <div className="hero" style={{'--img':(list.cover||list.tracks.find(t=>t.cover)?.cover)?`url("${list.cover||list.tracks.find(t=>t.cover)?.cover}")`:undefined} as CSSProperties}><PlaylistCover list={list} s="min(52vw,210px)" r={10}/><h1>{list.name}</h1><small>{list.tracks.length} canciones</small></div>
  <div className="actions"><button className="play" aria-label={isPlaying?'Pausar':'Reproducir todo'} disabled={!list.tracks.length} onClick={()=>{if(!list.tracks.length)return;if(inList)P.toggle();else P.play(list.tracks[0],list.tracks)}}><I n={isPlaying?'pause':'play'} s={26}/></button>
   <button className="btn ghost dlpl" disabled={!!dlProg||!list.tracks.length} onClick={runDownload}><I n="download" s={18}/>{dlProg?`Descargando ${Math.round(((dlProg.done+dlProg.frac)/dlProg.total)*100)}%`:'Descargar playlist'}</button>
  </div>
  {dlProg&&<p className="note">{dlProg.done} de {dlProg.total} canciones · se descargan una por una</p>}
  {dlMsg&&<p className="note">{dlMsg}</p>}
  {!list.tracks.length&&<p className="note">Todavía no agregaste canciones. Usá el menú de una canción → “Agregar a una playlist”.</p>}
  <List items={list.tracks} onRemove={t=>update(l=>({...l,tracks:l.tracks.filter(x=>x.id!==t.id)}))}/>
  {showEdit&&<Sheet title={list.name} close={()=>setShowEdit(false)}>
   <button className="opt" onClick={()=>{setShowEdit(false);setRename(true)}}><I n="more"/>Cambiar nombre</button>
   <button className="opt" onClick={()=>{setShowEdit(false);setEditCover(true)}}><I n="plus"/>Cambiar portada</button>
   <button className="opt" onClick={()=>{setShowEdit(false);setDel(true)}}><I n="trash"/>Eliminar playlist</button>
  </Sheet>}
  {rename&&<Ask title="Nombre de la playlist" init={list.name} cta="Guardar" close={()=>setRename(false)} ok={v=>update(l=>({...l,name:v}))}/>}
  {editCover&&<Sheet title="Portada de la playlist" close={()=>setEditCover(false)}>
   <label className="btn ghost file">Elegir de la galería<input type="file" accept="image/*" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{const data=await imageFromFile(f);update(l=>({...l,cover:data}))}catch{}setEditCover(false)}}/></label>
   {list.cover&&<button className="opt" onClick={()=>{update(l=>({...l,cover:undefined}));setEditCover(false)}}><I n="trash"/>Usar portada automática</button>}
  </Sheet>}
  {del&&<Confirm title="¿Eliminar esta playlist?" cta="Eliminar" close={()=>setDel(false)} ok={()=>{setPlaylists(p=>p.filter(l=>l.id!==id));go('#/library')}}/>}
 </>;
}

function Downloads(){
 const [downloads,setDownloads]=useStored<Track[]>('downloads',[]),[bytes,setBytes]=useState(0),P=usePlayer();
 useEffect(()=>{void usage().then(setBytes)},[downloads]);
 const remove=async(t:Track)=>{await delBlob(t.id);setDownloads(d=>d.filter(x=>x.id!==t.id))};
 const mb=(bytes/1024/1024).toFixed(1);
 return <><div className="card"><b>Descargas</b><p className="muted">{downloads.length} canciones · {mb} MB usados</p><p className="muted">Se reproducen sin conexión. La papelera borra el archivo del almacenamiento del teléfono.</p></div>
  {!downloads.length&&<p className="note">Todavía no descargaste canciones. Abrí el menú de una canción y elegí “Descargar”.</p>}
  <div>{downloads.map(t=><div className="row" key={t.id}><button className="hit" onClick={()=>downloads.length&&P.play(t,downloads)} aria-label={'Reproducir '+t.title}><Cover src={t.cover} t={t.title}/><span className="meta"><b>{t.title}</b><small>{t.artist} · Descargada</small></span></button><button className="ic" aria-label="Quitar descarga" onClick={()=>remove(t)}><I n="trash" s={20}/></button></div>)}</div>
 </>;
}

function QueueSheet({close}:{close:()=>void}){
 const P=usePlayer();
 return <Sheet title="Cola de reproducción" close={close}>
  {!P.queue.length&&<p className="muted">La cola está vacía.</p>}
  <div>{P.queue.map((t,i)=><div className={'qrow'+(P.cur?.id===t.id?' on':'')} key={t.id}>
   <button className="hit" onClick={()=>P.jump(i)}><Cover src={t.cover} s={44} t={t.title} r={4}/><span className="meta"><b>{t.title}</b><small>{t.artist}</small></span></button>
   <button className="ic" aria-label="Subir" disabled={i===0} onClick={()=>P.moveInQueue(i,i-1)}><I n="up" s={18}/></button>
   <button className="ic" aria-label="Bajar" disabled={i===P.queue.length-1} onClick={()=>P.moveInQueue(i,i+1)}><I n="down" s={18}/></button>
   <button className="ic" aria-label="Quitar de la cola" onClick={()=>P.removeFromQueue(t.id)}><I n="close" s={18}/></button>
  </div>)}</div>
 </Sheet>;
}

function Home(){
 const [history]=useStored<Track[]>('history',[]),[favorites]=useStored<Track[]>('favs',[]),[playlists]=useStored<PL[]>('playlists',[]),[recommended,setRecommended]=useState<Track[]>([]);
 const seeds=[...new Set([...history,...favorites].map(t=>(t.artist||'').replace(/\s*-\s*Topic$/i,'').trim()).filter(Boolean))].slice(0,3);
 const seedKey=seeds.join('|');
 useEffect(()=>{let active=true;
  // Recommendations follow what this person actually listens to: search the
  // artists from history/favorites, not a generic worldwide chart.
  const queries=seedKey?seedKey.split('|'):['top music hits','tendencias argentina'];
  Promise.all(queries.map(q=>fetchItems(q).catch(()=>[]))).then(groups=>{
   const seen=new Set([...history,...favorites].map(t=>t.id)),keys=new Set<string>(),out:Track[]=[];
   for(const item of groups.flat()){const t=toTrack(item);if(seen.has(t.id))continue;
    const k=(t.title+' '+t.artist).toLowerCase();if(keys.has(k))continue;keys.add(k);out.push(t);
    if(out.length>=16)break}
   if(active)setRecommended(out);
  }).catch(()=>{if(active)setRecommended([])});
  return()=>{active=false};
 },[seedKey]);
 const hour=new Date().getHours(),greeting=hour<12?'Buenos días':hour<20?'Buenas tardes':'Buenas noches';
 return <><header className="top"><h1>{greeting}</h1><button className="ic" aria-label="Ajustes" onClick={()=>go('#/settings')}><I n="gear"/></button></header>
  <div className="quick"><button onClick={()=>go('#/library')}><span className="qfav"><I n="heart" fill s={20}/></span>Favoritas<small>{favorites.length}</small></button>
   {playlists.slice(0,5).map(list=><button key={list.id} onClick={()=>go('#/playlist/'+encodeURIComponent(list.id))}><PlaylistCover list={list} s={48} r={4}/>{list.name}</button>)}
  </div>
  <Shelf title="Volver a escuchar" items={history.slice(0,12)}/>
  <Shelf title="Recomendadas" items={recommended}/>
  {favorites.length>0&&<section><h2>Favoritas</h2><List items={favorites}/></section>}
 </>;
}

function CreatePlaylist({close,ok}:{close:()=>void;ok:(name:string,cover?:string)=>void}){const [name,setName]=useState(''),[cover,setCover]=useState<string>(),[err,setErr]=useState('');
 return <Sheet title="Nueva playlist" close={close}>
  <input autoFocus placeholder="Nombre de la playlist" value={name} onChange={e=>setName(e.target.value)}/>
  {cover?<div className="coverpick"><img src={cover} alt="Portada de la playlist"/><button className="opt" onClick={()=>setCover(undefined)}><I n="trash"/>Quitar imagen</button></div>
   :<label className="btn ghost file">Elegir portada de la galería<input type="file" accept="image/*" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{setCover(await imageFromFile(f))}catch{setErr('No se pudo usar esa imagen')}}}/></label>}
  {err&&<p className="muted">{err}</p>}
  <p className="muted" style={{margin:'8px 0'}}>Si no elegís imagen, la portada se arma con las canciones de la playlist.</p>
  <button className="btn" disabled={!name.trim()} onClick={()=>{ok(name.trim(),cover||undefined);close()}}>Crear</button>
 </Sheet>;
}

function Library(){const [favorites]=useStored<Track[]>('favs',[]),[playlists,setPlaylists]=useStored<PL[]>('playlists',[]),[history]=useStored<Track[]>('history',[]),[mymusic]=useStored<Track[]>('mymusic',[]),[showCreate,setShowCreate]=useState(false),[tab,setTab]=useState<'favorites'|'playlists'|'history'|'downloads'|'local'>('favorites');
 const items=tab==='favorites'?favorites:tab==='history'?history:tab==='local'?mymusic:[];
 return <><header className="top"><h1>Biblioteca</h1><button className="ic" aria-label="Nueva playlist" onClick={()=>setShowCreate(true)}><I n="plus"/></button></header>
  <div className="chips"><button className={tab==='favorites'?'on':''} onClick={()=>setTab('favorites')}>Favoritas</button><button className={tab==='playlists'?'on':''} onClick={()=>setTab('playlists')}>Playlists</button><button className={tab==='local'?'on':''} onClick={()=>setTab('local')}>Mi música</button><button className={tab==='downloads'?'on':''} onClick={()=>setTab('downloads')}>Descargas</button><button className={tab==='history'?'on':''} onClick={()=>setTab('history')}>Historial</button></div>
  {tab==='playlists'&&<><div>{playlists.map(list=><PlaylistRow key={list.id} list={list}/>)}</div>{!playlists.length&&<p className="note">Creá una playlist para organizar tus canciones.</p>}</>}
  {tab==='downloads'&&<Downloads/>}
  {(tab==='favorites'||tab==='history'||tab==='local')&&<List items={items}/>}
  {(tab==='favorites'||tab==='history')&&!items.length&&<p className="note">Todavía no hay canciones en esta sección.</p>}
  {tab==='local'&&!mymusic.length&&<p className="note">Importá tus MP3/MP4 desde Ajustes → Mi música.</p>}
  {showCreate&&<CreatePlaylist close={()=>setShowCreate(false)} ok={(name,cover)=>setPlaylists(current=>[...current,{id:crypto.randomUUID(),name,cover,tracks:[]}])}/>}
 </>;
}

function Lyrics(){const player=usePlayer(),{r,st}=useLyrics(player.cur,player.dur,true),[active,setActive]=useState(-1),box=useRef<HTMLDivElement|null>(null);
 // Flatten the synced lines and add a music note for long instrumental gaps,
 // the way Spotify shows instrumental breaks.
 const items:{t:number;s:string;inter?:boolean;idx?:number}[]=[];
 if(r?.synced)r.synced.forEach((line,index)=>{
  if(index>0&&line.t-r.synced![index-1].t>=10)items.push({t:r.synced![index-1].t+0.01,s:'',inter:true});
  items.push({t:line.t,s:line.s,idx:index});
 });
 useEffect(()=>{
  if(!items.length){setActive(-1);return}
  let i=-1;
  for(let k=0;k<items.length;k++){if(items[k].t<=player.t+0.15)i=k;else break}
  setActive(i);
 },[player.t,r]);
 useEffect(()=>{
  if(active<0)return;
  const el=box.current?.children[active] as HTMLElement|undefined;
  el?.scrollIntoView({block:'center',behavior:'smooth'});
 },[active]);
 if(st==='load'||st==='idle')return <p className="note">Buscando letra…</p>;
 if(st==='err')return <p className="note">No se pudo buscar la letra. Revisá tu conexión.</p>;
 if(!r)return <p className="note">No hay letra de esta canción en LRCLIB.</p>;
 return <div className="lyr" ref={box}>{r.synced?items.map((it,i)=>it.inter
  ?<p key={'gap'+i} className={'inter'+(i===active?' on':'')}><I n="music" s={26}/></p>
  :<p key={it.idx} className={i===active?'on':''} onClick={()=>player.seek(it.t)}>{it.s||'♪'}</p>)
  :<p className="plain">{r.plain}</p>}</div>;
}

function FullPlayer({close}:{close:()=>void}){
 const p=usePlayer(),[showLyrics,setShowLyrics]=useState(false),[showQueue,setShowQueue]=useState(false),[menu,setMenu]=useState(false),[pick,setPick]=useState(false),[fav,toggleFav]=useFav(p.cur);
 const [dls,setDls]=useStored<Track[]>('downloads',[]),[pls,setPls]=useStored<PL[]>('playlists',[]),[pr,setPr]=useState<number|null>(null),[msg,setMsg]=useState('');
 useEffect(()=>pushBack(close),[close]);
 const cur=p.cur;
 if(!cur)return null;
 const pct=p.dur?Math.min(100,p.t/p.dur*100):0,dl=dls.some(x=>x.id===cur.id);
 const save=async()=>{setMenu(false);setPr(0);setMsg('');try{await download(cur,setPr);setDls(d=>[cur,...d.filter(x=>x.id!==cur.id)]);setMsg('Descargada')}catch{setMsg('No se pudo descargar')}setPr(null)};
 const unsave=async()=>{await delBlob(cur.id);setDls(d=>d.filter(x=>x.id!==cur.id));setMenu(false)};
 return <>
  <div className="full" style={{'--img':cur.cover?`url("${cur.cover}")`:undefined} as CSSProperties}>
   <div className="top">
    <button className="ic" aria-label="Cerrar reproductor" onClick={close}><I n="down"/></button>
    <small>Reproduciendo</small>
    <button className="ic" aria-label="Letras" onClick={()=>setShowLyrics(true)}><I n="lyrics"/></button>
    <button className="ic" aria-label="Más opciones" onClick={()=>setMenu(true)}><I n="more"/></button>
   </div>
   <Cover src={cur.cover} s="min(78vw,340px)" t={cur.title} r={14}/>
   <div className="np"><div><b>{cur.title}</b><small>{p.err||cur.artist}{dl&&' · Descargada'}{pr!==null&&` · ${Math.round(pr*100)}%`}{msg&&` · ${msg}`}</small></div>
    <button className="ic" aria-label={fav?'Quitar de favoritos':'Agregar a favoritos'} onClick={toggleFav}><span className={fav?'lit':''}><I n="heart" fill={fav}/></span></button>
   </div>
   <input className="seek" type="range" min={0} max={p.dur||0} step="0.1" value={Math.min(p.t,p.dur||p.t)} aria-label="Progreso de la canción" onChange={e=>p.seek(Number(e.target.value))} style={{'--p':pct+'%'} as CSSProperties}/>
   <div className="times"><small>{fmt(p.t)}</small><small>{fmt(p.dur)}</small></div>
   <div className="ctrl">
    <button className="ic" aria-label="Repetir" onClick={p.cycle}><span className={p.repeat!=='off'?'lit':''}><I n="repeat"/></span></button>
    <button className="ic" aria-label="Anterior" onClick={p.prev}><I n="prev" s={30}/></button>
    <button className="play big" aria-label={p.playing?'Pausar':'Reproducir'} onClick={p.toggle}><I n={p.playing?'pause':'play'} s={34}/></button>
    <button className="ic" aria-label="Siguiente" onClick={p.next}><I n="next" s={30}/></button>
    <button className="ic" aria-label="Cola" onClick={()=>setShowQueue(true)}><span className="qbadge"><I n="queue"/>{p.queue.length>0&&<sup>{p.queue.length}</sup>}</span></button>
   </div>
  </div>
  {showLyrics&&<Sheet title={cur.title} close={()=>setShowLyrics(false)}><Lyrics/></Sheet>}
  {showQueue&&<QueueSheet close={()=>setShowQueue(false)}/>}
  {menu&&<Sheet title={cur.title} close={()=>setMenu(false)}>{!pick?<>
   <button className="opt" onClick={()=>{toggleFav();setMenu(false)}}><I n="heart" fill={fav}/>{fav?'Quitar de favoritos':'Agregar a favoritos'}</button>
   <button className="opt" onClick={()=>{setMenu(false);close();location.hash='#/artist/'+encodeURIComponent(cur.artist)}}><I n="search"/>Ver artista</button>
   <button className="opt" onClick={()=>{p.playNext(cur);setMenu(false)}}><I n="next"/>Reproducir a continuación</button>
   <button className="opt" onClick={()=>setPick(true)}><I n="plus"/>Agregar a una playlist</button>
   {!cur.local&&(dl?<button className="opt" onClick={unsave}><I n="trash"/>Eliminar del dispositivo</button>:<button className="opt" onClick={save}><I n="download"/>Descargar para usar sin conexión</button>)}
   <button className="opt" onClick={()=>{setMenu(false);setShowQueue(true)}}><I n="queue"/>Ver cola de reproducción</button>
  </>:<>{pls.length?pls.map(l=><button key={l.id} className="opt" onClick={()=>{setPls(ps=>ps.map(x=>x.id===l.id&&!x.tracks.some(y=>y.id===cur.id)?{...x,tracks:[...x.tracks,cur]}:x));setPick(false);setMenu(false)}}><PlaylistCover list={l} s={40}/>{l.name}</button>):<p className="muted">Creá una playlist desde Biblioteca.</p>}</>}</Sheet>}
 </>;
}

function PlayerDock(){const player=usePlayer(),[showLyrics,setShowLyrics]=useState(false),[full,setFull]=useState(false),[showAdd,setShowAdd]=useState(false);
 if(!player.cur)return null;
 return <>
  <div className="mini"><button className="hit" aria-label="Abrir reproductor" onClick={()=>setFull(true)}><Cover src={player.cur.cover} s={44} t={player.cur.title} r={4}/><span className="meta"><b>{player.cur.title}</b><small>{player.err||player.cur.artist}</small></span></button>
   <button className="ic" aria-label="Anterior" onClick={player.prev}><I n="prev" s={21}/></button>
   <button className="ic" aria-label={player.playing?'Pausar':'Reproducir'} onClick={player.toggle}><I n={player.playing?'pause':'play'} s={22}/></button>
   <button className="ic" aria-label="Siguiente" onClick={player.next}><I n="next" s={21}/></button>
   <button className="ic" aria-label="Letra" onClick={()=>setShowLyrics(true)}><I n="lyrics" s={21}/></button>
   <button className="ic" aria-label="Agregar a una playlist" onClick={()=>setShowAdd(true)}><I n="plus" s={20}/></button>
   <i className="bar" style={{width:(player.dur?player.t/player.dur*100:0)+'%'}}/>
  </div>
  {full&&<FullPlayer close={()=>setFull(false)}/>}
  {showLyrics&&<Sheet title={player.cur.title} close={()=>setShowLyrics(false)}><Lyrics/></Sheet>}
  {showAdd&&<Sheet title="Agregar a una playlist" close={()=>setShowAdd(false)}><PlaylistOptions track={player.cur} onDone={()=>setShowAdd(false)}/></Sheet>}
 </>;
}

function audioDuration(file:File):Promise<number>{
 return new Promise(resolve=>{
  const url=URL.createObjectURL(file),au=new Audio();
  au.preload='metadata';
  au.onloadedmetadata=()=>{resolve(isFinite(au.duration)?au.duration:0);URL.revokeObjectURL(url)};
  au.onerror=()=>{resolve(0);URL.revokeObjectURL(url)};
  au.src=url;
 });
}

function Settings(){
 const [autoplay,setAutoplay]=useState(localStorage.getItem('autoplay')!=='0');
 const [mymusic,setMymusic]=useStored<Track[]>('mymusic',[]),[msg,setMsg]=useState('');
 const importFiles=async(files:FileList|null)=>{
  if(!files?.length)return;
  const added:Track[]=[];
  for(const file of Array.from(files)){
   const id='local:'+crypto.randomUUID();
   try{
    const dur=await audioDuration(file);
    await putBlob(id,file);
    added.push({id,title:file.name.replace(/\.[^.]+$/,''),artist:'Mi música',src:'local',local:true,dur});
   }catch{}
  }
  if(added.length)setMymusic(m=>[...added,...m]);
  setMsg(added.length?`${added.length} canción(es) agregadas a Mi música.`:'No se pudo importar ese archivo.');
 };
 const removeLocal=async(t:Track)=>{await delBlob(t.id);setMymusic(m=>m.filter(x=>x.id!==t.id))};
 return <><header className="top"><button className="ic" aria-label="Volver" onClick={()=>history.length>1?history.back():go('#/')}><I n="back"/></button><h1>Ajustes</h1></header>
  <div className="card"><label className="switch"><span>Reproducir la siguiente canción automáticamente</span><input type="checkbox" checked={autoplay} onChange={event=>{setAutoplay(event.target.checked);localStorage.setItem('autoplay',event.target.checked?'1':'0')}}/></label>
   <p className="muted">Las letras disponibles se consultan en LRCLIB.</p>
  </div>
  <div className="card"><b>Mi música</b>
   <p className="muted">Agregá tus propios MP3, M4A o MP4. Quedan solo en este teléfono: no se publican.</p>
   <label className="btn ghost file">Elegir archivos de música<input type="file" accept="audio/*,video/mp4,.mp3,.m4a,.mp4,.wav,.ogg" multiple onChange={e=>importFiles(e.target.files)}/></label>
   {msg&&<p className="muted">{msg}</p>}
  </div>
  {mymusic.length>0&&<div className="card"><b>Tus canciones</b>
   {mymusic.map(t=><div className="row" key={t.id}><Cover src={t.cover} s={44} t={t.title} r={4}/><span className="meta"><b>{t.title}</b><small>Mi música</small></span><button className="ic" aria-label="Quitar" onClick={()=>removeLocal(t)}><I n="trash" s={20}/></button></div>)}
  </div>}
 </>;
}

function AppShell(){const [route,setRoute]=useState(location.hash||'#/'),online=useOnline();
 useEffect(()=>{const update=()=>{setRoute(location.hash||'#/');scrollTo(0,0)};addEventListener('hashchange',update);return()=>removeEventListener('hashchange',update)},[]);
 const tabs:[string,string,string][]=[['#/','Inicio','home'],['#/explore','Explorar','explore'],['#/search','Buscar','search'],['#/library','Biblioteca','library']];
 const artistMatch=route.match(/^#\/artist\/(.+)$/),playlistMatch=route.match(/^#\/playlist\/(.+)$/);
 const page=route==='#/search'?<Search/>:route==='#/explore'?<Explore/>:route==='#/library'?<Library/>:route==='#/settings'?<Settings/>:
  artistMatch?<ArtistPage name={decodeURIComponent(artistMatch[1])}/>:
  playlistMatch?<PlaylistPage id={decodeURIComponent(playlistMatch[1])}/>:<Home/>;
 return <div className="app">{!online&&<div className="offline">Sin conexión</div>}<main key={route}>{page}</main>
  <div className="dock"><PlayerDock/><nav>{tabs.map(([href,label,icon])=><a key={href} href={href} className={(route===href||(route==='#/'&&href==='#/'))?'on':''}><I n={icon}/>{label}</a>)}</nav></div>
 </div>;
}

export default function App(){
 // Android 13+ needs the POST_NOTIFICATIONS runtime permission before the
 // foreground-service media notification can appear in the shade.
 useEffect(()=>{LocalNotifications.checkPermissions().then(p=>p.display==='granted'?null:LocalNotifications.requestPermissions()).catch(()=>{});},[]);
 // Android hardware back: close the top overlay, otherwise return to Home,
 // and only minimize the app when already at Home (never exit abruptly).
 useEffect(()=>{
  let listener:{remove:()=>void}|undefined;
  NativeApp.addListener('backButton',()=>{
   if(runBack())return;
   const hash=location.hash;
   if(hash&&hash!=='#/'&&hash!=='#'){
    // Return to the previous in-app screen when possible; otherwise Home.
    if(history.length>1)history.back();else location.hash='#/';
    return;
   }
   NativeApp.minimizeApp().catch(()=>{});
  }).then(l=>{listener=l}).catch(()=>{});
  return ()=>{listener?.remove()};
 },[]);
 return <PlayerProvider><AppShell/></PlayerProvider>
}
