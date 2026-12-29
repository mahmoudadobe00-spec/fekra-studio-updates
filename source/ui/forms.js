import { ico, ava, chips, step, MIC, $, $$, h, raw, set, call, toast, today, egp, hrs, t12, dstr, money, whole, parse, METHOD, CAT, UNIT, PST, opts, ask, form, val, F, I, add, hm, mins, DAYS, D, iso } from './lib.js';
import { svcPick, bindPick, picker, card } from './pick.js';
export const st = { settings: null, catalog: null, timers: [], refresh: () => {}, go: () => {} };
const done = (m) => { toast(m); st.refresh(); };
const price = (p) => (p == null ? '' : p / 100);
// الباقة اللي عليها الدور: الأقدم الأول، بشرط فيها ساعات. واللي مدفوع منها كفاية قبل المقفولة
const subFor = (l, sid) => { const a = l.filter((x) => x.service_id === sid && x.status === 'active' && x.left > 0).sort((x, y) => x.id - y.id); return a.find((x) => x.unlocked) || a[0]; };

// ---------- عميل ومشروع ----------
export function clientForm(c = {}, after) {
  const P = c.id ? [] : st.catalog.plans.filter((x) => x.active).sort((a, b) => a.service_id - b.service_id || a.minutes - b.minutes);
  form({ title: c.id ? 'تعديل بيانات العميل' : 'عميل جديد', save: c.id ? 'حفظ التعديل' : 'إضافة العميل',
    body: h`${F('الاسم', I('name', c.name), 'h')}${F('التليفون', I('phone', c.phone, 'dir="ltr" inputmode="tel"'), 'h')}
      ${F('الصفة', h`${I('role', c.role, 'list="roles" placeholder="مدرس، مخرج، مصور..."')}<datalist id="roles">${['مدرس', 'مخرج', 'مصور', 'صانع محتوى', 'شركة', 'سنتر تعليمي'].map((r) => h`<option value="${r}">`)}</datalist>`, 'h')}
      ${F('عرفنا منين', I('source', c.source, 'placeholder="فيسبوك، ترشيح من عميل..."'), 'h')}${c.id ? '' : F('اسم أول مشروع', I('project', '', 'placeholder="مثلا: كورس الفيزيا 3 ثانوي"'))}${P.length ? h`${F('باقة ساعات (اختياري)', h`<select name="plan_id">${opts([['', 'من غير باقة'], ...P.map((x) => [x.id, `${x.name}${x.price == null ? '' : `، ${egp(x.price)}`}`])])}</select>`)}<div class="f" data-pp hidden>${F('سعر الباقة (ج)', I('plan_price', '', 'inputmode="decimal"'), 'h')}<p class="f mute small" data-pn></p></div>` : ''}${F('ملاحظات', h`<textarea name="notes" rows="2">${c.notes || ''}</textarea>`)}`,
    init(f) { if (!P.length) return; const up = () => { const x = P.find((y) => y.id === +val(f, 'plan_id')); $('[data-pp]', f).hidden = !x; if (!x) return; f.elements.plan_price.placeholder = price(x.price) || 'اكتب السعر'; const u = parse(val(f, 'plan_price')), n = u === null ? x.price : u * 100; $('[data-pn]', f).textContent = n == null ? 'سعر الباقة دي مش متسجل. اكتبه هنا.' : `${hrs(x.minutes)} هيتخصم منها كل حجز أو وقت لنفس الخدمة. الحجوزات الجاية بتفتح بعد دفع ${egp(Math.ceil((n * st.settings.min_paid_pct) / 100))} على الأقل.`; }; f.oninput = (e) => { if (e.target.name === 'plan_id') f.elements.plan_price.value = ''; up(); }; },
    async submit(f, m) {
      const v = Object.fromEntries(new FormData(f)); if (!c.id) { v.plan_id = +v.plan_id || null; v.plan_price = v.plan_id ? money(v.plan_price, 'سعر الباقة') : null; } const save = (force) => call('client.save', { ...v, id: c.id, force });
      let r; try { r = await save(); } catch (e) { if (e.code !== 'DUPLICATE') throw e; if (!(await ask(e.message, 'سجّله كعميل منفصل', { no: 'افتح العميل الموجود' }))) { m.close(); st.go('client', e.info.id); return; } r = await save(true); }
      m.close(); toast(c.id ? 'اتحفظ التعديل' : 'اتضاف العميل'); if (after) after(r); else if (c.id) st.refresh(); else st.go('client', r.id); return false;
    } });
}
export function projectForm(p, after) {
  form({ title: p.id ? 'تعديل المشروع' : `مشروع جديد${p.client ? ` لـ ${p.client}` : ''}`, save: p.id ? 'حفظ التعديل' : 'إضافة المشروع',
    body: h`${F('اسم المشروع', I('name', p.name))}${F('تاريخ التسليم (اختياري)', I('due_date', p.due_date, 'type="date"'), 'h')}${p.id ? F('الحالة', h`<select name="status">${opts(PST, p.status)}</select>`, 'h') : ''}${F('ملاحظات', h`<textarea name="notes" rows="2">${p.notes || ''}</textarea>`)}`,
    async submit(f, m) { const r = await call('project.save', { ...Object.fromEntries(new FormData(f)), id: p.id, client_id: p.client_id }); m.close(); toast(p.id ? 'اتحفظ التعديل' : 'اتضاف المشروع'); if (after) after(r); else if (p.id) st.refresh(); else st.go('project', r.id); return false; } });
}

