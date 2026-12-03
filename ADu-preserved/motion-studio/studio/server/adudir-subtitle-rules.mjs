// @ts-check
/**
 * ADuDir (EP41 report): a project's subtitle cutting rules, read where a line is cut without the rest of the captions
 * module (transcripts.mjs, subtitle-edits.mjs): the style's `lineCells` (film-subtitle.mjs), else the defaults.
 *
 * 总指挥 11-15: and which rules: `.adudir-motion/captions-rules.json` `{ "version": 2 }` cuts a line as whole sentences
 * (subtitle-segments.mjs `sentences`). A project made since has it from the start, and one given new subtitles
 * (recognized, voiced, translated) gets it then; a project of before, without the file, keeps the cuts it always had.
 */
import { readFile, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { segmentRulesFor } from './subtitle-segments.mjs';
import { parseFilmSubtitleStyle } from './film-subtitle.mjs';
import { TOOL_DIR } from './projects.mjs';
import { writeAtomic } from './atomic.mjs';

export const CAPTION_RULES_FILE = 'captions-rules.json';
export const CAPTION_RULES_VERSION = 2;

/** The project's subtitle rules version: 1 (a project of before) unless its file says more. @param {string} root */
export function captionRulesVersion(root) {
  try {
    const version = JSON.parse(readFileSync(join(root, TOOL_DIR, CAPTION_RULES_FILE), 'utf8'))?.version;
    return Number.isInteger(version) && version >= 1 ? version : 1;
  } catch { return 1; }
}

/** From now on this project's subtitles are cut by the current rules (a new project, new subtitles). @param {string} root */
export async function useCurrentCaptionRules(root) {
  if (captionRulesVersion(root) >= CAPTION_RULES_VERSION) return;
  try {
    await mkdir(join(root, TOOL_DIR), { recursive: true });
    await writeAtomic(join(root, TOOL_DIR, CAPTION_RULES_FILE), `${JSON.stringify({ version: CAPTION_RULES_VERSION })}\n`);
  } catch { /* unwritable: the project keeps the rules it had */ }
}

/** @param {string} root */
export async function projectSegmentRules(root) {
  const version = captionRulesVersion(root);
  try {
    const style = parseFilmSubtitleStyle(JSON.parse(await readFile(join(root, TOOL_DIR, 'subtitles.json'), 'utf8')));
    const rules = segmentRulesFor(style, version);
    // Fragment joining needs to know whether the project explicitly set a limit, including the default width.
    return style.lineCells === undefined ? rules : { ...rules, lineCells: style.lineCells };
  } catch { return segmentRulesFor(null, version); }
}
