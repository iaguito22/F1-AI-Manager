# Sonido de carrera

## Integración

- El motor por defecto (`?motor=real`) reproduce grabaciones de V8 de 2012 ciclo a ciclo. `assets/audio/v8.opus` contiene siete tramos a distintos regímenes, llevados a 100 muestras por encendido de bancada. `makeV8` cruza los dos más próximos a las vueltas pedidas y salta al azar un número entero de ciclos, por lo que no hay bucle que se repita. Los graves salen de la misma toma, una y dos octavas por debajo. Los cuatro rivales audibles usan el mismo motor. Si la muestra no carga, suena la síntesis anterior (`?motor=2012`).
- El V6, las muestras y el procesador de reserva comparten una curva por marcha. El Doppler se aplica antes de limitar la consigna a 1.000–16.000 rpm para evitar el aviso detectado en Juego.
- El primer clic de portada habilita un único contexto de audio que se reutiliza en carrera. Los efectos de interfaz y toda la música pasan por el control de sonido al entrar al circuito.
- Cambio compartido en `js/radio.js`. El pitido llama a `EngineAudio.radioCue` cuando está disponible. Tanto en el muro como en la retransmisión, la apertura y el cierre de canal controlan la estática filtrada y bajan temporalmente el sonido de pista. El navegador reproduce sus voces españolas fuera del grafo Web Audio, por lo que el filtro no se aplica a la voz.
- En la simulación solo se leen los coches, las cuatro ruedas, el circuito, el tiempo y los eventos. Las transiciones de boxes siguen la parada del coche enfocado, incluido el retraso antes de poder salir.

## Archivos de audio

Los bucles llevan 100 ms de margen circular en cada extremo. Se descartan después de decodificar, con un fundido de 50 ms entre el final extendido y la primera vuelta. Si falla la descarga de una muestra local, la síntesis continúa. La procedencia de los recursos figura en [Créditos](../CREDITOS.md).
