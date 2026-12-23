'use strict';
// بيشغّل أحدث نسخة سليمة: اللي نزلت من التحديث لو أجدد، وإلا اللي متثبتة. ملفات التثبيت نفسها مابتتغيرش، فلو تحديث طلع بايظ بنرجع لها لوحدنا.
const { app } = require('electron');
const fs = require('original-fs'), path = require('node:path'), crypto = require('node:crypto');
if (process.env.FEKRA_DATA) app.setPath('userData', process.env.FEKRA_DATA); // للاختبارات بس
if (!app.requestSingleInstanceLock()) app.quit();
else {
  const dir = path.join(app.getPath('userData'), 'update'), stateFile = path.join(dir, 'state.json');
  const read = () => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return null; } };
  const write = (s) => { fs.mkdirSync(dir, { recursive: true }); const t = stateFile + '.tmp', fd = fs.openSync(t, 'w'); try { fs.writeFileSync(fd, JSON.stringify(s)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(t, stateFile); };
  const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const own = require('./package.json').version; let s = read(), root = __dirname;
  try {
    if (s && newer(s.version, own) && (s.tries || 0) < 2) {
      const f = path.join(dir, `fekra-studio-${s.version}.asar`);
      if (sha(f) === s.sha256) { root = f; write({ ...s, tries: (s.tries || 0) + 1 }); }
    }
  } catch { root = __dirname; }
  global.fekraBoot = { dir, read, write, newer, sha, own };
  try { require(path.join(root, 'main.js')); } catch (e) {
    if (root === __dirname) throw e;
    try { fs.appendFileSync(path.join(app.getPath('userData'), 'errors.log'), `${new Date().toISOString()} update ${s.version} ${e.stack}\n`); } catch {}
    write({ ...s, tries: 9 }); app.relaunch(); app.exit(0);
  }
}
