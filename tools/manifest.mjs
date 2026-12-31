// Llista de les rajoles que hi ha a data/: la fan servir el servidor i l'empaquetador de l'iPad.
import fs from 'node:fs/promises';
import path from 'node:path';

export async function manifest(ROOT) {
  const out = {};
  for (const [k, z] of [['dem', 11], ['dem', 12], ['img', 12], ['img', 13], ['bld', 13], ['bld', 14], ['bld', 15], ['bld', 16]]) {
    const list = [];
    const dir = path.join(ROOT, 'data', k, String(z));
    for (const x of await fs.readdir(dir).catch(() => [])) for (const f of await fs.readdir(path.join(dir, x)).catch(() => [])) if (/^\d+\.(png|jpg|bin)$/.test(f)) list.push(`${x}/${parseInt(f)}`);
    out[k + z] = list;
  }
  out.rally = []; for (const [k, d] of [['riudecanyes', ''], ['mussara', 'mussara']]) if (await fs.stat(path.join(ROOT, 'data/rally', d, 'stage.json')).catch(() => null)) out.rally.push(k);
  return out;
}
