# Monoplazas

## Estudio y mediciones

El visor de `tools/carview.html` se sirve desde la raíz del proyecto con un servidor estático local. Usa el Three.js del juego y no necesita red. El servidor de multijugador excluye a propósito la carpeta de herramientas.

- Arrastrar gira la cámara, botón derecho desplaza, rueda acerca o aleja. Las flechas eligen piloto y H oculta la interfaz.
- Los once selectores cambian de equipo y el botón del dorsal cambia de compañero. La luz de plató solo se aplica en el estudio.
- Admite `?d=3&view=quarter`, `?v=4,2,4&t=0,0.4,0&fov=40` y `?mount=cockpit&hud=0`. La distancia y el objetivo están en metros.
- `node tools/carshot.mjs d=teams view=hero,side,quarter size=1280x720 out=shots/equipos` usa el turno compartido de GPU, sirve los archivos durante la prueba y cierra el navegador al terminar.

## Decisiones de diseño

Se probó el mismo pontón de diez secciones en Blender 5.2 en segundo plano, con subdivisión Catmull-Clark de nivel 2 y exportación GLB, y mediante una superficie B-spline bicúbica. Con la misma pintura y cámara, la línea del reflejo y el canal de caída eran muy parecidos. En el ensayo la versión GLB ocupó 65.124 bytes y 3.456 triángulos. La malla calculada en el navegador usó 1.300 triángulos, conservó los bordes de unión y permite cambiar la densidad de muestreo sin preparar otra malla ni cargar un lector de GLB. Se eligió esta última vía. Los dos prototipos se guardan en local en `shots/blender.png` y `shots/js.png`.

La referencia de proporciones es la generación con DRS y suelo de efecto suelo que encaja con la simulación. Se consultaron las [dimensiones del reglamento técnico de la FIA, art. 3.4](https://api.fia.com/system/files/documents/fia_2025_formula_1_technical_regulations_-_issue_02_-_2025-02-26.pdf#page=15), el [análisis de túneles y cercas del suelo](https://www.formula1.com/en/latest/article/tech-tuesday-why-new-floors-should-help-enhance-f1s-wheel-to-wheel-action-in.6WEBVH3iEhZhBvgKxTYSij), la [evolución de los pontones](https://www.formula1.com/en/latest/article/tech-analysis-what-launch-season-tells-us-about-2024s-trends-so-far.5qT5kO1EPnh00CYNqfyLSG) y el [reparto de funciones en una parada](https://www.formula1.com/en/latest/article/anatomy-of-a-pit-stop-how-do-f1-teams-service-their-cars-in-less-than-two.5p9LNdd8XJdvP4mRsXoGsB). Las formas y decoraciones se diseñan aquí. No se distribuye ningún recurso de esas páginas.

## Rendimiento

Referencia en `073fc73` a 1600 × 900, calidad alta, 22 coches, RTX 3050 portátil, Chromium y ANGLE D3D11. Cada cámara corre cinco segundos después de estabilizarse. Las posiciones cambian durante la prueba y cada ejecución sortea la parrilla.

```
node tools/shot.mjs track=gp start=RACE t=20 cam=chase,heli,track,cockpit,tcam,rear,nose out=shots/base perf=1 hud=0
```

| Cámara | Antes, FPS | p95, ms |
| --- | ---: | ---: |
| Exterior | 203,7 | 7,0 |
| Dron | 183,2 | 8,6 |
| Pista | 230,0 | 5,5 |
| Cockpit | 225,8 | 5,9 |
| T-Cam | 234,7 | 6,1 |
| Trasera | 220,8 | 5,8 |
| Morro | 163,7 | 8,8 |
