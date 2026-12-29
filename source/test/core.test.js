const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { open, checkBackup } = require('../core');
const PNG = Buffer.from('89504e470d0a1a0a0000', 'hex');
const mk = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fk-')); let t = new Date(2026, 11, 23, 10, 0, 0); const a = open({ dir, now: () => t }); a.set = (d) => { t = d; }; a.c = (m, x) => a.call(m, x); a.no = (m, x, code) => assert.throws(() => a.call(m, x), (e) => (assert.equal(e.code, code, e.message), true)); return a; };
const cl = (a, n = 'أحمد', x = {}) => a.c('client.save', { name: n, ...x });
const bk = (p, x) => ({ project_id: p, service_id: 1, date: '2026-12-24', from: '16:00', to: '18:00', ...x });

test('RAW: مثال التسجيل ساعتين و3 فيديوهات = 1750، و4K و C-Log3', () => {
  const a = mk(), { project_id: p } = cl(a);
  const f = (profile_id, qty = 3) => a.c('booking.quote', bk(p, { service_id: 7, profile_id, qty })).total;
  assert.equal(f(1, 0), 100000); assert.equal(f(1), 175000); assert.equal(f(2), 190000); assert.equal(f(3), 205000);
});
test('الباقة: ممنوع الحجز قبل 50%، والساعات بتتخصم وبترجع', () => {
  const a = mk(), { id: c, project_id: p } = cl(a);
  a.c('plan.save', { ...a.c('catalog.get').plans.find((x) => x.id === 1), price: null }); a.no('sub.create', { project_id: p, plan_id: 1 }, 'NO_PRICE');
  const { id: s } = a.c('sub.create', { project_id: p, plan_id: 1, price: 200000 });
  a.no('booking.save', bk(p, { sub_id: s }), 'UNPAID');
  a.c('payment.add', { project_id: p, amount: 99999, method: 'cash' }); a.no('booking.save', bk(p, { sub_id: s }), 'UNPAID');
  a.c('payment.add', { project_id: p, amount: 1, method: 'cash' });
  const { id: b } = a.c('booking.save', bk(p, { sub_id: s }));
  let x = a.c('client.get', { id: c }); assert.equal(x.subs[0].left, 480); assert.equal(x.kind, 'package'); assert.equal(x.due, 100000);
  a.c('charge.add', { project_id: p, title: 'خدمة إضافية', unit_price: 20000 }); assert.equal(a.c('client.get', { id: c }).due, 120000); // مثال التسجيل: 1200
  a.no('booking.save', bk(p, { sub_id: s, date: '2026-12-25', from: '10:00', to: '18:30' }), 'NO_HOURS');
  a.c('booking.save', bk(p, { sub_id: s, date: '2026-12-25', from: '10:00', to: '18:00' })); assert.equal(a.c('client.get', { id: c }).subs[0].left, 0);
  a.no('booking.save', bk(p, { sub_id: s, date: '2026-12-26' }), 'NO_HOURS');
  a.c('booking.save', { ...bk(p, { sub_id: s, from: '15:00', to: '17:00' }), id: b }); // تعديل بنفس المدة ما يتحسبش مرتين
  a.c('booking.status', { id: b, status: 'cancelled' }); assert.equal(a.c('client.get', { id: c }).subs[0].left, 120);
  a.no('booking.status', { id: b, status: 'booked' }, 'INVALID');
  a.no('booking.save', bk(p, { sub_id: s, service_id: 2 }), 'INVALID');
});
test('خصم وهدايا على الباقة، والخصم بينزّل حد الـ 50%', () => {
  const a = mk(), { project_id: p } = cl(a);
  const { id: s } = a.c('sub.create', { project_id: p, plan_id: 1, price: 200000, discount: 40000, gift_minutes: 60, perks: [{ title: 'ريل هدية', qty: 2 }] });
  a.c('payment.add', { project_id: p, amount: 80000, method: 'cash' });
  let f = a.c('project.get', { id: p }); assert.equal(f.subs[0].unlocked, true); assert.equal(f.subs[0].left, 660); assert.equal(f.due, 80000);
  const k = f.subs[0].perks[0].id; a.c('perk.use', { id: k }); a.c('perk.use', { id: k }); a.no('perk.use', { id: k }, 'INVALID');
  assert.equal(a.c('project.get', { id: p }).due, 80000); assert.equal(a.c('task.list').length, 2);
  a.no('sub.discount', { id: s, amount: 90000 }, 'INVALID'); a.no('sub.close', { id: s, cancel: true }, 'INVALID');
});
test('كذا مشروع لنفس العميل: كل مشروع بحسابه والإجمالي مجموعهم', () => {
  const a = mk(), { id: c, project_id: p } = cl(a, 'مخرج'); const { id: p2 } = a.c('project.save', { client_id: c, name: 'إعلان' });
  a.c('booking.save', bk(p, { service_id: 3, qty: 2 })); a.c('charge.add', { project_id: p2, title: 'AI', unit_price: 300000 });
  a.c('payment.add', { splits: [{ project_id: p, amount: 40000 }, { project_id: p2, amount: 300000 }], method: 'cash' });
  const x = a.c('client.get', { id: c }); const by = Object.fromEntries(x.projects.map((q) => [q.id, q]));
  assert.equal(by[p].due, 100000); assert.equal(by[p2].due, 0); assert.equal(x.due, 100000); assert.equal(x.total, 440000); assert.equal(x.paid, 340000);
  const fin = a.c('finance.get'); assert.equal(fin.payments.length, 1); assert.equal(fin.owed, 100000); assert.equal(fin.accounts[0].projects.length, 2);
  a.c('payment.void', { group_id: fin.payments[0].group_id }); assert.equal(a.c('client.get', { id: c }).due, 440000); assert.equal(a.c('finance.get').collected, 0);
  const o = cl(a, 'تاني'); a.no('payment.add', { splits: [{ project_id: p, amount: 1 }, { project_id: o.project_id, amount: 1 }], method: 'cash' }, 'INVALID'); assert.equal(a.c('finance.get').payments.filter((y) => !y.void).length, 0);
  const s = a.c('sub.create', { project_id: p, plan_id: 1, price: 100 }); a.c('payment.add', { project_id: p, amount: 100, method: 'cash' });
  a.c('booking.save', bk(p2, { sub_id: s.id, date: '2026-12-28' })); // باقة العميل تنفع لمشروعه التاني
  a.no('booking.save', bk(o.project_id, { sub_id: s.id, date: '2026-12-29' }), 'INVALID');
});
test('الوصل إجباري مع إنستا وفودافون، ولازم يكون صورة', () => {
  const a = mk(), { project_id: p } = cl(a);
  a.no('payment.add', { project_id: p, amount: 100, method: 'instapay' }, 'RECEIPT'); a.no('payment.add', { project_id: p, amount: 100, method: 'vodafone', receipt: Buffer.from('hello') }, 'INVALID');
  a.c('payment.add', { project_id: p, amount: 100, method: 'instapay', receipt: new Uint8Array(PNG) }); const r = a.c('project.get', { id: p }).payments[0].receipt; assert.ok(fs.existsSync(a.c('receipt.path', { name: r })));
  a.no('receipt.path', { name: '../fekra-studio.db' }, 'INVALID'); a.no('payment.add', { project_id: 999, amount: 100, method: 'instapay', receipt: PNG }, 'NOT_FOUND'); assert.equal(fs.readdirSync(path.join(a.dir, 'receipts')).length, 1);
});
test('التعارض، وبعد نص الليل، والتصوير الخارجي', () => {
  const a = mk(), { project_id: p } = cl(a);
  a.c('booking.save', bk(p, { service_id: 3 })); a.no('booking.save', bk(p, { service_id: 3, from: '17:30', to: '19:00' }), 'CONFLICT');
  a.c('booking.save', bk(p, { service_id: 3, from: '18:00', to: '19:00' })); a.c('booking.save', bk(p, { service_id: 6 })); a.c('booking.save', bk(p, { service_id: 3, from: '17:30', to: '19:00', force: true }));
  const q = a.c('booking.quote', bk(p, { service_id: 7, profile_id: 1, qty: 0, from: '22:30', to: '01:00' })); assert.equal(q.minutes, 150); assert.equal(q.next_day, true); assert.equal(q.total, 125000);
  a.c('booking.save', bk(p, { service_id: 3, from: '23:00', to: '01:00' })); a.no('booking.save', bk(p, { service_id: 3, date: '2026-12-25', from: '00:30', to: '02:00' }), 'CONFLICT');
});
test('تغيير السعر في الإعدادات ما يغيّرش الحجوزات القديمة', () => {
  const a = mk(), { project_id: p } = cl(a); const { id } = a.c('booking.save', bk(p, { service_id: 7, profile_id: 1, qty: 1 }));
  const s = a.c('catalog.get').services.find((x) => x.id === 7); a.c('service.save', { ...s, price: 60000 }); a.c('profile.save', { id: 1, name: 'x', pct: 50 });
  a.c('booking.save', bk(p, { id, service_id: 7, profile_id: 1, qty: 3 })); assert.equal(a.c('project.get', { id: p }).due, 175000);
  assert.equal(a.c('booking.quote', bk(p, { service_id: 7, profile_id: 1, qty: 1, date: '2026-12-30' })).total, 180000);
});
test('المرتجع والمصروفات والصافي', () => {
  const a = mk(), { project_id: p } = cl(a); a.c('charge.add', { project_id: p, title: 'x', unit_price: 50000 }); a.c('payment.add', { project_id: p, amount: 60000, method: 'cash' });
  assert.equal(a.c('finance.get').credit, 10000); a.no('payment.refund', { project_id: p, amount: 60001, method: 'cash' }, 'INVALID'); a.c('payment.refund', { project_id: p, amount: 10000, method: 'cash' });
  a.c('expense.save', { title: 'إيجار', amount: 20000, method: 'cash', date: '2026-12-23' }); const f = a.c('finance.get'); assert.equal(f.collected, 50000); assert.equal(f.net, 30000); assert.equal(f.byMethod[0].in - f.byMethod[0].out, 30000);
});
test('السجل باليوم والدقيقة ومايتمسحش، والرئيسية من غير فلوس', () => {
  const a = mk(), { id: c, project_id: p } = cl(a); a.c('booking.save', bk(p, { service_id: 3, date: '2026-12-23', qty: 2 }));
  const l = a.c('client.get', { id: c }).log; assert.equal(l.length, 3); assert.equal(l[0].at, '2026-12-23 10:00:00'); assert.equal(l[0].day, 'الأربعاء');
  assert.throws(() => a.db.exec('DELETE FROM log')); assert.throws(() => a.db.exec("UPDATE log SET text='x'"));
  const h = a.c('home.get'); assert.equal(h.bookings.length, 1); assert.doesNotMatch(JSON.stringify(h), /amount|price|"due"|paid/);
  a.set(new Date(2026, 11, 23, 20)); assert.equal(a.c('home.get').open_past.length, 1);
});
test('التحليلات: الأيام والساعات والعملاء، والملغي مش محسوب', () => {
  const a = mk(), x = cl(a, 'أ'), y = cl(a, 'ب'); a.c('booking.save', bk(x.project_id, { service_id: 3, from: '16:30', to: '18:00' })); a.c('booking.save', bk(y.project_id, { service_id: 3, date: '2026-12-31', from: '16:00', to: '17:00' }));
  const z = a.c('booking.save', bk(y.project_id, { service_id: 3, date: '2026-12-26' })); a.c('booking.status', { id: z.id, status: 'cancelled' });
  const r = a.c('analytics.get'); assert.equal(r.bookings, 2); assert.equal(r.cancelled, 1); assert.equal(r.weekdays[4].bookings, 2); assert.equal(r.hours[16].minutes, 90); assert.equal(r.hours[17].minutes, 60); assert.equal(r.clients[0].name, 'أ');
});
test('نسخة احتياطية سليمة، وملف غلط بيترفض', () => { const a = mk(); cl(a); const d = path.join(a.dir, 'bk'); const f = a.backup(d); assert.ok(checkBackup(f)); a.backup(d); const bad = path.join(d, 'bad.db'); fs.writeFileSync(bad, 'nope'); assert.equal(checkBackup(bad), false); });
test('مدخلات غلط', () => { const a = mk(), { project_id: p } = cl(a, 'أ', { phone: '010' }); a.no('client.save', { name: 'ب', phone: '010' }, 'DUPLICATE'); a.no('client.save', { name: ' ' }, 'INVALID'); a.no('payment.add', { project_id: p, amount: -5, method: 'cash' }, 'INVALID'); a.no('booking.quote', bk(p, { date: '2026-02-30' }), 'INVALID'); a.no('booking.quote', bk(p, { to: '16:00' }), 'INVALID'); assert.throws(() => a.call('constructor')); });

