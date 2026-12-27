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

## Interfaz

- [Figtree](https://github.com/erikdkennedy/figtree), de The Figtree Project Authors. [SIL Open Font License 1.1](../vendor/fonts/Figtree-OFL.txt). Versión latina variable normal de [Fontsource](https://www.npmjs.com/package/@fontsource-variable/figtree/v/6.0.0).
- [Barlow Condensed](https://github.com/jpt/barlow), de The Barlow Project Authors. [SIL Open Font License 1.1](../vendor/fonts/BarlowCondensed-OFL.txt). Versiones latinas 700 normal y 800 cursiva de [Fontsource](https://www.npmjs.com/package/@fontsource/barlow-condensed/v/6.0.0).

Ambas se distribuyen sin modificar en WOFF2 y se cargan localmente.

## Sonido

Las tres piezas instrumentales (`portada`, `parrilla`, `podio`) y las herramientas de boxes (`pistola`, `gato`) son composiciones y síntesis originales para el juego. Se generaron por código con Python, NumPy y SciPy y se codificaron con FFmpeg. Los demás efectos procedurales se sintetizan en Web Audio.

Las siguientes grabaciones de Freesound se publicaron bajo [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). En `assets/audio/` se incluyen recortes de las preescuchas de alta calidad, filtrados, afinados y normalizados con SciPy y codificados en Ogg Opus con FFmpeg.

| Archivos | Autor y grabación |
|---|---|
| `bloque`, `admision` | GiocoSound, [motor interior](https://freesound.org/people/GiocoSound/sounds/401547/) y [motor exterior](https://freesound.org/people/GiocoSound/sounds/401551/) |
| `gas` | Beetlemuse, [Car Go Fast!](https://freesound.org/people/Beetlemuse/sounds/678961/) |
| `escape`, `recta` | Ears68, [F-1raceCar-IdleAndRaceStartDemo](https://freesound.org/people/Ears68/sounds/181187/), dos tramos de aceleración de un V8 adaptados a los órdenes de encendido del V6 |
| `grada`, `ovacion` | D.jones, [Football Crowd – Reaction To Goal](https://freesound.org/people/D.jones/sounds/528799/), ambiente y reacción sin cánticos |

Se generó una prueba de cuatro segundos de motor con OpenAI Sound (`generate_audio`). No se pudo guardar en esta sesión y no se distribuye con el juego. Según las [condiciones europeas de OpenAI](https://openai.com/policies/eu-terms-of-use/), OpenAI cede al usuario los derechos que pueda tener sobre el resultado en la medida permitida por ley. La publicación en un repositorio público sigue sujeta a los derechos de terceros y a la [política de publicación](https://openai.com/policies/sharing-publication-policy/). La cesión no garantiza exclusividad ni equivale a CC0. Los [términos específicos sobre conversaciones de voz](https://openai.com/policies/service-terms/) excluyen la redistribución de ChatGPT Voice Output como archivo de audio. Aquí no se incluyen grabaciones de esas conversaciones.
