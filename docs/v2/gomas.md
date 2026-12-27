# Gomas y estrategia de carrera

Comparativa local frente a `7ee8e64`, con Node 24.22.3. Las pruebas en solitario aíslan el neumático. Las de parrilla incluyen tráfico, accidentes y neutralizaciones. Son muestras de equilibrio, no estimaciones de probabilidad de victoria.

## Seco

`node tools/gomas.mjs planes laps=10 piloto=SAI`, semillas 5 y 11, combustible fijo. Para repetir la base se usó la primera versión del banco, sin la importación de goma.js. Cada cifra tras la letra indica vueltas de tanda. Se exige usar dos compuestos. El coste fijo de una parada se cancela al comparar planes de una parada.

| Circuito | Desgaste S al cerrar V4, antes → ahora | Mejor plan antes → ahora | Parada medida en verde | Estimación sin calentamiento |
|---|---|---|---:|---:|
| GP | 38 → 69 % | M3-S7 → M6-S4 | 34,9 s | 34 s |
| Mount | 41 → 74 % | M3-S7 → H5-M5 | 38,2 s | 37 s |
| Forest | 37 → 64 % | M2-S8 → H6-S4 | 33,8 s | 33 s |
| Urban | 44 → 97 % | M6-S4 → H6-M4 | 35,4 s | 35 s |
| Night | 33 → 58 % | M2-S8 → H6-S4 | 40,4 s | 39 s |
| Coast | 37 → 67 % | M4-S6 → M6-S4 | 33,8 s | 33 s |

En GP, H6-S4 queda a 0,48 s del mejor plan. En Urban el blando ya sufre en la cuarta vuelta. La caída se acentúa desde el 74 %. El desgaste se reparte entre las vueltas de carrera hasta 17,4 y después se mantiene por vuelta. Los libres y la clasificación usan 30 como divisor.

La parada se midió con SAI, semilla 5, box de 2,6 s y goma sin desgaste, comparando el mismo tramo con y sin entrada. IA y muro añaden el calentamiento por compuesto al comparar planes. La IA descuenta la vuelta de entrada del ahorro de una parada extra. Daños, pinchazos y coche de seguridad pueden justificar otras paradas.

En GP a 30 vueltas, semilla 3, parrilla sin libres, antes ganó H-M con una neutralización y 6 de 21 clasificados hicieron dos paradas. Ahora ganó M-H-H sin neutralizaciones, con 22 de 22 a dos paradas, nueve secuencias y ninguna tercera parada ni descalificación. La variedad a esa distancia está en las tandas. En esta muestra una sola parada dejó de competir.

## Cruce de agua

`node tools/gomas.mjs seca track=gp laps=10 piloto=SAI pit=34`, agua de 0,55 a cero en 420 s tras el primer minuto, semillas 5 y 11. El banco suma el coste de parar y cambia el neumático sin recorrer el pit lane.

| Medida | Antes | Ahora |
|---|---:|---:|
| Mejor vuelta de cambio I a S | 4 | 5 |
| Coste de quedarse hasta meta | 45,9 s | 73,7 s |
| Carcasa del I al cerrar V6 | 75 °C | 109 °C |
| Desgaste del I al cerrar V6 | 54 % | 75 % |

Ahora adelantar una vuelta cuesta 4,7 s y retrasar una cuesta 8,0 s. Con `moja` el mejor cambio S a I es en V2 y esperar a V3 cuesta 4,7 s. Con agua fija en GP (`agua track=gp piloto=SAI`, media V3–6), al 10 % S gana por 3,83 s/v y al 15 % I gana por 1,60 s/v. El 16 % del muro es orientativo. La edad de la goma, la lluvia prevista y las vueltas que quedan cambian la decisión. La IA valora si amortiza la parada. El gráfico y el coste del plan usan la misma evolución del agua. Se comprobó que la proyección de I con seis vueltas y agua inicial 0,5 sin lluvia sube del 9,6 al 28,9 % de desgaste por vuelta.

## Parrilla, muro y retos

- `banco.mjs mode=race laps=6 wx=dry seed=7`, seis circuitos. Medianas antes → ahora de planes distintos 5,5 → 6, adelantamientos 84,5 → 64,5, contactos 19 → 15 y abandonos 1 → 0,5. Avisos totales 4 → 1. PER agotó goma al cerrar V6 en Mount.
- `weekend.mjs track=gp laps=10 seed=29`, fin de semana completo. De 22 a 28 paradas y de 21 a 20 llegados, con uno y dos coches de seguridad respectivamente. `wearlap.mjs track=night seed=3 laps=20` dio K mediana de S 0,479 → 1,038. K depende del divisor y del desgaste nominal de cada versión.
- `wetpass.mjs track=mount laps=8` dio 24 de 32 casos superados antes y 15 de 42 ahora. La mediana hasta pasar se mantuvo en 2,7 s y el máximo bajó de 57,9 a 22,9 s. Queda por investigar la menor proporción de pases en lluvia.
- `levers-balance.mjs ble 6 10 normal,atacar,tramos,cuidar`. Puestos medios 12,0 / 12,8 / 11,3 / 11,6. Atacar siempre mejoró 2 de 6 y por tramos 3 de 6. En el ensayo intermedio con el multiplicador antiguo de 2,75 y la nueva física, atacar siempre daba 18,5 frente a 11,4 normal. Ahora Atacar consume un 30 % más y Cuidar un 40 % menos. Quedan textos antiguos en el HUD, fuera del alcance de esta rama.
- `challenges.mjs`, semilla fija. Tormenta con segunda P1, Remontada con listo 10 puntos, Órdenes con listo 33 puntos, Gomas sin órdenes P10 y con aguanta P2, Hazaña con gestiona P4 y Montaña con plan P8. Se conservan los objetivos. RUS arranca con M al 15 % y VER con H al 55 %. Hay al menos una estrella en cada reto. No se verificaron tres en todos.
- `season.mjs 20 6 2` produjo idéntica salida en ambas versiones. Es una comprobación de la economía rápida. `mpsync.mjs` dos veces con semilla 12345 dio RACE `7b2836c9` y MURO `608ce1b9` en 192580 pasos.

Los ensayos se hicieron por etapas. Tras el último ajuste de la vuelta de entrada se repitieron GP largo, los dos retos modificados, la sincronización y las tandas aisladas. Los datos del resto de retos proceden del ensayo anterior a ese ajuste.
