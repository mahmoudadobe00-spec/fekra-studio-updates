// أدوات مشتركة للواجهة
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
const out = (v) => v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(out).join('') : v instanceof Raw ? v.s : String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const h = (p, ...v) => new Raw(p.reduce((a, s, i) => a + s + (i < v.length ? out(v[i]) : ''), ''));

// أيقونات خط واحد 24×24
const IC = { bell: 'M6 10a6 6 0 0 1 12 0c0 5 2 6.500 2 6.500H4S6 15 6 10M10 20a2.200 2.200 0 0 0 4 0', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12M18 6 6 18', check: 'm5 12.5 4.500 4.500L19 7.500', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4', user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.500 20.500c.7-3.700 3.700-6 7.500-6s6.800 2.300 7.500 6', userplus: 'M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M2.500 20.500c.7-3.700 3.700-6 7.500-6 2 0 3.800.6 5.200 1.800M19 14v6M16 17h6', users: 'M9 4.500a3.700 3.700 0 1 0 0 7.500 3.700 3.700 0 0 0 0-7.500M2.500 19.500c.6-3.300 3.200-5.200 6.500-5.200s5.900 1.900 6.500 5.200M16 4.800a3.700 3.700 0 0 1 0 7M18 14.700c1.900.7 3.100 2.400 3.500 4.800', cash: 'M4.500 6h15A1.500 1.500 0 0 1 21 7.500v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 16.500v-9A1.500 1.500 0 0 1 4.500 6M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M6.500 12h.01M17.500 12h.01', phone: 'M8 3h8a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 16 21H8a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 8 3M11 18h2', bolt: 'M13 3 5 13.500h6L10 21l8-10.500h-6z', cal: 'M5.500 5h13A1.500 1.500 0 0 1 20 6.500v12a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18.500v-12A1.500 1.500 0 0 1 5.500 5M4 10h16M8 3v4M16 3v4', home: 'M4 11.500 12 4l8 7.500M6 10v8.500A1.500 1.500 0 0 0 7.500 20h9a1.500 1.500 0 0 0 1.500-1.500V10M10 20v-5h4v5', clap: 'M4 10h16v8.500a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18.500zM4 10l.8-4.500L20 4v2.500L4 10M9 5l1.500 3.700M14 4.500l1.500 3', tasks: 'm4 6.500 1.700 1.700L9 5M4 16.500l1.700 1.700L9 15M13 7h7M13 17h7', chart: 'M4 20h16M7 16v-5M12 16V6M17 16V9', clock: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M12 7.500V12l3 2', gear: 'M4 7h9M18 7h2M4 17h2M11 17h9M15.500 4.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600M8.500 14.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', copy: 'M9.500 9h9A1.500 1.500 0 0 1 20 10.500v8a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 8 18.500v-8A1.500 1.500 0 0 1 9.500 9M5 15.500A1.500 1.500 0 0 1 4 14V5.500A1.500 1.500 0 0 1 5.500 4H14a1.500 1.500 0 0 1 1.400 1', doc: 'M7 3.500h7l5 5V19a1.500 1.500 0 0 1-1.500 1.500h-10.500A1.500 1.500 0 0 1 5.500 19V5A1.500 1.500 0 0 1 7 3.500M13.500 3.500V9H19M9 13h6M9 16.500h4', box: 'M4 5h16v4H4zM5.500 9v9.500A1.500 1.500 0 0 0 7 20h10a1.500 1.500 0 0 0 1.500-1.500V9M10 13h4', undo: 'M8 5 4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-3', gift: 'M4 9h16v3.500H4zM5.500 12.500V20h13v-7.500M12 9v11M12 9S11 4 8.500 4.500 8 9 12 9M12 9s1-5 3.500-4.500S16 9 12 9', tag: 'M4 4h7.500L20 12.500 12.500 20 4 11.500zM8 8h.01', layers: 'm12 4 8.500 4.500L12 13 3.500 8.500zM3.500 12.500 12 17l8.500-4.500M3.500 16 12 20.500 20.500 16', right: 'm9 5 7 7-7 7', left: 'm15 5-7 7 7 7', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', shield: 'M12 3.500 5 6v5.500c0 4.300 2.900 7.500 7 9 4.100-1.500 7-4.700 7-9V6zM9 12l2.200 2.200L15 10', warn: 'M12 4 2.500 20h19zM12 10v4.500M12 17.200h.01', folder: 'M4 7V5.500A1.500 1.500 0 0 1 5.500 4H10l2 3h6.500A1.500 1.500 0 0 1 20 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500z', play: 'M8 5v14l11-7z', square: 'M7 7h10v10H7z', exit: 'M14 4H6.500A1.500 1.500 0 0 0 5 5.500v13A1.500 1.500 0 0 0 6.500 20H14M10 12h10M17 8.500l3.500 3.500-3.500 3.500', eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12M12 9.300a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400', lock: 'M6.500 10.500h11A1.500 1.500 0 0 1 19 12v7a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19v-7a1.500 1.500 0 0 1 1.500-1.500M8 10.500V8a4 4 0 0 1 8 0v2.500', bulb: 'M9 17.500h6M10 20.500h4M12 3.500a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 1.900v1.200h5v-1.200c0-.7.4-1.400 1-1.900A6 6 0 0 0 12 3.500', photo: 'M5.500 5h13A1.500 1.500 0 0 1 20 6.500v11a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500v-11A1.500 1.500 0 0 1 5.500 5M4 16l4.500-4.500L14 17M13 14l2.500-2.500L20 16M15 8.500h.01', stop: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M6 6l12 12', card: 'M4.500 6h15A1.500 1.500 0 0 1 21 7.500v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 16.500v-9A1.500 1.500 0 0 1 4.500 6M3 10h18M7 14.500h3' };
export const ico = (n) => raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[n]}"/></svg>`);
// كل زرار بياخد أيقونته من نوعه، عشان نفس الفعل يبقى بنفس الشكل في كل البرنامج
const BI = { newclient: 'userplus', newproject: 'plus', newc: 'userplus', newp: 'plus', quickpay: 'cash', new: 'plus', p: 'cash', paycl: 'cash', s: 'doc', cp: 'copy', e: 'edit', ed: 'edit', taskedit: 'edit', ar: 'box', r: 'undo', c: 'plus', sub: 'layers', d: 'tag', t: 'plus', exp: 'plus', add: 'plus', csv: 'down', rec: 'photo', voidp: 'x', voidc: 'x', voide: 'x', done: 'check', perk: 'gift', perkadd: 'gift', subclose: 'stop', monthly: 'layers', mpay: 'cash', medit: 'edit', mclose: 'stop', madd: 'plus', logo: 'photo', nologo: 'x', n: 'user', timer: 'play', resume: 'play', timerpause: 'clock', timercont: 'play', timerstop: 'square', timerreview: 'check', timerdrop: 'x', pasterec: 'copy', unrec: 'trash', reminder: 'bell', asrem: 'bell', move: 'clock', cancel: 'x', edit: 'edit' };
const icons = (el) => { for (const b of el.querySelectorAll('.btn')) if (!b.querySelector('svg')) { const k = Object.keys(b.dataset).find((x) => BI[x]); if (k && !('go' in b.dataset)) b.insertAdjacentHTML('afterbegin', String(ico(b.classList.contains('red') && k === 'c' ? 'x' : BI[k]))); } };
export const set = (el, x) => { el.innerHTML = out(x); icons(el); return el; };
export const ava = (name, c = '') => { const w = String(name || '?').trim().replace(/^(د|م|أ|ا)[./]\s*/, ''); let n = 0; for (const x of w) n = (n * 31 + x.codePointAt(0)) % 9973; return h`<span class="ava ${c}" style="--hu:${[42, 224, 160, 340, 270, 195, 18][n % 7]}" aria-hidden="true">${[...w][0]}</span>`; };
export const who = (name, sub, c) => h`<div class="who">${ava(name, c)}<div><b>${name}</b>${sub ? h`<div class="small mute">${sub}</div>` : ''}</div></div>`;

