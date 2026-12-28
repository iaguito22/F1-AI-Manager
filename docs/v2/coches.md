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

| Cámara | Antes, FPS | Antes p95, ms | V2, FPS | V2 p95, ms |
| --- | ---: | ---: | ---: | ---: |
| Exterior | 203,7 | 7,0 | 151,5 | 10,2 |
| Dron | 183,2 | 8,6 | 96,2 | 15,6 |
| Pista | 230,0 | 5,5 | 99,4 | 20,3 |
| Cockpit | 225,8 | 5,9 | 129,4 | 9,7 |
| T-Cam | 234,7 | 6,1 | 115,0 | 13,1 |
| Trasera | 220,8 | 5,8 | 93,4 | 19,3 |
| Morro | 163,7 | 8,8 | 134,7 | 10,3 |

La segunda tanda usa a554cb4 y guarda las capturas en shots/after. Las siete medias superan 60 FPS. En pista y trasera el percentil 95 supera los 16,7 ms por fotograma. La escena completa, el tráfico y los efectos cambian entre tandas.

## Entrega integrada

- Las once fichas de `js/car/designs.js` cambian morro, pontones, caída del ala y pilones. Cada pareja comparte las mallas del chasis y el atlas de librea. El shader desplaza las UV de los dorsales y del carenado de la cámara por piloto. Hay tres niveles por tamaño en pantalla con histéresis.
- La pintura usa el entorno IBL de la escena, con laca, barniz, tejido de carbono y suciedad por vuelta, desgaste y salida de pista. La trama y el polvo fino se omiten en los niveles de menor coste. El alerón delantero flexiona con la velocidad. Los daños inclinan los conjuntos, ocultan el ala delantera o el flap trasero y desalinean la suspensión derecha.
- El orden de lectura de las ruedas es DI, DD, TI y TD. La carga aplana la huella, la suspensión desplaza los bujes y los brazos, el bloqueo afecta al giro y la frenada calienta los discos. El dibujo de agua y los flancos cambian por compuesto.
- El volante muestra marcha, régimen, velocidad, vuelta, ERS, DRS y entrada a boxes. Los espejos comparten una cámara trasera a 28 Hz (14 en baja) con cielo, calzada, barreras y rivales hasta 125 m. El escenario reflejado es simplificado y los coches usan su forma lejana sin daños individuales.
- La parada usa catorce operarios, dos gatos, cuatro pistolas y sus mangueras. Los cambios se escalonan por rueda. En una parada lenta se alarga el apriete. El semáforo espera la salida efectiva. El compuesto de repuesto se anticipa con el plan y el tiempo. La IA todavía puede cambiar el plan al salir.
- El GT de seguridad se selecciona con SC o `node tools/carshot.mjs sc=1 view=hero,side,quarter`. Usa las señales de `sim.sc`, con luces alternas, frenada y dirección. El edificio y los muebles son los integrados por Luz. Se conserva el podio de esa rama.

### Integración y pruebas

`js/main.js` conecta el estado del coche, los espejos y CarPool con cada fotograma. `js/world.js` invoca la animación de boxes. La cámara elevada de parada está en `js/show/rig.js`. `js/replay.js` guarda también tiempo de parada, duración, stint, giro y desgaste por rueda. `js/safetycar.js` conserva la API de Física y delega la geometría en `js/car/safety.js`. Las texturas de los coches se separaron de `js/textures.js`.

`node tools/carcheck.mjs` comprueba la portada, atributos finitos, índices válidos, daños, suspensión y tres niveles en 22 coches. La parada controlada de 2,5 s pasa por 4, 4, 2, 0, 2, 4 y 4 ruedas montadas, con 83 mm de elevación máxima. La geometría única de los 22 coches ocupa 23 MiB de atributos e índices frente a 34,67 MiB al integrar CarPool v3. La cifra excluye texturas y buffers de instancias.

### Parrilla congelada

`node tools/shot.mjs track=gp t=0 cam=heli,chase,cockpit perf=1 hud=0 'eval=(__app.setSpeed(0),__sim.cars.length)'`

| Cámara | Antes de los nuevos chasis, 39d66f4 | Con los nuevos chasis y V2 integrada | p95 final |
| --- | ---: | ---: | ---: |
| Dron | 119,3 FPS | 96,5 FPS | 16,6 ms |
| Exterior | 110,0 FPS | 86,0 FPS | 18,1 ms |
| Cockpit | 142,4 FPS | 141,8 FPS | 12,5 ms |