// ---------- الحجز ----------
const plus = (t, m) => { const [a, b] = t.split(':').map(Number); const x = (a * 60 + b + m) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
const bookable = (cat, sel) => cat.services.filter((s) => ['hour', 'halfday'].includes(s.unit) || s.category === 'reels').filter((s) => s.active || s.id === sel);
export async function bookingForm(b = {}) {
  const clients = await call('client.list'); const cat = st.catalog;
  const S = { client: b.client_id || null, projects: [], subs: [] }; const label = (c) => `${c.name}${c.phone ? ` - ${c.phone}` : ''}`;
  const services = bookable(cat, b.service_id);
  const cur = clients.find((c) => c.id === S.client); const start = b.start_at ? b.start_at.slice(11, 16) : b.from || '16:00', end = b.end_at ? b.end_at.slice(11, 16) : b.to || plus(start, 120); const tm = b.timer; let picked = !tm?.ask; const pause = tm?.pause ?? b.pause ?? 0;
  form({ guard: !!tm, title: tm ? 'راجع الوقت وسجّله' : b.id ? 'تعديل الحجز' : 'حجز جديد', save: tm ? 'تسجيل الوقت' : b.id ? 'حفظ التعديل' : 'تأكيد الحجز', extra: tm ? h`<button class="btn red" type="button" data-timerdrop>ماتسجلوش</button>` : b.slot ? h`<button class="btn" type="button" data-asrem>تذكير بدل حجز</button>` : '',
    body: h`${tm ? h`<div class="f tmq"><p><b>${tm.cont ? `الوقت الجديد ${hrs(tm.cont.added)}، مكمّل على حجز ${t12(tm.cont.start_at)} - ${t12(tm.cont.end_at)} (${hrs(tm.cont.minutes)})` : tm.auto ? 'الوقت اتقفل لوحده بعد 4 ساعات.' : `الوقت الفعلي ${hrs(tm.minutes)}`}</b><br><span class="mute">بدأ ${dstr(tm.start_at)} ${t12(tm.start_at)}${tm.auto ? '' : `، وخلص ${dstr(tm.end_at)} ${t12(tm.end_at)}`}. ${tm.ask ? 'قضى قد إيه فعلا؟' : tm.cont ? 'اختار اللي يتزوّد على الحجز:' : 'اختار المدة اللي تتسجل:'}</span></p><div class="row">${tm.opts.map((x) => h`<button class="btn" type="button" data-dur="${x}" aria-pressed="${String(!tm.ask && x === tm.pick)}">${tm.cont ? '+ ' : ''}${hrs(x - (tm.base || 0))}</button>`)}</div></div>` : ''}${pause ? h`<p class="f small mute">في استراحة ${hrs(pause)} جوه الحجز، ومش محسوبة على العميل.</p>` : ''}${b.id ? h`<p class="f mute">${b.client} / ${b.project}</p>` : h`${F('العميل', h`<div class="row"><input name="client" list="cl" value="${cur ? label(cur) : ''}" placeholder="اكتب اسم أو رقم العميل" autocomplete="off"><button class="btn ico" type="button" data-newc aria-label="عميل جديد" title="عميل جديد"></button></div><datalist id="cl">${clients.map((c) => h`<option value="${label(c)}">`)}</datalist>`, 'h')}
      ${F('المشروع', h`<div class="row"><select name="project_id"><option value="">اختار العميل الأول</option></select><button class="btn ico" type="button" data-newp disabled aria-label="مشروع جديد" title="مشروع جديد"></button></div>`, 'h')}`}
      ${svcPick('الخدمة', 'service_id', services, b.service_id ? String(b.service_id) : undefined, cat)}
      <label class="f" data-w="sub"><span>طريقة الحساب</span><select name="sub_id"></select></label>
      ${F(h`<b data-dn style="font-weight:400">اليوم</b>`, I('date', b.start_at ? b.start_at.slice(0, 10) : b.date || today(), 'type="date"'), 't')}${F('من الساعة', h`<select name="from"></select>`, 't')}${F('لحد الساعة', h`<select name="to"></select>`, 't')}
      <div class="f"><div class="row" style="flex-wrap:wrap"><button class="btn sm" type="button" data-day="0">النهاردة</button><button class="btn sm" type="button" data-day="1">بكرة</button><span style="flex:1"></span>${[1, 2, 3, 4].map((x) => h`<button class="btn sm" type="button" data-dur="${x * 60 + pause}">${hrs(x * 60)}</button>`)}</div></div>
      <label class="f h" data-w="profile"><span>جودة الفيديو، والنسبة زيادة لكل فيديو</span><select name="profile_id">${opts(cat.profiles.filter((p) => p.active || p.id === b.profile_id).map((p) => [p.id, `${p.name} (+${p.pct}%)`]), b.profile_id)}</select></label>
      <div class="f h" data-w="qty"><span data-ql>العدد</span>${step('name="qty" aria-label="العدد"', b.qty ?? '')}</div><label class="f h" data-w="price"><span data-pl>السعر</span>${I('unit_price', b.id && !b.sub_id ? price(b.unit_price) : '', 'inputmode="decimal"')}</label>
      ${cat.addons.filter((a) => a.active || (b.addons || []).some((x) => x.addon_id === a.id)).map((a) => { const x = (b.addons || []).find((y) => y.addon_id === a.id); return a.unit ? h`<div class="f h"><span>${a.name}: ${egp(a.price)} لكل ${a.per > 1 ? `${a.per} ` : ''}${a.unit}</span>${step(`data-addon="${a.id}" aria-label="العدد"`, x ? x.qty : '', '0', a.per)}</div>` : h`<div class="f h"><span>+${egp(a.price)} على الحجز</span><label class="f c"><span>${a.name}</span><input type="checkbox" data-addon="${a.id}" ${raw(x ? 'checked' : '')}></label></div>`; })}
      ${F('ملاحظات', h`<textarea name="notes" rows="2">${b.notes || ''}</textarea>`)}`,
    side: h`<h2>الحساب</h2><div class="quote" aria-live="polite"></div>`,
    init(f, m) {
      const Q = $('.quote', f), w = (k) => $(`[data-w=${k}]`, f), svc = () => cat.services.find((s) => s.id === +val(f, 'service_id')); const tabOf = bindPick(f, 'service_id'); let seq = 0, lastSvc = b.id ? b.service_id : null;
      f.read = () => ({ id: b.id, timer_id: tm?.id, project_id: b.id ? b.project_id : +val(f, 'project_id') || 0, service_id: +val(f, 'service_id'), sub_id: +val(f, 'sub_id') || null, date: val(f, 'date'), from: val(f, 'from'), to: val(f, 'to'), profile_id: +val(f, 'profile_id'), qty: whole(val(f, 'qty')) ?? (svc().category === 'raw' ? 0 : 1), unit_price: money(val(f, 'unit_price'), 'السعر'), addons: $$('[data-addon]', f).map((a) => ({ addon_id: +a.dataset.addon, qty: a.type === 'checkbox' ? +a.checked : whole(a.value) || 0 })), notes: val(f, 'notes') });
      const times = (from, to) => { // كل ربع ساعة من بداية يوم الشغل، والنهاية جنبها المدة
        const o = st.settings.open_hour * 60, F0 = mins(from), L = [...new Set([...Array.from({ length: 96 }, (_, k) => (o + k * 15) % 1440), F0])].sort((x, y) => ((x - o + 1440) % 1440) - ((y - o + 1440) % 1440));
        set(f.elements.from, opts(L.map((x) => [hm(x), t12(hm(x))]), from)); const T0 = (mins(to) - F0 + 1440) % 1440; const E = [...new Set([...Array.from({ length: 48 }, (_, k) => (k + 1) * 15), T0 || 60])].filter((x) => x > pause).sort((x, y) => x - y);
        set(f.elements.to, opts(E.map((x) => [hm(F0 + x), `${t12(hm(F0 + x))} (${hrs(x - pause)})`]), T0 ? to : hm(F0 + 60))); };
      let dur = (mins(end) - mins(start) + 1440) % 1440, free = !b.id && !tm && !b.to; const fit = () => { const s = svc(); if (!free) return; const d = s.extra_hour ? Math.min(720, 60 * (whole(val(f, 'qty')) || 1)) : 120; if (d !== dur) { dur = d; times(val(f, 'from'), hm(mins(val(f, 'from')) + d)); } }; // الريل بيبدأ بساعة لحد ما تختار وقت بنفسك
      times(start, end); const dayN = () => { const v = val(f, 'date'); $('[data-dn]', f).textContent = v ? `اليوم: ${DAYS[D(v).getDay()]}` : 'اليوم'; }; dayN();
      const quote = async () => {
        const n = ++seq; Q.className = 'quote'; if (!b.id && !+val(f, 'project_id')) { set(Q, h`<span class="mute">اختار العميل والمشروع عشان الحساب يظهر.</span>`); return; }
        try {
          const r = await call('booking.quote', f.read()); if (n !== seq) return;
          set(Q, h`${r.sub ? h`<div class="r"><span>${hrs(r.minutes)} من ${r.sub.name}</span><span>المتبقي بعد الحجز: ${hrs(r.sub.left_after)}</span></div>` : ''}${r.lines.map((l) => h`<div class="r"><span>${l.title}${l.kind !== 'booking' && l.qty > 1 ? ` × ${l.qty}` : ''}</span><span class="n">${egp(l.amount)}</span></div>`)}
            ${r.lines.length ? h`<div class="r t"><span>${r.sub ? 'يتضاف على الحساب' : 'الإجمالي'}</span><span>${egp(r.total)}</span></div>` : ''}${r.next_day ? h`<div class="small mute">الحجز بيخلص بعد نص الليل، يعني يوم ${dstr(add(val(f, 'date'), 1))}.</div>` : ''}
            ${r.conflicts.length ? h`<div class="due">الوقت ده محجوز لـ ${r.conflicts.map((c) => `${c.client} (${t12(c.start_at)} - ${t12(c.end_at)})`).join('، ')}</div>` : ''}`);
        } catch (e) { if (n !== seq) return; Q.className = 'quote bad'; set(Q, h`${e.message}${e.code === 'UNPAID' ? h` <button class="link" type="button" data-pay>سجّل دفعة</button>` : ''}`); }
      };
      const sync = () => {
        tabOf();
        const s = svc(), L = S.subs.filter((x) => x.service_id === s.id && x.status === 'active'), keep = $('[name=sub_id]', f).dataset.init ? val(f, 'sub_id') : String(b.sub_id || (b.id && !b.fresh ? '' : subFor(L, s.id)?.id || ''));
        set($('[name=sub_id]', f), h`${opts(L.map((x) => [x.id, `يتخصم من ${x.name} (${x.project})، فاضل ${hrs(x.left)}`]), keep)}<option value="" ${raw(keep && L.some((x) => String(x.id) === keep) ? '' : 'selected')}>حساب ${s.unit === 'hour' ? 'بالساعة' : 'بالسعر'}</option>`);
        const sub = !!val(f, 'sub_id'); w('sub').hidden = !L.length; w('profile').hidden = s.category !== 'raw'; w('qty').hidden = sub || (s.unit === 'hour' && s.category !== 'raw'); w('price').hidden = sub;
        $('[data-ql]', f).textContent = s.category === 'raw' ? 'عدد الفيديوهات' : s.unit === 'halfday' ? 'عدد أنصاف الأيام' : s.pack_n ? 'عدد الباقات' : 'عدد الريلز';
        $('[data-pl]', f).textContent = `سعر ${UNIT[s.unit]} (ج)${s.is_from ? ' يبدأ من' : ''}${s.extra_hour ? `، والساعة الزيادة ${egp(s.extra_hour)}` : ''}`; $('[name=unit_price]', f).placeholder = price(s.price) || 'اكتب السعر'; $('[name=qty]', f).placeholder = s.category === 'raw' ? '0' : '1';
        if (lastSvc !== null && lastSvc !== s.id) { $('[name=unit_price]', f).value = ''; $('[name=qty]', f).value = ''; } lastSvc = s.id; fit(); quote();
      };
      const load = async (cid, pid) => {
        S.client = cid; $('[name=sub_id]', f).dataset.init = ''; if (!cid) { S.subs = []; if (!b.id) { set(f.elements.project_id, h`<option value="">اختار العميل الأول</option>`); $('[data-newp]', f).disabled = true; } return sync(); }
        const c = await call('client.get', { id: cid }); S.subs = c.subs; if (!b.id) { set(f.elements.project_id, opts(c.projects.filter((p) => p.status !== 'cancelled').map((p) => [p.id, p.name]), pid)); $('[data-newp]', f).disabled = false;
          const s0 = c.subs.find((s) => s.status === 'active' && s.left > 0); if (s0 && !b.service_id && s0.service_id !== svc().id) f.elements.service_id.value = s0.service_id; } sync();
      };
      f.oninput = (e) => {
        const n = e.target.name; if (n === 'client') { const c = clients.find((x) => label(x) === e.target.value); if ((c?.id || null) !== S.client) load(c?.id || null); return; }
        if (n === 'from') times(val(f, 'from'), hm(mins(val(f, 'from')) + dur)); if (n === 'to') { free = false; dur = (mins(val(f, 'to')) - mins(val(f, 'from')) + 1440) % 1440; mark(); } if (n === 'date') dayN();
        if (n === 'service_id') { f.elements.sub_id.dataset.init = ''; const o = b.sub_id; b.sub_id = null; sync(); b.sub_id = o; return; } if (n === 'sub_id') { e.target.dataset.init = 1; sync(); return; } if (n === 'qty') { try { fit(); } catch {} } if (n !== 'notes') quote();
      };
      const mark = () => { picked = true; $$('.tmq [data-dur]', f).forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.dur === dur))); };
      f.onclick = (e) => {
        if (e.target.closest('[data-asrem]')) { remForm({ date: b.date, time: b.from }).catch(m.error); return; }
        if (e.target.closest('[data-timerdrop]')) ask('الوقت ده هيتشال ومش هيتحسب على العميل.', 'ماتسجلوش', { red: true }).then(async (y) => { if (y) { await call('timer.drop', { id: tm.id }); m.close(); done('الوقت اتشال من غير تسجيل'); } }).catch(m.error);
        const d = e.target.closest('[data-dur]'); if (d) { free = false; dur = +d.dataset.dur; times(val(f, 'from'), hm(mins(val(f, 'from')) + dur)); mark(); quote(); } const dd = e.target.closest('[data-day]'); if (dd) { f.elements.date.value = add(today(), +dd.dataset.day); dayN(); quote(); }
        if (e.target.closest('[data-newc]')) clientForm({}, (r) => bookingForm({ ...b, client_id: r.id, project_id: r.project_id })); if (e.target.closest('[data-newp]')) projectForm({ client_id: S.client }, (r) => bookingForm({ ...b, client_id: S.client, project_id: r.id }));
        if (e.target.closest('[data-pay]')) { const s = S.subs.find((x) => x.id === +val(f, 'sub_id')); paymentForm({ client_id: S.client, project_id: s.project_id, amount: s.to_unlock }); }
      };
      load(S.client, b.project_id); m.quote = quote;
    },
    async submit(f, m) {
      const v = f.read(); if (!picked) throw new Error('اختار المدة الفعلية الأول'); if (!v.project_id) throw new Error('اختار العميل والمشروع'); try { await call('booking.save', v); } catch (e) { if (e.code !== 'CONFLICT') throw e; if (!(await ask(`${e.message}. تحجز برضه؟`, 'احجز رغم التعارض', { red: true }))) return false; await call('booking.save', { ...v, force: true }); }
      done(tm ? 'الوقت اتسجل على حساب العميل' : b.id ? 'اتحفظ تعديل الحجز' : 'اتسجل الحجز');
    } });
}
export async function bookingView(id) {
  const b = await call('booking.get', { id }); const open = b.status === 'booked'; const act = async (status, text, yes) => { if (text && !(await ask(text, yes, { red: status !== 'done' }))) return; await call('booking.status', { id, status }); $('#dlg').close(); done('اتحدثت حالة الحجز'); };
  const f = form({ title: h`<div class="who">${ava(b.client)}<div>${b.client}</div></div>`, save: open ? 'الحجز تم' : 'تمام',
    body: h`<div class="f"><button class="link" type="button" data-p>${b.project}</button><h3>${b.service}</h3><p>${dstr(b.start_at)}، ${span2(b)} (${hrs(b.minutes)}${b.pause ? `، غير استراحة ${hrs(b.pause)}` : ''})</p>${b.phone ? h`<p class="mute">تليفون: <bdi>${b.phone}</bdi></p>` : ''}${b.notes ? h`<p class="mute">${b.notes}</p>` : ''}</div>
      <div class="quote">${b.sub_name ? h`<div class="r"><span>مخصوم من ${b.sub_name}</span><span>${hrs(b.minutes)}</span></div>` : ''}${b.lines.map((l) => h`<div class="r"><span>${l.title}${l.kind !== 'booking' && l.qty > 1 ? ` × ${l.qty}` : ''}</span><span>${egp(l.amount)}</span></div>`)}${b.lines.length ? h`<div class="r t"><span>الإجمالي</span><span>${egp(b.amount)}</span></div>` : ''}</div>
      <div class="f acts">${b.resumable && !st.timers.some((t) => t.status === 'open') ? h`<button class="btn go2" type="button" data-resume>كمّل الوقت على الحجز ده</button>` : ''}${['booked', 'done'].includes(b.status) ? h`<button class="btn" type="button" data-e>تعديل</button>` : ''}${open ? h`<button class="btn" type="button" data-n>العميل ماجاش</button>` : ''}${b.status !== 'cancelled' ? h`<button class="btn red" type="button" data-c>إلغاء الحجز</button>` : h`<span class="tag">ملغي</span>`}</div>`,
    submit: async () => { if (open) { await act('done'); return false; } } });
  $('[data-p]', f).onclick = () => { $('#dlg').close(); st.go('project', b.project_id); }; const on = (s, fn) => { const x = $(s, f); if (x) x.onclick = () => fn().catch((e) => toast(e.message, 1)); };
  on('[data-resume]', async () => { await call('timer.start', { resume: b.id }); $('#dlg').close(); done('الوقت بدأ، ومكمّل على نفس الحجز'); }); on('[data-e]', () => bookingForm(b)); on('[data-n]', () => act('noshow', b.sub_id ? 'العميل ماجاش؟ الساعات هتفضل مخصومة من الباقة.' : 'العميل ماجاش؟ المبلغ هيفضل على الحساب. لو مش عايز تحاسبه، الغي الحجز.', 'العميل ماجاش')); on('[data-c]', () => act('cancelled', b.sub_id ? `إلغاء الحجز هيرجّع ${hrs(b.minutes)} للباقة.` : 'إلغاء الحجز هيشيل المبلغ من الحساب.', 'إلغاء الحجز'));
}
const span2 = (b) => `من ${t12(b.start_at)} لـ ${t12(b.end_at)}`;

