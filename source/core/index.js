'use strict';
// محرك Fekra Studio: قاعدة البيانات + كل قواعد الحساب. لا يعتمد على Electron حتى يمكن اختباره وحده.
// كل المبالغ مخزنة بالقرش (أعداد صحيحة)، وكل المدد بالدقايق، والتواريخ بتوقيت الجهاز.
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

class AppError extends Error {
  constructor(message, code = 'INVALID', data) { super(message); this.code = code; this.data = data; }
}
const fail = (m, c, d) => { throw new AppError(m, c, d); };

const METHODS = ['cash', 'instapay', 'vodafone'];
const METHOD_AR = { cash: 'كاش', instapay: 'إنستا باي', vodafone: 'فودافون كاش' };
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const B_STATUS = { booked: 'محجوز', done: 'تم', cancelled: 'ملغي', noshow: 'العميل ماجاش' };
const P_STATUS = { active: 'شغال', paused: 'متوقف', done: 'خلص', cancelled: 'ملغي' };
const T_STATUS = { todo: 'لسه', editing: 'في المنتاج', review: 'مراجعة العميل', delivered: 'اتسلّم' };

const p2 = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
const toDate = (s) => { const [d, t = '00:00:00'] = s.split(' '); const [y, m, a] = d.split('-').map(Number); const [h, i, x = 0] = t.split(':').map(Number); return new Date(y, m - 1, a, h, i, x); };
const dayName = (s) => DAYS[toDate(s.slice(0, 10)).getDay()];
const addDays = (date, n) => { const d = toDate(date); d.setDate(d.getDate() + n); return stamp(d).slice(0, 10); };
const egp = (p) => (p / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج';
const t12 = (s) => { const [h, m] = s.slice(11, 16).split(':').map(Number); return `${h % 12 || 12}:${p2(m)} ${h < 12 ? 'ص' : 'م'}`; };
const hrs = (m) => { const h = Math.floor(m / 60), r = m % 60, q = { 15: 'ربع', 30: 'نص' }[r]; if (r) return h ? `${hrs(h * 60)} و${q || `${r} دقيقة`}` : q ? `${q} ساعة` : `${r} دقيقة`; return h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h >= 3 && h <= 10 ? `${h} ساعات` : `${h} ساعة`; };

const str = (v, label, { req = false, max = 2000 } = {}) => {
  const s = v == null ? '' : String(v).trim();
  if (req && !s) fail(`اكتب ${label}`);
  if (s.length > max) fail(`${label} أطول من اللازم`);
  return s;
};
const int = (v, label, { min = 0, max = 1e12, nul = false } = {}) => {
  if (v === null || v === undefined || v === '') { if (nul) return null; fail(`اكتب ${label}`); }
  const n = Number(v);
  if (!Number.isFinite(n) || Math.round(n) !== n) fail(`${label} مش رقم مظبوط`);
  if (n < min) fail(min === 1 ? `${label} لازم يكون أكبر من صفر` : `${label} أقل من المسموح`);
  if (n > max) fail(`${label} أكبر من المسموح`);
  return n;
};
const oneOf = (v, list, label) => (list.includes(v) ? v : fail(`${label} مش معروف`));
const date = (v, label, nul = false) => {
  if (!v) { if (nul) return null; fail(`حدد ${label}`); }
  if (!/^\d{4}-\d\d-\d\d$/.test(v) || stamp(toDate(v)).slice(0, 10) !== v) fail(`${label} مش مظبوط`);
  return v;
};
const time = (v, label) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : fail(`حدد ${label}`));

const SCHEMA = `
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE clients(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE projects(id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES clients(id), name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', due_date TEXT, notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE services(id INTEGER PRIMARY KEY, category TEXT NOT NULL, name TEXT NOT NULL, unit TEXT NOT NULL, price INTEGER, is_from INTEGER NOT NULL DEFAULT 0, external INTEGER NOT NULL DEFAULT 0, delivers INTEGER NOT NULL DEFAULT 0, details TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE raw_profiles(id INTEGER PRIMARY KEY, name TEXT NOT NULL, pct INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE addons(id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL, per INTEGER NOT NULL DEFAULT 1, unit TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE plans(id INTEGER PRIMARY KEY, service_id INTEGER NOT NULL REFERENCES services(id), name TEXT NOT NULL, minutes INTEGER NOT NULL, price INTEGER, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE subs(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), plan_id INTEGER REFERENCES plans(id), service_id INTEGER NOT NULL REFERENCES services(id), name TEXT NOT NULL, minutes INTEGER NOT NULL, gift_minutes INTEGER NOT NULL DEFAULT 0, price INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL);
CREATE TABLE perks(id INTEGER PRIMARY KEY, sub_id INTEGER NOT NULL REFERENCES subs(id), title TEXT NOT NULL, qty INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE bookings(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), service_id INTEGER NOT NULL REFERENCES services(id), sub_id INTEGER REFERENCES subs(id), start_at TEXT NOT NULL, end_at TEXT NOT NULL, minutes INTEGER NOT NULL, unit_price INTEGER NOT NULL DEFAULT 0, qty INTEGER NOT NULL DEFAULT 1, profile_id INTEGER REFERENCES raw_profiles(id), pct INTEGER, external INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'booked', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE booking_addons(booking_id INTEGER NOT NULL REFERENCES bookings(id), addon_id INTEGER NOT NULL REFERENCES addons(id), qty INTEGER NOT NULL, price INTEGER NOT NULL, per INTEGER NOT NULL, PRIMARY KEY(booking_id,addon_id));
CREATE TABLE charges(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), booking_id INTEGER REFERENCES bookings(id), sub_id INTEGER REFERENCES subs(id), service_id INTEGER REFERENCES services(id), kind TEXT NOT NULL, title TEXT NOT NULL, qty REAL NOT NULL DEFAULT 1, unit_price INTEGER NOT NULL, amount INTEGER NOT NULL, void INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE payments(id INTEGER PRIMARY KEY, group_id TEXT NOT NULL, project_id INTEGER NOT NULL REFERENCES projects(id), sub_id INTEGER REFERENCES subs(id), amount INTEGER NOT NULL, method TEXT NOT NULL, receipt TEXT, note TEXT NOT NULL DEFAULT '', void INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE expenses(id INTEGER PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, amount INTEGER NOT NULL, method TEXT NOT NULL, project_id INTEGER REFERENCES projects(id), date TEXT NOT NULL, void INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE tasks(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), booking_id INTEGER REFERENCES bookings(id), charge_id INTEGER REFERENCES charges(id), title TEXT NOT NULL, due_date TEXT, status TEXT NOT NULL DEFAULT 'todo', created_at TEXT NOT NULL);
CREATE TABLE log(id INTEGER PRIMARY KEY, at TEXT NOT NULL, day TEXT NOT NULL, type TEXT NOT NULL, client_id INTEGER, project_id INTEGER, text TEXT NOT NULL);
CREATE INDEX i1 ON projects(client_id); CREATE INDEX i2 ON bookings(start_at); CREATE INDEX i3 ON bookings(project_id); CREATE INDEX i4 ON charges(project_id); CREATE INDEX i5 ON payments(project_id); CREATE INDEX i6 ON log(client_id); CREATE INDEX i7 ON bookings(sub_id); CREATE INDEX i8 ON payments(sub_id);
CREATE TRIGGER log_no_update BEFORE UPDATE ON log BEGIN SELECT RAISE(ABORT,'log is append-only'); END;
CREATE TRIGGER log_no_delete BEFORE DELETE ON log BEGIN SELECT RAISE(ABORT,'log is append-only'); END;
`;

