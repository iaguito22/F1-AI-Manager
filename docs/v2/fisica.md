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
| `tIn`, `tMid`, `tOut` | Superficie por zonas: hombro de dentro, centro y hombro de fuera (°C). `temp` es la media |
| `psi`, `brakeT` | Presión en caliente (psi) y temperatura del disco (°C) |

Además, por coche: `beta` (deriva del chasis, + hacia la izquierda), `yawRate`, `understeer`, `oversteer`, `wheelspin`,
`tyreSlip`, `lock` (0–1), `brakeBias`, `diff`, `wake` (aire sucio, 0–0,15), `towK` (resistencia con rebufo, 1 = aire limpio),
`rideHeight`, `plank` (fuerza de la tabla contra el asfalto, N), `steerTorque` (par autoalineante, N·m), `gearN`, `rpm` (cigüeñal), `giveWay` (a quién le está dejando la curva). La geometría de todos los circuitos se consume sin modificarla.

Cambios compartidos mínimos en `main.js`. El arranque elige semilla (o acepta
`?seed=7`, con prioridad para la sala multijugador). El dibujo recuerda el acumulado
de correcciones laterales en el objeto visual y deja de escribir en el coche.
En Node, `new Sim(T)` sin semilla equivale a `seed: 7`.

## Cómo está montado

| Archivo | Qué lleva |
|---|---|
| `js/sim.js` | La clase `Sim`: coches, bucle y vecinos. Cada bloque de métodos vive en `js/sim/` |
| `js/sim/driving.js` | Plan de velocidad, volante y pedales, límites de pista, trompos |
| `js/sim/learning.js` | Qué prueba cada piloto en cada curva y qué se queda |
| `js/sim/tactics.js` | Atacar, defender, ceder y de quién es la curva |
| `js/sim/energy.js` | Batería: cuándo empujar, guardar y lanzar el asalto; presión del que viene detrás |
| `js/sim/control.js` | Amarillas por sector, VSC y coche de seguridad |
| `js/safetycar.js` | Modelo 3D del coche de seguridad (solo lee `sim.sc`) |
| `js/sim/{timing,contacts,weather,sessions,strategy,pit}.js` | Lo que dice el nombre |
| `js/physics/spec.js` | Ficha del coche: muelles, amortiguadores, gomas, motor, frenos, aerodinámica. Aquí se ajusta |
| `js/physics/chassis.js` | El bucle: 14 grados de libertad, motor, diferencial, frenos y carga aerodinámica |
| `js/physics/tyreModel.js` | Fórmula de Pacejka normalizada, su tabla y su inversa |
| `js/physics/driver.js` | Manos y pies: de lo que pide la cabeza a volante, y reflejos al patinar o bloquear |
| `js/physics/wheels.js` | Qué pisa cada rueda, pianos, baches y estado en reposo |
| `js/physics/tyres.js` | Superficie y carcasa, desgaste, graining, ampollas, planos |
| `js/physics/trackstate.js` | Rejilla de goma, restos y agua: 20 m × 11 carriles |

Plan del piloto → intención → volante y pedales → cuatro ruedas → movimiento. El piloto trabaja con el agarre que cree
tener y el coche con el que hay. Subviraje, sobreviraje, bloqueos, patinazos y trompos salen de esa diferencia, no se sortean.

### Chasis

Tres movimientos en el plano, tres de la carrocería (altura, balanceo, cabeceo), cuatro ruedas que suben y bajan y cuatro
que giran. La IA pide aceleraciones; el coche solo recibe volante, par de motor y presión de freno.

- **Suspensión**: muelle por rueda, tercer elemento progresivo, barras, amortiguador con compresión, extensión y rodilla,
  topes, centros de balanceo, antihundimiento, caída que cambia con el recorrido, convergencia y Ackermann parcial.
- **Goma**: Pacejka con deslizamiento combinado por similitud, sensibilidad a la carga, longitud de relajación, caída,
  presión, par autoalineante y huella que se quema al deslizar. Tres zonas de superficie más carcasa, y calor del disco.
