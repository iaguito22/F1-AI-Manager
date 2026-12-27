# Espectáculo

Realización, cámaras, repeticiones, modo foto y efectos. El sonido no es de este hilo.

## Señales para el sonido

`import { SHOW } from './show/signals.js'`. `SHOW.on((tipo, datos) => …)` devuelve la función para darse de baja. Los datos no se modifican. Las posiciones están en metros del mundo.

| Señal | Datos | Cuándo |
|---|---|---|
| `hit` | `car, other, wall, soft, k (0..1), x, y, z` | Golpe entre coches, o contra el muro (`wall`); `soft` si es barrera blanda |
| `debris` | `car, k, broken` | Se rompe o se suelta una pieza |
| `sparks` | `car, k, x, y, z` | El fondo empieza a rascar (ráfagas de 0,1 a 0,5 s) |
| `smoke` | `car, k, x, y, z` | Bloqueo o derrape con humo (como mucho una cada 1,2 s por coche) |
| `cut` | `type, car, replay` | Cambio de plano, en directo o en repetición |
| `story` | historia: `kind, a, b, v…` | La realización cambia de historia. `kind`: `duel`, `hunt`, `climb`, `trouble`, `pit`, `rejoin`, `gamble`, `incident`, `calm`, `leader`, `line`, `flag`, `safety` (coche de seguridad en pista) y `restart` (relanzamiento) |
| `replay` | `on, reel` | Empieza o acaba una repetición o el resumen |
| `wipe` | `label` | Cortinilla (el cambio ocurre a los 0,4 s) |
| `photo` / `shutter` | `on` / nada | Se abre o se cierra el modo foto / se guarda una foto |

Estado continuo en `SHOW.now`, puesto al día en cada fotograma: `rate` (ritmo: 1 en directo, 0,3 a 1 en cámara lenta), `replay`, `photo`, `spray` (0 a 1, cuánta agua levantada envuelve la cámara), `cam` (tipo de plano), `focus` (coche) y `cut` (contador de cortes). Bloqueo, patinaje, deriva, piano, hierba y grava por rueda se leen mejor en `car.w[]`, o ya resumidos con `tyreSignals(T, car)` de `js/show/tyres.js`.

## Cómo está montado

| Archivo | Qué hace |
|---|---|
| `js/director.js` | Elige coche y plano. Las sesiones de vueltas siguen por vuelta lanzada; la carrera, por historias |
| `js/show/stories.js` | Historias de carrera: duelo, caza, remontada, avería, parada, vuelta a pista, apuesta de gomas, incidente, salida, líder y meta. Prevé la siguiente frenada fuerte y pone la cámara antes |
| `js/show/rig.js` | Operador: inercia, zoom, encuadre de la pareja, vibración a bordo, líneas de visión |
| `js/replay.js` | Graba 90 s a 40 Hz, elige momentos, monta los ángulos y pone la cámara lenta. No escribe en la simulación: los campos se cambian solo mientras se dibuja |
| `js/show/photo.js`, `dof.js` | Modo foto (F), profundidad de campo y calima |
| `js/fx.js` | Reparte lo que hace cada coche entre los sistemas de abajo; daños, piezas, barreras y grava |
| `js/show/soft.js` | Humo, polvo y agua a media resolución, iluminados por sol, cielo y luces traseras |
| `js/show/bits.js`, `marks.js`, `marbles.js` | Chispas, piedras y hojas; huellas y vapor de alerón; virutas de goma |
| `js/show/ghost.js`, `graphics.js` | Fantasma de la mejor vuelta en libres y clasificación; rótulo de la historia |

Todos los efectos usan reservas fijas en anillo: la partícula se escribe al nacer y la tarjeta calcula su movimiento. `app.roll(grabación, desde, hasta)` vuelve a pasar unos segundos sin dibujarlos para que una repetición o una foto empiece ya con su humo y su agua.

**Ritmo de tele.** `dir.race.tempo()` devuelve 1, 2, 4 o `null` según lo que pasa en la historia elegida, y `ui.tvSpeed` lo usa para el botón «TV»: duelo cerrado, incidente, salida, relanzamiento y meta a 1×; el resto se acelera. En modo mánager, las historias de otros equipos van como mínimo a 2×. No corre durante una repetición ni en el modo foto.