test('الإضافات: بي رول 600 لكل 6 لقطات، وكاميرتين 300، ومع الباقة على الحساب', () => {
  const a = mk(), { id: c, project_id: p } = cl(a); const q = (n, cam = 0) => a.c('booking.quote', bk(p, { service_id: 7, profile_id: 1, qty: 1, addons: [{ addon_id: 1, qty: n }, { addon_id: 2, qty: cam }] })).total;
  assert.equal(q(0), 125000); assert.equal(q(6), 185000); assert.equal(q(12), 245000); assert.equal(q(7), 245000); assert.equal(q(6, 1), 215000);
  const { id: s } = a.c('sub.create', { project_id: p, plan_id: 1, price: 200000 }); a.c('payment.add', { project_id: p, amount: 200000, method: 'cash' });
  const x = bk(p, { sub_id: s, addons: [{ addon_id: 1, qty: 6 }, { addon_id: 2, qty: 1 }] }); const { id } = a.c('booking.save', x);
  let v = a.c('client.get', { id: c }); assert.equal(v.due, 90000); assert.equal(v.subs[0].left, 480); assert.equal(v.subs[0].due, 0);
  a.c('addon.save', { id: 1, name: 'لقطات بي رول', price: 99900, per: 6, unit: 'لقطة' }); a.c('booking.save', { ...x, id }); assert.equal(a.c('client.get', { id: c }).due, 90000); assert.equal(a.c('booking.get', { id }).addons.length, 2);
  a.c('booking.status', { id, status: 'cancelled' }); assert.equal(a.c('client.get', { id: c }).due, 0);
  a.c('charge.add', { project_id: p, addon_id: 2 }); assert.equal(a.c('client.get', { id: c }).due, 30000);
});

