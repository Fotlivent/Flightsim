// Baixa els edificis del Cadastre (INSPIRE) de les ciutats principals: planta i nombre
// de pisos reals. Les dades queden a data/cadastre i no es pugen al repositori.
// Font: Dirección General del Catastro.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'data/cadastre');
const TOWNS = ['08900-BARCELONA', '08100-L HOSPITALET DE LLOBREGAT', '08015-BADALONA', '08245-SANTA COLOMA DE GRAMENET', '08193-SANT ADRIA DE BESOS', '08072-CORNELLA DE LLOBREGAT', '08076-ESPLUGUES DE LLOBREGAT', '08219-SANT JUST DESVERN', '08168-EL PRAT DE LLOBREGAT', '17085-GIRONA', '43900-TARRAGONA', '25900-LLEIDA', '07040-PALMA'];
await fs.mkdir(DIR, { recursive: true });
for (const t of TOWNS) {
  const code = t.slice(0, 5), out = path.join(DIR, `A.ES.SDGC.BU.${code}.buildingpart.gml`);
  if (await fs.stat(out).catch(() => 0)) { console.log(t, 'ja hi és'); continue; }
  const zip = path.join(DIR, code + '.zip'), url = `https://www.catastro.hacienda.gob.es/INSPIRE/buildings/${code.slice(0, 2)}/${encodeURIComponent(t)}/A.ES.SDGC.BU.${code}.zip`;
  const r = await fetch(url, { signal: AbortSignal.timeout(600000) }); if (!r.ok) throw new Error(`${t}: ${r.status}`);
  await fs.writeFile(zip, Buffer.from(await r.arrayBuffer()));
  execFileSync('unzip', ['-o', '-q', '-j', zip, `A.ES.SDGC.BU.${code}.buildingpart.gml`, '-d', DIR]); await fs.rm(zip);
  console.log(t, ((await fs.stat(out)).size / 1e6).toFixed(0), 'MB');
}
