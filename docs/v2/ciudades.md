# Mapas urbanos y costa (`v2-ciudades`)

## Puerto Alba (`urban`), antes Porto Cidade

Circuito nuevo entero, trazado incluido (decisión del usuario). El id sigue siendo `urban`.

- 5.711 m, 14 curvas, 44 m de desnivel, ideal 1:20,2. Boxes y parrilla donde estaban (recta a z = 0, boxes a la derecha).
- Vuelta: recta del puerto y frenada (1), enlace (2), avenida en curva de un kilómetro junto a la playa, horquilla de la
  plaza (3), subida con eses por el casco viejo a 15,6 m de ancho (4-8), cresta (9), horquilla del castillo a 48 m (10),
  bajada (11), derecha ciega (12), enlace (13) y curvón final de 132° (14).
- Se dibujaron tres (`tools/ciudad/trazados.json`; plano en `shots/porto/trazados.png`). Dos carreras de 7 vueltas en
  seco con cada uno: A 140 adelantamientos y 16 contactos de media, B 106 y 14, C 82 y 12. Se eligió A: es el que más
  reparte los adelantamientos (2, 1, 9, 5, 3). El trazado viejo daba en una carrera de 10 vueltas 153 y 37 contactos.
- `meta.stands` en `track.js`: gradas propias de un circuito `[s, largo, lado, filas, techo]`; las lee `world.js`.
- Trazada ideal regenerada solo para `urban`; los otros cinco circuitos dan geometría, muros e ideal idénticos.

## Peticiones

- Director: las capturas del README de Porto Cidade son del circuito viejo; mejor rehacerlas al final con el nuevo.

## Cambios en archivos de otros

- `world.js` (Luz): `world.renderer`, `world.terrain`, altura del suelo de `urban` desde `js/city/alba.js`, gradas de `meta.stands`.
- `scenery.js` (naturaleza): `buildUrban`/`buildNight` salen de `decor.js` a `js/city/`; llama a `out.city.update`.
- `main.js`: `world.camera` y espera a las texturas de la ciudad antes de seguir cargando.
