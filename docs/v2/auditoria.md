# Auditoría nocturna

Arnés: `node tools/auditoria.mjs track=gp seed=3 laps=8 wx=mixed ses=FP,Q1,RACE mgr=tan,ros copia=1`. Corre la simulación sin gráficos, comprueba
en cada paso lo que nunca debería pasar y sale con código 1 si encuentra algo. Con `log=1` cuenta paradas y banderas; con
`traza=SAI de=20 a=70`, cómo va un coche.

## Pruebas hechas
- `node --test tools/*.test.mjs`: 4 ficheros, pasan (base 73753b2).
- Primer lote: 24 carreras de 8 vueltas (6 circuitos; seco, mojado y mixto; dos muros). La copia de partida guardada sigue
  idéntica 15 s después en todas las carreras.

## Fallos (R = reproducido, L = visto leyendo el código)
| N.º | Fallo | Prueba | Estado |
|---|---|---|---|
| A1 | R. Un coche que acaba en la escapatoria justo detrás de un abandonado aparcado se queda a 0 km/h el resto de la carrera | forest s12 dry, SAI desde t=30 | abierto |
| A2 | R. Con llovizna la IA aplaza la parada obligatoria hasta la última vuelta: cruzan la meta por boxes sin haber parado y salen descalificados (8 coches) | gp s13 mixed | abierto |
| A3 | R. El DRS sigue abierto cuando sale bandera o la lluvia lo prohíbe | gp s1 dry, mount s13 mixed | abierto |
| A4 | R. Coches retenidos más de 25 s en su box: esperan a otros que se paran antes de llegar a su altura | mount s12, night s12 dry | abierto |
| A5 | R. Adelantamientos con la carrera neutralizada (pocos; hay que mirar el cruce real, no el aviso) | coast s11 wet | abierto |
| A6 | L. Un golpe manda a boxes al coche del muro sin orden | `contact()` | abierto |
| A7 | L. Accidente mientras el coche de seguridad se retira: se da verde con el coche en pista | `neutralize()` | abierto |
| A8 | L. Al llegar a meta el líder tras el coche de seguridad hay verde para los demás | `safetyCar()` | abierto |
| A9 | L. A los 150 s de la bandera se da por acabados a los que faltan sin hora ni regla de compuestos | `raceControl()` | abierto |
| A10 | L. Con la batería ordenada desde el muro, la presión sobre el piloto se queda congelada | `energy()` | abierto |
| A11 | L. Temporada: averías que no ocurren si se cruza la meta por boxes; una descalificación se cobra como un abandono | `season/` | abierto |
| A12 | L. Arrastrar una parada mientras llega otra orden puede dar planes distintos en multijugador | `plan()` | abierto |
| A13 | L. Contadores de adelantamiento que pasan de una sesión a otra | `startSession()` | abierto |
| A14 | L. Un descalificado cuenta como clasificado en retos y suma puntos en el resumen | `challenges.js`, resumen | abierto |
| A15 | L. Cerrar el panel de aprendizaje reanuda una partida que estaba en pausa | `closeModal()` | abierto |
| A16 | L. La tarjeta de daños dice que arreglar cuesta 7 s más, y no cuesta nada | `wall/calls.js` | abierto |

## Tanda 2 (hallazgos por corregir)

- **B1.** Con un menú o una ventana abiertos siguen actuando las teclas de carrera (espacio, `+`, `-`, números, `R`, `L`, `G`…): espacio reanuda la carrera detrás del menú de pausa. Encontrado leyendo `js/ui.js` y `js/manager.js`; confirmado con `tools/interfaz.mjs` (3 s de carrera corren detrás del menú y arranca una repetición).
- **B2.** Retos: «puntúa (entre los 8 primeros)» confunde puntuar (hasta el 10.º) con acabar entre los 8 primeros.
- **B3.** Aprendizaje, «Volver al resultado»: depende de que el final de la sesión siga entre los últimos 400 avisos.
- **B4.** `js/show/photo.js`: hay una condición que quedó dentro de un comentario y no se ejecuta. Por revisar.
- **B5.** Tiempos a cero en la tabla final si la carrera acaba por plazo (depende de A9).
- **B6.** Muchos coches de la IA paran en la última vuelta (relacionado con A2).

