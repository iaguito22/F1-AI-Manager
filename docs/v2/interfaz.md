# Interfaz

Una sola letra (Archivo), fondo grafito y un color de acento: el de tu equipo. Sin cursivas, brillos ni emojis.

## Dónde está cada cosa

| Archivo | Qué lleva |
| --- | --- |
| `js/hud/base.css` | Letra, colores, botones, escala, Ajustes y hoja de teclas |
| `js/hud/hud.css`, `js/hud/panels.css` | Carrera (también móvil) y ventanas (garaje, resultados, aprendizaje, repetición, foto) |
| `js/paddock.css`, `js/season/hub.css` | Portada y temporada |
| `js/settings.js` | Valores de los ajustes: guardar, validar, restaurar y avisar (`prefs`, `setPref`, `resetPrefs`, `onPref`) |
| `js/hud/prefs.js` | La ventana de Ajustes, la misma en portada y en partida |
| `js/display.js` | Ajustes gráficos que se aplican sin recargar |
| `js/hud/keys.js` | Teclas: ayuda, rótulos de los botones y cambios del jugador |
| `js/hud/fps.js` | Contador de FPS |
| `js/hud/advance.js` | «Avanzar» hasta que pase algo |
| `js/save.js` | Partida a medias (IndexedDB) |

La escala sale de `--z` = `--k` (pantalla) × `--ui` (ajuste). El acento lo pone `paintTeam`.

## Ajustes

Añadir una opción: el valor de serie en `DEFAULTS` (y su rango en `LIM` si es un número), la fila en `CATS` de `prefs.js` y quien la use escucha con `onPref`. Nada de esto puede tocar la simulación.

- **Calidad gráfica** decide cómo se construye el circuito: vale desde la siguiente carga. Lo demás se aplica en vivo. Lo que la calidad cargada no incluye sale desactivado y lo dice.
- **Cámaras**: `window.f1CameraPrefs = { shake, wide, hold }` se asigna al cargar y en cada cambio. `shake` 0 a 2 (1 de serie, 0 sin vibración), `wide` 0 a 20 grados (0), `hold` 0,75 a 2 (1). Lo lee la realización; el objeto es nuevo en cada cambio, así que hay que leerlo del `window` y no guardarse la referencia.
- **FPS**: tecla K o Ajustes, Gráficos. Cuenta los fotogramas dibujados en el último segundo. Se ve también con la interfaz oculta, en repeticiones y en el modo foto.
- **Teclas**: el código escucha siempre la tecla de serie; `keys.js` traduce la que haya elegido el jugador antes de que llegue a nadie. Para escribir una tecla en un botón, `kbd('n')`.
- **Sonido**: `audio.js` tiene cinco ganancias (`out`, `cars`, `amb`, `music`, `voice`) que ajusta `mix()`.

## Pruebas

- `node tools/ajustes.mjs`: persistencia, aplicación en vivo, FPS contra fotogramas medidos, teclas y restaurar.
- `node tools/comodidad.mjs`: deshacer, comparar planes, avanzar, parar a mitad, guardar y seguir, repetir la última.
- `node tools/uishot.mjs`: capturas de muchos estados y tamaños con una sola carga; avisa de botones cortados.
- `node tools/e2e.mjs mode=quick|mgr|watch|home|season`.
