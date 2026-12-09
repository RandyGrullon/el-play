# Videos de grullonb.com/elplay

Graba los clips de la página de presentación (grullonb.com/elplay, repo PortafolioRG → public/elplay) desde la web en modo simulado.

1. Copia limpia de la web: `git -C ../el-play worktree add ../el-play-video origin/main` y enlaza node_modules.
2. Simulador en el 5192/5102 con `MLB_MOCK_PITCH_MS=3000 npm run dev:mock` (WEB_PORT=5192, API_PORT=5102, PORT=5102).
3. En esta carpeta (scripts/videos-landing): `npm i` (trae @ffmpeg-installer/ffmpeg y playwright-core; usa el Chrome instalado).
4. `node grabar.mjs http://localhost:5192 todos` (o `jugadas,terreno,...`). Salen MP4 (720 px, H.264) y póster JPG en `out/`.
5. Copia `out/*.mp4` y `out/*.jpg` a `PortafolioRG/public/elplay/`.

Notas:
- `juego-1007940.json` es la foto del juego en vivo justo al arrancar el simulador (el jonrón entre las últimas 12
  jugadas): los clips de jugadas, terreno, efectos y ¡Playball! la usan para salir siempre iguales.
- Las fotos de peloteros se bloquean: los nombres del simulador son inventados y la foto sería de una persona real.
- Los efectos (apagón, tormenta, niebla) y ¡Playball! se logran cambiando la respuesta del juego, sin tocar el servidor.
