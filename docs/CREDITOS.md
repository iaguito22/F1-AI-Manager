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
