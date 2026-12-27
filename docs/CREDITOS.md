# Recursos de terceros

## Motor y cielos

| Qué | Origen | Licencia |
|---|---|---|
| `vendor/three` (three.js r188) | https://threejs.org | MIT (`vendor/three/LICENSE`) |
| `assets/sky/cumulos` | Poly Haven, «Kloofendal 48d Partly Cloudy (Pure Sky)» https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | CC0 |
| `assets/sky/altocumulos` | Poly Haven, «Kloofendal 38d Partly Cloudy (Pure Sky)» https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky | CC0 |
| `assets/sky/mediodia` | Poly Haven, «Kloofendal 43d Clear (Pure Sky)» https://polyhaven.com/a/kloofendal_43d_clear_puresky | CC0 |
| `assets/sky/atardecer` | Poly Haven, «Table Mountain 2 (Pure Sky)» https://polyhaven.com/a/table_mountain_2_puresky | CC0 |
| `assets/sky/cubierto` | Poly Haven, «Kloofendal Overcast (Pure Sky)» https://polyhaven.com/a/kloofendal_overcast_puresky | CC0 |
| `assets/sky/noche` | Poly Haven, «Qwantani Night (Pure Sky)» https://polyhaven.com/a/qwantani_night_puresky | CC0 |
| `assets/sky/lluvia` | Poly Haven, «Overcast Soil (Pure Sky)» https://polyhaven.com/a/overcast_soil_puresky | CC0 |

Los cielos se convierten con `tools/render/bakeSky.py`.

## Superficies (`assets/surf`)

Cada juego son dos imágenes: `<nombre>.webp` (color) y `<nombre>_n.webp` (normal y rugosidad). Se preparan con `tools/render/bakeSurf.py`.

| Qué | Origen | Licencia |
|---|---|---|
| `asfalto` | ambientCG, https://ambientcg.com/view?id=Asphalt031 | CC0 |
| `cesped` | ambientCG, https://ambientcg.com/view?id=Grass005 | CC0 |
| `hierba` | ambientCG, https://ambientcg.com/view?id=Grass004 | CC0 |
| `grava` | ambientCG, https://ambientcg.com/view?id=Gravel041 | CC0 |
| `arena` | ambientCG, https://ambientcg.com/view?id=Ground054 | CC0 |
| `hormigon` | ambientCG, https://ambientcg.com/view?id=Concrete034 | CC0 |
| `asfalto_viejo` | Poly Haven, https://polyhaven.com/a/asphalt_pit_lane | CC0 |
| `tierra` | Poly Haven, https://polyhaven.com/a/sand_01 | CC0 |
| `hormigon_panel` | Poly Haven, https://polyhaven.com/a/concrete_wall_008 | CC0 |
| `suelo_hormigon` | Poly Haven, https://polyhaven.com/a/concrete_floor_02 | CC0 |
| `losa` | Poly Haven, https://polyhaven.com/a/concrete_pavement | CC0 |
| `yeso` | Poly Haven, https://polyhaven.com/a/white_plaster_02 | CC0 |
| `chapa` | Poly Haven, https://polyhaven.com/a/corrugated_iron_02 | CC0 |
| `panel_metal` | Poly Haven, https://polyhaven.com/a/box_profile_metal_sheet | CC0 |
| `goma` | Poly Haven, https://polyhaven.com/a/rubber_tiles | CC0 |
| `roca` | Poly Haven, https://polyhaven.com/a/rock_face_03 | CC0 |

El público (`assets/crowd`) es propio: figuras hechas y fotografiadas con Blender por `tools/render/crowdSprites.py`.

## Ciudad

`assets/city/surf_a.webp` y `surf_b.webp` son una tira con estos materiales de Poly Haven (CC0, `https://polyhaven.com/a/<nombre>`), preparada con `tools/ciudad/texturas.py`: `white_plaster_02`, `painted_plaster_wall`, `stone_tile_wall`, `brick_wall_006`, `concrete_wall_006`, `clay_roof_tiles_02`, `gravel_concrete`, `bitumen`, `concrete_pavers_02`, `square_cobblestone`, `granite_tile_03`, `corrugated_iron`, `marble_cliff_03`, `rock_face_03`, `aerial_beach_01`, `rustic_stone_wall_02`, `weathered_planks`, `rough`. El azulejo y la calçada son propios, dibujados por el mismo script. Los modelos de la ciudad son todos de código propio.

## Interfaz

