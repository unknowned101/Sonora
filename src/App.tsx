import {useEffect,useRef,useState} from 'react';
import {Track,PL} from './lib/types';import {PlayerProvider,usePlayer,playable} from './player';
import {useStored,putBlob,delBlob,usage} from './lib/store';import {latest,sbSearch} from './lib/supabase';
import {jamendo,mb,dedupe,audius,audiusTrending} from './lib/catalog';
import {fetchItems,CatalogItem} from './services/catalogAdapter';import {mergeResults} from './lib/merge';
import {useLyrics} from './lib/lyrics';import {MYLIST} from './lib/mylist';import {Found,pick} from './lib/match';import {youtubeLink} from './lib/catalog';import {I,Cover,List,Row,Shelf,Sheet,Ask,Confirm,fmt,useFav} from './ui';import Admin from './Admin';

const go=(h:string)=>{location.hash=h};
const useOnline=()=>{const [o,s]=useState(navigator.onLine);useEffect(()=>{const f=()=>s(navigator.onLine);addEventListener('online',f);addEventListener('offline',f);
 return()=>{removeEventListener('online',f);removeEventListener('offline',f)}},[]);return o};
const safe=(p:Promise<Track[]>)=>p.catch(()=>[] as Track[]);
const GENRES:{n:string;q?:string;g?:string;j:string}[]=[{n:'Phonk',q:'phonk',j:'phonk'},{n:'Electrónica',g:'Electronic',j:'electronic'},{n:'Slowed',q:'slowed',j:'chillout'},
 {n:'Indie',q:'indie',j:'indie'},{n:'Alternative',g:'Alternative',j:'alternative'},{n:'Hip-Hop',g:'Hip-Hop/Rap',j:'hiphop'},{n:'Lo-fi',g:'Lo-Fi',j:'lofi'},
 {n:'Experimental',g:'Experimental',j:'experimental'},{n:'Videojuegos',q:'video game music',j:'videogame'},{n:'Anime',q:'anime',j:'anime'},{n:'Rock',g:'Rock',j:'rock'},{n:'Ambient',g:'Ambient',j:'ambient'}];

function Home(){const on=useOnline(),[hist]=useStored<Track[]>('history',[]),[pls]=useStored<PL[]>('playlists',[]),[favs]=useStored<Track[]>('favs',[]),
 [s,setS]=useState<Record<string,Track[]>>({});
 useEffect(()=>{if(!on)return;const put=(k:string)=>(v:Track[])=>setS(o=>({...o,[k]:v}));
  safe(latest()).then(put('sb'));safe(audiusTrending()).then(put('au'));safe(audiusTrending('Electronic')).then(put('el'));safe(jamendo({order:'popularity_month'})).then(put('jm'))},[on]);
 const h=new Date().getHours(),hi=h<12?'Buenos días':h<20?'Buenas tardes':'Buenas noches';
 return <><header className="top"><h1>{hi}</h1><button className="ic" aria-label="Ajustes" onClick={()=>go('#/settings')}><I n="gear"/></button></header>
  <div className="quick"><button onClick={()=>go('#/pl/favs')}><span className="qfav"><I n="heart" fill s={20}/></span>Favoritas<small>{favs.length}</small></button>
   {pls.slice(0,5).map(p=><button key={p.id} onClick={()=>go('#/pl/'+p.id)}><Cover src={p.tracks[0]?.cover} s={48} t={p.name} r={4}/>{p.name}</button>)}</div>
  {!on&&<p className="note">Sin conexión. Tu biblioteca, descargas e importadas siguen disponibles.</p>}
  <Shelf title="Volver a escuchar" items={hist.slice(0,12)}/><Shelf title="Publicado en SONORA" items={s.sb||[]}/>
  <Shelf title="Tendencias de la semana en Audius" items={s.au||[]}/><Shelf title="Electrónica en Audius" items={s.el||[]}/><Shelf title="Populares en Jamendo" items={s.jm||[]}/></>}

