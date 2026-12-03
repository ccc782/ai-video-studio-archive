// App-owned diagnostics. This function runs inside the compiled, unchanged page.
// Range rectangles describe text layout, not glyph pixels or semantic quality.
export function measureText({ sceneIndex, records }) {
  const root = SCENES[sceneIndex].el;
  const rect = r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
  const intersection = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const clipsAxis = value => ['hidden', 'clip', 'scroll', 'auto'].includes(value);
  let remainingHitTests = 1024;
  const cameras = [...root.querySelectorAll('.cam img')].flatMap(img => {
    if (!img.complete || !img.naturalWidth) return [];
    let opacity = 1;
    for (let el = img; el; el = el.parentElement) {
      const s = getComputedStyle(el);
      opacity *= Number(s.opacity);
      if (s.display === 'none' || ['hidden', 'collapse'].includes(s.visibility)) return [];
    }
    const card = img.closest('.cam');
    return opacity >= .5 && card ? [{ img, card, box: card.getBoundingClientRect() }] : [];
  });
  const overlap = (element, boxes, area) => {
    let covered = 0, cameraFront = false, textFront = false, complete = true;
    for (const { img, card, box } of cameras) {
      // The authored on-air label belongs to the camera, not another layout.
      if (card.contains(element) || element.contains(card)) continue;
      for (const b of boxes) {
        const left = Math.max(b.left, box.left, 0), right = Math.min(b.right, box.right, window.innerWidth);
        const top = Math.max(b.top, box.top, 0), bottom = Math.min(b.bottom, box.bottom, window.innerHeight);
        if (right <= left || bottom <= top) continue;
        if (getComputedStyle(element).pointerEvents === 'none' || getComputedStyle(img).pointerEvents === 'none') {
          complete = false; continue;
        }
        let hits = 0;
        for (const x of [.17, .5, .83]) for (const y of [.17, .5, .83]) {
          if (!remainingHitTests) { complete = false; continue; }
          remainingHitTests--;
          const stack = document.elementsFromPoint(left + (right - left) * x, top + (bottom - top) * y);
          const camera = stack.indexOf(img), text = stack.indexOf(element);
          if (camera < 0 || text < 0) continue;
          hits++;
          if (camera < text) cameraFront = true; else textFront = true;
        }
        // This is sparse range geometry, not opaque glyph pixels. Native hit
        // stacks respect authored transforms/clips, and never change the DOM.
        if (hits >= 3) covered += (right - left) * (bottom - top) * hits / 9;
      }
    }
    return { overlap_ratio: area ? Math.min(1, covered / area) : 0, overlap_checked: complete,
      overlap_direction: cameraFront && textFront ? 'mixed' : cameraFront ? 'presenter_in_front' : 'text_in_front' };
  };
  const length = (value, basis) => {
    const parsed = /^(-?\d+(?:\.\d+)?)(px|%)$/.exec(value);
    return parsed ? Number(parsed[1]) * (parsed[2] === '%' ? basis / 100 : 1) : null;
  };
  // Only an unrounded inset with the default border-box reference is handled.
  // CSS variables have already been resolved by getComputedStyle.
  const inset = (value, r) => {
    const match = /^inset\(([^()]*)\)$/.exec(value);
    if (!match) return null;
    const parts = match[1].trim().split(/\s+/);
    if (parts.length < 1 || parts.length > 4) return null;
    const four = parts.length === 1 ? [parts[0], parts[0], parts[0], parts[0]]
      : parts.length === 2 ? [parts[0], parts[1], parts[0], parts[1]]
      : parts.length === 3 ? [parts[0], parts[1], parts[2], parts[1]] : parts;
    const values = four.map((v, i) => length(v, i % 2 ? r.width : r.height));
    if (values.some(v => v === null)) return null;
    return { left: r.left + values[3], top: r.top + values[0], right: r.right - values[1], bottom: r.bottom - values[2] };
  };
  const roundedSafe = (el, style, r, boxes, bothAxes) => {
    const raw = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius];
    if (raw.every(value => value.split(/\s+/).every(part => /^0(?:\.0+)?(?:px|%)$/.test(part)))) return true;
    if (!bothAxes || !el.offsetWidth || !el.offsetHeight || !r.width || !r.height) return false;
    const radii = raw.map(value => {
      const parts = value.split(/\s+/);
      if (parts.length > 2) return null;
      const x = length(parts[0], el.offsetWidth), y = length(parts[1] || parts[0], el.offsetHeight);
      if (x === null || y === null || x < 0 || y < 0) return null;
      return [x * r.width / el.offsetWidth, y * r.height / el.offsetHeight];
    });
    if (radii.some(value => value === null)) return false;
    const top = Math.max(radii[0][1], radii[1][1]), bottom = Math.max(radii[2][1], radii[3][1]);
    const left = Math.max(radii[0][0], radii[3][0]), right = Math.max(radii[1][0], radii[2][0]);
    // The union of the two central strips contains no curved corner. Using
    // unreduced outer radii plus 2px is conservative for borders, fractional
    // scaling and CSS's overlapping-radius reduction. Corner contact remains
    // uncertain; we do not approximate a rotated ellipse with a rectangle.
    return boxes.every(box => {
      const part = { left: Math.max(box.left, r.left), top: Math.max(box.top, r.top),
        right: Math.min(box.right, r.right), bottom: Math.min(box.bottom, r.bottom) };
      return part.right <= part.left || part.bottom <= part.top
        || (part.top >= r.top + top + 2 && part.bottom <= r.bottom - bottom - 2)
        || (part.left >= r.left + left + 2 && part.right <= r.right - right - 2);
    });
  };
  const nodes = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (!['SCRIPT', 'STYLE'].includes(walker.currentNode.parentElement?.tagName)) nodes.push(walker.currentNode);
  return records.map(record => {
    const matches = nodes.filter(node => node.textContent.includes(record.text));
    const observations = matches.map(node => {
      const element = node.parentElement, range = document.createRange(), start = node.textContent.indexOf(record.text);
      range.setStart(node, start); range.setEnd(node, start + record.text.length);
      const boxes = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0).map(rect);
      let opacity = 1, displayed = true, complex = false, escapedOverflow = false;
      const escapedClips = new Set();
      for (let el = element; el; el = el.parentElement) {
        const position = getComputedStyle(el).position;
        if (position === 'fixed') complex = true;
        if (position !== 'absolute') continue;
        const containing = el.offsetParent;
        // Chromium supplies the containing ancestor for these HTML absolute
        // boxes. Overflow between it and the positioned descendant does not
        // clip that descendant. clip-path still clips all descendants.
        if (!containing || !containing.contains(el)) { complex = true; continue; }
        for (let parent = el.parentElement; parent && parent !== containing; parent = parent.parentElement) escapedClips.add(parent);
      }
      const bound = { left: -2, top: -2, right: window.innerWidth + 2, bottom: window.innerHeight + 2 };
      for (let el = element; el; el = el.parentElement) {
        const style = getComputedStyle(el);
        opacity *= Number(style.opacity);
        if (style.display === 'none' || ['hidden', 'collapse'].includes(style.visibility)) displayed = false;
        const transform = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
        if (!transform.is2D || transform.a <= 0 || transform.d <= 0 || Math.abs(transform.b) > .00001 || Math.abs(transform.c) > .00001
            || style.maskImage !== 'none' || style.perspective !== 'none' || style.clip !== 'auto'
            || (style.filter !== 'none' && !/^blur\(0(?:\.0+)?px\)$/.test(style.filter))) complex = true;
        if (style.clipPath !== 'none') {
          const clip = inset(style.clipPath, el.getBoundingClientRect());
          if (!clip) complex = true;
          else {
            bound.left = Math.max(bound.left, clip.left - 2); bound.top = Math.max(bound.top, clip.top - 2);
            bound.right = Math.min(bound.right, clip.right + 2); bound.bottom = Math.min(bound.bottom, clip.bottom + 2);
          }
        }
        const x = clipsAxis(style.overflowX), y = clipsAxis(style.overflowY);
        if (x || y) {
          const r = el.getBoundingClientRect();
          if (escapedClips.has(el) && el !== document.documentElement && el !== document.body) {
            if (style.overflowX === 'clip' || style.overflowY === 'clip') complex = true;
            else escapedOverflow ||= boxes.some(box => (x && (box.left < r.left - 2 || box.right > r.right + 2))
              || (y && (box.top < r.top - 2 || box.bottom > r.bottom + 2)));
            continue;
          }
          // A two-pixel tolerance avoids border/line-box rounding false alarms.
          if (x) { bound.left = Math.max(bound.left, r.left - 2); bound.right = Math.min(bound.right, r.right + 2); }
          if (y) { bound.top = Math.max(bound.top, r.top - 2); bound.bottom = Math.min(bound.bottom, r.bottom + 2); }
          if (!roundedSafe(el, style, r, boxes, x && y)) complex = true;
        }
      }
      const area = boxes.reduce((sum, b) => sum + b.width * b.height, 0);
      const shown = boxes.reduce((sum, b) => sum + intersection(b, bound), 0);
      const horizontal = boxes.reduce((sum, b) => sum
        + Math.max(0, Math.min(b.right, bound.right) - Math.max(b.left, bound.left)) * b.height, 0);
      const style = getComputedStyle(element);
      return { opacity, visible: displayed && opacity > .05 && area > 0 && shown > 0,
        complex, escaped_overflow: escapedOverflow,
        overflow_ratio: area ? Math.max(0, 1 - shown / area) : 0,
        horizontal_overflow_ratio: area ? Math.max(0, 1 - horizontal / area) : 0,
        ...(displayed && opacity > .05 && shown > 0 && !record.initial_only && !record.ambiguous
          ? overlap(element, boxes, area) : { overlap_ratio: 0, overlap_checked: true }),
        font_size: style.fontSize, rect: rect(range.getBoundingClientRect()) };
    });
    return { slot_id: record.slot_id, observations };
  });
}

