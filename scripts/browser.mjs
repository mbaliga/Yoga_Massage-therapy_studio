// Opens the running site in Chrome (already on GitHub's machines) and looks for what only a browser shows:
// errors, blocked scripts, pages wider than a phone, and a booking form that really sends.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function browse(at, singleFile) {
  const profile = mkdtempSync(join(tmpdir(), 'kris-'));
  const chrome = spawn(process.env.CHROME ?? 'google-chrome', ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  try {
    let tab;
    for (let i = 0; !tab; i++) {
      try { tab = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.type === 'page'); } catch (e) { if (i > 40) throw e; }
      if (!tab) await sleep(500);
    }
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    let n = 0;
    const waiting = new Map();
    let errors = [];
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) { waiting.get(m.id)?.(m.result ?? m); waiting.delete(m.id); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
    };
    const send = (method, params = {}) => new Promise((ok) => { const id = ++n; waiting.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
    const run = async (code) => {
      const r = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
      return r.result.value;
    };
    for (const d of ['Page', 'Runtime', 'Log']) await send(`${d}.enable`);
    const open = async (path) => {
      errors = [];
      await send('Page.navigate', { url: 'about:blank' });
      await send('Page.navigate', { url: at + path });
      for (let i = 0; i < 60; i++) { await sleep(100); if (await run(`return location.href!=='about:blank'&&document.readyState==='complete'`)) break; }
      await sleep(200);
    };

    for (const width of [360, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width < 500 });
      for (const path of ['/', '/yoga', '/massage', '/journal', '/journal/a-test', '/library', '/book', '/about', '/privacy']) {
        await open(path);
        const wide = await run(`return document.documentElement.scrollWidth-innerWidth`);
        assert.ok(wide <= 0, `${path} is ${wide} px too wide at ${width}`);
        assert.deepEqual(errors, [], `${path} at ${width}`);
        const missing = await run(`return [...document.querySelectorAll('a[href^="#"]')].map(a=>a.getAttribute('href')).filter(h=>h.length>1&&!document.getElementById(h.slice(1)))`);
        assert.deepEqual(missing, [], `${path}: links to nothing`);
        const font = await run(`await document.fonts.ready; return document.fonts.check('300 20px "Fraunces Variable"')`);
        assert.ok(font, `${path}: the heading font didn't load`);
      }
    }

    await open('/book');
    const done = await run(`
      const q=(s)=>document.querySelector(s), wait=(ms)=>new Promise(r=>setTimeout(r,ms));
      q('input[name=offer]').click(); await wait(600);
      q('input[name=format]:not(:disabled)').click(); await wait(600);
      const day=q('#days input'); if(day){day.click();await wait(100);q('#times input').click();}
      const pre=q('[name=preferred]'); if(!pre.disabled) pre.value='Weekday mornings';
      q('#bk [name=name]').value='Browser'; q('#bk [name=email]').value='browser@example.org';
      q('#bk').requestSubmit(); await wait(1500);
      return {shown:!q('#done').hidden,text:q('#done').innerText,focus:document.activeElement?.tagName,say:q('#say').textContent};`);
    assert.ok(done.shown, `the form wasn't accepted: ${done.say}`);
    assert.match(done.text, /Kris has your request \([0-9A-F]{6}\)/);
    assert.equal(done.focus, 'H1');
    assert.deepEqual(errors, []);

    await run(`document.querySelector('[data-theme-toggle]').click()`);
    const theme = await run(`return document.documentElement.dataset.theme`);
    await open('/');
    assert.equal(await run(`return document.documentElement.dataset.theme`), theme, 'light or dark is remembered');
    // The one-file preview: pages switch in place, and a link can choose a session.
    await send('Page.navigate', { url: 'about:blank' });
    errors = [];
    await send('Page.navigate', { url: singleFile });
    await sleep(1500);
    const single = await run(`
      const seen=()=>[...document.querySelectorAll('[data-view]')].filter(v=>!v.hidden).map(v=>v.dataset.view), wait=(ms)=>new Promise(r=>setTimeout(r,ms)), out=[seen()];
      for (const h of ['#yoga','#journal','#library','#about','#privacy','#book--massage']) { location.hash=h; await wait(150); out.push(seen()); }
      return {out, picked:document.querySelector('input[name=offer]:checked')?.value, wide:document.documentElement.scrollWidth-innerWidth};`);
    assert.deepEqual(single.out.flat(), ['home', 'yoga', 'journal', 'library', 'about', 'privacy', 'book']);
    assert.ok(single.picked?.startsWith('massage'), 'a session chosen by link');
    assert.ok(single.wide <= 0);
    assert.deepEqual(errors, [], 'one-file preview');
    console.log('Chrome: every page fits a phone and a desktop, no errors, and the form sends.');
  } finally {
    chrome.kill();
    await sleep(500);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still be closing */ }
  }
}
