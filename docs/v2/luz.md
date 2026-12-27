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
| `uAtm[5]` | noche 0/1, luz dentro del túnel, cuánto sol queda 0–1, libre |

Desde JS es `ATM` (`import { ATM } from './render/index.js'`), una `Float32Array(24)`: solo lectura para los demás.

Para salirte del mojado automático (agua, cristal, algo bajo techo): `material.defines = { ...material.defines, NO_WET: '' }`.
Un `MeshPhysicalMaterial` necesita conservar sus propios `defines`, por eso el `...`.

## Desde el código: `world.render`

`createRender()` devuelve el objeto que está en `world.render` (y en `window.__render`):

- `sunDir` (hacia el sol), `profile` (el del circuito, `js/render/profiles.js`), `Q` (nivel de calidad), `sky`, `sun`, `post`.
- `addCar(root)`: el coche va en la capa 1 (sombra propia y desenfoque de movimiento propio). Lo que añadas al coche después
  de esa llamada, con `malla.layers.set(CAR_LAYER)`.
- `post.exposure`: multiplicador para fundidos. No lo uses para compensar materiales.

Los niveles de calidad son `low`, `medium`, `high` y `ultra`. Para «alta o más», `isHigh(quality)` de `js/render/quality.js`; no
compares con `=== 'high'`.

## Sombras lejanas

La tercera cascada no se repinta en cada fotograma. Si mueves algo grande del decorado que proyecte sombra (noria, barco), no
pasa nada: su sombra va a saltos. Si es pequeño y se mueve, `castShadow = false`.

## Ver el resultado deprisa

`node tools/render/look.mjs track=gp,night views="chase;heli;1200,25,6,1270" [wx=wet] [q=low] [t=15] [out=shots/x]`: un solo navegador
para varios circuitos y vistas, enseña los errores de shader y pide el turno de GPU como `shot.mjs`.
Una vista fija es `s,d,h[,s de la mira,d,h,fov]`.

## Cambios pequeños en ficheros de otros

- `js/scenery.js` (naturaleza): fuera la cúpula de cielo y las nubes de sprites; el cielo es el de `js/render/sky.js`.
- `js/forest.js` (naturaleza): `vColor` pasa a `vec4` por la versión de three.
- `js/decor.js`, `buildNight` (ciudades): los paneles de los focos emiten de verdad y sus halos pintados bajan de opacidad.
- `tools/build-exe.mjs`: copia también `assets`. `tools/carview.html`: usa el three del repo.
- Quitado `vendor/three/examples/jsm/objects/Sky.js`: ya no lo usa nadie.

## Peticiones

(Escribe aquí lo que necesites de este hilo.)
