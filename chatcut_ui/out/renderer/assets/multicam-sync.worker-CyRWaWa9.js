(function() {
  "use strict";
  const PHRASE_LENGTH = 4;
  const MAX_PHRASE_SPAN_SECONDS = 3;
  const MAX_LEXEME_LENGTH = 40;
  const MAX_PHRASE_WITNESSES = 5;
  const MIN_ANCHORS = 3;
  const MIN_ANCHOR_SPAN_SECONDS = 0.8;
  const SEARCH_WINDOW_SECONDS = 0.24;
  const SPEECH_PAUSE_SECONDS = 0.65;
  const NEARBY_WORD_MARGIN_SECONDS = 0.35;
  const SECONDARY_CLOCK_TOLERANCE_SECONDS = 0.12;
  const LEXEME = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\p{L}\p{N}\p{M}])+/gu;
  function alignMulticamTranscripts(sources, options = {}) {
    const indexed = sources.map(indexSource).sort((a, b) => a.assetId.localeCompare(b.assetId));
    const byId = new Map(indexed.map((source) => [source.assetId, source]));
    if (byId.size !== sources.length) {
      throw new Error("Transcript alignment requires distinct asset IDs.");
    }
    if (options.referenceAssetId && !byId.has(options.referenceAssetId)) {
      throw new Error(
        "The transcript alignment reference must be a selected asset."
      );
    }
    const fps = options.fps && Number.isFinite(options.fps) && options.fps > 0 ? options.fps : 30;
    const tolerance = Math.max(0.07, 2 / fps);
    const matched = new Map(
      indexed.map(({ assetId }) => [assetId, []])
    );
    const rejected = new Map(
      indexed.map(({ assetId }) => [assetId, []])
    );
    for (const [index, reference] of indexed.entries()) {
      for (const source of indexed.slice(index + 1)) {
        const pair = alignPair(reference, source, tolerance);
        if (!pair) continue;
        const { match, status } = pair;
        if (status === "aligned") {
          matched.get(reference.assetId)?.push(match);
          matched.get(source.assetId)?.push(reverseMatch(match));
        } else {
          rejected.get(reference.assetId)?.push(pair);
          rejected.get(source.assetId)?.push({
            status,
            match: reverseMatch(match),
            ...pair.competing ? { competing: reverseMatch(pair.competing) } : {},
            ...pair.disputedPassages ? {
              disputedPassages: {
                source: pair.disputedPassages.reference,
                reference: pair.disputedPassages.source
              }
            } : {}
          });
        }
      }
    }
    const components = [];
    const visited = /* @__PURE__ */ new Set();
    for (const { assetId } of indexed) {
      if (visited.has(assetId)) continue;
      const members = [assetId];
      visited.add(assetId);
      for (const member of members) {
        for (const edge of matched.get(member) ?? []) {
          if (visited.has(edge.assetId)) continue;
          visited.add(edge.assetId);
          members.push(edge.assetId);
        }
      }
      components.push(members);
    }
    const compareCoverage = (left, right) => {
      const a = byId.get(left);
      const b = byId.get(right);
      return (b?.spanSeconds ?? 0) - (a?.spanSeconds ?? 0) || (b?.durationSeconds ?? 0) - (a?.durationSeconds ?? 0) || left.localeCompare(right);
    };
    for (const members of components) members.sort(compareCoverage);
    components.sort(
      (a, b) => b.length - a.length || compareCoverage(a[0], b[0])
    );
    const referenceAssetId = options.referenceAssetId ?? components[0]?.[0] ?? null;
    if (referenceAssetId === null) {
      return { referenceAssetId, groups: [], alignments: [] };
    }
    const alignments = /* @__PURE__ */ new Map();
    const groups = [];
    for (const members of components) {
      const anchor = members.includes(referenceAssetId) ? referenceAssetId : members[0];
      if (members.length === 1) {
        const result = [...rejected.get(anchor) ?? []].sort(
          compareRejections
        )[0];
        const isReference = anchor === referenceAssetId;
        alignments.set(anchor, {
          assetId: anchor,
          referenceAssetId: isReference ? anchor : result?.match.assetId ?? referenceAssetId,
          status: isReference ? "reference" : result?.status ?? "insufficient_evidence",
          offsetSeconds: isReference ? 0 : null,
          evidence: rejectedEvidence(isReference ? void 0 : result)
        });
        continue;
      }
      const group = resolveGroup(anchor, byId, matched, rejected, tolerance);
      for (const row of group) alignments.set(row.assetId, row);
      const supported = group.filter((row) => row.offsetSeconds !== null);
      if (supported.length > 1) {
        groups.push({
          referenceAssetId: anchor,
          assetIds: supported.map((row) => row.assetId)
        });
      }
    }
    return {
      referenceAssetId,
      groups,
      alignments: sources.flatMap(({ assetId }) => {
        const row = alignments.get(assetId);
        return row ? [row] : [];
      })
    };
  }
  function indexSource(source) {
    const duration = source.durationSeconds ?? Infinity;
    const words = (source.words ?? []).filter(
      ({ startSeconds }) => Number.isFinite(startSeconds) && startSeconds >= 0 && startSeconds < duration
    ).sort((a, b) => a.startSeconds - b.startSeconds);
    const tokens = words.flatMap(
      ({ text, startSeconds, endSeconds }) => (text.normalize("NFKC").toLowerCase().replace(/['’]/g, "").match(LEXEME) ?? []).map((token, index) => ({
        text: token,
        seconds: startSeconds,
        endSeconds: endSeconds && Number.isFinite(endSeconds) && endSeconds > startSeconds ? Math.min(endSeconds, duration) : startSeconds,
        timed: index === 0,
        passage: 0
      }))
    );
    let passage = 0;
    for (const [index, token] of tokens.entries()) {
      const previous = tokens[index - 1];
      if (previous && token.seconds - previous.endSeconds > SPEECH_PAUSE_SECONDS)
        passage++;
      token.passage = passage;
    }
    const phrases = /* @__PURE__ */ new Map();
    for (let index = 0; index + PHRASE_LENGTH <= tokens.length; index++) {
      const first = tokens[index];
      const last = tokens[index + PHRASE_LENGTH - 1];
      if (!first.timed || last.seconds <= first.seconds || last.seconds - first.seconds > MAX_PHRASE_SPAN_SECONDS)
        continue;
      const phrase = tokens.slice(index, index + PHRASE_LENGTH);
      if (phrase.some(({ text: text2 }) => text2.length > MAX_LEXEME_LENGTH)) continue;
      const text = phrase.map((token) => token.text).join(" ");
      const occurrence = {
        tokenIndex: index,
        seconds: first.seconds,
        endSeconds: last.endSeconds,
        passage: first.passage
      };
      const previous = phrases.get(text);
      if (!previous) {
        phrases.set(text, occurrence);
      } else if (!Array.isArray(previous)) {
        phrases.set(text, [previous, occurrence]);
      } else if (previous.length < MAX_PHRASE_WITNESSES) {
        previous.push(occurrence);
      }
    }
    return {
      ...source,
      phrases,
      tokens,
      spanSeconds: (tokens.at(-1)?.seconds ?? 0) - (tokens[0]?.seconds ?? 0)
    };
  }
  function alignPair(reference, source, tolerance, excludeSourceOccurrence) {
    const smallerIndex = reference.phrases.size < source.phrases.size ? reference.phrases : source.phrases;
    const pairs = [];
    const uniquePairs = [];
    let minimumOffset = Infinity;
    let maximumOffset = -Infinity;
    for (const text of smallerIndex.keys()) {
      const refs = reference.phrases.get(text);
      const starts = source.phrases.get(text);
      if (!refs || !starts) continue;
      if (!Array.isArray(refs) && !Array.isArray(starts)) {
        const pair = recordPair(text, refs, starts);
        if (pair) uniquePairs.push(pair);
        continue;
      }
      for (const ref of Array.isArray(refs) ? refs : [refs]) {
        for (const start of Array.isArray(starts) ? starts : [starts]) {
          recordPair(text, ref, start);
        }
      }
    }
    function recordPair(text, reference2, source2) {
      if (excludeSourceOccurrence?.(source2, text)) return null;
      const offset = reference2.seconds - source2.seconds;
      const pair = { text, reference: reference2, source: source2, offset };
      pairs.push(pair);
      minimumOffset = Math.min(minimumOffset, offset);
      maximumOffset = Math.max(maximumOffset, offset);
      return pair;
    }
    if (pairs.length === 0) return null;
    const fixedBand = maximumOffset - minimumOffset <= SEARCH_WINDOW_SECONDS / 2;
    const modes = fixedBand ? [independentPairs(pairs, (minimumOffset + maximumOffset) / 2)] : candidateModes(pairs);
    const ranked = modes.map((mode) => {
      const center = median(mode.map(({ offset }) => offset));
      const unique2 = fixedBand ? [] : independentPairs(
        uniquePairs.filter(
          ({ offset }) => Math.abs(offset - center) <= SEARCH_WINDOW_SECONDS / 2
        ),
        center
      );
      const uniqueCount = unique2.length >= MIN_ANCHORS && pairSpan(unique2) >= MIN_ANCHOR_SPAN_SECONDS ? unique2.length : 0;
      return { mode, center, uniqueCount, unique: unique2 };
    }).sort(
      (a, b) => b.uniqueCount - a.uniqueCount || b.mode.length - a.mode.length
    );
    const best = ranked[0];
    const match = summarize(reference.assetId, source.assetId, best.mode);
    const orderedUnique = fixedBand ? [] : independentPairs(uniquePairs, match.offsetSeconds);
    const unique = orderedUnique.length >= MIN_ANCHORS ? summarize(reference.assetId, source.assetId, orderedUnique) : null;
    const drifting = [unique, match].find(
      (candidate) => Math.abs(candidate?.driftSeconds ?? 0) > tolerance
    );
    if (drifting) return { status: "drift", match: drifting };
    if (!supportsPlacement(match))
      return { status: "insufficient_evidence", match };
    const contraryPairs = orderedUnique.filter(
      ({ offset }) => Math.abs(offset - match.offsetSeconds) > tolerance * 2
    );
    if (contraryPairs.length >= MIN_ANCHORS) {
      const contraryMode = candidateModes(contraryPairs)[0];
      const competing = summarize(
        reference.assetId,
        source.assetId,
        contraryMode
      );
      if (supportsPlacement(competing)) {
        return { status: "inconsistent", match, competing };
      }
    }
    for (const alternative of ranked) {
      if (alternative.mode.length < MIN_ANCHORS || Math.abs(alternative.center - match.offsetSeconds) <= tolerance * 2)
        continue;
      const competing = summarize(
        reference.assetId,
        source.assetId,
        alternative.mode
      );
      if (!supportsPlacement(competing)) continue;
      const similarlySupported = alternative.mode.length >= best.mode.length * 0.6 && (best.uniqueCount === 0 || alternative.uniqueCount >= best.uniqueCount * 0.6);
      if (similarlySupported || !hasUncontestedContext(best, alternative.mode, competing.offsetSeconds)) {
        const disputed = [...best.mode, ...alternative.mode];
        return {
          status: "ambiguous",
          match,
          competing,
          disputedPassages: {
            source: new Set(disputed.map((pair) => pair.source.passage)),
            reference: new Set(disputed.map((pair) => pair.reference.passage))
          }
        };
      }
    }
    function hasUncontestedContext(winner, alternative, offset) {
      const passages = ["source", "reference"].map((side) => {
        const disputed = new Set(alternative.map((pair) => pair[side].passage));
        const shared = winner.mode.some(
          (pair) => disputed.has(pair[side].passage)
        );
        return { side, disputed, shared };
      });
      const sharedPassages = passages.filter(({ shared }) => shared);
      for (const { side, disputed } of sharedPassages.length ? sharedPassages : passages) {
        const other = side === "source" ? reference : source;
        const adjustment = side === "source" ? offset : -offset;
        const independent = winner.unique.filter((pair) => {
          const occurrence = pair[side];
          return !disputed.has(occurrence.passage) && !hasNearPhrase(other.tokens, pair.text, occurrence, adjustment);
        });
        if (independent.length >= MIN_ANCHORS && pairSpan(independent) >= MIN_ANCHOR_SPAN_SECONDS)
          return true;
      }
      return false;
    }
    if (match.medianAbsoluteDeviationSeconds > tolerance / 2) {
      return { status: "inconsistent", match };
    }
    return { status: "aligned", match };
  }
  function hasNearPhrase(tokens, text, occurrence, offset) {
    const from = occurrence.seconds + offset - NEARBY_WORD_MARGIN_SECONDS;
    const end = Math.min(
      occurrence.endSeconds,
      occurrence.seconds + MAX_PHRASE_SPAN_SECONDS
    );
    const to = end + offset + NEARBY_WORD_MARGIN_SECONDS;
    let low = 0;
    let high = tokens.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (tokens[mid].seconds < from) low = mid + 1;
      else high = mid;
    }
    const words = text.split(" ");
    let exact = 0;
    let withOmission = 1;
    for (let index = low; index < tokens.length && tokens[index].seconds <= to; index++) {
      const token = tokens[index].text;
      if (token === words[withOmission]) withOmission++;
      if (token === words[exact]) exact++;
      withOmission = Math.max(withOmission, exact + 1);
      if (withOmission >= words.length) return true;
    }
    return false;
  }
  function candidateModes(pairs) {
    const centers = [];
    for (const stagger of [0, SEARCH_WINDOW_SECONDS / 2]) {
      const bins = /* @__PURE__ */ new Map();
      for (const { offset } of pairs) {
        const bin = Math.round((offset + stagger) / SEARCH_WINDOW_SECONDS);
        bins.set(bin, (bins.get(bin) ?? 0) + 1);
      }
      const leading = [...bins].sort((a, b) => b[1] - a[1]).slice(0, 6);
      centers.push(
        ...leading.map(([bin]) => bin * SEARCH_WINDOW_SECONDS - stagger)
      );
    }
    const visitedCenters = /* @__PURE__ */ new Set();
    return centers.flatMap((center) => {
      const near = pairs.filter(
        ({ offset }) => Math.abs(offset - center) <= SEARCH_WINDOW_SECONDS / 2
      );
      const preciseCenter = median(near.map(({ offset }) => offset));
      if (near.length === 0 || visitedCenters.has(preciseCenter)) return [];
      visitedCenters.add(preciseCenter);
      const inliers = pairs.filter(
        ({ offset }) => Math.abs(offset - preciseCenter) <= SEARCH_WINDOW_SECONDS / 2
      );
      return [independentPairs(inliers, preciseCenter)];
    }).sort((a, b) => b.length - a.length || pairSpan(b) - pairSpan(a));
  }
  function independentPairs(pairs, center) {
    pairs.sort(
      (a, b) => a.source.tokenIndex - b.source.tokenIndex || Math.abs(a.offset - center) - Math.abs(b.offset - center)
    );
    const keys = /* @__PURE__ */ new Set();
    const selected = [];
    for (const pair of pairs) {
      const previous = selected.at(-1);
      if (keys.has(pair.text) || previous && (pair.source.tokenIndex < previous.source.tokenIndex + PHRASE_LENGTH || pair.reference.tokenIndex < previous.reference.tokenIndex + PHRASE_LENGTH || pair.source.seconds <= previous.source.seconds || pair.reference.seconds <= previous.reference.seconds))
        continue;
      keys.add(pair.text);
      selected.push(pair);
    }
    return selected;
  }
  function supportsPlacement(match) {
    return match.pairCount >= MIN_ANCHORS && match.anchorSpanSeconds >= MIN_ANCHOR_SPAN_SECONDS;
  }
  function pairSpan(pairs) {
    return (pairs.at(-1)?.source.seconds ?? 0) - (pairs[0]?.source.seconds ?? 0);
  }
  function measureDrift(pairs) {
    if (pairs.length < 6) return null;
    const edgeCount = Math.max(2, Math.floor(pairs.length / 4));
    const early = pairs.slice(0, edgeCount);
    const late = pairs.slice(-edgeCount);
    const interval = median(late.map((pair) => pair.source.seconds)) - median(early.map((pair) => pair.source.seconds));
    if (interval < MIN_ANCHOR_SPAN_SECONDS) return null;
    const earlyOffset = median(early.map(({ offset }) => offset));
    const lateOffset = median(late.map(({ offset }) => offset));
    const slope = (lateOffset - earlyOffset) / interval;
    const from = median(early.map((pair) => pair.source.seconds));
    const residuals = pairs.map(
      (pair) => Math.abs(
        pair.offset - (earlyOffset + slope * (pair.source.seconds - from))
      )
    ).sort((a, b) => a - b);
    const residual = residuals[Math.floor(residuals.length * 0.75)];
    const drift = slope * pairSpan(pairs);
    return residual <= Math.max(0.035, Math.abs(drift) / 6) ? drift : null;
  }
  function summarize(referenceAssetId, assetId, pairs) {
    const offset = median(pairs.map((pair) => pair.offset));
    const anchors = [
      .../* @__PURE__ */ new Set([0, Math.floor(pairs.length / 2), pairs.length - 1])
    ].flatMap((index) => {
      const pair = pairs[index];
      return pair ? [
        {
          text: pair.text,
          sourceSeconds: pair.source.seconds,
          sourceEndSeconds: pair.source.endSeconds,
          referenceSeconds: pair.reference.seconds,
          referenceEndSeconds: pair.reference.endSeconds
        }
      ] : [];
    });
    return {
      assetId,
      referenceAssetId,
      offsetSeconds: offset,
      pairCount: pairs.length,
      anchorSpanSeconds: pairSpan(pairs),
      medianAbsoluteDeviationSeconds: median(
        pairs.map((pair) => Math.abs(pair.offset - offset))
      ),
      driftSeconds: measureDrift(pairs),
      anchors
    };
  }
  function median(values) {
    values.sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    return values.length % 2 === 1 ? values[middle] : ((values[middle - 1] ?? 0) + (values[middle] ?? 0)) / 2;
  }
  function reverseMatch(match) {
    return {
      ...match,
      assetId: match.referenceAssetId,
      referenceAssetId: match.assetId,
      offsetSeconds: -match.offsetSeconds,
      driftSeconds: match.driftSeconds === null ? null : -match.driftSeconds,
      anchors: match.anchors.map((anchor) => ({
        ...anchor,
        sourceSeconds: anchor.referenceSeconds,
        sourceEndSeconds: anchor.referenceEndSeconds,
        referenceSeconds: anchor.sourceSeconds,
        referenceEndSeconds: anchor.sourceEndSeconds
      }))
    };
  }
  function compareRejections(left, right) {
    return Number(supportsPlacement(right.match)) - Number(supportsPlacement(left.match)) || right.match.pairCount - left.match.pairCount;
  }
  function rejectedEvidence(result) {
    return {
      path: [],
      ...result ? { strongestRejectedMatch: reverseMatch(result.match) } : {},
      ...result?.competing ? { competing: reverseMatch(result.competing) } : {}
    };
  }
  function repeatedTerminal(path, alternatePath, crossEdge, rejected) {
    const incoming = path.at(-1);
    if (!incoming || !rejected.get(incoming.assetId)?.some((result) => result.status === "ambiguous"))
      return;
    const competing = crossEdge.assetId === incoming.assetId ? crossEdge : reverseMatch(crossEdge);
    const cues = incoming.anchors.filter(
      (cue) => competing.anchors.some(
        (other) => cue.sourceSeconds === other.sourceSeconds && cue.text === other.text
      )
    );
    if (cues.length < 2) return;
    const cueCount = Math.max(incoming.pairCount, competing.pairCount);
    const cueSpan = Math.max(
      incoming.anchorSpanSeconds,
      competing.anchorSpanSeconds
    );
    const otherEdges = [...path.slice(0, -1), ...alternatePath];
    if (!otherEdges.every(
      (edge) => edge.pairCount >= cueCount * 2 && edge.anchorSpanSeconds >= cueSpan * 2
    ))
      return;
    return {
      status: "ambiguous",
      match: reverseMatch(incoming),
      competing: reverseMatch(competing)
    };
  }
  function resolveGroup(referenceAssetId, sources, matched, rejected, tolerance) {
    const placements = /* @__PURE__ */ new Map([[referenceAssetId, { offset: 0, path: [] }]]);
    const conflicted = /* @__PURE__ */ new Map();
    const ambiguous = /* @__PURE__ */ new Map();
    const secondaryDisagreements = /* @__PURE__ */ new Map();
    const distinctContexts = /* @__PURE__ */ new Map();
    for (const [assetId, placement] of placements) {
      const edges = [...matched.get(assetId) ?? []].sort(
        (a, b) => b.pairCount - a.pairCount
      );
      for (const edge of edges) {
        const offset = placement.offset + edge.offsetSeconds;
        const existing = placements.get(edge.assetId);
        if (!existing) {
          placements.set(edge.assetId, {
            offset,
            path: [...placement.path, edge]
          });
          continue;
        }
        const disagreement = Math.abs(offset - existing.offset);
        if (disagreement <= tolerance) continue;
        const direct = [placement.path, existing.path].every(
          ([first, ...rest]) => first && rest.length === 0 && first.pairCount > edge.pairCount && first.anchorSpanSeconds > edge.anchorSpanSeconds
        );
        if (direct && disagreement <= SECONDARY_CLOCK_TOLERANCE_SECONDS) {
          for (const id of [assetId, edge.assetId]) {
            secondaryDisagreements.set(
              id,
              Math.max(disagreement, secondaryDisagreements.get(id) ?? 0)
            );
          }
        } else {
          const terminal = repeatedTerminal(placement.path, existing.path, edge, rejected) ?? repeatedTerminal(existing.path, placement.path, edge, rejected);
          if (terminal) {
            ambiguous.set(terminal.match.referenceAssetId, terminal);
          } else {
            flagConflictingPaths(placement.path, existing.path, edge);
          }
        }
      }
    }
    for (const [assetId, placement] of placements) {
      for (const result of rejected.get(assetId) ?? []) {
        const other = placements.get(result.match.assetId);
        if (!other) continue;
        if (result.status === "drift" || result.status === "inconsistent" && result.competing) {
          flagConflictingPaths(placement.path, other.path, result.match);
        }
        const incoming = placement.path.at(-1);
        if (incoming && other.path.length < placement.path.length && result.status === "ambiguous" && result.competing) {
          const otherSource = sources.get(result.match.assetId);
          const competingOffsets = [
            result.match.offsetSeconds,
            result.competing.offsetSeconds
          ];
          const independent = alignPair(
            sources.get(incoming.referenceAssetId),
            sources.get(assetId),
            tolerance,
            (occurrence, text) => result.disputedPassages?.reference.has(occurrence.passage) === true || competingOffsets.some(
              (offset) => hasNearPhrase(otherSource.tokens, text, occurrence, -offset)
            )
          );
          if (independent && !independent.competing && supportsPlacement(independent.match) && (independent.status === "aligned" || independent.status === "inconsistent") && independent.match.medianAbsoluteDeviationSeconds <= tolerance && Math.abs(independent.match.offsetSeconds - incoming.offsetSeconds) <= tolerance) {
            distinctContexts.set(assetId, independent.match);
          } else {
            ambiguous.set(assetId, result);
          }
        }
      }
    }
    return [...placements].map(([assetId, { offset, path }]) => {
      const conflict = path.map((edge) => conflicted.get(edge.assetId)).find(Boolean);
      const ambiguity = path.map((edge) => ambiguous.get(edge.assetId)).find(Boolean);
      const secondaryDisagreementSeconds = Math.max(
        0,
        ...path.map((edge) => secondaryDisagreements.get(edge.assetId) ?? 0)
      );
      const distinctContext = distinctContexts.get(assetId);
      return {
        assetId,
        referenceAssetId,
        status: conflict ? "inconsistent" : ambiguity ? "ambiguous" : assetId === referenceAssetId ? "reference" : "aligned",
        offsetSeconds: conflict || ambiguity ? null : offset,
        evidence: {
          ...rejectedEvidence(ambiguity),
          path,
          ...conflict ? { competing: conflict } : {},
          ...!conflict && !ambiguity && distinctContext ? { distinctContext } : {},
          ...secondaryDisagreementSeconds > 0 ? { secondaryDisagreementSeconds } : {}
        }
      };
    });
    function flagConflictingPaths(left, right, edge) {
      const shared = left.findIndex((hop, index) => hop !== right[index]);
      const commonLength = shared < 0 ? left.length : shared;
      for (const hop of [
        ...left.slice(commonLength),
        ...right.slice(commonLength)
      ]) {
        conflicted.set(hop.assetId, edge);
      }
    }
  }
  const scope = self;
  scope.onmessage = ({ data }) => scope.postMessage(alignMulticamTranscripts(data.transcripts, data.options));
})();
