# 10WH · 10x Win Hunt — Ranking y Mediciones (`v2-perf-10wh`)

Máquina de referencia: **RTX 3050 Laptop (4 GB VRAM)**, 16 GB RAM, 1600×900, ANGLE D3D11, Three.js r188 (WebGL2).
Rama de trabajo: `v2-perf-10wh` (integrada sobre `v2` con `listo-v2-luz` + `listo-v2-fisica`; sin tocar `js/track.js` ni `js/idealNodes.js`; 100 % determinista en `tools/mpsync.mjs`; cero recortes visuales; 100 % JS puro sin build ni WASM).

---

## Comparativa Bloque 4 — Los 6 circuitos + condiciones malas (`tools/shot.mjs ... perf=1`, salida `t=4` con 22 coches)

### Carga inicial y memoria GPU (`v2` / base Bloque 4 → Bloque 4 final)

| Circuito | Carga (antes → después) | `totalMs` (antes → después) | `buildScenery` | `autoOccluders` | `compile` (FXC) | Texturas GPU (`tex`) |
|---|---:|---:|---:|---:|---:|---:|
| `gp` (`q=high`) | 6.2 s → **5.5 s** (**−0.7 s**) | 4,608 → **4,639 ms** | 107 → **111 ms** | 50 → **15 ms** | 2,118 → **1,984 ms** | 190 → **117** (**−73**) |
| `forest` (`q=high`) | **11.5 s → 6.6 s** (**−4.9 s, 1.74×**) | 9,997 → **6,048 ms** | 3,038 → **967 ms** (**3.1×**) | 1,215 → **295 ms** (**4.1×**) | 3,238 → **2,018 ms** (**−1.2 s**) | 192 → **119** (**−73**) |
| `coast` (`q=high`) | **10.9 s → 8.1 s** (**−2.8 s, 1.35×**) | 9,983 → **6,639 ms** | 3,045 → **728 ms** (**4.2×**) | 134 → **121 ms** | 3,444 → **2,380 ms** (**−1.1 s**) | 202 → **129** (**−73**) |
| `urban` (`q=high`) | **6.6 s → 6.2 s** (**−0.4 s**) | 6,125 → **5,269 ms** | 359 → **332 ms** | 27 → **16 ms** | 3,307 → **2,302 ms** (**−1.0 s**) | 190+ → **131** |
| `night` (`q=high`) | **6.9 s → 5.5 s** (**−1.4 s**) | 5,449 → **4,915 ms** | 84 → **92 ms** | 18 → **13 ms** | 3,039 → **2,176 ms** (**−0.9 s**) | 190 → **117** (**−73**) |
| `mount` (`wx=wet`, `q=high`) | 6.7 s → **6.5 s** | — → **5,927 ms** | — → **688 ms** | — → **35 ms** | — → **2,441 ms** | 190+ → **116** |
| `gp` (`q=ultra` / `q=low`) | — → **5.6 s / 4.7 s** | — | — | — | — | **117 / 108** |

### Rendimiento en carrera (`chase` / `heli`, salida vuelta 1 `t=4`, 22 coches)

| Circuito / Condición | `chase` FPS (antes → después) | `chase` p95 / calls | `heli` FPS (antes → después) | `heli` p95 / calls |
|---|---:|---|---:|---|
| `gp` dry `q=high` | 138.5 → **182.0** (**+31 %**) | **7.8 ms** / 716→**477** | 122.9 → **178.7** (**+45 %**) | **9.4 ms** / 1,192→**360** |
| `coast` dry `q=high` | 106.6 → **122.6** (**+15 %**) | **10.4 ms** / 868→**744** | 109.8 → **130.6** (**+19 %**) | **9.9 ms** / 573→**598** |
| `urban` dry `q=high` | 131.2 → **152.1** (**+16 %**) | **8.5 ms** / 663→**571** | 144.4 → **152.0** (**+5 %**) | **10.9 ms** / 504→**408** |
| `night` dry `q=high` | 160.2 → **164.6** (**+3 %**) | **8.2 ms** / 502→**523** | 161.3 → **178.3** (**+11 %**) | **7.8 ms** / 360→**434** |
| `forest` dry `q=high` | 128.3 → **126.0** | 22.2 ms / 822→**723** | 133.0 → **128.9** | 15.2 ms / 602→**437** |
| `mount` `wx=wet` `q=high` | 146.0 → **172.5** (**+18 %**) | **9.2 ms** / 758→**540** | 142.7 → **165.0** (**+16 %**) | **12.5 ms** / 799→**476** |
| `gp` `q=ultra` / `q=low` (heli) | — | — | **164.0 / 165.7** | **10.3 ms** (755) / **8.1 ms** (605) |

En `tools/render/prof.mjs` (`gp`): las draw calls exclusivas de los **22 monoplazas** (pase principal + 3 cascadas de sombra) bajaron de **726 (v2) → 187 (Bloque 3) → 75 (`chase`) / 104 (`heli`) (7–10× menos)**; los 22 coches completos ya solo cuestan **+0.4–0.6 ms** sobre la escena vacía (`gp chase` total **8.0 ms**, JS **3.8 ms**).

### Simulación 4 ruedas y determinismo (Node headless)

