'use strict';
// التحديث: بيقرا ملف واحد عام من GitHub، ومابيبعتش أي بيانات
const { app, net } = require('electron');
const fs = require('original-fs'), path = require('node:path'), crypto = require('node:crypto');
const BASE = (process.env.FEKRA_DATA && process.env.FEKRA_UPDATE_URL) || 'https://raw.githubusercontent.com/mahmoudadobe00-spec/fekra-studio-updates/main';
const get = async (name, ms) => {
  const r = await net.fetch(`${BASE}/${name}`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer());
};
module.exports = ({ version, AppError, log }) => {
  const boot = global.fekraBoot; let found = null, busy = null;
  const check = async () => {
    if (!boot) return null; let j;
    try { j = JSON.parse((await get('latest.json', 15000)).toString('utf8')); } catch (e) { log(`update check ${e.message}`); throw new AppError('ماقدرتش أوصل لصفحة التحديثات. اتأكد إن النت شغال وجرب تاني.', 'UPDATE'); }
    const ok = /^\d+\.\d+\.\d+$/.test(j.version) && /^[0-9a-f]{64}$/.test(j.sha256) && j.size > 0 && j.size < 30e6;
    found = ok && boot.newer(j.version, version) ? { version: j.version, sha256: j.sha256, size: j.size, notes: (Array.isArray(j.notes) ? j.notes : []).slice(0, 12).map((x) => String(x).slice(0, 200)), full: String(j.electron) !== process.versions.electron.split('.')[0] } : null;
    return found;
  };
  const same = () => { const s = boot && boot.read(); return found && s && s.version === found.version && s.sha256 === found.sha256 ? s : null; };
  const ready = () => { const s = same(); return Boolean(s && !s.tries && fs.existsSync(path.join(boot.dir, `fekra-studio-${s.version}.asar`))); };
  const install = async () => {
    const u = found; if (!u) throw new AppError('مفيش تحديث جديد'); if (ready()) return; if (u.full) throw new AppError('التحديث ده محتاج تنزّل ملف التثبيت الكامل.');
    const name = `fekra-studio-${u.version}.asar`; let buf;
    try { buf = await get(name, 180000); } catch (e) { log(`update get ${e.message}`); throw new AppError('التحديث مانزلش. اتأكد إن النت شغال وجرب تاني. البرنامج شغال زي ما هو.', 'UPDATE'); }
    if (buf.length !== u.size || crypto.createHash('sha256').update(buf).digest('hex') !== u.sha256) throw new AppError('ملف التحديث نزل ناقص. جرب تاني كمان شوية. البرنامج شغال زي ما هو.', 'UPDATE');
    fs.mkdirSync(boot.dir, { recursive: true }); const f = path.join(boot.dir, name), t = f + '.tmp', fd = fs.openSync(t, 'w');
    try { fs.writeFileSync(fd, buf); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.rmSync(f, { force: true }); fs.renameSync(t, f); boot.write({ version: u.version, sha256: u.sha256, tries: 0, from: version });
  };
  // أول ما الشاشة تفتح سليمة، بنثبّت إن النسخة دي شغالة ونمسح القديم
  const confirm = () => {
    if (!boot) return null; const s = boot.read(); if (!s || s.version !== version || !s.tries) return null; const from = s.from; boot.write({ version, sha256: s.sha256, tries: 0 });
    for (const x of fs.readdirSync(boot.dir)) if (/^fekra-studio-.*\.asar(\.tmp)?$/.test(x) && x !== `fekra-studio-${version}.asar`) try { fs.rmSync(path.join(boot.dir, x)); } catch {}
    return from || null;
  };
  // تلقائي: بينزل في الخلفية ويشتغل مع أول فتحة جاية. نسخة جرّبناها وماشتغلتش مابتنزلش تاني لوحدها
  const auto = async (backup) => { await check(); if (!found || found.full || ready() || same()?.tries) return; if (backup()) await run(); };
  const run = () => (busy ||= install().finally(() => { busy = null; }));
  return { check, confirm, auto, found: () => found && { ...found, ready: ready() }, install: run };
};