// ---------- الدفع ----------
export async function paymentForm({ client_id, project_id, amount, target }) {
  const c = await call('client.get', { id: client_id }); const list = c.projects.filter((p) => p.status !== 'cancelled' || p.due), mon = c.monthly.filter((m) => m.status !== 'cancelled' && m.due > 0); let bytes = null;
  form({ title: `دفعة من ${c.name}`, save: 'تسجيل الدفعة',
    body: h`${list.length > 1 ? h`<div class="f"><span>المبلغ لكل مشروع (ج)</span></div>` : ''}${list.map((p) => F(h`${p.name}، ${p.due > 0 ? `باقي ${egp(p.due)}` : p.due < 0 ? `ليه ${egp(-p.due)}` : 'خالص'}`, h`<input data-pay="${p.id}" inputmode="decimal" autocomplete="off" value="${p.id === project_id && amount ? amount / 100 : ''}" placeholder="0">`, list.length > 1 ? 'h' : ''))}
      <div class="quote"><div class="r"><span>إجمالي الدفعة ${c.due > 0 ? h`<button class="link" type="button" data-all style="margin-inline-start:10px">ادفع الباقي كله</button>` : ''}</span><b data-t style="font-size:19px">0 ج</b></div></div>
      ${chips('طريقة الدفع', 'method', METHOD, 'cash', 'even', MIC)}${c.subs.some((s) => s.due > 0) || mon.length ? F('الفلوس تروح لـ', h`<select name="target">${opts([['auto', 'الباقة الأول، والباقي على الخدمات'], ...mon.map((m) => [`m${m.id}`, `${m.name} (${m.project})، باقي ${egp(m.due)}`]), ['general', 'الخدمات بس، مش الباقة']], target)}</select>`) : ''}
      <div class="f"><span data-rl>صورة الوصل</span><label class="drop" tabindex="0"><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" hidden>${ico('photo')}<span data-dt>اختار الصورة أو اسحبها هنا</span></label><div class="row"><button class="btn" type="button" data-pasterec>الصق صورة منسوخة (Ctrl+V)</button><button class="btn red" type="button" data-unrec hidden>شيل الصورة</button></div></div>${F('ملاحظة', I('note'))}`,
    init(f, m) {
      const drop = $('.drop', f), un = $('[data-unrec]', f); let url = null;
      const clear = () => { bytes = null; if (url) URL.revokeObjectURL(url); url = null; $('img', drop)?.remove(); drop.classList.remove('has'); un.hidden = true; $('[type=file]', f).value = ''; set($('[data-dt]', f), 'اختار الصورة أو اسحبها هنا'); };
      const take = async (file) => { // أي صورة: ملف أو سحب أو لصق. الأنواع الغريبة بتتحول JPG
        if (!file) return; let x = file; m.error('');
        if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(x.type) || (x.type === 'image/png' && x.size > 4 * 1024 * 1024)) { let i; try { i = await createImageBitmap(x); } catch { throw new Error('الملف ده مش صورة ولا PDF'); } const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const g = k.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, k.width, k.height); g.drawImage(i, 0, 0); x = await new Promise((ok) => k.toBlob(ok, 'image/jpeg', 0.92)); }
        if (x.size > 15 * 1024 * 1024) throw new Error('صورة الوصل أكبر من 15 ميجا');
        const n = new Uint8Array(await x.arrayBuffer()); clear(); bytes = n; drop.classList.add('has'); un.hidden = false; set($('[data-dt]', f), x.type === 'application/pdf' ? h`اتضاف: ${file.name || 'ملف PDF'}` : 'صورة الوصل اتضافت'); if (x.type.startsWith('image/')) { const i = new Image(); i.src = url = URL.createObjectURL(x); i.alt = 'صورة الوصل'; drop.append(i); }
      };
      const add = (x) => take(x).catch(m.error), paste = async () => { const p = await call('native.pasteReceipt'); await take(new Blob([p.bytes], { type: p.type })); };
      const onPaste = (e) => { // من أي مكان في النافذة، والنص العادي بيتلصق في خانته زي ما هو
        if (!f.isConnected || !f.closest('dialog').open) return document.removeEventListener('paste', onPaste); const x = [...e.clipboardData.files][0]; if (x) { e.preventDefault(); add(x); } else if (!e.clipboardData.getData('text/plain')) { e.preventDefault(); paste().catch(m.error); } };
      document.addEventListener('paste', onPaste); $('[data-pasterec]', f).onclick = () => paste().catch(m.error); un.onclick = clear;
      const sum = () => { let t = 0; for (const i of $$('[data-pay]', f)) t += (parse(i.value) || 0) * 100; $('[data-t]', f).textContent = Number.isFinite(t) ? egp(t) : '-'; $('[data-rl]', f).textContent = `صورة الوصل${val(f, 'method') === 'cash' ? ' (اختياري)' : st.settings.require_receipt ? ' (لازم)' : ''}`; };
      const all = $('[data-all]', f); if (all) all.onclick = () => { for (const p of list) if (p.due > 0) $(`[data-pay="${p.id}"]`, f).value = p.due / 100; sum(); };
      f.oninput = sum; $('[type=file]', f).onchange = (e) => add(e.target.files[0]); drop.ondragover = (e) => e.preventDefault(); drop.ondrop = (e) => { e.preventDefault(); add(e.dataTransfer.files[0]); }; sum();
    },
    async submit(f) { await call('payment.add', { splits: $$('[data-pay]', f).map((i) => ({ project_id: +i.dataset.pay, amount: money(i.value) })), method: val(f, 'method'), target: val(f, 'target'), note: val(f, 'note'), receipt: bytes }); done('اتسجلت الدفعة'); } });
}
// دفعة من أي صفحة: اختار العميل بالاسم الأول
// ---------- الوقت المفتوح ----------
export async function timerForm(start_at, preset) {
  if (st.timers.some((t) => t.status === 'open')) return;
  const l = await call('client.list'); let c = null, ps = [];
  const draw = (f) => { const q = val(f, 'q').trim().toLowerCase(); const m = l.filter((x) => !q || `${x.name} ${x.phone} ${x.pnames || ''}`.toLowerCase().includes(q)).slice(0, 6); f.first = m[0]; set($('[data-l]', f), m.length ? m.map((x) => h`<button class="pick" type="button" data-id="${x.id}"><span class="who">${ava(x.name)}<span><b>${x.name}</b><span class="mute small">${x.phone}</span></span></span></button>`) : h`<p class="mute">مفيش عميل بالاسم ده.</p>`); };
  const start = async (f, m) => { await call('timer.start', { project_id: +val(f, 'project_id'), service_id: +val(f, 'service_id'), start_at }); m.close(); done('الوقت بدأ'); };
  const pick = async (id, f, m) => { // بعد العميل: المشروع، ونوع الخدمة وتفاصيلها زي المنيو
    const x = await call('client.get', { id }); ps = x.projects.filter((p) => p.status === 'active'); if (!ps.length) ps = x.projects.filter((p) => p.status !== 'cancelled'); if (!ps.length) throw new Error('العميل ده مالوش مشروع شغال. اعمله مشروع الأول.');
    const hint = async (pid) => (await call('timer.hint', { project_id: pid })).service_id, L = bookable(st.catalog), h0 = await hint(ps[0].id), last = await call('timer.last', { client_id: id }); c = x; f.dirty = true;
    set($('.bd', f), h`<div class="f tmw"><div class="who">${ava(x.name)}<div><b>${x.name}</b><span class="mute small">الوقت محسوب من ${t12(start_at)}</span></div></div><button class="btn sm" type="button" data-back>عميل تاني</button></div>${last ? h`<div class="f cont"><div><b>كان بيصور النهاردة ${t12(last.start_at)} - ${t12(last.end_at)}</b><div class="small mute">${last.service} / ${last.project} (${hrs(last.minutes)})</div></div><button class="btn go2" type="button" data-resume="${last.id}">كمّل على آخر حجز</button></div>` : ''}${ps.length > 1 ? chips('المشروع', 'project_id', ps.map((p) => [p.id, p.name]), ps[0].id) : h`<input type="hidden" name="project_id" value="${ps[0].id}">`}${svcPick('هتصوروا إيه؟', 'service_id', L, L.some((s) => s.id === h0) ? String(h0) : undefined, st.catalog)}<p class="f small" data-sn></p>`);
    $('[type=submit]', f).textContent = last ? 'ابدأ وقت جديد' : 'ابدأ الوقت'; const show = bindPick(f, 'service_id'); $('[name=service_id]:checked', f)?.focus({ preventScroll: true });
    const note = () => { const on = x.subs.filter((s) => s.status === 'active'), s = subFor(on, +val(f, 'service_id')), e = $('[data-sn]', f); e.hidden = !on.length; e.classList.toggle('due', !s || !s.unlocked); e.textContent = !s ? 'مفيش ساعات فاضلة في باقة للخدمة دي، فالوقت هيتحسب بالسعر العادي.' : `هيتخصم من ${s.name}، فاضل فيها ${hrs(s.left)}.${s.unlocked ? '' : ` وفاضل يتدفع ${egp(s.to_unlock)} عشان الحجوزات الجاية تفتح.`}`; }; note();
    f.oninput = async (e) => { if (e.target.name === 'service_id') note(); if (e.target.name !== 'project_id') return; const v = await hint(+val(f, 'project_id')).catch(() => null); const el = v && $(`[name=service_id][value="${v}"]`, f); if (el) { el.checked = true; show(); note(); } };
  };
  form({ title: 'فتح وقت', save: 'التالي', mid: true, body: h`<p class="f mute">اختار العميل. الوقت محسوب من ${t12(start_at)}، لحظة ما دوست على الزرار.</p><div class="f"><div class="row"><input name="q" placeholder="اكتب الاسم أو الرقم" aria-label="العميل" autocomplete="off"><button class="btn" type="button" data-newc>عميل جديد</button></div></div><div class="f" data-l></div>`,
    init(f, m) { f.oninput = () => { if (!c) draw(f); }; f.onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) pick(+b.dataset.id, f, m).catch(m.error); const r = e.target.closest('[data-resume]'); if (r) { r.disabled = true; call('timer.start', { resume: +r.dataset.resume, start_at }).then(() => { m.close(); done('الوقت بدأ، ومكمّل على نفس الحجز'); }).catch((x) => { r.disabled = false; m.error(x); }); } if (e.target.closest('[data-back]')) timerForm(start_at); if (e.target.closest('[data-newc]')) clientForm({}, (r) => timerForm(start_at, r.id)); }; draw(f); if (preset) pick(preset, f, m).catch(m.error); },
    async submit(f, m) { if (c) await start(f, m); else if (f.first) await pick(f.first.id, f, m); else throw new Error('اختار العميل'); return false; } });
}
export async function timerReview(id) {
  const t = (await call('timer.list')).find((x) => x.id === id); if (!t) return; const near = Math.max(15, Math.round(t.minutes / 15) * 15);
  const rest = t.rest_min, long = t.minutes + rest > 1425; // الحجز الواحد بيتسجل بساعة بداية ونهاية، فمايعديش 24 ساعة. الأطول من كده بنسأل عن المدة الفعلية
  const o = t.auto ? [60, 120, 180, 240] : long ? [240, 480, 720, 960] : [...new Set([Math.max(1, t.minutes), near, Math.ceil(t.minutes / 60) * 60 || 60])].filter((x) => x + rest < 1440).sort((a, b) => a - b); const pickd = (t.auto || long ? 240 : near) + rest; const from = t.start_at.slice(11, 16), date = t.start_at.slice(0, 10);
  if (t.cont) { // تكملة: الاختيارات بتتزوّد على الحجز نفسه، وبدايته زي ما هي
    const { base, added } = t.cont, q = Math.max(15, Math.round(added / 15) * 15), far = !added || base + q >= 1440, fit = (l) => [...new Set(l)].filter((x) => x > 0 && base + x < 1440).sort((x, y) => x - y).map((x) => base + x);
    const o = fit(far ? [15, 30, 60, 120, 240] : [added, q, Math.ceil(added / 60) * 60]), k = await call('booking.get', { id: t.booking_id }), f0 = k.start_at.slice(11, 16), pick = far ? o[0] : base + q; if (!pick) throw new Error('الحجز مع التكملة عدّى 24 ساعة. شيل الوقت ده وسجّله حجز لوحده.');
    return bookingForm({ ...k, fresh: !k.sub_id, end_at: `${k.start_at.slice(0, 10)} ${hm(mins(f0) + pick)}:00`, timer: { id: t.id, ask: far, cont: t.cont, minutes: added, pause: t.cont.pause, base, start_at: t.start_at, end_at: t.end_at, opts: o, pick } });
  }
  const timer = { id: t.id, auto: t.auto, ask: t.auto || long, minutes: t.minutes, pause: rest, base: rest, start_at: t.start_at, end_at: t.end_at, opts: o.map((x) => x + rest).filter((x) => x < 1440), pick: pickd };
  let b = null; if (t.booking_id) { b = await call('booking.get', { id: t.booking_id }); if (!['booked', 'done'].includes(b.status)) b = null; }
  if (b && t.service_id && t.service_id !== b.service_id) b = { ...b, service_id: t.service_id, sub_id: null, unit_price: null, qty: null, profile_id: null, fresh: true }; // اتغيرت الخدمة لحظة فتح الوقت
  if (b && b.status === 'booked' && !b.sub_id) b = { ...b, fresh: true }; // حجز اتسجل بالسعر العادي، وبعدها العميل بقى عنده باقة: الوقت يتخصم منها
  await bookingForm(b ? { ...b, start_at: `${date} ${from}:00`, end_at: `${date} ${hm(mins(from) + pickd)}:00`, timer } : { client_id: t.client_id, project_id: t.project_id, service_id: t.service_id || undefined, date, from, to: hm(mins(from) + pickd), timer });
}

