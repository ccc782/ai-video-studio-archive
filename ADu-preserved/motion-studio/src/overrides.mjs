// ADuDir: template CSS variables and override-media dependency closure.
import {sampleKeyframes} from './adudir-keyframes.mjs'; // ADuDir: seek-safe animation, shared with the editor.
const NO_KEYS=Object.freeze({}); // ADuDir: static films retain their small per-frame path.
const geometry=['translate','scale','rotate'];
// ADuDir: reveal the authored geometry before its next frame, refreshing only these saved baselines.
export function beforeOverrideFrame(c,list=c.preview??c.overrides,time) {
  // ADuDir: one occurrence's tweak (`when`) ends or begins at this frame: put the page back before it draws, so the
  // words it writes next (the next shot's title) are its own, never the last shot's put back over them.
  if(time!==undefined&&list?.some(o=>o.when)&&windowKey(list,time)!==(c.windowKey??'')&&c.touched?.size){const found=c.found;restore(c);c.found=found;}
  if(!list?.some(o=>o.keys||o[Symbol.for('adudir.geometry-preview/1')]))return;
  for(const[el,saved]of c.touched)for(const prop of geometry){const original=saved.props.get(prop);if(!original)continue;if(original[0])el.style.setProperty(prop,...original);else el.style.removeProperty(prop);saved.props.delete(prop);}
}
const components=value=>{if(!value||value==='none')return[];const out=[];let start=0,depth=0;for(let i=0;i<value.length;i++){if(value[i]==='(')depth++;else if(value[i]===')')depth--;else if(/\s/.test(value[i])&&!depth){if(i>start)out.push(value.slice(start,i));start=i+1}}if(start<value.length)out.push(value.slice(start));return out;};
// Overrides (SPEC §1): a person's tweaks of elements inside a page clip, applied after the page draws a frame. The
// film's timeline applies them to each page clip it plays (timeline.mjs); Studio's thumbnails of a page clip apply them
// too (studio/server/pageframes.mjs), so the timeline's pictures of a clip show what was changed in it. `c` is the
// clip as the timeline keeps it: its page's window (`win`), what its tweaks changed (`touched`), which ones found an
// element (`found`).

/**
 * ADuDir: an override may hold for one occurrence only: `when: [from, to]`, the page's own seconds (the title of one
 * shot, which the page redraws with other words in the next). Without `when` it holds for the whole page.
 */
export const overrideActive = (o, time) => !o.when || (time >= o.when[0] - 1e-6 && time < o.when[1]);
const windowKey = (list, time) => list.map((o, i) => (o.when && overrideActive(o, time) ? i : '')).join(',');

/**
 * Overrides: a person's tweak of one element inside a page, applied after the page draws each frame. `found` keeps,
 * per tweak, whether its selector ever found an element (a page rewritten since may have lost it). What a tweak
 * changes is remembered as it was before (`touched`), so a tweak taken away, or changed, leaves nothing behind.
 */