- **Aire**: el suelo depende de la altura de cada eje, se ahoga si va demasiado bajo y responde con retraso. El centro de
  presión se adelanta al clavar el morro. La carga es fuerza: con el depósito lleno rinde menos por kilo (`aeroM`).
- **Motor**: ocho marchas, corte al subir, retención, embrague en la salida, inercia y autoblocante con precarga y rampas.
- **Frenos**: presión con retraso, discos de carbono (fríos muerden menos, pasados se desvanecen), freno trasero electrónico.
- **Agua**: aquaplaning por velocidad, presión y dibujo, además de la media de `wetGrip`.

El paso es adaptativo: 360 Hz en asfalto y, si alguna rueda pisa piano, hierba o grava, hasta 960 Hz según la velocidad. Contra una
referencia a 4.800 Hz, 360 Hz se desvía un 0,3 % o menos en asfalto; sobre los dientes del piano hacen falta más.
Todos los campos del coche se declaran en `Sim.makeCar`: añadir uno sobre la marcha dejaba coches en el modo lento de V8.

Los datos son estimaciones, no de un equipo real. `node tools/fisica.mjs` mide las maniobras y `tools/fisica.test.mjs` las acota.

### Lo que prueba cada piloto

`car.trial = { kind, z, corner, delta, pred, imit, state, gain, t, t1 }`. `kind` es `trazada`, `frenada`, `paso` o `gas`;
`state`, `va`, `mejor`, `peor`, `error` o `tráfico`; `gain`, segundos ganados en la curva; `imit`, el piloto al que copia.
Cada vez que acaba una prueba se emite `{ type: 'trial', car, trial }`. `car.trials` lleva la cuenta por tipo.

### Pelea

`car.mode` sigue siendo `free`, `attack`, `defend` o `yield`. `car.move` da el detalle (o `null`): `interior`, `exterior`,
`cruce`, `salida`, `rebufo`, `amago`, `cierra`, `defiende`, `aguanta`, `cede` y `guarda`; `car.moveT`, desde cuándo.
Evento `{ type: 'feint', car, other, corner }`. `car.stress` (0–1) sube con uno pegado detrás y hace fallar más.

Donde se equivoca, el piloto le coge respeto a esa curva (`car.wary[z]`, 0–0,14): frena antes unas vueltas y se le va pasando.
No cambia de trazada con la frenada empezada. Cuanto más rato lleva detrás, más se atreve; y no repite el plan que le falló.
En la salida, evento `{ type: 'launch', car, bad }` para quien patina o la clava.

La curva tiene dueño: el de dentro si ha metido medio coche; si no, el que va delante. El otro cede (`car.giveWay`), salvo
que se la juegue por fuera o aguante un rato en paralelo. En cola no se ataca.

Solo se compromete con una trazada de ataque si va a llegar a la frenada a tiro (`reachMax`: unos 8-19 m según maniobra,
carácter, palanca de pelea y lo harto que esté); si se le va, vuelve a la suya. Las alternativas entran y salen en rampa y
guardan lo que cuestan (`e.cost`): donde cuesta mucho, prepara la salida. En recta el tráfico se regula con el gas y el freno
queda para cuando levantar no basta. En carrera el DRS quita un 12 % de resistencia (`DRS_RACE`); en libres y clasificación, un 20 %.

Medido con `tools/duelos.mjs` contra `73753b2`. Dos copias del mismo piloto, seis circuitos, cuatro semillas, ocho vueltas:

| Ventaja de ritmo | Pasan antes | Pasan ahora |
|---|---:|---:|
| 0 s/v | 0/24 | 1/24 |
| 0,4 s/v | 1/24 | 9/24 |
| 0,8 s/v | 3/24 | 17/24 |
| 1,2 s/v | 6/24 | 23/24 |

Medias de 24 carreras secas de 10 vueltas (los mismos circuitos y semillas), antes → ahora: pases tras la vuelta 1, 34 → 40;
en la vuelta 1, 39 → 19; sin toque, 91 → 95 %; devueltos antes de 90 s, 14,5 → 5,4; toques, 12,2 → 8,3; toques fuertes,
4,8 → 2,0; salidas, 7,0 → 7,2; frenadas de más de 0,1 s en recta sin motivo, 27 → 5,5. Pendiente: los trenes duran más
(máximo por carrera, 70 → 210 s) y en mojado, sin DRS, quedan unos dos coches por carrera más de 2,5 vueltas tras el mismo.

