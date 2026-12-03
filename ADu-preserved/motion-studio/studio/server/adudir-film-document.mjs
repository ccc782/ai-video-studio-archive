// @ts-check
// ADuDir: bounded document witnesses for selective undo, never another timeline/history.
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
/** @typedef {{revision:string,expect:string}} FilmDocumentRequest */
/** @typedef {import('./ops.mjs').FilmValue} FilmValue */
export const revOf = (/** @type {string} */ text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
/** @param {unknown} request @param {unknown} strict @returns {request is FilmDocumentRequest} */
export function validFilmDocumentRequest(request, strict) {
  if (strict !== true || !request || typeof request !== 'object' || Array.isArray(request)) return false;
  const value = /** @type {Record<string,unknown>} */ (request);
  return Object.keys(value).length === 2 && ['revision','expect'].every(key => typeof value[key] === 'string' && /^[a-f0-9]{16}$/.test(/** @type {string} */ (value[key])));
}
/** @param {unknown} value @returns {unknown} */
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([key,v])=>[key,canonical(v)]));
  return value;
}
const signature = (/** @type {unknown} */ value) => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const keyOf = (/** @type {string} */ root, /** @type {string} */ revision) => JSON.stringify([resolve(root), revision]);

export class FilmDocumentWitnesses {
  /** @type {Map<string,{text:string,signature:string,bytes:number}>} */
  #entries = new Map();
  #bytes = 0;
  /** @param {{limit?:number,byteLimit?:number}} [options] */
  constructor({limit=128,byteLimit=16*1024*1024}={}) { this.limit=limit; this.byteLimit=byteLimit; }
  /** Remember only a checked document from a successful edit. @param {string} root @param {string} text @param {FilmValue} value */
  remember(root, text, value) {
    const key=keyOf(root,revOf(text)), old=this.#entries.get(key), bytes=Buffer.byteLength(text,'utf8');
    if(old){this.#entries.delete(key);this.#bytes-=old.bytes;}
    if(bytes>this.byteLimit||this.limit<=0)return;
    this.#entries.set(key,{text,signature:signature(value),bytes});this.#bytes+=bytes;
    while(this.#entries.size>this.limit||this.#bytes>this.byteLimit){
      const first=this.#entries.keys().next().value;
      if(first===undefined)break;
      this.#bytes-=this.#entries.get(first)?.bytes??0;this.#entries.delete(first);
    }
  }
  /** Only restore observed workspace bytes when both the acknowledged current
   * document and the inverse's checked graph match. An external edit or cache
   * miss keeps the existing semantic writer.
   * @param {string} root @param {FilmDocumentRequest|undefined} request @param {string} current @param {unknown} planned */
  restore(root, request, current, planned) {
    if(!request||request.expect!==current)return undefined;
    const entry=this.#entries.get(keyOf(root,request.revision));
    return entry&&entry.signature===signature(planned)?entry.text:undefined;
  }
}
