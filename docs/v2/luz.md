# Luz y materiales: motor, API y reglas

Dueño: hilo «Luz y materiales». Aquí está lo que necesitas para que mapas, coches y efectos usen la misma luz.

## Motor elegido: WebGL2 con three r188

Era r170. Medido en la RTX 3050 con 700 mallas, 1,3 M de triángulos, sombras, 1600×900 y sin límite de FPS:

| | FPS | JS por fotograma |
|---|---|---|
| WebGL2 (r188) | 218 | 4,2 ms |
| WebGPU (r188) | 76 | 12,7 ms |

Aquí manda el número de objetos, y con muchas llamadas el renderizador WebGPU de three gasta el triple de procesador. Además
obligaría a reescribir en TSL todos los `ShaderMaterial` y `onBeforeCompile` del juego, y no va en todos los navegadores.

Dos cambios de r170 a r188 que te pueden tocar:
- `vColor` es `vec4` siempre (también sin alfa). Si parcheas `color_vertex`, usa `vColor = vec4(1.0)` y `vColor.rgb *= …`.
- Profundidad invertida: si escribes `gl_Position.z` a mano, mira `USE_REVERSED_DEPTH_BUFFER`. Lo normal no se entera.

## Qué sale gratis (no llames a nada)

Todo `MeshStandardMaterial` / `MeshPhysicalMaterial` / `Lambert` que añadas a la escena recibe ya:
- **Sol con sombras en tres cascadas** (nítidas junto al coche enfocado, hasta 420 m en alta) y sombras de nubes.
- **Entorno (IBL)** del mismo cielo que se ve. Se recalcula solo cuando se nubla.
- **Perspectiva aérea y bruma por altura**, del color real del cielo en esa dirección.
- **Oclusión ambiental**, desenfoque de movimiento, bloom, exposición automática, AgX y color del circuito.
- **Mojado**: con lluvia, lo que mira hacia arriba se oscurece y brilla.

## Reglas

- **No añadas luces direccionales ni hemisféricas, ni toques `scene.environment`, `scene.fog`, la exposición o el tonemapping.** Con
  una cuarta luz direccional con sombra se cae el sol de cascadas. Puntuales o focos sueltos: con cuentagotas y sin sombra.
- **Colores físicos.** El albedo de casi todo está entre 0,03 y 0,8 (lineal): nada blanco puro ni negro puro. Césped ≈ `0x4a5a2a`,
  hormigón ≈ `0x9a968e`, asfalto ≈ `0x4a4a4c`, pintura blanca ≈ `0xd8d8d4`. Los colores chillones de la V1 ahora cantan.
- **`envMapIntensity` a 1.** Los ajustes de la V1 a 0,3–0,5 compensaban un entorno falso.
- **Lo que emite luz** lleva `emissiveIntensity` de verdad: pantalla 2–4, ventana de noche 1–3, neón 6–10, foco 30–50. El halo lo pone
  el bloom; no dibujes sprites de halo salvo muy tenues.
- **`toneMapped: false` ya no hace nada**: todo pasa por el posprocesado.
- **`ShaderMaterial` propios**: devuelve color **lineal HDR**. Un blanco a la sombra ronda 1 y al sol, 2–3. Para la niebla: `fog: true`,
  `uniforms: { ...UniformsUtils.clone(UniformsLib.fog), … }` y los cuatro `#include <fog_…>` de siempre. En el vértice hace falta `mvPosition`.
- **Transparentes** que salgan sobre objetos cercanos: `transparent: true` y `depthWrite: false`, como siempre.

## Biblioteca de materiales: `surface()`

`surface('hormigon', { size: 3, color: 0xd8d4cc, macro: 0.15 })` devuelve un `MeshStandardMaterial` con color, relieve y rugosidad de
foto. Nombres en `SURF` (`js/render/materials.js`). Las coordenadas son de mundo y en metros: no hace falta desplegar nada. En lo que
se mueve o va instanciado con giro, `uv: true`. Las texturas se comparten: pide las que quieras.

Si le cambias el `onBeforeCompile` a uno de estos, llama antes al suyo (`const base = m.onBeforeCompile`), porque ahí va su uniform
`uSurf`, y dale tu propia `customProgramCacheKey`. Si no, sale un color plano o el sombreador de otro. Su `color` interno
está multiplicado para compensar la foto: no lo uses para teñir otra textura.

`defines` que entiende cualquier material estándar:

| | |
|---|---|
| `SSS: '0.8'` | luz que atraviesa: hojas, hierba, telas, orejas de peluche. A contraluz brillan |
| `SSR: '', SSR_N: Q.ssr` | reflejos de pantalla; tu código escribe `ssrWet` (0–1) antes de las luces. Con `SSR_NRM`, además, `ssrNrm` |
| `NO_WET: ''` | sin mojado automático |
| `PACK`, `WUV`, `MACRO` | los pone `surface()` |

