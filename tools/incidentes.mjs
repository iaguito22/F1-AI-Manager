// Repite el mismo conjunto de carreras para comparar cambios de física.
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
for (const track of ['gp','forest','urban']) {
  const T = buildTrack(track);
  for (const wx of ['dry','wet']) {
    const sim = new Sim(T, {seed: Number(process.argv[2] || 17), raceLaps: 6});
    sim.weatherMode = wx;
    const counts = {wide:0, off:0, spin:0, slideSave:0, contact:0, barrier:0, accident:0, finish:0};
    sim.on(e => {
      if (e.type === 'mistake') counts[e.kind]++;
      else if (e.type === 'retire' && ['accidente', 'daños'].includes(e.why)) counts.accident++;
      else if (e.type in counts) counts[e.type]++;
    });
    sim.startSession('RACE');
    while (!sim.session.done && sim.t < 1600) sim.step();
    if (!sim.session.done || sim.cars.some(c=>c.finished && c.retired)) throw Error(track);
    console.log(track, wx, JSON.stringify(counts));
  }
}
