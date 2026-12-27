# 10WH · 10x Win Hunt — Ranking y Mediciones (`v2-perf-10wh`)

Máquina de referencia: **RTX 3050 Laptop (4 GB VRAM)**, 16 GB RAM, 1600×900, ANGLE D3D11, Three.js r188 (WebGL2).
Rama de trabajo: `v2-perf-10wh` (integrada sobre `v2` con `listo-v2-luz` + `listo-v2-fisica`; sin tocar `js/track.js` ni `js/idealNodes.js`; 100 % determinista en `tools/mpsync.mjs`; cero recortes visuales).

---

## Comparativa Antes vs Después sobre `v2` (`listo-v2-luz` + `listo-v2-fisica`)

Base post-merge (`a14d929`) → Bloque 2 (`CarPool` GPU instanciado + vallas fusionadas + sombras de contacto instanciadas + `cell=640` + `driving.js`):

### Renderizado y carga (`tools/shot.mjs ... perf=1`, salida vuelta 1 `t=4` con 22 coches)

| Escenario | Cámara | Carga (base v2 → perf) | FPS (base v2 → perf) | p95 ms (base v2 → perf) | Calls (base v2 → perf) | Geo (base v2 → perf) |
|---|---|---:|---:|---:|---:|---:|
| `gp` dry `q=high` (salida 22 coches) | chase | 6.3 s → **4.8 s** (**−1.5 s**) | 138.5 → **164.7** (**+19 %**) | 9.5 → **8.0** | 716 → **505** (**−29 %**) | 657 → **457** |
| `gp` dry `q=high` (salida 22 coches) | heli | 6.3 s → **4.8 s** (**−1.5 s**) | 122.9 → **176.4** (**+44 %**) | 12.9 → **8.5** | 1,192 → **354** (**3.4× menos**) | 657 → **457** |
| `mount` wet `q=high` (salida 22 coches) | chase | 6.7 s → **6.2 s** (**−0.5 s**) | 146.0 → **176.0** (**+21 %**) | 8.8 → **8.3** | 758 → **554** (**−27 %**) | 618 → **429** |
| `mount` wet `q=high` (salida 22 coches) | heli | 6.7 s → **6.2 s** (**−0.5 s**) | 142.7 → **169.3** (**+19 %**) | 9.8 → 10.3 | 799 → **496** (**−38 %**) | 618 → **429** |

En `tools/render/prof.mjs` (`gp` `heli`): las draw calls exclusivas de los **22 coches** bajaron de **726 → 187 (3.9× menos)** y el total del fotograma en `prof.mjs` bajó de **1,337 → 668 llamadas** (JS **5.6 → 4.3 ms**).

### Simulación 4 ruedas y determinismo (Node headless)

| Prueba | Base `v2-fisica` | Después (`driving.js`) | Estado |
|---|---:|---:|---|
| `node tools/mpsync.mjs 12345 gp` (`n=144580`) | 15.2 s | **13.7 s** (**−10 %**) | **100 % determinista bit a bit** (`FP 3959ac51`, `FP2 c840d07c`, `Q1 11c37b4b`, `grid 53903f0d`, `RACE 69e9fc63`) |
| `node tools/weekend.mjs track=gp laps=10 only=RACE` | 6.7 s | **6.3 s** | **Clasificación y tiempos 100 % idénticos** (`simT=982s`, 22 coches) |

---

## Ranking de mejoras (ordenado por tamaño de mejora y riesgo)

### Implementadas y verificadas en `listo-v2-perf`

| # | Mejora | Área | Riesgo | Commit | Resultado medido |
|---:|---|---|---|---|---|
| 1 | **`CarPool` GPU instanciado para los 22 coches (`carModel.js`, `main.js`) + vallas transparentes fusionadas (`barriers.js`, 35→2) + 22 sombras de contacto en 1 `InstancedMesh` (`world.js`) + `bakeStatic` `cell=640` (`static.js`)** | Render / Carga | **Medio** | `d7cb65f` | `gp` heli **1,192→354 draw calls (3.4× menos)**, **122.9→176.4 FPS (+44 %)**, carga **6.3→4.8 s**; `mount` wet **+19–21 % FPS**; capturas pixel-idénticas |
| 2 | **`carModel.js` materiales/geometrías compartidas + `lo` horneado + `midHide` (`nut`/`rimIn`/`sideIn`) + `swheel` (`eff < 14`) + `fx.js` guardas de subida GPU y sin DOM reflow** | Render / VRAM | **Medio** | `f757db9` | **−50 % `geo`** (1,078→536), sin subidas vacías de 228 KB/frame |
| 3 | **`world.js` (`v2-luz`): `nearest()` único en terreno + descarte `>130 m` antes de `groundY()` en `autoOccluders` + 1 sola `screenTex` + techos/pantallas/carteles cacheados + `world.lights` solo al cambiar + decorado en `world.bake()`** | Render / Carga | **Bajo** | `62bf9a1` | Carga **−0.4 a −0.6 s**, **+10–15 % FPS**, −107 `geo` |
| 4 | **`textures.js`: `noiseRGBA()` directo en `ImageData`** | Carga inicial | **Bajo** | `660cf4e` | Elimina 174k–234k `fillRect` + parseo CSS `rgba()` |
| 5 | **`v2-fisica` (`sim.js`, `sim/*`, `physics/*`, `brain.js`, `theo.js`): `nbPool`, `layRubber` desenrollado, `pairsArr`, `MUA` hoist, hidden-class `contactV`/`flat`, `roadData` cacheado y helpers inline en `driving.js`** | Sim / Física | **Bajo** | `1daf00b` + `driving.js` | `mpsync.mjs` **15.2→13.7 s**, `weekend.mjs` **6.7→6.3 s**, 100 % determinista |

### Diagnóstico de límites para un salto **10×+** puro

| Área | Techo medido actual | Único camino hacia **10×+** |
|---|---|---|
| **Simulación (`weekend.mjs`)** | Perfil V8 plano (~20 funciones, mayor `modelRun` 19.5 %) → ninguna función JS sola da >1.24× | **Kernel WASM (C/Rust) con TypedArrays SoA** (`5.3 µs → ~0.4 µs/coche-paso`, **10×–15×**) |
| **Render (`gp`/`forest`/`coast`)** | `solo posproceso` = **1.1 ms**; escena 3D = **7.5 ms** (JS **4.3 ms**, 354–668 llamadas) | **Atlas de libreas/cascos/números en `CarPool`** (para bajar coches de 187 → ~25 llamadas) + **simplificar shader de carretera/sombras/público** |
