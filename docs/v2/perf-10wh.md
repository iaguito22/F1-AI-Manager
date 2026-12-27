# 10WH · 10x Win Hunt — Ranking y Mediciones (`v2-perf-10wh`)

Máquina de referencia: **RTX 3050 Laptop (4 GB VRAM)**, 16 GB RAM, 1600×900, ANGLE D3D11, Three.js r188 (WebGL2).
Rama de trabajo: `v2-perf-10wh` (sin tocar `js/track.js` ni `js/idealNodes.js`; 100 % determinista en `tools/mpsync.mjs`; cero recortes visuales).

---

## Comparativa Antes vs Después (Bloque 1 — `listo-v2-perf`)

### Renderizado y carga (`tools/shot.mjs ... perf=1`, salida vuelta 1 `t=4` con 22 coches)

| Escenario | Cámara | Carga (antes → después) | FPS (antes → después) | p95 ms (antes → después) | Calls (antes → después) | Geo (antes → después) |
|---|---|---:|---:|---:|---:|---:|
| `gp` dry `q=high` (salida 22 coches) | chase | 4.4 s → **3.9 s** | 126.5 → **177.0** (**+40 %**) | 10.8 → **7.8** | 814 → **666** | 1,078 → **536** (-50 %) |
| `gp` dry `q=high` (salida 22 coches) | heli | 4.4 s → **3.9 s** | 101.7 → **165.2** (**+62 %**) | 13.0 → **7.9** | 996 → **911** | 1,078 → **536** (-50 %) |
| `mount` wet `q=high` (salida 22 coches) | chase | 5.7 s → **5.4 s** | 133.6 → **177.9** (**+33 %**) | 10.2 → **7.3** | 877 → **786** | 1,039 → **513** (-51 %) |
| `mount` wet `q=high` (salida 22 coches) | heli | 5.7 s → **5.4 s** | 110.8 → **158.6** (**+43 %**) | 12.1 → **8.5** | 1,122 → **991** | 1,039 → **513** (-51 %) |
| `night` dry `q=high` (salida 22 coches) | chase | 4.0 s → **4.5 s** | 125.2 → **181.7** (**+45 %**) | 13.5 → **7.4** | 792 → **647** | 1,073 → **532** (-50 %) |
| `night` dry `q=high` (salida 22 coches) | heli | 4.0 s → **4.5 s** | 121.0 → **167.5** (**+38 %**) | 11.0 → **8.0** | 1,028 → **880** | 1,073 → **532** (-50 %) |
| `gp` dry `q=ultra` (salida 22 coches) | chase | 4.3 s → **3.5 s** | 134.1 → **175.9** (**+31 %**) | 9.5 → **7.6** | 755 → **681** | 1,078 → **536** (-50 %) |
| `gp` dry `q=ultra` (salida 22 coches) | heli | 4.3 s → **3.5 s** | 124.5 → **164.0** (**+32 %**) | 10.7 → **8.3** | 896 → **939** | 1,078 → **536** (-50 %) |
| `gp` dry `q=low` (salida 22 coches) | chase | 3.7 s → **3.2 s** | 149.3 → **175.9** (**+18 %**) | 9.2 → **7.6** | 746 → **675** | 1,078 → **536** (-50 %) |
| `gp` dry `q=low` (salida 22 coches) | heli | 3.7 s → **3.2 s** | 124.7 → **148.4** (**+19 %**) | 10.7 → **8.9** | 971 → **934** | 1,078 → **536** (-50 %) |
| `gp` dry `q=high` **32× speed** | chase | 4.2 s → **3.9 s** | 121.9 → **193.5** (**+59 %**) | 13.5 → **8.0** | 329 → **250** | 1,078 → **536** (-50 %) |

### Simulación y determinismo (Node headless)

