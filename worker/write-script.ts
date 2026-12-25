// Runs on the write page only: makes pictures smaller on the phone (which also drops the place they were taken),
// and keeps a copy of unsaved text in case the sign-in runs out.
export const WRITE_SCRIPT = String.raw`
(() => {
  const $ = (id) => document.getElementById(id);
  const form = $('write'), body = form.elements.body, key = 'post-' + form.dataset.id;
  const fields = ['title', 'body', 'tags'];
  const now = () => JSON.stringify(fields.map((n) => form.elements[n].value));
  const store = (f) => { try { return f(localStorage); } catch { return null; } };
  const start = now();
  if ('saved' in form.dataset) store((s) => { s.removeItem(key); s.removeItem('post-new'); });
  const lost = store((s) => s.getItem(key));
  if (lost && lost !== start) {
    $('lost').hidden = false;
    $('bring').onclick = () => { JSON.parse(lost).forEach((v, i) => { form.elements[fields[i]].value = v; }); $('lost').hidden = true; body.focus(); };
  }
  form.addEventListener('input', () => store((s) => s.setItem(key, now())));

  const add = $('add');
  if (!add) return;
  const say = (t) => { $('pic-say').textContent = t; };
  add.onclick = async () => {
    const file = $('pic').files[0], alt = $('alt').value.trim().replace(/[\[\]\n]/g, '');
    if (!file) return say('Choose a picture first.');
    if (!alt) { say('Say in a few words what the picture shows.'); return $('alt').focus(); }
    add.disabled = true; say('Adding…');
    try {
      const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const cv = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.82));
      const res = await fetch('/admin/media', { method: 'POST', body: blob, headers: { 'Content-Type': 'image/jpeg' } });
      const out = await res.json();
      if (!out.ok) throw new Error(out.say);
      const at = body.selectionStart ?? body.value.length;
      const before = body.value.slice(0, at).trimEnd(), after = body.value.slice(at).trimStart();
      body.value = (before ? before + '\n\n' : '') + '![' + alt + '](' + out.src + ')\n\n' + after;
      form.dispatchEvent(new Event('input'));
      $('pic').value = ''; $('alt').value = ''; say('Added to the text.');
    } catch (e) { say(e && e.message && !/JSON|fetch|load/i.test(e.message) ? e.message : 'That didn’t work. Check the connection and that you are still signed in, then try again.'); }
    add.disabled = false;
  };
})();
`;
