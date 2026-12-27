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
| `burgundy.js` | pueblo de piedra, puentes de arcos, tren y viaducto, ermita, viñas de Val d'Ambre (el pueblo de Neural Park también sale de aquí) |
| `campus.js` | piezas de Neural Park: sede en anillo, torre, cúpula, monorraíl, noria, parabólicas, aerogeneradores, paneles, escenario, veleros, dirigible, tráfico |
| `fitTerrain.js` | el `fitTerrain(ctx, extra, cone)` que vivía en `decor.js`, por si otro mapa lo necesita (hoy nadie lo llama) |
| `mount.js`, `forest.js`, `gp.js` | los lugares de cada circuito: `design` (claros y caminos, antes de plantar) y `decorate` |

`js/decor.js` ya no existe (era el decorado V1) y `js/forest.js` se queda solo con las piezas que usa `coast.js`.

Ojo con `bakeStatic`: mis grupos llevan `userData.dynamic = true`. Si se hornean, el terreno pierde los niveles de detalle y las normales de 4 componentes salen mal.

Cultivos: `plans.js` → `fields: true` y `fieldMask(x, z)` en el archivo del circuito; las lindes salen de `fieldEdge` (`layout.js`), con la misma cuenta que el shader.

Relieve nuevo: tocar `tools/nature/designs.mjs` y `node tools/nature/terrain.mjs <id>`.

Repasar: `node tools/nature/tour.mjs track=mount step=400 out=shots/x` (vuelta entera, TV y a bordo) y
`node tools/nature/perf.mjs track=mount cam=tcam` (qué cuesta cada parte).

Que no haya nada dentro de la pista: `node tools/nature/tour.mjs track=forest "eval=$(cat tools/nature/audit.js)" views="0:0:20>50:0:0"` → `trees: 0, out: {}`. Repetirlo al mover lugares.

Que ningún estribo corte un río: `node tools/nature/river.mjs mount` (y `forest`), sin salida = bien. Los `viaducts` de `plans.js` tienen que cubrir el río con unos 40 m de margen por lado.

## Cambios en archivos de otros

- `js/main.js`: `loadNature` en paralelo con lo demás, antes de `buildWorld`, y `nature?.update(…)` en cada fotograma.
- `js/world.js`: recibe `nature`; con ella no dibuja su terreno. `world.renderer`, `world.nature`.
- `server.js`: sirve subcarpetas de `js/` y `assets/`.
- `tools/shot.mjs`: `log=1` enseña los `console.info`.
- `js/world/blades.js`: el color de la brizna se limita a 0..1 (con MSAA se extrapolaba y salían píxeles negros).
- `js/world/furniture.js`: no pone la grúa de rescate en un viaducto (quedaba flotando).

## FPS

1600×900, calidad alta, carrera con 22 coches, `shot.mjs perf=1`. V1 → V2:

| Circuito | chase | tcam | track | heli |
|---|---|---|---|---|
| Monte Alto | 110 → 134 | 194 → 136 | 160 → 110 | 248 → 112 |
| Val d'Ambre | 164 → 91 | 160 → 84 | 187 → 74 | 103 → 117 |
| Neural Park | 227 → 132 | 263 → 134 | 208 → 116 | 230 → 118 |

## Peticiones

- **Director / publicación**: `tools/build-artifact.mjs` junta solo el JS; ahora el juego necesita también `assets/`.
- **Luz**: la grava de las escapatorias empieza y acaba en una línea recta de lado a lado (`byType` en `world.js`); pide un borde mordido como el del arcén. Las ondas se ven muy marcadas con el sol bajo de Monte Alto.
