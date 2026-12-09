import {Track} from './types';
export type Wish={t:string;a:string;note?:string};
export type Found={st:'play'|'info'|'none';track?:Track};
export const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N} ]/gu,' ').replace(/\s+/g,' ').trim();
const VAR:[string,RegExp][]=[['slowed',/\bslowed\b/],['sped',/\bsped\b|\bnightcore\b/],['remix',/\bremix\b/],['remaster',/\bremaster/],['cover',/\bcover\b/],['instrumental',/\binstrumental\b/],['live',/\blive\b/]];
export const variants=(s:string)=>{const n=norm(s);return VAR.filter(([,r])=>r.test(n)).map(([k])=>k).sort().join(',')};
const STOP=/\b(slowed|sped up|nightcore|remix|remastered?|version|reverb|cover|instrumental|live|official|video|audio|lyrics?|feat|ft|w|with|prod|x|mix|extended|edit|\d{4})\b/g;
export const base=(s:string)=>norm(s).replace(STOP,' ').replace(/\s+/g,' ').trim();
export function isMatch(w:Wish,c:Track){
 const bw=base(w.t),bc=base(c.title);if(!bw||!bc)return false;
 const tw=bw.split(' '),tc=new Set(bc.split(' '));
 const titleOK=bw===bc||(tw.length>1&&tw.every(x=>tc.has(x))&&Math.abs(tw.length-tc.size)<=2);
 if(!titleOK)return false;
 if(variants(w.t)!==variants(c.title))return false;
 const at=norm(w.a).split(' ').filter(x=>x.length>2);
 if(at.length&&!at.some(x=>norm(c.artist+' '+c.title).includes(x)))return false;
 return true}
export function pick(w:Wish,cands:Track[]):Found{
 const ok=cands.filter(c=>isMatch(w,c)),play=ok.find(c=>!!c.audio),info=ok.find(c=>c.src==='meta');
 return play?{st:'play',track:play}:info?{st:'info',track:info}:{st:'none'}}
