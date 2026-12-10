import { services, availability, bookingWindowDays, site, money } from '../site';

export function initBook() {
  if (!document.getElementById('bk')) return;

  const form = document.getElementById('bk') as HTMLFormElement;
  const daysEl = document.getElementById('days')!;
  const timesEl = document.getElementById('times')!;
  const summary = document.getElementById('summary')!;
  const offers = services.flatMap((s) => s.offers.map((o) => ({ ...o, service: s.name })));
  const userTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const homeTz = site.location.timezone;
  let day = '';
  let slot = 0;

  // Offset (ms) of a timezone at a given instant.
  const offset = (tz: string, t: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
  };
  // Wall-clock time in Kris's timezone -> instant.
  const zoned = (y: number, m: number, d: number, hh: number, mm: number) => {
    const guess = Date.UTC(y, m - 1, d, hh, mm);
    return guess - offset(homeTz, guess - offset(homeTz, guess));
  };
  const dayKey = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: userTz });

  const current = () => offers.find((o) => o.id === (form.elements.namedItem('offer') as RadioNodeList).value);

  function slots(minutes: number) {
    const now = Date.now();
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: homeTz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
    const out: number[] = [];
    for (let i = 0; i < bookingWindowDays; i++) {
      const base = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + i));
      const wd = base.getUTCDay() || 7;
      for (const [a, b] of availability[wd] || []) {
        const [ah, am] = a.split(':').map(Number);
        const [bh, bm] = b.split(':').map(Number);
        for (let m = ah * 60 + am; m + minutes <= bh * 60 + bm; m += 30) {
          const t = zoned(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), Math.floor(m / 60), m % 60);
          if (t > now + 12 * 3600e3) out.push(t);
        }
      }
    }
    return out;
  }

  function render() {
    const o = current();
    // Formats
    form.querySelectorAll<HTMLInputElement>('input[name=format]').forEach((r) => {
      const ok = !o || o.formats.includes(r.value as never);
      r.disabled = !ok;
      if (!ok && r.checked) r.checked = false;
    });
    if (o && o.formats.length === 1) (form.querySelector(`input[name=format][value=${o.formats[0]}]`) as HTMLInputElement).checked = true;
    if (!o) return;
    const all = slots(o.minutes);
    const byDay = new Map<string, number[]>();
    all.forEach((t) => { const k = dayKey(t); byDay.set(k, [...(byDay.get(k) || []), t]); });
    if (!byDay.has(day)) day = [...byDay.keys()][0] || '';
    daysEl.innerHTML = [...byDay.keys()].map((k) => {
      const d = new Date(k + 'T12:00:00');
      return `<button type="button" role="radio" aria-checked="${k === day}" data-day="${k}"><span>${d.toLocaleDateString(undefined, { weekday: 'short' })}</span><b>${d.getDate()}</b><span>${d.toLocaleDateString(undefined, { month: 'short' })}</span></button>`;
    }).join('');
    const list = byDay.get(day) || [];
    if (!list.includes(slot)) slot = 0;
    timesEl.innerHTML = list.length
      ? list.map((t) => `<button type="button" role="radio" aria-checked="${t === slot}" data-t="${t}">${new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</button>`).join('')
      : '<p class="mute">No open times in this window.</p>';
    const tzEl = document.getElementById('tz')!;
    const t0 = Math.floor(Date.now() / 60000) * 60000;
    const same = offset(userTz, t0) === offset(homeTz, t0);
    tzEl.textContent = same ? `Times are in ${homeTz.replace('_', ' ')}.` : `Times are shown in your time zone (${userTz.replace('_', ' ')}). Kris is in ${homeTz.replace('_', ' ')}.`;
    const f = (form.elements.namedItem('format') as RadioNodeList).value;
    summary.textContent = slot
      ? `${o.service} · ${o.label}, ${o.minutes} min, ${money(o.price)} · ${f ? (f === 'online' ? 'Online' : 'In person') : 'choose how we meet'} · ${new Date(slot).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`
      : '';
    daysEl.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  form.addEventListener('change', render);
  daysEl.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-day]'); if (b) { day = b.dataset.day!; slot = 0; render(); } });
  timesEl.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-t]'); if (b) { slot = +b.dataset.t!; render(); } });
  document.querySelectorAll<HTMLElement>('.nav-btn').forEach((b) => b.addEventListener('click', () => daysEl.scrollBy({ left: +b.dataset.dir! * 240, behavior: 'smooth' })));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const o = current();
    const f = (form.elements.namedItem('format') as RadioNodeList).value;
    const sent = document.getElementById('sent')!;
    const data = new FormData(form);
    if (!o || !f || !slot || !form.checkValidity()) {
      sent.textContent = 'Please pick a session, how we meet, a time, and add your name and email.';
      form.reportValidity();
      return;
    }
    // No booking backend yet: the request goes by email. Phase 2 swaps this for a Cloudflare Worker + payment.
    const when = new Date(slot);
    const body = [
      `Session: ${o.service} — ${o.label} (${o.minutes} min, ${money(o.price)})`,
      `How: ${f === 'online' ? 'Online' : 'In person'}`,
      `When (my time, ${userTz}): ${when.toLocaleString()}`,
      `When (Kris's time, ${homeTz}): ${when.toLocaleString(undefined, { timeZone: homeTz })}`,
      `Name: ${data.get('name')}`, `Email: ${data.get('email')}`, `Note: ${data.get('note') || '—'}`,
    ].join('\n');
    location.href = `mailto:${site.email}?subject=${encodeURIComponent('Booking request: ' + o.label)}&body=${encodeURIComponent(body)}`;
    sent.textContent = `Your email app should open with the request ready to send. If it doesn't, email ${site.email} with the details above.`;
  });

  // Preselect an offer from the URL: /book#yoga-private, or #book--yoga-private in the single-file build.
  const preselect = () => {
    const h = location.hash.slice(1);
    const id = h.includes('--') ? h.split('--')[1] : h;
    const r = id && form.querySelector<HTMLInputElement>(`input[name=offer][value="${CSS.escape(id)}"]`);
    if (r) r.checked = true;
    render();
  };
  window.addEventListener('hashchange', preselect);
  preselect();
}
