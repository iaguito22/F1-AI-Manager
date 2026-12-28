# Rendimiento (`v2-rendimiento`)

RTX 3050 portátil, 1600×900, calidad alta, 22 coches.

## Qué causaba los tirones

1. **Sombreadores compilados en plena carrera.** La precarga no veía lo que se crea después: piezas de ciudad, coche de
   seguridad, retrovisores, pasos del posprocesado, enfoque. Un corte de cámara paraba el juego 370-410 ms en Puerto Alba y 870 ms
   en Punta Serena. Ahora entran en la precarga: `render/precarga.js` (muestras) y `R3.warmPost()`.
2. **CPU por fotograma.** Tres recorría 1.900 nodos de coche en cada pasada para dibujar ~70 mallas (`render/planos.js`), y la
   hierba dejaba 3 MB de basura por fotograma (`nature/cover.js`).
3. **Cola de la tarjeta, solo sin vsync.** Se juntaban 30-40 fotogramas y el navegador paraba 40-170 ms. `R3.busy()` no prepara
   otro con seis pendientes. Con vsync no actúa; con un límite de 3 empeoraba el p99.

La carga de Punta Serena gastaba 9 s en la distancia a la costa: `city/serena.js` busca por franjas (mismo resultado).

**Si creas un material después de la carga**, añade una muestra a `PRECARGA`: si no, su primera aparición es un tirón.

## Arranque de carrera, TV automática, con vsync (lo que ve el jugador)

25 s desde la salida, dos pasadas. «Peor JS» es el fotograma con más trabajo del juego.

| Circuito | Versión | FPS | p95 ms | Peor JS ms | Carga s |
|---|---|---|---|---|---|
| urban | antes | 77 / 73 | 16,8 / 24,9 | 371 / 407 | 11,3 / 12,3 |
| urban | ahora | 79 / 78 | 16,8 / 16,8 | 30 / 46 | 13,3 / 13,1 |
| coast | antes | 95 / 96 | 16,7 / 16,7 | 867 / 882 | 22,7 / 21,6 |
| coast | ahora | 102 / 83 | 16,7 / 16,7 | 41 / 40 | 14,5 / 14,5 |

## Los seis circuitos, en marcha, con vsync a 120 Hz

`v2` antes de fusionar → ahora, 6 s por cámara tras 20 s de carrera. Cada celda: FPS (p95 ms).

| Circuito | Tiempo | chase | tcam | track | Carga s |
|---|---|---|---|---|---|
| gp | seco | 118 (8,4) → 110 (16,7) | 101 (16,7) → 100 (16,7) | 93 (16,7) → 81 (16,7) | 9,4 → 10,6 |
| gp | mojado | 120 (8,4) → 118 (8,4) | 115 (8,5) → 114 (16,5) | 103 (16,7) → 105 (16,7) | 9,7 → 10,3 |
| mount | seco | 105 (16,7) → 106 (16,7) | 93 (16,7) → 93 (16,7) | 100 (16,7) → 88 (16,7) | 9,6 → 10,6 |
| mount | mojado | 96 (16,7) → 93 (16,7) | 90 (16,7) → 86 (16,7) | 89 (16,7) → 90 (16,7) | 9,5 → 10,6 |
| forest | seco | 120 (8,4) → 118 (8,4) | 117 (8,4) → 116 (8,5) | 76 (16,8) → 73 (24,5) | 10,5 → 10,1 |
| forest | mojado | 109 (16,7) → 114 (16,5) | 99 (16,7) → 86 (16,7) | 90 (16,8) → 68 (16,8) | 9,4 → 10,2 |
| urban | seco | 93 (16,7) → 90 (16,7) | 89 (16,7) → 85 (16,7) | 86 (16,7) → 107 (16,7) | 11,9 → 12,5 |
| urban | mojado | 83 (16,7) → 89 (16,7) | 84 (16,7) → 87 (16,7) | 93 (16,7) → 75 (16,8) | 11,9 → 13,1 |
| night | seco | 120 (8,4) → 120 (8,4) | 120 (8,4) → 120 (8,4) | 120 (8,4) → 120 (8,4) | 11,6 → 12 |
| night | mojado | 119 (8,4) → 120 (8,4) | 120 (8,4) → 100 (8,4) | 117 (8,4) → 116 (8,5) | 11,1 → 11,9 |
| coast | seco | 102 (16,6) → 112 (16,6) | 120 (8,4) → 112 (16,6) | 61 (24,9) → 106 (16,7) | 21,4 → 14,8 |
| coast | mojado | 87 (16,7) → 96 (16,7) | 90 (16,7) → 85 (16,7) | 85 (16,7) → 83 (16,7) | 20,9 → 14,5 |

En marcha la media queda igual dentro del ruido de una sola pasada (la tarjeta manda y las cámaras no ven lo mismo): unas
celdas suben y otras bajan. Repetidas tres veces las dos peores, `track` en mojado: forest 60/61/58 → 59/60/54, urban 73/77/78 → 78/84/82. La mejora está en los picos y en la carga de `coast`. Las demás cargas suben hasta 1,2 s por la precarga.

## Herramientas

- `tools/picos.mjs`: cada fotograma y qué pasó en los peores. `vsync=1` es lo que ve el jugador; `dir=copia,.` compara versiones;
  `auto=1 t=0 warm=0` mide el arranque.
- `tools/pasos.mjs`: GPU por pasada; `sin=` apaga piezas.
- `show`, `shot`, `tour`, `fxcost`, `look` y `nature/perf` cuentan ya solo fotogramas dibujados. `ciudad/perfil.mjs` no se ha revisado.

## Archivos de otros hilos

`js/car/mirrors.js` (dos líneas: su cristal entra en la precarga), `js/city/{blocks,serena,surf}.js`, `js/nature/cover.js`,
`js/show/soft.js`, `js/textures.js`, `js/main.js`. La simulación no cambia: `mpsync` da la huella de `v2` en gp y urban.

## Pendiente

- Un hueco de ~200 ms hacia los 9 s y alguno suelto de ~100 ms, igual antes y ahora, con el hilo principal en reposo. Salen también con el
  juego sin dibujar, y una página vacía da huecos parecidos: apunta al Chromium de pruebas. Sin comprobar en un Chrome normal.
- Una ráfaga en `night` mojado T-cam (11 fotogramas de ~95 ms seguidos) vista una sola vez, sin causa conocida.
- **`forest` mojado en `track` no asegura los 60 FPS**: 54-60 y p95 de 25 ms en tres pasadas (antes 58-61). Manda la tarjeta (~15 ms,
  más de 5 M de triángulos con teleobjetivo).
