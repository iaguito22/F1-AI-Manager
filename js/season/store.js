// Guardado local de la temporada (una sola partida). En node o en modo privado se sigue jugando sin guardar.
const KEY = 'ngp-season-v1', OPEN = 'ngp-season-open';
let memory = null;

export function loadSeason() {
  try { const S = JSON.parse(localStorage.getItem(KEY)); return S?.v === 1 ? S : memory; } catch { return memory; }
}
export function saveSeason(S) {
  memory = S;
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* sin almacenamiento: queda en memoria */ }
}
export function dropSeason() {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* sin almacenamiento */ }
}
// al volver de una carrera, la portada abre directamente el paddock de la temporada
export function openOnReload(v) { try { if (v) sessionStorage.setItem(OPEN, '1'); else sessionStorage.removeItem(OPEN); } catch { /* sin almacenamiento */ } }
export function wantsOpen() { try { return sessionStorage.getItem(OPEN) === '1'; } catch { return false; } }