Segunda pasada. Quien persigue sin estar a tiro ya no se abre en la curva (perdía 0,4-0,9 s y tardaba una vuelta en
recuperarlos); por dentro y a tiro apura la frenada 2-5 m (`lunge`); y el hartazgo (`fedT`) no se borra al acabar un asalto de
batería. Mojado, 12 carreras con semillas no usadas para ajustar (11 y 29): pases en pista 18,7 → 25,2; toques 6,7 → 6,2;
salidas 4,3 → 4,6. Seco, 24 carreras: pases tras la vuelta 1, 40,3 → 41,8; toques 8,3 → 7,3; el resto, igual dentro del ruido.
Los trenes largos no bajan de forma clara. Probado y descartado: apurar el doble, acortar la distancia del cruce y reservar
el cruce para cuando el rival cierra.

Tercera pasada. Con tráfico ya no se frena sin motivo: dentro de la zona de una curva la distancia se regula por el hueco que
queda (antes, 11 m fijos a 340 km/h), con hueco de lado se pasa, quien cede pierde como mucho 3 m/s mientras vaya separado y el
doblado levanta solo en recta. En clasificación vale la misma regla de recta que en carrera. Nueve circuitos, tres semillas, seco:
segundos por carrera frenando donde el plan iba a fondo, 168 → 77; toques fuertes, 3,4 → 1,7; toques leves, algo más.

Pruebas: `node tools/duelos.test.mjs`, `node tools/duelo-recta.mjs` y `node --test tools/trafico.test.mjs`.

### Energía

`car.ers` (0–1), `car.ersMode` (`boost`, `normal`, `charge`), `car.ersWhy` (`ataque`, `defensa`, `final`, `ritmo`, `guarda`,
`neutral`, `vuelta`, `muro`) y `car.ersPlan` (`null`, `guarda`, `asalto`). Evento `{ type: 'energy', car, plan, other }`.
Con el muro en «normal» la batería la lleva el piloto, con un 30 % de reserva. Empujar o recargar a mano manda siempre.

### Contactos

`{ type: 'contact', car, other, sev, side }`: `sev` es la velocidad del golpe en m/s, `side` si es de lado, `wall` contra
barrera. Desde 3,4 m/s rompe alerón; con ruedas enganchadas puede haber suspensión o pinchazo (`{ type: 'puncture', car,
wheel }`, `car.puncture`, `car.w[j].puncture`). Un alerón deshecho cuesta un 5 % de carga; no arruina la carrera.

Un golpe serio puede romper la suspensión. Hay averías raras (`car.retiredWhy === 'avería'`), más probables con el coche tocado.
El coche que se queda donde estorba está en `sim.obst`: los demás lo rodean, la grúa lo pasa tras la barrera (`car.lift`) y
la carrera sigue neutralizada hasta entonces.

### Dirección de carrera

`sim.flag` es `GREEN`, `VSC` o `SC`. `sim.yellow` marca los sectores de 220 m con peligro; ahí no se adelanta ni se abre el DRS.
Evento `{ type: 'yellow', s, corner }`.

`sim.sc` (o `null`) = `{ phase, s, d, v, yaw, lights, off }`, con `phase` `espera`, `pista` o `entra`. Eventos en orden:
`flag SC`, `scOut`, `scEnding` (entra en esta vuelta), `relaunch` (el líder tira) y `flag GREEN` con `restart: true`.
Sale por boxes, o por un acceso de servicio si el líder acaba de pasar por allí. El DRS vuelve a la vuelta siguiente.

### Pista

`sim.track` = `{ n, step, rub, marb, wat, lineGrip }`, con celdas `k * 11 + carril`. `sim.wx.air` y `sim.wx.road` son grados.
`sim.wx.wet` y `sim.wx.line` siguen siendo las medias de pista y de trazada. `sim.evo` ya no existe: usar `sim.evoFactor()`.

`urban` tiene trazado nuevo y no se usó para ajustar nada; las medidas de referencia son de los otros cinco.

