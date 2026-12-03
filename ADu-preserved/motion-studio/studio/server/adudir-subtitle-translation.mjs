// ADuDir: content-bound translation reuse and recovery through the existing
// transcript producer protocol. Editable VTTs remain the user's documents.
import { randomUUID } from 'node:crypto';
import { assertTranscriptSource, inspectTranscriptSource, readTranscriptBytes, transcriptDigest, transcriptReceipt, transcriptSourceMatches } from './adudir-transcript-identity.mjs';
import { claimTranscriptRequest, claimTranslationInput } from './adudir-transcript-requests.mjs';
import { readTranscriptSnapshot, transcriptPath, writeTranscript } from './transcripts.mjs';

const policies = new WeakMap();
function policyOf(translate) {
  if (!translate) return null;
  if (translate.translationPolicy !== undefined) {
    if (!/^[a-f0-9]{64}$/.test(translate.translationPolicy)) throw new Error('The translation configuration cannot be verified.');
    return translate.translationPolicy;
  }
  // Injected translators without a declared configuration cannot certify reuse
  // across processes or a different callback. The built-in providers declare it.
  if (!policies.has(translate)) policies.set(translate, transcriptDigest(randomUUID()));
  return policies.get(translate);
}

const validLines = (lines, count) => Array.isArray(lines) && lines.length === count && lines.every(line => typeof line === 'string' && line.trim().length > 0);
const invalidLines = () => new Error('The translation returned missing, empty or mismatched lines; nothing was applied.');

function jobOf(src, language, lines) {
  const words = lines.flatMap(line => {
    const marks = line.marks?.length ? line.marks : [{ index: 0, startMs: line.startMs }];
    return marks.map((mark, i) => ({ token: line.text.slice(mark.index, marks[i + 1]?.index).trim(),
      startSec: mark.startMs / 1000, endSec: (marks[i + 1]?.startMs ?? line.endMs) / 1000 })).filter(word => word.token);
  });
  return { src, language, lines: lines.map(line => line.text), times: lines.map(line => ({ startSec: line.startMs / 1000, endSec: line.endMs / 1000 })),
    text: lines.map(line => line.text).join(' '), words, dur: (lines.at(-1)?.endMs ?? 0) / 1000 };
}

/** Return 'already' only for a protected editable document or a matching automatic result. */
async function targetState(root, src, language, snapshot, source, policy) {
  const bytes = await readTranscriptBytes(root, transcriptPath(src, language));
  if (bytes === null) return { already: false, digest: null };
  const parsed = transcriptReceipt(bytes.toString('utf8')), digest = transcriptDigest(bytes), record = parsed.receipt;
  // Legacy translations were saved as manual documents. Do not retroactively
  // label them machine output or silently replace edits with a paid result.
  if (parsed.state !== 'certified' || record.origin !== 'translation' || !record.translation) return { already: true, digest };
  if (source && record.source.src !== source.source.src && record.source.sha256 !== source.source.sha256) {
    throw new Error('This translation path belongs to another recording with the same base name. Rename one recording before translation.');
  }
  const already = source && await transcriptSourceMatches(root, source, record.source)
    && record.translation.source_transcript_sha256 === snapshot.digest && record.translation.language === language
    && (policy === null || record.policy === policy);
  return { already: Boolean(already), digest };
}

/** The caller explicitly requested this language. There is no automatic provider retry. */
export async function translateTranscript(root, src, language, translate, signal) {
  signal?.throwIfAborted();
  const snapshot = await readTranscriptSnapshot(root, src);
  if (!snapshot) throw new Error('The source subtitles changed or disappeared before translation.');
  const policy = policyOf(translate);
  // Imported/edited translations must remain usable even when media is offline.
  const protectedTarget = await targetState(root, src, language, snapshot, null, policy);
  if (protectedTarget.already) return 'already';
  await translate?.checkConfiguration?.();
  if (!translate && protectedTarget.digest === null) throw Object.assign(new Error('No translator is connected.'), { code: 'not-connected' });
  const source = await inspectTranscriptSource(root, src, signal);
  if ((await targetState(root, src, language, snapshot, source, policy)).already) return 'already';
  if (!translate) throw Object.assign(new Error('No translator is connected.'), { code: 'not-connected' });

  const destination = await claimTranscriptRequest(root, transcriptPath(src, language), signal, 'translation');
  let request;
  try {
    const existing = await targetState(root, src, language, snapshot, source, policy);
    if (existing.already) return 'already';
    const job = jobOf(src, language, snapshot.transcript.lines);
    const { src: _path, ...input } = job;
    // Paid reuse binds the actual text/timing input, not a VTT's path or notes.
    // The separate raw VTT digest still guards application/display. Rewriting
    // metadata cannot evade an unknown request, nor charge a copied source twice.
    const descriptor = { media: { sha256: source.source.sha256, bytes: source.source.bytes }, input };
    const checkInput = async () => {
      signal?.throwIfAborted();
      await assertTranscriptSource(root, src, source, signal);
      const original = await readTranscriptBytes(root, transcriptPath(src));
      if (original === null || transcriptDigest(original) !== snapshot.digest) throw new Error('The source subtitles changed during translation; the result was not applied.');
      await translate.checkConfiguration?.();
      signal?.throwIfAborted();
    };
    await checkInput();
    request = await claimTranslationInput(root, descriptor, policy, signal);
    const previous = await request.previous(descriptor, policy);
    let got;
    if (previous.found && previous.transcript !== null) {
      got = previous.transcript?.lines;
      if (!validLines(got, job.lines.length)) throw new Error('The saved translation is invalid; no request was resubmitted.');
    } else {
      await checkInput();
      await request.begin(descriptor, policy);
      try { got = await translate({ ...job, ...(signal ? { signal } : {}) }); }
      catch (error) {
        if (error?.requestRejected === true) await request.rejected();
        else if (error?.translationResponseInvalid === true) await request.received(null);
        throw error;
      }
      // Persist a completed response before checking cancellation or applying it.
      // An invalid completed response is not a reusable result; a later explicit
      // request may retry it. An unknown submitted request may never do so.
      if (!validLines(got, job.lines.length)) { await request.received(null); throw invalidLines(); }
      got = got.map(line => line.trim());
      await request.received({ lines: got });
    }
    await checkInput();
    const lines = snapshot.transcript.lines.map((line, i) => ({ ...(line.id ? { id: line.id } : {}),
      text: got[i], startMs: line.startMs, endMs: line.endMs }));
    await writeTranscript(root, src, { lines, ...(snapshot.transcript.cut ? { cut: true } : {}) }, language,
      { origin: 'translation', policy, source, expectedDigest: existing.digest, signal,
        translation: { source_transcript_sha256: snapshot.digest, language }, checkConfiguration: translate.checkConfiguration });
    return 'translated';
  } finally {
    try { await request?.close(); }
    finally { await destination.close(); }
  }
}
