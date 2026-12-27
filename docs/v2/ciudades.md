# Mapas urbanos y costa (`v2-ciudades`)

## Puerto Alba (`urban`), antes Porto Cidade

Circuito nuevo entero, trazado incluido (decisión del usuario). El id sigue siendo `urban`.

- 5.711 m, 14 curvas, 44 m de desnivel, ideal 1:20,2. Boxes y parrilla donde estaban (recta a z = 0, boxes a la derecha).
- Vuelta: recta del puerto y frenada (1), enlace (2), avenida en curva de un kilómetro junto a la playa, horquilla de la
  plaza (3), subida con eses por el casco viejo a 15,6 m de ancho (4-8), cresta (9), horquilla del castillo a 48 m (10),
  bajada (11), derecha ciega (12), enlace (13) y curvón final de 132° (14).
- Se dibujaron tres (`tools/ciudad/trazados.json`; plano en `shots/porto/trazados.png`). Dos carreras de 7 vueltas en
  seco con cada uno: A 140 adelantamientos y 16 contactos de media, B 106 y 14, C 82 y 12. Se eligió A: es el que más
  reparte los adelantamientos (2, 1, 9, 5, 3). El trazado viejo daba en una carrera de 10 vueltas 153 y 37 contactos.
- `meta.stands` en `track.js`: gradas propias de un circuito `[s, largo, lado, filas, techo]`; las lee `world.js`.
- Trazada ideal regenerada solo para `urban`; los otros cinco circuitos dan geometría, muros e ideal idénticos.

## Cómo está hecha la ciudad (`js/city/`)

- `alba.js` costa, muelles, playa, isla y alturas · `plan.js` ocupación y calles · `buildAlba.js` barrios, aceras, muelles y playa ·
  `dressAlba.js` monumentos y vida · `aereo.js` tren elevado · `landmarks.js` monumentos · `props.js` catálogo de piezas ·
  `modules.js` módulos de fachada · `blocks.js` edificios e instancias · `surf.js` materiales · `water.js` agua.
- **Fachadas**: cada edificio es un plano por fachada con los módulos horneados (color, normal, oclusión) y, a menos de ~95 m,
  los módulos de verdad instanciados. Los interiores son falsos, con paralaje en el shader.
- **Agua**: capa **5 (`REFL`)** para lo que se refleja. Una consulta de oclusión evita pintar el reflejo si el agua no se ve.
- **Sombras**: capas **6, 7 y 8** de las cámaras de sombra, una por cascada. Las piezas tienen gemelas en esas capas, con su propia
  lista: lo que tapa el sol en cada cascada, se vea o no (`DynSet.shadows`; ver «Quién da sombra» en `luz.md`). Lo que se mueve o se rellena en marcha lleva `userData.dynamic`.
- **Lugares**: Torre del Alba (horquilla de la plaza), castillo, basílica, concha del auditorio, noria del morro, puente
  colgante, terminal de contenedores, crucero, paseo y playa de la bahía, isla del faro, tren elevado.
- **Medir**: `node tools/ciudad/perfil.mjs track=urban views="chase;1500,26,6,1560"` da el tiempo con y sin cada parte.

## Al Noor (`night`)

La pista no se toca; el resto es nuevo: laguna con horizonte de rascacielos, hotel de la Media Luna, zoco y fuerte, paseo
con palmeras, campamento en las dunas, oasis, feria, concierto, arcos de luz sobre la pista, drones, láseres, fuentes y
fuegos artificiales cuando gana el primero.

- `noor.js` plano y alturas · `buildNoor.js` ciudad · `dressNoor.js` monumentos y vida · `landNoor.js` monumentos ·
  `luces.js` luz de la ciudad, rótulos, drones, láseres y fuegos · `night.js` entrada.
- `director.js`: `world.camOff` aparta las cámaras de TV de un edificio; `scenery.js`: `out.city.cams(lista)` quita farolas y
  árboles que estorban a una cámara. Los usan los tres circuitos.

## Punta Serena (`coast`)

La pista no se toca. El sitio pasa a tener relieve de verdad (el de `js/nature`, erosionado) rodeado de mar por tres lados.

- `serena.js` línea de costa, fondo, playas y farallones (sin three.js: lo usa también `tools/nature/designs.mjs`) ·
  `serenaMap.js` lo que se decide antes de plantar (pueblo, olivares, viña, claros) · `costaMalla.js` acantilados ·
  `tunelMar.js` túnel con galería de arcos · `pueblo.js` casas en gradas, calles e iglesia · `landSerena.js` templo, villa y
  faro · `dressSerena.js` muelle, puerto, playa, barcos y gente · `buildSerena.js` lo monta todo.
- **Acantilados**: el relieve es una rejilla de 4 m y no puede hacer una pared; a menos de 13 m de la orilla se queda hundido
  y encima va una malla que sigue la costa, con estratos, grietas, bloques caídos y matas en las repisas.
- **Túnel**: el relieve pasa por encima (`info.z` separa lo de encima del túnel y lo de fuera para que ningún triángulo cruce).
- **Orden**: los acantilados se levantan en `serenaMap.decorate`, antes que el bosque, para que las matas de las repisas sean
  árboles de `js/nature` (`nat.extraTrees` admite una quinta cifra: la altura).
- **Hojas propias** (`tools/nature/foliage.py hojas`): olivo, ciprés, buganvilla, adelfa, limonero, maquia y retama, sin fotos.

## Peticiones

- Director: las capturas del README de Porto Cidade son del circuito viejo; mejor rehacerlas al final con el nuevo.

## Cambios en archivos de otros

- `world.js` (Luz): `world.renderer`, `world.terrain`, altura del suelo de `urban` desde `js/city/alba.js`, gradas de `meta.stands`.
- `scenery.js` (naturaleza): `buildUrban`/`buildNight` salen de `decor.js` a `js/city/`; llama a `out.city.update`.
- `main.js`: `world.camera` y espera a las texturas de la ciudad antes de seguir cargando.
- `render/profiles.js` (Luz): cielo de `urban` a cúmulos con sol al sureste (az 128, el 36), que ilumina las fachadas de la bahía.
- `world/barriers.js` (Luz): bloques de protección en grupos de 240 m y postes de 400 m (eran 650): en `urban` son 7.000 bloques
  de 108 triángulos y se dibujaban casi todos siempre.
- `nature/terrain.js`, `terrainMat.js`, `index.js`, `plans.js` (naturaleza): plan `coast`; opción `mar` (costa, túnel, muelle), arena
  mojada, roca de acantilado, y `nat.ocupado(x, z)` para que no crezca hierba sobre calles y plazas. Con los otros planes no cambia nada.
- `world.js`, `scenery.js`: con plan de naturaleza, `coast` ya no crea el terreno antiguo; `js/coast.js` y `js/forest.js` (decorado
  de la versión anterior, sin uso) se han borrado. `world.isSea(x, z, r)` sale de la línea de costa nueva.
- `render/profiles.js`, `render/sky.js` (Luz): `coast` con bruma más limpia y dos opciones nuevas para cualquier circuito: `fog`
  también de día y `azul`, tinte del cielo que se ve (no cambia la luz que da).
- `world/road.js` (Luz): asfalto, hierba y grava de `coast`.
- `nature/forestry.js`: altura propia en `extraTrees`.
- `tools/tour.mjs modes=cams`: una foto desde cada cámara de TV hacia un punto que cubre.