En los sombreadores hay `sfHash(ivec2)` y `sfNoise(vec2)`, declarados en `<common>`: lo tuyo que los use, después de esa línea.

## Agua, lluvia y luz de noche para la espuma

- Cuánta agua hay donde pisa un coche: `waterAt(T, sim.track, s, d)` (`js/physics/trackstate.js`). El suelo dibuja ese mismo dato.
- Lluvia ahora: `ATM[18]`. Viento: `world.render` lo acumula en `ATM[14]` y `ATM[15]` (metros).
- De noche, la luz de los focos en un punto: en un `ShaderMaterial`, `uniforms: { ...FLOODS }`, el texto `FLOOD_GLSL` (`js/render/floods.js`)
  y `floodAt(p)`, que da la irradiancia; `floodRain(p, v)` es la que devuelve una gota o una nube de agua (`v`: de la cámara al punto).
- De día, el color del sol es `sun.lights[0].color` por su `intensity`, y el del cielo nublado ronda `ATM[0..2]`.
- Las gotas de la lente: `post.lens` y `post.lensAir`, las lleva `js/weather.js`. Una salpicadura gorda puede subir `post.lens` un momento.

**Focos nuevos**: `world.floods.push({ x, y, z, dx, dy, dz, k: 1000 })` antes de `world.bake()`. Con eso ya iluminan la lluvia, el humo y
el aire (el halo que se ve alrededor sale de ahí). No pintes halos con `Points`: se suman a este.

**Mapa de luz de la noche** (`bakeNight` en `js/render/floods.js`): de noche la luz direccional hace de focos, y un mapa calculado desde
`world.floods` dice cuánta llega a cada sitio. En la pista, charcos de luz suaves; a partir de ahí, oscuridad. Vale para cualquier
material estándar sin tocar nada. No oscurezcas a mano lo lejano. Un foco puede llevar `gy` (altura del suelo bajo él).
Para iluminar una zona sin torres (hotel, plaza, aparcamiento): `world.glows.push({ x, z, r, e, y })` antes de `world.bake()`; `r` radio en
metros, `e` fuerza (1 = como la pista), `y` altura hasta la que llega. Lo que tiene luz propia sigue siendo `emissive`.
Las sombras de los coches bajo las torres salen solas (`js/render/nightcars.js`).

## Tormenta

Con lluvia por encima de 0,55 caen relámpagos (`js/render/storm.js`). `world.render.storm.last` es `{ t, dist, power }`: segundos desde el último,
metros a los que cayó y fuerza. El trueno llega cuando `t >= dist / 340`. `uAtm[5].w` (`ATM[23]`) es el destello de ahora (0..1) para quien quiera
usarlo en su shader; los materiales normales ya se iluminan solos. `storm.strike(camera, fuerza)` provoca uno.

Las gotas en la pintura de los coches salen solas si el material tiene `userData.carPaint.close` y `vPoint` (metros del propio coche).

## Niebla baja y arcoíris

`js/render/mist.js`: niebla a jirones pegada al suelo, más espesa en las hondonadas; en Neural Park y Monte Alto siempre (`mist` y `mistH` en
`profiles.js`) y con lluvia en todos. `world.bake()` saca de `world.meshY` el mapa de alturas y `post.js` la suma en el paso de luz volumétrica
(1/4 de resolución, solo en calidad alta). Cuando el sol vuelve con la pista aún mojada sale un arcoíris enfrente del sol (`uBow` en `sky.js`;
solo donde el sol está a menos de 40°: Monte Alto y Puerto Alba).

## Goteras

`(world.eaves ||= []).push([[x, y, z, ySuelo], …])` (un punto cada pocos metros por el borde del tejado, antes de `world.bake()`) y con lluvia
chorrea agua por ahí. Ya lo hacen los boxes y las gradas con cubierta (`buildStand` devuelve `eave`). Solo en calidad alta (`js/world/rain.js`).

## Túneles

`bakeTunnel(T, { t0, t1, RH, row, step, lamp: [largo, ancho], phase, half, color, power })` (`js/render/tunnel.js`), antes de `world.bake()`.
`t0` y `t1`: metros de pista donde empieza y acaba; `RH`: alto; `row`: a qué distancia del centro va cada fila de lámparas; `step` y `phase`:
cada cuántos metros hay una y dónde cae la primera; `half`: medio ancho entre paredes. Dentro, cualquier material estándar deja de ver el
cielo y recibe la luz de las lámparas; se ven pasar por la carrocería y la pista. Las bocas funden con la luz de fuera. Las paredes van con
su color normal: no las oscurezcas. Ejemplo en `js/city/tunelMar.js`.

