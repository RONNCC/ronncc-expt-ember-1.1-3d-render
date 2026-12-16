// Pages-only add-on for living.html (injected by site/build.mjs into the deployed copy, source file untouched):
// a shot dropdown in the free-cam bar. player.js reads ?shot= once at load, so switching reloads with the new param.
const bar = document.getElementById('free');
const params = new URLSearchParams(location.search);
if (bar && params.get('free') === '1') {
  const sel = document.createElement('select');
  sel.title = 'Camera shot';
  sel.style.cssText = 'background:#1c262b;color:#cfe0e6;border:1px solid #41555e;font:12px monospace;padding:2px';
  sel.add(new Option('free camera', ''));
  for (const name of await fetch('./shots/index.json').then((r) => r.json())) sel.add(new Option(name, name));
  sel.value = params.get('shot') ?? '';
  sel.onchange = () => {
    if (sel.value) params.set('shot', sel.value); else params.delete('shot');
    params.delete('t'); // a shot starts at its own t0
    location.search = params.toString();
  };
  bar.prepend(sel);
}
