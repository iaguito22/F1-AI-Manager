# Física e IA

## Contrato de lectura

`car.w` existe desde el constructor. Conserva los cuatro objetos en el orden del piloto
**delantera izquierda, delantera derecha, trasera izquierda, trasera derecha**. Se pueden
leer a cada paso. No escribir en ellos desde dibujo, cámaras, efectos o HUD.

| Campo | Unidad y signo |
|---|---|
| `load` | Carga normal en N, cero si está en el aire |
| `slip` | Deslizamiento longitudinal como fracción, positivo en tracción, −1 bloqueada |
| `ang` | Ángulo de deriva en radianes, positivo hacia la izquierda |
| `omega` | rad/s, positivo rodando hacia delante. Radio de rodadura 0,36 m |
| `temp`, `core` | Superficie y carcasa en °C. `car.tyre.temp` conserva la escala normalizada |
| `wear`, `lock`, `flat`, `grain`, `blister` | Desgaste, intensidad del bloqueo, plano, graining y ampollas, escala 0–1 |
| `susp` | Compresión en m respecto al reposo, positiva al subir la rueda respecto al chasis |
| `surf` | −1 pista, 0 hierba, 1 grava, 2 escapatoria pintada, 3 boxes, 4 piano |
| `puncture` | Booleano, pinchazo |

La primera entrega da estimaciones a partir del modelo de un punto para conectar el dibujo.
La geometría de todos los circuitos se consume sin modificarla.