test('الدخول: الأدمن، القفل بعد 5 محاولات، تغيير كلمة السر، والترقية من نسخة قديمة', () => {
  const a = mk(), { auth } = a, u = auth.dump()[0]; assert.equal(auth.dump().length, 1);
  assert.ok(!Object.keys(a.api).some((k) => k.startsWith('auth'))); assert.ok(!JSON.stringify(a.c('settings.get')).includes(u.hash));
  const set = (salt, pass) => auth.load([{ ...u, salt, hash: require('node:crypto').scryptSync(pass, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 67108864 }).toString('hex') }]);
  set('s1', 'secret1'); const no = (o, code) => assert.throws(() => auth.login(o), (e) => (assert.equal(e.code, code, e.message), true));
  assert.equal(auth.login({ name: ` ${u.name.toUpperCase()} `, pass: 'secret1' }).name, u.name);
  no({ name: 'x', pass: 'secret1' }, 'LOGIN'); no({ name: u.name }, 'INVALID');
  for (let i = 0; i < 4; i++) no({ name: u.name, pass: 'Secret1' }, 'LOGIN');
  no({ name: u.name, pass: 'secret1' }, 'LOCKED'); a.set(new Date(2026, 11, 23, 10, 0, 31)); const { id } = auth.login({ name: u.name, pass: 'secret1' });
  assert.throws(() => auth.change(id, { old: 'bad', pass: 'newpass' })); assert.throws(() => auth.change(id, { old: 'secret1', pass: '123' }));
  auth.change(id, { old: 'secret1', pass: 'newpass' }); no({ name: u.name, pass: 'secret1' }, 'LOGIN'); auth.login({ name: u.name, pass: 'newpass' });
  cl(a); a.db.exec('DROP TABLE users; DROP TABLE timers; ALTER TABLE services DROP COLUMN deleted; ALTER TABLE services DROP COLUMN pack_of; ALTER TABLE services DROP COLUMN pack_n; ALTER TABLE plans DROP COLUMN deleted; ALTER TABLE addons DROP COLUMN deleted; ALTER TABLE raw_profiles DROP COLUMN deleted; ALTER TABLE payments DROP COLUMN old; ALTER TABLE services DROP COLUMN extra_hour; ALTER TABLE bookings DROP COLUMN extra_hour; ALTER TABLE bookings DROP COLUMN pause; DROP TABLE monthly_items; ALTER TABLE charges DROP COLUMN monthly_id; ALTER TABLE payments DROP COLUMN monthly_id; DROP TABLE monthly; PRAGMA user_version=1'); a.close(); const b = open({ dir: a.dir }); assert.equal(b.auth.dump()[0].hash, require('../core/admin.json').hash); assert.equal(b.call('client.list', {}).length, 1); b.close();
});

test('فتح وقت: تذكير كل ساعة، مابيتقفلش لوحده، ومراجعة المدة الفعلية', () => {
  const a = mk(), { project_id: p } = cl(a), at = (h, m = 0) => a.set(new Date(2026, 11, 23, h, m, 0));
  const { id } = a.c('timer.start', { project_id: p, start_at: '2026-12-23 09:58:00' }); a.no('timer.start', { project_id: p }, 'OPEN');
  assert.equal(a.c('timer.list')[0].start_at, '2026-12-23 09:58:00'); assert.deepEqual(a.tick(), []);
  at(10, 58); assert.equal(a.tick()[0].hours, 1); assert.deepEqual(a.tick(), []); at(12, 0); assert.equal(a.tick()[0].hours, 2);
  a.no('booking.save', bk(p, { timer_id: id }), 'INVALID'); a.c('timer.stop', { id }); assert.equal(a.c('timer.list')[0].minutes, 122);
  const b = a.c('booking.save', bk(p, { timer_id: id, service_id: 7, profile_id: 1, qty: 3, date: '2026-12-23', from: '09:58', to: '11:58' }));
  assert.equal(a.c('booking.get', { id: b.id }).status, 'done'); assert.equal(a.c('project.get', { id: p }).total, 175000); assert.equal(a.c('timer.list').length, 0);
  a.no('booking.save', bk(p, { timer_id: id }), 'INVALID');
  // اتنسى والبرنامج مقفول لتاني يوم: يفضل مفتوح، ومايتحسبش قبل المراجعة
  a.c('timer.start', { project_id: p }); a.set(new Date(2026, 11, 24, 9, 0, 0)); const e = a.tick(); assert.equal(e.length, 1); assert.equal(e[0].hours, 21);
  const t = a.c('timer.list')[0]; assert.equal(t.minutes, 1260); assert.equal(t.status, 'open'); assert.equal(a.c('project.get', { id: p }).total, 175000); a.c('timer.drop', { id: t.id }); assert.equal(a.c('timer.list').length, 0);
  // عليه حجز دلوقتي: نفس الحجز بيتعدل، مش حجز تاني
  const k = a.c('booking.save', bk(p, { service_id: 7, profile_id: 1, qty: 0, date: '2026-12-24', from: '09:30', to: '11:30' })).id; const t2 = a.c('timer.start', { project_id: p }).id; assert.equal(a.c('timer.list')[0].booking_id, k); a.set(new Date(2026, 11, 24, 12, 0, 0)); a.c('timer.stop', { id: t2 });
  a.c('booking.save', bk(p, { id: k, timer_id: t2, service_id: 7, profile_id: 1, qty: 0, date: '2026-12-24', from: '09:00', to: '12:00' })); assert.equal(a.c('project.get', { id: p }).total, 175000 + 150000);
});