export function summarizeSlot(record, history) {
  const visible = history.flatMap(row => row.observations.filter(o => o.visible).map(o => ({ ...o, frame: row.frame, transition: row.transition })));
  const peak = Math.max(0, ...visible.filter(o => !o.transition).map(o => o.opacity));
  const strongest = visible.filter(o => !o.transition && o.opacity >= peak - .001);
  const best = strongest.reduce((best, o) => !best || o.overflow_ratio < best.overflow_ratio
    || Math.abs(o.overflow_ratio - best.overflow_ratio) < .00001
      && (best.complex && !o.complex || best.complex === o.complex && best.escaped_overflow && !o.escaped_overflow) ? o : best, null);
  const reliable = strongest.filter(o => !o.complex);
  const frames = [...new Set(reliable.filter(o => o.horizontal_overflow_ratio > .05).map(o => o.frame))].sort((a, b) => a - b);
  const ambiguous = record.ambiguous || history.some(row => row.observations.filter(o => o.visible).length > 1);
  // Entry/exit clipping, transformed/masked geometry, duplicate values and
  // short flashes cannot block export. Vertical Range boxes can exceed the
  // font's painted glyphs, so vertical loss only requests review. At least half
  // a second of sampled peak opacity and persistent horizontal clipping is
  // required for a blocking signal, with no fitting peak state.
  const persistent = best && !best.complex && best.horizontal_overflow_ratio > .05 && !ambiguous
    && !strongest.some(o => o.horizontal_overflow_ratio <= .05)
    && frames.length >= 3 && frames.at(-1) - frames[0] >= 30;
  let status = 'no_overflow_observed';
  if (record.initial_only) status = 'initial_only';
  else if (!best) status = 'not_observed';
  else if (ambiguous) status = 'ambiguous';
  else if (persistent) status = 'persistent_overflow';
  else if (best.complex) status = 'complex_geometry';
  else if (best.overflow_ratio > .05 || best.escaped_overflow) status = 'overflow_review';
  let streak = [], overlapReview = null;
  if (!record.initial_only && !ambiguous) for (const row of history) {
    const candidates = row.observations.filter(o => o.visible && !row.transition && o.opacity >= peak - .001
      && o.overlap_checked && o.overlap_ratio > .05);
    const observed = candidates.reduce((a, b) => !a || b.overlap_ratio > a.overlap_ratio ? b : a, null);
    if (!observed) { streak = []; continue; }
    streak.push({ ...observed, frame: row.frame });
    if (streak.length < 3 || row.frame - streak[0].frame < 30) continue;
    const strongest = streak.reduce((a, b) => b.overlap_ratio > a.overlap_ratio ? b : a);
    if (!overlapReview || strongest.overlap_ratio > overlapReview.overlap_ratio) {
      const directions = new Set(streak.map(o => o.overlap_direction));
      overlapReview = { frame: strongest.frame, start_frame: streak[0].frame, end_frame: row.frame,
        sample_count: streak.length, overlap_ratio: strongest.overlap_ratio,
        direction: directions.size > 1 ? 'mixed' : strongest.overlap_direction };
    }
  }
  return { group_instance_id: record.group_instance_id, group_id: record.group_id, slot_id: record.slot_id,
    status, frame: best?.frame ?? null, overflow_ratio: best?.overflow_ratio ?? null,
    font_size: best?.font_size ?? null, rect: best?.rect ?? null, sampled_frames: history.length,
    peak_opacity: peak, persistent_sample_count: frames.length, ambiguous: !!ambiguous,
    overlap_review: overlapReview,
    overlap_samples_complete: history.every(row => row.observations.every(o => o.overlap_checked !== false)) };
}
