# YouTube Live Transcript

Extensión para Brave/Chrome (Manifest V3) que muestra la transcripción de un video de YouTube junto al reproductor, la traduce y resalta la frase que está sonando.

## Qué hace

- Panel de transcripción al lado del video, con la frase actual resaltada y centrada. Clic en una frase para saltar a ese momento.
- Traducción automática (español por defecto) debajo de cada línea, o al revés: tú eliges cuál es el idioma principal.
- Página de opciones: idiomas, tamaño de letra, color del resaltado, tiempos, seguimiento automático y modo oscuro (sigue al sistema o al tema de YouTube).
- Doblaje con voz opcional: lee la línea principal con las voces del sistema y puede silenciar el audio original.
- Botón para ocultar el panel (X) y botón flotante para volver a mostrarlo. El botón TR del reproductor hace lo mismo.

## Instalación

1. Descarga o clona este repositorio.
2. Abre `brave://extensions` (o `chrome://extensions`) y activa el modo desarrollador.
3. Pulsa "Cargar descomprimida" y elige la carpeta del repositorio.

## Limitaciones

- Los subtítulos se piden a la API interna del cliente Android de YouTube (`clientVersion` fija en `content.js`). Si YouTube la retira, hay que actualizar esa versión.
- La traducción usa la de YouTube y puede responder 429 si se piden muchas seguidas; el panel lo avisa en el título.
- El doblaje es aproximado: no hay sincronía labial y una frase que no cabe en su tiempo se corta cuando empieza la siguiente.
- Videos sin subtítulos no tienen transcripción.
