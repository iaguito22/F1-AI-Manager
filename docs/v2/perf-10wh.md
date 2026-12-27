# 10WH · 10x Win Hunt — Ranking y Mediciones (`v2-perf-10wh`)

Máquina de referencia: **RTX 3050 Laptop (4 GB VRAM)**, 16 GB RAM, 1600×900, ANGLE D3D11, Three.js r188 (WebGL2).
Rama de trabajo: `v2-perf-10wh` (sin tocar `js/track.js` ni `js/idealNodes.js`; 100 % determinista en `tools/mpsync.mjs`; cero recortes visuales).

---

## Línea base medida (commit `4b39094`)

### Renderizado y carga (`tools/shot.mjs ... perf=1`, salida vuelta 1 `t=4` con 22 coches)

| Escenario | Carga | Cámara | FPS | p95 (ms) | Draw calls | Tris | Tex | Geo |
|---|---:|---|---:|---:|---:|---:|---:|---:|
| `gp` dry `q=high` (salida 22 coches) | 4.4 s | chase | 126.5 | 10.8 | 814 | 2,701,817 | 193 | 1,078 |
| `gp` dry `q=high` (salida 22 coches) | 4.4 s | heli | 101.7 | 13.0 | 996 | 2,848,203 | 196 | 1,078 |
| `mount` wet `q=high` (salida 22 coches) | 5.7 s | chase | 133.6 | 10.2 | 877 | 2,492,721 | 188 | 1,039 |
| `mount` wet `q=high` (salida 22 coches) | 5.7 s | heli | 110.8 | 12.1 | 1,122 | 2,684,025 | 189 | 1,039 |
| `night` dry `q=high` (salida 22 coches) | 4.0 s | chase | 125.2 | 13.5 | 792 | 1,357,429 | 207 | 1,073 |
| `night` dry `q=high` (salida 22 coches) | 4.0 s | heli | 121.0 | 11.0 | 1,028 | 1,555,189 | 210 | 1,073 |
| `gp` dry `q=ultra` (salida 22 coches) | 4.3 s | chase | 134.1 | 9.5 | 755 | 2,694,511 | 194 | 1,078 |
| `gp` dry `q=ultra` (salida 22 coches) | 4.3 s | heli | 124.5 | 10.7 | 896 | 2,482,739 | 196 | 1,078 |
| `gp` dry `q=low` (salida 22 coches) | 3.7 s | chase | 149.3 | 9.2 | 746 | 1,653,705 | 184 | 1,078 |
| `gp` dry `q=low` (salida 22 coches) | 3.7 s | heli | 124.7 | 10.7 | 971 | 1,688,673 | 187 | 1,078 |
| `gp` dry `q=high` **32× speed** | 4.2 s | chase | 121.9 | 13.5 | 329 | 2,158,859 | 196 | 1,078 |

**Diagnóstico clave:** `q=high` (126.5 FPS) y `q=ultra` (134.1 FPS) dan prácticamente los mismos FPS, e incluso `q=low` se queda en 149.3 / 124.7 FPS. El render está **100 % limitado por CPU / draw calls** (750–1,122 draw calls/fotograma) y **2.5–2.85 M de triángulos** por árboles sin chunkear que se renderizan en todas las cascadas de sombras. A **32×**, `sim.step()` consume ~7.8 ms/fotograma por sí solo.

### Simulación y determinismo (Node headless)

| Prueba | Tiempo base | Huellas / Detalle |
|---|---:|---|
| `node tools/mpsync.mjs 12345 gp` | **24.9 s** | `n=144580` · `FP 9f00ebdb` · `FP2 2240fec1` · `Q1 d03a8998` · `grid 2b9670d` · `RACE 36f413ed` |
| `node tools/weekend.mjs track=gp laps=10 only=RACE` | **15.2 s** | `simT=1005s` (~66× RT, 22 coches, 120 adelantamientos) |

---

## Ranking de mejoras (ordenado por impacto y riesgo)

| # | Mejora | Área | Riesgo | Estado | Impacto esperado / medido |
|---:|---|---|---|---|---|
| 1 | **Bucle caliente de simulación cero-asignaciones + helpers inline de pista + `modelRun`/`updateOrder`/`collide`/`think`** (`js/sim.js`, `js/brain.js`, `js/theo.js`) | Sim / IA | **Bajo** | En curso | 3×–5× en `mpsync`/`weekend` y 16×–32× sin cambiar física ni determinismo |
| 2 | **Batching/compartición de coches (`carModel.js`)**: compartir materiales no-librea (~600→~60), cachear geometrías `bake()` (286→13), hornear `lo` LOD, fusionar partes de rueda y quitar `castShadow` a micro-piezas | Render / Carga / VRAM | **Medio** | Pendiente | −400 a −750 draw calls/fotograma, −850 `geo`, +50–120 % FPS en salida |
| 3 | **Chunking espacial de árboles en `gp` (`scenery.js`) y `mount` (`decor.js`)** | Render / Sombras | **Bajo** | Pendiente | −1.5M a −2.0M tris/fotograma (frustum culling en 3 cascadas CSM + cámara) |
| 4 | **`fx.js` y `world.js` hot-frame**: no subir 228 KB/frame si 0 partículas, quitar `clientHeight` DOM reflow, no reconstruir grava estática cada frame, `visible=count>0` en `debris`/`tec`, 1 sola `screenTex` compartida, fusionar 44 líneas de parrilla | Render / CPU | **Bajo** | Pendiente | −50 a −120 draw calls, −1–2 ms CPU/frame, −5 MB/1.5s upload |
| 5 | **`textures.js` / `coast.js`: `noise()` con `ImageData` `Uint32Array`** en vez de 174k–234k `fillRect` + `rgba()` | Carga inicial | **Bajo** | Pendiente | −0.8 a −1.8 s de carga en todos los circuitos |
| 6 | **`world.js` shader de asfalto mojado**: calcular `aspuddleFbm` 1 vez/píxel en vez de 3× + deduplicar `nearest()` en terreno | Render (mojado) / Carga | **Bajo** | Pendiente | −30–40 % coste de fragmento en asfalto mojado + −0.3–0.6 s de carga |
| 7 | **`post.js`**: fusionar grano en `mOut` y evitar pase FXAA redundante cuando `msaa >= 2` | Render / VRAM | **Medio** | Pendiente | −1 pase full-res + −13 MB VRAM en `high`/`ultra` |
| 8 | **Libreas compartidas por equipo (11 vs 22) + evitar doble `fitTerrain` en `mount`/`forest`** | Carga / VRAM | **Medio** | Pendiente | −58 MB VRAM, −88 MB RAM, −0.4–0.8 s de carga |
