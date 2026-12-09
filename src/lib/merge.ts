import {Track} from './types';
import {CatalogItem} from '../services/catalogAdapter';

const toTrack=(i:CatalogItem):Track=>({id:i.id,title:i.title,artist:i.artist,cover:i.coverUrl||undefined,dur:i.duration,src:'adapter',resolve:true});

/** Orden: adaptador principal, resultados existentes, adaptador secundario. Sin IDs repetidos. */
export function mergeResults(items:CatalogItem[],existing:Track[]):Track[]{
 const seen=new Set<string>();
 return [...items.filter(i=>i.isPrimary).map(toTrack),...existing,...items.filter(i=>!i.isPrimary).map(toTrack)]
  .filter(t=>!seen.has(t.id)&&!!seen.add(t.id));
}
