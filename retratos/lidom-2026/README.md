# Retratos de los peloteros de la LIDOM (temporada 2026-27)

Hechos en la PC con la RTX 5070 con `generador-de-imagen/generar.py` (ComfyUI + Qwen-Image-Edit 2511 y la LoRA
Lightning, las dos Apache-2.0): cada uno sale de la foto real del pelotero, con la gorra y la camiseta de su equipo.

- `{id}.webp`: el retrato, 512×512, sin metadatos (el id es el de MLB).
- `retratos.json`: id, nombre, equipo y si todavía está **por rehacer**.

## Estado (21/12/2026)

- **445** retratos de los 452 peloteros que había en la lista cuando se generaron.
- **107** están marcados `por_rehacer` en `retratos.json`: la revisión encontró un logo de Nike en la camiseta, pelo o
  barba distintos a la foto, el logo del equipo mal hecho o colores del uniforme viejo. Se están rehaciendo.
- Faltan los de los **16** peloteros que entraron después a la lista, **5** que ya tienen foto conseguida a mano
  (Luis Rodríguez, Mike Rosario, Hansel Marcelino, Spencer Bauer y Koh Nakagawa) y **2** sin ninguna foto de frente
  (Carlos Jorge y Jesús Báez).

La web y la app los muestran como primera foto de cada pelotero (solo con su equipo LIDOM y solo los que no están
`por_rehacer`): cada build de la web los publica en `/retratos/lidom-2026/` con su índice (ver `retratos.vite.js`).
