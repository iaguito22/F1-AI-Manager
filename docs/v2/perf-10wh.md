# 10WH · 10x Win Hunt — Ranking y Mediciones (`v2-perf-10wh`)

Máquina de referencia: **RTX 3050 Laptop (4 GB VRAM)**, 16 GB RAM, 1600×900, ANGLE D3D11, Three.js r188 (WebGL2).
Rama de trabajo: `v2-perf-10wh` (integrada sobre `v2` con `listo-v2-luz` + `listo-v2-fisica`; sin tocar `js/track.js` ni `js/idealNodes.js`; 100 % determinista en `tools/mpsync.mjs`; cero recortes visuales).

---

## Comparativa Antes vs Después sobre la nueva arquitectura `v2` (`listo-v2-luz` + `listo-v2-fisica`)

Base post-merge (`a14d929`, ya con `carModel.js`/`textures.js`/`fx.js`/`brain.js` de Bloque 1) → tras portar las mejoras a `js/sim/*`, `js/physics/*`, `js/world.js` (`62bf9a1`):

### Renderizado y carga (`tools/shot.mjs ... perf=1`, salida vuelta 1 `t=4` con 22 coches)

| Escenario | Cámara | Carga (base v2 → perf) | FPS (base v2 → perf) | p95 ms (base v2 → perf) | Calls (base v2 → perf) | Geo (base v2 → perf) |
|---|---|---:|---:|---:|---:|---:|
| `gp` dry `q=high` (salida 22 coches) | chase | 6.3 s → **5.7 s** (**−0.6 s**) | 138.5 → **159.0** (**+15 %**) | 9.5 → **9.0** | 716 → **662** | 657 → **550** |
| `gp` dry `q=high` (salida 22 coches) | heli | 6.3 s → **5.7 s** (**−0.6 s**) | 122.9 → **139.5** (**+14 %**) | 12.9 → **12.0** | 798 → 828 | 657 → **550** |
| `mount` wet `q=high` (salida 22 coches) | chase | 6.7 s → **6.3 s** (**−0.4 s**) | 146.0 → **161.1** (**+10 %**) | 8.8 → **8.4** | 758 → **720** | 618 → **511** |
| `mount` wet `q=high` (salida 22 coches) | heli | 6.7 s → **6.3 s** (**−0.4 s**) | 142.7 → **143.6** | 9.8 → **9.5** | 799 → 907 | 618 → **511** |

*(Referencia histórica antes de `listo-v2-luz`/`listo-v2-fisica`, commit `4b39094` → `660cf4e`: `gp` chase 126.5→177.0 FPS, heli 101.7→165.2 FPS, `geo` 1,078→536, `gp` 32× 121.9→193.5 FPS, `weekend.mjs` RACE 15.2→7.5 s.)*

### Simulación 4 ruedas y determinismo (Node headless)

| Prueba | Base `v2-fisica` | Después (`1daf00b`) | Estado |
|---|---:|---:|---|
| `node tools/mpsync.mjs 12345 gp` (`n=144580`) | 15.2 s | **14.2 s** | **100 % determinista** (`FP 3959ac51`, `FP2 c840d07c`, `Q1 11c37b4b`, `grid 53903f0d`, `RACE 69e9fc63`) |
| `node tools/weekend.mjs track=gp laps=10 only=RACE` | 6.7 s | **6.6 s** | **Clasificación y tiempos 100 % idénticos** (`simT=982s`, 22 coches) |

---

## Ranking de mejoras (ordenado por tamaño de mejora y riesgo)

### Implementadas y verificadas en `listo-v2-perf` (sobre `v2` actual)

| # | Mejora | Área | Riesgo | Commit | Resultado medido |
|---:|---|---|---|---|---|
| 1 | **`carModel.js` materiales/geometrías compartidas + `lo` horneado + `midHide` (`nut`/`rimIn`/`sideIn`) + `swheel` solo en plano cercano (`eff < 14`) + `fx.js` guardas de subida GPU y sin DOM reflow** | Render / VRAM | **Medio** | `f757db9` | **−50 % `geo`** (1,078→536), menos state churn y sin subidas de 228 KB/frame vacías |
| 2 | **`world.js` (`v2-luz`): `nearest()` único en 183k vértices de terreno + descarte por distancia (`>130 m`) antes de `groundY()` en `autoOccluders` + 1 sola `screenTex` + techos/pantallas de garaje y `boardMat` cacheados + `world.lights` solo al cambiar + incluir decorado estático en `world.bake()`** | Render / Carga | **Bajo** | `62bf9a1` | Carga **−0.4 a −0.6 s**, **+10 % a +15 % FPS** en `gp`/`mount` wet, **−107 `geo`**, −2× subida de pantallas cada 1.5 s |
| 3 | **`textures.js`: `noiseRGBA()` directo en `ImageData`** (sustituye 174k–234k `fillRect` + parseo CSS `rgba()`) | Carga inicial | **Bajo** | `660cf4e` | Carga procedural de ruido ~100× más rápida |
| 4 | **`v2-fisica` (`sim.js`, `sim/*`, `physics/*`, `brain.js`, `theo.js`): `nbPool` cero-asignaciones, `layRubber` desenrollado sin 6 arrays/celda, `pairsArr` plano en `updateOrder`, `MUA` y constantes hoisted en `modelPrep`/`modelRun`, hidden-class `contactV`/`flat: 0`, callbacks cacheados en `weatherSlice`, `theo.js` `reuseGeo`** | Sim / Física | **Bajo** | `1daf00b` | `mpsync.mjs` **15.2→14.2 s**, clasificación `weekend.mjs` 100 % idéntica, menor presión de GC |

### Siguientes objetivos de la caza (Bloque 2 — hacia el 10×+)

| # | Mejora pendiente | Área | Riesgo | Impacto esperado |
|---:|---|---|---|---|
| 5 | **Reducir draw calls de los 22 coches de ~25–35/coche a ~8–12/coche** (instanciar ruedas/piezas comunes + quitar `castShadow` a micro-piezas en `hi`) + **fusionar mallas transparentes de vallas en `js/world/barriers.js`** (~30–40 draws → 2) + **sombras de contacto instanciadas** (22 draws → 1) | Render | **Medio** | −350 a −550 draw calls en parrilla/pelotón → objetivo **280–400+ FPS** |
| 6 | **Optimizar `js/sim/driving.js` y `js/sim/tactics.js`** (cachear `roadData(T)` en `Sim`, inline `fastIdx`/`fastLerp`/`fastRel`, evitar 3× `T.lerp` y 2× `cellAt` por coche/tick, pool `near` en `think`) | Sim / Física | **Bajo** | −25 % a −40 % en `mpsync`/`weekend` y 16×–32× |
| 7 | **Evitar doble `fitTerrain` en `mount`/`forest` + `livery()` patrón `8×8` + libreas por equipo (11 vs 22) + esperar `crowd.js` en `LoadingManager`** | Carga / VRAM | **Medio** | −1.0 a −1.8 s de carga, −58 MB VRAM, −88 MB RAM |