## Integrado

- **A1, A3, A5, A7 y A8** (`v2-aud-banderas`, `9240c33`; integrado en `aa05085`). Repetidas forest s12 en seco y coast s11 en mojado a 8 vueltas, con copia de partida: sin fallos. Pasan los 13 `node --test`, cinco de ellos nuevos (`tools/banderas.test.mjs`).
- Navegador antes de integrar: `e2e` quick, season, mgr y watch sin fallos; `mpshot` (sala y libres en red) sin fallos.
- **A9 a A15** (`v2-aud-reglas`, `ca466bf`; integrado en `4f17511`). Ocho pruebas nuevas en `tools/reglas.test.mjs`. El arreglo de A15 trajo una regresión: al cambiar de piloto dentro de Aprendizaje, «Cerrar» devolvía un panel anterior. La encontró `e2e mode=mgr`; corregida en `c169663`, integrada en `73d07f3`.
- **A2, A4, A6 y A16** (`v2-aud-boxes`, `37099a4`; integrado en `d230351`). Nueve pruebas nuevas en `tools/boxes.test.mjs`. El fin de semana de gp s14 con lluvia pasa de 8 descalificados de la IA a ninguno.
- **B1, B2 y B4** (`v2-aud-teclas`, `b2f486b`; integrado en `c62b74a`). `tools/interfaz.mjs` en mount: 20 comprobaciones, sin fallos. B3 quedó resuelto con A15 y B5 con A9. La calima en túneles (B4) está sin comprobar en imagen.

## Lote sobre lo integrado

36 carreras de 8 vueltas (6 circuitos, semillas 11, 12, 13, 41, 42 y 43; seco, chubascos y lluvia; con copia de partida): un solo fallo.

- **C1.** forest s13, con SC: ALO sale de boxes, acelera hasta 179 km/h por el carril de salida, llega demasiado rápido a la altura de GAS, que ya va por la pista, y lo pasa (t = 455 s). Corregido en la tanda 3.

Cámaras (`tools/cams.mjs`, forest y night, 150 s): ningún plano de menos de 2 s, 0 % fuera de cuadro y 0,13 % tapado como mucho. El banco no avanzaba porque `R3.busy()` espera a la tarjeta; ajustado en `ed66533`.

- **C2.** Clasificación con lluvia: algunos coches de la IA gastan sus dos salidas y acaban sin tiempo. Night s3 en Q2: 6 de 16; en Q3, 4 de 10. HAD aborta la primera porque empieza a llover y sale otra vez con 145 s por delante, pero su vuelta de salida dura 158 s y llega 13 s tarde. Falta calcular si llega y, si va justo, apretar en la vuelta de salida. Sin encargar.
- **C3.** Pinchazo de un coche del muro: solo salen un aviso y la radio («Tráelo despacio»), sin tarjeta para parar, aunque un alerón roto sí la tiene. En el reto de la tormenta, PIA pincha en t = 487 s y sigue hasta la meta sin parar. Sin encargar.
- **C4.** Carreras de 3 vueltas (6 circuitos, semillas 51 y 52): 9 de 12 con algún coche más de 25 s en su box, porque paran todos en una o dos vueltas. La portada empieza en 6 vueltas, así que solo se llega con la dirección. Prioridad baja; no se corrige por ahora.

Seis fines de semana completos de 5 vueltas con mánager y copia de partida (s61): sin fallos. `e2e mode=mgr` en night: 74 bien y un fallo, que es C2. `e2e mode=quick` a 390×844: se corta porque en el móvil «Terminar» está en el menú y la prueba busca el botón de la barra.

**Pausa de las correcciones:** la cuenta de Astra llegó a su límite de uso a las 4:22; se repone a las 6:03. C1, C2 y C3 esperan a esa hora.