function Explore(){const [g,setG]=useState<typeof GENRES[0]>(),[r,setR]=useState<Track[]>([]),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!g)return;setBusy(true);setR([]);
  Promise.all([safe(g.g?audiusTrending(g.g):audius(g.q!)),safe(jamendo({tags:g.j,order:'popularity_total'}))]).then(([a,b])=>{setR(dedupe([...a,...b]));setBusy(false)})},[g]);
 if(!g)return <><header className="top"><h1>Explorar</h1></header><div className="genres">{GENRES.map((x,i)=><button key={x.n} className={'g'+(i%4)} onClick={()=>setG(x)}>{x.n}</button>)}</div></>;
 return <><header className="top"><button className="ic" aria-label="Volver" onClick={()=>setG(undefined)}><I n="back"/></button><h1>{g.n}</h1></header>
  {busy?<p className="note">Buscando {g.n.toLowerCase()} en Audius y Jamendo…</p>:!r.length&&<p className="note">No hay resultados reproducibles para este género ahora.</p>}<List items={r}/></>}

function Search(){const [q,setQ]=useState(''),[r,setR]=useState<Track[]>([]),[pg,setPg]=useState(0),[busy,setBusy]=useState(false),[f,setF]=useState('all'),on=useOnline();
 useEffect(()=>{setPg(0)},[q]);
 const [ad,setAd]=useState<CatalogItem[]>([]);
 useEffect(()=>{setAd([]);if(q.trim().length<2||!on)return;let live=true;
  const h=setTimeout(()=>{fetchItems(q).then(x=>{if(live)setAd(x)}).catch(()=>{})},450);return()=>{live=false;clearTimeout(h)}},[q,on]);
 useEffect(()=>{if(q.trim().length<2){setR([]);return}if(!on)return;
  const h=setTimeout(async()=>{setBusy(true);const x=await Promise.all([safe(sbSearch(q,pg)),safe(audius(q,pg)),safe(jamendo({search:q,offset:pg*30})),safe(mb(q,pg))]);
   setR(p=>dedupe([...(pg?p:[]),...x.flat()]));setBusy(false)},450);return()=>clearTimeout(h)},[q,pg,on]);
 const all=mergeResults(ad,r),shown=all.filter(t=>f==='all'||(f==='play'?playable(t):!playable(t)));
 return <><header className="top"><h1>Buscar</h1></header>
  <label className="field"><I n="search" s={20}/><input placeholder="Canciones o artistas" value={q} onChange={e=>setQ(e.target.value)}/>{q&&<button className="ic" aria-label="Borrar" onClick={()=>setQ('')}><I n="close" s={18}/></button>}</label>
  {all.length>0&&<div className="chips">{[['all','Todo'],['play','Se pueden escuchar'],['info','Solo información']].map(([k,n])=><button key={k} className={f===k?'on':''} onClick={()=>setF(k)}>{n}</button>)}</div>}
  {!on&&<p className="note">La búsqueda necesita conexión a Internet.</p>}{busy&&<p className="note">Buscando en SONORA, Audius, Jamendo y MusicBrainz…</p>}
  {!busy&&q.length>1&&!all.length&&on&&<p className="note">Sin resultados para “{q}”. Probá con el nombre del artista.</p>}
  <List items={shown}/>{r.length>0&&<button className="btn ghost" onClick={()=>setPg(pg+1)}>Cargar más</button>}</>}

