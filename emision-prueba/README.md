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