| Prueba | Antes | Después | Mejora | Determinismo (`mpsync`) |
|---|---:|---:|---:|---|
| `node tools/weekend.mjs track=gp laps=10 only=RACE` | 15.2 s | **7.5 s** | **2.03×** | Determinista |
| `node tools/mpsync.mjs 12345 gp` (`n=144580`) | 24.9 s | **16.0 s** | **1.56×** | **100 % idéntico bit a bit** (`FP 9f00ebdb`, `FP2 2240fec1`, `Q1 d03a8998`, `grid 2b9670d`, `RACE 36f413ed`) |

---

## Ranking de mejoras (ordenado por tamaño de mejora y riesgo)

### Implementadas y verificadas (Bloque 1)

| # | Mejora | Área | Riesgo | Commit | Resultado medido |
|---:|---|---|---|---|---|
| 1 | **Hidden Class monomórfica en `car` (14 formas → 2) + bucles cero-asignaciones (`nbPool`, `near`, `pairsArr`, `GEARS`) + helpers inline de pista + hoist de `MUA` en `modelPrep` + `brain.js`/`theo.js`** | Sim / IA | **Bajo** | `a4a6f17` | `weekend.mjs` RACE **2.03×** (15.2→7.5 s); `mpsync.mjs` **1.56×** (24.9→16.0 s, 5/5 huellas bit-exactas); **+59 % FPS a 32×** |
| 2 | **`world.mergeStatic(scene)` + materiales/geometrías compartidas en `carModel.js` + `lo` horneado + `midHide` (`nut`/`rimIn`/`sideIn`) + `swheel` solo en plano cercano + 1 sola `screenTex` + `aspuddleFbm` 1×/píxel + guardas de subida GPU y reflow en `fx.js`** | Render / VRAM | **Medio** | `f757db9` | **+31 % a +62 % FPS** en todos los circuitos/calidades (salida 22 coches), **−50 % `geo`** (1,078→536), **−150 a −180 draw calls**, capturas pixel-idénticas |
| 3 | **`noiseRGBA()` en `ImageData` (`textures.js`) en vez de 174k–234k `fillRect`+`rgba()` + `nearest()` único y arrays fuera del bucle de 183k vértices de terreno (`world.js`)** | Carga inicial | **Bajo** | `660cf4e` | Carga inicial **−0.5 a −0.8 s** (`gp` ultra 4.3→3.5 s, `gp` low 3.7→3.2 s, `mount` 5.7→5.4 s) |

### Siguientes objetivos de la caza (Bloque 2 — hacia el 10×+)

| # | Mejora pendiente | Área | Riesgo | Impacto esperado |
|---:|---|---|---|---|
| 4 | **Reducir draw calls de los 22 coches de ~35–47/coche a ~8–12/coche** (combinar materiales PBR similares en `hi` o instanciar partes comunes de ruedas/chasis + quitar `castShadow` a micro-piezas de los coches) | Render | **Medio** | −400 a −650 draw calls en parrilla/pelotón → objetivo **300–450+ FPS** en `gp`/`mount` |
| 5 | **Simulación 5×–10× en `FP`/`Q` (`modelRun` incremental / recorte de barridos en `refine` + saltar `readWheels` en ticks intermedios de 16×–32× y headless)** | Sim / IA | **Medio** | Llevar `mpsync`/`weekend` de ~16 s a **<4–6 s** (4×–6× total) |
| 6 | **Evitar doble `fitTerrain` en `mount`/`forest` + `autoOccluders` optimizado + patrón `8×8` en `livery()` + libreas por equipo (11 vs 22)** | Carga / VRAM | **Medio** | −1.0 a −1.8 s de carga en `mount`/`forest`, −58 MB VRAM, −88 MB RAM |
| 7 | **Descartado tras medir:** chunking fino (380 m) de árboles en `gp`/`mount` redujo triángulos a la mitad (2.85M→1.55M) pero **empeoró draw calls (+250)** y FPS porque la RTX 3050 está limitada por draw calls CPU, no por geometría. | Render | — | Lección confirmada con medición |