function Library(){const [tab,setTab]=useStored<string>('libtab','pls'),[pls,setPls]=useStored<PL[]>('playlists',[]),[favs]=useStored<Track[]>('favs',[]),
 [dls]=useStored<Track[]>('downloads',[]),[loc,setLoc]=useStored<Track[]>('local',[]),[hist]=useStored<Track[]>('history',[]),[ask,setAsk]=useState(false),
 [files,setFiles]=useState<File[]>([]),[ar,setAr]=useState(''),[cv,setCv]=useState<File>(),[fq,setFq]=useState('');
 async function imp(){const cover=cv?await new Promise<string>(r=>{const d=new FileReader();d.onload=()=>r(d.result as string);d.readAsDataURL(cv)}):undefined;
  for(const x of files){const id='local:'+crypto.randomUUID();await putBlob(id,x);
   setLoc(l=>[{id,title:x.name.replace(/\.[^.]+$/,''),artist:ar||'Desconocido',cover,src:'local',local:true},...l])}setFiles([]);setAr('');setCv(undefined)}
 const T=[['pls','Playlists'],['dls','Descargas'],['loc','Importadas'],['hist','Historial']],m=(l:Track[])=>l.filter(t=>(t.title+t.artist).toLowerCase().includes(fq.toLowerCase()));
 return <><header className="top"><h1>Biblioteca</h1><button className="ic" aria-label="Nueva playlist" onClick={()=>setAsk(true)}><I n="plus"/></button></header>
  <div className="chips">{T.map(([k,n])=><button key={k} className={tab===k?'on':''} onClick={()=>setTab(()=>k)}>{n}</button>)}</div>
  {tab!=='pls'&&<label className="field"><I n="search" s={18}/><input placeholder="Filtrar" value={fq} onChange={e=>setFq(e.target.value)}/></label>}
  {tab==='pls'&&<div><button className="lrow" onClick={()=>go('#/mylist')}><span className="qfav big"><I n="search"/></span><span className="meta"><b>Mi lista de canciones</b><small>Buscar mis favoritas en SONORA</small></span></button><button className="lrow" onClick={()=>go('#/pl/favs')}><span className="qfav big"><I n="heart" fill/></span><span className="meta"><b>Canciones favoritas</b><small>Playlist · {favs.length} canciones</small></span></button>
   {pls.map(p=><button key={p.id} className="lrow" onClick={()=>go('#/pl/'+p.id)}><Cover src={p.tracks[0]?.cover} s={64} t={p.name}/><span className="meta"><b>{p.name}</b><small>Playlist · {p.tracks.length} canciones</small></span></button>)}
   {!pls.length&&<p className="note">Tocá + arriba para crear tu primera playlist.</p>}</div>}
  {tab==='dls'&&(dls.length?<List items={m(dls)}/>:<p className="note">Las canciones que descargues desde el menú ⋮ aparecen acá y se escuchan sin Internet.</p>)}
  {tab==='hist'&&(hist.length?<List items={m(hist)}/>:<p className="note">Lo que escuches va a aparecer acá.</p>)}
  {tab==='loc'&&<><div className="card"><label className="btn ghost file">Elegir archivos MP3, WAV o M4A<input type="file" accept="audio/*" multiple hidden onChange={e=>setFiles([...(e.target.files||[])])}/></label>
   {files.length>0&&<><input placeholder="Artista (opcional)" value={ar} onChange={e=>setAr(e.target.value)}/>
    <label className="btn ghost file">{cv?'Portada elegida':'Elegir portada (opcional)'}<input type="file" accept="image/*" hidden onChange={e=>setCv(e.target.files?.[0])}/></label>
    <button className="btn" onClick={imp}>Importar {files.length} {files.length===1?'archivo':'archivos'}</button></>}
   <small className="muted">Se guardan solo en este teléfono. No se publican.</small></div>
   {m(loc).map(t=><Row key={t.id} t={t} q={loc} extra={c=><button className="opt" onClick={async()=>{await delBlob(t.id);setLoc(l=>l.filter(x=>x.id!==t.id));c()}}><I n="trash"/>Eliminar del teléfono</button>}/>)}</>}
  {ask&&<Ask title="Nueva playlist" cta="Crear" close={()=>setAsk(false)} ok={n=>setPls(p=>[...p,{id:crypto.randomUUID(),name:n,tracks:[]}])}/>}</>}

