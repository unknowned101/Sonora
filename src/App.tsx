import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {Track,PL} from './lib/types';
import {PlayerProvider,usePlayer} from './player';
import {useStored} from './lib/store';
import {fetchItems} from './services/catalogAdapter';
import type {CatalogItem} from './services/catalogAdapter';
import {useLyrics} from './lib/lyrics';
import {LocalNotifications} from '@capacitor/local-notifications';
import {App as NativeApp} from '@capacitor/app';
import {pushBack,runBack} from './lib/back';
import {I,Cover,List,Shelf,Sheet,fmt,useFav,PlaylistCover} from './ui';

const go=(hash:string)=>{location.hash=hash};
const toTrack=(item:CatalogItem):Track=>({
 id:item.id,title:item.title,artist:item.artist,cover:item.coverUrl||undefined,
 dur:item.duration,src:'adapter',resolve:true,audio:item.audioUrl||undefined
});

function useOnline(){const [online,setOnline]=useState(navigator.onLine);
 useEffect(()=>{const update=()=>setOnline(navigator.onLine);addEventListener('online',update);addEventListener('offline',update);
  return()=>{removeEventListener('online',update);removeEventListener('offline',update)}},[]);
 return online}

function CatalogSearch({query,placeholder='Buscar canciones o artistas'}:{query:string;placeholder?:string}){
 const [items,setItems]=useState<Track[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),online=useOnline();
 useEffect(()=>{
  let active=true;
  if(!query.trim()||!online){setItems([]);setBusy(false);return}
  const timer=setTimeout(()=>{
   setBusy(true);setError('');
   // Pass the user's query through unchanged; this is the only catalog search.
   fetchItems(query).then(results=>{if(active)setItems(results.map(toTrack))})
    .catch(()=>{if(active){setItems([]);setError('No se pudo completar la búsqueda. Revisá tu conexión.')}})
    .finally(()=>{if(active)setBusy(false)});
  },300);
  return()=>{active=false;clearTimeout(timer)};
 },[query,online]);
 return <>
  {!online&&<p className="note">La búsqueda necesita conexión a Internet.</p>}
  {busy&&<p className="note">Buscando…</p>}
  {error&&<p className="note">{error}</p>}
  {!busy&&!error&&query.trim()&&items.length===0&&online&&<p className="note">Sin resultados para “{query}”.</p>}
  {items.length>0&&<List items={items}/>}
 </>;
}