// حساب الأدمن الأول: الباسورد متخزن كبصمة مشفرة بس
// بيانات أول دخول بتيجي مع ملف التثبيت بس، ومش موجودة في ملفات التحديث العامة
const ADMIN = (() => { for (const f of [process.resourcesPath && path.join(process.resourcesPath, 'admin.json'), path.join(__dirname, 'admin.json')]) try { if (f) return JSON.parse(fs.readFileSync(f, 'utf8')); } catch {} return { salt: '00', hash: '00'.repeat(64) }; })();
const hashPass = (pass, salt) => crypto.scryptSync(pass, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('hex');

const DEFAULTS = { studio_name: 'Fekra Studio', phone: '', address: '', min_paid_pct: 50, require_receipt: true, open_hour: 9, close_hour: 24, low_minutes: 120, logo: '' };

function seed(db) {
  const s = db.prepare('INSERT INTO services(category,name,unit,price,is_from,external,delivers,details,sort) VALUES(?,?,?,?,?,?,?,?,?)');
  const rows = [
    ['shoot', 'شرح على الشاشة التفاعلية', 'hour', null, 0, 0, 0, 'السعر للساعة'],
    ['shoot', 'شرح على الآيباد', 'hour', null, 0, 0, 0, 'السعر للساعة'],
    ['reels', 'ريلز داخلي - منتاج بسيط', 'piece', 70000, 0, 0, 1, 'تقطيع الغلطات'],
    ['reels', 'ريلز داخلي - منتاج متوسط', 'piece', 85000, 0, 0, 1, 'تقطيع الغلطات، كابشن، مؤثرات صوتية خفيفة، 2 بي رول'],
    ['reels', 'ريلز داخلي - منتاج احترافي', 'piece', 100000, 0, 0, 1, 'كل اللي في المتوسط، بي رول أكتر، مؤثرات صوتية أكتر، منتاج احترافي'],
    ['reels', 'ريلز خارجي', 'halfday', 600000, 1, 1, 1, 'نصف يوم. السعر بيتحدد حسب تفاصيل الخدمة'],
    ['raw', 'تصوير RAW - تأجير الاستوديو', 'hour', 50000, 0, 0, 0, 'أي عدد فيديوهات، وكل فيديو بنسبة من قيمة الحجز'],
    ['edit', 'منتاج فيديو', 'piece', null, 0, 0, 1, ''],
    ['ai', 'إضافة AI على فيديو', 'piece', null, 0, 0, 1, 'خدمة إضافية'],
    ['ai', 'فيديو AI بالكامل', 'piece', null, 0, 0, 1, ''],
    ['ai', 'إعلان AI بالكامل', 'piece', null, 0, 0, 1, ''],
  ];
  rows.forEach((r, i) => s.run(...r, i));
  const pr = db.prepare('INSERT INTO raw_profiles(name,pct) VALUES(?,?)');
  pr.run('1080 بـ 30 فريم، ألوان الكاميرا', 25); pr.run('4K، ألوان الكاميرا', 30); pr.run('4K، C-Log3', 35);
  const ad = db.prepare('INSERT INTO addons(name,price,per,unit) VALUES(?,?,?,?)');
  ad.run('لقطات بي رول', 60000, 6, 'لقطة'); ad.run('تصوير بكاميرتين', 30000, 1, '');
  const pl = db.prepare('INSERT INTO plans(service_id,name,minutes) VALUES(?,?,?)');
  for (const [sid, n] of [[1, 'الشاشة التفاعلية'], [2, 'الآيباد']]) for (const h of [10, 20, 30]) pl.run(sid, `باقة ${h} ساعة - ${n}`, h * 60);
}

// قائمة أسعار 2026. بتملا الخانات الفاضية بس، وأي سعر أو اسم متعدل قبل كده بيفضل زي ما هو
function prices2026(db) {
  const up = (name, set) => { const k = Object.keys(set); return db.prepare(`UPDATE services SET ${k.map((x) => x + '=?')} WHERE name=? AND price IS NULL`).run(...Object.values(set), name).changes; };
  up('شرح على الشاشة التفاعلية', { price: 25000, details: 'السعر للساعة، شامل الإضاءة والصوت ومنتاج تنظيف' });
  up('شرح على الآيباد', { price: 30000, details: 'السعر للساعة، شامل الإضاءة والصوت ومنتاج تنظيف' });
  up('منتاج فيديو', { price: 15000, name: 'منتاج ريلز Basic', details: 'قص وترتيب، حذف الأخطاء، Subtitle بسيط' });
  db.prepare("UPDATE services SET name='تصوير خارجي', details='مطاعم، محلات، برومو، ريلز. بيبدأ من 6,000 لنصف اليوم، والسعر حسب التفاصيل' WHERE name='ريلز خارجي' AND price=600000").run();
  const s = db.prepare('INSERT INTO services(category,name,unit,price,is_from,external,delivers,details,sort) VALUES(?,?,?,?,?,0,?,?,?)');
  [['edit', 'منتاج ريلز Medium', 'piece', 30000, 0, 1, 'Subtitle احترافي، Zoom، انتقالات وتحسين ألوان، ضبط إيقاع'], ['edit', 'منتاج ريلز Advanced', 'piece', 60000, 1, 1, 'من 600 لـ 1,000 حسب مدة الفيديو والمؤثرات. موشن جرافيك، بي رول، تلوين احترافي'],
    ['reels', 'تصوير ريل من غير منتاج', 'piece', 50000, 0, 0, 'تجهيز المشهد، إضاءة وصوت. المنتاج لوحده'], ['reels', 'باقة تصوير 10 ريلز', 'piece', 400000, 0, 0, '400 للفيديو، جلسات مقسمة، من غير منتاج'], ['reels', 'باقة تصوير 30 ريلز', 'piece', 1000000, 0, 0, '333 للفيديو، من غير منتاج'], ['reels', 'Content Day', 'piece', 500000, 0, 0, '4 ساعات تصوير في الاستوديو، من 20 لـ 30 فيديو قصير'],
    ['channel', 'إدارة قناة Basic', 'month', 280000, 0, 0, '10 فيديوهات في الشهر: رفع، SEO أساسي، Thumbnail، تنظيم القناة'], ['channel', 'إدارة قناة Growth', 'month', 520000, 0, 0, '20 فيديو في الشهر: رفع وتنظيم كامل، Thumbnails، عناوين ووصف'], ['channel', 'إدارة قناة Full', 'month', 850000, 0, 0, '30 فيديو في الشهر: إدارة كاملة، خطة محتوى، تحليل منافسين، SEO متقدم'], ['channel', 'إدارة قناة Academy', 'month', 1200000, 0, 0, '50 فيديو في الشهر: استراتيجية نمو، تحليل أداء، مكتبة القناة، هوية القناة'],
  ].forEach((r, i) => s.run(...r, 20 + i));
  db.exec("UPDATE services SET sort=18 WHERE category='edit' AND sort<20; UPDATE services SET sort=sort+40 WHERE category='ai' AND sort<20");
  const nm = { 10: 'باقة البداية', 20: 'باقة المدرّس النشط', 30: 'باقة الكورس', 50: 'باقة المنصة' };
  for (const [label, sname, L, named] of [['الشاشة التفاعلية', 'شرح على الشاشة التفاعلية', { 10: 2300, 20: 4000, 30: 5700, 50: 9000 }, 1], ['الآيباد', 'شرح على الآيباد', { 10: 2800, 20: 5000, 30: 6300, 50: 10000 }, 0]]) {
    const sv = db.prepare('SELECT id FROM services WHERE name=?').get(sname); if (!sv) continue;
    for (const h of [10, 20, 30, 50]) { const old = `باقة ${h} ساعة - ${label}`, name = named ? `${nm[h]} ${h} ${h === 10 ? 'ساعات' : 'ساعة'} - ${label}` : `باقة ${h} ${h === 10 ? 'ساعات' : 'ساعة'} - ${label}`;
      if (h === 50) db.prepare('INSERT INTO plans(service_id,name,minutes,price) VALUES(?,?,?,?)').run(sv.id, name, h * 60, L[h] * 100); else db.prepare('UPDATE plans SET price=?, name=? WHERE name=? AND price IS NULL').run(L[h] * 100, name, old); }
  }
}

// باقات الريلز لكل مستوى منتاج = سعر باقة التصوير (وفيها الخصم) + فرق المنتاج كامل لكل ريل. الخصم على التصوير بس عشان شغل المنتاج مابيقلّش
function reelPacks(db) {
  db.exec('ALTER TABLE services ADD COLUMN pack_of INTEGER; ALTER TABLE services ADD COLUMN pack_n INTEGER');
  const by = (name) => db.prepare('SELECT * FROM services WHERE name=? AND deleted=0').get(name), base = by('تصوير ريل من غير منتاج'); if (!base) return 0; let made = 0;
  for (const n of [10, 30]) {
    const p = by(`باقة تصوير ${n} ريلز`); if (!p) continue;
    db.prepare('UPDATE services SET pack_of=?, pack_n=?, name=? WHERE id=?').run(base.id, n, `باقة ${n} ريلز - من غير منتاج`, p.id); db.prepare("UPDATE services SET details='جلسات مقسمة، والمنتاج لوحده' WHERE id=? AND details IN ('400 للفيديو، جلسات مقسمة، من غير منتاج','333 للفيديو، من غير منتاج')").run(p.id);
    if (p.price == null || base.price == null) continue;
    for (const lv of ['بسيط', 'متوسط', 'احترافي']) { const r = by(`ريلز داخلي - منتاج ${lv}`); if (!r || r.price == null || r.price < base.price) continue;
      db.prepare("INSERT INTO services(category,name,unit,price,delivers,details,active,sort,pack_of,pack_n) VALUES('reels',?,'piece',?,1,?,?,?,?,?)").run(`باقة ${n} ريلز - منتاج ${lv}`, Math.round((p.price + n * (r.price - base.price)) / 5000) * 5000, `جلسات مقسمة، وكل ريل بنفس منتاج الريل ال${lv}`, r.active && p.active, p.sort, r.id, n); made++; }
  }
  return made;
}

function open({ dir, now: real = () => new Date() }) {
  let via = null; const now = () => (via ? new Date(via) : real()); // تسجيل جاي من التليفون بيتنفذ بساعته هو
  fs.mkdirSync(path.join(dir, 'receipts'), { recursive: true });
  const file = path.join(dir, 'fekra-studio.db');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    db.exec('BEGIN'); db.exec(SCHEMA); seed(db); db.exec('PRAGMA user_version=1; COMMIT');
  }
  if (db.prepare('PRAGMA user_version').get().user_version < 2) {
    db.exec('BEGIN'); db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, salt TEXT NOT NULL, hash TEXT NOT NULL)');
    if (!ADMIN.name) throw new Error('ملف admin.json ناقص. ثبّت البرنامج من ملف التثبيت الكامل.');
    db.prepare('INSERT INTO users(name,salt,hash) VALUES(?,?,?)').run(ADMIN.name, ADMIN.salt, ADMIN.hash); db.exec('PRAGMA user_version=2; COMMIT');
  }
  if (db.prepare('PRAGMA user_version').get().user_version < 3) {
    db.exec("BEGIN; CREATE TABLE timers(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), booking_id INTEGER REFERENCES bookings(id), start_at TEXT NOT NULL, end_at TEXT, auto INTEGER NOT NULL DEFAULT 0, reminded INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'open'); PRAGMA user_version=3; COMMIT");
  }
  let priced = false;
  if (db.prepare('PRAGMA user_version').get().user_version < 4) { db.exec('BEGIN'); prices2026(db); db.exec('PRAGMA user_version=4; COMMIT'); priced = true; }
  if (db.prepare('PRAGMA user_version').get().user_version < 5) db.exec("BEGIN; ALTER TABLE payments ADD COLUMN old INTEGER REFERENCES charges(id); ALTER TABLE services ADD COLUMN extra_hour INTEGER; ALTER TABLE bookings ADD COLUMN extra_hour INTEGER; UPDATE services SET extra_hour=50000 WHERE id IN (3,4,5) AND category='reels' AND unit='piece'; PRAGMA user_version=5; COMMIT"); // المدفوع قبل البرنامج، مربوط ببند الحساب القديم. و extra_hour: السعر شامل ساعة لكل واحد، والساعة الزيادة بكام
  let cleaned = 0;
  if (db.prepare('PRAGMA user_version').get().user_version < 6) { // الحذف: اللي عليه شغل قديم بيستخبى بس عشان الحسابات القديمة تفضل سليمة. وإدارة القنوات اتشالت
    db.exec('BEGIN'); for (const t of ['services', 'plans', 'addons', 'raw_profiles']) db.exec(`ALTER TABLE ${t} ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0`);
    for (const { id } of db.prepare("SELECT id FROM services WHERE category='channel'").all()) { cleaned++; try { db.prepare('DELETE FROM services WHERE id=?').run(id); } catch { db.prepare('UPDATE services SET deleted=1, active=0 WHERE id=?').run(id); } }
    db.exec('PRAGMA user_version=6; COMMIT');
  }
  let packs = 0;
  if (db.prepare('PRAGMA user_version').get().user_version < 7) { db.exec('BEGIN'); packs = reelPacks(db); db.exec("UPDATE services SET details='إيجار الاستوديو للساعة، وتكلفة كل فيديو بتتضاف عليه' WHERE category='raw' AND details='أي عدد فيديوهات، وكل فيديو بنسبة من قيمة الحجز'; PRAGMA user_version=7; COMMIT"); }
  let dayGone = 0;
  if (db.prepare('PRAGMA user_version').get().user_version < 8) { // Content Day اتشالت من الخدمات، ولو عليها شغل قديم بتستخبى بس
    db.exec('BEGIN');
    for (const { id } of db.prepare("SELECT id FROM services WHERE category='reels' AND lower(trim(name))='content day' AND deleted=0").all()) { dayGone++; try { db.prepare('DELETE FROM services WHERE id=?').run(id); } catch { db.prepare('UPDATE services SET deleted=1, active=0 WHERE id=?').run(id); } }
    db.exec('PRAGMA user_version=8; COMMIT');
  }
  if (db.prepare('PRAGMA user_version').get().user_version < 9) db.exec('BEGIN; ALTER TABLE timers ADD COLUMN service_id INTEGER REFERENCES services(id); PRAGMA user_version=9; COMMIT'); // الوقت المفتوح بيفتكر الخدمة
  if (db.prepare('PRAGMA user_version').get().user_version < 10) db.exec("BEGIN; CREATE TABLE IF NOT EXISTS reminders(id INTEGER PRIMARY KEY, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', client_id INTEGER REFERENCES clients(id), at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', alerts INTEGER NOT NULL DEFAULT 0, alert_at TEXT, created_at TEXT NOT NULL); PRAGMA user_version=10; COMMIT"); // التذكيرات
  if (db.prepare('PRAGMA user_version').get().user_version < 11) db.exec("BEGIN; CREATE TABLE monthly(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), name TEXT NOT NULL, months INTEGER NOT NULL, price INTEGER NOT NULL, start_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL); CREATE TABLE monthly_items(id INTEGER PRIMARY KEY, monthly_id INTEGER NOT NULL REFERENCES monthly(id), title TEXT NOT NULL, qty INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0); ALTER TABLE charges ADD COLUMN monthly_id INTEGER REFERENCES monthly(id); ALTER TABLE payments ADD COLUMN monthly_id INTEGER REFERENCES monthly(id); PRAGMA user_version=11; COMMIT"); // الباقات الشهرية: سعر ثابت لكل شهر، ومحتويات بيتسجل اللي خلص منها
  if (db.prepare('PRAGMA user_version').get().user_version < 12) db.exec('BEGIN; ALTER TABLE bookings ADD COLUMN pause INTEGER NOT NULL DEFAULT 0; ALTER TABLE timers ADD COLUMN resume INTEGER NOT NULL DEFAULT 0; PRAGMA user_version=12; COMMIT'); // التكملة على آخر حجز: الاستراحة بين المرتين مابتتحسبش
  if (db.prepare('PRAGMA user_version').get().user_version < 13) db.exec('BEGIN; ALTER TABLE timers ADD COLUMN paused_at TEXT; ALTER TABLE timers ADD COLUMN rest INTEGER NOT NULL DEFAULT 0; PRAGMA user_version=13; COMMIT'); // الاستراحة والوقت مفتوح، بالثواني
  if (db.prepare('PRAGMA user_version').get().user_version < 14) db.exec("BEGIN; CREATE TABLE IF NOT EXISTS sub_hours(id INTEGER PRIMARY KEY, sub_id INTEGER NOT NULL REFERENCES subs(id), minutes INTEGER NOT NULL, date TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', void INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL); PRAGMA user_version=14; COMMIT"); // ساعات اتضافت (+) أو اتخصمت (-) من الباقة بالإيد
  if (db.prepare('PRAGMA user_version').get().user_version < 15) db.exec("BEGIN; CREATE TABLE IF NOT EXISTS remote_ops(id TEXT PRIMARY KEY, type TEXT NOT NULL, ok INTEGER NOT NULL, msg TEXT NOT NULL DEFAULT '', ref INTEGER, at TEXT NOT NULL, created_at TEXT NOT NULL); ALTER TABLE timers ADD COLUMN remote INTEGER NOT NULL DEFAULT 0; PRAGMA user_version=15; COMMIT"); // تسجيلات التليفون: كل تسجيل بيتنفذ مرة واحدة بس
  const cache = new Map();
  const q = (sql) => { if (!cache.has(sql)) cache.set(sql, db.prepare(sql)); return cache.get(sql); };
  const get = (sql, ...a) => q(sql).get(...a);
  const all = (sql, ...a) => q(sql).all(...a);
  const run = (sql, ...a) => q(sql).run(...a);
  const ins = (table, o) => { const k = Object.keys(o); return Number(run(`INSERT INTO ${table}(${k}) VALUES(${k.map(() => '?')})`, ...Object.values(o)).lastInsertRowid); };
  const upd = (table, id, o) => { const k = Object.keys(o); run(`UPDATE ${table} SET ${k.map((x) => x + '=?')} WHERE id=?`, ...Object.values(o), id); };
  const ts = () => stamp(now());
  const today = () => ts().slice(0, 10);

  let depth = 0;
  const tx = (fn) => {
    if (depth) return fn();
    depth++; db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { depth--; }
  };
  const log = (type, text, { client_id = null, project_id = null } = {}) => {
    const at = ts();
    if (project_id && !client_id) client_id = get('SELECT client_id c FROM projects WHERE id=?', project_id).c;
    ins('log', { at, day: dayName(at), type, client_id, project_id, text: via ? `${text} (من التليفون)` : text });
  };
  if (priced) tx(() => log('settings', 'اتسجلت قائمة أسعار 2026'));
  if (packs) tx(() => log('settings', 'باقات الريلز اتظبطت على أسعار الريل البسيط والمتوسط والاحترافي'));
  if (cleaned) tx(() => log('settings', 'خدمات إدارة القنوات اتشالت من قائمة الأسعار'));
  if (dayGone) tx(() => log('settings', 'خدمة Content Day اتشالت من قائمة الأسعار'));
  const need = (table, id, label) => get(`SELECT * FROM ${table} WHERE id=?`, int(id, label, { min: 1 })) || fail(`${label} مش موجود`, 'NOT_FOUND');
  const pname = (id) => { const r = get('SELECT p.name p, c.name c FROM projects p JOIN clients c ON c.id=p.client_id WHERE p.id=?', id); return `${r.c} / ${r.p}`; };
  const settings = () => { const o = { ...DEFAULTS }; for (const r of all('SELECT * FROM settings')) o[r.key] = JSON.parse(r.value); return o; };

  // ---------- الأرصدة ----------
  const balance = (project_id) => {
    const c = get('SELECT COALESCE(SUM(amount),0) v FROM charges WHERE project_id=? AND void=0', project_id).v;
    const p = get('SELECT COALESCE(SUM(amount),0) v FROM payments WHERE project_id=? AND void=0', project_id).v;
    return { total: c, paid: p, due: c - p };
  };
  // حجوزات نفس العميل ونفس الخدمة اللي اتحسبت بالسعر العادي
  const looseOf = (s) => all("SELECT b.*, p.name project, (SELECT COALESCE(SUM(amount),0) FROM charges h WHERE h.booking_id=b.id AND h.void=0 AND h.kind='booking') amount FROM bookings b JOIN projects p ON p.id=b.project_id WHERE p.client_id=(SELECT client_id FROM projects WHERE id=?) AND b.service_id=? AND b.sub_id IS NULL AND b.status IN ('booked','done') ORDER BY b.start_at", s.project_id, s.service_id);
  const subInfo = (s) => {
    const net = get('SELECT COALESCE(SUM(amount),0) v FROM charges WHERE sub_id=? AND void=0', s.id).v;
    const paid = get('SELECT COALESCE(SUM(amount),0) v FROM payments WHERE sub_id=? AND void=0', s.id).v;
    const used = get("SELECT COALESCE(SUM(minutes),0) v FROM bookings WHERE sub_id=? AND status<>'cancelled'", s.id).v - get('SELECT COALESCE(SUM(minutes),0) v FROM sub_hours WHERE sub_id=? AND void=0 AND minutes<0', s.id).v;
    const added = get('SELECT COALESCE(SUM(minutes),0) v FROM sub_hours WHERE sub_id=? AND void=0 AND minutes>0', s.id).v, total = s.minutes + s.gift_minutes + added;
    const minPaid = Math.ceil((net * settings().min_paid_pct) / 100);
    return { ...s, project: get('SELECT name FROM projects WHERE id=?', s.project_id).name, service: get('SELECT name FROM services WHERE id=?', s.service_id).name, net, discount: s.price - net, paid, due: net - paid, total_minutes: total, used, left: total - used, min_paid: minPaid, to_unlock: Math.max(0, minPaid - paid), unlocked: paid >= minPaid, perks: all('SELECT * FROM perks WHERE sub_id=? ORDER BY id', s.id), added, hours: all('SELECT * FROM sub_hours WHERE sub_id=? AND void=0 ORDER BY date DESC, id DESC', s.id), loose: s.status === 'active' ? looseOf(s).length : 0 };
  };
  const subsOfClient = (cid) => all("SELECT s.* FROM subs s JOIN projects p ON p.id=s.project_id WHERE p.client_id=? ORDER BY s.id DESC", cid).map(subInfo);

  const monthsAr = (n) => (n === 1 ? 'شهر واحد' : n === 2 ? 'شهرين' : n <= 10 ? `${n} شهور` : `${n} شهر`);
  // آخر يوم في المدة: باقة من 1 يناير لشهرين بتخلص 28 فبراير
  const monthlyEnd = (start, n) => { const d = toDate(start), last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0); return d.getDate() > last.getDate() ? stamp(last).slice(0, 10) : addDays(stamp(new Date(d.getFullYear(), d.getMonth() + n, d.getDate())).slice(0, 10), -1); };
  const monthlyInfo = (m) => {
    const total = get('SELECT COALESCE(SUM(amount),0) v FROM charges WHERE monthly_id=? AND void=0', m.id).v, paid = get('SELECT COALESCE(SUM(amount),0) v FROM payments WHERE monthly_id=? AND void=0', m.id).v, p = get('SELECT p.name, p.client_id, c.name client FROM projects p JOIN clients c ON c.id=p.client_id WHERE p.id=?', m.project_id);
    return { ...m, project: p.name, client: p.client, client_id: p.client_id, end_date: monthlyEnd(m.start_date, m.months), total, paid, due: total - paid, items: all('SELECT * FROM monthly_items WHERE monthly_id=? ORDER BY id', m.id) };
  };

  // ---------- الحجز ----------
  const BSEL = `SELECT b.*, s.name service, s.category, s.unit, p.name project, p.client_id, c.name client, c.phone, x.name sub_name,
    (SELECT COALESCE(SUM(amount),0) FROM charges h WHERE h.booking_id=b.id AND h.void=0) amount, r.name profile
    FROM bookings b JOIN services s ON s.id=b.service_id JOIN projects p ON p.id=b.project_id JOIN clients c ON c.id=p.client_id
    LEFT JOIN subs x ON x.id=b.sub_id LEFT JOIN raw_profiles r ON r.id=b.profile_id`;

  // إضافة بسعر لكل مجموعة: 600 ج لكل 6 لقطات، والمجموعة الناقصة بتتحسب كاملة
  const addonLine = (a, qty) => { const sets = Math.ceil(qty / a.per); return { kind: 'addon', title: a.unit ? `${a.name}: ${qty}` : a.name, qty: sets, unit_price: a.price, amount: sets * a.price }; };
  const addonsOf = (id) => all('SELECT x.*, a.name, a.unit FROM booking_addons x JOIN addons a ON a.id=x.addon_id WHERE x.booking_id=? ORDER BY a.id', id);
  function planAddons(i, r, old) {
    const prev = old ? addonsOf(old.id) : []; r.addons = []; const seen = new Set();
    for (const x of i.addons || []) {
      const qty = int(x.qty || 0, 'عدد الإضافة', { max: 9999 }); if (!qty) continue;
      const a = need('addons', x.addon_id, 'الإضافة'); if (seen.has(a.id)) fail('الإضافة متكررة'); seen.add(a.id);
      const p = prev.find((y) => y.addon_id === a.id) || a; const line = addonLine({ ...a, price: p.price, per: p.per }, qty);
      r.addons.push({ addon_id: a.id, qty, price: p.price, per: p.per }); r.lines.push(line);
    }
    r.total = r.lines.reduce((a, l) => a + l.amount, 0); return r;
  }
  // نفس الدالة بتحسب المعاينة وبتحسب الحفظ، عشان الرقم اللي بيظهر هو اللي بيتسجل
  function plan(i, old) {
    const project = need('projects', i.project_id, 'المشروع');
    const service = need('services', i.service_id, 'الخدمة');
    const start_at = `${date(i.date, 'يوم الحجز')} ${time(i.from, 'وقت البداية')}:00`;
    const to = time(i.to, 'وقت النهاية');
    const end_at = `${to <= i.from ? addDays(i.date, 1) : i.date} ${to}:00`; // لو النهاية قبل البداية يبقى بعد نص الليل
    const span = Math.round((toDate(end_at) - toDate(start_at)) / 60000), tm = i.timer_id ? need('timers', i.timer_id, 'الوقت') : null;
    const pause = tm && tm.resume && old && tm.booking_id === old.id ? resumeInfo(tm, old).pause : (old ? old.pause : 0) + (tm ? restOf(tm, tm.start_at) : 0), minutes = span - pause;
    if (minutes < 1) fail(`الحجز فيه استراحة ${hrs(pause)}، فلازم الوقت يكون أطول منها`);
    if (minutes > 16 * 60 && !i.timer_id && !(old && old.minutes > 16 * 60)) fail('مدة الحجز أكتر من 16 ساعة. راجع وقت البداية والنهاية');
    const r = { project, service, start_at, end_at, minutes, pause, lines: [], total: 0, sub: null, unit_price: 0, qty: 1, profile: null, pct: null };
    if (i.sub_id) {
      const row = need('subs', i.sub_id, 'الباقة'); const sub = subInfo(row);
      if (get('SELECT client_id c FROM projects WHERE id=?', row.project_id).c !== project.client_id) fail('الباقة دي بتاعة عميل تاني');
      if (row.status !== 'active') fail('الباقة دي مقفولة');
      if (row.service_id !== service.id) fail(`الباقة دي لخدمة "${sub.service}" بس`);
      if (!sub.unlocked && !i.move && !tm && start_at > ts()) fail( // الشرط على الحجز الجاي بس. الوقت اللي اتصوّر خلاص بيتخصم
        `لازم يتدفع ${settings().min_paid_pct}% من الباقة قبل أي حجز. المدفوع ${egp(sub.paid)} من ${egp(sub.net)}، وفاضل ${egp(sub.to_unlock)} عشان الحجز يفتح.`, 'UNPAID', { sub_id: sub.id });
      const left = sub.left + (old && old.sub_id === row.id && old.status !== 'cancelled' ? old.minutes : 0);
      if (minutes > left) fail(left > 0 ? `المتبقي في الباقة ${hrs(left)} بس، والحجز ده ${hrs(minutes)}.` : 'الباقة خلصت، مفيش ساعات متبقية.', 'NO_HOURS', { left });
      return planAddons(i, { ...r, sub, left_after: left - minutes }, old);
    }
    const keep = old && !old.sub_id && old.service_id === service.id ? old.unit_price : null; // تغيير الأسعار ما يأثرش على حجز قديم
    const given = int(i.unit_price, 'السعر', { nul: true });
    r.unit_price = given ?? keep ?? service.price ?? fail(`سعر "${service.name}" لسه مش متحدد. اكتبه هنا أو سجله في الإعدادات.`, 'NO_PRICE');
    if (service.unit === 'hour') {
      const rent = Math.round((r.unit_price * minutes) / 60);
      r.lines.push({ kind: 'booking', title: `${service.name} - ${hrs(minutes)}`, qty: minutes / 60, unit_price: r.unit_price, amount: rent });
      if (service.category === 'raw') {
        r.qty = int(i.qty ?? 0, 'عدد الفيديوهات', { max: 999 });
        r.profile = need('raw_profiles', i.profile_id, 'نوع التصوير');
        r.pct = old && old.profile_id === r.profile.id ? old.pct : r.profile.pct;
        const each = Math.round((rent * r.pct) / 100);
        if (r.qty) r.lines.push({ kind: 'raw', title: `فيديو RAW بـ ${r.pct}% من الحجز (\u2068${r.profile.name}\u2069)`, qty: r.qty, unit_price: each, amount: each * r.qty });
      }
    } else {
      r.qty = int(i.qty ?? 1, 'العدد', { min: 1, max: 999 });
      r.lines.push({ kind: 'booking', title: service.name, qty: r.qty, unit_price: r.unit_price, amount: r.unit_price * r.qty });
      // الريل حده ساعة، واللي بعدها بيتحسب بسعر الساعة الزيادة. حجز متسجل قبل القاعدة دي مايزيدش إلا لو وقته طوّل
      const same = old && !old.sub_id && old.service_id === service.id, more = minutes - 60 * r.qty;
      r.extra_hour = same ? old.extra_hour ?? (minutes > old.minutes ? service.extra_hour : null) : service.extra_hour;
      if (r.extra_hour && more > 0) r.lines.push({ kind: 'booking', title: `وقت زيادة - ${hrs(more)}`, qty: more / 60, unit_price: r.extra_hour, amount: Math.round((r.extra_hour * more) / 60) });
    }
    return planAddons(i, r, old);
  }
  const conflicts = (start_at, end_at, skip = 0) => all(`${BSEL} WHERE b.external=0 AND b.status IN ('booked','done') AND b.start_at<? AND b.end_at>? AND b.id<>? ORDER BY b.start_at`, end_at, start_at, skip);
  const when = (b) => `${dayName(b.start_at)} ${b.start_at.slice(0, 10)} من ${t12(b.start_at)} لـ ${t12(b.end_at)}`;

  function writeTasks(b, r) {
    if (!r.service.delivers) return;
    const have = get('SELECT COUNT(*) n FROM tasks WHERE booking_id=?', b).n;
    for (let k = have; k < r.qty; k++) ins('tasks', { project_id: r.project.id, booking_id: b, title: r.qty > 1 ? `${r.service.name} (${k + 1})` : r.service.name, created_at: ts() });
    if (have > r.qty) run("DELETE FROM tasks WHERE id IN (SELECT id FROM tasks WHERE booking_id=? AND status='todo' ORDER BY id DESC LIMIT ?)", b, have - r.qty);
  }

  // ---------- الدفعات ----------
  const imgExt = (buf) => {
    if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
    if (buf[0] === 0x89 && buf[1] === 0x50) return 'png';
    if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'webp';
    if (buf.subarray(0, 5).toString() === '%PDF-') return 'pdf';
    return null;
  };
  const saveReceipt = (bytes) => {
    if (!bytes) return null;
    const buf = Buffer.from(bytes);
    if (buf.length > 15 * 1024 * 1024) fail('صورة الوصل أكبر من 15 ميجا');
    const ext = imgExt(buf) || fail('الوصل لازم يكون صورة (JPG / PNG / WEBP) أو PDF');
    const name = `${ts().replace(/[-: ]/g, '')}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(dir, 'receipts', name), buf);
    return name;
  };
  const rangeOf = (f = {}) => [date(f.from || '2000-01-01', 'بداية الفترة'), addDays(date(f.to || '2999-12-30', 'نهاية الفترة'), 1)];

  // ---------- الوقت المفتوح: بيبدأ من لحظة الضغط، وينزل في الحساب بعد المراجعة بس ----------
  // لو ليه حجز دلوقتي أو خلال ساعة، الوقت ينزل على نفس الحجز ومايتحسبش مرتين
  const nearBooking = (pid, at) => { const z = toDate(at); z.setHours(z.getHours() + 1); return get("SELECT id, service_id FROM bookings WHERE project_id=? AND status='booked' AND start_at<=? AND end_at>? ORDER BY start_at", pid, stamp(z), at); };
  const TSEL = 'SELECT t.*, p.name project, p.client_id, c.name client, s.name service FROM timers t LEFT JOIN services s ON s.id=t.service_id JOIN projects p ON p.id=t.project_id JOIN clients c ON c.id=p.client_id';
  const elapsed = (a, z) => Math.max(0, Math.floor((toDate(z) - toDate(a)) / 60000));
  // نهاية الوقت: لو في استراحة دلوقتي يبقى واقف عند بدايتها. والشغل الفعلي من غير الاستراحات
  const endOf = (t) => t.end_at || t.paused_at || ts(), secs = (a, z) => Math.max(0, Math.floor((toDate(z) - toDate(a)) / 1000));
  const worked = (t, from = t.start_at) => Math.max(0, Math.floor((secs(from, endOf(t)) - t.rest) / 60)), restOf = (t, from) => elapsed(from, endOf(t)) - worked(t, from);
  const restText = (s) => (s < 60 ? 'أقل من دقيقة' : hrs(Math.floor(s / 60)));
  // التكملة على حجز: نفس اليوم، ومفيش حجز تاني بعده، ومفيش تكملة عليه لسه ماتسجلتش
  const resumable = (b) => ['booked', 'done'].includes(b.status) && b.start_at <= ts() && b.start_at.slice(0, 10) === today() && !conflicts(b.end_at, ts(), b.id).length && !get("SELECT 1 x FROM timers WHERE booking_id=? AND resume=1 AND status IN ('open','review')", b.id);
  // base: من بداية الحجز لحد ما الوقت الجديد بدأ. added: الوقت الجديد بس، واللي جوه الحجز القديم مابيتحسبش مرتين
  const resumeInfo = (t, b) => { const at = b.end_at > t.start_at ? b.end_at : t.start_at, gap = elapsed(b.end_at, at) + restOf(t, at); return { base: elapsed(b.start_at, b.end_at) + gap, pause: b.pause + gap, added: worked(t, at) }; };
  // التذكير بينبّه في ميعاده، ولو محدش رد بيعيد كل 10 دقايق لحد 6 مرات. بعدها بيفضل ظاهر في صفحة اليوم
  const REM_AGAIN = 10, REM_MAX = 6, RSEL = 'SELECT r.*, c.name client FROM reminders r LEFT JOIN clients c ON c.id=r.client_id', remWhen = (at) => `${dayName(at)} ${at.slice(0, 10)} ${t12(at)}`;
  const remTick = () => all(`${RSEL} WHERE r.status='open' AND r.at<=? AND r.alerts<? ORDER BY r.at`, ts(), REM_MAX).filter((r) => !r.alert_at || r.alert_at > ts() || elapsed(r.alert_at, ts()) >= REM_AGAIN).map((r) => { upd('reminders', r.id, { alerts: r.alerts + 1, alert_at: ts() }); return { reminder: true, id: r.id, title: r.title, client: r.client, at: r.at, again: r.alerts > 0 }; });
  const remAt = (d, t) => { const at = `${date(d, 'يوم التذكير')} ${time(t, 'ساعة التذكير')}:00`; if (at <= ts()) fail('الميعاد ده فات. اختار وقت لسه جاي.'); return at; };
  const tick = () => tx(() => [...remTick(), ...all(`${TSEL} WHERE t.status='open'`).flatMap((t) => {
    if (t.paused_at) return []; const m = worked(t);
    const hours = Math.floor(m / 60); if (hours <= t.reminded) return []; upd('timers', t.id, { reminded: hours }); return [{ id: t.id, client: t.client, hours }];
  })]);

  const api = {
    'timer.list': () => all(`${TSEL} WHERE t.status IN ('open','review') ORDER BY t.id`).map((t) => { const b = t.resume ? get("SELECT * FROM bookings WHERE id=? AND status IN ('booked','done')", t.booking_id) : null; return { ...t, minutes: worked(t), rest_min: restOf(t, t.start_at), cont: b ? { ...resumeInfo(t, b), start_at: b.start_at, end_at: b.end_at, minutes: b.minutes } : null }; }),
    'timer.last': ({ client_id }) => { const b = get(`${BSEL} WHERE p.client_id=? AND b.status IN ('booked','done') AND b.start_at<=? ORDER BY b.start_at DESC, b.id DESC`, client_id, ts()); return b && resumable(b) ? { id: b.id, start_at: b.start_at, end_at: b.end_at, minutes: b.minutes, service: b.service, project: b.project } : null; },
    // الخدمة المتوقعة: حجزه القريب، بعدها باقته الشغالة، بعدها آخر حاجة اتعملت في المشروع
    'timer.hint': ({ project_id }) => { const p = need('projects', project_id, 'المشروع'), b = nearBooking(p.id, ts()); const x = b || subsOfClient(p.client_id).filter((s) => s.status === 'active' && s.left > 0).sort((a, z) => (z.project_id === p.id) - (a.project_id === p.id) || a.id - z.id)[0] || get("SELECT service_id FROM bookings WHERE project_id=? AND status IN ('booked','done') ORDER BY start_at DESC", p.id); return { service_id: x ? x.service_id : null, booking: !!b }; },
    'timer.start': ({ project_id, service_id, start_at, resume }) => tx(() => {
      const last = resume ? need('bookings', resume, 'الحجز') : null; if (last) { if (!resumable(last)) fail('ماينفعش تكمّل على الحجز ده. لازم يكون آخر حجز، وفي نفس اليوم.'); project_id = last.project_id; service_id = null; }
      const p = need('projects', project_id, 'المشروع'), n = ts(), at = start_at && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(start_at) && start_at <= n && elapsed(start_at, n) <= 60 ? start_at : n;
      const cur = get(`${TSEL} WHERE t.status='open' AND ${via ? 'p.client_id=?' : 't.remote=0 AND ?'}`, via ? p.client_id : 1); if (cur) fail(`في وقت مفتوح لـ ${cur.client}. اقفله الأول.`, 'OPEN');
      const s = service_id ? need('services', service_id, 'الخدمة') : null; if (s && (!s.active || s.deleted)) fail('الخدمة دي مش شغالة دلوقتي');
      if (last) { const id = ins('timers', { project_id: p.id, booking_id: last.id, service_id: last.service_id, start_at: at, resume: 1, remote: via ? 1 : 0 }); log('booking', `كمّل الساعة ${t12(at)} على حجز ${when(last)}${last.end_at < at ? `. الفرق ${restText(secs(last.end_at, at))} استراحة` : ''}`, { project_id: p.id }); return { id }; }
      const b = nearBooking(p.id, at);
      const id = ins('timers', { project_id: p.id, booking_id: b ? b.id : null, service_id: s ? s.id : null, start_at: at, remote: via ? 1 : 0 }); log('booking', `فتح وقت${s ? ` ${s.name}` : ''} الساعة ${t12(at)}${b ? ' على الحجز بتاعه' : ''}`, { project_id: p.id }); return { id };
    }),
    'timer.pause': ({ id }) => tx(() => { const t = need('timers', id, 'الوقت'); if (t.status !== 'open' || t.paused_at) return; const n = ts(); upd('timers', t.id, { paused_at: n }); log('booking', `بدأ استراحة الساعة ${t12(n)}، بعد ${restText(secs(t.start_at, n) - t.rest)} شغل`, { project_id: t.project_id }); }),
    'timer.continue': ({ id }) => tx(() => { const t = need('timers', id, 'الوقت'); if (t.status !== 'open' || !t.paused_at) return; const n = ts(), s = secs(t.paused_at, n); upd('timers', t.id, { paused_at: null, rest: t.rest + s }); log('booking', `استراحة ${restText(s)}، من ${t12(t.paused_at)} لـ ${t12(n)}`, { project_id: t.project_id }); }),
    'timer.stop': ({ id }) => tx(() => { const t = need('timers', id, 'الوقت'); if (t.status !== 'open') return; const n = endOf(t), r = restOf(t, t.start_at); upd('timers', t.id, { status: 'review', end_at: n, paused_at: null }); log('booking', `قفل الوقت الساعة ${t12(n)}، والمدة ${hrs(worked(t))}${r ? ` غير استراحة ${hrs(r)}` : ''}`, { project_id: t.project_id }); }),
    'timer.drop': ({ id }) => tx(() => { const t = need('timers', id, 'الوقت'); if (!['open', 'review'].includes(t.status)) fail('الوقت ده اتسجل خلاص'); upd('timers', t.id, { status: 'dropped', end_at: t.end_at || ts() }); log('booking', `الوقت اللي بدأ ${t12(t.start_at)} اتشال من غير ما يتسجل`, { project_id: t.project_id }); }),
    // ---------- إعدادات ----------
    'settings.get': () => settings(),
    'settings.save': (o) => tx(() => {
      const cur = settings(), names = { studio_name: 'اسم الاستوديو', phone: 'التليفون', address: 'العنوان', min_paid_pct: 'أقل نسبة دفع للباقة', require_receipt: 'إلزام الوصل', open_hour: 'بداية اليوم', close_hour: 'نهاية اليوم', low_minutes: 'حد تنبيه الباقة', logo: 'اللوجو' };
      const v = {};
      for (const k of Object.keys(o)) {
        if (!(k in DEFAULTS)) continue;
        if (k === 'min_paid_pct') v[k] = int(o[k], names[k], { max: 100 });
        else if (k === 'open_hour') v[k] = int(o[k], names[k], { max: 23 });
        else if (k === 'close_hour') v[k] = int(o[k], names[k], { min: 1, max: 24 });
        else if (k === 'low_minutes') v[k] = int(o[k], names[k], { max: 6000 });
        else if (k === 'require_receipt') v[k] = !!o[k];
        else if (k === 'logo') { if (o[k] && !/^data:image\/(png|jpeg|webp);base64,/.test(o[k])) fail('اللوجو لازم يكون صورة PNG أو JPG'); v[k] = str(o[k], names[k], { max: 3e6 }); }
        else v[k] = str(o[k], names[k], { req: k === 'studio_name', max: 200 });
      }
      if ((v.close_hour ?? cur.close_hour) <= (v.open_hour ?? cur.open_hour)) fail('نهاية اليوم لازم تكون بعد بدايته');
      for (const k of Object.keys(v)) if (v[k] !== cur[k]) {
        run('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, JSON.stringify(v[k]));
        log('settings', k === 'logo' ? (v[k] ? 'غيّرت اللوجو' : 'شلت اللوجو') : `إعدادات: ${names[k]} بقى "${v[k] === true ? 'نعم' : v[k] === false ? 'لا' : v[k]}"`);
      }
      return settings();
    }),
    'catalog.get': () => ({ addons: all('SELECT * FROM addons ORDER BY active DESC, id'), services: all('SELECT * FROM services ORDER BY active DESC, sort, id'), profiles: all('SELECT * FROM raw_profiles ORDER BY active DESC, id'), plans: all('SELECT p.*, s.name service FROM plans p JOIN services s ON s.id=p.service_id ORDER BY p.active DESC, p.service_id, p.minutes') }),
    'service.save': (i) => tx(() => {
      const v = { category: oneOf(i.category, ['shoot', 'reels', 'raw', 'edit', 'ai', 'channel', 'other'], 'نوع الخدمة'), name: str(i.name, 'اسم الخدمة', { req: true, max: 120 }), unit: oneOf(i.unit, ['hour', 'piece', 'halfday', 'month'], 'وحدة الحساب'), price: int(i.price, 'السعر', { nul: true }), extra_hour: i.unit === 'piece' ? int(i.extra_hour === undefined && i.id ? need('services', i.id, 'الخدمة').extra_hour : i.extra_hour, 'سعر الساعة الزيادة', { nul: true }) || null : null, is_from: +!!i.is_from, external: +!!i.external, delivers: +!!i.delivers, details: str(i.details, 'التفاصيل'), active: +(i.active !== false && i.active !== 0) };
      if (v.category === 'raw' && v.unit !== 'hour') fail('خدمة RAW لازم تتحسب بالساعة');
      if (!i.id) { const id = ins('services', { ...v, sort: 1000 }); log('settings', `خدمة جديدة: ${v.name} بسعر ${v.price == null ? 'لسه مش متحدد' : egp(v.price)}`); return id; }
      const old = need('services', i.id, 'الخدمة');
      if (old.unit !== v.unit && get('SELECT 1 x FROM bookings WHERE service_id=? LIMIT 1', old.id)) fail('الخدمة دي عليها حجوزات. اعمل خدمة جديدة بدل ما تغيّر طريقة حسابها.');
      upd('services', old.id, v);
      if (old.price !== v.price) log('settings', `سعر "${v.name}" اتغير من ${old.price == null ? 'غير محدد' : egp(old.price)} لـ ${v.price == null ? 'غير محدد' : egp(v.price)}`);
      else log('settings', v.active === old.active ? `تعديل خدمة "${v.name}"` : `${v.active ? 'تشغيل' : 'إيقاف'} خدمة "${v.name}"`);
      return old.id;
    }),
    'price.delete': ({ type, id }) => tx(() => {
      const [t, label] = ({ service: ['services', 'خدمة'], plan: ['plans', 'باقة'], addon: ['addons', 'إضافة'], profile: ['raw_profiles', 'جودة تصوير'] })[type] || fail('النوع مش معروف'); const x = need(t, id, label); if (x.deleted) return { hidden: true };
      const rm = (tb, k) => { try { run(`DELETE FROM ${tb} WHERE id=?`, k); return false; } catch (e) { if (!/FOREIGN KEY/i.test(e.message)) throw e; run(`UPDATE ${tb} SET deleted=1, active=0 WHERE id=?`, k); return true; } };
      if (type === 'service') for (const p of all('SELECT id FROM plans WHERE service_id=? AND deleted=0', x.id)) rm('plans', p.id);
      const hidden = rm(t, x.id); log('settings', `حذف ${label} "${x.name}" من قائمة الأسعار`); return { hidden };
    }),
    'profile.save': (i) => tx(() => {
      const v = { name: str(i.name, 'اسم نوع التصوير', { req: true, max: 120 }), pct: int(i.pct, 'النسبة', { max: 500 }), active: +(i.active !== false && i.active !== 0) };
      let id = i.id; if (id) { need('raw_profiles', id, 'نوع التصوير'); upd('raw_profiles', id, v); } else id = ins('raw_profiles', v);
      log('settings', `نوع تصوير RAW "${v.name}" بنسبة ${v.pct}%${v.active ? '' : ' (متوقف)'}`); return id;
    }),
    'addon.save': (i) => tx(() => {
      const v = { name: str(i.name, 'اسم الإضافة', { req: true, max: 120 }), price: int(i.price, 'السعر'), per: int(i.per ?? 1, 'العدد في المجموعة', { min: 1, max: 9999 }), unit: str(i.unit, 'الوحدة', { max: 40 }), active: +(i.active !== false && i.active !== 0) };
      if (v.per > 1 && !v.unit) fail('اكتب اسم الوحدة، زي: لقطة');
      let id = i.id; if (id) { need('addons', id, 'الإضافة'); upd('addons', id, v); } else id = ins('addons', v);
      log('settings', `إضافة تصوير "${v.name}": ${egp(v.price)}${v.per > 1 ? ` لكل ${v.per} ${v.unit}` : ''}${v.active ? '' : ' (متوقفة)'}`); return id;
    }),
    'plan.save': (i) => tx(() => {
      const s = need('services', i.service_id, 'الخدمة'); if (s.unit !== 'hour' || s.category === 'raw') fail('الباقات للخدمات اللي بالساعة بس');
      const v = { service_id: s.id, name: str(i.name, 'اسم الباقة', { req: true, max: 120 }), minutes: int(i.minutes, 'عدد الساعات', { min: 1, max: 600000 }), price: int(i.price, 'سعر الباقة', { nul: true }), active: +(i.active !== false && i.active !== 0) };
      let id = i.id; if (id) { need('plans', id, 'الباقة'); upd('plans', id, v); } else id = ins('plans', v);
      log('settings', `${i.id ? 'تعديل' : 'إضافة'} ${v.name}: ${hrs(v.minutes)} بسعر ${v.price == null ? 'لسه مش متحدد' : egp(v.price)}${v.active ? '' : ' (متوقفة)'}`); return id;
    }),

    // ---------- العملاء والمشاريع ----------
    'client.list': ({ q: text = '', kind = '', archived = false } = {}) => {
      const s = str(text, 'البحث').toLowerCase();
      return all(`SELECT c.*, (SELECT COUNT(*) FROM projects p WHERE p.client_id=c.id) projects,
        (SELECT COUNT(*) FROM projects p WHERE p.client_id=c.id AND p.status='active') active_projects,
        (SELECT COUNT(*) FROM subs s JOIN projects p ON p.id=s.project_id WHERE p.client_id=c.id AND s.status='active') + (SELECT COUNT(*) FROM monthly m JOIN projects p ON p.id=m.project_id WHERE p.client_id=c.id AND m.status='active') subs,
        (SELECT COALESCE(SUM(h.amount),0) FROM charges h JOIN projects p ON p.id=h.project_id WHERE p.client_id=c.id AND h.void=0) - (SELECT COALESCE(SUM(y.amount),0) FROM payments y JOIN projects p ON p.id=y.project_id WHERE p.client_id=c.id AND y.void=0) due,
        (SELECT MAX(start_at) FROM bookings b JOIN projects p ON p.id=b.project_id WHERE p.client_id=c.id AND b.status<>'cancelled') last_booking,
        (SELECT group_concat(p.name,' ') FROM projects p WHERE p.client_id=c.id) pnames
        FROM clients c WHERE c.archived=? ORDER BY c.id DESC`, +!!archived)
        .map((c) => ({ ...c, kind: c.subs ? 'package' : 'single' }))
        .filter((c) => (!kind || c.kind === kind) && (!s || `${c.name} ${c.phone} ${c.role} ${c.pnames || ''}`.toLowerCase().includes(s)));
    },
    'client.get': ({ id }) => {
      const c = need('clients', id, 'العميل');
      const projects = all("SELECT * FROM projects WHERE client_id=? ORDER BY status='active' DESC, id DESC", c.id).map((p) => ({ ...p, ...balance(p.id), bookings: get("SELECT COUNT(*) n FROM bookings WHERE project_id=? AND status<>'cancelled'", p.id).n, tasks: get("SELECT COUNT(*) n FROM tasks WHERE project_id=? AND status<>'delivered'", p.id).n }));
      const sum = (k) => projects.reduce((a, p) => a + p[k], 0);
      const subs = subsOfClient(c.id), monthly = all('SELECT m.* FROM monthly m JOIN projects p ON p.id=m.project_id WHERE p.client_id=? ORDER BY m.id DESC', c.id).map(monthlyInfo);
      return { ...c, kind: [...subs, ...monthly].some((s) => s.status === 'active') ? 'package' : 'single', projects, total: sum('total'), paid: sum('paid'), due: sum('due'), subs, monthly, bookings: all(`${BSEL} WHERE p.client_id=? ORDER BY b.start_at DESC`, c.id), log: all('SELECT * FROM log WHERE client_id=? ORDER BY id DESC LIMIT 300', c.id) };
    },
    'client.save': (i) => tx(() => {
      const v = { name: str(i.name, 'اسم العميل', { req: true, max: 120 }), phone: str(i.phone, 'التليفون', { max: 40 }), role: str(i.role, 'الصفة', { max: 60 }), source: str(i.source, 'المصدر', { max: 120 }), notes: str(i.notes, 'الملاحظات') };
      if (v.phone && !i.force) { const d = get('SELECT * FROM clients WHERE phone=? AND id<>?', v.phone, i.id || 0); if (d) fail(`الرقم ده مسجل للعميل "${d.name}". لو ده شغل جديد ليه، ضيف مشروع في صفحته بدل عميل جديد.`, 'DUPLICATE', { id: d.id }); }
      if (i.id) { need('clients', i.id, 'العميل'); upd('clients', i.id, v); log('client', `تعديل بيانات العميل "${v.name}"`, { client_id: i.id }); return { id: i.id }; }
      const id = ins('clients', { ...v, created_at: ts() });
      log('client', `عميل جديد: ${v.name}`, { client_id: id });
      const project_id = api['project.save']({ client_id: id, name: i.project || 'مشروع 1' }).id;
      if (i.plan_id) api['sub.create']({ project_id, plan_id: i.plan_id, price: i.plan_price });
      return { id, project_id };
    }),
    'client.archive': ({ id, on }) => tx(() => {
      const c = need('clients', id, 'العميل');
      if (on && get("SELECT 1 x FROM bookings b JOIN projects p ON p.id=b.project_id WHERE p.client_id=? AND b.status='booked' LIMIT 1", c.id)) fail('العميل عنده حجوزات لسه مفتوحة. اقفلها أو الغيها الأول.');
      upd('clients', c.id, { archived: +!!on }); log('client', `${on ? 'أرشفة' : 'رجوع'} العميل "${c.name}"${on ? '' : ' من الأرشيف'}`, { client_id: c.id });
    }),
    'project.save': (i) => tx(() => {
      const v = { name: str(i.name, 'اسم المشروع', { req: true, max: 160 }), due_date: date(i.due_date, 'تاريخ التسليم', true), notes: str(i.notes, 'الملاحظات') };
      if (i.id) {
        const o = need('projects', i.id, 'المشروع'); v.status = oneOf(i.status || o.status, Object.keys(P_STATUS), 'حالة المشروع'); upd('projects', o.id, v);
        log('project', o.status !== v.status ? `مشروع "${v.name}" بقى: ${P_STATUS[v.status]}` : `تعديل مشروع "${v.name}"`, { project_id: o.id }); return { id: o.id };
      }
      const c = need('clients', i.client_id, 'العميل');
      const id = ins('projects', { ...v, client_id: c.id, created_at: ts() });
      log('project', `مشروع جديد "${v.name}" للعميل ${c.name}`, { project_id: id }); return { id };
    }),
    'project.list': ({ q: text = '', status = '' } = {}) => {
      const s = str(text, 'البحث').toLowerCase();
      return all("SELECT p.*, c.name client, c.phone, (SELECT COUNT(*) FROM projects x WHERE x.client_id=c.id) siblings, (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.id AND t.status<>'delivered') tasks, (SELECT MIN(start_at) FROM bookings b WHERE b.project_id=p.id AND b.status='booked') next FROM projects p JOIN clients c ON c.id=p.client_id WHERE c.archived=0 ORDER BY p.id DESC")
        .filter((p) => (!status || p.status === status) && (!s || `${p.name} ${p.client} ${p.phone}`.toLowerCase().includes(s))).map((p) => ({ ...p, ...balance(p.id) }));
    },
    'project.get': ({ id }) => {
      const p = need('projects', id, 'المشروع');
      return { ...p, ...balance(p.id), client: need('clients', p.client_id, 'العميل'), siblings: all('SELECT id,name,status FROM projects WHERE client_id=? ORDER BY id', p.client_id), client_subs: subsOfClient(p.client_id), subs: all('SELECT * FROM subs WHERE project_id=? ORDER BY id DESC', p.id).map(subInfo), monthly: all('SELECT * FROM monthly WHERE project_id=? ORDER BY id DESC', p.id).map(monthlyInfo), charges: all('SELECT h.*, b.start_at FROM charges h LEFT JOIN bookings b ON b.id=h.booking_id WHERE h.project_id=? AND h.void=0 ORDER BY h.id', p.id), payments: all('SELECT y.*, COALESCE(s.name, m.name) sub_name FROM payments y LEFT JOIN subs s ON s.id=y.sub_id LEFT JOIN monthly m ON m.id=y.monthly_id WHERE y.project_id=? ORDER BY y.id DESC', p.id), bookings: all(`${BSEL} WHERE b.project_id=? ORDER BY b.start_at DESC`, p.id), tasks: all("SELECT * FROM tasks WHERE project_id=? ORDER BY status='delivered', due_date IS NULL, due_date, id", p.id), log: all('SELECT * FROM log WHERE project_id=? ORDER BY id DESC LIMIT 300', p.id) };
    },

    // ---------- الباقات ----------
    'sub.create': (i) => tx(() => {
      const p = need('projects', i.project_id, 'المشروع'), pl = need('plans', i.plan_id, 'الباقة');
      const price = int(i.price, 'السعر', { nul: true }) ?? pl.price ?? fail(`سعر "${pl.name}" لسه مش متحدد. اكتبه هنا أو سجله في الإعدادات.`, 'NO_PRICE');
      const discount = int(i.discount || 0, 'الخصم'); if (discount > price) fail('الخصم أكبر من سعر الباقة');
      const id = ins('subs', { project_id: p.id, plan_id: pl.id, service_id: pl.service_id, name: pl.name, minutes: pl.minutes, gift_minutes: int(i.gift_minutes || 0, 'الساعات الهدية', { max: 60000 }), price, created_at: ts() });
      ins('charges', { project_id: p.id, sub_id: id, service_id: pl.service_id, kind: 'package', title: pl.name, unit_price: price, amount: price, created_at: ts() });
      log('package', `اشترك في ${pl.name} بسعر ${egp(price)}`, { project_id: p.id });
      if (discount) api['sub.discount']({ id, amount: discount, reason: i.discount_reason });
      if (i.gift_minutes) log('package', `هدية ${hrs(i.gift_minutes)} على ${pl.name}`, { project_id: p.id });
      for (const k of i.perks || []) api['sub.perk']({ id, ...k });
      return { id };
    }),
    'sub.discount': ({ id, amount, reason }) => tx(() => {
      const s = need('subs', id, 'الباقة'), a = int(amount, 'الخصم', { min: 1 }), f = subInfo(s);
      if (s.status !== 'active') fail('الباقة دي مقفولة'); if (a > f.net) fail('الخصم أكبر من سعر الباقة');
      if (f.net - a < f.paid) fail(`العميل دافع ${egp(f.paid)}، والخصم ده هيخلي سعر الباقة أقل من اللي اتدفع. رجّع الفرق الأول.`);
      ins('charges', { project_id: s.project_id, sub_id: s.id, service_id: s.service_id, kind: 'discount', title: `خصم على ${s.name}${str(reason, 'السبب') ? ` (${str(reason, 'السبب')})` : ''}`, unit_price: -a, amount: -a, created_at: ts() });
      log('package', `خصم ${egp(a)} على ${s.name}`, { project_id: s.project_id });
    }),
    'sub.gift': ({ id, minutes }) => tx(() => { const s = need('subs', id, 'الباقة'), m = int(minutes, 'الساعات الهدية', { min: 1, max: 60000 }); if (s.status !== 'active') fail('الباقة دي مقفولة'); upd('subs', s.id, { gift_minutes: s.gift_minutes + m }); log('package', `هدية ${hrs(m)} على ${s.name}`, { project_id: s.project_id }); }),
    'sub.perk': ({ id, title, qty = 1 }) => tx(() => { const s = need('subs', id, 'الباقة'), t = str(title, 'اسم الهدية', { req: true, max: 120 }), n = int(qty, 'العدد', { min: 1, max: 999 }); ins('perks', { sub_id: s.id, title: t, qty: n, created_at: ts() }); log('package', `امتياز على ${s.name}: ${n} × ${t}`, { project_id: s.project_id }); }),
    // إضافة ساعات للباقة أو خصم ساعات اتصوّرت، بتاريخها. التصحيح بإلغاء البند
    'sub.hours': ({ id, type, minutes, date: d, note }) => tx(() => {
      const s = need('subs', id, 'الباقة'), f = subInfo(s), cut = oneOf(type, ['add', 'cut'], 'النوع') === 'cut', m = int(minutes, 'عدد الساعات', { min: 1, max: 60000 }), at = date(d || today(), 'التاريخ'), n = str(note, 'الملاحظة', { max: 160 });
      if (s.status !== 'active') fail('الباقة دي مقفولة'); if (at > today()) fail('التاريخ لازم يكون النهاردة أو قبل كده');
      if (cut && m > f.left) fail(`المتبقي في الباقة ${hrs(f.left)} بس، ومش هينفع يتخصم ${hrs(m)}.`, 'NO_HOURS', { left: f.left });
      const x = ins('sub_hours', { sub_id: s.id, minutes: cut ? -m : m, date: at, note: n, created_at: ts() });
      log('package', `${cut ? 'اتخصم' : 'اتضاف'} ${hrs(m)} ${cut ? 'من' : 'على'} ${s.name} بتاريخ ${dayName(at)} ${at}${n ? ` (${n})` : ''}، والمتبقي ${hrs(subInfo(s).left)}`, { project_id: s.project_id }); return { id: x };
    }),
    'sub.unhours': ({ id }) => tx(() => {
      const x = need('sub_hours', id, 'البند'), s = need('subs', x.sub_id, 'الباقة'); if (x.void) return; if (s.status !== 'active') fail('الباقة دي مقفولة');
      if (x.minutes > subInfo(s).left) fail('الساعات دي اتستخدم منها، فماينفعش تتلغي.');
      upd('sub_hours', x.id, { void: 1 }); log('package', `اتلغى ${x.minutes < 0 ? 'خصم' : 'إضافة'} ${hrs(Math.abs(x.minutes))} بتاريخ ${x.date} على ${s.name}، والمتبقي ${hrs(subInfo(s).left)}`, { project_id: s.project_id });
    }),
    'sub.loose': ({ id }) => looseOf(need('subs', id, 'الباقة')),
    // حجوزات اتحسبت بالسعر العادي وتتنقل على الباقة: مبلغها يتشال من الحساب وساعاتها تتخصم. يا كلهم يا ولا واحد
    'sub.move': ({ id, bookings }) => tx(() => {
      const s = need('subs', id, 'الباقة'), l = looseOf(s).filter((b) => (bookings || []).includes(b.id)); if (!l.length) fail('اختار حجز واحد على الأقل');
      for (const b of l) api['booking.save']({ id: b.id, project_id: b.project_id, service_id: b.service_id, sub_id: s.id, date: b.start_at.slice(0, 10), from: b.start_at.slice(11, 16), to: b.end_at.slice(11, 16), addons: addonsOf(b.id), notes: b.notes, force: true, move: true });
    }),
    'perk.use': ({ id }) => tx(() => {
      const k = need('perks', id, 'الهدية'), s = need('subs', k.sub_id, 'الباقة'); if (k.used >= k.qty) fail('الهدية دي اتستخدمت كلها');
      upd('perks', k.id, { used: k.used + 1 }); ins('tasks', { project_id: s.project_id, title: `${k.title} (هدية)`, created_at: ts() });
      log('package', `استخدم هدية "${k.title}" (${k.used + 1} من ${k.qty})`, { project_id: s.project_id });
    }),
    'sub.close': ({ id, cancel }) => tx(() => {
      const s = need('subs', id, 'الباقة'), f = subInfo(s); if (s.status !== 'active') fail('الباقة مقفولة بالفعل');
      if (cancel) {
        if (f.used) fail(`الباقة اتحجز منها ${hrs(f.used)}، فماينفعش تتلغي. تقدر تقفلها بدل ما تلغيها.`);
        if (f.paid) fail(`العميل دافع ${egp(f.paid)} في الباقة. الغي الدفعة أو رجّعها الأول.`);
        run('UPDATE charges SET void=1 WHERE sub_id=?', s.id);
      } else if (get("SELECT 1 x FROM bookings WHERE sub_id=? AND status='booked' LIMIT 1", s.id)) fail('فيه حجوزات لسه مفتوحة على الباقة دي');
      upd('subs', s.id, { status: cancel ? 'cancelled' : 'ended' }); log('package', `${cancel ? 'إلغاء' : 'قفل'} ${s.name}${!cancel && f.left ? ` وفاضل فيها ${hrs(f.left)}` : ''}`, { project_id: s.project_id });
    }),

    // ---------- الباقات الشهرية ----------
    'monthly.save': (i) => tx(() => {
      const old = i.id ? need('monthly', i.id, 'الباقة') : null; if (old && old.status !== 'active') fail('الباقة دي مقفولة');
      const v = { name: str(i.name, 'اسم الباقة', { req: true, max: 120 }), months: int(i.months, 'عدد الشهور', { min: 1, max: 60 }), price: int(i.price, 'سعر الشهر', { min: 1 }), start_date: date(i.start_date, 'بداية الباقة') }, total = v.months * v.price;
      const have = old ? all('SELECT * FROM monthly_items WHERE monthly_id=?', old.id) : [];
      const items = (i.items || []).map((x) => ({ id: x.id || null, title: str(x.title, 'اسم البند', { req: true, max: 120 }), qty: int(x.qty, 'عدد البند', { min: 1, max: 9999 }) })); if (!items.length) fail('ضيف بند واحد على الأقل في محتويات الباقة');
      for (const x of items) if (x.id) { const h = have.find((y) => y.id === x.id) || fail('البند مش موجود', 'NOT_FOUND'); if (x.qty < h.done) fail(`"${x.title}" خلص منه ${h.done}، فالعدد مايقلش عن كده`); }
      if (old) { const f = monthlyInfo(old); if (total < f.paid) fail(`العميل دافع ${egp(f.paid)}، والإجمالي الجديد ${egp(total)}. رجّع الفرق الأول.`); }
      const id = old ? old.id : ins('monthly', { ...v, project_id: need('projects', i.project_id, 'المشروع').id, created_at: ts() }), project_id = old ? old.project_id : i.project_id;
      const line = { title: v.name, qty: v.months, unit_price: v.price, amount: total };
      if (old) { upd('monthly', id, v); run('UPDATE charges SET title=?, qty=?, unit_price=?, amount=? WHERE monthly_id=?', ...Object.values(line), id); } else ins('charges', { project_id, monthly_id: id, kind: 'monthly', ...line, created_at: ts() });
      for (const h of have) if (!items.some((x) => x.id === h.id)) run('DELETE FROM monthly_items WHERE id=?', h.id);
      for (const { id: k, ...x } of items) if (k) upd('monthly_items', k, x); else ins('monthly_items', { monthly_id: id, ...x });
      log('package', `${old ? 'تعديل' : 'باقة شهرية جديدة:'} ${v.name}، ${monthsAr(v.months)} × ${egp(v.price)} = ${egp(total)}. المحتويات: ${items.map((x) => `${x.qty} ${x.title}`).join('، ')}`, { project_id }); return { id };
    }),
    // by للزيادة والنقص بواحد، و done للرقم المكتوب
    'monthly.done': ({ item_id, by, done }) => tx(() => {
      const x = need('monthly_items', item_id, 'البند'), m = need('monthly', x.monthly_id, 'الباقة'); if (m.status !== 'active') fail('الباقة دي مقفولة');
      const n = int(by ? x.done + by : done, 'العدد اللي خلص'); if (n > x.qty) fail(`"${x.title}" عدده ${x.qty} بس في الباقة. لو زاد، عدّل الباقة الأول.`); if (n === x.done) return;
      upd('monthly_items', x.id, { done: n }); log('package', `${m.name}: "${x.title}" خلص منه ${n} من ${x.qty}`, { project_id: m.project_id });
    }),
    'monthly.close': ({ id, cancel }) => tx(() => {
      const m = need('monthly', id, 'الباقة'), f = monthlyInfo(m); if (m.status !== 'active') fail('الباقة مقفولة بالفعل');
      if (cancel) { if (f.paid) fail(`العميل دافع ${egp(f.paid)} في الباقة. الغي الدفعة أو رجّعها الأول.`); run('UPDATE charges SET void=1 WHERE monthly_id=?', m.id); }
      upd('monthly', m.id, { status: cancel ? 'cancelled' : 'ended' }); log('package', `${cancel ? 'إلغاء' : 'قفل'} ${m.name}`, { project_id: m.project_id });
    }),

    // ---------- الحجوزات ----------
    'booking.quote': (i) => {
      const old = i.id ? need('bookings', i.id, 'الحجز') : null; const r = plan(i, old);
      return { minutes: r.minutes, lines: r.lines, total: r.total, unit_price: r.unit_price, sub: r.sub && { name: r.sub.name, left_before: r.left_after + r.minutes, left_after: r.left_after }, next_day: r.end_at.slice(0, 10) !== i.date, conflicts: r.service.external ? [] : conflicts(r.start_at, r.end_at, i.id || 0).map((b) => ({ client: b.client, project: b.project, start_at: b.start_at, end_at: b.end_at })) };
    },
    'booking.save': (i) => tx(() => {
      const old = i.id ? need('bookings', i.id, 'الحجز') : null;
      if (old && ['cancelled', 'noshow'].includes(old.status)) fail('الحجز ده مقفول. اعمل حجز جديد.');
      if (old && old.project_id !== i.project_id) fail('ماينفعش تنقل الحجز لمشروع تاني. الغيه واحجز من المشروع التاني.');
      const tm = i.timer_id ? need('timers', i.timer_id, 'الوقت') : null; if (tm && tm.status !== 'review') fail('الوقت ده اتسجل خلاص');
      const r = plan(i, old);
      if (!r.service.external && !i.outside && !i.force) { const c = conflicts(r.start_at, r.end_at, i.id || 0); if (c.length) fail(`الوقت ده محجوز لـ ${c.map((b) => `${b.client} (${t12(b.start_at)} - ${t12(b.end_at)})`).join('، ')}`, 'CONFLICT'); }
      const v = { service_id: r.service.id, sub_id: r.sub ? r.sub.id : null, start_at: r.start_at, end_at: r.end_at, minutes: r.minutes, pause: r.pause, unit_price: r.unit_price, qty: r.qty, profile_id: r.profile ? r.profile.id : null, pct: r.pct, extra_hour: r.extra_hour ?? null, external: +!!(r.service.external || i.outside || (old && old.service_id === r.service.id && old.external)), notes: str(i.notes, 'الملاحظات') };
      let id = i.id;
      if (old) { upd('bookings', id, v); run('UPDATE charges SET void=1 WHERE booking_id=?', id); } else id = ins('bookings', { ...v, project_id: r.project.id, created_at: ts() });
      for (const l of r.lines) ins('charges', { project_id: r.project.id, booking_id: id, service_id: l.kind === 'addon' ? null : r.service.id, ...l, created_at: ts() });
      run('DELETE FROM booking_addons WHERE booking_id=?', id); for (const x of r.addons) ins('booking_addons', { booking_id: id, ...x });
      writeTasks(id, r);
      log('booking', `${old ? 'تعديل حجز' : 'حجز'} ${r.service.name}، ${when(r)} (${hrs(r.minutes)}${r.pause ? `، غير استراحة ${hrs(r.pause)}` : ''}). ${r.sub ? `اتخصم من ${r.sub.name}، والمتبقي ${hrs(r.left_after)}${r.total ? `، وإضافات على الحساب ${egp(r.total)}` : ''}` : `اتضاف على الحساب ${egp(r.total)}`}`, { project_id: r.project.id });
      if (tm) { upd('timers', tm.id, { status: 'done', booking_id: id }); api['booking.status']({ id, status: 'done' }); }
      return { id };
    }),
    'booking.status': ({ id, status }) => tx(() => {
      const b = need('bookings', id, 'الحجز'); oneOf(status, Object.keys(B_STATUS), 'الحالة'); if (b.status === status) return;
      if (b.status === 'cancelled') fail('الحجز ملغي. اعمل حجز جديد.');
      upd('bookings', b.id, { status });
      let extra = '';
      if (status === 'cancelled') {
        run('UPDATE charges SET void=1 WHERE booking_id=?', b.id); run("DELETE FROM tasks WHERE booking_id=? AND status='todo'", b.id);
        extra = b.sub_id ? ` ورجعت ${hrs(b.minutes)} للباقة` : ' واتشال من الحساب';
      } else if (status === 'noshow') extra = b.sub_id ? ' والساعات فضلت مخصومة' : ' والمبلغ فضل على الحساب';
      log('booking', `حجز ${when(b)} بقى: ${B_STATUS[status]}${extra}`, { project_id: b.project_id });
    }),
    'booking.list': (f) => { const [a, z] = rangeOf(f); return all(`${BSEL} WHERE b.end_at>? AND b.start_at<? ORDER BY b.start_at`, a, z); },
    'booking.get': ({ id }) => { const b = get(`${BSEL} WHERE b.id=?`, id) || fail('الحجز مش موجود', 'NOT_FOUND'); return { ...b, resumable: resumable(b), addons: addonsOf(id), lines: all('SELECT * FROM charges WHERE booking_id=? AND void=0 ORDER BY id', id) }; },

    // ---------- خدمات وخصومات على الحساب ----------
    'charge.add': (i) => tx(() => {
      const p = need('projects', i.project_id, 'المشروع');
      if (i.addon_id) { const l = addonLine(need('addons', i.addon_id, 'الإضافة'), int(i.qty ?? 1, 'العدد', { min: 1, max: 9999 })); const id = ins('charges', { project_id: p.id, ...l, created_at: ts() }); log('charge', `"${l.title}" اتضافت على الحساب بـ ${egp(l.amount)}`, { project_id: p.id }); return { id }; }
      const s = i.service_id ? need('services', i.service_id, 'الخدمة') : null;
      const title = str(i.title || (s && s.name), 'اسم الخدمة', { req: true, max: 160 }), qty = int(i.qty ?? 1, 'العدد', { min: 1, max: 9999 });
      const unit = int(i.unit_price, 'السعر', { nul: true }) ?? (s && s.price) ?? fail('اكتب سعر الخدمة', 'NO_PRICE');
      const id = ins('charges', { project_id: p.id, service_id: s ? s.id : null, kind: 'extra', title, qty, unit_price: unit, amount: unit * qty, created_at: ts() });
      if (i.task) for (let k = 0; k < Math.min(qty, 100); k++) ins('tasks', { project_id: p.id, charge_id: id, title: qty > 1 ? `${title} (${k + 1})` : title, due_date: date(i.due_date, 'تاريخ التسليم', true), created_at: ts() });
      log('charge', `خدمة "${title}"${qty > 1 ? ` × ${qty}` : ''} اتضافت على الحساب بـ ${egp(unit * qty)}`, { project_id: p.id }); return { id };
    }),
    // حساب قديم: بيدخل في حساب العميل والمتبقي عليه، ومابيتحسبش دخل ولا شغل جديد في الماليات
    'old.add': (i) => tx(() => {
      const credit = oneOf(i.type || 'debt', ['debt', 'credit'], 'نوع الحساب') === 'credit', sum = int(i.total, credit ? 'مبلغ الرصيد' : 'إجمالي الحساب القديم', { min: 1 }), total = credit ? 0 : sum, paid = credit ? sum : int(i.paid ?? 0, 'المدفوع منه', { min: 0 }), name = credit ? 'رصيد قديم للعميل' : 'حساب قديم', note = str(i.note, 'الملاحظة', { max: 160 }), d = date(i.date || today(), 'التاريخ');
      if (!credit && paid > total) fail('المدفوع أكبر من إجمالي الحساب القديم'); if (d > today()) fail('تاريخ الحساب القديم لازم يكون فات');
      const client_id = i.client_id ? need('clients', i.client_id, 'العميل').id : api['client.save']({ name: i.name, phone: i.phone }).id, at = d === today() ? ts() : `${d} 00:00:00`;
      const project_id = get("SELECT id FROM projects WHERE client_id=? AND name='حساب قديم' AND status<>'cancelled'", client_id)?.id ?? ins('projects', { client_id, name: 'حساب قديم', status: 'done', notes: '', created_at: ts() });
      const id = ins('charges', { project_id, kind: 'old', title: note ? `${name}: ${note}` : name, unit_price: total, amount: total, created_at: at });
      if (paid) ins('payments', { group_id: crypto.randomUUID(), project_id, amount: paid, method: 'cash', old: id, created_at: at });
      log('charge', credit ? `${name}${note ? ` (${note})` : ''}: ${egp(paid)}` : `مديونية قديمة${note ? ` (${note})` : ''}: الإجمالي ${egp(total)}، المدفوع منه ${egp(paid)}، الباقي ${egp(total - paid)}`, { project_id }); return { id, client_id, project_id };
    }),
    'charge.discount': (i) => tx(() => {
      const p = need('projects', i.project_id, 'المشروع'), a = int(i.amount, 'الخصم', { min: 1 }), why = str(i.reason, 'السبب', { max: 160 });
      if (a > balance(p.id).total) fail('الخصم أكبر من إجمالي حساب المشروع');
      ins('charges', { project_id: p.id, kind: 'discount', title: `خصم${why ? `: ${why}` : ''}`, unit_price: -a, amount: -a, created_at: ts() }); log('charge', `خصم ${egp(a)}${why ? ` (${why})` : ''}`, { project_id: p.id });
    }),
    'charge.void': ({ id }) => tx(() => {
      const c = need('charges', id, 'البند'); if (c.booking_id || c.sub_id || c.monthly_id) fail('البند ده تبع حجز أو باقة. عدّله من مكانه.'); if (c.void) fail('البند ملغي بالفعل');
      upd('charges', c.id, { void: 1 }); run('UPDATE payments SET void=1 WHERE old=?', c.id); run("DELETE FROM tasks WHERE charge_id=? AND status='todo'", c.id); log('charge', `إلغاء بند "${c.title}" بـ ${egp(c.amount)}`, { project_id: c.project_id });
    }),

    // ---------- الفلوس ----------
    'payment.add': (i) => {
      const method = oneOf(i.method, METHODS, 'طريقة الدفع');
      const splits = (i.splits || [{ project_id: i.project_id, amount: i.amount }]).filter((s) => s.amount);
      if (!splits.length) fail('اكتب المبلغ');
      splits.forEach((s) => int(s.amount, 'المبلغ', { min: 1 }));
      if (method !== 'cash' && settings().require_receipt && !i.receipt) fail(`الدفع بـ ${METHOD_AR[method]} لازم معاه صورة الوصل`, 'RECEIPT');
      const receipt = saveReceipt(i.receipt);
      try {
        return tx(() => {
          const group_id = crypto.randomUUID(), at = ts(); let client = null;
          for (const s of splits) {
            const p = need('projects', s.project_id, 'المشروع'); if (client && client !== p.client_id) fail('المشاريع دي مش لنفس العميل'); client = p.client_id;
            let left = s.amount; const put = (sub_id, amount, monthly_id = null) => ins('payments', { group_id, project_id: p.id, sub_id, monthly_id, amount, method, receipt, note: str(i.note, 'ملاحظة'), created_at: at });
            const one = /^m\d+$/.test(i.target || '') ? +i.target.slice(1) : 0; // دفعة على باقة شهرية معينة
            const toMonthly = () => { for (const row of all("SELECT * FROM monthly WHERE project_id=? AND status<>'cancelled' ORDER BY id", p.id)) { if (one && row.id !== one) continue; const a = Math.min(left, Math.max(0, monthlyInfo(row).due)); if (a) { put(null, a, row.id); left -= a; } } };
            if (one) toMonthly();
            // الفلوس بتروح للباقة الأول عشان الحجز يفتح، والباقي على حساب المشروع
            if (i.target !== 'general' && !one) for (const row of all("SELECT * FROM subs WHERE project_id=? AND status<>'cancelled' ORDER BY id", p.id)) {
              if (!left) break; const f = subInfo(row); const a = Math.min(left, Math.max(0, f.due)); if (a) { put(row.id, a); left -= a; }
            }
            if (i.target !== 'general' && !one) toMonthly();
            if (left) put(null, left);
            const bal = balance(p.id);
            log('payment', `دفع ${egp(s.amount)} ${METHOD_AR[method]}. ${bal.due > 0 ? `الباقي ${egp(bal.due)}` : bal.due < 0 ? `ليه رصيد ${egp(-bal.due)}` : 'الحساب خالص'}`, { project_id: p.id });
          }
          return { group_id };
        });
      } catch (e) { if (receipt) fs.rmSync(path.join(dir, 'receipts', receipt), { force: true }); throw e; }
    },
    'payment.refund': (i) => tx(() => {
      const p = need('projects', i.project_id, 'المشروع'), a = int(i.amount, 'المبلغ', { min: 1 }), method = oneOf(i.method, METHODS, 'طريقة الدفع'), b = balance(p.id);
      if (a > b.paid) fail(`العميل دافع ${egp(b.paid)} بس في المشروع ده`);
      const group_id = crypto.randomUUID(); let left = a; const put = (sub_id, x, monthly_id = null) => ins('payments', { group_id, project_id: p.id, sub_id, monthly_id, amount: -x, method, note: str(i.note, 'السبب'), created_at: ts() });
      const free = get('SELECT COALESCE(SUM(amount),0) v FROM payments WHERE project_id=? AND sub_id IS NULL AND monthly_id IS NULL AND void=0', p.id).v;
      const x = Math.min(left, Math.max(0, free)); if (x) { put(null, x); left -= x; }
      for (const row of all('SELECT * FROM subs WHERE project_id=? ORDER BY id DESC', p.id)) { if (!left) break; const y = Math.min(left, Math.max(0, subInfo(row).paid)); if (y) { put(row.id, y); left -= y; } }
      for (const row of all('SELECT * FROM monthly WHERE project_id=? ORDER BY id DESC', p.id)) { if (!left) break; const y = Math.min(left, Math.max(0, monthlyInfo(row).paid)); if (y) { put(null, y, row.id); left -= y; } }
      log('payment', `رجّعت للعميل ${egp(a)} ${METHOD_AR[method]}${i.note ? ` (${str(i.note, 'السبب')})` : ''}`, { project_id: p.id });
    }),
    'payment.void': ({ group_id }) => tx(() => {
      const rows = all('SELECT * FROM payments WHERE group_id=? AND void=0', String(group_id)); if (!rows.length) fail('الدفعة مش موجودة أو ملغية');
      run('UPDATE payments SET void=1 WHERE group_id=?', String(group_id));
      for (const pid of new Set(rows.map((r) => r.project_id))) log('payment', `إلغاء دفعة ${egp(rows.filter((r) => r.project_id === pid).reduce((a, r) => a + r.amount, 0))} بتاريخ ${rows[0].created_at.slice(0, 16)}`, { project_id: pid });
    }),
    'receipt.path': ({ name }) => { if (!/^[\w-]+\.(jpg|png|webp|pdf)$/.test(name || '')) fail('الوصل مش موجود'); const f = path.join(dir, 'receipts', name); if (!fs.existsSync(f)) fail('ملف الوصل مش موجود'); return f; },
    'expense.save': (i) => tx(() => {
      const v = { title: str(i.title, 'بيان المصروف', { req: true, max: 160 }), category: str(i.category, 'النوع', { max: 60 }) || 'أخرى', amount: int(i.amount, 'المبلغ', { min: 1 }), method: oneOf(i.method, METHODS, 'طريقة الدفع'), project_id: i.project_id ? need('projects', i.project_id, 'المشروع').id : null, date: date(i.date, 'التاريخ') };
      const id = ins('expenses', { ...v, created_at: ts() }); log('expense', `مصروف ${egp(v.amount)}: ${v.title}`, { project_id: v.project_id }); return { id };
    }),
    'expense.void': ({ id }) => tx(() => { const e = need('expenses', id, 'المصروف'); if (e.void) fail('المصروف ملغي بالفعل'); upd('expenses', e.id, { void: 1 }); log('expense', `إلغاء مصروف ${egp(e.amount)}: ${e.title}`, { project_id: e.project_id }); }),

    'finance.get': (f) => {
      const [a, z] = rangeOf(f);
      const payments = all('SELECT y.group_id, y.created_at, y.method, y.receipt, y.note, y.void, SUM(y.amount) amount, c.id client_id, c.name client, group_concat(DISTINCT p.name) projects FROM payments y JOIN projects p ON p.id=y.project_id JOIN clients c ON c.id=p.client_id WHERE y.old IS NULL AND y.created_at>=? AND y.created_at<? GROUP BY y.group_id ORDER BY MAX(y.id) DESC', a, z);
      const expenses = all('SELECT e.*, p.name project, c.name client FROM expenses e LEFT JOIN projects p ON p.id=e.project_id LEFT JOIN clients c ON c.id=p.client_id WHERE e.date>=? AND e.date<? ORDER BY e.date DESC, e.id DESC', a, z);
      const ok = payments.filter((p) => !p.void), exp = expenses.filter((e) => !e.void); const sum = (l) => l.reduce((t, x) => t + x.amount, 0);
      const charged = get("SELECT COALESCE(SUM(amount),0) v FROM charges WHERE void=0 AND kind<>'old' AND created_at>=? AND created_at<?", a, z).v;
      const byMethod = METHODS.map((m) => ({ method: m, in: sum(ok.filter((p) => p.method === m)), out: sum(exp.filter((e) => e.method === m)) }));
      const months = {}; const mo = (k) => (months[k] ||= { month: k, in: 0, out: 0 });
      for (const r of all("SELECT substr(created_at,1,7) m, SUM(amount) v FROM payments WHERE void=0 AND old IS NULL GROUP BY m")) mo(r.m).in = r.v;
      for (const r of all("SELECT substr(date,1,7) m, SUM(amount) v FROM expenses WHERE void=0 GROUP BY m")) mo(r.m).out = r.v;
      const cats = {}; for (const e of exp) cats[e.category] = (cats[e.category] || 0) + e.amount;
      const debts = {};
      for (const p of all('SELECT p.id, p.name, p.status, c.id client_id, c.name client, c.phone, (SELECT MAX(created_at) FROM payments y WHERE y.project_id=p.id AND y.void=0 AND y.amount>0) last_paid FROM projects p JOIN clients c ON c.id=p.client_id')) {
        const b = balance(p.id); if (!b.total && !b.paid) continue;
        const d = (debts[p.client_id] ||= { client_id: p.client_id, client: p.client, phone: p.phone, total: 0, paid: 0, due: 0, last_paid: null, projects: [] });
        d.total += b.total; d.paid += b.paid; d.due += b.due; if (p.last_paid > (d.last_paid || '')) d.last_paid = p.last_paid; d.projects.push({ id: p.id, name: p.name, status: p.status, ...b });
      }
      const accounts = Object.values(debts).sort((x, y) => y.due - x.due);
      const byService = all("SELECT CASE WHEN h.kind='package' OR h.sub_id IS NOT NULL OR h.monthly_id IS NOT NULL THEN 'باقات' WHEN h.kind='addon' THEN 'إضافات تصوير' ELSE COALESCE(s.name, CASE WHEN h.kind='discount' THEN 'خصومات' ELSE 'خدمات إضافية' END) END name, SUM(h.amount) amount FROM charges h LEFT JOIN services s ON s.id=h.service_id WHERE h.void=0 AND h.kind<>'old' AND h.created_at>=? AND h.created_at<? GROUP BY 1 ORDER BY 2 DESC", a, z);
      return { charged, collected: sum(ok), spent: sum(exp), net: sum(ok) - sum(exp), owed: accounts.reduce((t, x) => t + Math.max(0, x.due), 0), credit: accounts.reduce((t, x) => t + Math.max(0, -x.due), 0), byMethod, months: Object.values(months).sort((x, y) => (x.month < y.month ? -1 : 1)).slice(-12), cats: Object.entries(cats).map(([name, amount]) => ({ name, amount })).sort((x, y) => y.amount - x.amount), byService, payments, expenses, accounts, monthly: all("SELECT * FROM monthly WHERE status='active' ORDER BY id DESC").map(monthlyInfo), subs: all("SELECT s.*, c.name client, c.id client_id FROM subs s JOIN projects p ON p.id=s.project_id JOIN clients c ON c.id=p.client_id WHERE s.status='active' ORDER BY s.id DESC").map((s) => ({ ...subInfo(s), client: s.client, client_id: s.client_id })) };
    },

    // ---------- التحليلات ----------
    'analytics.get': (f) => {
      const [a, z] = rangeOf(f);
      const rows = all(`${BSEL} WHERE b.start_at>=? AND b.start_at<?`, a, z); const ok = rows.filter((b) => b.status === 'booked' || b.status === 'done');
      const heat = Array.from({ length: 7 }, () => Array(24).fill(0)); const wd = Array.from({ length: 7 }, (_, d) => ({ day: DAYS[d], d, bookings: 0, minutes: 0 }));
      const clients = {}, services = {}, months = {};
      for (const b of ok) {
        const s = toDate(b.start_at), e = toDate(b.end_at); wd[s.getDay()].bookings++; wd[s.getDay()].minutes += b.minutes;
        for (let t = new Date(s); t < e;) { const n = new Date(t); n.setHours(t.getHours() + 1, 0, 0, 0); const stop = n < e ? n : e; heat[t.getDay()][t.getHours()] += Math.round((stop - t) / 60000); t = stop; }
        const c = (clients[b.client_id] ||= { id: b.client_id, name: b.client, bookings: 0, minutes: 0, projects: new Set(), last: '' }); c.bookings++; c.minutes += b.minutes; c.projects.add(b.project_id); if (b.start_at > c.last) c.last = b.start_at;
        const v = (services[b.service_id] ||= { name: b.service, bookings: 0, minutes: 0 }); v.bookings++; v.minutes += b.minutes;
        const m = (months[b.start_at.slice(0, 7)] ||= { month: b.start_at.slice(0, 7), bookings: 0, minutes: 0 }); m.bookings++; m.minutes += b.minutes;
      }
      const paid = Object.fromEntries(all('SELECT p.client_id c, SUM(y.amount) v FROM payments y JOIN projects p ON p.id=y.project_id WHERE y.void=0 AND y.old IS NULL AND y.created_at>=? AND y.created_at<? GROUP BY 1', a, z).map((r) => [r.c, r.v]));
      const hours = Array.from({ length: 24 }, (_, h) => ({ h, minutes: heat.reduce((t, d) => t + d[h], 0) }));
      const n = (s) => rows.filter((b) => b.status === s).length;
      return { bookings: ok.length, minutes: ok.reduce((t, b) => t + b.minutes, 0), cancelled: n('cancelled'), noshow: n('noshow'), all: rows.length, weekdays: wd, hours, heat, clients: Object.values(clients).map((c) => ({ ...c, projects: c.projects.size, paid: paid[c.id] || 0 })).sort((x, y) => y.minutes - x.minutes || y.bookings - x.bookings), services: Object.values(services).sort((x, y) => y.minutes - x.minutes), months: Object.values(months).sort((x, y) => (x.month < y.month ? -1 : 1)) };
    },

    // ---------- التسليمات والرئيسية والسجل ----------
    'task.list': ({ open: o = true } = {}) => all(`SELECT t.*, p.name project, c.name client, c.id client_id FROM tasks t JOIN projects p ON p.id=t.project_id JOIN clients c ON c.id=p.client_id ${o ? "WHERE t.status<>'delivered'" : ''} ORDER BY t.due_date IS NULL, t.due_date, t.id`),
    'task.save': (i) => tx(() => {
      const v = { title: str(i.title, 'اسم التسليم', { req: true, max: 160 }), due_date: date(i.due_date, 'تاريخ التسليم', true), status: oneOf(i.status || 'todo', Object.keys(T_STATUS), 'الحالة') };
      if (i.id) { const t = need('tasks', i.id, 'التسليم'); upd('tasks', t.id, v); log('task', t.status !== v.status ? `"${v.title}" بقى: ${T_STATUS[v.status]}` : `تعديل تسليم "${v.title}"${v.due_date ? ` (ميعاده ${v.due_date})` : ''}`, { project_id: t.project_id }); return { id: t.id }; }
      const p = need('projects', i.project_id, 'المشروع'); const id = ins('tasks', { ...v, project_id: p.id, created_at: ts() }); log('task', `تسليم جديد "${v.title}"`, { project_id: p.id }); return { id };
    }),
    // ---------- التذكيرات ----------
    'rem.list': (f) => { const [a, z] = rangeOf(f); return all(`${RSEL} WHERE r.status<>'cancelled' AND r.at>=? AND r.at<? ORDER BY r.at`, a, z); },
    'rem.due': () => all(`${RSEL} WHERE r.status='open' AND r.alerts>0 AND r.at<=? ORDER BY r.at`, ts()),
    'rem.next': () => get(`${RSEL} WHERE r.status='open' ORDER BY r.at LIMIT 1`) || null,
    'rem.save': (i) => tx(() => {
      const v = { title: str(i.title, 'التذكير بإيه', { req: true, max: 160 }), note: str(i.note, 'ملاحظة'), client_id: i.client_id ? need('clients', i.client_id, 'العميل').id : null };
      if (i.id) { const r = need('reminders', i.id, 'التذكير'); if (`${i.date} ${i.time}:00` !== r.at) Object.assign(v, { at: remAt(i.date, i.time), status: 'open', alerts: 0, alert_at: null }); upd('reminders', r.id, v); log('reminder', `تعديل تذكير "${v.title}"، ميعاده ${remWhen(v.at || r.at)}`, { client_id: v.client_id }); return { id: r.id }; }
      v.at = remAt(i.date, i.time); const id = ins('reminders', { ...v, created_at: ts() }); log('reminder', `تذكير جديد "${v.title}"، ميعاده ${remWhen(v.at)}`, { client_id: v.client_id }); return { id };
    }),
    'rem.status': ({ id, status }) => tx(() => { const r = need('reminders', id, 'التذكير'); oneOf(status, ['done', 'cancelled'], 'الحالة'); if (r.status === status) return { id: r.id }; upd('reminders', r.id, { status }); log('reminder', status === 'done' ? `تأكيد تذكير "${r.title}"` : `إلغاء تذكير "${r.title}"`, { client_id: r.client_id }); return { id: r.id }; }),
    'rem.move': (i) => tx(() => {
      const r = need('reminders', i.id, 'التذكير'); let at; if (i.minutes) { const d = now(); d.setSeconds(0, 0); at = stamp(new Date(d.getTime() + int(i.minutes, 'المدة', { min: 1, max: 60 * 24 * 365 }) * 60000)); } else at = remAt(i.date, i.time);
      upd('reminders', r.id, { at, status: 'open', alerts: 0, alert_at: null }); log('reminder', `ترحيل تذكير "${r.title}" من ${remWhen(r.at)} لـ ${remWhen(at)}`, { client_id: r.client_id }); return { id: r.id, at };
    }),
    // الرئيسية من غير أي أرقام مالية، زي ما اتطلب
    'home.get': () => {
      const d = today(), n = ts(), t = addDays(d, 1); const strip = ({ amount, unit_price, ...b }) => b;
      const st = settings();
      return { today: d, now: n, day: dayName(d), reminders: all(`${RSEL} WHERE r.status='open' AND r.at<? ORDER BY r.at`, addDays(d, 2)), bookings: all(`${BSEL} WHERE b.end_at>? AND b.start_at<? AND b.status<>'cancelled' ORDER BY b.start_at`, d, t).map(strip), tomorrow: all(`${BSEL} WHERE b.start_at>=? AND b.start_at<? AND b.status<>'cancelled' ORDER BY b.start_at`, t, addDays(d, 2)).map(strip), open_past: all(`${BSEL} WHERE b.end_at<? AND b.status='booked' ORDER BY b.start_at`, n).map(strip), tasks: api['task.list']().filter((x) => x.due_date && x.due_date <= addDays(d, 3)), undated: get("SELECT COUNT(*) n FROM tasks WHERE status<>'delivered' AND due_date IS NULL").n, low: all("SELECT s.*, c.name client, c.id client_id FROM subs s JOIN projects p ON p.id=s.project_id JOIN clients c ON c.id=p.client_id WHERE s.status='active'").map((s) => ({ ...subInfo(s), client: s.client, client_id: s.client_id })).filter((s) => s.left <= st.low_minutes).map((s) => ({ id: s.id, name: s.name, client: s.client, client_id: s.client_id, left: s.left })), missing: get('SELECT (SELECT COUNT(*) FROM services WHERE active=1 AND price IS NULL)+(SELECT COUNT(*) FROM plans WHERE active=1 AND price IS NULL) n').n };
    },
    'log.list': ({ from, to, type = '', q: text = '', limit = 500 } = {}) => { const [a, z] = rangeOf({ from, to }); const s = `%${str(text, 'البحث')}%`; return all("SELECT l.*, c.name client, p.name project FROM log l LEFT JOIN clients c ON c.id=l.client_id LEFT JOIN projects p ON p.id=l.project_id WHERE l.at>=? AND l.at<? AND (?='' OR l.type=?) AND (l.text LIKE ? OR c.name LIKE ? OR p.name LIKE ?) ORDER BY l.id DESC LIMIT ?", a, z, type, type, s, s, s, limit); },
    'search': ({ q: text }) => { const s = str(text, 'البحث').toLowerCase(); if (!s) return []; return api['client.list']({ q: s }).slice(0, 8).map((c) => ({ id: c.id, name: c.name, phone: c.phone, kind: c.kind, projects: all('SELECT id,name FROM projects WHERE client_id=? ORDER BY id DESC', c.id) })); },
  };

  // ---------- تسجيل الدخول (بيتنادى من main.js بس، مش من الواجهة مباشرة) ----------
  let fails = 0, until = 0;
  const auth = {
    login: ({ name, pass } = {}) => {
      const left = Math.ceil((until - now().getTime()) / 1000); if (left > 0) fail(`محاولات كتير غلط. استنى ${left} ثانية وجرب تاني.`, 'LOCKED');
      const u = get('SELECT * FROM users WHERE name=?', str(name, 'اسم المستخدم', { req: true, max: 60 })), p = String(pass ?? ''); if (!p) fail('اكتب كلمة السر');
      const ok = crypto.timingSafeEqual(Buffer.from(hashPass(p.slice(0, 200), u ? u.salt : ADMIN.salt), 'hex'), Buffer.from(u ? u.hash : ADMIN.hash, 'hex')) && !!u;
      if (!ok) { if (++fails >= 5) { fails = 0; until = now().getTime() + 30000; tx(() => log('login', '5 محاولات دخول غلط، والدخول اتقفل 30 ثانية')); } fail('اسم المستخدم أو كلمة السر غلط', 'LOGIN'); }
      fails = 0; tx(() => log('login', `${u.name} سجّل دخول`)); return { id: u.id, name: u.name };
    },
    change: (id, { old, pass } = {}) => {
      const u = need('users', id, 'الحساب'); if (hashPass(String(old ?? '').slice(0, 200), u.salt) !== u.hash) fail('كلمة السر الحالية غلط', 'LOGIN');
      if (String(pass ?? '').length < 6) fail('كلمة السر الجديدة لازم تكون 6 حروف أو أرقام على الأقل'); if (String(pass).length > 200) fail('كلمة السر أطول من اللازم');
      const salt = crypto.randomBytes(16).toString('hex'); tx(() => { upd('users', u.id, { salt, hash: hashPass(String(pass), salt) }); log('login', `${u.name} غيّر كلمة السر`); });
    },
    mark: (id) => { const u = get('SELECT * FROM users WHERE id=?', id); return u ? { id: u.id, name: u.name, mark: crypto.createHash('sha256').update(`${u.name}|${u.salt}|${u.hash}`).digest('hex') } : null; }, // بيتغير مع كلمة السر، فالدخول المحفوظ القديم يبطل
    dump: () => all('SELECT * FROM users'),
    load: (l) => tx(() => { run('DELETE FROM users'); for (const u of l) ins('users', { ...u }); }), // الرجوع لنسخة قديمة مايغيرش كلمة السر الحالية
  };

  // ---------- التليفون: بيسجّل من بره، والبرنامج بينفذ بنفس قواعده وبساعة التسجيل ----------
  const remote = {
    // كل تسجيل ليه رقم ثابت، فلو وصل مرتين بيتنفذ مرة واحدة
    apply(op) {
      if (get('SELECT 1 x FROM remote_ops WHERE id=?', op.id)) return;
      const done = (ok, msg, ref) => ins('remote_ops', { id: op.id, type: String(op.type).slice(0, 30), ok, msg, ref, at: stamp(new Date(op.at)), created_at: stamp(real()) });
      if (!Number.isFinite(op.at)) op.at = +real(); via = Math.min(op.at, +real());
      let after = null;
      try {
        try { tx(() => { const f = Object.hasOwn(ops, op.type) ? ops[op.type] : fail('التسجيل ده محتاج نسخة أحدث من البرنامج'); const r = f(op) || {}; done(1, r.msg || '', r.ref ?? null); after = r.after; }); } catch (e) {
          const msg = e instanceof AppError ? e.message : 'حصل خطأ والتسجيل ماتنفذش'; tx(() => { done(0, msg, null); log('settings', `تسجيل ماتنفذش: ${op.label ? `${String(op.label).slice(0, 120)}. ` : ''}${msg}`); }); if (!(e instanceof AppError)) throw e;
        }
        // الوقت اتقفل خلاص. لو الحساب محتاج قرار بيفضل مستني المراجعة على الكمبيوتر
        if (after) { let msg; try { msg = after(); } catch (e) { msg = `الوقت اتسجل، ومستني مراجعتك على الكمبيوتر: ${e instanceof AppError ? e.message : 'الحساب ماكملش'}`; } run('UPDATE remote_ops SET msg=? WHERE id=?', msg || '', op.id); }
      } finally { via = null; }
    },
    snapshot() {
      const mo = today().slice(0, 7), f = api['finance.get']({ from: `${mo}-01`, to: today() }), acc = new Map(f.accounts.map((a) => [a.client_id, a])), ms = (s) => (s ? +toDate(s) : null);
      return {
        studio: settings().studio_name, receipt: !!settings().require_receipt, min_pct: settings().min_paid_pct,
        clients: all('SELECT id, name, phone FROM clients WHERE archived=0 ORDER BY id DESC').map((c) => ({ ...c, total: acc.get(c.id)?.total || 0, paid: acc.get(c.id)?.paid || 0, due: acc.get(c.id)?.due || 0,
          projects: all("SELECT id, name FROM projects WHERE client_id=? AND status='active' ORDER BY id DESC", c.id).map((p) => ({ ...p, due: balance(p.id).due })),
          subs: subsOfClient(c.id).filter((s) => s.status === 'active').map((s) => ({ id: s.id, name: s.name, service_id: s.service_id, left: s.left, total: s.total_minutes, due: s.due })), hint: all("SELECT b.service_id FROM bookings b JOIN projects p ON p.id=b.project_id WHERE p.client_id=? AND b.status IN ('booked','done') ORDER BY b.start_at DESC LIMIT 1", c.id)[0]?.service_id || null })),
        services: all("SELECT id, name, unit, price, category FROM services WHERE active=1 AND deleted=0 AND category<>'raw' ORDER BY category<>'shoot', sort, id"), plans: all('SELECT id, name, minutes, price, service_id FROM plans WHERE active=1 AND deleted=0 ORDER BY id'),
        timers: all(`${TSEL} WHERE t.status IN ('open','review') ORDER BY t.id`).map((t) => ({ id: t.id, client_id: t.client_id, client: t.client, service_id: t.service_id, service: t.service, start: ms(t.start_at), paused: ms(t.paused_at), rest: t.rest, status: t.status, op: get("SELECT id FROM remote_ops WHERE type='timer.start' AND ref=?", t.id)?.id || null })),
        fin: { month: mo, collected: f.collected, spent: f.spent, net: f.net, owed: f.owed }, pays: f.payments.filter((p) => !p.void).slice(0, 12).map((p) => ({ client: p.client, amount: p.amount, method: p.method, at: ms(p.created_at) })),
        done: all('SELECT id, ok, msg, ref FROM remote_ops ORDER BY rowid DESC LIMIT 200'),
      };
    },
    changes: () => `${get('SELECT total_changes() n').n}|${today()}`,
  };
  const refOf = (x, type, label) => { if (typeof x === 'number') return x; const r = get('SELECT ref FROM remote_ops WHERE id=? AND type=? AND ok=1', String(x), type); return r && r.ref ? r.ref : fail(`${label} ماتسجلش على الكمبيوتر`); };
  const remProject = (op) => {
    const c = need('clients', refOf(op.client, 'client.add', 'العميل'), 'العميل');
    if (op.project_id) { const p = need('projects', op.project_id, 'المشروع'); if (p.client_id === c.id) return p.id; }
    const p = get("SELECT id FROM projects WHERE client_id=? ORDER BY status='active' DESC, id DESC", c.id); return p ? p.id : api['project.save']({ client_id: c.id, name: 'مشروع 1' }).id;
  };
  const remTimer = (op) => { const t = need('timers', refOf(op.timer, 'timer.start', 'الوقت'), 'الوقت'); if (t.status !== 'open') fail('الوقت ده اتقفل على الكمبيوتر خلاص'); return t; };
  const ops = {
    'client.add': (op) => {
      const d = op.phone && get('SELECT * FROM clients WHERE phone=?', String(op.phone).trim()); if (d) return { ref: d.id, msg: `الرقم متسجل قبل كده للعميل "${d.name}"، فاستخدمنا نفس العميل${op.plan_id ? '. الباقة ماتضافتش، ضيفها من صفحته' : ''}` };
      return { ref: api['client.save']({ name: op.name, phone: op.phone, plan_id: op.plan_id || undefined }).id };
    },
    'timer.start': (op) => { const s = op.service_id && get('SELECT id FROM services WHERE id=? AND active=1 AND deleted=0', op.service_id); return { ref: api['timer.start']({ project_id: remProject(op), service_id: s ? s.id : null }).id }; },
    'timer.pause': (op) => api['timer.pause']({ id: remTimer(op).id }),
    'timer.continue': (op) => api['timer.continue']({ id: remTimer(op).id }),
    'timer.drop': (op) => api['timer.drop']({ id: remTimer(op).id }),
    'timer.stop': (op) => { const t = remTimer(op); api['timer.stop']({ id: t.id }); return { ref: t.id, after: () => settle(t.id, op.minutes) }; },
    'pay.add': (op) => { api['payment.add']({ project_id: remProject(op), amount: op.amount, method: op.method, note: op.note, receipt: op.receipt ? Buffer.from(String(op.receipt), 'base64') : null }); },
  };
  // حساب الوقت لوحده: من باقة العميل لو فيها ساعات تكفي، وإلا بسعر الخدمة العادي لو مالوش باقة عليها
  const settle = (id, picked) => tx(() => {
    const t = need('timers', id, 'الوقت'), k = t.booking_id ? get("SELECT * FROM bookings WHERE id=? AND status='booked'", t.booking_id) : null;
    if (t.resume) fail('ده تكملة على حجز قديم'); const service_id = t.service_id || (k && k.service_id) || fail('الخدمة مش متحددة');
    const rest = restOf(t, t.start_at), minutes = picked ? int(picked, 'المدة', { min: 1, max: 1439 }) : worked(t); if (minutes < 1) fail('المدة أقل من دقيقة'); if (minutes + rest >= 1440) fail('الوقت عدّى 24 ساعة');
    const pid = t.project_id, cid = get('SELECT client_id c FROM projects WHERE id=?', pid).c, mine = subsOfClient(cid).filter((s) => s.status === 'active' && s.service_id === service_id).sort((a, z) => (z.project_id === pid) - (a.project_id === pid) || a.id - z.id);
    const same = k && k.service_id === service_id, held = (s) => (same && k.sub_id === s.id ? k.minutes : 0), sub = mine.find((s) => s.left + held(s) >= minutes) || null; if (!sub && mine.length) fail(`باقي في الباقة ${hrs(Math.max(0, mine[0].left + held(mine[0])))} بس، والوقت ${hrs(minutes)}`);
    const from = t.start_at.slice(11, 16), z = (+from.slice(0, 2) * 60 + +from.slice(3) + minutes + rest) % 1440;
    const b = api['booking.save']({ ...(k ? { id: k.id, notes: k.notes, addons: addonsOf(k.id) } : {}), ...(same ? { qty: k.qty, profile_id: k.profile_id, unit_price: sub ? null : k.sub_id ? null : k.unit_price } : {}), project_id: pid, service_id, sub_id: sub ? sub.id : null, date: t.start_at.slice(0, 10), from, to: `${p2(Math.floor(z / 60))}:${p2(z % 60)}`, timer_id: t.id, outside: true, force: true });
    const a = get('SELECT COALESCE(SUM(amount),0) v FROM charges WHERE booking_id=? AND void=0', b.id).v; return sub ? `اتخصم ${hrs(minutes)} من ${sub.name}` : `${hrs(minutes)}، اتضاف على الحساب ${egp(a)}`;
  });

  // ---------- النسخ الاحتياطي ----------
  const backup = (target) => {
    fs.mkdirSync(path.join(target, 'receipts'), { recursive: true });
    const name = `fekra-studio-${ts().slice(0, 10)}.db`, tmp = path.join(target, `${name}.tmp`);
    fs.rmSync(tmp, { force: true }); db.prepare('VACUUM INTO ?').run(tmp); fs.renameSync(tmp, path.join(target, name));
    for (const f of fs.readdirSync(path.join(dir, 'receipts'))) if (!fs.existsSync(path.join(target, 'receipts', f))) fs.copyFileSync(path.join(dir, 'receipts', f), path.join(target, 'receipts', f));
    const old = fs.readdirSync(target).filter((f) => /^fekra-studio-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -30); for (const f of old) fs.rmSync(path.join(target, f));
    return path.join(target, name);
  };
  return { api, auth, remote, tick, db, file, dir, backup, log: (t, x) => tx(() => log(t, x)), close: () => { cache.clear(); db.close(); }, call(method, args) { if (!Object.hasOwn(api, method)) fail('أمر غير معروف'); return api[method](args || {}); } };
}

// فحص ملف نسخة احتياطية قبل ما نرجع منه
function checkBackup(file) {
  let d; try { d = new DatabaseSync(file, { readOnly: true }); if (d.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') return false; d.prepare('SELECT COUNT(*) FROM clients').get(); d.prepare('SELECT COUNT(*) FROM payments').get(); return true; } catch { return false; } finally { try { d && d.close(); } catch {} }
}
module.exports = { open, checkBackup, AppError, stamp, addDays };