export async function pickClient() {
  const l = await call('client.list'); const draw = (f) => { const q = val(f, 'q').trim().toLowerCase(); const m = l.filter((c) => !q || `${c.name} ${c.phone} ${c.pnames || ''}`.toLowerCase().includes(q)).sort((a, b) => b.due - a.due).slice(0, 8); f.first = m[0]; set($('[data-l]', f), m.length ? m.map((c) => h`<button class="pick" type="button" data-id="${c.id}"><span class="who">${ava(c.name)}<span><b>${c.name}</b><span class="mute small">${c.phone}</span></span></span><span class="n">${c.due > 0 ? `باقي ${egp(c.due)}` : 'خالص'}</span></button>`) : h`<p class="mute">مفيش عميل بالاسم ده.</p>`); };
  form({ title: 'الدفعة من مين؟', save: 'كمّل', body: h`${F('العميل', I('q', '', 'placeholder="اكتب الاسم أو الرقم"'))}<div class="f" data-l></div>`, init(f) { f.oninput = () => draw(f); f.onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) paymentForm({ client_id: +b.dataset.id }); }; draw(f); }, async submit(f) { if (!f.first) throw new Error('اختار العميل'); await paymentForm({ client_id: f.first.id }); return false; } });
}
// حساب من قبل البرنامج: على عميل موجود، أو عميل جديد بالاسم
export async function oldForm(c = null) {
  const fixed = !!c, l = fixed ? [] : await call('client.list');
  const same = (f) => c || l.find((x) => x.name.trim().toLowerCase() === val(f, 'q').trim().toLowerCase());
  const up = (f) => {
    const cr = val(f, 'type') === 'credit', t = cr ? 0 : (parse(val(f, 'total')) || 0) * 100, p = (parse(val(f, cr ? 'total' : 'paid')) || 0) * 100, x = fixed ? c : same(f), q = fixed ? '' : val(f, 'q').trim();
    if (!fixed) {
      const m = q && !x ? l.filter((y) => `${y.name} ${y.phone}`.toLowerCase().includes(q.toLowerCase())).slice(0, 4) : [];
      set($('[data-l]', f), x ? h`<p class="mute small">عميل مسجل${x.due > 0 ? `، عليه دلوقتي ${egp(x.due)}` : x.due < 0 ? `، ليه دلوقتي ${egp(-x.due)}` : ''}</p>` : q ? h`${m.map((y) => h`<button class="pick" type="button" data-id="${y.id}"><span class="who">${ava(y.name)}<span><b>${y.name}</b><span class="mute small">${y.phone}</span></span></span></button>`)}<p class="mute small">${m.length ? 'اختار من دول، أو كمّل وهيتسجل كعميل جديد.' : 'مش مسجل عندك، وهيتضاف كعميل جديد.'}</p>` : ''); $('[data-ph]', f).hidden = !q || !!x;
    }
    const all = (x?.due || 0) + t - p; $('[data-pd]', f).hidden = cr; $('[data-tl]', f).textContent = cr ? 'الرصيد اللي ليه (ج)' : 'إجمالي الحساب القديم (ج)'; $('[data-h]', f).textContent = cr ? 'المبلغ ده فلوس للعميل عندك، وهيتخصم من اللي عليه.' : 'المبلغ ده دين على العميل. لما يدفع، سجّله من «تسجيل دفعة».';
    set($('.quote', f), h`<div class="r"><span>${cr ? 'رصيد قديم ليه' : 'مديونية قديمة عليه'}</span><b>${egp(cr ? p : t - p)}</b></div>${x ? h`<div class="r"><span>حساب ${x.name} بعد الإضافة</span><b>${all > 0 ? `عليه ${egp(all)}` : all < 0 ? `ليه ${egp(-all)}` : 'خالص'}</b></div>` : ''}`);
  };
  form({ title: fixed ? `حساب قديم على ${c.name}` : 'إضافة حساب قديم', save: 'إضافة على الحساب',
    body: h`${fixed ? '' : h`${F('العميل', I('q', '', 'placeholder="اكتب الاسم أو الرقم"'))}<div class="f" data-l></div><div class="f" data-ph hidden>${F('التليفون', I('phone', '', 'dir="ltr" inputmode="tel"'))}</div>`}${chips('المبلغ ده إيه؟', 'type', { debt: 'مديونية عليه', credit: 'رصيد ليه' }, 'debt', 'even')}${F(h`<b data-tl style="font-weight:400"></b>`, I('total', '', 'inputmode="decimal"'), 'h')}<div class="f h" data-pd>${F('المدفوع منه قبل كده (ج)', I('paid', '', 'inputmode="decimal" placeholder="0"'))}</div>${F('التاريخ', I('date', today(), `type="date" max="${today()}"`), 'h')}${F('ملاحظة', I('note', '', 'placeholder="مثلا: كورس 2025"'), 'h')}<div class="quote"></div><p class="f mute small"><span data-h></span> الحساب القديم مابيدخلش في دخل الاستوديو.</p>`,
    init(f) { f.oninput = () => up(f); f.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (!b) return; f.elements.q.value = l.find((x) => x.id === +b.dataset.id).name; c = l.find((x) => x.id === +b.dataset.id); up(f); f.elements.total.focus(); }); if (!fixed) f.elements.q.addEventListener('input', () => { c = null; }); up(f); },
    async submit(f, m) {
      const x = same(f); if (!fixed && !val(f, 'q').trim()) throw new Error('اكتب اسم العميل');
      const r = await call('old.add', { client_id: x?.id, name: fixed ? '' : val(f, 'q'), phone: fixed || x ? '' : val(f, 'phone'), total: money(val(f, 'total')), type: val(f, 'type'), paid: val(f, 'type') === 'credit' ? 0 : money(val(f, 'paid')) ?? 0, date: val(f, 'date'), note: val(f, 'note') });
      m.close(); toast('اتضاف الحساب القديم'); if (fixed) st.refresh(); else st.go('client', r.client_id); return false;
    } });
}
export function refundForm(p) {
  form({ title: `ترجيع فلوس: ${p.name}`, save: 'تسجيل المرتجع', body: h`<p class="f mute">المدفوع في المشروع ده ${egp(p.paid)}.</p>${F('المبلغ (ج)', I('amount', '', 'inputmode="decimal"'), 'h')}${chips('اترجّع إزاي', 'method', METHOD, 'cash', 'even', MIC)}${F('السبب', I('note'))}`,
    submit: async (f) => { await call('payment.refund', { project_id: p.id, amount: money(val(f, 'amount')), method: val(f, 'method'), note: val(f, 'note') }); done('اتسجل المرتجع'); } });
}