Los números incluyen los cambios de escena y cámara entre revisiones. El turno exclusivo bloquea otras capturas, aunque la carga del equipo sigue variando. Otra tanda intermedia dio 13,4 / 15,9 / 60,2 FPS. No se puede atribuir toda la diferencia al coche.

### Revisión visual local

- Estudio y portada en `shots/closed/tan-7-hero.png` y `shots/lastpit/inicio.png`.
- Retrovisores con dos rivales colocados a ambos lados en `shots/reflections/cockpit.png`.
- Cuatro ruedas retiradas en `shots/lastpit/parada-0.4.png`. La prueba `node --test tools/car-replay.test.mjs` verifica la interpolación del reloj de parada y la restauración de los datos en directo.
- GT colocado a nueve metros en `shots/escort/gp-RACE-tcam.png` y lluvia en calidad baja en `shots/wetlast/gp-RACE-chase.png`.

## Segunda pasada de cámaras y ruedas con referencias de 2026

La [vuelta de Leclerc en el sprint de China](https://www.formula1.com/en/video/2026-chinese-gp-sprint-ride-onboard-with-charles-leclerc-as-he-sets-the-fastest-lap-in-the-sprint.1859615442586700600) sirvió para ajustar cuánto ocupan el casco, los espejos y el halo en la T-Cam. El encuadre es fijo a 49° verticales y tiene 52 mm de desplazamiento lateral. La cámara del piloto usa 71° para conservar ambos espejos en recta a 16:9. En apoyo lateral puede recortarse el extremo de uno de ellos. El estudio y la realización leen las mismas monturas en `CAM_MOUNTS`.

La [foto del volante de Cadillac](https://www.jornada.com.mx/noticia/2026/09/28/deportes/checo-perez-paseara-su-monoplaza-cadilac-por-paseo-de-la-reforma-previo-al-gp) orientó el diseño de los mandos. El volante usa una capa de serigrafía compartida, rodillos de pulgar y tres selectores. El display individual sigue recibiendo telemetría. Las manos se construyen por secciones de muñeca, dorso y nudillos, con pulgares, puños y costuras independientes.

El [primer plano de la rueda de Ferrari](https://it.motorsport.com/f1/news/f1-ferrari-i-nuovi-cerchi-posteriori-bbs-japan-utili-a-controllare-lusura-delle-gomme-/10830726/) guio el cambio del perfil del flanco, la garganta de la llanta y el cierre. La textura del neumático incluye marcas de molde, testigos y variación de rugosidad. Los surcos de lluvia siguen siendo texturizados. Se mantienen los puntos de contacto, la batalla y los compuestos de la simulación.

Durante esta revisión, en carrera en GP a 1600 × 900 con el comando anterior limitado a cockpit y tcam, se midieron 152,2 y 133,1 FPS respectivamente, con percentiles 95 de 11,2 y 11,6 ms. Esta tanda precede al último ajuste de los pontones y los filetes del morro. Los resultados dependen del tráfico, la parte del circuito y la carga del equipo.

## Lesiones de la goma

El graining, las ampollas y los planos se dibujan aparte del desgaste, en la banda de rodadura (`js/car/rubber.js`). Salen de `car.w[i].grain`, `.blister` y `.flat`, rueda a rueda.

- **Graining**: crestas de goma arrastrada, atravesadas a la marcha. Nace a manchas en la parte interior de la banda y se abre hacia fuera.
- **Ampollas**: cráteres con el labio levantado, en anillo por la zona más caliente. Más nivel, más ampollas y más ancho el anillo.
- **Planos**: parche limado de lado a lado, con estrías. En un plano muy profundo asoma la trama de la carcasa. El dibujo recuerda hasta dos sitios por rueda y los marca donde toca el suelo al bloquear.

En carrera los valores son bajos (0,02–0,1), así que `visible()` los realza. Con la rueda girando deprisa se funden en anillos; en pausa se ven nítidos. Las repeticiones graban los tres campos. Solo se dibujan en el detalle cercano.

`node tools/gomas-foto.mjs out=shots/gomas` saca la lámina de casos. En el estudio (`tools/carview.html`) hay un control para cada uno.

Coste, con `node tools/gomas-coste.mjs antes=carpeta` (compara con otra versión de los tres archivos): en GPU, menos de 0,1 ms con una rueda llenando 1600×900, casi dentro del ruido; el mapa de daños se genera en unos 15 ms al cargar. La goma sana se salta todo el cálculo y el relieve solo se lee con la rueda lenta y cerca. Los datos por rueda van en un solo búfer.
