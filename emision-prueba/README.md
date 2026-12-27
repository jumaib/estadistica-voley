# Emisión web con marcador · prueba aislada

Esta rama no modifica la versión de producción de Estadísticas de Vóley. El Worker independiente `voley-emision-prueba` lee sólo la proyección de resultados recientes en la base D1 existente; no escribe estadísticas, usuarios o sesiones.

## Desarrollo
- Node 24, `npm ci`.
- Generar un token de acceso privado de 32 bytes aleatorios hex, guardar sólo su SHA-256 en `access.hash` para el build. No versionar token, hash, claves de YouTube, imágenes ni clips de prueba.
- `npm run build` genera `worker.mjs` (HTML, JS comprimido y licencia embebidos; MediaBunny y extensión AAC).
- El Worker requiere binding D1 `DB` a la base existente de Estadísticas. La API sólo ejecuta SELECT. El token viaja en Authorization; el enlace lo porta en el fragmento y se elimina de la barra al cargar.
- `node backend-test.mjs` usa un binding simulado y requiere el token de prueba local generado.
- Pruebas iniciales: navegador Chromium con cámara/micrófono sintéticos; se generaron segmentos MPEG-TS H.264/AAC y se verificó con ffprobe y una imagen del vídeo que el marcador está integrado. Prueba real de iPhone y emisión a YouTube pendientes.

## Prueba privada
Abrir en iPhone el enlace privado enviado al propietario, seleccionar demostración o partido reciente, activar cámara y micro y probar vídeo y audio. El iPad guarda sus puntos en la app normal; la pantalla de cámara sólo consulta el resultado. No hay publicación automática. Si la prueba es satisfactoria, crear una emisión privada HLS en YouTube Studio y usar su clave únicamente en el formulario local. El puente sólo admite destinos fijos de ingesta HLS de YouTube. No almacena vídeo ni clave; los envíos requieren confirmación del usuario. Mantener el navegador visible y el dispositivo desbloqueado.

No despliegues en la aplicación de estadísticas hasta completar la prueba privada de extremo a extremo y decidir el flujo de producción. No utilizar esta rama para sobrescribir el Worker original.

## Conexión oficial con YouTube (selector de directos)
- Crear un ID OAuth de Google de tipo aplicación web, activar YouTube Data API v3 en el mismo proyecto y registrar como origen JavaScript autorizado `https://voley-emision-prueba.jumaib.workers.dev`. Si sólo lo utilizará una cuenta de Google, el modo Personal resulta apropiado; [instrucciones oficiales](https://support.google.com/cloud/answer/15544987). En otro caso, configurar audiencia y usuarios de prueba.
- Pegar el ID público del cliente en **Configurar conexión**, guardar y pulsar **Conectar canal de YouTube**. No usar secretos de cliente. La sesión solicita primero `youtube.readonly` y verifica el identificador de canal contra @voleysonfe. Sólo presenta eventos programados y activos del canal autorizado; no modifica nada al listar.
- Al elegir y confirmar un evento futuro se solicita autorización adicional `youtube.force-ssl`. Se vuelve a consultar el estado antes de cualquier cambio; los eventos iniciados se rechazan. Si hace falta, se crea una entrada HLS no reutilizable y se enlaza únicamente al evento elegido; el título, enlace y privacidad del evento se conservan. Se conserva temporalmente la referencia previa para poder restaurarla si no se ha enviado vídeo.
- La clave de ingestión y el token OAuth se quedan en memoria del navegador; sólo la clave se utiliza para los envíos al puente HLS. El ID cliente público es la única configuración guardada localmente. Antes de emitir se revalida el evento y se requiere confirmación del usuario, con advertencia específica cuando el evento tiene inicio automático. La publicación y finalización de YouTube son acciones separadas y explícitas. No se toca una emisión en curso al conectar.
- La prueba automatizada `oauth-test.cjs` usa solamente un servidor local y respuestas simuladas de Google: valida canal, listado, que conectar no provoca escrituras, bloqueo de eventos activos, preparación y restauración del evento elegido. No hay un cliente OAuth real registrado todavía, ni prueba real de la API de YouTube.