function MyList(){const [res,setRes]=useStored<Record<string,Found>>('mylist',{}),[,setPls]=useStored<PL[]>('playlists',[]),[run,setRun]=useState(0),on=useOnline(),[made,setMade]=useState(false);
 const key=(w:{t:string;a:string})=>w.t+'|'+w.a;
 async function search(retry:boolean){const todo=MYLIST.filter(w=>!res[key(w)]||(retry&&res[key(w)].st==='none'));let n=0;setRun(1);
  for(const w of todo){const q=`${w.t} ${w.a}`.trim(),[a,j,m,sb]=await Promise.all([safe(audius(q)),safe(jamendo({search:w.t})),safe(mb(q)),safe(sbSearch(w.t,0))]);
   const f=pick(w,[...sb,...a,...j,...m]);setRes(r=>({...r,[key(w)]:f}));setRun(Math.round(++n/todo.length*100)||1);await new Promise(r=>setTimeout(r,250))}setRun(0)}
 const all=MYLIST.map(w=>({w,f:res[key(w)]})),pl=all.filter(x=>x.f?.st==='play').map(x=>x.f!.track!),info=all.filter(x=>x.f?.st==='info').length,none=all.filter(x=>x.f?.st==='none').length,pend=all.filter(x=>!x.f).length;
 return <><header className="top"><button className="ic" aria-label="Volver" onClick={()=>history.back()}><I n="back"/></button><h1>Mi lista</h1></header>
  <div className="card"><p>{MYLIST.length} canciones. <b>{pl.length}</b> se pueden escuchar completas · <b>{info}</b> solo información · <b>{none}</b> no encontradas{pend>0&&<> · {pend} sin buscar</>}</p>
   {!on&&<p className="muted">Necesitás conexión para buscar.</p>}
   <button className="btn" disabled={!on||run>0} onClick={()=>search(false)}>{run>0?`Buscando… ${run}%`:pend===MYLIST.length?'Buscar mis canciones':'Buscar las que faltan'}</button>
   {none>0&&<button className="btn ghost" disabled={!on||run>0} onClick={()=>search(true)}>Reintentar las no encontradas</button>}
   {pl.length>0&&<button className="btn ghost" disabled={made} onClick={()=>{setPls(p=>[...p,{id:crypto.randomUUID(),name:'Mi lista',tracks:pl}]);setMade(true)}}>{made?'Playlist creada en Biblioteca':'Crear playlist con las que suenan'}</button>}
   <small className="muted">Solo cuenta como "completa" lo que Audius, Jamendo o SONORA pueden reproducir. No se mezclan versiones (original, slowed, remaster, remix).</small></div>
  {all.map(({w,f})=>f?.track?<Row key={key(w)} t={f.track} q={pl}/>:<div key={key(w)} className="row off"><span className="hit"><Cover s={52} t={w.t}/><span className="meta"><b>{w.t}</b><small>{w.a||'Artista por confirmar'} · {f?'No encontrada':'Sin buscar'}{w.note?' · '+w.note:''}</small></span></span>
   <a className="ext" href={youtubeLink({id:'',title:w.t,artist:w.a,src:'meta'})} target="_blank" rel="noreferrer">YouTube</a></div>)}</>}
function Playlist({id}:{id:string}){const P=usePlayer(),[pls,setPls]=useStored<PL[]>('playlists',[]),[favs]=useStored<Track[]>('favs',[]),[dlg,setDlg]=useState('');
 const pl=id==='favs'?{id,name:'Canciones favoritas',tracks:favs}:pls.find(p=>p.id===id);
 if(!pl)return <p className="note">Esta playlist ya no existe.</p>;
 const own=id!=='favs',tr=pl.tracks,ok=tr.filter(playable),upd=(f:(p:PL)=>PL)=>setPls(a=>a.map(p=>p.id===id?f(p):p)),
  mv=(i:number,d:number)=>upd(p=>{const t=[...p.tracks],j=i+d;if(j<0||j>=t.length)return p;[t[i],t[j]]=[t[j],t[i]];return{...p,tracks:t}});
 return <><div className="hero" style={{'--img':tr[0]?.cover?`url("${tr[0].cover}")`:'none'} as any}>
   <button className="ic back" aria-label="Volver" onClick={()=>history.back()}><I n="back"/></button>
   <Cover src={tr[0]?.cover} s="62vw" t={pl.name} r={6}/><h1>{pl.name}</h1><small>{tr.length} canciones</small></div>
  <div className="actions">{own&&<><button className="ic" aria-label="Renombrar" onClick={()=>setDlg('ren')}>Renombrar</button><button className="ic" aria-label="Eliminar playlist" onClick={()=>setDlg('del')}><I n="trash"/></button></>}
   <span/><button className={'ic'+(P.shuffle?' lit':'')} aria-label="Aleatorio" onClick={()=>P.setShuffle(!P.shuffle)}><I n="shuffle"/></button>
   <button className="play" disabled={!ok.length} aria-label="Reproducir" onClick={()=>P.play(P.shuffle?ok[Math.floor(Math.random()*ok.length)]:ok[0],ok)}><I n="play" s={28}/></button></div>
  {!tr.length&&<p className="note">{own?'Agregá canciones desde el menú ⋮ de cualquier canción.':'Tocá el corazón en una canción para guardarla acá.'}</p>}
  {tr.map((t,i)=><Row key={t.id} t={t} q={tr} extra={own?c=><><button className="opt" onClick={()=>{mv(i,-1);c()}}><I n="up"/>Subir</button><button className="opt" onClick={()=>{mv(i,1);c()}}><I n="down"/>Bajar</button>
   <button className="opt" onClick={()=>{upd(p=>({...p,tracks:p.tracks.filter(x=>x.id!==t.id)}));c()}}><I n="close"/>Quitar de esta playlist</button></>:undefined}/>)}
  {dlg==='ren'&&<Ask title="Renombrar playlist" init={pl.name} close={()=>setDlg('')} ok={n=>upd(p=>({...p,name:n}))}/>}
  {dlg==='del'&&<Confirm title={`¿Eliminar “${pl.name}”?`} cta="Eliminar playlist" close={()=>setDlg('')} ok={()=>{setPls(a=>a.filter(p=>p.id!==id));history.back()}}/>}</>}

