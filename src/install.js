// Instal·lació a l'iPad: desa el programa i els paquets de mapes, i avisa quan n'hi ha una versió nova.
import { HOME } from './device.js';
const $ = id => document.getElementById(id), GB = b => (b / 1e9).toLocaleString('ca-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 }), info = () => fetch('/app.json', { signal: AbortSignal.timeout(6000), cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
const mapsDir = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('mapes', { create: true });
const local = async () => { try { return JSON.parse(await (await (await (await mapsDir()).getFileHandle('actual.json')).getFile()).text()); } catch { return null; } };
const version = async () => { const m = await (await caches.open('meta')).match('/versio'); return m ? m.text() : null; };
const tell = () => new Promise(ok => { const c = new MessageChannel(), sw = navigator.serviceWorker.controller; if (!sw) return ok(); c.port1.onmessage = ok; sw.postMessage('recarrega', [c.port2]); setTimeout(ok, 1500); });
async function write(dir, name, body) { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); try { await w.write(body); await w.close(); } catch (e) { await w.abort?.().catch(() => { }); throw e; } }
const hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('');

async function saveProgram(a) {
  const c = await caches.open('programa-' + a.version); let i = 0; // «nou» fa que el service worker no hi torni la còpia vella
  await Promise.all(Array.from({ length: 6 }, async () => { while (i < a.files.length) { const f = a.files[i++], r = await fetch(`${f}?nou=${a.version}`, { cache: 'no-store' }); if (!r.ok) throw new Error('No s’ha pogut baixar ' + f); await c.put(f, r); } }));
  await (await caches.open('meta')).put('/versio', new Response(a.version));
  for (const k of await caches.keys()) if (k.startsWith('programa-') && k !== 'programa-' + a.version) await caches.delete(k);
}
// Baixa els paquets que falten. Si es talla, els que ja són sencers no es tornen a baixar.
async function saveMaps(onStep) {
  const P = await (await fetch('/pack/pack.json', { cache: 'no-store' })).json(), dir = await mapsDir(), all = [P.index, ...P.packs], todo = []; let done = 0;
  for (const p of all) { const s = await dir.getFileHandle(p.f).then(h => h.getFile()).then(f => f.size).catch(() => -1); if (s === p.size) done += p.size; else todo.push(p); }
  const need = P.size - done, est = await navigator.storage.estimate?.().catch(() => null); if (est?.quota && est.quota - est.usage < need * 1.05) throw new Error(`Falta espai: calen ${GB(need)} GB i el Safari en deixa fer servir ${GB(Math.max(0, est.quota - est.usage))}.`);
  const t0 = performance.now(), base = done; let stop = null; const step = () => onStep(done, P.size, (performance.now() - t0) / 1000, done - base); step();
  const one = async p => {
    for (let k = 0; ; k++) {
      let got = 0;
      try {
        const r = await fetch('/pack/' + p.f, { cache: 'no-store' }); if (!r.ok) throw new Error('resposta ' + r.status); const rd = r.body.getReader(), parts = [];
        for (;;) { let id; const q = await Promise.race([rd.read(), new Promise((_, no) => { id = setTimeout(() => no(new Error('sense resposta')), 20000); })]).finally(() => clearTimeout(id)); if (q.done) break; parts.push(q.value); got += q.value.length; done += q.value.length; step(); }
        const b = await new Blob(parts).arrayBuffer(); if (hex(await crypto.subtle.digest('SHA-256', b)) !== p.hash) throw new Error('paquet malmès'); return await write(dir, p.f, b);
      } catch (e) { done -= got; if (e.name === 'QuotaExceededError') throw new Error('L’iPad s’ha quedat sense espai.'); if (k >= 3) throw e; await new Promise(q => setTimeout(q, 1500 * 2 ** k)); }
    }
  };
  await Promise.all([0, 1].map(async () => { while (todo.length && !stop) await one(todo.shift()).catch(e => { stop = e; }); })); if (stop) throw stop;
  await write(dir, 'actual.json', JSON.stringify(P)); const keep = new Set(['actual.json', ...all.map(p => p.f)]); const old = []; for await (const n of dir.keys()) if (!keep.has(n)) old.push(n); for (const n of old) await dir.removeEntry(n).catch(() => { });
}
async function download(a) {
  const go = $('instgo'), msg = $('instmsg'), bar = $('instbar'); go.disabled = true; $('instskip').hidden = true; $('instprog').hidden = false; let lock = null; const wake = async () => { lock = await navigator.wakeLock?.request('screen').catch(() => null); }; wake(); const vis = () => { if (!document.hidden) wake(); }; document.addEventListener('visibilitychange', vis);
  try {
    navigator.storage.persist?.().catch(() => { }); msg.textContent = 'Desant el programa…'; await saveProgram(a); let t = 0;
    await saveMaps((d, n, s, g) => { const now = performance.now(); if (now - t < 200 && d < n) return; t = now; bar.style.width = `${d / n * 100}%`; const left = g > 5e6 ? (n - d) / (g / s) : 0; msg.textContent = `${GB(d)} de ${GB(n)} GB${left > 90 ? ` · falten uns ${Math.round(left / 60)} min` : left ? ' · falta poc' : ''}. Deixa la pantalla encesa i l’app oberta.`; });
    await tell(); msg.textContent = 'Tot a punt.'; location.reload(); await new Promise(() => { });
  } catch (e) { console.warn('descàrrega', e); msg.textContent = `${/^(Falta|L’iPad|No s’ha)/.test(e.message) ? e.message : 'S’ha tallat la connexió amb el Mac.'} El que ja s’ha baixat es conserva.`; go.disabled = false; go.textContent = 'Continuar la descàrrega'; }
  finally { document.removeEventListener('visibilitychange', vis); lock?.release().catch(() => { }); }
}
const panel = (text, btn) => { $('load').classList.add('off'); $('inst').hidden = false; $('instmsg').textContent = text; $('instgo').hidden = !btn; $('instgo').textContent = btn || ''; };
export async function ready() {
  if (!navigator.serviceWorker || !navigator.storage?.getDirectory) return; // sense connexió xifrada no es pot desar res: es juga amb els mapes del Mac
  await navigator.serviceWorker.register('/sw.js').catch(e => console.warn('service worker', e));
  const [have, ver] = await Promise.all([local(), version()]);
  if (have && ver) {
    if (!navigator.serviceWorker.controller) await Promise.race([new Promise(ok => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })), new Promise(ok => setTimeout(ok, 4000))]);
    info().then(a => { if (!a || (a.version === ver && (!a.pack || a.pack.id === have.index.hash.slice(0, 12)))) return; const b = $('update'); b.hidden = false; b.onclick = () => { $('menu').hidden = true; panel('Hi ha una versió nova al Mac.', 'Actualitzar'); $('instgo').onclick = () => download(a); $('instskip').hidden = false; $('instskip').textContent = 'Ara no'; $('instskip').onclick = () => { $('inst').hidden = true; $('menu').hidden = false; }; }; });
    return;
  }
  const a = await info(); if (!a?.pack) return;
  await new Promise(ok => {
    $('instskip').hidden = false; $('instskip').onclick = () => { $('inst').hidden = true; $('load').classList.remove('off'); ok(); };
    if (!HOME) { panel('Per tenir-lo a l’iPad: toca el botó Compartir del Safari, tria «Afegir a la pantalla d’inici» i obre’l des de la icona nova. La descàrrega es fa allà.', ''); return; }
    panel(`Baixa els mapes a l’iPad (${GB(a.pack.size)} GB) i podràs jugar sense el Mac ni internet. Fes-ho amb una bona wifi.`, 'Descarregar-ho tot'); $('instgo').onclick = () => download(a);
  });
}
