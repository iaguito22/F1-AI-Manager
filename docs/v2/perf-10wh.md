# 10WH · 10x Win Hunt — Ranking y Mediciones (`v2-perf-10wh`)

Máquina de referencia: **RTX 3050 Laptop (4 GB VRAM)**, 16 GB RAM, 1600×900, ANGLE D3D11, Three.js r188 (WebGL2).
Rama de trabajo: `v2-perf-10wh` (integrada sobre `v2` `bb44968` con el salto visual completo: `v2-luz` + `v2-coches` + `v2-ciudades` + `v2-naturaleza` + `v2-juego` + `v2-sonido`; sin tocar `js/track.js` ni `js/idealNodes.js`; 100 % determinista en `tools/mpsync.mjs`; cero recortes visuales; 100 % JS puro sin build ni WASM).

---

## Comparativa Bloque 6 sobre `v2` completo (`b95805c` → Bloque 5 → Bloque 6 final)

Medido con `tools/shot.mjs ... start=RACE t=4 cam=chase,heli perf=1` (salida vuelta 1 con los 22 coches nuevos):

| Circuito / Condición | Carga (`v2` → B5 → **B6**) | `chase` FPS (`v2` → B5 → **B6**) | `heli` FPS (`v2` → B5 → **B6**) | Calls B6 (`chase`/`heli`) | `tris` B6 (`chase`/`heli`) |
|---|---:|---:|---:|---|---|
| **`gp`** (Neural Park) | 11.6 → 11.0 → **8.5 s** (**−3.1 s**) | 52.1 → 56.7 → **133.3** (**2.56×**) | 43.3 → 51.1 → **160.9** (**3.72×**) | **465 / 442** | 2.58 M / 2.49 M |
| **`forest`** (Val d'Ambre) | 12.2 → 11.0 → **8.8 s** (**−3.4 s**) | 54.6 → 60.1 → **121.6** (**2.23×**) | 48.9 → 53.7 → **143.9** (**2.94×**) | **449 / 343** | 3.15 M / 2.73 M |
| **`mount`** (Monte Alto) | 11.7 → 10.4 → **9.0 s** (**−2.7 s**) | 48.4 → 59.3 → **108.3** (**2.24×**) | 44.7 → 57.1 → **115.6** (**2.59×**) | **489 / 629** | 3.36 M / 3.68 M |
| **`mount` `wx=wet`** | — → 10.3 → **8.3 s** (**−2.0 s**) | — → 56.1 → **95.2** (**+70 %**) | — → 52.3 → **99.8** (**+91 %**) | **491 / 456** | 3.54 M / 3.51 M |
| **`urban`** (Puerto Alba) | 15.1 → 10.1 → **10.3 s** (**−4.8 s**) | 48.4 → 69.3 → **96.9** (**2.00×**) | 62.1 → 69.5 → **127.9** (**2.06×**) | **548 / 368** | 4.27 M / 2.95 M |
| **`coast`** (Punta Serena) | 9.7 → 9.5 → **8.6 s** (**−1.1 s**) | — → 121.3 → **138.3** (**+14 %**) | — → 125.8 → **149.1** (**+19 %**) | **435 / 361** | 3.13 M / 2.98 M |
| **`night`** | — → 7.4 → **7.1 s** | — → 157.1 → **215.3** (**+37 %**) | — → 154.4 → **227.1** (**+47 %**) | **310 / 258** | 2.16 M / 1.88 M |
| **`gp` `q=low`** | **7.8 s** | **160.6** (`p95 8.7 ms`) | **150.9** (`p95 9.4 ms`) | **407 / 496** | 1.88 M / 2.32 M |

- **`buildScenery` en mapas naturales:** `gp` **2,910 → 1,431 ms (2.03× más rápido)**; `mount` **1,282 ms** (`terreno 284 · decorado 221 · densidad 186 · luces 104 · bosque 419 · suelo 3 ms`).
- **`node tools/mpsync.mjs 12345 gp`:** **100 % determinista bit a bit** (`FP 3959ac51`, `FP2 c840d07c`, `Q1 11c37b4b`, `grid 53903f0d`, `RACE 69e9fc63`, `MURO 93c56234`, `n=192580`, `wall=15.9 s`).
- **Trazado intacto:** `git diff v2 -- js/track.js js/idealNodes.js` vacío.

---

## Ranking de mejoras del Bloque 6 (por tamaño de mejora y riesgo)

| # | Mejora | Área | Riesgo | Resultado medido |
|---:|---|---|---|---|
| 1 | **Volumetría a 1/4 de resolución (`js/render/post.js`):** render targets `vol` en `w>>2 × h>>2` (4× menos píxeles en raymarch de 14 pasos contra cascadas `tS1`/`tS2` y en los 2 pases de desenfoque bilateral `mBlur`), upsample bilateral consciente de profundidad con `uVTx` en `mRes`, y distribución `f * sqrt(f)` en lugar de `pow(f, 1.4)` | Render GPU (todos los circuitos diurnos) | **Bajo** | **+40 a +100 % FPS** en los 6 circuitos (`gp` 56→133 / 51→161, `urban` 69→97 / 70→128, `mount` 59→108 / 57→116, `forest` 60→122 / 54→144) con haces de sol visualmente idénticos |
| 2 | **Impostores y horneado sin resoluciones redundantes (`js/nature/flora.js`, `forestry.js`):** `bakeImpostors` llama `setRenderTarget(t)` 1 vez por atlas en lugar de 864 veces (evita cientos de resolves MSAA + `generateMipmap` sobre 3072×3456), hornea desde `g1` con `samples: 2`; `impostorMaterial` salta la doble lectura cuando `vMix < 0.01` o `> 0.99` (50 % de los árboles); `receiveShadow = false` en bloques de impostores lejanos (ya llevan `vSh` horneado) | Render GPU / Carga (`gp`/`mount`/`forest`) | **Bajo** | **−160 a −380 draw calls** en mapas naturales; gran salto en `heli` (`forest` 53.7→143.9, `gp` 51.1→160.9) y menor tiempo de horneado |
| 3 | **Ruido de gradiente LUT 256 + `reliefMaps`/`reliefSampler` (`js/nature/noise.js`, `terrain.js`, `relief.js`, `forestry.js`):** tabla precalculada `GX`/`GZ` de 256 gradientes en `noise2` (elimina 12.6M closures y ~100M `Math.cos`/`Math.sin` en `densityMap`), `reliefMaps` con bucles planos y buffer reutilizado (sin `Float32Array.map`), `bilinear` en el relieve lejano, `Math.sqrt` en `edgeMap`/`densityMap` | Carga CPU (`gp`/`mount`/`forest`) | **Bajo** | `buildScenery` **2,910 → 1,431 ms (−1.48 s)**; carga total **−2.0 a −2.5 s** en los 3 mapas naturales |
| 4 | **Sombras de cascada en terreno y decorado lejano (`js/nature/terrain.js`, `campus.js`, `cover.js`, `paddock.js`):** `castShadow = false` en losetas de terreno (la sombra solar del relieve ya está horneada en `reliefMaps` / `c1.b`), en elementos dinámicos lejanos sin frustum culling (`bigWheel`, `windFarm`, `solarFarm`, `sailboats`, `traffic`), en props pequeños del suelo (`roca`/`tronco`/`tocon` en LOD1) y coches aparcados del paddock | Render GPU (`mount`/`gp`/`forest`) | **Bajo** | **−1.0 M tris** en `mount` (`4.31 → 3.36 M`); `mount` sube de **59.7 → 108.3 FPS** (`chase`) y `mount wx=wet` de **57.5 → 95.2 / 99.8 FPS** |

---

## Ranking acumulado del Bloque 5 (integrado en `v2` `bb44968`)

| # | Mejora | Área | Riesgo | Resultado medido |
|---:|---|---|---|---|
| 1 | **Puerto Alba (`js/city/alba.js`, `water.js`, `blocks.js`, `buildAlba.js`, `dressAlba.js`, `urban.js`, `surf.js`):** rejilla SDF bilineal de 24 m para `L.sd()`, mapa de profundidad `Water` `1024→384`, `waves(192, 42)`, espejo `Water.mirror()` cada 3 frames + `reflect: 0.35`, `bakeModules` `samples: 4` + `aniso: 4`, `city.dyn` `shadow: false`, `far` `far: false`, celdas público `110→360 m`, `room()`/`surfaceAt` acotados por distancia | Render / Carga (`urban`) | **Bajo-Medio** | `urban` carga **15.1 → 10.1 s (−5.0 s)** (`buildScenery` **2.35×**), `chase` **48.4 → 69.3 FPS**, **−1.33 M tris**, **−325 `geo`** |
| 2 | **`CarPool` v3 sobre los 11 chasis paramétricos nuevos (`js/carModel.js`, `js/car/materials.js`, `cockpit.js`, `wheels.js`, `livery.js`) + `pit.js` + `furniture.js`:** instanciado de `carPaint`, `carTread` (88→2), `carDisc` (88→1), geometrías cacheadas, dashboard bajo visibilidad, eliminados 11 equipos de boxes muertos (`pit.js`), 1 sola `lensGeo` en semáforo (`furniture.js`) | Render / Carga / VRAM (todos) | **Medio** | **−121 a −325 `geo`** en los 6 circuitos; `carPool` **526 → 251 ms**; `compile` **−0.7 a −1.0 s** |
| 3 | **Mapas naturales y césped (`js/nature/terrainMat.js`, `terrain.js`, `forestry.js`, `flora.js`, `cover.js`, `index.js`, `js/world/blades.js`):** `blades.js` `instanceCount` acotado, `cover.js` histéresis + streaming `made<=3`, `forestry.js` `CH=640` + `ctx.occFree` + histéresis, `floraMaterial` con `uniform uCover` (−4 FXC), `terrainMat.js` 1 escala en capas secundarias + `tN` <180 m + `aniso 8→4` | Render / Carga (`gp`/`mount`/`forest`) | **Bajo** | `compile` **−0.75 a −1.03 s**; **−295 a −313 `geo`** |
