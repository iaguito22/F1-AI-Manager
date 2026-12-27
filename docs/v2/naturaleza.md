# Mapas naturales: Monte Alto, Val d'Ambre y Neural Park

Dueño: hilo «Mapas naturales». La forma de la pista es la de `v2`; todo lo demás es nuevo y se calcula alrededor de ella.

## Cómo está hecho

`js/nature/index.js` → `loadNature(id, calidad)` (null si el circuito no es de estos). `scenery.js` llama a `nature.build(ctx)` antes que nada.

| Archivo | Qué hace |
|---|---|
| `plans.js` | los ajustes de cada mapa: capas del suelo, umbrales, viaductos, especies, sotobosque |
| `layout.js` | ríos, compartidos entre el generador de relieve (node) y el juego |
| `terrain.js`, `relief.js` | relieve erosionado fuera de línea que se encaja con la pista al cargar: taludes, cunetas, explanadas, cauces |
| `terrainMat.js` | material del suelo de 8 capas PBR; la escala de cada textura sigue a la distancia, así no se repite |
| `flora.js`, `forestry.js` | árboles generados al cargar + hojas horneadas en Blender; dos niveles y luego impostores (8 giros × 3 alturas) |
| `cover.js` | hierba alta, flores, helechos, matas, rocas, troncos y tocones cerca de la cámara |
| `kit.js` | kit de construcción: un solo material para casas, viaductos, muros… (`Kit`, `box`, `beam`, `cyl`, `gable`, `ribbon`) |
| `places.js`, `life.js`, `water.js` | lomas de afición, tiendas, vallas, vacas; banderas, humo, pájaros, teleférico; ríos y lagos |
| `paddock.js` | paddock de **todos** los circuitos, coches aparcados y helicóptero de la tele |
| `mount.js`, `forest.js`, `gp.js` | los lugares de cada circuito: `design` (claros y caminos, antes de plantar) y `decorate` |

Relieve nuevo: tocar `tools/nature/designs.mjs` y `node tools/nature/terrain.mjs <id>`.

Repasar: `node tools/nature/tour.mjs track=mount step=400 out=shots/x` (vuelta entera, TV y a bordo) y
`node tools/nature/perf.mjs track=mount cam=tcam` (qué cuesta cada parte).

## Cambios en archivos de otros

- `js/main.js`: `loadNature` antes de `buildWorld`, y `nature?.update(…)` en cada fotograma.
- `js/world.js`: recibe `nature`; con ella no dibuja su terreno. `world.renderer`, `world.nature`.
- `server.js`: sirve subcarpetas de `js/` y `assets/`.
- `tools/shot.mjs`: `log=1` enseña los `console.info`.

## Peticiones

- **Director / publicación**: `tools/build-artifact.mjs` junta solo el JS; ahora el juego necesita también `assets/`.
- **Luz**: las casetas de comisarios de `world.js` son cajas blancas; piden textura y algo de volumen.
