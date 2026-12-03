// @ts-check
/**
 * ADuDir (EP41): the project's voice-over script, line by line, for the editor (adudir-voice-script.mjs):
 *   GET  voice-script              → { script, voice, lines: [{ id, text, voice, instruction, state, src, clip, dur, out }] }
 *   PUT  voice-script/line         { id, text?, voice?, instruction? } → { line } (the script file changed; nothing voiced)
 *   POST voice-script/quote        { ids? } → { lines, credits | null, provider } what voicing the changed lines (or these)
 *                                  would cost: MotionGit's quote (free); null when another service voices
 *   POST voice-script/speak        { ids? } → { rows, failed, film, said, credits } the changed lines (or these) voiced again, and
 *                                  the film as `revoice` would leave it (adudir-edit.mjs): not written. The editor commits
 *                                  it as one edit of its own, one undo; the cue track moves with it (written here).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HttpError, json, readJson } from './http.mjs';
import { BETA_REFUSAL, betaAllowedFor } from '../../src/adudir-beta.mjs';
import { setScriptLine, speakScript, voiceScriptStatus, readScriptLines } from '../../src/adudir-voice-script.mjs';
import { FILM_FILE, filmHtml, readFilmFile } from '../../src/film-doc.mjs';
import { CUES_FILE, parseCues } from '../../src/adudir-cues.mjs';
import { applyEdits } from '../../src/adudir-edit.mjs';
import { runGet, subtitleTranslator } from './get.mjs';
import { chooseProvider, providerSettings } from './providers/index.mjs';
import { providerKey } from './keys.mjs';
import { quoteLines } from './providers/motiongit.mjs';
import { translateTranscript } from './adudir-subtitle-translation.mjs';

const TO_SPEAK = new Set(['edited', 'stale', 'new']);

/** The lines to voice: the ones asked for, else every one not voiced as it reads now. @param {string} root @param {unknown} ids */
function toSpeak(root, ids) {
  const status = voiceScriptStatus(root);
  const want = Array.isArray(ids) ? new Set(ids.filter((i) => typeof i === 'string')) : null;
  return { status, lines: status.lines.filter((l) => (want ? want.has(l.id) : TO_SPEAK.has(l.state))) };
}

