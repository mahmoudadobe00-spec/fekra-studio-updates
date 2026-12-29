'use strict';
// التليفون: البرنامج بياخد التسجيلات المتشفرة من الصندوق الأونلاين، ينفذها، ويرجّع ملخص متشفر. المفتاح مابيطلعش من الجهاز غير للتليفون وقت الربط
const fs = require('node:fs'), crypto = require('node:crypto');
const sha = (s, enc) => crypto.createHash('sha256').update(s).digest(enc);
const seal = (key, o) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); return Buffer.concat([iv, c.update(JSON.stringify(o), 'utf8'), c.final(), c.getAuthTag()]).toString('base64'); };
const unseal = (key, s) => { const b = Buffer.from(s, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(-16)); return JSON.parse(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8')); };
module.exports = ({ file, url, store, fetch, log, AppError, lock }) => {
  let cfg = null, last = null, error = null, busy = null, sent = null, got = 0;
  // المفتاح متشفر على الهارد بحساب ويندوز نفسه
  const save = (c) => { const t = `${file}.tmp`; fs.rmSync(t, { force: true }); fs.writeFileSync(t, JSON.stringify({ sealed: lock.encryptString(c.secret).toString('base64') }), { mode: 0o600, flag: 'wx' }); fs.renameSync(t, file); };
  if (fs.existsSync(file)) try { const x = JSON.parse(fs.readFileSync(file, 'utf8')); cfg = { secret: x.sealed ? lock.decryptString(Buffer.from(x.sealed, 'base64')) : x.secret }; if (!x.sealed) save(cfg); } catch (e) { log(`remote key ${e.message}`); }
  const post = async (body, secret = cfg.secret) => {
    const r = await fetch(`${url}/api`, { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'content-type': 'application/json', authorization: `Bearer ${sha(`tok:${secret}`, 'hex')}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => null); if (!r.ok || !j) throw Object.assign(new Error(`HTTP ${r.status} ${j?.error || ''}`), { why: j?.error }); return j;
  };
  const once = async () => {
    const key = sha(`key:${cfg.secret}`); let more = true;
    while (more && cfg) {
      const { ops, v } = await post({ do: 'take' }), list = []; more = ops.length === 25;
      for (const o of ops) try { const x = unseal(key, o.c); if (x.id !== o.id) throw 0; list.push(x); } catch { log(`remote ${o.id} مرفوض`); } // الرقم اللي جوه التشفير هو المعتمد، عشان تسجيل قديم مايتعادش برقم جديد
      list.sort((a, b) => a.at - b.at || a.n - b.n);
      for (const o of list) try { store().remote.apply(o); got++; } catch (e) { log(`remote ${o.type} ${e.stack}`); }
      const mark = `${store().remote.changes()}|${cfg.secret}`, fresh = sent !== mark || !v; // الملخص بيتبعت لما حاجة تتغير بس
      if (ops.length || fresh) { const snap = store().remote.snapshot(); await post({ do: 'done', ids: ops.map((o) => o.id), snap: seal(key, { ...snap, at: Date.now() }) }); sent = mark; }
    }
    last = Date.now(); error = null;
  };
  const sync = () => (cfg && store() ? (busy ||= once().catch((e) => { const again = error; error = e.why === 'auth' || e.why === 'free' ? 'الربط اتلغى. اربط التليفون من جديد.' : 'مفيش نت، أو الصفحة مش بترد. هنجرب تاني لوحدنا.'; if (!again && !/fetch|net::|abort|timeout/i.test(e.message)) log(`remote ${e.message}`); }).finally(() => { busy = null; })) : Promise.resolve());
  const state = () => ({ paired: !!cfg, last, error, got });
  const link = async () => {
    const code = crypto.randomBytes(32).toString('hex');
    try {
      if (!cfg) { const secret = crypto.randomBytes(32).toString('hex'); await post({ do: 'claim' }, secret); cfg = { secret }; save(cfg); } else await post({ do: 'claim' });
      await post({ do: 'offer', id: sha(`id:${code}`, 'hex'), c: seal(sha(`key:${code}`), { s: cfg.secret }) });
    } catch (e) { throw new AppError(e.why === 'auth' ? 'الصفحة مربوطة بكمبيوتر تاني. الغي الربط من هناك الأول.' : 'ماقدرتش أوصل للصفحة. اتأكد إن النت شغال وجرب تاني.', 'REMOTE'); }
    await sync(); const href = `${url}/#${code}`, q = require('./vendor/qrcode.js')(0, 'M'); q.addData(href); q.make();
    return { href, svg: q.createSvgTag({ cellSize: 5, margin: 4, scalable: true }) };
  };
  // إلغاء الربط بيمسح كل حاجة من النت. اللي وصل قبلها بيتسجل الأول
  const unlink = async () => {
    if (!cfg) return; await sync();
    try { await post({ do: 'drop' }); } catch (e) { if (!['auth', 'free'].includes(e.why)) throw new AppError('لازم النت يكون شغال عشان الربط يتلغي. جرب تاني.', 'REMOTE'); }
    cfg = null; sent = last = error = null; fs.rmSync(file, { force: true });
  };
  return { sync, state, link, unlink };
};
