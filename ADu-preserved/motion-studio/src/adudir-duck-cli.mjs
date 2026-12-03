// ADuDir: `adu-motion duck [--bake] [--clip <id>]`: what the film's ducking sounds do (adudir-duck.mjs), worked out as
// render will; `--bake` writes each one's gain as its volume envelope (data-adudir-volume-envelope, the points a person
// drags in Studio) and takes its data-adudir-duck off.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bakeEnvelope, DUCK, DUCK_RATE, duckReport, parseDuck } from './adudir-duck.mjs';
import { FILM_FILE, filmHtml, readFilmFile } from './film-doc.mjs';
import { clipVolumeEnvelope, volumeAt, volumeEnvelopeAttrs } from './adudir-volume-envelope.mjs';
import { open, outDir, resolveDucks } from './shared.mjs';

export const DUCK_HELP = `adu-motion duck [--bake] [--clip <id>]

  A sound that ducks under others says so on its clip (render, look and exports mix it so):

    <audio id="music" src="assets/audio/music/x.mp3" volume="1"
           data-adudir-duck='{"v":1,"under":["voice"],"speech":-17,"pause":-13,"ratio":3,"over":[[61.2,66,-9]]}'></audio>

    under      roles it follows (voice, footage = a video's own sound, sfx, music), track ids
               (<section data-adudir-track-id="…">) or clip ids; default ["voice"]
    speech     dB while they speak (-17)        pause      dB between their words (-13)
    ratio      how hard a voice over the threshold pushes it down (3)   threshold  dBFS that counts as speech (-40)
    attack / release / hold   seconds (0.04 / 0.35 / 0.15)
    from / to  film seconds it ducks within (all of it)   over  [[from, to, dB], …] set levels: a title, a climax (-9)
    ramp       seconds into and out of from/to and over (0.15)   loudness  LUFS to bring it to first (as it is)

  The levels are on top of its volume and volume envelope. This command works them out and says what they do:
  how much of its time it is down, its range. A whole film mix: adu-motion look (its sound and loudness).

  --bake        write each ducking sound's gain as its volume envelope (multiplied into one it has) and take its
                data-adudir-duck off: points to drag by hand in Studio; it no longer follows the voice when the voice
                changes
  --clip <id>   only this clip`;

const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** @param {string[]} argv @param {{ launch?: object }} [opts] @returns {Promise<{ code: number, lines: string[] }>} */
export async function duckCommand(argv, opts = {}) {
  let bake = false, only = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') return { code: 0, lines: [DUCK_HELP] };
    if (a === '--bake') { bake = true; continue; }
    if (a === '--clip' || a.startsWith('--clip=')) { only = a.includes('=') ? a.slice(7) : argv[++i]; if (!only) return { code: 2, lines: ['adu-motion duck: --clip names a clip id'] }; continue; }
    return { code: 2, lines: [`adu-motion duck: no option ${a}\n\n${DUCK_HELP}`] };
  }
  let s;
  try { s = await open('.', opts); }
  catch (e) { return { code: /** @type {any} */ (e).name === 'UsageError' ? 2 : 1, lines: [`adu-motion duck: ${/** @type {Error} */ (e).message}`] }; }
  let ducked, duration;
  try {
    const sounds = s.film.meta.sounds.filter((c) => !only || c.clip === only || c.duck === undefined);
    duration = s.film.meta.duration ?? Math.max(0, ...sounds.map((c) => (c.at ?? 0) + ((c.to ?? 0) - (c.from ?? 0)) / (c.speed ?? 1)));
    ducked = (await resolveDucks(sounds, { root: s.root, entry: s.entry, duration, work: outDir(s.root, 'duck') })).filter((c) => c.duckGains);
  } catch (e) { await s.close(); return { code: 1, lines: [`adu-motion duck: ${/** @type {Error} */ (e).message}`] }; }
  const root = s.root;
  await s.close();
  if (only && !ducked.some((c) => c.clip === only)) return { code: 2, lines: [`adu-motion duck: clip ${only} has no data-adudir-duck (or is not heard)`] };
  if (!ducked.length) return { code: 0, lines: ['nothing here ducks: put data-adudir-duck on the music (adu-motion duck --help)'] };
  const lines = ducked.map((c) => {
    const spec = parseDuck(c.duck), r = duckReport(spec, c.duckGains), len = c.duckGains.length / DUCK_RATE;
    return `${c.clip} (${String(c.src).replace(/^\//, "")}): under ${spec.under.join(', ')} · ${spec.speech} dB speaking / ${spec.pause} dB between · ratio ${spec.ratio} · down ${Math.round(r.downShare * 100)}% of its ${fmt(len)} from ${fmt(c.at ?? 0)}${r.over ? ` · ${r.over} set stretch${r.over > 1 ? 'es' : ''}` : ''} · ${r.min.toFixed(1)}…${r.max.toFixed(1)} dB`;
  });
  if (!bake) return { code: 0, lines: [...lines, '', 'render, look and exports mix it so; --bake makes it points to drag in Studio'] };
  /* bake: the gain as the clip's own volume envelope (in its file's seconds), times the one it has */
  const file = join(root, FILM_FILE), text = readFileSync(file, 'utf8');
  const read = readFilmFile(text);
  if (!read.doc) return { code: 1, lines: [`adu-motion duck: ${FILM_FILE} does not read: ${read.problems.join('; ')}`] };
  const doc = read.doc, baked = [];
  for (const c of ducked) {
    const row = doc.tracks.flatMap((t) => t.clips).find((x) => x.id === c.clip);
    if (!row) continue;
    const own = clipVolumeEnvelope(row), speed = c.speed ?? 1;
    const gains = own ? Float32Array.from(c.duckGains, (g, i) => g + 20 * Math.log10(Math.max(1e-6, volumeAt(own, c.from + (i / DUCK_RATE) * speed)))) : c.duckGains;
    const points = bakeEnvelope(gains, { from: c.from ?? 0, speed });
    const attrs = volumeEnvelopeAttrs(row.attrs ?? {}, points);
    delete attrs[DUCK];
    row.attrs = attrs;
    baked.push(`${c.clip}: ${points.length} points`);
  }
  writeFileSync(file, filmHtml(doc, text));
  return { code: 0, lines: [...lines, '', `baked into volume envelopes (${baked.join(', ')}); data-adudir-duck taken off: drag the points in Studio`] };
}
