# Retratos de los peloteros de la LIDOM (temporada 2026-27)

Hechos en la PC con la RTX 5070 con `generador-de-imagen/generar.py` (ComfyUI + Qwen-Image-Edit 2511 y la LoRA
Lightning, las dos Apache-2.0): cada uno sale de la foto real del pelotero, con la gorra y la camiseta de su equipo.

- `{id}.webp`: el retrato, 512×512, sin metadatos (el id es el de MLB).
- `retratos.json`: id, nombre, equipo y si todavía está **por rehacer**.

## Estado (29/12/2026)

- **445** retratos publicados.
- **0** están marcados `por_rehacer` en `retratos.json`: los 113 que la revisión devolvió (logo de Nike en la camiseta,
  pelo o barba distintos a la foto, logo del equipo mal hecho o uniforme viejo) ya se rehicieron, y también los 21
  refuerzos que cambiaron de equipo en el Round Robin.
- Hay **40** peloteros de la lista de hoy (482) sin retrato, casi todos de los que entraron después: **25** tienen foto
  para hacerlo y a **15** hay que buscársela.

La web y la app los muestran como primera foto de cada pelotero (solo con su equipo LIDOM y solo los que no están
`por_rehacer`): cada build de la web los publica en `/retratos/lidom-2026/` con su índice (ver `retratos.vite.js`).