function Settings(){const [sz,setSz]=useState(0),[ap,setAp]=useState(localStorage.getItem('autoplay')!=='0');useEffect(()=>{usage().then(setSz)},[]);
 return <><header className="top"><button className="ic" aria-label="Volver" onClick={()=>history.back()}><I n="back"/></button><h1>Ajustes</h1></header><div className="card">
  <label className="switch"><span>Reproducir la siguiente canción automáticamente</span><input type="checkbox" checked={ap} onChange={e=>{setAp(e.target.checked);localStorage.setItem('autoplay',e.target.checked?'1':'0')}}/></label>
  <p>Descargas e importadas ocupan <b>{(sz/1048576).toFixed(1)} MB</b> en este teléfono.</p>
  <p className="muted">Música de Audius y Jamendo (audio completo), MusicBrainz (solo información) y lo que publiques en SONORA.</p>
  <button className="btn ghost" onClick={()=>go('#/admin')}>Panel de administración</button></div></>}

function Mini({open}:{open:()=>void}){const P=usePlayer(),[fav,tf]=useFav(P.cur),x0=useRef(0);if(!P.cur)return null;
 return <div className="mini" onTouchStart={e=>{x0.current=e.touches[0].clientX}} onTouchEnd={e=>{const d=e.changedTouches[0].clientX-x0.current;if(d<-60)P.next();else if(d>60)P.prev()}}>
  <button className="hit" onClick={open} aria-label="Abrir reproductor"><Cover src={P.cur.cover} s={44} t={P.cur.title} r={4}/><span className="meta"><b>{P.cur.title}</b><small>{P.err||P.cur.artist}</small></span></button>
  <button className={'ic'+(fav?' lit':'')} aria-label="Favorito" onClick={tf}><I n="heart" fill={fav}/></button>
  <button className="ic" aria-label={P.playing?'Pausar':'Reproducir'} onClick={P.toggle}><I n={P.playing?'pause':'play'}/></button>
  <i className="bar" style={{width:(P.dur?P.t/P.dur*100:0)+'%'}}/></div>}

function Lyrics(){const P=usePlayer(),{r,st}=useLyrics(P.cur,P.dur,true),box=useRef<HTMLDivElement>(null);
 const i=r?.synced?r.synced.reduce((a,l,k)=>l.t<=P.t+.25?k:a,-1):-1;
 useEffect(()=>{if(i>=0)(box.current?.children[i] as HTMLElement|undefined)?.scrollIntoView({block:'center',behavior:'smooth'})},[i]);
 if(st==='load'||st==='idle')return <div className="lyr"><p className="note">Buscando letra…</p></div>;
 if(st==='err')return <div className="lyr"><p className="note">No se pudo buscar la letra. Revisá tu conexión.</p></div>;
 if(!r)return <div className="lyr"><p className="note">No hay letra de esta canción en LRCLIB.</p></div>;
 return <div className="lyr" ref={box}>{r.synced?r.synced.map((l,k)=><p key={k} className={k===i?'on':''} onClick={()=>P.seek(l.t)}>{l.s||'♪'}</p>):<p className="plain">{r.plain}</p>}</div>}
