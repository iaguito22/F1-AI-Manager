# Juego, muro e interfaz

## Decisiones de diseño

- El [análisis de Motorsport Manager en RACER](https://racer.com/2016/09/20/motorsport-manager-game-preview-think-you-can-do-it-better) destaca la relación entre medios, expectativas, ritmo de juego y las repercusiones entre carreras. Cada equipo necesita una forma propia de tener éxito, incluso detrás del podio. Una inversión debe cambiar algo en pista.
- [Andrew Fletcher explica cómo eligen el punto de entrada de los escenarios](https://www.ggrecon.com/articles/f1-manager-2023-interview/). En los retos se empieza con tiempo para leer la situación y con una decisión cercana. Hay que poder probar otra estrategia en las mismas condiciones.
- La [síntesis de Filament Games de la charla de George Fan](https://www.filamentgames.com/blog/10-tips-designing-game-tutorial) aconseja introducir las acciones de una en una durante el juego. La primera ayuda va donde se da la orden. El detalle se consulta bajo demanda.
- El interés principal está en ver a los pilotos aprender y comparar el resultado con una hipótesis propia. Los datos del muro, las sugerencias y el informe han de distinguir estimaciones, observaciones y decisiones. Que un rival pase por boxes no demuestra que nuestra orden lo haya adelantado.

## Punto de partida

En el primer árbol, con la semilla por defecto de `tools/mpsync.mjs`, las huellas son `9f00ebdb / 2240fec1 / 2b9dc978 / 2b9670d / a42bdb3e`. `tools/mpsnap.mjs` reconstruye dos sesiones y acaba con `b29a460a` en ambas máquinas. Sirven de referencia antes de mover el muro. Si cambia Física se comparan dos ejecuciones de la misma versión.

## El muro como juego (etapa 2)

- El HUD de carrera deja la pista en el centro: torre a la izquierda, una tarjeta por piloto abajo (con ritmo, motor, pelea y «Box, box» con la predicción de a qué puesto saldría), órdenes de equipo en medio y tarjetas de decisión a la derecha (`js/hud/`).
- Las decisiones (`js/wall/calls.js`) aparecen solo cuando la carrera las pide: salida, ventana de parada y undercut, parada del plan, VSC, radar y lluvia, gomas, batería, atacar o defender, órdenes de equipo, recta final y daños. No responder deja las cosas como están.
- Cada piloto tiene un carácter y una confianza (`js/wall/pilots.js`): con poca confianza o en plena pelea puede no hacer caso hasta la vuelta siguiente; si insistes obedece y confía un poco menos. Ese azar sale de `sim.rng` dentro de `Manager.exec`, así que es igual en todas las máquinas (`tools/mpsync.mjs`, línea `MURO`).
- Consecuencias (`js/wall/outcomes.js`): «Parada en la vuelta 14: has pasado a X en boxes» y el balance de cada decisión, en avisos y en el resumen final.
- El velocímetro «TV» baja a 1× en la salida, con tarjetas recientes y en boxes, y acelera cuando no pasa nada.

## Temporada

- `js/season/state.js` guarda las reglas (sin navegador y con semilla): 6 o 12 grandes premios, puntos, caja, confianza de la directiva, dos objetivos por carrera (directiva y patrocinador), mejoras del coche seguras o de apuesta, ánimo, confianza y práctica de cada piloto, rivalidades, fichajes y cambio de temporada.
- `js/season/race.js` enlaza con la carrera: aplica coches y pilotos a `TEAMS`/`DRIVERS`, provoca las averías según la fiabilidad (la simulación no usaba `rel`) y anota contactos, adelantamientos y órdenes.
- `js/season/hub.js` es el paddock entre carreras, dentro de la portada. `store.js` guarda una sola partida en `localStorage`.
- `tools/season.mjs` juega cientos de temporadas con las reglas rápidas (`quick.js`); `tools/calibrate.mjs` mide en la simulación de verdad cuánto pesan coche, piloto y parrilla.

## Retos y primera carrera

- `js/challenges.js`: seis situaciones con semilla fija (parrilla, gomas gastadas y guion de lluvia), tres umbrales de estrellas y botón de reintentar. La idea es la de los escenarios de F1 Manager: empezar con tiempo para leer la situación y una decisión cercana.
- `js/hud/coach.js`: la primera carrera desde el muro enseña las órdenes de una en una, en un globo pegado a lo que toca (ver la charla de George Fan citada arriba). Se apunta en el navegador y no vuelve a salir.

## Libres con propósito y reglamento

- En libres cada piloto tiene «Aprende» (todo, frenar, curva, gas, línea): `car.mgr.focus` pesa x5 ese tipo de prueba en
  `sim/learning.js` (sin encargo, todo igual que antes). Debajo de cada tarjeta se ve qué está probando (`car.trial`) y
  dónde gana o pierde frente al compañero (mejores pasos por curva); la pantalla de aprendizaje añade «Curva a curva».
- Plan de libres en la columna central: medir la goma (5 vueltas), dos alerones y cinco mejoras por piloto.
- En seco hay que usar dos compuestos distintos o el coche queda **descalificado** (`car.dsq`). Nadie cae por
  despiste: a falta de dos vueltas el ingeniero lo mete en boxes; cancelarlo es cosa del jugador. Sin esta regla no
  parar nunca ganaba (el blando aguanta carreras cortas enteras). La IA siempre planifica dos compuestos.

## Coche de seguridad, batería y tiempo de agua

- La física trae coche de seguridad, amarillas, VSC y batería con planes propios. El muro responde con dos decisiones:
  **«Parar ahora cuesta la mitad»** al salir la bandera y **«Relanzamiento»** cuando el coche de seguridad entra (a por
  ellos / sin riesgos; dura hasta completar la primera vuelta en verde, `car.mgr.restart`).
- La radio cuenta los planes de batería del piloto atascado (`energy`: «guardo y le ataco en dos vueltas») y la
  realización avisa de los pinchazos. Así se entiende por qué no adelanta todavía.
- Cambiar de gomas de agua: «Hora de intermedios», «Demasiada agua» y «Se seca».
- El titular tras cada carrera (temporada) y el resumen de lo aprendido (mejora real de la vuelta teórica) explican el
  resultado sin tener que leer tablas.

## Cambios en archivos de otros hilos

- `js/replay.js` (Espectáculo): la repetición automática pregunta `app.replayOk?.(P)` para no tapar una decisión abierta.
- `server.js`: la lista blanca admite subcarpetas de `js/`.
- Física: `sim/learning.js` (pesos con `car.mgr.focus`), `sim/timing.js` (`finishRace`, `owesCompound`, los
  descalificados se clasifican los últimos), `sim/sessions.js` y `sim.js` (campo `car.dsq`).
- Física: `sim/const.js`, `MGR.pace.push` pasa de ×1,8 de goma y 1,02 de agarre a ×2,75 y 1,018. Antes dejar
  «Atacar» puesto toda la carrera ganaba 1,9 puestos de media; ahora queda como «Normal» (+0,3) y sirve para tramos
  cortos (undercut, salida de boxes, ataque). Se mide con `node tools/levers-balance.mjs`.

## Peticiones

- **Sonido** (`audio.js`): la consola avisa de que el `rpm` del nodo `v6` recibe valores fuera de `[1000, 16000]` y los recorta.
