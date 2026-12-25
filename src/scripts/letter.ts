import { mailto } from '../lib/text.ts';
import { openMail } from './open-mail.ts';

export function initLetter() {
  const form = document.querySelector<HTMLFormElement>('[data-letter]');
  const say = document.querySelector<HTMLElement>('[data-letter-say]');
  if (!form || !say) return;
  const button = form.querySelector('button')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const field = (n: string) => (form.elements.namedItem(n) as HTMLInputElement).value.trim();
    if ('draft' in form.dataset) { say.textContent = 'This is a preview, so nothing was sent.'; return; }
    button.disabled = true;
    const r = await fetch('/api/letter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: field('email'), website: field('website') }) }).catch(() => null);
    button.disabled = false;
    const out = await r?.json().catch(() => null);
    const to = form.dataset.email!;
    if (out?.ok) { say.textContent = 'Thank you. You’re on the list.'; form.reset(); }
    else if (out?.reason === 'fields') say.textContent = 'Please check that address.';
    else if (out?.reason === 'busy') say.textContent = 'Too many tries from this connection. Please try again in an hour.';
    else if (to) {
      say.textContent = `The form can’t be reached. Your mail app should open instead; if it doesn’t, write to ${to}.`;
      openMail(mailto(to, 'The letter', `Please add ${field('email')} to the letter.`));
    } else say.textContent = 'That didn’t work. Please try again later.';
  });
}