test('قائمة أسعار 2026، والتحديث مابيغيرش سعر متعدل', () => {
  const a = mk(), c = a.c('catalog.get'), P = (n) => c.services.find((x) => x.name === n)?.price / 100;
  const want = { 'شرح على الشاشة التفاعلية': 250, 'شرح على الآيباد': 300, 'تصوير ريل من غير منتاج': 500, 'باقة 10 ريلز - من غير منتاج': 4000, 'باقة 30 ريلز - من غير منتاج': 10000, 'منتاج ريلز Basic': 150, 'منتاج ريلز Medium': 300, 'منتاج ريلز Advanced': 600, 'تصوير خارجي': 6000, 'تصوير RAW - تأجير الاستوديو': 500 };
  for (const [n, v] of Object.entries(want)) assert.equal(P(n), v, n);
  assert.deepEqual([1, 2].map((s) => c.plans.filter((x) => x.service_id === s).sort((x, y) => x.minutes - y.minutes).map((x) => [x.minutes / 60, x.price / 100])), [[[10, 2300], [20, 4000], [30, 5700], [50, 9000]], [[10, 2800], [20, 5000], [30, 6300], [50, 10000]]]);
  a.db.exec("DELETE FROM services WHERE id>11; DELETE FROM plans WHERE minutes=3000; UPDATE services SET price=NULL WHERE id IN (2,8); UPDATE services SET price=77700 WHERE id=1; UPDATE services SET name='منتاج فيديو' WHERE id=8; UPDATE plans SET price=NULL; UPDATE plans SET price=12300, name='باقتي' WHERE id=1; ALTER TABLE services DROP COLUMN deleted; ALTER TABLE services DROP COLUMN pack_of; ALTER TABLE services DROP COLUMN pack_n; ALTER TABLE plans DROP COLUMN deleted; ALTER TABLE addons DROP COLUMN deleted; ALTER TABLE raw_profiles DROP COLUMN deleted; ALTER TABLE payments DROP COLUMN old; ALTER TABLE services DROP COLUMN extra_hour; ALTER TABLE bookings DROP COLUMN extra_hour; ALTER TABLE timers DROP COLUMN service_id; ALTER TABLE bookings DROP COLUMN pause; ALTER TABLE timers DROP COLUMN resume; ALTER TABLE timers DROP COLUMN remote; ALTER TABLE timers DROP COLUMN paused_at; ALTER TABLE timers DROP COLUMN rest; DROP TABLE monthly_items; ALTER TABLE charges DROP COLUMN monthly_id; ALTER TABLE payments DROP COLUMN monthly_id; DROP TABLE monthly; PRAGMA user_version=3"); a.close();
  const b = open({ dir: a.dir }), d = b.call('catalog.get'); assert.equal(d.services.find((x) => x.id === 1).price, 77700); assert.equal(d.services.find((x) => x.id === 2).price, 30000); assert.deepEqual([d.plans.find((x) => x.id === 1).price, d.plans.find((x) => x.id === 1).name], [12300, 'باقتي']); assert.equal(d.plans.length, 8); b.close();
});

test('حساب قديم: على العميل، ومش في دخل الاستوديو', () => {
  const a = mk(), { id: c } = cl(a), F = { from: '2025-01-01', to: '2026-12-31' };
  const r = a.c('old.add', { client_id: c, total: 1000000, paid: 400000, date: '2025-05-01', note: 'كورس 2025' });
  let x = a.c('client.get', { id: c }); assert.deepEqual([x.total, x.paid, x.due], [1000000, 400000, 600000]); assert.equal(x.projects.filter((p) => p.status === 'active').length, 1);
  let f = a.c('finance.get', F); assert.deepEqual([f.charged, f.collected, f.owed, f.payments.length, f.months.length, f.byService.length], [0, 0, 600000, 0, 0, 0]);
  a.c('payment.add', { project_id: r.project_id, amount: 100000, method: 'cash' }); f = a.c('finance.get', F); assert.deepEqual([f.collected, f.owed], [100000, 500000]);
  const r2 = a.c('old.add', { client_id: c, total: 50000 }); assert.equal(r2.project_id, r.project_id); assert.equal(a.c('client.get', { id: c }).due, 550000);
  a.c('charge.void', { id: r.id }); assert.deepEqual([a.c('client.get', { id: c }).total, a.c('client.get', { id: c }).paid], [50000, 100000]);
  const k2 = cl(a, 'كريم'), cr = a.c('old.add', { client_id: k2.id, type: 'credit', total: 300000 }); let y = a.c('client.get', { id: k2.id }); assert.deepEqual([y.total, y.paid, y.due], [0, 300000, -300000]);
  a.c('charge.add', { project_id: k2.project_id, title: 'شغل', unit_price: 500000 }); assert.equal(a.c('client.get', { id: k2.id }).due, 200000); const fz = a.c('finance.get', F); assert.equal(fz.collected, 100000);
  a.c('charge.void', { id: cr.id }); assert.equal(a.c('client.get', { id: k2.id }).due, 500000); assert.throws(() => a.c('old.add', { client_id: k2.id, type: 'x', total: 5 }));
  const n = a.c('old.add', { name: 'منى', phone: '0100', total: 20000, paid: 20000 }); assert.equal(a.c('client.get', { id: n.client_id }).due, 0);
  for (const bad of [{ total: 100, paid: 200 }, { total: 0 }, { total: 100, date: '2027-01-01' }]) assert.throws(() => a.c('old.add', { client_id: c, ...bad }));
  const k = a.c('client.list').length; assert.throws(() => a.c('old.add', { name: 'x', total: 1, paid: 5 })); assert.equal(a.c('client.list').length, k);
});