// ---------- خدمة إضافية / خصم / باقة ----------
export function chargeForm(p) {
  const S = st.catalog.services.filter((s) => s.active && s.unit !== 'hour'), A = st.catalog.addons.filter((a) => a.active);
  const own = ['own', 'خدمة بسعر خاص', h`<input type="radio" name="pick" value="" hidden><p class="spn">اكتب اسم الخدمة وسعرها تحت، وهتتضاف على حساب العميل ده بس.</p>`], more = A.length ? [['add', 'إضافات تصوير', h`<div class="scs">${A.map((a) => card('pick', `a${a.id}`, false, a.name, a.per > 1 ? `لكل ${a.per} ${a.unit}` : a.unit ? `لكل ${a.unit}` : 'مبلغ ثابت على الحجز', egp(a.price)))}</div>`]] : [];
  form({ title: `خدمة على حساب ${p.name}`, save: 'إضافة على الحساب', mid: true,
    body: h`${svcPick('الخدمة', 'pick', S, undefined, st.catalog, 's', [...more, own])}
      <div class="f" data-c>${F('اسم الخدمة', I('title'))}</div>${F(h`<b data-ql style="font-weight:400">العدد</b>`, I('qty', '1', 'inputmode="numeric"'), 't')}<div class="f t" data-c>${F('سعر الواحد (ج)', I('unit_price', '', 'inputmode="decimal"'))}</div><div class="f t" data-c>${F('تاريخ التسليم', I('due_date', '', 'type="date"'))}</div>
      <label class="f c" data-c><span>ضيفها في التسليمات</span><input type="checkbox" name="task" checked></label><div class="quote"><div class="r"><span>يتضاف على الحساب</span><b data-t>0 ج</b></div></div>`,
    init(f) {
      const up = () => { const k = val(f, 'pick'), a = k[0] === 'a' && A.find((x) => x.id === +k.slice(1)), s = k[0] === 's' && S.find((x) => x.id === +k.slice(1)); $$('[data-c]', f).forEach((x) => (x.hidden = !!a)); $('[data-ql]', f).textContent = a ? (a.unit ? `العدد (${a.unit})` : 'العدد') : 'العدد';
        const n = parse(val(f, 'qty')) || 0, u = parse(val(f, 'unit_price')); $('[data-t]', f).textContent = egp(a ? Math.ceil(n / a.per) * a.price : n * (u === null ? s?.price || 0 : u * 100) || 0); f.elements.unit_price.placeholder = s ? price(s.price) || 'اكتب السعر' : ''; };
      f.oninput = (e) => { if (e.target.name === 'pick') { const s = S.find((x) => `s${x.id}` === e.target.value), a = A.find((x) => `a${x.id}` === e.target.value); f.elements.title.value = s ? s.name : ''; f.elements.unit_price.value = ''; f.elements.qty.value = a ? a.per : 1; f.elements.task.checked = !s || !!s.delivers; } up(); }; bindPick(f, 'pick'); f.oninput({ target: $('input[name=pick]:checked', f) || { name: 'pick', value: '' } });
    },
    submit: async (f) => { const k = val(f, 'pick'); await call('charge.add', { project_id: p.id, addon_id: k[0] === 'a' ? +k.slice(1) : null, service_id: k[0] === 's' ? +k.slice(1) : null, title: val(f, 'title'), qty: whole(val(f, 'qty')), unit_price: money(val(f, 'unit_price'), 'السعر'), task: f.elements.task.checked, due_date: val(f, 'due_date') }); done('اتضافت الخدمة'); } });
}
export const discountForm = (p) => form({ title: `خصم على ${p.name}`, save: 'تطبيق الخصم', body: h`${F('الخصم (ج)', I('amount', '', 'inputmode="decimal"'), 'h')}${F('السبب', I('reason'), 'h')}`, submit: async (f) => { await call('charge.discount', { project_id: p.id, amount: money(val(f, 'amount')), reason: val(f, 'reason') }); done('اتسجل الخصم'); } });
export function subForm(p, ps = [p]) {
  const P = st.catalog.plans.filter((x) => x.active), G = st.catalog.services.map((s) => [s, P.filter((x) => x.service_id === s.id).sort((a, b) => a.minutes - b.minutes)]).filter((x) => x[1].length);
  form({ title: `اشتراك باقة: ${p.name}`, save: 'تسجيل الباقة', mid: true,
    body: h`${ps.length > 1 ? chips('حسابها على مشروع', 'project_id', ps.map((x) => [x.id, x.name]), ps[0].id) : ''}${picker('الباقة', G.map(([s, l]) => [`p${s.id}`, s.name, h`<div class="scs">${l.map((x) => card('plan_id', x.id, x === G[0][1][0], x.name.split(' - ')[0], '', x.price == null ? 'السعر مش متسجل' : egp(x.price), x.price == null ? '' : `الساعة بتقف بـ ${egp(Math.round((x.price * 60) / x.minutes / 100) * 100)}`))}</div>`]), `p${G[0]?.[0].id}`)}${F('سعر الباقة (ج)', I('price', '', 'inputmode="decimal"'), 't')}${F('خصم (ج)', I('discount', '', 'inputmode="decimal" placeholder="0"'), 't')}${F('ساعات هدية', I('gift', '', 'inputmode="decimal" placeholder="0"'), 't')}${F('هدايا وامتيازات (كل هدية في سطر)', h`<textarea name="perks" rows="2" placeholder="ريل هدية&#10;2 × برومو هدية"></textarea>`)}<div class="quote"></div>`,
    init(f) { const up = () => { const x = P.find((y) => y.id === +val(f, 'plan_id')); if (!x) return; f.elements.price.placeholder = price(x.price) || 'اكتب السعر'; const u = parse(val(f, 'price')), t = u === null ? x.price : u * 100, n = t == null ? null : t - (parse(val(f, 'discount')) || 0) * 100; set($('.quote', f), n == null ? h`<span class="mute">سعر الباقة دي لسه مش متحدد. اكتبه هنا، أو سجله في الإعدادات مرة واحدة.</span>` : h`<div class="r"><span>${hrs(x.minutes + Math.round((parse(val(f, 'gift')) || 0) * 60))}</span><b>${egp(n)}</b></div><div class="small mute">الحجز بيفتح بعد دفع ${egp(Math.ceil((n * st.settings.min_paid_pct) / 100))} على الأقل (${st.settings.min_paid_pct}%).</div>`); }; f.oninput = up; bindPick(f, 'plan_id'); up(); },
    submit: async (f) => { const perks = val(f, 'perks').split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(\d+)\s*[×xX*]\s*(.+)$/); return m ? { qty: +m[1], title: m[2] } : { qty: 1, title: x }; }); await call('sub.create', { project_id: +val(f, 'project_id') || ps[0].id, plan_id: +val(f, 'plan_id'), price: money(val(f, 'price'), 'السعر'), discount: money(val(f, 'discount'), 'الخصم') || 0, gift_minutes: Math.round((parse(val(f, 'gift')) || 0) * 60), perks }); done('اتسجلت الباقة'); } });
}
// باقة شهرية: سعر ثابت لكل شهر، ومحتويات بأعدادها للباقة كلها
export function monthlyForm(p, m = null) {
  const row = (x = {}) => h`<div class="mrow" data-row="${x.id || ''}"><input data-mt value="${x.title || ''}" placeholder="مثلا: بوست" aria-label="اسم البند" autocomplete="off">${step('data-mq aria-label="العدد"', x.qty ?? '', '1')}<button class="btn ico" type="button" data-mdel aria-label="شيل البند">${ico('trash')}</button></div>`;
  form({ title: m ? `تعديل ${m.name}` : `باقة شهرية: ${p.name}`, save: m ? 'حفظ التعديل' : 'تسجيل الباقة', mid: true,
    body: h`${F('اسم الباقة', I('name', m ? m.name : 'باقة شهرية'), 'h')}${F('بداية الباقة', I('start_date', m ? m.start_date : today(), 'type="date"'), 'h')}<div class="f h"><span>عدد الشهور</span>${step('name="months" aria-label="عدد الشهور"', m ? m.months : 1, '1')}</div>${F('سعر الشهر الواحد (ج)', I('price', m ? price(m.price) : '', 'inputmode="decimal"'), 'h')}
      <div class="f"><span>محتويات الباقة (العدد للباقة كلها، مش لكل شهر)</span><div data-rows>${(m ? m.items : [{}]).map(row)}</div><button class="btn sm" type="button" data-madd>ضيف بند</button></div><div class="quote"></div>`,
    init(f) {
      const up = () => { const n = parse(val(f, 'months')) || 0, t = Math.round(n * (parse(val(f, 'price')) || 0) * 100), q = $('.quote', f); set(q, h`<div class="r t" style="border:0;margin:0;padding:0"><span>الإجمالي</span><span>${Number.isFinite(t) ? egp(t) : '-'}</span></div>${m ? h`<div class="r"><span>مدفوع ${egp(m.paid)}</span><span>${t < m.paid ? 'أقل من المدفوع' : `باقي ${egp(t - m.paid)}`}</span></div>` : ''}`); };
      f.oninput = up; up();
      f.onclick = (e) => { const x = e.target.closest('[data-mdel]'), a = e.target.closest('[data-madd]'); if (x) { x.closest('.mrow').remove(); f.dirty = true; } if (a) { const t = document.createElement('div'); set(t, row()); const r = t.firstElementChild; $('[data-rows]', f).append(r); $('[data-mt]', r).focus(); f.dirty = true; } };
    },
    submit: async (f) => {
      const items = $$('.mrow', f).map((r) => ({ id: +r.dataset.row || null, title: $('[data-mt]', r).value.trim(), qty: whole($('[data-mq]', r).value) ?? 1 })).filter((x) => x.id || x.title);
      await call('monthly.save', { id: m?.id, project_id: p.id, name: val(f, 'name'), months: whole(val(f, 'months'), 'عدد الشهور') ?? 1, price: money(val(f, 'price'), 'سعر الشهر'), start_date: val(f, 'start_date'), items }); done(m ? 'اتحفظ التعديل' : 'اتسجلت الباقة');
    } });
}
export const hoursForm = (s) => form({ title: `ساعات ${s.name}`, save: 'خصم الساعات',
  body: h`${chips('عايز تعمل إيه؟', 'type', { cut: 'خصم ساعات', add: 'إضافة ساعات' }, 'cut', 'even', { cut: 'minus', add: 'plus' })}${F('الساعات', I('hh', '', 'inputmode="numeric" placeholder="0"'), 't')}${F('الدقايق', I('mm', '', 'inputmode="numeric" placeholder="0"'), 't')}${F('التاريخ', I('date', today(), `type="date" max="${today()}"`), 't')}${F('ملاحظة', I('note', '', 'placeholder="مثلا: تصوير من قبل البرنامج"'))}<div class="quote"></div>`,
  init(f) { const up = () => { const cut = val(f, 'type') === 'cut', m = (parse(val(f, 'hh')) || 0) * 60 + (parse(val(f, 'mm')) || 0), z = s.left + (cut ? -m : m); $('[type=submit]', f.closest('dialog')).textContent = cut ? 'خصم الساعات' : 'إضافة الساعات'; set($('.quote', f), h`<div class="r"><span>فاضل في الباقة دلوقتي</span><b>${hrs(s.left)}</b></div><div class="r"><span>هيبقى</span><b class="${z < 0 ? 'due' : ''}">${z < 0 ? 'أكتر من المتبقي' : hrs(Math.round(z))}</b></div>`); }; f.oninput = up; up(); },
  submit: async (f) => { const cut = val(f, 'type') === 'cut', m = Math.round((parse(val(f, 'hh')) || 0) * 60 + (whole(val(f, 'mm')) || 0)); if (!m) throw new Error('اكتب عدد الساعات أو الدقايق'); await call('sub.hours', { id: s.id, type: val(f, 'type'), minutes: m, date: val(f, 'date'), note: val(f, 'note') }); done(cut ? 'اتخصمت الساعات' : 'اتضافت الساعات'); } });