## Más comprobaciones sobre lo integrado

- 12 carreras de 20 vueltas (6 circuitos, s71 con lluvia y s72 en seco, con copia de partida): sin fallos.
- Retos: los seis terminan con todas las estrategias del banco; ninguna saca tres estrellas.
- Multijugador: `mpsync.mjs 5 night` dos veces, mismas huellas.
- Rendimiento, coast en alta, por parejas con `73753b2` (FPS en chase y track, dos vueltas): antes 113/103 y 142/119; ahora 144/133 y 112/86. La diferencia entre repeticiones es mayor que entre versiones: no se aprecia pérdida.
- Túnel de coast: captura a 286 km/h sin calima visible (B4).
- `v2-duelos` (`dfad992`): un conflicto con esta rama, en `js/sim/driving.js`, junto a `sameLane`; se conservan los dos lados.
- 24 carreras de 10 vueltas con dos equipos del muro (6 circuitos, s81 a s84, con copia de partida): un solo aviso, C5.
- **C5.** gp s84: ANT pasa 25 s en su box porque desfilan seis coches por el carril rápido (592 a 617 s). Es una espera real, pero a quien entra (`pitPhase === 'in'`) se le guardan 110 m (5 s) aunque llegar al carril cuesta unos 4 s. Prioridad baja; revisar el margen junto con C1.

## Tanda 3 (mientras vuelve Astra)

`tools/azar.mjs` da órdenes al azar al muro (solo las que permite la interfaz; `malas=1` añade las imposibles) y comprueba que la simulación sea coherente. En los 6 circuitos no hay números rotos, tiempos imposibles ni clasificaciones incoherentes. Fallos encontrados, corregidos todos más abajo:

- **D1 (importante).** La IA pasa de largo por boxes con lisos y mucha agua. La goma de lluvia (`wxTyre`, `js/sim/weather.js`) solo se mira al cruzar la meta o al neutralizarse la carrera; si el agua sube durante la vuelta, nadie lo vuelve a mirar antes de la entrada. Con agua real > 0,4 y sabiéndolo: gp s1, 10 pasos; gp s25, 3; urban s2 y s23, 7 cada una; forest s11, 15; forest s22, 7; coast s11, 12 (y 8 al revés, con goma de agua en seco); coast s21, 17; mount, ninguno.
- **D2.** «Box» sin más paradas en el plan añade una tanda que se solapa con la actual (`mgrStopNow`, `js/sim/strategy.js`: no recorta el `to`), y al cancelar la parada se queda puesta. Sale en todas las pasadas de `azar.mjs`.
- **D3 (robustez).** Solo con órdenes mal formadas, que la interfaz no da pero podrían llegar por red: un coche inexistente lanza una excepción en `exec`, y una goma desconocida en `stopNow` o `stop` acaba rompiendo la simulación en `mountTyre`.
- **D4 (leve).** Temporada: la fiabilidad pasa de 1, donde la probabilidad de avería ya es 0. A un equipo grande le basta una mejora; las siguientes se cobran (desde 5 M), prometen «−3 % de averías» y no hacen nada.