**Coche de seguridad.** Mientras la bandera no es verde los duelos pesan la cuarta parte, la historia es la fila (`safety`) y, al apagarse las luces, `restart`: helicóptero con el grupo, cámara del segundo, punto de frenada y plano alto. La repetición graba también el coche de seguridad.

`urban` no tiene ninguna cámara puesta a mano: todas salen del trazado.

## Preferencias de cámara

`js/show/prefs.js` lee `window.f1CameraPrefs` en cada fotograma; la interfaz solo tiene que escribirlo. Si falta el objeto o un valor no es un número, vale el de por defecto.

| Campo | Rango (defecto) | Efecto |
|---|---|---|
| `shake` | 0 a 2 (1) | Vibración en T-cam, cockpit, morro y trasera. 1 es la ya reducida; 0 quita las ondas y casi todo lo que transmite la carrocería. La inclinación lenta en curva y frenada se queda |
| `wide` | 0 a 20 (0) | Grados de más en los planos exteriores. Por debajo de unos 17° de campo se abre en proporción (hasta 2,2 veces): sumar 20° a un teleobjetivo de 6° dejaría el coche en un punto. No toca a bordo, cámara libre ni modo foto |
| `hold` | 0,75 a 2 (1) | Multiplica el mínimo (2,6 s) y el ritmo de los planos, también a mitad de plano. Por encima de 1 las cámaras fijas siguen más tiempo al coche tras pasar |

Una cámara fija no puede durar más de lo que ve el coche: con `hold` alto salen más planos de seguimiento. Accidentes, salida, boxes y meta mandan sobre el mínimo.

A bordo, la posición va fija a la carrocería y la dirección pasa por dos filtros en serie, con el rumbo medido respecto a la pista para no llegar tarde a las curvas. `node tools/cams.mjs` mide todo esto sin dibujar.

## Cambios en archivos de otros

- `js/render/post.js` (Luz): dos llamadas tras la oclusión (`soft.draw`, `dof.draw`), la profundidad a media resolución se calcula también si hay partículas, y la caja de coche del desenfoque llega a 3,9 m (el alerón delantero salía barrido).
- `js/render/index.js` (Luz): un corte del realizador (`camera.userData.cut`) también invalida el fotograma anterior.
- `js/weather.js` (Luz): apagado el spray antiguo.
- `js/world.js` y `js/world/stands.js`: los tejados de las gradas cuentan como obstáculo para las cámaras.
- `tools/e2e.mjs`: pulsa el botón «Dar la salida» que esté visible (el plan de carrera de la parrilla tapa el de la barra).
- `js/city/dressAlba.js` (Ciudades): las copas de los árboles cuentan como obstáculo para las cámaras.
- `js/nature/forestry.js` e `index.js` (Naturaleza): `world.treeBlocked(a, b)`, si un árbol tapa la línea entre dos puntos.
- `js/main.js`: detalle del coche y reserva de coches después de mover la cámara; repetición sin tocar la simulación; modo foto, rótulo y fantasma.
- `js/ui.js` e `index.html` (Juego): botón y tecla de foto, ritmo de tele guiado por la historia, repetición también en multijugador, barra inferior en una fila entre 1100 y 1760 px, estilos nuevos.

## Estado (27-12-2026)

FPS tras juntar `v2` (física, ciudades, coches, coche de seguridad), RTX 3050 portátil, 1600×900, calidad alta, 22 coches, gp seco:

| Plano | FPS | p95 (ms) |
|---|---|---|
| Pista | 100 y 110 (`v2` antes: 98 y 105) | 19,7 y 19,3 (15,4 y 14,9) |
| Helicóptero | 122 y 92 (172 y 109) | 15,8 y 16,7 (8,7 y 16,7) |
| Cámara T | 138 y 141 (121 y 147) | 10,4 y 9,7 (11,6 y 9,2) |
| Exterior | 138 y 133 (126 y 119) | 9,8 y 9,9 (11,2 y 11,7) |