test('الريل حده ساعة، والساعة الزيادة بـ 500', () => {
  const a = mk(), { project_id: p } = cl(a), q = (service_id, to, x = {}) => a.c('booking.quote', bk(p, { service_id, to, ...x })).total / 100;
  assert.deepEqual([q(3, '17:00'), q(3, '18:00'), q(4, '18:00'), q(5, '18:00'), q(3, '19:00'), q(3, '17:30'), q(3, '16:30')], [700, 1200, 1350, 1500, 1700, 950, 700]);
  assert.deepEqual([q(3, '18:00', { qty: 2 }), q(3, '19:00', { qty: 2 })], [1400, 1900]); assert.equal(q(6, '20:00'), 6000);
  const { id } = a.c('booking.save', bk(p, { service_id: 3 })); a.c('service.save', { ...a.c('catalog.get').services.find((s) => s.id === 3), extra_hour: 60000 }); assert.equal(a.c('booking.get', { id }).amount, 120000);
  assert.equal(q(3, '18:00', { id }), 1200); assert.equal(q(3, '18:00'), 1300);
  a.db.prepare('UPDATE bookings SET extra_hour=NULL WHERE id=?').run(id); assert.equal(q(3, '18:00', { id }), 700); assert.equal(q(3, '19:00', { id }), 1900);
});

test('حذف خدمة وباقة: القديم يفضل سليم، وإدارة القنوات اتشالت', () => {
  const a = mk(), { project_id: p, id: c } = cl(a), cat = () => a.c('catalog.get'), find = (k, id) => cat()[k].find((x) => x.id === id); assert.equal(cat().services.some((x) => x.category === 'channel'), false);
  a.c('charge.add', { project_id: p, service_id: 8, qty: 2 }); const due = a.c('client.get', { id: c }).due; assert.deepEqual(a.c('price.delete', { type: 'service', id: 8 }), { hidden: true }); const x = find('services', 8); assert.deepEqual([x.deleted, x.active], [1, 0]); assert.equal(a.c('client.get', { id: c }).due, due);
  assert.deepEqual(a.c('price.delete', { type: 'service', id: 12 }), { hidden: false }); assert.equal(find('services', 12), undefined);
  a.c('price.delete', { type: 'service', id: 2 }); assert.equal(cat().plans.filter((y) => y.service_id === 2).length, 0); assert.equal(cat().plans.length, 4);
  a.c('price.delete', { type: 'addon', id: 2 }); a.c('price.delete', { type: 'profile', id: 3 }); a.c('price.delete', { type: 'plan', id: 1 }); assert.throws(() => a.c('price.delete', { type: 'users', id: 1 })); assert.throws(() => a.c('price.delete', { type: 'service', id: 999 }));
  assert.ok(a.c('log.list', {}).some((l) => /حذف خدمة/.test(l.text)));
});

test('ترقية: قناة عليها شغل بتستخبى والحساب يفضل', () => {
  const a = mk(), { project_id: p, id: c } = cl(a); a.db.exec("INSERT INTO services(id,category,name,unit,price) VALUES(90,'channel','إدارة قناة Basic','month',280000),(91,'channel','إدارة قناة Full','month',850000)"); a.c('charge.add', { project_id: p, service_id: 90, qty: 1 }); const due = a.c('client.get', { id: c }).due; assert.equal(due, 280000);
  a.db.exec('ALTER TABLE services DROP COLUMN deleted; ALTER TABLE services DROP COLUMN pack_of; ALTER TABLE services DROP COLUMN pack_n; ALTER TABLE plans DROP COLUMN deleted; ALTER TABLE addons DROP COLUMN deleted; ALTER TABLE raw_profiles DROP COLUMN deleted; ALTER TABLE timers DROP COLUMN service_id; ALTER TABLE bookings DROP COLUMN pause; ALTER TABLE timers DROP COLUMN resume; ALTER TABLE timers DROP COLUMN remote; ALTER TABLE timers DROP COLUMN paused_at; ALTER TABLE timers DROP COLUMN rest; DROP TABLE monthly_items; ALTER TABLE charges DROP COLUMN monthly_id; ALTER TABLE payments DROP COLUMN monthly_id; DROP TABLE monthly; PRAGMA user_version=5'); a.close(); const b = open({ dir: a.dir }), l = b.call('catalog.get').services; assert.deepEqual([l.find((x) => x.id === 90).deleted, l.find((x) => x.id === 91)], [1, undefined]); assert.equal(b.call('client.get', { id: c }).due, due); b.close();
});

test('Content Day اتشالت، ولو عليها شغل بتستخبى والحساب يفضل', () => {
  for (const used of [false, true]) {
    const a = mk(), { project_id: p, id: c } = cl(a); assert.equal(a.c('catalog.get').services.some((x) => /content day/i.test(x.name)), false);
    a.db.exec("INSERT INTO services(id,category,name,unit,price) VALUES(90,'reels','Content Day','piece',500000)"); if (used) a.c('charge.add', { project_id: p, service_id: 90, qty: 1 });
    const n = a.c('catalog.get').services.length; a.db.exec('ALTER TABLE timers DROP COLUMN service_id; ALTER TABLE bookings DROP COLUMN pause; ALTER TABLE timers DROP COLUMN resume; ALTER TABLE timers DROP COLUMN remote; ALTER TABLE timers DROP COLUMN paused_at; ALTER TABLE timers DROP COLUMN rest; DROP TABLE monthly_items; ALTER TABLE charges DROP COLUMN monthly_id; ALTER TABLE payments DROP COLUMN monthly_id; DROP TABLE monthly; PRAGMA user_version=7'); a.close(); const b = open({ dir: a.dir }), l = b.call('catalog.get').services;
    assert.equal(l.find((x) => x.id === 90)?.deleted, used ? 1 : undefined); assert.equal(l.length, used ? n : n - 1); assert.equal(b.call('client.get', { id: c }).due, used ? 500000 : 0); b.close();
  }
});