Temporadas al azar: 160 partidas de hasta 10 años (mejoras, prácticas y fichajes sin criterio, con ida y vuelta por el guardado): mismas cuentas siempre, puntos de pilotos y equipos cuadran, dos coches por equipo.
- Guardar y seguir con órdenes al azar (gp, forest y night en carrera; coast en Q1, urban en libres): 33 copias; tras cada una, la partida recargada sigue idéntica a la original durante 45 s.
- `ajustes.mjs` y `comodidad.mjs` en navegador: todo bien. Parar en la última vuelta (gp, coast, mount, night): se cruza la meta por el pit lane y se clasifica bien.
- `errors.mjs` en seco: Q3 sin errores y carreras sin solapes en gp, coast, urban y forest.
- Observación, no se corrige: 72 salidas (6 circuitos, s1 a s12) dan 2 montoneras de 3 o más abandonos (gp s11, mount s5); coast s1 con parrilla de Q3 da otra de 5. Los golpes son coherentes (llegan a 160–200 km/h a un coche parado en la frenada).
- **D5.** «A saco» o «Limpia» en la salida, y las órdenes de relanzamiento, borran al vencer lo que se haya pedido después: con ritmo «ahorrar» y pelea «tranquila» pedidos a mano en la primera vuelta, al cruzar la meta vuelven los dos a «normal» (`tickLogic`, `js/manager.js`). Al vencer solo debería volver lo que puso esa orden y nadie ha tocado desde entonces.
- 12 carreras de 6 vueltas, el mínimo de la portada (6 circuitos; 9 en seco y 3 con chubascos): ningún descalificado, una parada por coche y ninguna en la última vuelta.
- Navegador: `e2e` mgr en urban (75), watch en gp (60), season en forest (13) e `interfaz.mjs` en night (20): sin fallos.
- `azar.mjs` en gp Q1, coast Q2 y mount Q3 con otros equipos: sin fallos.

## Tanda 3: corregido e integrado

Base: `v2` en `001647c` (con duelos). Tres hilos de Astra low con archivos separados.

- **C1 y C5** (`v2-aud-salida`, `e014894` y `2b67e1f`). Al salir de boxes con SC o VSC el coche ve ya la fila de pista y no pasa de 108 km/h (antes 179, y adelantaba a GAS). La reserva fija de 110 m para quien entra es ahora una previsión de 4 s con 10 m de margen. La espera de 25 s de gp s84 no se repitió con duelos dentro: el ahorro en ese caso no está medido.
- **D3, D2, D5, C3 y D4** (`v2-aud-muro`, `15ea010`, `d0c67f4`, `7ba18d1`, `3f1b014`, `c4af534`). La primera versión de D2 perdía la goma pedida en la última vuelta (H en vez de M, y descalificado); visto en la revisión, corregido en `751ed73`.
- **D1 y C2** (`v2-aud-agua`, `d8c1913` y `47b5695`; texto en pantalla, `029068e`). La IA revisa la goma 80 m antes de la entrada. Con agua > 0,4 y lisos: gp s1 y s25, urban s2 y s23, forest s11 y s22, coast s11 y s21, 0 pasos en mi medida. Clasificación con lluvia en night s3, forest s14, mount s5 y coast s11: 12 sesiones, nadie sin tiempo.

Pruebas nuevas: `tools/{agua,muro,temporada}.test.mjs` y casos en banderas y boxes. Las 50 pruebas de node pasan. 18 carreras de 8 vueltas (6 circuitos, s13, s14 y s84, dos equipos del muro, con copia de partida): sin fallos ni esperas de más de 25 s.

**Posible ajuste, no es un fallo:** en mount s4 y s7 y night s4 y s7 varios coches siguen con lisos con agua 0,4–0,5 a 4 o 5 vueltas del final, porque la cuenta dice que parar (37–39 s) no compensa. `waterLoss` calcula unos 7 s por vuelta con agua 0,45. En mount s7, con el agua ya en 0,24, la vuelta 9 mediana fue de 124 s con lisos y 100 s con intermedios, aunque el tráfico y las paradas también influyen. Convendría medirlo con pista libre antes de tocarlo.

Validación conjunta: 12 fines de semana completos de 6 vueltas (6 circuitos, s13 y s14, chubascos y lluvia, con copia de partida), sin fallos; órdenes al azar, también mal formadas, en los 6 circuitos (s51), sin fallos; navegador: `e2e` mgr en night (75; antes fallaba por C2), season en gp (13), watch en mount (60) e `interfaz.mjs` en gp (20), sin fallos.

**Pendiente:** C4 (esperas en box en carreras de 3 vueltas, que la portada no ofrece), el posible ajuste de `waterLoss`, medir el ahorro de C5 y escuchar el audio en persona: esta auditoría solo comprobó que no da errores.
