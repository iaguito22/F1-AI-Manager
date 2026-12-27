// Carácter de cada piloto visto desde el muro: cómo contesta, cuándo se niega y qué hace por su cuenta.
// Sin DOM ni reloj: lo usa Manager.exec en todas las máquinas y el azar sale siempre de sim.rng.

export const TRAITS = {
  veterano: { name: 'Veterano', hint: 'Lee la carrera mejor que nadie. A veces opina antes de obedecer.' },
  tiburon: { name: 'Tiburón', hint: 'Va a por todas. Con un rival a tiro le cuesta levantar el pie.' },
  irregular: { name: 'Irregular', hint: 'Rápido a ratos. Si le pides atacar, se equivoca más.' },
  gestor: { name: 'Gestor', hint: 'Cuida la goma. No quiere apretar con neumáticos gastados.' },
  metodico: { name: 'Metódico', hint: 'Frío y constante. Casi siempre hace lo que le pides.' },
  completo: { name: 'Completo', hint: 'Sin manías. Responde bien si confía en el muro.' },
};

// (solo con datos estables del piloto: learn y know se reparten al azar cada fin de semana)
export function trait(drv) {
  const id = drv.craft >= 0.96 ? 'veterano' : drv.agg >= 0.85 ? 'tiburon' : drv.cons <= 0.8 ? 'irregular' : drv.tyre >= 0.9 ? 'gestor' : drv.cons >= 0.9 ? 'metodico' : 'completo';
  return { id, ...TRAITS[id] };
}

export const TRUST0 = 0.7;
export const trustWord = (t) => (t >= 0.82 ? 'Confía a ciegas' : t >= 0.64 ? 'Confía en ti' : t >= 0.48 ? 'Con dudas' : t >= 0.3 ? 'Desconfiado' : 'Va por libre');

// probabilidad de que no haga caso ahora mismo y por qué. ctx: { fighting, wear }
export function refusal(car, key, value, ctx) {
  const d = car.drv, low = 0.7 - (car.mgr.trust ?? TRUST0);
  let p = 0, why = null;
  const slower = (key === 'pace' && value === 'save') || (key === 'fight' && value === 'calm') || (key === 'ers' && value === 'charge');
  if (slower && ctx.fighting) { p = (d.agg - 0.68) * 1.5 + low * 0.9; why = 'pelea'; }
  else if (key === 'pace' && value === 'push' && ctx.wear > 0.6) { p = (d.tyre - 0.8) * 2.2 + low * 0.8; why = 'goma'; }
  else if (key === 'order' && value === 'swap') { p = (d.agg - 0.66) * 1.3 + (d.craft - 0.85) + low * 1.2; why = 'orden'; }
  return { p: Math.max(0, Math.min(0.8, p)), why };
}

const NO = {
  pelea: { tiburon: ['¡Ni hablar, lo tengo a tiro!', 'Ahora no. ¡Lo tengo encima!'], veterano: ['Déjame rematar esto. Sé lo que hago.'], otro: ['Dame una vuelta, estoy en plena pelea.', 'Ahora no puedo levantar.'] },
  goma: { gestor: ['Con estas gomas, no. Si aprieto se acaban.'], veterano: ['No me lo pidas ahora. Las gomas no aguantan.'], otro: ['No queda goma para eso.'] },
  orden: { tiburon: ['¿Dejarle pasar? Que se lo gane.'], veterano: ['Dame una vuelta. Antes quiero abrir hueco.'], otro: ['Lo haré… dentro de un momento.'] },
};
const YES = {
  push: { tiburon: ['¡Por fin!', 'Todo lo que tengo.'], veterano: ['Entendido. Lo saco.'], otro: ['Copiado, aprieto.'] },
  save: { gestor: ['Perfecto, a cuidarlas.'], otro: ['Copiado, levanto.', 'Vale, gestiono.'] },
  boost: { otro: ['Modo ataque, recibido.'] }, charge: { otro: ['Recargando.'] },
  hard: { tiburon: ['Esto es lo que quería.'], otro: ['Voy a cerrar puertas.'] },
  calm: { otro: ['Sin riesgos, copiado.'] },
  normal: { otro: ['Copiado.'] },
};
const at = (table, id, rng) => { const l = table[id] || table.otro; return l[Math.floor(rng() * l.length) % l.length]; };
// frases: el azar es de presentación (no toca la simulación), así que vale cualquiera
export const refuseLine = (car, why, rng = Math.random) => at(NO[why] || NO.pelea, trait(car.drv).id, rng);
export const acceptLine = (car, value, rng = Math.random) => at(YES[value] || YES.normal, trait(car.drv).id, rng);

// iniciativa propia (una vez por vuelta): { key, value, line } o null. Solo con poca confianza o carácter fuerte.
export function initiative(car, ctx, roll) {
  const d = car.drv, t = car.mgr.trust ?? TRUST0;
  if (car.mgr.pace !== 'push' && ctx.gapAhead != null && ctx.gapAhead < 1.0 && d.agg >= 0.84 && car.tyre.wear < 0.55 && roll < (d.agg - 0.8) * 1.2 + (0.75 - t) * 0.6) return { key: 'pace', value: 'push', line: 'Voy a por él.' };
  if (car.mgr.pace !== 'save' && car.tyre.wear > 0.64 && d.tyre >= 0.9 && roll < 0.2 + (0.7 - t) * 0.4) return { key: 'pace', value: 'save', line: 'Las gomas se van. Levanto un poco.' };
  return null;
}
