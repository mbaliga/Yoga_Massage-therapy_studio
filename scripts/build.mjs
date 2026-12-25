// npm run build            draft or launch, as src/settings.ts says
// npm run build:launch     launch, and only if every required fact is there
// npm run deploy           the same, then puts it online with wrangler
// Two more, for the checks on GitHub (their output can't be deployed):
//   --rehearse   a launch build that leaves out what is missing
//   --fixture    a launch build with made-up answers from tests/fixtures/settings.ts
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { settings } from '../src/settings.ts';

const has = (f) => process.argv.includes(`--${f}`);
const fixture = has('fixture');
const rehearse = has('rehearse');
const deploy = has('deploy');
const launch = has('launch') || deploy || fixture || rehearse || !settings.draft;
if (deploy && (fixture || rehearse)) throw new Error('A test build is never deployed.');
if (deploy && settings.draft) { console.error('src/settings.ts still says draft: true, so this isn’t put online.'); process.exit(1); }

const out = fixture ? 'dist-fixture' : rehearse ? 'dist-rehearsal' : 'dist';
const env = { ...process.env, KRIS_MODE: launch ? 'launch' : 'draft', ...(fixture ? { KRIS_FIXTURE: '1' } : {}) };
const run = (cmd, ...args) => {
  try { execFileSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' }); } catch (e) { process.exit(e.status || 1); }
};

run('node', 'scripts/check-launch.mjs', ...(launch && !rehearse ? [] : ['--mistakes-only']));
rmSync(out, { recursive: true, force: true });
run('npx', 'astro', 'build', '--outDir', out);
if (launch) run('node', 'scripts/check-dist.mjs', out);
if (deploy) run('npx', 'wrangler@4', 'deploy');
