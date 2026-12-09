# SONORA

App musical para Android, de código abierto. Interfaz móvil oscura (negro, grises y acento ámbar), mini reproductor, reproductor completo con letras sincronizadas, playlists, favoritos, descargas y música propia importada.

Hecha con React + TypeScript + Vite, empaquetada con Capacitor, y Supabase para el panel del administrador.

## Qué se puede escuchar

SONORA solo reproduce audio de fuentes que lo permiten:

| Fuente | Qué da |
|---|---|
| **Audius** | Búsqueda y reproducción completa (API pública) |
| **Jamendo** | Búsqueda y reproducción completa de música con licencia libre (requiere un `client_id` gratuito) |
| **Publicado en SONORA** | Música que sube el administrador a Supabase Storage |
| **Archivos locales** | MP3, WAV, M4A importados desde el teléfono |
| **MusicBrainz** | Solo información (título, artista, álbum). Sin audio: ofrece un enlace para abrir afuera |
| **LRCLIB** | Letras (sincronizadas o planas), sin API key |

SONORA **no** extrae audio de YouTube, Spotify ni otros servicios, y no usa APIs no oficiales para eso. Las contribuciones que lo hagan no se aceptan.

Antes de usar una fuente en tu propia versión, revisá sus condiciones de uso.

## Funciones

- Inicio, Explorar (géneros), Buscar (varias fuentes a la vez) y Biblioteca.
- Mini reproductor persistente; deslizarlo cambia de canción.
- Cola, aleatorio, repetir, favoritos, historial.
- Playlists: crear, renombrar, reordenar, eliminar.
- Descargas para escuchar sin conexión (solo si la fuente lo permite).
- Letras sincronizadas que avanzan con la música; tocar una línea salta a ese momento.
- Panel de administración privado (solo cuentas listadas en la tabla `admins`).

Pendiente: reproducción con la pantalla apagada (requiere un plugin nativo de audio) y recomendaciones personalizadas.

## Configuración

1. **Supabase.** Creá tu propio proyecto y ejecutá `supabase/schema.sql` en el SQL Editor. Creá en Storage los buckets `audio` y `covers`. Creá tu usuario en Authentication e insertá su id en la tabla `admins`.
2. **Variables.** Editá `claves.env` con tu `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_JAMENDO_CLIENT_ID`. La clave *anon* y el client id de Jamendo están pensados para ir dentro de la app; **nunca** pongas la clave `service_role`.
3. **Probar en el navegador.** `npm ci && npm run dev`.

## Generar el APK

El APK se compila con GitHub Actions (`.github/workflows/apk.yml`) y se firma con una clave fija, para que cada versión se instale encima de la anterior sin perder datos.

1. Generá tu clave una sola vez:
   `keytool -genkeypair -keystore sonora.jks -alias sonora -keyalg RSA -keysize 2048 -validity 10000`
   (usá la misma contraseña para el almacén y la clave).
2. En *Settings → Secrets and variables → Actions* creá:
   - `SONORA_KEYSTORE`: el contenido de `sonora.jks` en base64 (`base64 -w0 sonora.jks`).
   - `SONORA_KEYSTORE_PASSWORD`: la contraseña.
3. *Actions → APK → Run workflow*. El APK queda en *Artifacts → SONORA-apk*.

Guardá `sonora.jks` en un lugar seguro y no lo subas al repositorio.

## Licencia

MIT. Ver [LICENSE](LICENSE).