function Search(){const [query,setQuery]=useState('');
 return <><header className="top"><h1>Buscar</h1></header>
  <label className="field"><I n="search" s={20}/><input autoFocus placeholder="Canciones o artistas" value={query} onChange={e=>setQuery(e.target.value)}/>
   {query&&<button className="ic" aria-label="Borrar" onClick={()=>setQuery('')}><I n="close" s={18}/></button>}
  </label>
  <CatalogSearch query={query}/>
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

function Home(){const [history]=useStored<Track[]>('history',[]),[favorites]=useStored<Track[]>('favs',[]),[playlists]=useStored<PL[]>('playlists',[]),[recommended,setRecommended]=useState<Track[]>([]);
 useEffect(()=>{let active=true;
  fetchItems('top music hits').then(items=>{if(active)setRecommended(items.map(toTrack))}).catch(()=>{if(active)setRecommended([])});
  return()=>{active=false};
 },[]);
 const hour=new Date().getHours(),greeting=hour<12?'Buenos días':hour<20?'Buenas tardes':'Buenas noches';
 return <><header className="top"><h1>{greeting}</h1><button className="ic" aria-label="Ajustes" onClick={()=>go('#/settings')}><I n="gear"/></button></header>
  <div className="quick"><button onClick={()=>go('#/library')}><span className="qfav"><I n="heart" fill s={20}/></span>Favoritas<small>{favorites.length}</small></button>
   {playlists.slice(0,5).map(list=><button key={list.id} onClick={()=>go('#/library')}><PlaylistCover list={list} s={48} r={4}/>{list.name}</button>)}
  </div>
  <Shelf title="Volver a escuchar" items={history.slice(0,12)}/>
  <Shelf title="Recomendadas" items={recommended}/>
  {favorites.length>0&&<section><h2>Favoritas</h2><List items={favorites}/></section>}
 </>;
}

function CreatePlaylist({close,ok}:{close:()=>void;ok:(name:string,cover?:string)=>void}){const [name,setName]=useState(''),[cover,setCover]=useState('');
 return <Sheet title="Nueva playlist" close={close}>
  <input autoFocus placeholder="Nombre de la playlist" value={name} onChange={e=>setName(e.target.value)}/>
  <input placeholder="URL de portada (opcional)" value={cover} onChange={e=>setCover(e.target.value)}/>
  <p className="muted" style={{margin:'8px 0'}}>Si no elegís imagen, la portada se arma con las canciones de la playlist.</p>
  <button className="btn" disabled={!name.trim()} onClick={()=>{ok(name.trim(),cover.trim()||undefined);close()}}>Crear</button>
 </Sheet>;
}

function Library(){const [favorites,setFavorites]=useStored<Track[]>('favs',[]),[playlists,setPlaylists]=useStored<PL[]>('playlists',[]),[history]=useStored<Track[]>('history',[]),[showCreate,setShowCreate]=useState(false),[tab,setTab]=useState<'favorites'|'playlists'|'history'>('favorites');
 const items=tab==='favorites'?favorites:tab==='history'?history:playlists.flatMap(list=>list.tracks);
 return <><header className="top"><h1>Biblioteca</h1><button className="ic" aria-label="Nueva playlist" onClick={()=>setShowCreate(true)}><I n="plus"/></button></header>
  <div className="chips"><button className={tab==='favorites'?'on':''} onClick={()=>setTab('favorites')}>Favoritas</button><button className={tab==='playlists'?'on':''} onClick={()=>setTab('playlists')}>Playlists</button><button className={tab==='history'?'on':''} onClick={()=>setTab('history')}>Historial</button></div>
  {tab==='playlists'&&playlists.map(list=><section key={list.id}><div className="plhead"><PlaylistCover list={list} s={72}/><h2>{list.name}</h2></div><List items={list.tracks}/></section>)}
  {tab!=='playlists'&&<List items={items}/>}
  {!items.length&&tab!=='playlists'&&<p className="note">Todavía no hay canciones en esta sección.</p>}
  {tab==='playlists'&&!playlists.length&&<p className="note">Creá una playlist para organizar tus canciones.</p>}
  {showCreate&&<CreatePlaylist close={()=>setShowCreate(false)} ok={(name,cover)=>setPlaylists(current=>[...current,{id:crypto.randomUUID(),name,cover,tracks:[]}])}/>}
 </>;
}

function Lyrics(){const player=usePlayer(),{r,st}=useLyrics(player.cur,player.dur,true),[active,setActive]=useState(-1),box=useRef<HTMLDivElement|null>(null);
 useEffect(()=>{
  if(!r?.synced){setActive(-1);return}
  let i=-1;
  for(let k=0;k<r.synced.length;k++){if(r.synced[k].t<=player.t+0.15)i=k;else break}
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
 return <div className="lyr" ref={box}>{r.synced?r.synced.map((line,index)=><p key={index} className={index===active?'on':''} onClick={()=>player.seek(line.t)}>{line.s||'♪'}</p>):<p className="plain">{r.plain}</p>}</div>;
}

function FullPlayer({close}:{close:()=>void}){const p=usePlayer(),[showLyrics,setShowLyrics]=useState(false),[fav,toggleFav]=useFav(p.cur);
 useEffect(()=>pushBack(close),[close]);
 if(!p.cur)return null;
 const pct=p.dur?Math.min(100,p.t/p.dur*100):0;
 return <>
  <div className="full" style={{'--img':p.cur.cover?`url("${p.cur.cover}")`:undefined} as CSSProperties}>
   <div className="top">
    <button className="ic" aria-label="Cerrar reproductor" onClick={close}><I n="down"/></button>
    <small>Reproduciendo</small>
    <button className="ic" aria-label="Letras" onClick={()=>setShowLyrics(true)}><I n="lyrics"/></button>
   </div>
   <Cover src={p.cur.cover} s="min(78vw,340px)" t={p.cur.title} r={14}/>
   <div className="np"><div><b>{p.cur.title}</b><small>{p.err||p.cur.artist}</small></div>
    <button className="ic" aria-label={fav?'Quitar de favoritos':'Agregar a favoritos'} onClick={toggleFav}><span className={fav?'lit':''}><I n="heart" fill={fav}/></span></button>
   </div>
   <input className="seek" type="range" min={0} max={p.dur||0} step="0.1" value={Math.min(p.t,p.dur||p.t)} aria-label="Progreso de la canción" onChange={e=>p.seek(Number(e.target.value))} style={{'--p':pct+'%'} as CSSProperties}/>
   <div className="times"><small>{fmt(p.t)}</small><small>{fmt(p.dur)}</small></div>
   <div className="ctrl">
    <button className="ic" aria-label="Repetir" onClick={p.cycle}><span className={p.repeat!=='off'?'lit':''}><I n="repeat"/></span></button>
    <button className="ic" aria-label="Anterior" onClick={p.prev}><I n="prev" s={30}/></button>
    <button className="play big" aria-label={p.playing?'Pausar':'Reproducir'} onClick={p.toggle} disabled={p.loading&&!p.playing}><I n={p.playing?'pause':'play'} s={34}/></button>
    <button className="ic" aria-label="Siguiente" onClick={p.next}><I n="next" s={30}/></button>
    <button className="ic" aria-label="Cola" onClick={()=>setShowLyrics(true)}><I n="queue"/></button>
   </div>
  </div>
  {showLyrics&&<Sheet title={p.cur.title} close={()=>setShowLyrics(false)}><Lyrics/></Sheet>}
 </>;
}

function PlayerDock(){const player=usePlayer(),[showLyrics,setShowLyrics]=useState(false),[full,setFull]=useState(false);
 if(!player.cur)return null;
 return <>
  <div className="mini"><button className="hit" aria-label="Abrir reproductor" onClick={()=>setFull(true)}><Cover src={player.cur.cover} s={44} t={player.cur.title} r={4}/><span className="meta"><b>{player.cur.title}</b><small>{player.err||player.cur.artist}</small></span></button>
   <button className="ic" aria-label="Letra" onClick={()=>setShowLyrics(true)}><I n="lyrics"/></button>
   <button className="ic" aria-label={player.playing?'Pausar':'Reproducir'} onClick={player.toggle}><I n={player.playing?'pause':'play'}/></button>
   <i className="bar" style={{width:(player.dur?player.t/player.dur*100:0)+'%'}}/>
  </div>
  {full&&<FullPlayer close={()=>setFull(false)}/>}
  {showLyrics&&<Sheet title={player.cur.title} close={()=>setShowLyrics(false)}><Lyrics/></Sheet>}
 </>;
}

function Settings(){const [autoplay,setAutoplay]=useState(localStorage.getItem('autoplay')!=='0');
 return <><header className="top"><button className="ic" aria-label="Volver" onClick={()=>history.back()}><I n="back"/></button><h1>Ajustes</h1></header>
  <div className="card"><label className="switch"><span>Reproducir la siguiente canción automáticamente</span><input type="checkbox" checked={autoplay} onChange={event=>{setAutoplay(event.target.checked);localStorage.setItem('autoplay',event.target.checked?'1':'0')}}/></label>
   <p className="muted">Las letras disponibles se consultan en LRCLIB.</p>
  </div>
 </>;
}

function AppShell(){const [route,setRoute]=useState(location.hash||'#/'),online=useOnline();
 useEffect(()=>{const update=()=>{setRoute(location.hash||'#/');scrollTo(0,0)};addEventListener('hashchange',update);return()=>removeEventListener('hashchange',update)},[]);
 const tabs:[string,string,string][]=[['#/','Inicio','home'],['#/explore','Explorar','explore'],['#/search','Buscar','search'],['#/library','Biblioteca','library']];
 const page=route==='#/search'?<Search/>:route==='#/explore'?<Explore/>:route==='#/library'?<Library/>:route==='#/settings'?<Settings/>:<Home/>;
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
