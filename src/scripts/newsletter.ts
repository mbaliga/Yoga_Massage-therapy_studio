import { site } from '../site';

export function initNewsletter() {
  const form = document.querySelector<HTMLFormElement>('[data-newsletter]');
  const msg = document.querySelector<HTMLElement>('[data-newsletter-msg]');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
    // No mailing service yet: hand off to email so nothing is silently lost.
    location.href = `mailto:${site.email}?subject=${encodeURIComponent('Subscribe me')}&body=${encodeURIComponent('Please add ' + email + ' to the weekly letter.')}`;
    if (msg) msg.textContent = `If your email app didn't open, write to ${site.email} and we'll add you.`;
  });
}
