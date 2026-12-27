# Espectáculo

## Integración

- El realizador utiliza una sola cámara y el render del juego. `track` y `heli` conservan sus identificadores. Interesa que Luz pueda leer `camera.focus` (distancia al motivo en metros) y `camera.userData.cut` (entero que cambia en un corte) para el enfoque y para invalidar el historial de movimiento.
- El botón de repetición y los atajos de Juego siguen siendo válidos. Las comparativas usan la telemetría de los coches, sin renderizar la escena dos veces.
- La simulación confirma los adelantamientos después de afianzarse. Para llegar a tiempo hay que leer distancias relativas, intención de ataque, frenada y ritmo; para repetirlos hay que buscar el cruce en el historial.
- Sin descargas ni muestras externas. Las referencias siguientes han servido para el diseño.

## Referencias

- [La realización del GP de Alemania desde la galería](https://motorsportbroadcasting.com/2018/08/18/stay-on-this-stay-on-this-the-split-second-decisions-behind-formula-1s-television-direction/) y [el equipo del helicóptero](https://www.autosport.com/f1/news/how-f1s-helicopter-footage-was-brought-to-a-higher-level/10373493/). Mantener la historia aunque cambie la cámara, preparar el siguiente plano antes de la maniobra y conservar la referencia espacial.
- [Partículas y coste de relleno, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles) y [movimiento, iluminación y transparencia del humo](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-6-fire-vulcan-demo). Separar los detalles duros de las capas blandas y limitar la superficie transparente cerca de la cámara.
- [Síntesis de motor informada por la física](https://www.researchgate.net/publication/280086598_Physically_informed_car_engine_sound_synthesis_for_virtual_and_augmented_environments) y [control por carga y escape](https://akaudio.com/en/portfolio/akenginesynth.html). Partir de los pulsos del V6 orgánico y grave elegidos por el jugador, variar la excitación y la mezcla según carga y régimen.

## Comprobar

```powershell
node tools/show.mjs track=gp t=24 cam=track,heli,tcam,auto out=shots/show/prueba
node tools/show.mjs track=gp t=30 cam=chase,track,heli,tcam perf=1 out=shots/show/prueba
node tools/show.mjs track=gp laps=10 race=1 every=4 out=shots/show/carrera
```

El ensayo de FPS pide las dos plazas de GPU. Las hojas se generan en el navegador de pruebas a partir del lienzo real del juego. El JSON asocia cada fotograma con el piloto, encuadre, visibilidad, cámara, cortes y sucesos. Las puntuaciones geométricas sirven para localizar defectos y se contrastan con las imágenes.

