import test from 'node:test';
import assert from 'node:assert/strict';

test('La ventana conserva sus teclas aunque se intercambien espacio y G', async (t) => {
  let modal = true, translate;
  globalThis.window = { addEventListener: (_, fn) => { translate = fn; } };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.KeyboardEvent;
  });
  const { gameKey } = await import('../js/hud/keys.js');
  const { prefs } = await import('../js/settings.js');
  const previous = prefs().binds;
  prefs().binds = { g: ' ', ' ': 'g' };
  t.after(() => { prefs().binds = previous; });
  globalThis.document = {
    body: { classList: { contains: () => false } },
    querySelector: (selector) => modal && selector.includes('.modal'),
  };
  globalThis.KeyboardEvent = class extends Event {
    constructor(type, options) { super(type, options); this.key = options.key; }
  };
  const button = new EventTarget();
  button.tagName = 'BUTTON';
  button.addEventListener('keydown', translate);
  const received = [];
  button.addEventListener('keydown', (e) => received.push(e.key));
  const press = (key) => button.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
  const read = (key, extra) => gameKey({ key, target: button, ...extra });

  for (const key of [' ', 'Enter', 'Tab', 'G', 'ArrowLeft', 'ArrowRight', ...'+-=123456789aprhlmnfik']) {
    assert.equal(read(key), null, key);
    assert.ok(press(key));
    assert.deepEqual(received.splice(0), [key]);
  }
  assert.equal(read('Escape'), 'escape');
  assert.equal(read('?'), '?');
  modal = false;
  assert.equal(read('G'), 'g');
  assert.equal(read(' '), ' ');
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) assert.equal(read('G', { [mod]: true }), null);
  assert.equal(read('g', { target: { tagName: 'INPUT' } }), null);
  press(' ');
  press('g');
  assert.deepEqual(received, ['g', ' ']);
});
