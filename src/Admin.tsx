import {useEffect,useState} from 'react';import {sb} from './lib/supabase';
type Item={file:File;title:string;artist:string;album:string;genre:string;date:string;desc:string;dl:boolean;cover?:File;st:string};
const AUD=['mp3','wav','m4a','aac','ogg','flac'];
async function ensure(table:'artists'|'albums',f:Record<string,any>){
 const col=table==='artists'?'name':'title',v=String(f[col]).trim();let q=sb!.from(table).select('id').ilike(col,v.replace(/[%_]/g,'\\$&'));
 if(table==='albums')q=q.eq('artist_id',f.artist_id);const {data}=await q.limit(1).maybeSingle();if(data)return data.id as string;
 const {data:n,error}=await sb!.from(table).insert({...f,[col]:v}).select('id').single();if(error)throw error;return n.id as string}
const up=async(b:string,p:string,f:File)=>{const {error}=await sb!.storage.from(b).upload(p,f,{contentType:f.type||undefined});if(error)throw error};
export default function Admin(){
 const [user,setUser]=useState<any>(null),[ok,setOk]=useState(false),[em,setEm]=useState(''),[pw,setPw]=useState(''),[msg,setMsg]=useState(''),
 [items,setItems]=useState<Item[]>([]),[list,setList]=useState<any[]>([]);
 const reload=()=>sb!.from('tracks').select('*,artists(name)').order('created_at',{ascending:false}).then(({data})=>setList(data||[]));
 useEffect(()=>{sb?.auth.getSession().then(({data})=>setUser(data.session?.user??null))},[]);
 useEffect(()=>{if(user&&sb)sb.from('admins').select('user_id').eq('user_id',user.id).then(({data})=>{setOk(!!data?.length);if(data?.length)reload()})},[user]);
 if(!sb)return <p>Configura Supabase para usar el panel (ver README).</p>;
 if(!user)return <><h1>Administrador</h1><form className="pad" onSubmit={async e=>{e.preventDefault();const {data,error}=await sb!.auth.signInWithPassword({email:em,password:pw});if(error)setMsg('Correo o contraseña incorrectos');else setUser(data.user)}}>
  <input type="email" placeholder="Correo" value={em} onChange={e=>setEm(e.target.value)} required/><input type="password" placeholder="Contraseña" value={pw} onChange={e=>setPw(e.target.value)} required/><button className="btn">Entrar</button><p className="err">{msg}</p></form></>;
 if(!ok)return <><h1>Administrador</h1><p>Esta cuenta no tiene permiso de administrador.</p><button onClick={()=>{sb!.auth.signOut();setUser(null)}}>Salir</button></>;
 const set=(i:number,p:Partial<Item>)=>setItems(a=>a.map((x,j)=>j===i?{...x,...p}:x));
 async function pick(fs:File[]){const bad=fs.filter(f=>!AUD.includes(f.name.split('.').pop()!.toLowerCase())||f.size>52428800);if(bad.length)setMsg('Se omitieron archivos no válidos o mayores de 50 MB: '+bad.map(b=>b.name).join(', '));
  setItems(fs.filter(f=>!bad.includes(f)).map(f=>({file:f,title:f.name.replace(/\.[^.]+$/,''),artist:'',album:'',genre:'',date:new Date().toISOString().slice(0,10),desc:'',dl:false,st:'Listo para publicar'})))}
 async function publish(){for(let i=0;i<items.length;i++){const x=items[i];if(!x.artist.trim()){set(i,{st:'Falta el artista'});continue}
  try{set(i,{st:'Subiendo audio…'});const k=crypto.randomUUID(),ap=k+'.'+x.file.name.split('.').pop();await up('audio',ap,x.file);
   let cp=null;if(x.cover){set(i,{st:'Subiendo portada…'});cp=k+'.'+x.cover.name.split('.').pop();await up('covers',cp,x.cover)}
   set(i,{st:'Guardando datos…'});const art=await ensure('artists',{name:x.artist}),alb=x.album.trim()?await ensure('albums',{title:x.album,artist_id:art,cover_path:cp,release_date:x.date||null}):null;
   const {error}=await sb!.from('tracks').insert({title:x.title,artist_id:art,album_id:alb,genre:x.genre||null,description:x.desc||null,release_date:x.date||null,audio_path:ap,cover_path:cp,downloadable:x.dl});if(error)throw error;
   set(i,{st:'✓ Publicada'})}catch(e:any){set(i,{st:'Error: '+(e.message||e)})}}reload()}
 return <><h1>Subir música</h1><input type="file" multiple accept="audio/*" onChange={e=>pick([...(e.target.files||[])])}/><p className="err">{msg}</p>
 {items.map((x,i)=><div key={i} className="card pad" style={{margin:'10px 0',maxWidth:'none'}}>
  <audio controls src={URL.createObjectURL(x.file)} style={{width:'100%'}}/>
  <input placeholder="Título" value={x.title} onChange={e=>set(i,{title:e.target.value})}/><input placeholder="Artista (se crea si no existe)" value={x.artist} onChange={e=>set(i,{artist:e.target.value})}/>
  <input placeholder="Álbum" value={x.album} onChange={e=>set(i,{album:e.target.value})}/><input placeholder="Género" value={x.genre} onChange={e=>set(i,{genre:e.target.value})}/>
  <input type="date" value={x.date} onChange={e=>set(i,{date:e.target.value})}/><input placeholder="Descripción" value={x.desc} onChange={e=>set(i,{desc:e.target.value})}/>
  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>set(i,{cover:e.target.files?.[0]})}/>{x.cover&&<img src={URL.createObjectURL(x.cover)} width={90} alt="Vista previa de portada"/>}
  <label><input type="checkbox" style={{width:'auto'}} checked={x.dl} onChange={e=>set(i,{dl:e.target.checked})}/> Permitir descarga (tengo los derechos)</label><small>{x.st}</small></div>)}
 {items.length>0&&<button className="btn" onClick={publish}>Publicar {items.length}</button>}
 <h2>Catálogo publicado</h2>{list.map(t=><div key={t.id} className="row"><div className="meta"><b>{t.title}</b><small>{t.artists?.name} {t.hidden&&'· oculta'}</small></div>
  <button onClick={async()=>{await sb!.from('tracks').update({hidden:!t.hidden}).eq('id',t.id);reload()}}>{t.hidden?'Mostrar':'Ocultar'}</button>
  <button onClick={async()=>{const n=prompt('Título',t.title);if(n){await sb!.from('tracks').update({title:n}).eq('id',t.id);reload()}}}>Editar</button>
  <button onClick={async()=>{if(confirm('¿Eliminar "'+t.title+'"?')){await sb!.storage.from('audio').remove([t.audio_path]);if(t.cover_path)await sb!.storage.from('covers').remove([t.cover_path]);await sb!.from('tracks').delete().eq('id',t.id);reload()}}}>🗑</button></div>)}
 <button style={{marginTop:20}} onClick={()=>{sb!.auth.signOut();setUser(null)}}>Cerrar sesión</button></>}
