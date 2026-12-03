// App-owned observer of the frozen runtime's actual source-to-output mapping.
// Do not duplicate outputAt(), mutate cues, or change the authored scene files.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [runtime, entry, output, identities] = process.argv.slice(2);
if (!runtime || !entry || !output || !identities) throw Error('Missing service-created collector paths');
const { chromium } = await import(pathToFileURL(path.resolve(runtime, 'node_modules/playwright-core/index.mjs')).href);
const { chrome } = await import(pathToFileURL(path.resolve(runtime, 'scripts/chrome.mjs')).href);
let browser;
try {
  browser = await chromium.launch({ executablePath: chrome(), args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => errors.push(`Resource failed: ${request.url()}`));
  await page.route('**/*', route => /^https?:/i.test(route.request().url()) ? route.abort() : route.continue());
  await page.addInitScript(() => {
    let active = null;
    const mapped = new WeakMap();
    const install = (name, decorate) => {
      let value;
      Object.defineProperty(window, name, { configurable: true, get: () => value, set: next => { value = next; decorate(next); } });
    };
    install('SFX', values => {
      if (!Array.isArray(values)) throw Error('Expected source SFX array');
      Object.defineProperty(values, 'push', { value: function (...items) {
        if (active) for (const item of items) mapped.set(item, active);
        return Array.prototype.push.apply(this, items);
      } });
    });
    install('MACRO_SOURCE_SFX', groups => {
      if (!Array.isArray(groups)) throw Error('Expected source SFX groups');
      Object.defineProperty(groups, 'push', { value: function (...items) {
        items.forEach((cues, offset) => {
          const groupIndex = this.length + offset;
          if (!Array.isArray(cues)) throw Error('Expected authored cue array');
          Object.defineProperty(cues, Symbol.iterator, { value: function* () {
            try {
              for (let index = 0; index < this.length; index++) {
                active = { group_index: groupIndex, source_event_index: index, source_cue: this[index] };
                yield this[index];
                active = null;
              }
            } finally { active = null; }
          } });
        });
        return Array.prototype.push.apply(this, items);
      } });
    });
    window.__aduSfxIdentities = () => window.SFX.map(cue => {
      const identity = mapped.get(cue);
      if (!identity) throw Error('A final sound has no observed source event');
      const group = window.MACRO_PLAN.scenes[identity.group_index];
      if (!group?.id) throw Error('A final sound has no stable group instance');
      return { ...identity, group_instance_id: group.id };
    });
  });
  await page.goto(pathToFileURL(path.resolve(entry)).href);
  await page.waitForFunction(() => window.READY || document.title === 'done', null, { timeout: 90000 });
  await page.evaluate(async () => { await window.READY; if (window.imgWait) await window.imgWait(); });
  if (errors.length) throw Error(errors.join('\n'));
  const data = await page.evaluate(() => ({ end: Number(window.END ?? window.CONFIG?.end), sfx: window.SFX || [] }));
  const events = await page.evaluate(() => window.__aduSfxIdentities());
  if (!Number.isFinite(data.end) || data.end <= 0 || events.length !== data.sfx.length) throw Error('Invalid observed SFX');
  fs.writeFileSync(output, JSON.stringify(data), { flag: 'wx' });
  fs.writeFileSync(identities, JSON.stringify({ schema_version: 1, events }), { flag: 'wx' });
  console.log(events.length, 'observed template events, end', data.end);
} finally { await browser?.close(); }