test('باقات الريلز على مستويات المنتاج: بتتحسب من سعر الاستوديو الحالي', () => {
  const a = mk(), P = (db, n) => db.call('catalog.get').services.find((x) => x.name === n)?.price / 100, w = { call: a.c };
  assert.deepEqual([10, 30].map((n) => ['من غير منتاج', 'منتاج بسيط', 'منتاج متوسط', 'منتاج احترافي'].map((l) => P(w, `باقة ${n} ريلز - ${l}`))), [[4000, 6000, 7500, 9000], [10000, 16000, 20500, 25000]]);
  const { project_id: p, id: c } = cl(a), k = a.c('catalog.get').services.find((x) => x.name === 'باقة 10 ريلز - منتاج متوسط'); a.c('charge.add', { project_id: p, service_id: k.id, qty: 1 }); assert.equal(a.c('client.get', { id: c }).due, 750000);
  a.c('service.save', { ...k, price: 800000 }); assert.deepEqual([k.pack_of, k.pack_n], [4, 10]); assert.equal(a.c('catalog.get').services.find((x) => x.id === k.id).pack_n, 10);
  const b = mk(); b.db.exec("DELETE FROM services WHERE pack_n IS NOT NULL AND name NOT LIKE '%من غير منتاج'; UPDATE services SET name='باقة تصوير '||pack_n||' ريلز' WHERE pack_n IS NOT NULL; UPDATE services SET price=80000 WHERE id=3; ALTER TABLE services DROP COLUMN pack_of; ALTER TABLE services DROP COLUMN pack_n; ALTER TABLE timers DROP COLUMN service_id; ALTER TABLE bookings DROP COLUMN pause; ALTER TABLE timers DROP COLUMN resume; ALTER TABLE timers DROP COLUMN remote; ALTER TABLE timers DROP COLUMN paused_at; ALTER TABLE timers DROP COLUMN rest; DROP TABLE monthly_items; ALTER TABLE charges DROP COLUMN monthly_id; ALTER TABLE payments DROP COLUMN monthly_id; DROP TABLE monthly; PRAGMA user_version=6"); b.close(); const d = open({ dir: b.dir }); assert.equal(P(d, 'باقة 10 ريلز - منتاج بسيط'), 7000); d.close();
});

test('RAW: تكلفة الفيديو بتتضاف على إيجار الاستوديو', () => {
  const a = mk(), { project_id: p } = cl(a), T = (profile_id, qty, to) => a.c('booking.quote', bk(p, { service_id: 7, profile_id, qty, date: '2026-12-28', from: '10:00', to })).total;
  assert.deepEqual([T(1, 1, '11:00'), T(2, 1, '11:00'), T(3, 1, '11:00'), T(1, 3, '12:00')], [62500, 65000, 67500, 175000]);
});

test('الوقت المفتوح: الخدمة بتتختار وقت الفتح وبتظهر عند القفل', () => {
  const a = mk(), p = cl(a).project_id; a.set(new Date(2026, 11, 23, 10, 0, 0)); assert.equal(a.c('timer.hint', { project_id: p }).service_id, null);
  const { id } = a.c('timer.start', { project_id: p, service_id: 4 }); const t = a.c('timer.list')[0]; assert.equal(t.service_id, 4); assert.match(t.service, /متوسط/); a.c('timer.drop', { id });
  a.c('booking.save', bk(p, { service_id: 7, profile_id: 1, qty: 0, date: '2026-12-23', from: '10:30', to: '11:30' })); assert.deepEqual(a.c('timer.hint', { project_id: p }), { service_id: 7, booking: true });
  a.no('timer.start', { project_id: p, service_id: 9999 }, 'NOT_FOUND'); assert.equal(a.c('timer.list').length, 0); a.close();
});

test('التذكيرات: التنبيه والتأكيد والترحيل والإلغاء', () => {
  const a = mk(), { id: c } = cl(a), at = (h, m = 0, d = 23) => a.set(new Date(2026, 11, d, h, m, 0)); const S = (x = {}) => a.c('rem.save', { title: 'أكلم العميل', client_id: c, date: '2026-12-23', time: '12:00', ...x }).id;
  a.no('rem.save', { title: '', date: '2026-12-23', time: '12:00' }, 'INVALID'); a.no('rem.save', { title: 'x', date: '2026-12-23', time: '09:00' }, 'INVALID'); a.no('rem.save', { title: 'x', date: '2026-12-23', time: '' }, 'INVALID');
  const id = S(); assert.equal(a.tick().length, 0); assert.equal(a.c('rem.due').length, 0); assert.equal(a.c('rem.next').id, id); assert.equal(a.c('home.get').reminders.length, 1);
  at(12); let e = a.tick(); assert.equal(e.length, 1); assert.ok(e[0].reminder); assert.equal(a.tick().length, 0); assert.equal(a.c('rem.due').length, 1); at(12, 10); assert.ok(a.tick()[0].again); for (let i = 0; i < 9; i++) { at(13 + i); a.tick(); } assert.equal(a.c('rem.due')[0].alerts, 6);
  at(12, 30); a.c('rem.move', { id, minutes: 60 }); assert.equal(a.c('rem.next').at, '2026-12-23 13:30:00'); assert.equal(a.c('rem.due').length, 0); at(13, 30); assert.equal(a.tick().length, 1);
  a.no('rem.move', { id, date: '2026-12-23', time: '10:00' }, 'INVALID'); a.c('rem.move', { id, date: '2026-12-24', time: '10:00' }); at(9, 0, 24); assert.equal(a.tick().length, 0); at(11, 0, 24); assert.equal(a.tick().length, 1);
  a.c('rem.save', { id, title: 'أكلم العميل تاني', client_id: null, date: '2026-12-24', time: '10:00' }); a.c('rem.status', { id, status: 'done' }); assert.equal(a.c('rem.due').length, 0); assert.equal(a.c('rem.list').length, 1);
  const k = S({ date: '2026-12-25' }); a.c('rem.status', { id: k, status: 'cancelled' }); a.no('rem.status', { id: k, status: 'zz' }, 'INVALID'); assert.equal(a.c('rem.list').length, 1); assert.equal(a.c('rem.next'), null); at(13, 0, 25); assert.equal(a.tick().length, 0);
  assert.ok(a.c('log.list', { type: 'reminder' }).length >= 6); a.close();
});

