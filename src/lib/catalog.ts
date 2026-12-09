import {Track} from './types';

// Compatibility exports for older UI flows. Catalog discovery now comes only
// from services/catalogAdapter.ts; these functions intentionally perform no
// network requests and return no results.
export async function jamendo(_params:Record<string,string|number>={}):Promise<Track[]>{return[]}
export async function mb(_query:string,_page=0):Promise<Track[]>{return[]}
export const dedupe=(tracks:Track[])=>{
 const seen=new Set<string>();
 return tracks.filter(track=>!seen.has(track.id)&&!!seen.add(track.id));
};
export async function audius(_query:string,_page=0):Promise<Track[]>{return[]}
export async function audiusTrending(_genre?:string):Promise<Track[]>{return[]}
export const youtubeLink=(t:Track)=>'https://www.youtube.com/results?search_query='+encodeURIComponent(t.title+' '+t.artist);
