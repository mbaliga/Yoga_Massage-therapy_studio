export function initLibrary() {
  const btns = document.querySelectorAll<HTMLButtonElement>('.tags button');
  btns.forEach((b) => b.addEventListener('click', () => {
    btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    document.querySelectorAll<HTMLElement>('.items li').forEach((li) => { li.hidden = !!b.dataset.k && li.dataset.k !== b.dataset.k; });
  }));
}