/** @param {import('./http.mjs').Req} req @param {import('./http.mjs').Res} res @param {string} root @param {string} rest */
export async function voiceScriptRoute(req, res, root, rest) {
  if (!rest.startsWith('voice-script')) return false;
  if (rest === 'voice-script' && req.method === 'GET') { json(res, 200, voiceScriptStatus(root)); return true; }
  if (rest === 'voice-script/line' && req.method === 'PUT') {
    const body = /** @type {Record<string, unknown>} */ (await readJson(req) ?? {});
    if (typeof body.id !== 'string') throw new HttpError(400, 'which line? { id, text?, voice?, instruction? }');
    try {
      json(res, 200, { line: setScriptLine(root, { id: body.id, ...(typeof body.text === 'string' ? { text: body.text } : {}),
        ...(body.voice !== undefined ? { voice: /** @type {string | null} */ (body.voice) } : {}), ...(body.instruction !== undefined ? { instruction: /** @type {string | null} */ (body.instruction) } : {}) }) });
    } catch (e) { throw new HttpError(400, /** @type {Error} */ (e).message); }
    return true;
  }
  if (rest === 'voice-script/quote' && req.method === 'POST') {
    const body = /** @type {Record<string, unknown>} */ (await readJson(req) ?? {});
    const { status, lines } = toSpeak(root, body.ids);
    const settings = await providerSettings();
    const provider = await chooseProvider('tts', { settings });
    if (!provider) { json(res, 200, { lines: lines.length, credits: null, provider: null }); return true; }
    if (provider.id !== 'motiongit' || !lines.length) { json(res, 200, { lines: lines.length, credits: lines.length ? null : 0, provider: provider.name }); return true; }
    const key = providerKey(provider, settings)?.key ?? '';
    const credits = await quoteLines(lines.map((l) => ({ text: l.text, voice: /** @type {string} */ (l.voice ?? status.voice), ...(l.instruction ? { instruction: l.instruction } : {}) })), key);
    json(res, 200, { lines: lines.length, credits, provider: provider.name });
    return true;
  }
  if (rest === 'voice-script/speak' && req.method === 'POST') {
    /* 内测资格 (总指挥 11-16 Mac 1.3.1), or 按句配音 opened to everyone (总指挥 11-21: ai-voice, as the app's own channel) */
    if (!betaAllowedFor(['ai-voice'])) throw new HttpError(403, BETA_REFUSAL, { code: 'beta_required' });
    const body = /** @type {Record<string, unknown>} */ (await readJson(req) ?? {});
    const { status, lines } = toSpeak(root, body.ids);
    if (!lines.length) { json(res, 200, { rows: [], failed: [], film: null, said: [] }); return true; }
    const script = readScriptLines(status.lines.map((l) => ({ id: l.id, text: l.text, ...(l.voice && l.voice !== status.voice ? { voice: l.voice } : {}), ...(l.instruction ? { instruction: l.instruction } : {}) })));
    const speak = async (/** @type {{ out: string, text: string, instruction?: string }} */ line, /** @type {string} */ voice) => {
      /* the person agreed in the editor: its button said the quote (voice-script/quote) before it was pressed (C16) */
      /** @type {number | undefined} */ let took;
      const text = await runGet(root, 'tts', { out: line.out, text: line.text, voice, ...(line.instruction ? { instruction: line.instruction } : {}) }, { yes: true, charged: (credits) => { took = credits; } });
      const at = text.indexOf('\n{'), receipt = text.startsWith('{') ? text : at >= 0 ? text.slice(at + 1) : '{}';
      /* 用户 11-16 (所有扣积分的操作都显示): what MotionGit took for it, for the editor's 「用了 N 积分」 */
      return { ...JSON.parse(receipt), ...(took !== undefined ? { credits: took } : {}) };
    };
    const retranslate = async (/** @type {string} */ src, /** @type {string} */ language) => {
      const translate = await subtitleTranslator(root);
      if (!translate) throw new Error('no service translates here');
      await translateTranscript(root, src, language, translate);
    };
    const { rows, failed, credits } = await speakScript({ root, lines: script, voice: status.voice ?? '', speak, retranslate, script: status.script, only: lines.map((l) => l.id) });
    /* the film as revoice leaves it, for the editor to commit as one edit; the cue track written here */
    const text = readFileSync(join(root, FILM_FILE), 'utf8');
    const read = readFilmFile(text);
    let film = null;
    /** @type {string[]} */
    const said = [];
    if (read.doc && rows.some((r) => r.changed && r.clip && r.out != null)) {
      const cuesFile = join(root, CUES_FILE), cuesText = existsSync(cuesFile) ? readFileSync(cuesFile, 'utf8') : null;
      const cues = cuesText == null ? { v: 1, cues: [] } : parseCues(cuesText);
      const doc = read.doc;
      applyEdits(doc, cues, [{ op: 'revoice' }], { said, read: (/** @type {string} */ rel) => { const f = join(root, rel); return existsSync(f) ? readFileSync(f, 'utf8') : null; } });
      film = readFilmFile(filmHtml(doc, text)).value;
      if (cuesText != null || cues.cues.length) {
        const out = `${JSON.stringify({ v: 1, cues: cues.cues }, null, 2)}\n`;
        if (out !== cuesText) writeFileSync(cuesFile, out);
      }
    }
    json(res, 200, { rows, failed: failed.map((e) => ({ line: /** @type {any} */ (e).line, error: e.message })), film, said, credits });
    return true;
  }
  return false;
}
