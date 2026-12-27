# 10WH · 10x Win Hunt — Ranking y Mediciones (`v2-perf-10wh`)

Máquina de referencia: **RTX 3050 Laptop (4 GB VRAM)**, 16 GB RAM, 1600×900, ANGLE D3D11, Three.js r188 (WebGL2).
Rama de trabajo: `v2-perf-10wh` (integrada sobre `v2` `b95805c` con el salto visual completo: `v2-luz` + `v2-coches` + `v2-ciudades` + `v2-naturaleza` + `v2-juego` + `v2-sonido`; sin tocar `js/track.js` ni `js/idealNodes.js`; 100 % determinista en `tools/mpsync.mjs`; cero recortes visuales; 100 % JS puro sin build ni WASM).

---

## Comparativa Bloque 5 sobre `v2` completo (`b95805c` → Bloque 5 final)

Medido con `tools/shot.mjs ... start=RACE t=4 cam=chase,heli perf=1` (salida vuelta 1 con los 22 coches nuevos):

| Circuito / Condición | Carga (v2 → Bloque 5) | `compile` FXC | `chase` FPS (v2 → B5) | `heli` FPS (v2 → B5) | Calls (`chase`/`heli`) | `geo` (v2 → B5) |
|---|---:|---:|---:|---:|---|---:|
| **`urban`** (Puerto Alba) | **15.1 s → 10.1 s** (**−5.0 s**) | 3,265 → **2,464 ms** | **48.4 → 69.3** (**+43 %**) | **62.1 → 69.5** (**+12 %**) | 728→**641** / 739→**664** | 1,120 → **795** (**−325**) |
| **`forest`** (Val d'Ambre) | **12.2 s → 11.0 s** (**−1.2 s**) | 3,785 → **2,798 ms** | **54.6 → 60.1** (**+10 %**) | **48.9 → 53.7** (**+10 %**) | 698→**694** / 609→763 | 1,190 → **877** (**−313**) |
| **`gp`** (Neural Park) | **11.6 s → 11.0 s** (**−0.6 s**) | 3,528 → **2,783 ms** | **52.1 → 56.7** (**+9 %**) | **43.3 → 51.1** (**+18 %**) | 783→**738** / 686→**656** | 1,210 → **897** (**−313**) |
| **`mount`** (Monte Alto) | **11.7 s → 10.4 s** (**−1.3 s**) | 3,940 → **2,910 ms** | **48.4 → 53.2–59.3** (**+10–23 %**) | **44.7 → 47.8–57.1** (**+7–28 %**) | 813→**756** / 748→**662** | 1,208 → **913** (**−295**) |
| **`mount` `wx=wet`** | — → **10.3 s** | **2,836 ms** | **56.1** (`p95 32.9 ms`) | **52.3** (`p95 30.6 ms`) | **785 / 709** | **913** |
| **`coast`** (Punta Serena) | 9.7 s → **9.5 s** | 3,673 → **3,149 ms** | **121.3** (`p95 10.7 ms`) | **125.8** (`p95 10.6 ms`) | **711 / 607** | 848 → **727** (**−121**) |
| **`night`** | **7.4 s** | 3,268 → **2,918 ms** | **157.1** (`p95 15.0 ms`) | **154.4** (`p95 15.7 ms`) | **505 / 442** | 660 → **539** (**−121**) |

- `urban` `tris`: **6.72 M → 5.39 M (−1.33 M tris)**; `buildScenery`: **6,251 → 2,659 ms (2.35× más rápido)**.
- `node tools/mpsync.mjs 12345 gp`: **100 % determinista bit a bit** (`FP 3959ac51`, `FP2 c840d07c`, `Q1 11c37b4b`, `grid 53903f0d`, `RACE 69e9fc63`, `MURO 93c56234`, `n=192580`, `wall=15.7 s`).

---

## Ranking de mejoras del Bloque 5 (por tamaño de mejora y riesgo)

| # | Mejora | Área | Riesgo | Resultado medido |
|---:|---|---|---|---|
| 1 | **Puerto Alba (`js/city/alba.js`, `water.js`, `blocks.js`, `buildAlba.js`, `dressAlba.js`, `urban.js`, `surf.js`):** rejilla SDF bilineal de 24 m para `L.sd()` (evita 120M pruebas de aristas), mapa de profundidad `Water` `1024→384`, `waves(192, 42)`, espejo `Water.mirror()` cada 3 frames + `reflect: 0.35`, `bakeModules` `samples: 4` + `aniso: 4`, `city.dyn` `shadow: false`, `far` `far: false`, celdas público `110→360 m` (−200 mallas), `room()`/`surfaceAt` acotados por distancia, radios `TH`/`CARS`/`city.dyn` | Render / Carga (`urban`) | **Bajo-Medio** | `urban` carga **15.1 → 10.1 s (−5.0 s)** (`buildScenery` **2.35×**), `chase` **48.4 → 69.3 FPS (+43 %)**, `heli` **69.5 FPS**, **−1.33 M tris**, **−325 `geo`** |
| 2 | **`CarPool` v3 sobre los 11 chasis paramétricos nuevos (`js/carModel.js`, `js/car/materials.js`, `cockpit.js`, `wheels.js`, `livery.js`) + `pit.js` + `furniture.js`:** instanciado de `carPaint` (`DataArrayTexture` + `aLayer`/`aDirt`), `carTread` (88→2 con `aContact`), `carDisc` (88→1 con `aHeat`), antebrazos/volante/asiento/lámpara/display cacheados, dashboard solo si visible, `willReadFrequently` en `paintCanvas`, eliminados 11 equipos de boxes muertos (`pit.js`), 1 sola `lensGeo` en semáforo (`furniture.js`) | Render / Carga / VRAM (todos) | **Medio** | **−121 a −325 `geo`** en los 6 circuitos; `carPool` **526 → 251 ms**; `compile` **−0.7 a −1.0 s** |
| 3 | **Mapas naturales y césped (`js/nature/terrainMat.js`, `terrain.js`, `forestry.js`, `flora.js`, `cover.js`, `index.js`, `js/world/blades.js`):** `blades.js` `instanceCount` acotado a slots activos (−409k tris en `gp`), `cover.js` histéresis de cámara + streaming `made<=3` + `tocon` sin sombra, `forestry.js` `CH=640` (−192 bloques impostores) + `ctx.occFree` O(1) + histéresis, `floraMaterial` con `uniform uCover` (−4 compilaciones FXC), `terrainMat.js` 1 escala en capas secundarias + `tN` <180 m + `aniso 8→4`, `terrain.js` sin auto-sombras en losetas planas (`hiY-lo <= 12`) | Render / Carga (`gp`/`mount`/`forest`) | **Bajo** | `compile` **−0.75 a −1.03 s**; `mount` **+10–28 % FPS**, `gp` **+9–18 % FPS**, `forest` **+10 % FPS**; **−295 a −313 `geo`** |

---

## Diagnóstico restante (Bloque 6 hacia 90–120+ FPS en `gp`/`mount`/`forest`)

- Con `v2-naturaleza`, el salto visual (`terrainMat.js` multi-capa + `bosque` + `suelo` + `paddock` + `boxes` + `vol: 14` haces de sol en `post.js` con 4×MSAA) sitúa el frame de `gp`/`mount`/`forest` en ~16–19 ms en RTX 3050 (`q=high`), justo por encima del umbral VSync de 16.6 ms (60 Hz) frente a `coast` (125 FPS) y `night` (157 FPS).
- En la carga (~10–11 s), el 75 % del tiempo restante son:
  1. `warm` (`compile` FXC **2.5–3.1 s** para 84–102 programas + `firstRender` **0.8 s**).
  2. `buildScenery` en mapas naturales (**2.5–3.1 s**: `bakeImpostors` MSAA4 de 336–432 vistas + `buildTerrain` bicúbico) y en `urban` (**2.6 s**: `bakeModules` 40×4 `readRenderTargetPixels`).
  3. `loadNature` (**0.92 s**: 80–104 JPGs → ~140 MB `OffscreenCanvas` + `getImageData`).