En gp mojado: pista 87, helicóptero 117, cámara T 126, exterior 111. En urban seco: pista 120, helicóptero 120, cámara T 89 y exterior 87, estas dos con tirones (ver Peticiones). En urban con calidad baja: pista 166, exterior 164. El helicóptero dibuja un 50 % más de triángulos que antes (3,3 millones frente a 2,2).

Dos pasadas alternadas en gp seco y una en lo demás, con la máquina compartida: entre pasadas iguales ha llegado a haber el doble de diferencia. El coste de los efectos se mide mejor con `tools/fxcost.mjs`, que alterna encendido y apagado: 0,6 ms o menos por fotograma, medido antes de esta fusión.

Comprobado: `tools/e2e.mjs` en modo ver (60 de 60) y mánager (75 de 75); una carrera de tres vueltas en cada circuito con el director automático, repeticiones de accidente en gp y urban, coche de seguridad en gp y forest, y la meta en gp, urban y night.

Repetido con la segunda fusión de `v2` (811777b): los dos recorridos completos, sin fallos, y cuatro carreras de tres vueltas (urban y coast en seco, night y forest en mojado; nota de encuadre de 9,49 a 9,67). Los FPS de gp son anteriores a esa fusión; los de urban, posteriores.

Sin comprobar: repeticiones en multijugador.

## Peticiones

- **Ciudades o rendimiento:** tirones en `urban` con calidad alta, en cámara T y exterior. Medido por turnos, dos pasadas: p95 de 31 a 70 ms en `v2` antes de Espectáculo y de 24 a 56 ms después, con medias de 88 a 97 FPS en los dos. No salen en calidad baja (8 ms). Causa sin buscar. Se reproduce con `node tools/show.mjs track=urban t=30 cam=tcam,chase perf=1`.

## Referencias

- [La realización del GP de Alemania desde la galería](https://motorsportbroadcasting.com/2018/08/18/stay-on-this-stay-on-this-the-split-second-decisions-behind-formula-1s-television-direction/) y [el equipo del helicóptero](https://www.autosport.com/f1/news/how-f1s-helicopter-footage-was-brought-to-a-higher-level/10373493/). Mantener la historia aunque cambie la cámara, preparar el siguiente plano antes de la maniobra y conservar la referencia espacial.
- [Partículas y coste de relleno, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles) y [movimiento, iluminación y transparencia del humo](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-6-fire-vulcan-demo). Separar los detalles duros de las capas blandas y limitar la superficie transparente cerca de la cámara.
- [Síntesis de motor informada por la física](https://www.researchgate.net/publication/280086598_Physically_informed_car_engine_sound_synthesis_for_virtual_and_augmented_environments) y [control por carga y escape](https://akaudio.com/en/portfolio/akenginesynth.html). Partir de los pulsos del V6 orgánico y grave elegidos por el jugador, variar la excitación y la mezcla según carga y régimen.

## Comprobar

```powershell
node --test tools/cam-prefs.test.mjs
node tools/cams.mjs track=gp mode=board
node tools/cams.mjs track=gp,urban prefs=hold:1.5,wide:10
node tools/show.mjs track=gp t=24 cam=track,heli,tcam,auto out=shots/show/prueba
node tools/show.mjs track=gp t=30 cam=chase,track,heli,tcam perf=1 out=shots/show/prueba
node tools/show.mjs track=gp laps=10 race=1 every=4 out=shots/show/carrera
node tools/racestats.mjs shots/show/carrera/gp-dry-417-auto.json
node tools/show.mjs t=60 cam=replay@overtake,replay@overtake out=shots/show/rep
node tools/photo.mjs track=night wx=wet t=50
```

El ensayo de FPS pide las dos plazas de GPU. Las hojas se generan en el navegador de pruebas a partir del lienzo real del juego. El JSON asocia cada fotograma con el piloto, encuadre, visibilidad, cámara, cortes y sucesos. Las puntuaciones geométricas sirven para localizar defectos y se contrastan con las imágenes.

