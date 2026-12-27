// La pausa autom?tica no modifica la velocidad ni las preferencias de sonido.
const doc = globalThis.document, watchers = new Set();
export const presence = {
  away: !!(doc?.hidden || doc?.hasFocus?.() === false),
  onChange(fn) { watchers.add(fn); },
};
function refresh() {
  const away = doc.hidden || !doc.hasFocus();
  if (away === presence.away) return;
  presence.away = away;
  for (const fn of watchers) fn(away);
}
if (doc?.addEventListener && globalThis.addEventListener) {
  globalThis.addEventListener('blur', refresh);
  globalThis.addEventListener('focus', refresh);
  doc.addEventListener('visibilitychange', refresh);
}
