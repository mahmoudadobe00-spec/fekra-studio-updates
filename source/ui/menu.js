// منيو الأسعار: بيتبني من الأسعار المسجلة في البرنامج، ونفسه اللي بيطلع PDF
import { h, raw, num, egp, hrs, UNIT } from './lib.js';
import { LOGO } from './brand.js';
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
  const reelNote = xh.length === 1 ? `ريلز التصوير مع المنتاج شاملة ساعة تصوير لكل ريل، وكل ساعة زيادة بـ ${egp(xh[0])}.` : '';
  return h`<div class="pm"><header><div class="lg">${s.logo ? h`<img src="${s.logo}" alt="${s.studio_name}">` : /^fekra studio$/i.test(s.studio_name.trim()) ? raw(LOGO) : h`<b>${s.studio_name}</b>`}</div><div><h2>منيو الأسعار</h2><p>الخدمات والباقات والأسعار بالجنيه المصري</p>${s.phone || s.address ? h`<p>${s.phone ? h`<bdi dir="ltr">${s.phone}</bdi>` : ''}${s.phone && s.address ? '، ' : ''}${s.address}</p>` : ''}</div></header>
    ${shoot.length ? sec('تصوير الشرح', 'بالساعة أو بباقة ساعات', h`<div class="cols">${shoot.map((x) => h`<div class="bx">${row(x)}${packs(x)}</div>`)}</div>${hasPacks ? h`<p class="nt">الباقة بتبدأ بعد دفع ${s.min_paid_pct}% من سعرها.</p>` : ''}`) : ''}
    ${reels.length ? sec('الريلز', 'تصوير داخل الاستوديو', h`<div class="ls">${reels.map((x) => row(x))}</div>${reelNote ? h`<p class="nt">${reelNote}</p>` : xh.length ? h`<p class="nt">${reels.filter((x) => x.extra_hour).map((x) => `${x.name}: شامل ساعة، والساعة الزيادة ${egp(x.extra_hour)}`).join('. ')}.</p>` : ''}`) : ''}
    ${adds.length ? sec('إضافات على التصوير', '', h`<div class="ls">${adds.map((a) => h`<div class="it"><div><h4>${a.name}</h4><p>${a.per > 1 ? `كل ${a.per} ${a.per <= 10 && a.unit === 'لقطة' ? 'لقطات' : a.unit}، والمجموعة الناقصة بتتحسب كاملة` : a.unit ? `لكل ${a.unit}` : 'مبلغ ثابت على الحجز'}</p></div><div class="pr"><b>${money(a.price)}</b> <small>جنيه</small></div></div>`)}</div>`) : ''}
    ${rent.length ? sec('تأجير الاستوديو وتسليم RAW', '', h`<div class="ls">${rent.map((x) => row(x))}</div>${prof.length ? h`<div class="raw3">${prof.map((p) => h`<div><b>${p.pct}%</b><span>${p.name}</span></div>`)}</div><p class="nt">سعر كل فيديو نسبة من قيمة حجز الساعات، حسب الجودة.${r0 ? ` مثال: حجز ساعتين بـ ${egp(r0.price * 2)}، يبقى الفيديو ${prof.map((p) => `بـ ${egp(Math.round((r0.price * 2 * p.pct) / 100))}`).join(' أو ')}.` : ''}</p>` : ''}`) : ''}
    ${by('edit').length ? sec('منتاج الريلز', 'منتاج من غير تصوير', h`<div class="ls">${by('edit', (x) => !x.external).map((x) => row(x))}</div>`) : ''}
    ${ext.length ? sec('التصوير الخارجي', '', h`<div class="ls">${ext.map((x) => row(x))}</div>`) : ''}
    ${by('ai').length ? sec('فيديوهات AI', '', h`<div class="ls">${by('ai', (x) => !x.external).map((x) => row(x))}</div>`) : ''}
    ${on.some((x) => ['other', 'channel'].includes(x.category) && !x.external) ? sec('خدمات تانية', '', h`<div class="ls">${on.filter((x) => ['other', 'channel'].includes(x.category) && !x.external).map((x) => row(x))}</div>`) : ''}</div>`;
}
