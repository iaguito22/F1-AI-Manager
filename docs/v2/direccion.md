# Dirección: volante, manos, ruedas y rumbo

El giro parecía robótico por cuatro causas distintas, y solo una era de dibujo.

| Causa | Qué se veía | Arreglo |
|---|---|---|
| El piloto calcaba la curvatura de su trazada, con pliegues de 1 cm cada 15 m (los nodos) y de hasta 12 cm en recta | Volante serrando a 6-7 Hz en curva y bandazos de 1 g en plena recta | `steerTo`: curvatura media de lo que abarca con la vista (~0,35 s, nunca menos de un nodo) |
| El volante saltaba en un paso a donde lo pedía el control, y cada toque de pedal lo movía | Temblor a 30 Hz | `dynamics.js`: brazos con inercia (0,035 s) y pedales notados por el cuerpo (`axFeel`, 0,06 s) |
| `main.js` filtraba el rumbo (0,1 s) y el volante (0,125 s), pero no la posición | El coche iba hasta 3,8° cruzado sin derrapar y las manos giraban tarde | Rumbo y volante se interpolan en el mismo instante que la posición. Solo los golpes se reparten (`V.offYaw`) |
| Las manos giraban 6,6° por grado de rueda | Poco volante en horquillas | Dirección 10:1 (`STEER_RATIO`) y ruedas al ángulo exacto de la física |

Además, el volante ya no se queda congelado en un trompo (contravolante mientras mira hacia delante, suelto después) ni las
ruedas rectas en boxes. La cabeza sigue la curva con más calma que las manos. No hay ruido añadido: las
correcciones pequeñas que quedan salen de baches, pianos, pedales y deriva. El derrape no cambia.

Con un coche al lado el piloto corrige sin espera y cuenta con lo que tardan sus manos (0,18 s). Sin eso, los toques
fuertes subían un 60 %.

`car.steer` sigue siendo 2,2 × giro de las ruedas, positivo a la izquierda.

## Medidas

`node tools/direccion.mjs track=gp`, semilla 7, 120 s de libres con todos en pista. Grados en la rueda.

| | gp antes | gp ahora | urban antes | urban ahora |
|---|---:|---:|---:|---:|
| Cambios de sentido del volante por segundo, curva lenta | 12,4 | 1,1 | 15,1 | 2,9 |
| … curva rápida | 3,0 | 0,2 | 4,4 | 0,2 |
| Velocidad del volante en recta, °/s | 3,0 | 1,3 | 3,0 | 1,4 |
| Aceleración del volante, curva lenta, °/s² | 755 | 216 | 771 | 220 |
| Deriva p99, curva rápida, ° | 1,84 | 1,91 | 2,16 | 2,12 |

En el juego, el rumbo dibujado se separa de la trayectoria menos de 0,4° (p99, descontando la deriva) y las manos giran
siempre 10 × la rueda.

Banco (`fp=1200`, gp, urban y mount, semillas 7 y 29), medianas antes → ahora:

| | Seco | Mojado |
|---|---:|---:|
| Pole, s | 78,48 → 78,49 | 93,58 → 94,24 |
| Adelantamientos | 36,5 → 37,5 | 64,5 → 63 |
| Toques | 11 → 9,5 | 13 → 13,5 |
| Salidas de pista | 2,5 → 4 | 4 → 5,5 |
| Bloqueos | 1,5 → 5 | 4,5 → 3,5 |
| Abandonos | 1 → 0 | 0 → 0 |

Son 6 carreras por columna: las diferencias pequeñas son azar de carrera. El paso de simulación cuesta ~8 % más.
Las semillas dan carreras distintas a las de antes; en red, todos los jugadores necesitan la misma versión.

## Comprobar

    node tools/direccion.mjs track=urban t=120 csv=shots/dir.csv car=3   # telemetría y resumen
    node --test tools/direccion.test.mjs                                 # curvas, rectas, contravolante, trompo y determinismo