## Cambios en archivos de otros

- `js/theo.js`: la vuelta teórica usa las constantes de `js/sim/const.js` y lo que cada piloto se atreve a frenar y a acelerar.
- `js/ui.js`: la marcha se redondea al pintarla (en la repetición salía con decimales).
- `js/teamsim.js`: copia la rejilla de goma en vez de `evo`.
- `js/main.js`: tres líneas para dibujar el coche de seguridad y la luz trasera con cualquier neutralización.
- `js/ui.js`, `js/radio.js`, `js/manager.js`, `js/world.js`: textos y paneles del coche de seguridad.
- `js/wall/{calls,intel,outcomes}.js`: el aviso de parada barata también vale con coche de seguridad.
- `js/radio.js`: radio de pinchazo. `js/ui.js`: el rótulo de lucha se calla con la carrera neutralizada.
- `js/brain.js`: `brk` y `gas` por curva; los cerebros viejos se completan al cargarlos.

## Peticiones

- **Juego:** `car.move`, `car.stress`, `car.ersPlan` y `car.trial` están listos para el HUD y la radio.
- **Coches:** `js/safetycar.js` es un modelo sencillo. Si se rehace, basta con conservar `update(dt, sim, lead, hide)`.
- **Coches y efectos:** `car.w[j].puncture` y `car.parts` permiten dibujar la rueda en llanta y el alerón caído.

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

## Medidas: antes y después

Medianas (mínimo–máximo) del banco completo en los cinco circuitos de referencia, semillas 7 y 29, 10 vueltas, revisión `bf8a21c`.

| Por carrera | V1 seco | V2 seco | V1 mojado | V2 mojado |
|---|---:|---:|---:|---:|
| Adelantamientos en pista | 105 (62–139) | 51 (25–75) | 153 (78–181) | 47 (22–98) |
| … de ellos en la vuelta 1 | 74 | 33 | 98 | 26 |
| Pasadas por error | 44 | 10 | 30 | 1 |
| Réplicas en menos de 20 s | 14 | 3 | 17 | 1 |
| Bloqueos | 236 | 19 | 44 | 6 |
| Trompos | 9 | 0 | 17 | 0 |
| Salidas de pista | 36 | 9 | 36 | 5 |
| Contactos | 1 | 16 | 1 | 14 |
| Seguidor más tiempo tras el mismo coche, s | 86 | 75 | 88 | 77 |
| Dispersión Q1, s | 1,9 | 3,2 | 4,5 | 5,8 |
| CPU de la carrera, s | 15,6 | 15,8 | 19,1 | 18,0 |

Fuera de objetivo: en seco los adelantamientos pasan algo de 45, y la mejora de libres a clasificación es de 11 s (se buscaban
2–9). `gp` sigue siendo el circuito con más errores (33–46 bloqueos y 13–25 salidas en seco).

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

## Accidentes

Desde que se retira por accidente o daños, el coche es un sólido rígido en 3D (`js/physics/rigid.js`, 960 Hz): conserva la velocidad y el giro que llevaba y se apoya en ruedas, bañera, alerones y arco. De ahí salen los trompos, los rebotes, los vuelcos y el arrastre. `js/sim/crash.js` lo une a la carrera:

- Cada apoyo que golpea decide qué se rompe: ruedas (`car.lost`, un bit por rueda), alerones (`car.parts`) y chapa (`car.dentF/B/L/R`). La rueda arrancada emite `wheelOff`.
- La postura va en `car.fly` y `car.qx…qw` (a cero cuando no hay accidente) y se graba en las repeticiones.
- Un golpe fuerte contra el muro del que se sale es un choque de la esquina que llega primero (`wallBounce`).
- Averías: el coche se aparta rodando; de lado solo se mueve lo que avanza. Si se queda en la pista lo saca la grúa (`hoist`).

Lo que se ve además del coche (ruedas y alas sueltas, chispas, vapor, grúa) está en `js/show/wreck.js`; la chapa arrugada, en el shader de `js/car/materials.js`. `node tools/choques.mjs [pista]` resume siete accidentes tipo y `node --test tools/choques.test.mjs` los comprueba.
