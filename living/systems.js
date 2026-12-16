// System registry: fixed step order; missing lane modules are skipped.
const ORDER = ['signals', 'traffic', 'ferry', 'props', 'pedestrians', 'weather'];

export async function loadSystems(dir = new URL('./actors/', import.meta.url)) {
  const out = [];
  for (const name of ORDER) {
    let mod;
    try { mod = await import(new URL(`${name}.js`, dir).href); }
    catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND' && e.message.includes(`${name}.js`)) continue; throw e; }
    const sys = mod.createSystem ? mod.createSystem() : (mod.system ?? (typeof mod.default === "function" ? mod.default() : mod.default));
    if (sys) out.push(sys);
  }
  return out;
}
