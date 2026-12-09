export interface CatalogItem {
  id: string;
  title: string;
  artist: string;
  coverUrl: string;
  /** Duración en segundos */
  duration: number;
  isPrimary: boolean;
}

/** Plantilla: devuelve los resultados del proveedor para una búsqueda. */
export async function fetchItems(_query: string): Promise<CatalogItem[]> {
  return [];
}

/** Plantilla: devuelve la URL de audio de un elemento, o null si no hay. */
export async function resolveMedia(_id: string): Promise<string | null> {
  return null;
}