| Prueba | Base `v2-fisica` | Después (Bloque 4) | Estado |
|---|---:|---:|---|
| `node tools/mpsync.mjs 12345 gp` (`n=144580`) | 15.2 s | **13.1 s** (**−14 %**) | **100 % determinista bit a bit** (`FP 3959ac51`, `FP2 c840d07c`, `Q1 11c37b4b`, `grid 53903f0d`, `RACE 69e9fc63`) |
| `node tools/weekend.mjs track=gp laps=10 only=RACE` | 6.7 s | **6.3 s** | **Clasificación y tiempos 100 % idénticos** (`simT=982s`, 22 coches) |

---

## Ranking de mejoras (ordenado por tamaño de mejora y riesgo)

### Implementadas y verificadas en `listo-v2-perf`

| # | Mejora | Área | Riesgo | Bloque | Resultado medido |
|---:|---|---|---|---|---|
| 1 | **`CarPool` v2 con `DataArrayTexture` (WebGL2 `sampler2DArray`) para libreas 1024², cascos 256×128, tapacubos 512² y dorsales 128² + división `cockpitBody` (`carModel.js`, `textures.js`, `main.js`)** | Render / VRAM | **Medio** | Bloque 4 | Coches en `prof.mjs`: **726 → 187 → 75–104 llamadas (7–10× menos)**; **−73 texturas GPU (~120 MB VRAM)**; libreas/números 100 % nítidos; `gp` **182 FPS**, `coast` **+15–19 % FPS**, `urban` **+16 % FPS** |
| 2 | **Aceleración de mapas y carga (`world.js`, `scenery.js`, `decor.js`, `forest.js`, `coast.js`): rejilla gruesa bilineal 40 m en `trackDist`/`autoOccluders`, hash espacial `ctx.occFree`, `fitTerrain` precomputado + `world.meshY`, `rawSD` en 1 pase, `POW22` LUT, caché `stoneTex`/`pavingTex`, `chunked` cells** | Carga / Render | **Bajo** | Bloque 4 | `forest` carga **11.5 → 6.6 s (−4.9 s)** (`buildScenery` **3.1×**, `autoOccluders` **4.1×**); `coast` carga **10.9 → 8.1 s (−2.8 s)** (`buildScenery` **4.2×**); −100 a −165 draw calls en `forest`/`coast` |
| 3 | **Compilación de shaders y arranque WebGL2 (`render/chunks.js`, `render/materials.js`, `render/index.js`, `render/sky.js`, `world/road.js`, `world/stands.js`, `world/crowd.js`, `main.js`): `uSurf` booleano, `road.js` 3-en-1 (`track`/`pit`/`verge`), `compileAsync`, `POOL_MASK` sin compilar ni subir texturas, `lluvia.webp` en paralelo, `addFlags` compartido** | Carga inicial | **Bajo** | Bloque 4 | `compile` FXC **−0.9 a −1.2 s** en `forest`/`coast`/`urban`/`night`; `night` carga **6.9 → 5.5 s**; cero pérdida visual (comprobado en seco, `wx=wet`, `night`, `urban`, `coast`, `forest`) |
| 4 | **`CarPool` v1 GPU instanciado + vallas transparentes fusionadas (`barriers.js`, 35→2) + 22 sombras de contacto en 1 `InstancedMesh` (`world.js`) + `bakeStatic` `cell=640` (`static.js`)** | Render / Carga | **Medio** | Bloque 2–3 | `gp` heli **1,192→354 draw calls (3.4× menos)**, **122.9→176.4 FPS (+44 %)** |
| 5 | **`carModel.js` materiales/geometrías compartidas + `lo` horneado + `midHide` + `swheel` (`eff < 14`) + `fx.js` guardas GPU y sin DOM reflow** | Render / VRAM | **Medio** | Bloque 1–2 | **−50 % `geo`** (1,078→448), sin subidas vacías de 228 KB/frame |
| 6 | **`v2-fisica` (`sim.js`, `sim/*`, `physics/*`, `brain.js`, `theo.js`): `nbPool`, `layRubber` desenrollado, `pairsArr`, `MUA` hoist, hidden-class `contactV`/`flat`, `roadData` cacheado y helpers inline en `driving.js`** | Sim / Física | **Bajo** | Bloque 1–3 | `mpsync.mjs` **15.2→13.1 s (−14 %)**, `weekend.mjs` **6.7→6.3 s**, 100 % determinista |

### Diagnóstico de límites restantes

| Área | Techo medido actual | Cuello de botella dominante |
|---|---|---|
| **Carga inicial (<2 s)** | **5.5–8.1 s** (`compile`: **2.0–2.4 s** para 68–87 programas FXC en ANGLE D3D11) | El compilador HLSL FXC de ANGLE en Windows tarda ~2.0–2.4 s en compilar ~40 variantes de `MeshStandardMaterial` con `sunShadow()` (3 cascadas × 9 PCF taps + `csmNoise`) y 6 programas `ROAD`+`SSR`. Bajar de 2 s en arranque en frío sin caché de disco requiere reducir variantes de shader (`flatShading`/`vertexColors`/`side`/`receiveShadow`) o diferir la compilación de materiales no visibles en el frame 0. |
| **Simulación (`weekend.mjs`)** | Perfil V8 plano (~20 funciones, mayor `modelRun` 19.5 %) | En JS puro sin paso de build ni WASM, ya está cerca del techo de V8 manteniendo determinismo bit a bit. |
