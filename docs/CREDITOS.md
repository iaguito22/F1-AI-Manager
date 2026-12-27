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

## Ciudad

`assets/city/surf_a.webp` y `surf_b.webp` son una tira con estos materiales de Poly Haven (CC0, `https://polyhaven.com/a/<nombre>`), preparada con `tools/ciudad/texturas.py`: `white_plaster_02`, `painted_plaster_wall`, `stone_tile_wall`, `brick_wall_006`, `concrete_wall_006`, `clay_roof_tiles_02`, `gravel_concrete`, `bitumen`, `concrete_pavers_02`, `square_cobblestone`, `granite_tile_03`, `corrugated_iron`, `marble_cliff_03`, `rock_face_03`, `aerial_beach_01`, `rustic_stone_wall_02`, `weathered_planks`, `rough`. El azulejo y la calçada son propios, dibujados por el mismo script. Los modelos de la ciudad son todos de código propio.

## Interfaz

- [Figtree](https://github.com/erikdkennedy/figtree), de The Figtree Project Authors. [SIL Open Font License 1.1](../vendor/fonts/Figtree-OFL.txt). Versión latina variable normal de [Fontsource](https://www.npmjs.com/package/@fontsource-variable/figtree/v/6.0.0).
- [Barlow Condensed](https://github.com/jpt/barlow), de The Barlow Project Authors. [SIL Open Font License 1.1](../vendor/fonts/BarlowCondensed-OFL.txt). Versiones latinas 700 normal y 800 cursiva de [Fontsource](https://www.npmjs.com/package/@fontsource/barlow-condensed/v/6.0.0).

Ambas se distribuyen sin modificar en WOFF2 y se cargan localmente.