export function override(c, list = [], time = c.overrideTime ?? 0) {
  const win = c.win;
  if (!win) return;
  const touch = (el, prop) => {
    let saved = c.touched.get(el);
    if (!saved) { saved = { props: new Map(), texts: null }; c.touched.set(el, saved); }
    if (!saved.props.has(prop)) saved.props.set(prop, [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]);
  };
  const set = (el, prop, value, priority = '') => { touch(el, prop); el.style.setProperty(prop, value, priority); };
  if (list.some((o) => o.when)) c.windowKey = windowKey(list, time); else delete c.windowKey;
  for (const [i, o] of list.entries()) {
    if (o.at === undefined) continue; // the clip's own entry (its fades): not an element's
    if (!overrideActive(o, time)) continue; // ADuDir: another occurrence's tweak
    let nodes = [];
    try { nodes = queryAt(win.document, o.at); } catch { continue; }
    if (o.n) nodes = nodes.slice(o.n - 1, o.n);
    if (nodes.length) c.found[i] = true;
    const key = o.keys?sampleKeyframes(o.keys,time):NO_KEYS; // ADuDir: independent CSS transforms retain the authored transform.
    const painted=o[Symbol.for('adudir.geometry-preview/1')]??NO_KEYS;
    for (const el of nodes) {
      const keyedT=key.x!==undefined||key.y!==undefined,keyedS=key.sx!==undefined||key.sy!==undefined;
      // Explicit style baselines still count on an unkeyed axis. CSS resolves variables/percentages itself.
      if(keyedT&&o.style?.translate!==undefined)set(el,'translate',typeof o.style.translate==='number'?o.style.translate+'px':o.style.translate,'important');
      if(keyedS&&o.style?.scale!==undefined)set(el,'scale',String(o.style.scale),'important');
      const css=(keyedT&&!o.t||keyedS&&o.s==null)?(el.ownerDocument.defaultView??win).getComputedStyle(el):null;
      if(keyedT){const base=o.t?.map(v=>v+'px')??components(css?.translate),x=key.x!==undefined?key.x+'px':base[0]??'0px',y=key.y!==undefined?key.y+'px':base[1]??'0px';set(el,'translate',`${x} ${y}${base[2]?' '+base[2]:''}`,'important');}
      else if(o.t)set(el,'translate',`${o.t[0]}px ${o.t[1]}px`,painted.t?'important':'');
      if(keyedS){const base=o.s!=null?(Array.isArray(o.s)?o.s:[o.s,o.s]):components(css?.scale),x=key.sx??base[0]??1,y=key.sy??base[1]??base[0]??1;set(el,'scale',`${x} ${y}${base[2]?' '+base[2]:''}`,'important');}
      else if(o.s!=null)set(el,'scale',Array.isArray(o.s)?`${o.s[0]} ${o.s[1]}`:String(o.s),painted.s?'important':'');
      if (o.r != null || key.r !== undefined) set(el, 'rotate', `${key.r ?? o.r}deg`,key.r!==undefined||painted.r?'important':'');
      for (const [k, v] of Object.entries(key.opacity!==undefined?{...o.style,opacity:key.opacity}:o.style??{})) {
        if(k==='translate'&&keyedT||k==='scale'&&keyedS||k==='rotate'&&key.r!==undefined)continue; // ADuDir: keyed channels have final say.
        /* a custom property (`--accent`) is set as it is named, its value as it is: what a number means is the page's */
        if (k.startsWith('--')) { set(el, k, String(v), 'important'); continue; }
        const prop = k.replace(/[A-Z]/g, (ch) => '-' + ch.toLowerCase());
        set(el, prop, typeof v === 'number' && !/opacity|z-index|font-weight|line-height|flex/.test(prop) ? v + 'px' : String(v), 'important');
      }
      if (o.text != null) {
        const saved = (touch(el, 'translate'), c.touched.get(el));
        if (saved.units || unitSpans(el)) {
          /* ADuDir: a line of same-made word/letter spans (607's highlighted caption, a span per character, each with
             its own clock): the new words go into those spans, so the page's highlight still finds and lights them */
          if (!saved.units) { saved.nodes ??= [...el.childNodes]; saved.units = unitSpans(el).map((u) => [u, u.textContent]); saved.clones = []; }
          if (unitsText(el) !== o.text) intoUnits(el, saved, o.text);
        } else if ([...el.children].every((ch) => ch.localName === 'br') || wordUnits(el)) {
          /* words alone, or lines between <br>s: all of them change, a <br> at each line break (SPEC §1) */
          saved.nodes ??= [...el.childNodes];
          if ((wordUnits(el) ? el.textContent : linesOf(el)) !== o.text) {
            const doc = el.ownerDocument;
            el.replaceChildren(...o.text.split('\n').flatMap((line, k) => (k ? [doc.createElement('br'), doc.createTextNode(line)] : [doc.createTextNode(line)])));
          }
        } else {
          const parts = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim() && !saved.added?.includes(n));
          saved.texts ??= parts.map((n) => [n, n.data]);
          /* a heading with other inline parts (`Quiet<br><em>you</em>`): its own words change, the parts stay.
             ADuDir: a line break typed in 属性 is a <br> after the first words, put there once and taken away by restore */
          const lines = o.text.split('\n');
          parts.forEach((n, k) => { n.data = k ? '' : lines[0]; });
          if (lines.length > 1 && parts[0] && !saved.added) {
            const doc = el.ownerDocument;
            saved.added = lines.slice(1).flatMap((line) => [doc.createElement('br'), doc.createTextNode(line)]);
            parts[0].after(...saved.added);
          }
        }
      }
    }
  }
}