// ---------- الباقات الشهرية ----------
const M = (p, x = {}) => ({ project_id: p, name: 'باقة', months: 3, price: 500000, start_date: '2026-12-01', items: [{ title: 'بوست', qty: 5 }, { title: 'فيديو', qty: 2 }], ...x });
test('باقة شهرية: الإجمالي والمدفوع والباقي والمرتجع', () => {
  const a = mk(), { project_id: p } = cl(a), { id } = a.c('monthly.save', M(p)), g = () => a.c('project.get', { id: p }), m = () => g().monthly[0];
  assert.deepEqual([m().total, m().paid, m().due, m().end_date], [1500000, 0, 1500000, '2027-02-28']);
  a.c('payment.add', { project_id: p, amount: 600000, method: 'cash' }); assert.deepEqual([m().paid, m().due, g().due], [600000, 900000, 900000]);
  a.no('monthly.save', M(p, { id, months: 1 }), 'INVALID'); a.no('monthly.close', { id, cancel: true }, 'INVALID'); a.no('charge.void', { id: g().charges[0].id }, 'INVALID');
  a.c('payment.add', { project_id: p, amount: 1000000, method: 'cash', target: `m${id}` }); assert.deepEqual([m().due, g().due], [0, -100000]);
  a.c('payment.refund', { project_id: p, amount: 300000, method: 'cash' }); assert.deepEqual([m().paid, g().paid], [1300000, 1300000]); a.close();
});
test('باقة شهرية: المحتويات والتعديل والقفل', () => {
  const a = mk(), { project_id: p } = cl(a), { id } = a.c('monthly.save', M(p)), m = () => a.c('project.get', { id: p }).monthly.find((x) => x.id === id), [x, y] = m().items;
  a.c('monthly.done', { item_id: x.id, by: 1 }); a.c('monthly.done', { item_id: x.id, by: 1 }); assert.equal(m().items[0].done, 2); a.c('monthly.done', { item_id: x.id, done: 5 }); a.no('monthly.done', { item_id: x.id, by: 1 }, 'INVALID'); a.no('monthly.done', { item_id: y.id, by: -1 }, 'INVALID');
  a.no('monthly.save', M(p, { id, items: [{ id: x.id, title: 'بوست', qty: 4 }] }), 'INVALID'); a.c('monthly.save', M(p, { id, months: 2, items: [{ id: x.id, title: 'بوست', qty: 8 }, { title: 'ريل', qty: 1 }] })); assert.deepEqual(m().items.map((i) => [i.title, i.qty, i.done]), [['بوست', 8, 5], ['ريل', 1, 0]]); assert.equal(m().total, 1000000);
  a.c('monthly.close', { id }); a.no('monthly.done', { item_id: x.id, by: 1 }, 'INVALID'); const n = a.c('monthly.save', M(p)).id; a.c('monthly.close', { id: n, cancel: true }); assert.equal(a.c('project.get', { id: p }).total, 1000000); a.close();
});

test('كمّل على آخر حجز: نفس اليوم بس، والاستراحة مش محسوبة', () => {
  const a = mk(), { id: c, project_id: p } = cl(a), at = (h, m = 0, d = 23) => a.set(new Date(2026, 11, d, h, m, 0)), last = () => a.c('timer.last', { client_id: c });
  assert.equal(last(), null); const { id } = a.c('booking.save', bk(p, { date: '2026-12-23', from: '10:00', to: '11:00', unit_price: 30000 })); a.c('booking.status', { id, status: 'done' });
  at(11, 40); assert.equal(last().id, id); assert.equal(a.c('booking.get', { id }).resumable, true); const t = a.c('timer.start', { resume: id }).id; a.no('timer.start', { resume: id }, 'INVALID'); at(12, 40); a.c('timer.stop', { id: t });
  assert.deepEqual(a.c('timer.list')[0].cont, { base: 100, pause: 40, added: 60, start_at: '2026-12-23 10:00:00', end_at: '2026-12-23 11:00:00', minutes: 60 }); assert.equal(last(), null);
  const v = bk(p, { id, timer_id: t, date: '2026-12-23', from: '10:00', to: '12:40' }); assert.equal(a.c('booking.quote', v).total, 60000); a.c('booking.save', v);
  let b = a.c('booking.get', { id }); assert.deepEqual([b.minutes, b.pause, b.amount, b.status], [120, 40, 60000, 'done']); assert.equal(a.c('booking.list', {}).length, 1); assert.equal(a.c('project.get', { id: p }).total, 60000);
  a.c('booking.save', { ...v, timer_id: undefined, to: '13:40' }); b = a.c('booking.get', { id }); assert.deepEqual([b.minutes, b.pause], [180, 40]); a.no('booking.save', { ...v, timer_id: undefined, to: '10:30' }, 'INVALID');
  // تكملة تانية، والمرة دي بدأت قبل نهاية الحجز المتقربة: الوقت المشترك مابيتحسبش مرتين
  at(13, 30); const t2 = a.c('timer.start', { resume: id }).id; at(14, 0); a.c('timer.stop', { id: t2 }); assert.deepEqual([a.c('timer.list')[0].cont.pause, a.c('timer.list')[0].cont.added], [40, 20]); a.c('timer.drop', { id: t2 }); assert.equal(a.c('booking.get', { id }).minutes, 180);
  // يوم تاني: ممنوع
  at(0, 5, 24); assert.equal(last(), null); assert.equal(a.c('booking.get', { id }).resumable, false); a.no('timer.start', { resume: id }, 'INVALID');
  // حد تاني حجز بعده: مابقاش آخر حجز
  at(16); const o = cl(a, 'منى').project_id, x = a.c('booking.save', bk(o, { date: '2026-12-23', from: '14:00', to: '15:00', unit_price: 100 })).id; assert.equal(last(), null); a.no('timer.start', { resume: id }, 'INVALID'); a.c('booking.status', { id: x, status: 'cancelled' }); assert.equal(last().id, id); a.close();
});
test('كمّل على آخر حجز: الساعات بتتخصم من الباقة', () => {
  const a = mk(), { project_id: p } = cl(a), s = a.c('sub.create', { project_id: p, plan_id: 1, price: 100000 }).id; a.c('payment.add', { project_id: p, amount: 100000, method: 'cash' }); a.set(new Date(2026, 11, 23, 11, 0, 0));
  const { id } = a.c('booking.save', bk(p, { sub_id: s, date: '2026-12-23', from: '10:00', to: '11:00' })); a.set(new Date(2026, 11, 23, 11, 30, 0)); const t = a.c('timer.start', { resume: id }).id; a.set(new Date(2026, 11, 23, 12, 30, 0)); a.c('timer.stop', { id: t });
  a.c('booking.save', bk(p, { id, timer_id: t, sub_id: s, date: '2026-12-23', from: '10:00', to: '12:30' })); assert.equal(a.c('project.get', { id: p }).subs[0].used, 120); a.close();
});