## Haces de sol

Los calcula el posprocesado mirando las sombras: salen solos entre árboles, bajo los tejados y a la entrada de un túnel, si lo que
tapa tiene `castShadow`. Cuánto polvo hay es `shaft` en `js/render/profiles.js`.

## Público y gente

`addCrowd(scene, [{ p: [x, y, z], yaw, sit, cell, color }], { seed, fans, colors })` (`js/world/crowd.js`): toda la gente que quieras en una
llamada, de cerca con volumen y luz correctos. `yaw` es hacia dónde miran. Con `cell` eliges postura: de pie tranquilos 7, 9 (haciendo
una foto), 11, 13 y 14; sentados 0, 2, 4 y 5; sin ella, animando. Sirve para laderas, balcones, paddock y playa.

## Edificios y mobiliario en pocas mallas: `js/world/kit.js`

- `new Kit(T, pos)`: cajas, cilindros, tubos y rótulos con color por vértice; `build(scene, mats)` los deja en una malla por material.
- `new Sweep(pos)`: barre un perfil a lo largo de la pista, con coordenadas en metros.
- `glassMaterial({ night, room, bay, lit, frame })`: muro cortina con despachos y gente detrás, sin geometría. Necesita lo que da `Sweep`.

Ejemplos: `js/world/pit.js` (boxes) y `js/world/furniture.js` (pórtico, puente, comisarios, pantallas, carteles, torres de cámara).

## Lo quieto se junta: `world.bake()`

`main.js` lo llama con todo montado. Une por zona y material lo que no se mueve. Marca con `userData.dynamic = true` lo que se
mueve, se oculta o cambia, y con `material.userData.live = true` los materiales a los que les cambias el color o la emisión en marcha.

`world.render.onBefore.push((cámara, foco, corte) => …)`: se llama justo antes de dibujar, con la cámara ya puesta.

## Pantallas gigantes

Enseñan el fotograma anterior de la retransmisión con la torre de tiempos encima. Para otra pantalla, `SHOT` de `js/render/chunks.js`
(`tShot`, `uShot`) es esa imagen, en lineal HDR.

## Datos del ambiente en tus shaders

Cualquier material de three tiene ya declarado `uniform vec4 uAtm[6]` (en vértice y fragmento). En un `ShaderMaterial` propio con niebla
también, solo hay que usarlo en el fragmento después de `<fog_pars_fragment>`.

| | |
|---|---|
| `uAtm[0]` | color de la bruma hacia el sol, densidad de la bruma |
| `uAtm[1]` | color de la bruma al lado contrario, densidad del aire |
| `uAtm[2]` | dirección **hacia** el sol (mundo), 1/altura de la bruma |
| `uAtm[3]` | altura base, sombra de nubes 0–1, viento x y z acumulado (m) |
| `uAtm[4]` | suelo mojado 0–1, trazada mojada 0–1, lluvia ahora 0–1, tiempo (s) |
| `uAtm[5]` | noche 0/1, luz dentro del túnel, cuánto sol queda 0–1, relámpago 0–1 |

Desde JS es `ATM` (`import { ATM } from './render/index.js'`), una `Float32Array(24)`: solo lectura para los demás.

Para salirte del mojado automático (agua, cristal, algo bajo techo): `material.defines = { ...material.defines, NO_WET: '' }`.
Un `MeshPhysicalMaterial` necesita conservar sus propios `defines`, por eso el `...`.

## Desde el código: `world.render`

`createRender()` devuelve el objeto que está en `world.render` (y en `window.__render`):

- `sunDir` (hacia el sol), `profile` (el del circuito, `js/render/profiles.js`), `Q` (nivel de calidad), `sky`, `sun`, `post`.
- `addCar(root, lejano)`: el coche va en la capa 1 (sombra propia y desenfoque de movimiento propio). Lo que añadas al coche después
  de esa llamada, con `malla.layers.set(CAR_LAYER)`.
- `post.exposure`: multiplicador para fundidos. No lo uses para compensar materiales.

Los niveles de calidad son `low`, `medium`, `high` y `ultra`. Para «alta o más», `isHigh(quality)` de `js/render/quality.js`; no
compares con `=== 'high'`.

## Sombras lejanas

La tercera cascada no se repinta en cada fotograma. Si mueves algo grande del decorado que proyecte sombra (noria, barco), no
pasa nada: su sombra va a saltos. Si es pequeño y se mueve, `castShadow = false`.

## Quién da sombra

**Nunca lo decide lo que ve la cámara.** Un árbol o una farola fuera de cuadro, o que cambia de detalle, sigue tapando el sol: si se quita
de las sombras, desaparecen de golpe del asfalto que sí se ve. Si tu decorado se rellena por instancias según la cámara:

