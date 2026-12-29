'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, session, Notification, Tray, safeStorage, clipboard, net } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const core = require('./core'), VERSION = require('./package.json').version;

if (process.env.FEKRA_DATA) app.setPath('userData', process.env.FEKRA_DATA); // للاختبارات بس
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.commandLine.appendSwitch('lang', 'en-GB'); app.commandLine.appendSwitch('disable-component-update'); // التاريخ يوم/شهر/سنة
  let win, store, tray, quitting = false, user = null, lastBackup = { ok: null };
  const dataDir = () => path.join(app.getPath('userData'), 'data');
  const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
  const cfg = () => { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { return {}; } };
  const backupDir = () => cfg().backupDir || (process.env.FEKRA_DATA ? path.join(process.env.FEKRA_DATA, 'backup') : path.join(app.getPath('documents'), 'Fekra Studio Backup'));
  const doBackup = () => {
    try { const file = store.backup(backupDir()); lastBackup = { ok: true, at: core.stamp(new Date()), file }; } catch (e) { lastBackup = { ok: false, error: e.message }; }
    return { ...lastBackup, dir: backupDir() };
  };
  const icon = path.join(__dirname, 'build', 'icon.png');
  const show = () => { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); tray?.destroy(); tray = null; };
  const hoursAr = (n) => (n === 1 ? 'ساعة' : n === 2 ? 'ساعتين' : n <= 10 ? `${n} ساعات` : `${n} ساعة`);
  const notes = new Set(); // من غيرها الإشعار ممكن يتمسح من الذاكرة قبل ما يتداس عليه
  const tick = () => {
    if (!store) return;
    try {
      for (const x of store.tick()) {
        const n = new Notification(x.reminder ? { title: x.again ? `لسه مستني ردك: ${x.title}` : `تذكير: ${x.title}`, body: `${x.client ? `${x.client}. ` : ''}افتح البرنامج واختار تأكيد أو ترحيل أو إلغاء.`, icon, timeoutType: 'never' } : { title: `الوقت لسه مفتوح لـ ${x.client}`, body: `عدّى ${hoursAr(x.hours)}. لو التصوير خلص، افتح البرنامج واقفل الوقت.`, icon, timeoutType: 'never' });
        notes.add(n); n.on('click', () => { show(); notes.delete(n); }); n.on('close', () => notes.delete(n)); n.show(); if (win && !win.isFocused()) win.flashFrame(true);
      }
    } catch (e) { try { fs.appendFileSync(path.join(app.getPath('userData'), 'errors.log'), `${new Date().toISOString()} tick ${e.stack}\n`); } catch {} }
  };
  const onClose = (e) => {
    if (quitting || !store) return; const t = store.call('timer.list').find((x) => x.status === 'open'), nr = store.call('rem.next'), rem = nr && new Date(nr.at.replace(' ', 'T')) - Date.now() < 864e5 ? nr : null; if (!t && !rem) return; e.preventDefault();
    const r = dialog.showMessageBoxSync(win, { type: 'question', title: 'Fekra Studio', message: t ? `في وقت مفتوح لـ ${t.client}` : `عندك تذكير: ${rem.title}`, detail: t ? `لو البرنامج فضل شغال في الخلفية هيفكرك كل ساعة. لو قفلته، الوقت هيفضل محسوب بس من غير تذكير.${rem ? `\nوكمان عندك تذكير: ${rem.title}` : ''}` : 'البرنامج لازم يفضل شغال في الخلفية عشان ينبّهك في الميعاد. لو قفلته، التذكير هيظهرلك أول ما تفتحه تاني.', buttons: ['خليه في الخلفية', 'اقفل البرنامج', 'رجوع'], defaultId: 0, cancelId: 2, noLink: true });
    if (r === 1) { quitting = true; app.quit(); }
    if (r === 0) { win.hide(); tray = new Tray(process.platform === 'win32' ? path.join(__dirname, 'build', 'icon.ico') : icon); tray.setToolTip(t ? `Fekra Studio: وقت مفتوح لـ ${t.client}` : `Fekra Studio: ${rem.title}`.slice(0, 120)); tray.on('click', show); tray.setContextMenu(Menu.buildFromTemplate([{ label: 'افتح البرنامج', click: show }, { label: 'اقفل البرنامج', click: () => { quitting = true; app.quit(); } }])); }
  };
  const up = require('./update')({ version: VERSION, AppError: core.AppError, log: (t) => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'errors.log'), `${new Date().toISOString()} ${t}\n`); } catch {} } });
  const REMOTE = (process.env.FEKRA_DATA && process.env.FEKRA_REMOTE_URL) || 'https://fekra-studio.fekra-center-edu.workers.dev';
  let remote; // بيبدأ بعد ما ويندوز يجهّز التشفير
  const startRemote = () => { remote = require('./remote')({ file: path.join(app.getPath('userData'), 'remote.json'), url: REMOTE, store: () => store, lock: safeStorage, fetch: (...a) => net.fetch(...a), AppError: core.AppError, log: (t) => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'errors.log'), `${new Date().toISOString()} ${t}\n`); } catch {} } }); };
  const native = {
    remoteState: () => remote.state(), remoteLink: () => remote.link(), remoteUnlink: async () => { await remote.unlink(); store.log('settings', 'ربط التليفون اتلغى'); }, remoteSync: async () => { await remote.sync(); return remote.state(); },
    updateCheck: async () => { await up.check(); return up.found(); },
    updateAuto: async () => { await up.auto(() => doBackup().ok !== false); return up.found(); },
    updateInstall: async () => { await up.install(); if (doBackup().ok === false) throw new core.AppError('التحديث نزل، بس النسخة الاحتياطية ماكملتش. راجع مكان النسخ من الإعدادات وجرب تاني.'); quitting = true; app.relaunch(); app.quit(); },
    info: () => ({ version: VERSION, update: up.found(), dataDir: dataDir(), backupDir: backupDir(), lastBackup }),
    backup: () => doBackup(),
    openBackupDir: () => { fs.mkdirSync(backupDir(), { recursive: true }); return shell.openPath(backupDir()); },
    pickBackupDir: async () => {
      const r = await dialog.showOpenDialog(win, { title: 'اختار مكان النسخ الاحتياطي', properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled) return null; fs.writeFileSync(cfgFile(), JSON.stringify({ ...cfg(), backupDir: r.filePaths[0] })); return doBackup();
    },
    restore: async () => {
      const r = await dialog.showOpenDialog(win, { title: 'اختار ملف النسخة الاحتياطية', defaultPath: backupDir(), filters: [{ name: 'Fekra Studio', extensions: ['db'] }], properties: ['openFile'] });
      if (r.canceled) return null; const src = r.filePaths[0];
      if (!core.checkBackup(src)) throw new core.AppError('الملف ده مش نسخة احتياطية سليمة. بياناتك الحالية زي ما هي.');
      const safe = path.join(app.getPath('userData'), 'before-restore', core.stamp(new Date()).replace(/[: ]/g, '-')); store.backup(safe); // نسخة من الحالي قبل أي استبدال
      const tmp = store.file + '.new'; fs.copyFileSync(src, tmp); const users = store.auth.dump(); store.close();
      try { for (const x of ['-wal', '-shm']) fs.rmSync(store.file + x, { force: true }); fs.renameSync(tmp, store.file);
        const rec = path.join(path.dirname(src), 'receipts'); if (fs.existsSync(rec)) for (const f of fs.readdirSync(rec)) { const t = path.join(store.dir, 'receipts', f); if (!fs.existsSync(t)) fs.copyFileSync(path.join(rec, f), t); }
      } finally { store = core.open({ dir: dataDir() }); store.auth.load(users); }
      store.log('settings', `رجوع لنسخة احتياطية: ${path.basename(src)}`); return { safe };
    },
    // صورة منسوخة من واتساب أو سكرين شوت، أو ملف منسوخ من ويندوز
    pasteReceipt: async () => {
      const items = await clipboard.read(), get = async (t) => { for (const x of items) if (x.types.includes(t)) return x.getType(t); return null; };
      if (process.platform === 'win32') { // ملف منسوخ: بنقرا الملف الأصلي بدل صورته
        let f = ''; try { const n = 'electron application/osclipboard;format="FileNameW"'; if (await clipboard.has(n)) for (const x of items) { const t = x.types.find((y) => y.includes('FileNameW')); if (t) f = Buffer.from(await (await x.getType(t)).arrayBuffer()).toString('utf16le').split('\0')[0]; } } catch {}
        const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf' }[path.extname(f).toLowerCase()];
        if (type) try { if (fs.statSync(f).size <= 15 * 1024 * 1024) return { type, bytes: new Uint8Array(fs.readFileSync(f)) }; } catch {}
      }
      for (const t of ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/gif']) { const x = await get(t); if (x) return { type: t, bytes: new Uint8Array(await x.arrayBuffer()) }; }
      throw new core.AppError('مفيش صورة منسوخة. انسخ صورة الوصل الأول، وبعدين الصقها.');
    },
    openReceipt: async ({ name }) => { const e = await shell.openPath(store.call('receipt.path', { name })); if (e) throw new core.AppError('ماقدرتش أفتح ملف الوصل'); },
    pdf: async ({ name, title }) => {
      const file = process.env.FEKRA_DATA ? path.join(process.env.FEKRA_DATA, 'out.pdf') : (await dialog.showSaveDialog(win, { title: title || 'حفظ كشف الحساب', defaultPath: path.join(app.getPath('documents'), `${String(name).replace(/[\\/:*?"<>|]/g, '-')}.pdf`), filters: [{ name: 'PDF', extensions: ['pdf'] }] })).filePath;
      if (!file) return null; win.setBackgroundColor('#FFFFFF'); // خلفية النافذة بتظهر في هوامش الصفحة
      try { fs.writeFileSync(file, await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true })); } finally { win.setBackgroundColor('#F3F5F9'); }
      if (!process.env.FEKRA_DATA) shell.openPath(file); return { file };
    },
    csv: async ({ name, rows }) => {
      const r = await dialog.showSaveDialog(win, { title: 'حفظ ملف Excel', defaultPath: path.join(app.getPath('documents'), `${String(name).replace(/[\\/:*?"<>|]/g, '-')}.csv`), filters: [{ name: 'CSV', extensions: ['csv'] }] });
      if (!r.filePath) return null;
      const cell = (v) => { let s = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
      fs.writeFileSync(r.filePath, '\ufeff' + rows.map((x) => x.map(cell).join(',')).join('\r\n')); return { file: r.filePath };
    },
  };
  // الدخول بيفضل محفوظ 7 أيام. الملف متشفر بحساب ويندوز نفسه، وبره النسخ الاحتياطي، ومفيهوش كلمة السر
  const KEEP = 7 * 864e5, keepFile = () => path.join(app.getPath('userData'), 'session.bin');
  const forget = () => { user = null; try { fs.rmSync(keepFile(), { force: true }); } catch {} };
  const remember = (exp) => {
    user = { ...user, exp };
    try {
      if (!safeStorage.isEncryptionAvailable()) return; const tmp = keepFile() + '.tmp', fd = fs.openSync(tmp, 'w');
      try { fs.writeFileSync(fd, safeStorage.encryptString(JSON.stringify({ ...store.auth.mark(user.id), exp }))); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } // يثبت على الهارد حتى لو الكهربا قطعت
      fs.renameSync(tmp, keepFile());
    } catch (e) { try { fs.appendFileSync(path.join(app.getPath('userData'), 'errors.log'), `${new Date().toISOString()} session ${e.stack}\n`); } catch {} }
  };
  const live = (exp) => exp > Date.now() && exp <= Date.now() + KEEP;
  const resume = () => {
    if (!fs.existsSync(keepFile())) return;
    try { const x = JSON.parse(safeStorage.decryptString(fs.readFileSync(keepFile()))), u = store.auth.mark(x.id); if (u && u.mark === x.mark && live(x.exp)) { user = { id: u.id, name: u.name, exp: x.exp }; return; } } catch {}
    forget();
  };
  const auth = {
    state: () => { const from = up.confirm(); if (from) store.log('settings', `البرنامج اتحدّث من نسخة ${from} لنسخة ${VERSION}`); if (user && !live(user.exp)) { store.log('login', `عدّى 7 أيام على دخول ${user.name}، ولازم يدخل تاني`); forget(); } const s = store.call('settings.get'); return { user: user?.name || null, studio_name: s.studio_name, logo: s.logo }; },
    login: (a) => { user = store.auth.login(a); remember(Date.now() + KEEP); return { user: user.name }; },
    logout: () => { if (user) store.log('login', `${user.name} سجّل خروج`); forget(); },
    change: (a) => { if (!user) throw new core.AppError('سجّل دخول الأول', 'AUTH'); store.auth.change(user.id, a); remember(user.exp); },
  };
  ipcMain.handle('call', async (e, method, args) => {
    if (e.senderFrame !== win?.webContents.mainFrame) return { error: 'غير مسموح' };
    try {
      const m = String(method);
      if (m.startsWith('auth.')) { const f = m.slice(5); if (!Object.hasOwn(auth, f)) throw new core.AppError('أمر غير معروف'); return { data: auth[f](args || {}) }; }
      if (!user) throw new core.AppError('سجّل دخول الأول', 'AUTH'); // مفيش أي بيانات بتطلع قبل الدخول
      if (m.startsWith('native.')) { const f = m.slice(7); if (!Object.hasOwn(native, f)) throw new core.AppError('أمر غير معروف'); return { data: await native[f](args || {}) }; }
      return { data: store.call(m, args) };
    } catch (x) {
      if (x instanceof core.AppError) return { error: x.message, code: x.code, info: x.data };
      try { fs.appendFileSync(path.join(app.getPath('userData'), 'errors.log'), `${new Date().toISOString()} ${method} ${x.stack}\n`); } catch {}
      return { error: 'حصل خطأ والعملية ماتسجلتش. جرب تاني، ولو اتكرر ابعت ملف errors.log.', code: 'INTERNAL' };
    }
  });
  // الأيقونة باسم ملف جديد (fekra.ico) عشان ويندوز بيفضل عارض القديمة طول ما الاسم هو هو، وبنوجّه لها اختصارات البرنامج بس
  const APP_ID = 'FekraStudio.App';
  const winIcon = () => {
    app.setAppUserModelId(APP_ID); const from = path.join(__dirname, 'build', 'icon.ico'); if (!app.isPackaged) return from;
    const to = path.join(path.dirname(process.execPath), 'fekra.ico'); let changed = false;
    try { const b = fs.readFileSync(from); if (!fs.existsSync(to) || !b.equals(fs.readFileSync(to))) { fs.writeFileSync(to, b); changed = true; } } catch { return null; }
    const ms = path.join(app.getPath('appData'), 'Microsoft'), pins = path.join(ms, 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar'); const links = [path.join(ms, 'Windows', 'Start Menu', 'Programs', 'Fekra Studio.lnk'), path.join(app.getPath('desktop'), 'Fekra Studio.lnk')];
    try { for (const x of fs.readdirSync(pins)) if (/\.lnk$/i.test(x)) links.push(path.join(pins, x)); } catch {}
    for (const l of links) try {
      const o = shell.readShortcutLink(l); if (path.resolve(o.target).toLowerCase() !== process.execPath.toLowerCase() || (o.icon === to && o.appUserModelId === APP_ID)) continue;
      shell.writeShortcutLink(l, 'update', { target: process.execPath, icon: to, iconIndex: 0, appUserModelId: APP_ID }); changed = true;
    } catch {}
    if (changed) try { require('child_process').execFile('ie4uinit.exe', ['-show'], () => {}).on('error', () => {}); } catch {}
    return to;
  };
  app.on('second-instance', show); app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setSpellCheckerEnabled(false); // البرنامج محلي ومابيكلمش النت
    session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(p === 'clipboard-sanitized-write'));
    try { store = core.open({ dir: dataDir() }); } catch (e) { dialog.showErrorBox('Fekra Studio', `ماقدرتش أفتح قاعدة البيانات.\n${store ? '' : dataDir()}\n${e.message}`); return app.exit(1); }
    if (process.env.FEKRA_DATA && process.platform === 'linux') safeStorage.setUsePlainTextEncryption(true); // للاختبارات بس
    resume(); doBackup(); setInterval(doBackup, 4 * 3600e3); startRemote(); remote.sync(); setInterval(remote.sync, process.env.FEKRA_DATA ? 2000 : 20000);
    const ico = process.platform === 'win32' && winIcon();
    win = new BrowserWindow({ width: 1360, height: 860, minWidth: 1040, minHeight: 640, show: false, backgroundColor: '#F2F6F6', title: 'Fekra Studio', icon: ico || path.join(__dirname, 'build', 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
    if (ico && app.isPackaged) try { win.setAppDetails({ appId: APP_ID, appIconPath: ico, appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'Fekra Studio' }); } catch {} // أيقونة شريط المهام، حتى لو البرنامج متثبت فيه
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.on('close', onClose); win.on('query-session-end', () => { quitting = true; }); win.on('session-end', () => { quitting = true; }); tick(); setInterval(tick, process.env.FEKRA_DATA ? 1000 : 20000);
    win.once('ready-to-show', () => { if (!process.env.FEKRA_DATA) win.maximize(); win.show(); });
    win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { if (store) { doBackup(); store.close(); store = null; } });
}