export async function call(method, args) {
  const r = await window.fekra.call(method, args);
  if (r.code === 'AUTH') dispatchEvent(new Event('locked'));
  if (r.error) { const e = new Error(r.error); e.code = r.code; e.info = r.info; throw e; }
  return r.data;
}
let tt; export const toast = (m, bad) => { const t = $('#toast'); set(t, h`${ico(bad ? 'warn' : 'check')}<span>${m}</span>`); t.className = bad ? 'on bad' : 'on'; clearTimeout(tt); tt = setTimeout(() => (t.className = ''), bad ? 6000 : 2600); };

export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const SAT = [6, 0, 1, 2, 3, 4, 5];
const p2 = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const D = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, +(s.slice(11, 13) || 0), +(s.slice(14, 16) || 0)); };
export const add = (s, n) => { const d = D(s.slice(0, 10)); d.setDate(d.getDate() + n); return iso(d); };
export const today = () => iso(new Date());
export const num = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const egp = (p) => `${p < 0 ? `\u2066-${num(-p / 100)}\u2069` : num(p / 100)} ج`;
export const hrs = (m) => { const a = Math.floor(m / 60), r = m % 60, q = { 15: 'ربع', 30: 'نص' }[r]; if (r) return a ? `${hrs(a * 60)} و${q || `${r} دقيقة`}` : q ? `${q} ساعة` : `${r} دقيقة`; return a === 1 ? 'ساعة' : a === 2 ? 'ساعتين' : a >= 3 && a <= 10 ? `${a} ساعات` : `${a} ساعة`; };
export const cnt = (n, one, two, few, many = one) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
export const t12 = (s) => { const [a, m] = (s.length > 5 ? s.slice(11, 16) : s).split(':').map(Number); return `${a % 12 || 12}:${p2(m)} ${a % 24 < 12 ? 'ص' : 'م'}`; };
export const h12 = (x) => `${x % 12 || 12} ${x % 24 < 12 ? 'ص' : 'م'}`;
export const dstr = (s) => { const d = D(s); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''}`; };
export const hm = (m) => `${p2(Math.floor((m % 1440) / 60))}:${p2(m % 60)}`;
export const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export const span = (b) => `${t12(b.start_at)} - ${t12(b.end_at)}`;
// أرقام عربي أو إنجليزي، بالجنيه، بترجع بالقرش
export const parse = (v) => { const s = String(v ?? '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/٫/g, '.').replace(/[,٬\s]/g, ''); return s === '' ? null : Number(s); };
export const money = (v, label = 'المبلغ') => { const n = parse(v); if (n === null) return null; if (!Number.isFinite(n) || n < 0) throw new Error(`${label} مش رقم مظبوط`); return Math.round(n * 100); };
export const whole = (v, label = 'العدد') => { const n = parse(v); if (n === null) return null; if (!Number.isInteger(n) || n < 0) throw new Error(`${label} لازم يكون رقم صحيح`); return n; };

export const METHOD = { cash: 'كاش', instapay: 'إنستا باي', vodafone: 'فودافون كاش' };
export const BST = { booked: 'محجوز', done: 'تم', cancelled: 'ملغي', noshow: 'العميل ماجاش' };
export const PST = { active: 'شغال', paused: 'متوقف', done: 'خلص', cancelled: 'ملغي' };
export const TST = { todo: 'لسه', editing: 'في المنتاج', review: 'مراجعة العميل', delivered: 'اتسلّم' };
export const CAT = { shoot: 'تصوير', reels: 'ريلز', raw: 'تصوير RAW', edit: 'منتاج', ai: 'فيديوهات AI', channel: 'إدارة قنوات', other: 'أخرى' };
export const UNIT = { hour: 'الساعة', piece: 'الواحد', halfday: 'نصف يوم', month: 'الشهر' };
export const LOGT = { client: 'عملاء', project: 'مشاريع', booking: 'حجوزات', package: 'باقات', charge: 'خدمات وخصومات', payment: 'دفعات', expense: 'مصروفات', task: 'تسليمات', reminder: 'تذكيرات', settings: 'إعدادات', login: 'الدخول' };
export const kind = (k) => (k === 'package' ? h`<span class="tag day">باقة</span>` : h`<span class="tag tung">فردي</span>`);
export const due = (v) => (v > 0 ? h`<span class="due n">${egp(v)}</span>` : v < 0 ? h`<span class="good n">ليه ${egp(-v)}</span>` : h`<span class="mute n">خالص</span>`);
export const opts = (o, sel) => (Array.isArray(o) ? o : Object.entries(o)).map(([v, t]) => h`<option value="${v}" ${raw(String(v) === String(sel ?? '') ? 'selected' : '')}>${t}</option>`);
export const empty = (t, b, i = 'bulb') => h`<div class="empty"><span class="em">${ico(i)}</span><p>${t}</p>${b}</div>`;

export function ask(text, yes, { red, no = 'رجوع', title = 'متأكد؟' } = {}) {
  const d = $('#ask'); set(d, h`<form method="dialog"><div class="hd">${title}</div><div class="bd"><p class="f">${text}</p></div><div class="ft"><button class="btn ${red ? 'red' : 'main'}" value="yes">${yes}</button><button class="btn" value="">${no}</button></div></form>`);
  return new Promise((ok) => { d.returnValue = ''; d.onclose = () => ok(d.returnValue === 'yes'); d.showModal(); });
}
// نافذة إدخال. submit بيرجع false لو النافذة تفضل مفتوحة
let leave = () => {};
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && $('#dlg').open && !$('#ask').open) { e.preventDefault(); leave(); } });
export function form({ title, body, save, submit, init, extra, side, mid, guard }) {
  const d = $('#dlg'); set(d, h`<form novalidate><div class="hd"><span>${title}</span><button class="btn" type="button" data-x aria-label="قفل">${ico('x')}</button></div><div class="md"><div class="bd">${body}</div>${side ? h`<aside>${side}</aside>` : ''}</div><div class="ft"><button class="btn main" type="submit">${save}</button><button class="btn" type="button" data-x>رجوع</button>${extra}<span class="err" role="alert"></span></div></form>`);
  const f = $('form', d), err = $('.err', d), btn = $('[type=submit]', d); let busy = false;
  const error = (e) => { err.replaceChildren(typeof e === 'string' ? e : e.message); };
  d.className = side ? 'wide' : mid ? 'mid' : ''; $$('button[data-x]', d).forEach((x) => (x.onclick = () => leave()));
  // مفيش خروج من غير سؤال لو في حاجة اتكتبت ولسه ماتحفظتش
  d.closedBy = 'none'; f.dirty = !!guard; f.addEventListener('input', () => { f.dirty = true; }); leave = async () => { if (f.dirty && !(await ask('اللي كتبته لسه ماتحفظش، ولو خرجت هيضيع.', 'اخرج من غير حفظ', { red: true, no: 'كمّل', title: 'لسه ماحفظتش' }))) return; if (f.isConnected) d.close(); };
  f.onsubmit = async (ev) => {
    ev.preventDefault(); if (busy) return; busy = true; btn.disabled = true; err.textContent = '';
    try { if ((await submit(f, { error, close: () => d.close() })) !== false) d.close(); } catch (e) { error(e); } finally { busy = false; btn.disabled = false; }
  };
  if (!d.open) d.showModal(); init?.(f, { error, close: () => d.close() }); $('input:not([type=hidden]):not([type=radio]),select,textarea', $('.bd', f))?.focus();
  return f;
}
export const val = (f, n) => f.elements[n]?.value ?? '';
export const F = (label, inner, cls = '') => h`<label class="f ${cls}"><span>${label}</span>${inner}</label>`;
// اختيار واحد بضغطة بدل القايمة المنسدلة
export const chips = (label, name, o, sel, cls = '', ic = {}) => h`<fieldset class="f ${cls.replace('even', '')}"><legend>${label}</legend><div class="chips ${cls.includes('even') ? 'even' : ''}" style="margin-top:6px">${(Array.isArray(o) ? o : Object.entries(o)).map(([v, t], i) => h`<label><input type="radio" name="${name}" value="${v}" ${raw((sel == null || sel === '' ? i === 0 : String(v) === String(sel)) ? 'checked' : '')}><span>${ic[v] ? ico(ic[v]) : ''}${t}</span></label>`)}</div></fieldset>`;
export const step = (attrs, v = '', ph = '0', by = 1) => h`<div class="step"><button type="button" data-st="-${by}" aria-label="قلل">${ico('minus')}</button><input value="${v ?? ''}" placeholder="${ph}" ${raw(attrs)} inputmode="numeric" autocomplete="off"><button type="button" data-st="${by}" aria-label="زود">${ico('plus')}</button></div>`;
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-st]'); if (!b) return; const i = b.parentNode.querySelector('input'); i.value = Math.max(0, (parse(i.value) ?? (+i.placeholder || 0)) + +b.dataset.st) || ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
export const MIC = { cash: 'cash', instapay: 'bolt', vodafone: 'phone' };
export const I = (name, v = '', attrs = '') => h`<input name="${name}" value="${v ?? ''}" ${raw(attrs)} autocomplete="off">`;

// فترات
export const PERIODS = { month: 'الشهر ده', last: 'الشهر اللي فات', d90: 'آخر 90 يوم', year: 'السنة دي', all: 'كل الفترات', custom: 'فترة محددة' };
export function range(p) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth();
  if (p.k === 'month') return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) };
  if (p.k === 'last') return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
  if (p.k === 'd90') return { from: add(today(), -89), to: today() };
  if (p.k === 'year') return { from: `${y}-01-01`, to: `${y}-12-31` };
  if (p.k === 'custom') return { from: p.from, to: p.to };
  return {};
}
export const periodUI = (p) => h`<select data-period aria-label="الفترة">${opts(PERIODS, p.k)}</select>${p.k === 'custom' ? h`<input type="date" data-pf value="${p.from}" aria-label="من"><input type="date" data-pt value="${p.to}" aria-label="إلى">` : ''}`;
export function bindPeriod(root, p, go) {
  $('[data-period]', root).onchange = (e) => { p.k = e.target.value; if (p.k === 'custom') { p.from ||= add(today(), -30); p.to ||= today(); } go(); };
  for (const [s, k] of [['[data-pf]', 'from'], ['[data-pt]', 'to']]) { const i = $(s, root); if (i) i.onchange = () => { if (i.value) { p[k] = i.value; go(); } }; }
}