- Lleva aparte una lista de lo que da sombra, en una malla que solo vean las cámaras de sombra (capas 6, 7 y 8: una por cascada; 9: árboles).
- Llénala con `sun.hits(i, x, y, z, radio, margen)`: dice si algo puede tapar el sol en la cascada `i`. Vale rehacerla cada 5 m con margen 8.
- La cascada lejana solo se repinta cuando cambia `sun.version`: rehaz su lista entonces.
- Si la pieza deja de dibujarse de lejos, su sombra tiene que durar más que ella (en las cercanas, hasta ~200 m).

Ejemplos: `DynSet.shadows` (`js/city/blocks.js`) y `shade` (`js/nature/forestry.js`). `main.js` coloca las cascadas (`sun.update`) antes de
actualizar el decorado, para que en un corte de plano la lista sea ya la de la cámara nueva. Las cascadas pasan del coche a la cámara sin
saltos y el borde de la lejana lo funde `chunks.js` con el centro de cada fotograma (viaja en `shadow.intensity`, que no se usa para otra cosa).

`node tools/render/sombras.mjs track=gp,urban views="chase;tcam;heli"` cuenta las sombras que saltan, con sondas quietas en el suelo; `coste=1` mide.

Medido (100 imágenes por vista; chase, tcam, cockpit, track y heli; seis circuitos): de 22.796 cambios bruscos de sonda a 250. Los que quedan
están casi todos en `urban` (199), lejos de la cámara. Los coches a más de ~90 m del enfocado solo llevan sombra de contacto, como antes.

## Ver el resultado deprisa

`node tools/render/look.mjs track=gp,night views="chase;heli;1200,25,6,1270" [wx=wet] [q=low] [t=15] [out=shots/x]`: un solo navegador
para varios circuitos y vistas, enseña los errores de shader y pide el turno de GPU como `shot.mjs`.
Una vista fija es `s,d,h[,s de la mira,d,h,fov]`; con `@sol20` detrás mira al sol girada 20°, y `#screen.0.40.30` enfoca un mueble de `world.spots`.
`node tools/render/prof.mjs track=gp views="chase;heli"`: en qué se va el tiempo de un fotograma, quitando piezas una a una.

## Cambios pequeños en ficheros de otros

- `js/scenery.js` (naturaleza): fuera la cúpula de cielo y las nubes de sprites; el cielo es el de `js/render/sky.js`.
- `js/forest.js` (naturaleza): `vColor` pasa a `vec4` por la versión de three.
- `js/decor.js`, `buildNight` (ciudades): los paneles de los focos emiten de verdad y sus halos pintados bajan de opacidad.
- `js/decor.js`, `buildNight` (ciudades): cada foco se apunta en `world.floods` y desaparece la nube de halos. **Al llevarlo a `js/city/night.js`, conservad
  las dos cosas**: sin `world.floods` la lluvia de noche no brilla y el aire no se ilumina.
- `js/coast.js` (ciudades): luz del túnel con `bakeTunnel`, sin el oscurecido a mano de las paredes; la roca llama al `onBeforeCompile` del terreno y no se multiplica por su tinte (salía morada).
- `js/city/dressNoor.js` y `landNoor.js` (ciudades): los arcos de LED se apuntan en `world.glows` (sin focos, debajo no se veía nada) y las torres de focos no dan sombra.
- `js/scenery.js` (naturaleza): las torres de televisión las hace `buildCameraTowers` de `js/world/furniture.js`.
- `js/show/marks.js` (espectáculo): el vapor de aleta se deshace cerca de la cámara y es más tenue (en la vista de persecución salía como dos barras opacas).
- `js/nature/kit.js` (naturaleza), `viaduct`: las pilas se quedan 40 cm por debajo del punto más bajo del tablero (con peralte asomaban 6 cm por encima del asfalto como dos vigas).
- `tools/build-exe.mjs`: copia también `assets`. `tools/carview.html`: usa el three del repo.
- Quitado `vendor/three/examples/jsm/objects/Sky.js`: ya no lo usa nadie.

## Peticiones

(Escribe aquí lo que necesites de este hilo.)

- **Espectáculo / ciudades**: en Al Noor alguna cámara de pista queda detrás de un arco de LED, que tapa media imagen. Convendría contar los arcos como obstáculo al elegir la torre.
- **Naturaleza**: grupos de árboles que se funden a puntos contra el cielo al cambiar de nivel de detalle (gp, cámaras de teleobjetivo).

- **Sonido**: el trueno. `world.render.storm.last` da el momento, la distancia y la fuerza de cada relámpago (ver «Tormenta»).
