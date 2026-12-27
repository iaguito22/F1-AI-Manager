# Juego, muro e interfaz

## Decisiones de diseño

- El [análisis de Motorsport Manager en RACER](https://racer.com/2016/09/20/motorsport-manager-game-preview-think-you-can-do-it-better) destaca la relación entre medios, expectativas, ritmo de juego y las repercusiones entre carreras. Cada equipo necesita una forma propia de tener éxito, incluso detrás del podio. Una inversión debe cambiar algo en pista.
- [Andrew Fletcher explica cómo eligen el punto de entrada de los escenarios](https://www.ggrecon.com/articles/f1-manager-2023-interview/). En los retos se empieza con tiempo para leer la situación y con una decisión cercana. Hay que poder probar otra estrategia en las mismas condiciones.
- La [síntesis de Filament Games de la charla de George Fan](https://www.filamentgames.com/blog/10-tips-designing-game-tutorial) aconseja introducir las acciones de una en una durante el juego. La primera ayuda va donde se da la orden. El detalle se consulta bajo demanda.
- El interés principal está en ver a los pilotos aprender y comparar el resultado con una hipótesis propia. Los datos del muro, las sugerencias y el informe han de distinguir estimaciones, observaciones y decisiones. Que un rival pase por boxes no demuestra que nuestra orden lo haya adelantado.

## Punto de partida

En el primer árbol, con la semilla por defecto de `tools/mpsync.mjs`, las huellas son `9f00ebdb / 2240fec1 / 2b9dc978 / 2b9670d / a42bdb3e`. `tools/mpsnap.mjs` reconstruye dos sesiones y acaba con `b29a460a` en ambas máquinas. Sirven de referencia antes de mover el muro. Si cambia Física se comparan dos ejecuciones de la misma versión.

## Peticiones

Ninguna de momento.