export async function moveForm(s) {
  const l = await call('sub.loose', { id: s.id });
  form({ title: 'حجوزات بالسعر العادي', save: 'اخصمها من الباقة', mid: true,
    body: h`<p class="f mute">اللي هتختاره هيتشال مبلغه من الحساب، وساعاته تتخصم من ${s.name}.</p>${l.map((b) => h`<label class="f c"><span>${dstr(b.start_at)}، ${span2(b)} (${hrs(b.minutes)})، ${egp(b.amount)}</span><input type="checkbox" data-b="${b.id}" checked></label>`)}<div class="quote"></div>`,
    init(f) { const up = () => { const x = l.filter((b) => $(`[data-b="${b.id}"]`, f).checked), m = x.reduce((t, b) => t + b.minutes, 0), z = s.left - m; set($('.quote', f), h`<div class="r"><span>يتخصم من الباقة</span><b>${hrs(m)}</b></div><div class="r"><span>يتشال من الحساب</span><b>${egp(x.reduce((t, b) => t + b.amount, 0))}</b></div><div class="r"><span>هيفضل في الباقة</span><b class="${z < 0 ? 'due' : ''}">${z < 0 ? 'الساعات مش مكفية' : hrs(z)}</b></div>`); }; f.oninput = up; up(); },
    submit: async (f) => { await call('sub.move', { id: s.id, bookings: $$('[data-b]:checked', f).map((x) => +x.dataset.b) }); done('الحجوزات اتخصمت من الباقة'); } });
}
export const perkForm = (s) => form({ title: `امتياز على ${s.name}`, save: 'إضافة',
  body: h`${chips('النوع', 'k', { perk: 'هدية (ريل، برومو...)', gift: 'ساعات هدية', off: 'خصم على الباقة' }, 'perk', 'even', { perk: 'gift', gift: 'clock', off: 'tag' })}<div class="f h" data-k="perk">${F('اسم الهدية', I('title', 'ريل هدية'))}</div><div class="f h" data-k="perk">${F('العدد', I('qty', '1', 'inputmode="numeric"'))}</div><div class="f h" data-k="gift">${F('عدد الساعات', I('hours', '1', 'inputmode="decimal"'))}</div><div class="f h" data-k="off">${F('الخصم (ج)', I('amount', '', 'inputmode="decimal"'))}</div><div class="f h" data-k="off">${F('السبب', I('reason'))}</div>`,
  init(f) { const up = () => $$('[data-k]', f).forEach((x) => (x.hidden = x.dataset.k !== val(f, 'k'))); f.oninput = up; up(); },
  submit: async (f) => { const k = val(f, 'k'); if (k === 'perk') await call('sub.perk', { id: s.id, title: val(f, 'title'), qty: whole(val(f, 'qty')) }); else if (k === 'gift') await call('sub.gift', { id: s.id, minutes: Math.round((parse(val(f, 'hours')) || 0) * 60) }); else await call('sub.discount', { id: s.id, amount: money(val(f, 'amount'), 'الخصم'), reason: val(f, 'reason') }); done('اتضاف الامتياز'); } });
