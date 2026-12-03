// ADuDir: preview-only identity for audited source constructors. Authored files and renderer write contracts stay intact.
export const SOURCE_OBJECT_SYMBOL = 'adudir.source-object/1';
export const SOURCE_OBJECT_QUERY = 'adudir-source-objects';

/** Retarget only real, classic, local scenes.js script tags; comments/raw text/other attributes stay byte-for-byte. */
export function sourceIdentityScripts(html) {
  const patches = [];
  let offset = 0;
  while (offset < html.length) {
    const at = html.indexOf('<', offset);
    if (at < 0) break;
    if (html.startsWith('<!--', at)) { const end = html.indexOf('-->', at + 4); offset = end < 0 ? html.length : end + 3; continue; }
    const tag = /^<\/?([a-z][\w:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/i.exec(html.slice(at));
    if (!tag) { offset = at + 1; continue; }
    const name = tag[1].toLowerCase(), closing = tag[0][1] === '/';
    offset = at + tag[0].length;
    if (closing) continue;
    if (name === 'base') return html; // An unknown resource base must not retarget a remote/different script.
    if (name === 'script') {
      const attrs = [...tag[0].slice('<script'.length, -1).matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)];
      const named = key => attrs.filter(attr => attr[1].toLowerCase() === key);
      const value = attr => attr?.[2] ?? attr?.[3] ?? attr?.[4] ?? '';
      const sources = named('src'), type = value(named('type')[0]).trim().toLowerCase();
      if (sources.length === 1 && !named('integrity').length && (!type || /^(?:text|application)\/(?:java|ecma)script$/.test(type))) {
        const attr = sources[0], src = value(attr);
        // Unknown encodings/URL forms remain ordinary scripts, never guessed resource identities.
        if (/^(?:\.\/)?scenes\.js(?:\?[^&\s<>"'#]*)?(?:#[^\s<>"']*)?$/.test(src) && !src.includes(SOURCE_OBJECT_QUERY)) {
          const hashAt = src.indexOf('#'), head = hashAt < 0 ? src : src.slice(0, hashAt), tail = hashAt < 0 ? '' : src.slice(hashAt);
          const next = `${head}${head.includes('?') ? '&amp;' : '?'}${SOURCE_OBJECT_QUERY}=1${tail}`;
          const attrAt = at + '<script'.length + attr.index;
          const valueAt = attrAt + attr[0].lastIndexOf(src);
          patches.push({ start: valueAt, end: valueAt + src.length, text: next });
        }
      }
    }
    if (['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript'].includes(name)) {
      const close = new RegExp(`</${name}\\s*>`, 'ig'); close.lastIndex = offset;
      const end = close.exec(html); offset = end ? end.index + end[0].length : html.length;
    } else if (name === 'plaintext') offset = html.length;
  }
  for (const patch of patches.reverse()) html = html.slice(0, patch.start) + patch.text + html.slice(patch.end);
  return html;
}

/** The wrapper returns the original node exactly once; its non-enumerable symbol changes neither markup nor pixels. */
export function decorateSourceObjects(source, objects, identity) {
  const patches = objects.filter(object => object.nodeIdentity === true && !object.reason && typeof object.id === 'string' && object.id.length <= 500 && Number.isInteger(object.ctorStart) && Number.isInteger(object.ctorEnd)
    && object.ctorStart >= 0 && object.ctorEnd > object.ctorStart && object.ctorEnd <= source.length)
    .sort((a, b) => a.ctorStart - b.ctorStart);
  for (let i = 1; i < patches.length; i++) if (patches[i].ctorStart < patches[i - 1].ctorEnd) throw new Error('source identity ranges overlap');
  for (const object of [...patches].reverse()) {
    const marker = JSON.stringify({ schema: SOURCE_OBJECT_SYMBOL, ...identity, id: object.id }).replaceAll('<', '\\u003c');
    const call = source.slice(object.ctorStart, object.ctorEnd);
    const children=(object.identityParts??[]).filter(part=>typeof part.id==='string'&&part.id.length<=500&&/^:scope > div > (?:\.l[12]|div:first-child|:nth-child\([1-9][0-9]{0,2}\))$/.test(part.selector)).slice(0,100);
    const childMarkers=children.map(part=>{const value=JSON.stringify({schema:SOURCE_OBJECT_SYMBOL,...identity,id:part.id}).replaceAll('<','\\u003c');return`{const found=__aduNode.querySelectorAll(${JSON.stringify(part.selector)});if(found.length===1)globalThis.Object.defineProperty(found[0],globalThis.Symbol.for(${JSON.stringify(SOURCE_OBJECT_SYMBOL)}),{value:globalThis.Object.freeze(${value})});}`;}).join('');
    const wrapped = `((__aduNode)=>{try{if(__aduNode instanceof globalThis.Element){globalThis.Object.defineProperty(__aduNode,globalThis.Symbol.for(${JSON.stringify(SOURCE_OBJECT_SYMBOL)}),{value:globalThis.Object.freeze(${marker})});${childMarkers}}}catch{}return __aduNode;})(${call})`;
    source = source.slice(0, object.ctorStart) + wrapped + source.slice(object.ctorEnd);
  }
  return { text: source, count: patches.length };
}