function Full({close}:{close:()=>void}){const P=usePlayer(),[fav,tf]=useFav(P.cur),[q,setQ]=useState(false),[ly,setLy]=useState(false),c=P.cur;if(!c)return null;
 return <div className="full" style={{'--img':c.cover?`url("${c.cover}")`:'none'} as any}>
  <header className="top"><button className="ic" aria-label="Cerrar" onClick={close}><I n="down"/></button><small>{c.album||({sonora:'SONORA',audius:'Audius',jamendo:'Jamendo',adapter:'Catálogo',local:'En este teléfono',meta:''}[c.src])}</small>
   <button className={'ic'+(ly?' lit':'')} aria-label="Letra" onClick={()=>setLy(!ly)}><I n="lyrics"/></button>
   <button className="ic" aria-label="Cola" onClick={()=>setQ(true)}><I n="queue"/></button></header>
  {ly?<Lyrics/>:<Cover src={c.cover} s="min(84vw,46vh)" t={c.title} r={8}/>}
  <div className="np"><span className="meta"><b>{c.title}</b><small>{c.artist}</small></span><button className={'ic'+(fav?' lit':'')} aria-label="Favorito" onClick={tf}><I n="heart" fill={fav} s={28}/></button></div>
  <input type="range" className="seek" min={0} max={P.dur||0} step={1} value={P.t} onChange={e=>P.seek(+e.target.value)} style={{'--p':(P.dur?P.t/P.dur*100:0)+'%'} as any}/>
  <div className="times"><small>{fmt(P.t)}</small><small>{fmt(P.dur)}</small></div>{P.err&&<p className="note">{P.err}</p>}
  <div className="ctrl"><button className={'ic'+(P.shuffle?' lit':'')} aria-label="Aleatorio" onClick={()=>P.setShuffle(!P.shuffle)}><I n="shuffle"/></button>
   <button className="ic" aria-label="Anterior" onClick={P.prev}><I n="prev" s={32}/></button>
   <button className="play big" aria-label={P.playing?'Pausar':'Reproducir'} onClick={P.toggle}><I n={P.playing?'pause':'play'} s={34}/></button>
   <button className="ic" aria-label="Siguiente" onClick={P.next}><I n="next" s={32}/></button>
   <button className={'ic'+(P.repeat!=='off'?' lit':'')} aria-label="Repetir" onClick={P.cycle}><I n="repeat"/>{P.repeat==='one'&&<sup>1</sup>}</button></div>
  {q&&<Sheet title="A continuación" close={()=>setQ(false)}><div className="qlist">{P.queue.map(t=><Row key={t.id} t={t} q={P.queue}/>)}</div></Sheet>}</div>}

export default function App(){const [r,setR]=useState(location.hash||'#/'),[full,setFull]=useState(false),on=useOnline();
 useEffect(()=>{const h=()=>{setR(location.hash||'#/');scrollTo(0,0)},p=()=>{if(!history.state?.full)setFull(false)};
  addEventListener('hashchange',h);addEventListener('popstate',p);return()=>{removeEventListener('hashchange',h);removeEventListener('popstate',p)}},[]);
 const open=()=>{history.pushState({full:1},'');setFull(true)};
 const N:[string,string,string][]=[['#/','Inicio','home'],['#/explore','Explorar','explore'],['#/search','Buscar','search'],['#/library','Biblioteca','library']];
 const page=r.startsWith('#/pl/')?<Playlist id={r.slice(5)}/>:r==='#/explore'?<Explore/>:r==='#/search'?<Search/>:r==='#/library'?<Library/>:r==='#/mylist'?<MyList/>:r==='#/settings'?<Settings/>:r==='#/admin'?<Admin/>:<Home/>;
 const tab=r.startsWith('#/pl/')||r==='#/mylist'?'#/library':r==='#/settings'||r==='#/admin'?'#/':r;
 return <PlayerProvider><div className="app">{!on&&<div className="offline">Sin conexión</div>}<main key={r}>{page}</main>
  <div className="dock"><Mini open={open}/><nav>{N.map(([h,n,i])=><a key={h} href={h} className={tab===h?'on':''}><I n={i} fill={tab===h&&i!=='search'&&i!=='explore'}/>{n}</a>)}</nav></div>
  {full&&<Full close={()=>history.back()}/>}</div></PlayerProvider>}