export const taskForm = (t) => form({ title: t.id ? 'تعديل التسليم' : 'تسليم جديد', save: 'حفظ', body: h`${F('المطلوب', I('title', t.title))}${F('ميعاد التسليم', I('due_date', t.due_date, 'type="date"'), 'h')}`, submit: async (f) => { await call('task.save', { id: t.id, project_id: t.project_id, status: t.status, title: val(f, 'title'), due_date: val(f, 'due_date') }); done('اتحفظ'); } });
export async function expenseForm() {
  const P = await call('project.list', {}); form({ title: 'مصروف جديد', save: 'تسجيل المصروف', body: h`${F('البيان', I('title'))}${F('المبلغ (ج)', I('amount', '', 'inputmode="decimal"'), 't')}${F('النوع', h`${I('category', '', 'list="cats"')}<datalist id="cats">${['إيجار', 'كهرباء ونت', 'مرتبات', 'معدات', 'صيانة', 'مونتير', 'إعلانات', 'مواصلات'].map((x) => h`<option value="${x}">`)}</datalist>`, 't')}${F('التاريخ', I('date', today(), 'type="date"'), 't')}${chips('اتدفع إزاي', 'method', METHOD, 'cash', 'even', MIC)}${F('تبع مشروع (اختياري)', h`<select name="project_id"><option value="">مصروف عام</option>${opts(P.map((p) => [p.id, `${p.client} / ${p.name}`]))}</select>`)}`,
    submit: async (f) => { const v = Object.fromEntries(new FormData(f)); await call('expense.save', { ...v, amount: money(v.amount), project_id: +v.project_id || null }); done('اتسجل المصروف'); } });
}
// ---------- الإعدادات ----------
export const serviceForm = (s = {}) => form({ title: s.id ? 'تعديل خدمة' : 'خدمة جديدة', save: 'حفظ الخدمة', body: h`${F('اسم الخدمة', I('name', s.name))}${F('النوع', h`<select name="category">${opts(Object.fromEntries(Object.entries(CAT).filter(([k]) => k !== 'channel' || s.category === k)), s.category || 'other')}</select>`, 't')}${F('السعر لـ', h`<select name="unit">${opts(UNIT, s.unit || 'piece')}</select>`, 't')}${F('السعر (ج)', I('price', price(s.price), 'inputmode="decimal"'), 't')}<div class="f" data-x>${F('سعر الساعة الزيادة (ج)', I('extra_hour', price(s.extra_hour), 'inputmode="decimal" placeholder="سيبها فاضية لو الوقت مابيفرقش"'))}<span class="small mute">السعر شامل ساعة لكل واحد، واللي بعدها بيتحسب بالرقم ده.</span></div>${F('التفاصيل', h`<textarea name="details" rows="2">${s.details || ''}</textarea>`)}${[['is_from', 'السعر ده "يبدأ من"'], ['external', 'تصوير خارجي (ما بيشغلش الاستوديو)'], ['delivers', 'ليها تسليم (بتنزل في التسليمات)']].map(([k, t]) => h`<label class="f c"><span>${t}</span><input type="checkbox" name="${k}" ${raw(s[k] ? 'checked' : '')}></label>`)}`,
  init(f) { const u = () => { $('[data-x]', f).hidden = val(f, 'unit') !== 'piece'; }; f.oninput = u; u(); },
  submit: async (f) => { await call('service.save', { extra_hour: money(val(f, 'extra_hour'), 'سعر الساعة الزيادة'), id: s.id, active: s.active ?? 1, name: val(f, 'name'), category: val(f, 'category'), unit: val(f, 'unit'), price: money(val(f, 'price'), 'السعر'), details: val(f, 'details'), is_from: f.elements.is_from.checked, external: f.elements.external.checked, delivers: f.elements.delivers.checked }); done('اتحفظت الخدمة'); } });