- [Figtree](https://github.com/erikdkennedy/figtree), de The Figtree Project Authors. [SIL Open Font License 1.1](../vendor/fonts/Figtree-OFL.txt). Versión latina variable normal de [Fontsource](https://www.npmjs.com/package/@fontsource-variable/figtree/v/6.0.0).
- [Barlow Condensed](https://github.com/jpt/barlow), de The Barlow Project Authors. [SIL Open Font License 1.1](../vendor/fonts/BarlowCondensed-OFL.txt). Versiones latinas 700 normal y 800 cursiva de [Fontsource](https://www.npmjs.com/package/@fontsource/barlow-condensed/v/6.0.0).

Ambas se distribuyen sin modificar en WOFF2 y se cargan localmente.

## Mapas naturales (`assets/nature`)

Todo CC0. Poly Haven: `https://polyhaven.com/a/<nombre>` · ambientCG: `https://ambientcg.com/a/<nombre>`. Se convierten con
`tools/nature/pack.py` (suelos y materiales), `foliage.py` + `packleaf.py` (ramas y hojas) y `props.py` (rocas y troncos).

| Qué | Origen |
|---|---|
| Suelos `tex/` | Poly Haven: forest_ground_04, rock_face_03, rocks_ground_01, snow_02, forest_leaves_04, leaves_forest_ground, dry_decay_leaves, ganges_river_pebbles, aerial_rocks_04, mud_forest, rocky_trail, forrest_ground_01, marble_cliff_01, coast_sand_01, dry_ground_rocks · ambientCG: Grass004, Grass005, Ground037, Rock051 |
| Construcción `kit/` | Poly Haven: medieval_blocks_03, stacked_stone_wall, stone_wall_04, beige_wall_001, weathered_brown_planks, brown_planks_09, dark_wooden_planks, roof_slates_02, clay_roof_tiles_02, concrete_wall_006, corrugated_iron_02, cobblestone_floor_08, gravel_floor_02 |
| Hojas y cortezas `leaf/` | ambientCG: LeafSet007, 008, 011, 012, 014, 015, 016, 024, 027, 028, 030, Bark007, Bark012 · Poly Haven: bark_brown_02, bark_platanus, bark_willow_02, pine_bark. Las agujas, hierbas, flores y helechos son geometría propia hecha en Blender |
| Rocas y madera `props.bin.gz` | Poly Haven (modelos): rock_moss_set_01, rock_moss_set_02, dead_tree_trunk, dead_tree_trunk_02, tree_stump_01, tree_stump_02 |

Los relieves (`<circuito>.bin.gz`) son propios: `tools/nature/erode.mjs`.

## Sonido

Las tres piezas instrumentales (`portada`, `parrilla`, `podio`) y las herramientas de boxes (`pistola`, `gato`) son composiciones y síntesis originales para el juego. Se generaron por código con Python, NumPy y SciPy y se codificaron con FFmpeg. Los demás efectos procedurales se sintetizan en Web Audio.

Los seis ambientes de circuito (`gp`, `urban`, `forest`, `coast`, `mount`, `night`) son también síntesis original con NumPy y SciPy. Cubren motores lejanos, puerto y tráfico, pájaros, oleaje, viento de montaña con cencerros e insectos nocturnos.

Las siguientes grabaciones de Freesound se publicaron bajo [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). En `assets/audio/` se incluyen recortes de las preescuchas de alta calidad, filtrados, afinados y normalizados con SciPy y codificados en Ogg Opus con FFmpeg.

| Archivos | Autor y grabación |
|---|---|
| `bloque`, `admision` | GiocoSound, [motor interior](https://freesound.org/people/GiocoSound/sounds/401547/) y [motor exterior](https://freesound.org/people/GiocoSound/sounds/401551/) |
| `gas` | Beetlemuse, [Car Go Fast!](https://freesound.org/people/Beetlemuse/sounds/678961/) |
| `escape`, `recta` | Ears68, [F-1raceCar-IdleAndRaceStartDemo](https://freesound.org/people/Ears68/sounds/181187/), dos tramos de aceleración de un V8 adaptados a los órdenes de encendido del V6 |
| `v8` | Ears68, [F1practice3MelbGP2012DR066](https://freesound.org/people/Ears68/sounds/150337/), siete tramos de coches V8 en los libres del GP de Australia de 2012, alineados en fase con el ciclo del motor |
| `grada`, `ovacion` | D.jones, [Football Crowd – Reaction To Goal](https://freesound.org/people/D.jones/sounds/528799/), ambiente y reacción sin cánticos |
| `lluvia` | vibe_crc, [rain_session_11sec_2006](https://freesound.org/people/vibe_crc/sounds/50057/) y OwlStorm, [Rain From Inside a Car Loop (1)](https://freesound.org/people/OwlStorm/sounds/541291/) |
| `grava` | felix.blume, [rodadura junto a la rueda delantera](https://freesound.org/people/felix.blume/sounds/685231/) |
| `piedras` | UnplugTheFridge, [Car Tires Start and Stop on Gravel Shoulder](https://freesound.org/people/UnplugTheFridge/sounds/529225/) |

Se generó una prueba de cuatro segundos de motor con OpenAI Sound (`generate_audio`). No se pudo guardar en esta sesión y no se distribuye con el juego. Según las [condiciones europeas de OpenAI](https://openai.com/policies/eu-terms-of-use/), OpenAI cede al usuario los derechos que pueda tener sobre el resultado en la medida permitida por ley. La publicación en un repositorio público sigue sujeta a los derechos de terceros y a la [política de publicación](https://openai.com/policies/sharing-publication-policy/). La cesión no garantiza exclusividad ni equivale a CC0. Los [términos específicos sobre conversaciones de voz](https://openai.com/policies/service-terms/) excluyen la redistribución de ChatGPT Voice Output como archivo de audio. Aquí no se incluyen grabaciones de esas conversaciones.
