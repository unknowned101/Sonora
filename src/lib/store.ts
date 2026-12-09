import {get,set,del,keys,createStore} from 'idb-keyval';
import {useEffect,useState} from 'react';
const F=createStore('sonora-files','f'),M=createStore('sonora-meta','m');
export const putBlob=(id:string,b:Blob)=>set(id,b,F);
export const getBlob=(id:string)=>get<Blob>(id,F);
export const delBlob=(id:string)=>del(id,F);
export async function usage(){let n=0;for(const k of await keys(F)){n+=(await get<Blob>(k,F))?.size||0}return n}
const bus=new EventTarget(),cache=new Map<string,any>(),loading=new Set<string>();
export function useStored<T>(k:string,d:T):[T,(f:(v:T)=>T)=>void]{
 const [v,setV]=useState<T>(()=>cache.has(k)?cache.get(k):d);
 useEffect(()=>{const sync=()=>setV(cache.get(k));
  if(cache.has(k))sync();else if(!loading.has(k)){loading.add(k);get<T>(k,M).then(x=>{if(!cache.has(k))cache.set(k,x??d);bus.dispatchEvent(new Event(k))})}
  bus.addEventListener(k,sync);return()=>bus.removeEventListener(k,sync)},[k]);
 const upd=(f:(v:T)=>T)=>{const n=f(cache.has(k)?cache.get(k):d);cache.set(k,n);set(k,n,M);bus.dispatchEvent(new Event(k))};
 return[v,upd]}