export const planForm = (p = {}) => form({ title: p.id ? 'تعديل باقة' : 'باقة جديدة', save: 'حفظ الباقة', body: h`${F('اسم الباقة', I('name', p.name))}${F('الخدمة', h`<select name="service_id">${opts(st.catalog.services.filter((s) => !s.deleted && s.unit === 'hour' && s.category !== 'raw').map((s) => [s.id, s.name]), p.service_id)}</select>`)}${F('عدد الساعات', I('hours', p.minutes ? p.minutes / 60 : '', 'inputmode="decimal"'), 'h')}${F('السعر (ج)', I('price', price(p.price), 'inputmode="decimal"'), 'h')}`, submit: async (f) => { await call('plan.save', { id: p.id, active: p.active ?? 1, name: val(f, 'name'), service_id: +val(f, 'service_id'), minutes: Math.round((parse(val(f, 'hours')) || 0) * 60), price: money(val(f, 'price'), 'السعر') }); done('اتحفظت الباقة'); } });
export const addonForm = (a = {}) => form({ title: a.id ? 'تعديل إضافة' : 'إضافة تصوير جديدة', save: 'حفظ الإضافة', body: h`${F('الاسم', I('name', a.name))}${F('السعر (ج)', I('price', price(a.price), 'inputmode="decimal"'), 't')}${F('لكل كام', I('per', a.per || 1, 'inputmode="numeric"'), 't')}${F('الوحدة (زي: لقطة)', I('unit', a.unit), 't')}<p class="f small mute">سيب الوحدة فاضية لو الإضافة بمبلغ ثابت على الحجز كله.</p>`, submit: async (f) => { await call('addon.save', { id: a.id, active: a.active ?? 1, name: val(f, 'name'), price: money(val(f, 'price'), 'السعر'), per: whole(val(f, 'per')) || 1, unit: val(f, 'unit') }); done('اتحفظت الإضافة'); } });
export const profileForm = (p = {}) => form({ title: p.id ? 'تعديل جودة تصوير' : 'جودة تصوير جديدة', save: 'حفظ', body: h`${F('الاسم', I('name', p.name))}${F('سعر الفيديو كنسبة من قيمة الحجز (%)', I('pct', p.pct, 'inputmode="numeric"'))}`, submit: async (f) => { await call('profile.save', { id: p.id, active: p.active ?? 1, name: val(f, 'name'), pct: whole(val(f, 'pct'), 'النسبة') }); done('اتحفظ'); } });

// ---------- التذكيرات ----------
const soon = () => { const d = new Date(Date.now() + 36e5); d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0); return d; };
const remTime = (d, t) => h`${F('اليوم', I('date', d, 'type="date"'), 'h')}${F('الساعة', I('time', t, 'type="time"'), 'h')}`;
export async function remForm(r = {}) {
  const l = await call('client.list'); const n = soon(), pad = (x) => String(x).padStart(2, '0'); const d = r.at?.slice(0, 10) || r.date || iso(n), t = r.at?.slice(11, 16) || r.time || `${pad(n.getHours())}:${pad(n.getMinutes())}`;
  form({ title: r.id ? 'تعديل التذكير' : 'تذكير جديد', save: r.id ? 'حفظ التعديل' : 'حفظ التذكير',
    body: h`${F('أفكرك بإيه؟', I('title', r.title, 'placeholder="مثلا: أكلم العميل أأكد ميعاد التصوير"'))}${remTime(d, t)}${F('العميل (اختياري)', h`<select name="client_id"><option value="">من غير عميل</option>${l.map((c) => h`<option value="${c.id}" ${raw(c.id === r.client_id ? 'selected' : '')}>${c.name}</option>`)}</select>`)}${F('ملاحظة', I('note', r.note))}`,
    async submit(f) { const v = Object.fromEntries(new FormData(f)); await call('rem.save', { ...v, client_id: +v.client_id || null, id: r.id }); done(r.id ? 'اتحفظ التعديل' : `هفكرك ${v.date === today() ? 'النهاردة' : dstr(v.date)} ${t12(v.time)}`); } });
}
// نفس النافذة لما الميعاد ييجي أو لما تدوس على التذكير: تأكيد أو ترحيل أو إلغاء
export function remView(r, due) {
  const late = r.status === 'open' && D(r.at) <= new Date(); const tom = add(today(), 1);
  form({ title: due ? 'جه ميعاد التذكير' : r.status === 'done' ? 'تذكير اتأكد' : 'تذكير', save: 'تأكيد', extra: h`<button class="btn" type="button" data-move aria-expanded="false">ترحيل</button><button class="btn red" type="button" data-cancel>إلغاء التذكير</button>`,
    body: h`<div class="f remq"><span class="li">${ico('bell')}</span><div><b>${r.title}</b><div class="mute">${dstr(r.at)} ${t12(r.at)}${late && !due ? '، فات ميعاده' : ''}</div>${r.client ? h`<div>${r.client}</div>` : ''}${r.note ? h`<p>${r.note}</p>` : ''}</div><button class="btn sm" type="button" data-edit>تعديل</button></div>
      <div class="f" data-mv hidden><span>أفكرك تاني إمتى؟</span><div class="row">${[[10, 'بعد 10 دقايق'], [30, 'بعد نص ساعة'], [60, 'بعد ساعة'], [180, 'بعد 3 ساعات']].map(([m, t]) => h`<button class="btn" type="button" data-in="${m}">${t}</button>`)}<button class="btn" type="button" data-tom>بكرة ${t12(r.at)}</button></div><div class="mvat">${remTime(tom, r.at.slice(11, 16))}<button class="btn" type="button" data-at>رحّل للميعاد ده</button></div></div>`,
    init(f, m) {
      $('.ft [data-x]', f).remove(); const run = (fn, t) => async () => { try { const x = await fn(); m.close(); done(typeof t === 'function' ? t(x) : t); } catch (e) { m.error(e); } }; const to = (x) => `اترحّل لـ ${x.at.slice(0, 10) === today() ? 'النهاردة' : dstr(x.at)} ${t12(x.at)}`; const move = (a) => run(() => call('rem.move', { id: r.id, ...a() }), to);
      $('[data-move]', f).onclick = (e) => { const p = $('[data-mv]', f); p.hidden = !p.hidden; e.currentTarget.setAttribute('aria-expanded', String(!p.hidden)); if (!p.hidden) p.scrollIntoView({ block: 'nearest' }); };
      $$('[data-in]', f).forEach((b) => (b.onclick = move(() => ({ minutes: +b.dataset.in })))); $('[data-tom]', f).onclick = move(() => ({ date: tom, time: r.at.slice(11, 16) })); $('[data-at]', f).onclick = move(() => ({ date: val(f, 'date'), time: val(f, 'time') }));
      $('.mvat', f).onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); $('[data-at]', f).click(); } };
      $('[data-cancel]', f).onclick = run(() => call('rem.status', { id: r.id, status: 'cancelled' }), 'اتلغى التذكير'); $('[data-edit]', f).onclick = () => remForm(r).catch(m.error);
      if (r.status === 'done') { $('[type=submit]', f).remove(); $('[data-cancel]', f).remove(); }
      setTimeout(() => { const t = $('.hd span', f); if (t) { t.tabIndex = -1; t.focus(); } }); // عشان Enter وانت بتكتب مايأكدش التذكير بالغلط
    },
    async submit() { await call('rem.status', { id: r.id, status: 'done' }); done('اتأكد التذكير'); } });
}
