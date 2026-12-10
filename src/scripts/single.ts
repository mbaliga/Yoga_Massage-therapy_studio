// Entry for the single-file build: every page lives in one HTML file as a <section data-view>.
import { initNewsletter } from './newsletter';
import { initBook } from './book';
import { initLibrary } from './library';

const views = new Map<string, HTMLElement>();
document.querySelectorAll<HTMLElement>('[data-view]').forEach((s) => views.set(s.dataset.view!, s));
const sky = document.querySelector<HTMLElement>('.sky');

function show() {
  const h = decodeURIComponent(location.hash.slice(1));
  const name = h.split('--')[0];
  if (h && !views.has(name)) {
    // A plain in-page anchor: scroll to it in the current view.
    document.getElementById(h)?.scrollIntoView();
    return;
  }
  const view = views.has(name) ? name : 'home';
  views.forEach((el, k) => (el.hidden = k !== view));
  const el = views.get(view)!;
  document.title = el.dataset.title || document.title;
  sky?.classList.toggle('tall', view === 'home');
  const top = view.split('-')[0];
  document.querySelectorAll<HTMLAnchorElement>('header nav a').forEach((a) => {
    const t = a.getAttribute('href')!.slice(1).split('--')[0];
    if (t === top) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', show);
show();
initNewsletter();
initLibrary();
initBook();