/**
 * ADuDir: the elements `at` names in a page. ` >>> ` steps into a same-origin child frame (a template's part page):
 * `#stage > iframe:nth-of-type(2) >>> h1.title` is that frame's `h1.title`. The stage (stage.js) names them alike.
 */
export const FRAME_STEP = ' >>> ';
export function queryAt(doc, at) {
  const parts = String(at).split(FRAME_STEP);
  let docs = [doc];
  for (const part of parts.slice(0, -1)) {
    const next = [];
    for (const d of docs) for (const f of d.querySelectorAll(part)) { let child = null; try { child = f.contentDocument; } catch { /* another origin */ } if (child) next.push(child); }
    docs = next;
  }
  return docs.flatMap((d) => [...d.querySelectorAll(parts[parts.length - 1])]);
}

/** ADuDir: words drawn as word/letter spans with none of the element's own (a highlighted caption line): one text. */
const UNIT_TAGS = new Set(['span', 'b', 'i', 'em', 'strong', 'u', 'mark']);
export const wordUnits = (el) => el.children?.length > 0 && [...el.childNodes].every((n) => n.nodeType !== 3 || !n.data.trim())
  && [...el.children].every((ch) => UNIT_TAGS.has(ch.localName) && !ch.children.length);

/**
 * ADuDir: the word spans of a line whose words are drawn one span per character or word, all made alike (same tag and
 * class, words only, nothing else in the line but the spaces between them): null for any other line.
 */
export function unitSpans(el) {
  if (!wordUnits(el)) return null;
  const units = [...el.children], sig = (u) => `${u.localName}.${u.getAttribute?.('class') ?? ''}`;
  return units.every((u) => sig(u) === sig(units[0]) && u.textContent) ? units : null;
}
/** A line of word spans as a `text` override writes it: their words, the spaces between them, a <br> per line break. */
const unitsText = (el) => [...el.childNodes].map((n) => (n.nodeType === 3 ? n.data : n.localName === 'br' ? '\n' : n.textContent)).join('');
/**
 * ADuDir: `text` distributed over the line's own spans (`saved.units`, as they were): spaced words one word a span,
 * else letter spans one character each, word spans as many characters as each had. More words than spans: copies of
 * the last span (its look and clock) take them, kept in `saved.clones` and reused; fewer: the trailing spans are left
 * out. The spans' own words are put back, and the line's nodes, by restore().
 */
function intoUnits(el, saved, text) {
  const doc = el.ownerDocument, spans = saved.units.map(([u]) => u), proto = spans[spans.length - 1];
  const gap = saved.nodes.find((n) => n.nodeType === 3 && n.data.length && !n.data.trim())?.data;
  const sizes = saved.units.map(([, t]) => [...t].length), letters = sizes.every((n) => n === 1);
  let k = 0;
  const unit = (words) => {
    const span = k < spans.length ? spans[k] : (saved.clones[k - spans.length] ??= proto.cloneNode(false));
    k += 1; span.textContent = words; return span;
  };
  const out = [];
  text.split('\n').forEach((line, i) => {
    if (i) out.push(doc.createElement('br'));
    if (gap !== undefined) {
      line.split(/(\s+)/).forEach((part, j) => { if (!part) return; out.push(j % 2 ? doc.createTextNode(part) : unit(part)); });
      return;
    }
    const chars = [...line];
    while (chars.length) out.push(unit(chars.splice(0, letters || k >= sizes.length ? 1 : sizes[k]).join('')));
  });
  el.replaceChildren(...out);
}

/** An element's words with a line break for each <br>, as a `text` override writes them. */
export function linesOf(el) {
  return [...el.childNodes].map((n) => (n.nodeType === 3 ? n.data : n.localName === 'br' ? '\n' : '')).join('');
}

/** Put back what a clip's tweaks changed (before a changed list is applied, or when it is taken away). */
export function restore(c) {
  for (const [el, saved] of c.touched) {
    for (const [prop, [value, priority]] of saved.props) {
      if (value) el.style.setProperty(prop, value, priority); else el.style.removeProperty(prop);
    }
    if (saved.units) for (const [unit, words] of saved.units) unit.textContent = words;
    if (saved.nodes) el.replaceChildren(...saved.nodes);
    else if (saved.texts) for (const [node, data] of saved.texts) node.data = data;
    if (saved.added) for (const node of saved.added) node.remove();
  }
  c.touched = new Map();
  c.found = [];
  delete c.windowKey;
}
