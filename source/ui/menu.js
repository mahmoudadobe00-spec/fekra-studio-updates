// منيو الأسعار: بيتبني من الأسعار المسجلة في البرنامج، ونفسه اللي بيطلع PDF
import { h, raw, num, egp, hrs, UNIT } from './lib.js';
import { FULL } from './brand.js';
import { split } from './pick.js';
const PER = { hour: 'للساعة', piece: '', halfday: 'لنصف اليوم', month: 'في الشهر' };
const money = (v) => num(v / 100);
const price = (x) => (x.price == null ? h`<b class="ask">السعر عند الطلب</b>` : h`${x.is_from ? h`<small>يبدأ من</small> ` : ''}<b>${money(x.price)}</b> <small>جنيه${PER[x.unit] ? ` ${PER[x.unit]}` : ''}</small>`);
const row = (x, name = x.name) => h`<div class="it"><div><h4>${name}</h4>${x.details ? h`<p>${x.details}</p>` : ''}</div><div class="pr">${price(x)}</div></div>`;
// الساعات ليها عمود لوحدها، فمش لازم تتكرر في الاسم
const pn = (p) => { const n = p.name.split(' - ')[0], x = n.replace(/\s+\d+\s+ساع(ة|ات)$/, ''); return x === 'باقة' ? n : x; };
export function menu(c, s) {
  const on = c.services.filter((x) => x.active), by = (k, f = () => true) => on.filter((x) => x.category === k && f(x)), plans = c.plans.filter((p) => p.active), adds = c.addons.filter((a) => a.active), prof = c.profiles.filter((p) => p.active);
  const sec = (t, sub, body, k = '') => h`<section class="sec ${k}"><div class="st"><h3>${t}</h3>${sub ? h`<p>${sub}</p>` : ''}</div>${body}</section>`;
  const packs = (x) => { const l = plans.filter((p) => p.service_id === x.id && p.price != null).sort((a, b) => a.minutes - b.minutes); return l.length ? h`<table><thead><tr><th>الباقة</th><th>الساعات</th><th>السعر</th><th>الساعة بتقف بـ</th></tr></thead><tbody>${l.map((p) => h`<tr><td>${pn(p)}</td><td>${hrs(p.minutes)}</td><td><b>${egp(p.price)}</b></td><td>${egp(Math.round((p.price * 60) / p.minutes / 100) * 100)}</td></tr>`)}</tbody></table>` : ''; };
  const shoot = by('shoot', (x) => !x.external), reels = by('reels', (x) => !x.external), ext = on.filter((x) => x.external), rent = by('raw'), xh = [...new Set(reels.filter((x) => x.extra_hour).map((x) => x.extra_hour))];
  const hasPacks = shoot.some((x) => plans.some((p) => p.service_id === x.id && p.price != null)), r0 = rent.find((x) => x.price != null);
  const { kids, Ns, bases, rest } = split(reels);
  const grid = bases.length ? h`<div class="bx"><table class="gr"><thead><tr><th>نوع الريل</th><th>الريل الواحد</th>${Ns.map((n) => h`<th>باقة ${n} ريلز</th>`)}</tr></thead><tbody>${bases.map((x) => h`<tr><td><h4>${x.name.split(' - ').pop()}</h4><p>${x.details}</p></td><td><b>${egp(x.price)}</b></td>${Ns.map((n) => { const k = kids.find((y) => y.pack_of === x.id && y.pack_n === n); return h`<td>${k ? h`<b>${egp(k.price)}</b><small>الريل بـ ${egp(Math.round(k.price / n / 100) * 100)}</small>` : '-'}</td>`; })}</tr>`)}</tbody></table></div>` : '';
  const reelNote = xh.length === 1 ? `الريل الواحد مع المنتاج شامل ساعة تصوير، وكل ساعة زيادة بـ ${egp(xh[0])}.` : '';
  return h`<div class="pm"><header><div class="lg">${s.logo ? h`<img src="${s.logo}" alt="${s.studio_name}">` : /^fekra studio$/i.test(s.studio_name.trim()) ? raw(FULL) : h`<b>${s.studio_name}</b>`}</div><div><h2>منيو الأسعار</h2><p>الخدمات والباقات والأسعار بالجنيه المصري</p>${s.phone || s.address ? h`<p>${s.phone ? h`<bdi dir="ltr">${s.phone}</bdi>` : ''}${s.phone && s.address ? '، ' : ''}${s.address}</p>` : ''}</div></header>
    ${shoot.length ? sec('تصوير الشرح', 'بالساعة أو بباقة ساعات', h`<div class="cols">${shoot.map((x) => h`<div class="bx">${row(x)}${packs(x)}</div>`)}</div>${hasPacks ? h`<p class="nt">الباقة بتبدأ بعد دفع ${s.min_paid_pct}% من سعرها.</p>` : ''}`) : ''}
    ${reels.length ? sec('الريلز', 'تصوير داخل الاستوديو', h`${grid}${rest.length ? h`<div class="ls">${rest.map((x) => row(x))}</div>` : ''}${reelNote ? h`<p class="nt">${reelNote}</p>` : xh.length ? h`<p class="nt">${reels.filter((x) => x.extra_hour).map((x) => `${x.name}: شامل ساعة، والساعة الزيادة ${egp(x.extra_hour)}`).join('. ')}.</p>` : ''}`) : ''}
    ${adds.length ? sec('إضافات على التصوير', '', h`<div class="ls">${adds.map((a) => h`<div class="it"><div><h4>${a.name}</h4><p>${a.per > 1 ? `كل ${a.per} ${a.per <= 10 && a.unit === 'لقطة' ? 'لقطات' : a.unit}، والمجموعة الناقصة بتتحسب كاملة` : a.unit ? `لكل ${a.unit}` : 'مبلغ ثابت على الحجز'}</p></div><div class="pr"><b>${money(a.price)}</b> <small>جنيه</small></div></div>`)}</div>`) : ''}
    ${rent.length ? sec('تأجير الاستوديو وتسليم RAW', '', h`<div class="ls">${rent.map((x) => row(x))}</div>${prof.length ? h`<p class="nt"><b>إيجار الاستوديو حاجة، وتكلفة الفيديوهات بتتضاف عليه.</b> كل فيديو بيتحسب بنسبة من قيمة إيجار الساعات حسب الجودة، والحساب كله = إيجار الساعات + تكلفة كل الفيديوهات.</p><div class="raw3">${prof.map((p) => { const v = r0 && Math.round((r0.price * p.pct) / 100); return h`<div><span>${p.name}</span><b>زيادة ${p.pct}% لكل فيديو</b>${r0 ? h`<span>حجز ساعة وفيديو واحد: إيجار ${money(r0.price)} + فيديو ${money(v)} = <strong>${egp(r0.price + v)}</strong></span>` : ''}</div>`; })}</div>` : ''}`) : ''}
    ${by('edit').length ? sec('منتاج الريلز', 'منتاج من غير تصوير', h`<div class="ls">${by('edit', (x) => !x.external).map((x) => row(x))}</div>`) : ''}
    ${ext.length ? sec('التصوير الخارجي', '', h`<div class="ls">${ext.map((x) => row(x))}</div>`) : ''}
    ${by('ai').length ? sec('فيديوهات AI', '', h`<div class="ls">${by('ai', (x) => !x.external).map((x) => row(x))}</div>`) : ''}
    ${on.some((x) => ['other', 'channel'].includes(x.category) && !x.external) ? sec('خدمات تانية', '', h`<div class="ls">${on.filter((x) => ['other', 'channel'].includes(x.category) && !x.external).map((x) => row(x))}</div>`) : ''}</div>`;
}
