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

## Interfaz

- [Figtree](https://github.com/erikdkennedy/figtree), de The Figtree Project Authors. [SIL Open Font License 1.1](../vendor/fonts/Figtree-OFL.txt). Versión latina variable normal de [Fontsource](https://www.npmjs.com/package/@fontsource-variable/figtree/v/6.0.0).
- [Barlow Condensed](https://github.com/jpt/barlow), de The Barlow Project Authors. [SIL Open Font License 1.1](../vendor/fonts/BarlowCondensed-OFL.txt). Versiones latinas 700 normal y 800 cursiva de [Fontsource](https://www.npmjs.com/package/@fontsource/barlow-condensed/v/6.0.0).

Ambas se distribuyen sin modificar en WOFF2 y se cargan localmente.

## Mapas naturales (`assets/nature`)

Todo CC0. Poly Haven: `https://polyhaven.com/a/<nombre>` · ambientCG: `https://ambientcg.com/a/<nombre>`. Se convierten con
`tools/nature/pack.py` (suelos y materiales), `foliage.py` + `packleaf.py` (ramas y hojas) y `props.py` (rocas y troncos).

| Qué | Origen |
|---|---|
| Suelos `tex/` | Poly Haven: forest_ground_04, rock_face_03, rocks_ground_01, snow_02, forest_leaves_04, leaves_forest_ground, dry_decay_leaves, ganges_river_pebbles, aerial_rocks_04, mud_forest, rocky_trail, forrest_ground_01 · ambientCG: Grass004, Grass005, Ground037, Rock051 |
| Construcción `kit/` | Poly Haven: medieval_blocks_03, stacked_stone_wall, stone_wall_04, beige_wall_001, weathered_brown_planks, brown_planks_09, dark_wooden_planks, roof_slates_02, clay_roof_tiles_02, concrete_wall_006, corrugated_iron_02, cobblestone_floor_08, gravel_floor_02 |
| Hojas y cortezas `leaf/` | ambientCG: LeafSet007, 008, 011, 012, 014, 015, 016, 024, 027, 028, 030, Bark007, Bark012 · Poly Haven: bark_brown_02, bark_platanus, bark_willow_02, pine_bark. Las agujas, hierbas, flores y helechos son geometría propia hecha en Blender |
| Rocas y madera `props.bin.gz` | Poly Haven (modelos): rock_moss_set_01, rock_moss_set_02, dead_tree_trunk, dead_tree_trunk_02, tree_stump_01, tree_stump_02 |

Los relieves (`<circuito>.bin.gz`) son propios: `tools/nature/erode.mjs`.
