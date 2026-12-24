// اختيار الخدمة بنفس أقسام المنيو وأسعاره وكلامه: مستخدم في الحجز وإضافة الخدمات والباقات والإعدادات
import { h, raw, egp, $, $$ } from './lib.js';
const PER = { hour: ' للساعة', piece: '', halfday: ' لنصف اليوم', month: ' في الشهر' };
export const tag = (x) => (x.price == null ? 'السعر عند الطلب' : `${x.is_from ? 'يبدأ من ' : ''}${egp(x.price)}${PER[x.unit] || ''}`);
const secOf = (x) => (x.external ? 'ext' : x.category === 'channel' ? 'other' : x.category);
export const SEC = { shoot: 'تصوير الشرح', reels: 'الريلز', raw: 'RAW وتأجير', ext: 'تصوير خارجي', edit: 'منتاج بس', ai: 'فيديوهات AI', other: 'خدمات تانية' };
export const secs = (l) => Object.keys(SEC).map((k) => [k, SEC[k], l.filter((x) => secOf(x) === k)]).filter((x) => x[2].length);
// الريل الواحد قدام باقاته في نفس السطر
export function split(reels) {
  const kids = reels.filter((x) => x.pack_of && x.price != null && reels.some((y) => y.id === x.pack_of && y.price != null)), Ns = [...new Set(kids.map((x) => x.pack_n))].sort((a, b) => a - b);
  const bases = reels.filter((x) => kids.some((k) => k.pack_of === x.id)).sort((a, b) => a.price - b.price); return { kids, Ns, bases, rest: reels.filter((x) => !kids.includes(x) && !bases.includes(x)) };
}
export const card = (name, v, on, title, sub, price, more = '') => h`<label class="sc"><input type="radio" name="${name}" value="${v}" ${raw(on ? 'checked' : '')}><span><b>${title}</b>${sub ? h`<small>${sub}</small>` : ''}<em>${price}</em>${more ? h`<small>${more}</small>` : ''}</span></label>`;
const cards = (name, l, sel, pre) => (l.length ? h`<div class="scs">${l.map((x) => card(name, pre + x.id, pre + x.id === sel, x.name, x.details, tag(x)))}</div>` : '');
const reelGrid = (name, l, sel, pre) => {
  const { kids, Ns, bases, rest } = split(l);
  const cell = (x) => (x ? h`<label class="sc" title="${x.name}"><input type="radio" name="${name}" value="${pre + x.id}" aria-label="${x.name}، ${tag(x)}" ${raw(pre + x.id === sel ? 'checked' : '')}><span><em>${egp(x.price)}</em>${x.pack_n ? h`<small>الريل بـ ${egp(Math.round(x.price / x.pack_n / 100) * 100)}</small>` : ''}</span></label>` : '');
  return h`${bases.length ? h`<table class="sgr"><thead><tr><th>نوع الريل</th><th>ريل واحد</th>${Ns.map((n) => h`<th>باقة ${n} ريلز</th>`)}</tr></thead><tbody>${bases.map((x) => h`<tr><td><b>${x.name.split(' - ').pop()}</b><small>${x.details}</small></td><td>${cell(x)}</td>${Ns.map((n) => h`<td>${cell(kids.find((k) => k.pack_of === x.id && k.pack_n === n))}</td>`)}</tr>`)}</tbody></table>` : ''}${cards(name, rest, sel, pre)}`;
};
export function notes(cat) {
  const S = cat.services.filter((x) => x.active), r = S.find((x) => x.category === 'raw' && x.price != null), P = cat.profiles.filter((p) => p.active), xh = [...new Set(S.filter((x) => x.category === 'reels' && x.extra_hour).map((x) => x.extra_hour))];
  return { reels: xh.length === 1 ? `الريل الواحد مع المنتاج شامل ساعة تصوير، وكل ساعة زيادة بـ ${egp(xh[0])}.` : '',
    raw: r && P.length ? `الحساب = إيجار الاستوديو (${egp(r.price)} للساعة) + تكلفة كل فيديو. الفيديو بـ ${P.map((p) => `${p.pct}%`).join(' أو ')} من قيمة الإيجار حسب الجودة.` : '' };
}
// groups: [مفتاح, عنوان, المحتوى, ملحوظة]
export const picker = (label, groups, open) => h`<fieldset class="f sp"><legend>${label}</legend>${groups.length > 1 ? h`<div class="spt" role="tablist">${groups.map(([k, t]) => h`<button type="button" role="tab" data-cat="${k}" aria-selected="${String(k === open)}">${t}</button>`)}</div>` : ''}${groups.map(([k, , body, note]) => h`<div data-panel="${k}" ${raw(k === open ? '' : 'hidden')}>${body}${note ? h`<p class="spn">${note}</p>` : ''}</div>`)}</fieldset>`;
export function svcPick(label, name, l, sel, cat, pre = '', extra = []) {
  const N = notes(cat), G = secs(l), first = G.length ? (G[0][0] === 'reels' ? split(G[0][2]).bases[0] : null) || G[0][2][0] : null, s = sel ?? (first ? pre + first.id : '');
  const g = G.map(([k, t, x]) => [k, t, k === 'reels' ? reelGrid(name, x, s, pre) : cards(name, x, s, pre), N[k]]);
  return picker(label, [...g, ...extra], G.find(([, , x]) => x.some((y) => pre + y.id === s))?.[0] || extra[0]?.[0]);
}
export function bindPick(f, name) {
  const show = (k) => { $$('.sp [data-cat]', f).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.cat === k))); $$('.sp [data-panel]', f).forEach((p) => (p.hidden = p.dataset.panel !== k)); };
  f.addEventListener('click', (e) => {
    const b = e.target.closest('.sp [data-cat]'); if (!b) return; show(b.dataset.cat); const p = $(`.sp [data-panel="${b.dataset.cat}"]`, f);
    if (!$(`input[name=${name}]:checked`, p)) { const r = $(`input[name=${name}]`, p); if (r) { r.checked = true; r.dispatchEvent(new Event('input', { bubbles: true })); } }
  });
  return () => { const r = $(`.sp input[name=${name}]:checked`, f); if (r) show(r.closest('[data-panel]').dataset.panel); };
}
