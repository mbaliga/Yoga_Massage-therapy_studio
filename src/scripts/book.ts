import { openTimes, type Choice } from '../lib/slots.ts';
import type { Settings } from '../lib/types.ts';
import { esc, formatName, mailto } from '../lib/text.ts';
import { openMail } from './open-mail.ts';
import { dayKey, offset, when, zoneName } from '../lib/time.ts';

interface Data {
  draft: boolean; priced: boolean; email: string | null; city: string | null; timezone: string;
  hours: Settings['hours']; booking: Settings['booking']; choices: (Choice & { name: string; priceText: string })[];
}

export function initBook() {
  const form = document.getElementById('bk') as HTMLFormElement | null;
  if (!form) return;
  const $ = (id: string) => document.getElementById(id)!;
  const data: Data = JSON.parse($('bk-data').textContent!);
  const theirs = data.timezone;
  let mine = theirs;
  try { mine = Intl.DateTimeFormat().resolvedOptions().timeZone || theirs; } catch { /* keep Kris's */ }
  const value = (n: string) => ((form.elements.namedItem(n) as RadioNodeList | HTMLInputElement | null)?.value ?? '').trim();
  const choice = () => data.choices.find((c) => c.id === value('offer'));
  const say = (t: string) => { $('say').textContent = t; };

  let times: number[] = [];
  let asked = 0;
  let key = '';

  const picks = () => !!data.hours && !!choice()?.minutes;
  const start = () => Number(value('time')) || null;

  /** Free times come from the site; if it can't be reached, Kris's weekly hours stand in. */
  async function load() {
    const c = choice();
    const byTime = picks();
    if (data.hours) $('pick').hidden = !byTime;
    const noWords = byTime || (!!data.hours && !c);
    $('write').hidden = noWords;
    (form!.elements.namedItem('preferred') as HTMLTextAreaElement).disabled = noWords;
    if (!c || !byTime) return summary();
    const mineNow = ++asked;
    const local = openTimes({ hours: data.hours, timezone: theirs, booking: data.booking }, c.minutes, Date.now());
    let free: number[] | null = null;
    if (!data.draft) {
      const out = await fetch(`/api/times?offer=${encodeURIComponent(c.id)}&format=${encodeURIComponent(value('format'))}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (out?.ok && Array.isArray(out.times)) free = out.times;
    }
    if (mineNow !== asked) return; // a newer choice was made meanwhile
    times = free ?? local;
    showDays();
  }

  function showDays() {
    const keep = value('day');
    const days = [...new Set(times.map((t) => dayKey(mine, t)))];
    $('days').innerHTML = days.map((k) => {
      const d = new Date(k + 'T12:00:00Z');
      const f = (o: Intl.DateTimeFormatOptions) => esc(new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(d));
      return `<label class="day"><input type="radio" name="day" value="${k}" required${k === keep ? ' checked' : ''}><span><small>${f({ weekday: 'short' })}</small><b>${f({ day: 'numeric' })}</b><small>${f({ month: 'short' })}</small></span></label>`;
    }).join('') || '<p class="mute">No free times in the coming weeks.</p>';
    showTimes();
  }

  function showTimes() {
    const keep = start();
    const day = value('day');
    const list = times.filter((t) => dayKey(mine, t) === day);
    $('times').innerHTML = list.map((t) => `<label class="pill"><input type="radio" name="time" value="${t}" required${t === keep ? ' checked' : ''}><span>${when(t, mine).split(', ')[1]}</span></label>`).join('')
      || `<p class="mute">${times.length ? 'Pick a day first.' : 'Please try again later.'}</p>`;
    summary();
  }

  function summary() {
    const c = choice();
    const t = start();
    const f = value('format');
    $('summary').textContent = c && f && (t || !picks()) ? [c.name, c.minutes && `${c.minutes} min`, formatName(f), t && when(t, mine), c.price !== null && data.priced && c.priceText].filter(Boolean).join(' · ') : '';
  }

  function formats() {
    const c = choice();
    const inputs = [...form!.querySelectorAll<HTMLInputElement>('input[name=format]')];
    inputs.forEach((r) => {
      r.disabled = !!c && !c.formats.includes(r.value as never);
      if (r.disabled) r.checked = false;
    });
    if (c?.formats.length === 1) inputs.find((r) => r.value === c.formats[0])!.checked = true;
  }

  const same = offset(mine, Date.now()) === offset(theirs, Date.now());
  const zone = same ? `Times are in ${zoneName(mine)}.` : `Times are in your own time zone, ${zoneName(mine)}. Kris is on ${zoneName(theirs)}.`;
  if (data.hours) $('tz').textContent = zone;
  $('tz-write').textContent = same ? '' : `Write them in your own time, ${zoneName(mine)}. Kris is on ${zoneName(theirs)}.`;

  form.addEventListener('input', () => { key = ''; });
  form.addEventListener('change', (e) => {
    const n = (e.target as HTMLInputElement).name;
    if (n === 'offer') { formats(); load(); }
    else if (n === 'format') { if (data.choices.some((c) => c.seats > 1)) load(); else summary(); }
    else if (n === 'day') showTimes();
    else if (n === 'time') summary();
  });

  function done(next: string) {
    const c = choice()!;
    const t = start();
    $('done-what').textContent = `${c.name}, ${formatName(value('format')).toLowerCase()}${t ? `, ${when(t, mine)}` : ''}.`;
    $('done-next').textContent = next;
    $('ask').hidden = true;
    $('done').hidden = false;
    window.scrollTo(0, 0);
    $('done').querySelector('h1')!.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); // the browser has already checked the required fields
    const c = choice();
    if (!c) return;
    if (data.draft) return say('This is a preview, so nothing was sent.');
    key ||= crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}-key`;
    const t = picks() ? start() : null;
    const body = { offer: c.id, format: value('format'), start: t, preferred: value('preferred'), name: value('name'), email: value('email'), note: value('note'), website: value('website'), zone: mine, key };
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    button.disabled = true;
    say('Sending…');
    const r = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const out = await r?.json().catch(() => null);
    button.disabled = false;
    say('');

    if (out?.ok) return done(`Kris has your request (${out.ref}) and will answer at ${body.email}. Nothing is settled until then.`);
    if (out?.reason === 'taken') {
      say('That time has just gone. Please pick another.');
      form.querySelectorAll<HTMLInputElement>('input[name=time]').forEach((x) => { x.checked = false; });
      await load();
      $('pick').scrollIntoView({ block: 'center' });
      return;
    }
    if (out?.reason === 'fields') return say('Something is missing or not right. Please check your answers.');
    if (out?.reason === 'busy') return say(`Too many tries from this connection. Please try again in an hour${data.email ? ` or write to ${data.email}` : ''}.`);
    if (!data.email) return say('That didn’t work. Please try again later.');
    // The site can't store it: hand it to the visitor's own mail app, and say so.
    say(`The form can’t be reached, so nothing has been sent yet. Your mail app should open with the request in it: please send it from there. If it doesn’t open, write to ${data.email}.`);
    openMail(mailto(data.email, `Request: ${c.name}`, [
      `Session: ${c.name}${c.minutes ? ` (${c.minutes} min)` : ''}`,
      `How: ${formatName(body.format)}`,
      t ? `When: ${when(t, mine)} (${zoneName(mine)}), ${when(t, theirs)} (${zoneName(theirs)})` : `When it suits me (${zoneName(mine)}): ${body.preferred}`,
      `Name: ${body.name}`, `Email: ${body.email}`, body.note ? `Note: ${body.note}` : '',
    ].filter(Boolean).join('\n')));
  });

  // Choose a session from the address: /book#yoga, or #book--yoga in the single-file build.
  const preselect = () => {
    const h = decodeURIComponent(location.hash.slice(1));
    const id = h.includes('--') ? h.split('--')[1] : h;
    const r = [...form.querySelectorAll<HTMLInputElement>('input[name=offer]')].find((x) => x.value === id);
    if (r) r.checked = true;
    formats();
    load();
  };
  window.addEventListener('hashchange', preselect);
  preselect();
}