test('استراحة والوقت مفتوح: العداد بيقف، وبتتسجل لوحدها ومابتتحسبش', () => {
  const a = mk(), { id: c, project_id: p } = cl(a), at = (h, m = 0, s = 0) => a.set(new Date(2026, 11, 23, h, m, s)), T = () => a.c('timer.list')[0], logs = () => a.c('client.get', { id: c }).log.map((x) => x.text);
  const { id } = a.c('timer.start', { project_id: p, service_id: 1 }); at(10, 50); a.c('timer.pause', { id }); at(11, 20); assert.equal(T().minutes, 50); assert.deepEqual(a.tick(), []); a.c('timer.pause', { id }); a.c('timer.continue', { id }); a.c('timer.continue', { id });
  assert.match(logs()[0], /^استراحة نص ساعة، من 10:50 ص لـ 11:20 ص$/); at(11, 25); assert.deepEqual(a.tick(), []); at(11, 30); assert.equal(a.tick()[0].hours, 1); // التذكير بساعات الشغل بس
  at(12, 0); a.c('timer.pause', { id }); at(12, 10, 30); a.c('timer.continue', { id }); at(12, 40, 30); a.c('timer.pause', { id }); at(14); a.c('timer.stop', { id }); // قفل وهو في استراحة: بيتحسب لحد بدايتها
  assert.deepEqual([T().minutes, T().rest_min, T().end_at], [120, 40, '2026-12-23 12:40:30']); const v = bk(p, { timer_id: id, date: '2026-12-23', from: '10:00', to: '12:40', unit_price: 30000 }); assert.equal(a.c('booking.quote', v).total, 60000);
  const k = a.c('booking.save', v).id; let b = a.c('booking.get', { id: k }); assert.deepEqual([b.minutes, b.pause, b.amount], [120, 40, 60000]); assert.ok(logs().some((x) => /غير استراحة 40 دقيقة/.test(x)));
  // تكملة على نفس الحجز وجواها استراحة
  const t2 = a.c('timer.start', { resume: k }).id; assert.match(logs()[0], /الفرق ساعة و20 دقيقة استراحة/); at(14, 30); a.c('timer.pause', { id: t2 }); at(14, 45); a.c('timer.continue', { id: t2 }); at(15, 15); a.c('timer.stop', { id: t2 });
  assert.deepEqual([T().cont.base, T().cont.pause, T().cont.added], [255, 135, 60]); a.c('booking.save', { ...v, id: k, timer_id: t2, to: '15:15' }); b = a.c('booking.get', { id: k }); assert.deepEqual([b.minutes, b.pause, b.amount], [180, 135, 90000]); a.close();
});
test('باقة مع تسجيل العميل، والوقت بيرشّح خدمة الباقة لكل مشاريعه', () => {
  const a = mk(), P = a.c('catalog.get').plans, pl = P.find((x) => x.id === 1), r = cl(a, 'سارة', { plan_id: 1, plan_price: 150000 }), c = () => a.c('client.get', { id: r.id });
  assert.deepEqual([c().kind, c().subs.length, c().subs[0].project_id, c().subs[0].left, c().due], ['package', 1, r.project_id, pl.minutes, 150000]);
  assert.equal(cl(a, 'عادي').id && a.c('client.list', { kind: 'package' }).length, 1);
  a.c('plan.save', { ...pl, price: null }); const n = a.c('client.list').length; a.no('client.save', { name: 'من غير سعر', plan_id: 1 }, 'NO_PRICE'); assert.equal(a.c('client.list').length, n); // يا الاتنين يا ولا حاجة
  const p2 = a.c('project.save', { client_id: r.id, name: 'تاني' }).id, hint = () => a.c('timer.hint', { project_id: p2 }).service_id; assert.equal(hint(), pl.service_id);
  a.c('payment.add', { project_id: r.project_id, amount: 150000, method: 'cash' }); a.c('booking.save', bk(r.project_id, { sub_id: c().subs[0].id, date: '2026-12-22', from: '08:00', to: '18:00' })); assert.equal(c().subs[0].left, 0); assert.equal(hint(), null); // خلصت
  const o = P.find((x) => x.service_id !== pl.service_id); a.c('sub.create', { project_id: r.project_id, plan_id: o.id, price: 100 }); assert.equal(hint(), o.service_id); a.close();
});
test('ساعات الباقة بالإيد بتاريخها، ونقل حجوزات السعر العادي، والوقت اللي اتصوّر بيتخصم قبل حد الدفع', () => {
  const a = mk(), { id: c, project_id: p } = cl(a), old = a.c('booking.save', bk(p, { date: '2026-12-20', from: '10:00', to: '10:30', unit_price: 25000, addons: [{ addon_id: 2, qty: 1 }] })).id, far = a.c('booking.save', bk(p, { service_id: 2, date: '2026-12-21', unit_price: 100 })).id;
  const s = a.c('sub.create', { project_id: p, plan_id: 2, price: 400000 }).id, S = () => a.c('client.get', { id: c }).subs[0], due = () => a.c('client.get', { id: c }).due, d0 = due(); assert.deepEqual([S().left, S().loose, S().unlocked], [1200, 1, false]);
  a.c('sub.move', { id: s, bookings: [old, far] }); let b = a.c('booking.get', { id: old }); assert.deepEqual([b.sub_id, b.status, S().left, S().loose, d0 - due()], [s, 'booked', 1170, 0, 12500]); assert.equal(b.amount, 30000); assert.equal(a.c('booking.get', { id: far }).sub_id, null); a.no('sub.move', { id: s, bookings: [old] }, 'INVALID');
  const x = a.c('sub.hours', { id: s, type: 'cut', minutes: 210, date: '2026-12-16', note: 'قديم' }).id; assert.deepEqual([S().used, S().left, S().hours[0].date], [240, 960, '2026-12-16']); assert.match(a.c('client.get', { id: c }).log[0].text, /^اتخصم 3 ساعات ونص من .*2026-12-16/);
  a.no('sub.hours', { id: s, type: 'cut', minutes: 961 }, 'NO_HOURS'); a.no('sub.hours', { id: s, type: 'cut', minutes: 10, date: '2026-12-24' }, 'INVALID');
  const y = a.c('sub.hours', { id: s, type: 'add', minutes: 120 }).id; assert.deepEqual([S().total_minutes, S().left], [1320, 1080]); a.c('sub.hours', { id: s, type: 'cut', minutes: 1000 }); a.no('sub.unhours', { id: y }, 'INVALID'); a.c('sub.unhours', { id: x }); assert.equal(S().left, 290); a.c('sub.unhours', { id: x }); assert.equal(S().left, 290); a.c('sub.unhours', { id: y }); assert.equal(S().left, 170);
  a.no('booking.save', bk(p, { sub_id: s }), 'UNPAID'); const t = a.c('timer.start', { project_id: p, service_id: 1 }).id; a.set(new Date(2026, 11, 23, 11, 0, 0)); a.c('timer.stop', { id: t }); a.c('booking.save', bk(p, { sub_id: s, timer_id: t, date: '2026-12-23', from: '10:00', to: '11:00' })); assert.equal(S().left, 110); a.close();
});
