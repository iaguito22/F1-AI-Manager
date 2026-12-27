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

Cambios compartidos mínimos en `main.js`. El arranque elige semilla (o acepta
`?seed=7`, con prioridad para la sala multijugador). El dibujo recuerda el acumulado
de correcciones laterales en el objeto visual y deja de escribir en el coche.
En Node, `new Sim(T)` sin semilla equivale a `seed: 7`.

## Qué buscamos

Objetivos de diseño para las **medianas** de carreras de 10 vueltas tras una hora de
libres y Q1–Q3, con 22 participantes. Sirven para detectar problemas. El simulador
no impone cupos ni mira los resultados del banco.

| Indicador por carrera | Seco | Mojado |
|---|---:|---:|
| Adelantamientos consolidados en pista, sin doblados ni boxes | 15–45 | 15–60 |
| Pasadas por error | 0–10 | 0–20 |
| Réplicas entre la misma pareja en menos de 20 s | ≤4 | ≤6 |
| Abandonos | 0–2 | 0–3 |
| Trompos | 0–3 | 0–6 |
| Bloqueos visibles | 3–35 | 3–55 |
| Dispersión Q1, P90 − P10 de mejor vuelta | 1–5 s | 1–9 s |
| Primera limpia de libres menos mejor vuelta propia en Q | 2–9 s | Ver estado del agua |
| Estrategias distintas ejecutadas | ≥3 | Depende de la lluvia |

En el conjunto deben verse adelantamientos en recta, en frenada y en curva, con interior,
exterior y cruce. Revisar individualmente toda carrera con un coche parado ≥8 s en pista,
un piloto sin pasar por meta, una tanda de menos de dos vueltas, goma agotada o un seguidor
a menos de 1,15 s del mismo piloto durante más de 2,5 vueltas de referencia (a 55 m/s).
Comprobar el último de parrilla, las posiciones recuperadas, el registro de contactos y las
neutralizaciones. Una excepción explicable por lluvia o avería no equivale a un fallo.

## Reproducir

`node tools/banco.mjs out=shots/banco` recorre gp, mount, forest, urban, night y coast
con semillas 7 y 29, en seco y mojado. Cada caso deja un JSON con costes de CPU y reloj
por sesión, resultados por piloto, tandas reales y diario de incidentes. Se puede reanudar con
`resume=1` en la misma revisión. Para repartir el trabajo usar `part=1/4` hasta `part=4/4`
en procesos separados, nunca más de cuatro. Aquí se usa uno por la memoria compartida.
`report=1` combina las partes y señala casos que faltan. Para aislar un caso sirven
`track=gp seed=7 wx=dry`. `mode=race` arranca sin entrenar y `mode=practice` ejecuta solo
libres. `fp=900` acorta las libres a 15 minutos. No comparar duraciones diferentes.

## Referencias de diseño

- [MathWorks, contacto neumático–calzada](https://www.mathworks.com/help/sdl/ref/tireroadinteractionmagicformula.html).
  Deslizamiento en el contacto, regularización a baja velocidad y pico dependiente de la carga.
- [Fastest-lap, dinámica de vehículo](https://github.com/juanmanzanero/fastest-lap).
  Separación entre cálculo rápido de límites y dinámica transitoria con guiñada.
- [TRT, Universidad Federico II de Nápoles](https://www.iris.unina.it/handle/11588/562754) y
  [gestión térmica de neumáticos y frenos](https://www.tandfonline.com/doi/full/10.1080/00423114.2024.2342534).
  Dos masas térmicas, trabajo de deslizamiento, flexión, intercambio con aire y suelo.
- [Graining](https://www.pirelli.com/global/en-ww/race/racingspot/formula-1/it-s-graining-men--124082/)
  y [blistering](https://press.pirelli.com/the-grand-prix-of-europe-from-a-tyre-point-of-view/).
  Separar el daño en frío del sobrecalentamiento.
- [Rosolia y Borrelli, aprendizaje entre vueltas](https://arxiv.org/abs/1901.08184).
  Medir cada intento en pista y usarlo para planificar el siguiente.

Son referencias conceptuales. Las ecuaciones reducidas y los parámetros de juego son propios,
sin código, datos de coches ni recursos de terceros.
