// Partida a medias: una copia del fin de semana en el navegador para poder cerrar y seguir otro día.
// Usa la misma copia de estado que el multijugador (snapshot.js). En IndexedDB, que no cabe en localStorage y funciona por http.
import { snapshot, restore } from './snapshot.js';
import { loadSeason } from './season/store.js';

export const seasonAt = () => { const S = loadSeason(); return S ? `${S.year}-${S.round}` : null; };

const DB = 'ngp', STORE = 'partida', KEY = 'ngp-resume-v1', VER = 1;
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('bloqueada'));
});
const tx = async (mode, f) => {
  const db = await open();
  try { return await new Promise((res, rej) => { const t = db.transaction(STORE, mode), q = f(t.objectStore(STORE)); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error); }); } finally { db.close(); }
};

// resumen para la portada (sin abrir la copia): { choice, id, lap, laps, when }
export const resumeInfo = () => { try { const r = JSON.parse(localStorage.getItem(KEY)); return r?.v === VER ? r : null; } catch { return null; } };
export function dropResume() {
  try { localStorage.removeItem(KEY); } catch { /* sin almacenamiento */ }
  try { tx('readwrite', (s) => s.delete('actual')).catch(() => {}); } catch { /* sin IndexedDB */ }
}
export const loadResume = async () => { try { return await tx('readonly', (s) => s.get('actual')); } catch { return null; } };

export class Saver {
  constructor(app) {
    this.app = app; this.busy = false; this.last = -1;
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
  }
  get able() { const a = this.app; return !a.mp && !a.skipping && !!a.sim.session && !a.choice.challenge && (a.choice.mode === 'mgr' || a.choice.mode === 'watch'); }
  // true si ha quedado guardada
  async save() {
    const { sim, ui, choice, managers, watch } = this.app;
    if (!this.able || this.busy) return false;
    const over = sim.session.id === 'RACE' && sim.session.done;
    if (over) { dropResume(); return false; }
    if (this.last === sim.t && this.lastId === sim.session.id) return true;
    this.busy = true;
    try {
      const data = JSON.stringify({ v: VER, choice, snap: snapshot(sim), ui: ui.saveState(), watch: watch?.save?.() || null, wall: managers[0]?.outcomes?.save?.() || null });
      await tx('readwrite', (s) => s.put(data, 'actual'));
      localStorage.setItem(KEY, JSON.stringify({ v: VER, track: choice.track, team: choice.mode === 'mgr' ? choice.team : null, season: choice.season ? seasonAt() : null, id: sim.session.id, done: !!sim.session.done, lap: Math.max(1, (sim.raceOrder?.[0]?.lap ?? 0) + 1), laps: sim.raceLaps, when: Date.now() }));
      this.last = sim.t; this.lastId = sim.session.id;
      return true;
    } catch (e) { console.warn('No se ha podido guardar la partida', e); return false; } finally { this.busy = false; }
  }
  load(d) {
    const { sim, ui, managers, watch } = this.app;
    restore(sim, d.snap); ui.loadState(d.ui); watch?.load?.(d.watch); managers[0]?.outcomes?.load?.(d.wall);
  }
}
