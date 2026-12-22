/** Tag buttons above a list. Every list item carries its tags as JSON in data-tags. */
export function initFilters() {
  document.querySelectorAll<HTMLElement>('[data-filter]').forEach((box) => {
    const items = box.parentElement!.querySelectorAll<HTMLElement>('li[data-tags]');
    box.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b) return;
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      items.forEach((li) => { li.hidden = !!b.dataset.k && !JSON.parse(li.dataset.tags!).includes(b.dataset.k); });
    });
  });
}
