import{r as Gt}from"./caption-preview-BeowBEI0.js";var Li={},Pi;function Ns(){if(Pi)return Li;Pi=1;const Kr=!1;var gr=Array.isArray,br=Array.prototype.indexOf,rt=Array.prototype.includes,Yr=Array.from,nt=Object.keys,ht=Object.defineProperty,Be=Object.getOwnPropertyDescriptor,Dt=Object.getOwnPropertyDescriptors,mr=Object.prototype,Gr=Array.prototype,kt=Object.getPrototypeOf,Wn=Object.isExtensible;const dt=()=>{};function Mi(e){for(var t=0;t<e.length;t++)e[t]()}function Jn(){var e,t,r=new Promise((n,a)=>{e=n,t=a});return{promise:r,resolve:e,reject:t}}const fe=2,Nt=4,yr=8,qr=1<<24,Ue=16,He=32,at=64,Wr=128,Re=512,oe=1024,ue=2048,Ke=4096,Ie=8192,Fe=16384,vt=32768,Jr=1<<25,pt=65536,wr=1<<17,Di=1<<18,xt=1<<19,Ni=1<<20,Et=65536,_r=1<<21,Ut=1<<22,gt=1<<23,Ft=Symbol("$state"),Ui=Symbol("legacy props"),Fi=Symbol(""),Zn=Symbol("attributes"),Zr=Symbol("class"),Xr=Symbol("style"),Qr=Symbol("text"),qt=Symbol("form reset"),kr=new class extends Error{name="StaleReactionError";message="The reaction that called `getAbortSignal()` was re-run or destroyed"},Wt=!!globalThis.document?.contentType&&globalThis.document.contentType.includes("xml"),Jt=3,Zt=8;function Xn(e){return e===this.v}function Qn(e,t){return e!=e?t==t:e!==t||e!==null&&typeof e=="object"||typeof e=="function"}function Vi(e){return!Qn(e,this.v)}function ji(e){throw new Error("https://svelte.dev/e/lifecycle_outside_component")}function zi(){throw new Error("https://svelte.dev/e/async_derived_orphan")}function Bi(e){throw new Error("https://svelte.dev/e/effect_in_teardown")}function Hi(){throw new Error("https://svelte.dev/e/effect_in_unowned_derived")}function Ki(e){throw new Error("https://svelte.dev/e/effect_orphan")}function Yi(){throw new Error("https://svelte.dev/e/effect_update_depth_exceeded")}function Gi(){throw new Error("https://svelte.dev/e/hydration_failed")}function qi(){throw new Error("https://svelte.dev/e/state_descriptors_fixed")}function Wi(){throw new Error("https://svelte.dev/e/state_prototype_fixed")}function Ji(){throw new Error("https://svelte.dev/e/state_unsafe_mutation")}function Zi(){throw new Error("https://svelte.dev/e/svelte_boundary_reset_onerror")}let Xi=!1;const Qi=1,eo=2,en="[",ea="[!",ta="[?",ra="]",St={},re=Symbol("uninitialized"),na="http://www.w3.org/1999/xhtml",to="http://www.w3.org/2000/svg",ro="http://www.w3.org/1998/Math/MathML",no="@attach";let ye=null;function Vt(e){ye=e}function it(e,t=!1,r){ye={p:ye,i:!1,c:null,e:null,s:e,x:null,r:A,l:null}}function ot(e){var t=ye,r=t.e;if(r!==null){t.e=null;for(var n of r)Fa(n)}return e!==void 0&&(t.x=e),t.i=!0,ye=t.p,e??{}}function aa(){return!0}let Ct=[];function ia(){var e=Ct;Ct=[],Mi(e)}function lt(e){if(Ct.length===0&&!er){var t=Ct;queueMicrotask(()=>{t===Ct&&ia()})}Ct.push(e)}function ao(){for(;Ct.length>0;)ia()}function io(){console.warn("https://svelte.dev/e/derived_inert")}function Xt(e){console.warn("https://svelte.dev/e/hydration_mismatch")}function oo(){console.warn("https://svelte.dev/e/select_multiple_invalid_value")}function lo(){console.warn("https://svelte.dev/e/svelte_boundary_reset_noop")}let I=!1;function Ye(e){I=e}let M;function ge(e){if(e===null)throw Xt(),St;return M=e}function Tt(){return ge(qe(M))}function Y(e){if(I){if(qe(M)!==null)throw Xt(),St;M=e}}function tn(e=1){if(I){for(var t=e,r=M;t--;)r=qe(r);M=r}}function rn(e=!0){for(var t=0,r=M;;){if(r.nodeType===Zt){var n=r.data;if(n===ra){if(t===0)return r;t-=1}else(n===en||n===ea||n[0]==="["&&!isNaN(Number(n.slice(1))))&&(t+=1)}var a=qe(r);e&&r.remove(),r=a}}function oa(e){if(!e||e.nodeType!==Zt)throw Xt(),St;return e.data}function st(e){if(typeof e!="object"||e===null||Ft in e)return e;const t=kt(e);if(t!==mr&&t!==Gr)return e;var r=new Map,n=gr(e),a=L(0),o=It,l=s=>{if(It===o)return s();var u=N,c=It;Oe(null),La(o);var h=s();return Oe(u),La(c),h};return n&&r.set("length",L(e.length)),new Proxy(e,{defineProperty(s,u,c){(!("value"in c)||c.configurable===!1||c.enumerable===!1||c.writable===!1)&&qi();var h=r.get(u);return h===void 0?l(()=>{var v=L(c.value);return r.set(u,v),v}):w(h,c.value,!0),!0},deleteProperty(s,u){var c=r.get(u);if(c===void 0){if(u in s){const h=l(()=>L(re));r.set(u,h),rr(a)}}else w(c,re),rr(a);return!0},get(s,u,c){if(u===Ft)return e;var h=r.get(u),v=u in s;if(h===void 0&&(!v||Be(s,u)?.writable)&&(h=l(()=>{var b=st(v?s[u]:re),g=L(b);return g}),r.set(u,h)),h!==void 0){var d=i(h);return d===re?void 0:d}return Reflect.get(s,u,c)},getOwnPropertyDescriptor(s,u){var c=Reflect.getOwnPropertyDescriptor(s,u);if(c&&"value"in c){var h=r.get(u);h&&(c.value=i(h))}else if(c===void 0){var v=r.get(u),d=v?.v;if(v!==void 0&&d!==re)return{enumerable:!0,configurable:!0,value:d,writable:!0}}return c},has(s,u){if(u===Ft)return!0;var c=r.get(u),h=c!==void 0&&c.v!==re||Reflect.has(s,u);if(c!==void 0||A!==null&&(!h||Be(s,u)?.writable)){c===void 0&&(c=l(()=>{var d=h?st(s[u]):re,b=L(d);return b}),r.set(u,c));var v=i(c);if(v===re)return!1}return h},set(s,u,c,h){var v=r.get(u),d=u in s;if(n&&u==="length")for(var b=c;b<v.v;b+=1){var g=r.get(b+"");g!==void 0?w(g,re):b in s&&(g=l(()=>L(re)),r.set(b+"",g))}if(v===void 0)(!d||Be(s,u)?.writable)&&(v=l(()=>L(void 0)),w(v,st(c)),r.set(u,v));else{d=v.v!==re;var x=l(()=>st(c));w(v,x)}var $=Reflect.getOwnPropertyDescriptor(s,u);if($?.set&&$.set.call(h,c),!d){if(n&&typeof u=="string"){var P=r.get("length"),ce=Number(u);Number.isInteger(ce)&&ce>=P.v&&w(P,ce+1)}rr(a)}return!0},ownKeys(s){i(a);var u=Reflect.ownKeys(s).filter(v=>{var d=r.get(v);return d===void 0||d.v!==re});for(var[c,h]of r)h.v!==re&&!(c in s)&&u.push(c);return u},setPrototypeOf(){Wi()}})}function la(e){try{if(e!==null&&typeof e=="object"&&Ft in e)return e[Ft]}catch{}return e}function so(e,t){return Object.is(la(e),la(t))}var $t,nn,sa,ca,ua;function an(){if($t===void 0){$t=window,nn=document,sa=/Firefox/.test(navigator.userAgent);var e=Element.prototype,t=Node.prototype,r=Text.prototype;ca=Be(t,"firstChild").get,ua=Be(t,"nextSibling").get,Wn(e)&&(e[Zr]=void 0,e[Zn]=null,e[Xr]=void 0,e.__e=void 0),Wn(r)&&(r[Qr]=void 0)}}function Ge(e=""){return document.createTextNode(e)}function xe(e){return ca.call(e)}function qe(e){return ua.call(e)}function X(e,t){if(!I)return xe(e);var r=xe(M);if(r===null)r=M.appendChild(Ge());else if(t&&r.nodeType!==Jt){var n=Ge();return r?.before(n),ge(n),n}return t&&xr(r),ge(r),r}function jt(e,t=!1){if(!I){var r=xe(e);return r instanceof Comment&&r.data===""?qe(r):r}if(t){if(M?.nodeType!==Jt){var n=Ge();return M?.before(n),ge(n),n}xr(M)}return M}function W(e,t=1,r=!1){let n=I?M:e;for(var a;t--;)a=n,n=qe(n);if(!I)return n;if(r){if(n?.nodeType!==Jt){var o=Ge();return n===null?a?.after(o):n.before(o),ge(o),o}xr(n)}return ge(n),n}function co(e){e.textContent=""}function on(e,t,r){return document.createElementNS(t??na,e,void 0)}function xr(e){if(e.nodeValue.length<65536)return;let t=e.nextSibling;for(;t!==null&&t.nodeType===Jt;)t.remove(),e.nodeValue+=t.nodeValue,t=e.nextSibling}function fa(e){var t=A;if(t===null)return N.f|=gt,e;if((t.f&vt)===0&&(t.f&Nt)===0)throw e;bt(e,t)}function bt(e,t){for(;t!==null;){if((t.f&Wr)!==0){if((t.f&vt)===0)throw e;try{t.b.error(e);return}catch(r){e=r}}t=t.parent}throw e}const uo=-7169;function ee(e,t){e.f=e.f&uo|t}function ln(e){(e.f&Re)!==0||e.deps===null?ee(e,oe):ee(e,Ke)}function ha(e){if(e!==null)for(const t of e)(t.f&fe)===0||(t.f&Et)===0||(t.f^=Et,ha(t.deps))}function da(e,t,r){(e.f&ue)!==0?t.add(e):(e.f&Ke)!==0&&r.add(e),ha(e.deps),ee(e,oe)}function va(e,t,r){if(e==null)return t(void 0),dt;const n=ir(()=>e.subscribe(t,r));return n.unsubscribe?()=>n.unsubscribe():n}const zt=[];function fo(e,t=dt){let r=null;const n=new Set;function a(s){if(Qn(e,s)&&(e=s,r)){const u=!zt.length;for(const c of n)c[1](),zt.push(c,e);if(u){for(let c=0;c<zt.length;c+=2)zt[c][0](zt[c+1]);zt.length=0}}}function o(s){a(s(e))}function l(s,u=dt){const c=[s,u];return n.add(c),n.size===1&&(r=t(a,o)||dt),s(e),()=>{n.delete(c),n.size===0&&r&&(r(),r=null)}}return{set:a,update:o,subscribe:l}}function Qt(e){let t;return va(e,r=>t=r)(),t}let sn=Symbol("unmounted");function pa(e,t,r){const n=r[t]??={store:null,source:Ca(void 0),unsubscribe:dt};if(n.store!==e&&!(sn in r))if(n.unsubscribe(),n.store=e??null,e==null)n.source.v=void 0,n.unsubscribe=dt;else{var a=!0;n.unsubscribe=va(e,o=>{a?n.source.v=o:w(n.source,o)}),a=!1}return e&&sn in r?Qt(e):i(n.source)}function ho(){const e={};function t(){Ir(()=>{for(var r in e)e[r].unsubscribe();ht(e,sn,{enumerable:!1,value:!0})})}return[e,t]}let cn=null,Bt=null,O=null,un=null,Ve=null,fn=null,er=!1,hn=!1,Ht=null,Er=null;var ga=0;let vo=1;class ct{id=vo++;#e=!1;linked=!0;#t=null;#r=null;async_deriveds=new Map;current=new Map;previous=new Map;unblocked=new Set;#s=new Set;#n=new Set;#o=new Set;#a=0;#i=new Map;#h=null;#l=[];#v=[];#d=new Set;#c=new Set;#u=new Map;#f=new Set;is_fork=!1;#b=!1;#_(){if(this.is_fork)return!0;for(const n of this.#i.keys()){for(var t=n,r=!1;t.parent!==null;){if(this.#u.has(t)){r=!0;break}t=t.parent}if(!r)return!0}return!1}skip_effect(t){this.#u.has(t)||this.#u.set(t,{d:[],m:[]}),this.#f.delete(t)}unskip_effect(t,r=n=>this.schedule(n)){var n=this.#u.get(t);if(n){this.#u.delete(t);for(var a of n.d)ee(a,ue),r(a);for(a of n.m)ee(a,Ke),r(a)}this.#f.add(t)}#g(){if(this.#e=!0,ga++>1e3&&(this.#w(),po()),!this.#_()){for(const u of this.#d)this.#c.delete(u),ee(u,ue),this.schedule(u);for(const u of this.#c)ee(u,Ke),this.schedule(u)}const t=this.#l;this.#l=[],this.apply();var r=Ht=[],n=[],a=Er=[];for(const u of t)try{this.#k(u,r,n)}catch(c){throw wa(u),c}if(O=null,a.length>0){var o=ct.ensure();for(const u of a)o.schedule(u)}if(Ht=null,Er=null,this.#_()){this.#p(n),this.#p(r);for(const[u,c]of this.#u)ya(u,c);a.length>0&&O.#g();return}const l=this.#x();if(l){l.#m(this);return}this.#d.clear(),this.#c.clear();for(const u of this.#s)u(this);this.#s.clear(),un=this,ba(n),ba(r),un=null,this.#h?.resolve();var s=O;if(this.linked&&this.#a===0&&this.#w(),this.#l.length>0){s===null&&(s=this,this.#y());const u=s;u.#l.push(...this.#l.filter(c=>!u.#l.includes(c)))}s!==null&&s.#g()}#k(t,r,n){t.f^=oe;for(var a=t.first;a!==null;){var o=a.f,l=(o&(He|at))!==0,s=l&&(o&oe)!==0,u=s||(o&Ie)!==0||this.#u.has(a);if(!u&&a.fn!==null){l?a.f^=oe:(o&Nt)!==0?r.push(a):nr(a)&&((o&Ue)!==0&&this.#c.add(a),Kt(a));var c=a.first;if(c!==null){a=c;continue}}for(;a!==null;){var h=a.next;if(h!==null){a=h;break}a=a.parent}}}#x(){for(var t=this.#t;t!==null;){if(!t.is_fork){for(const[r,[,n]]of this.current)if(t.current.has(r)&&!n)return t}t=t.#t}return null}#m(t){for(const[n,a]of t.current)!this.previous.has(n)&&t.previous.has(n)&&this.previous.set(n,t.previous.get(n)),this.current.set(n,a);for(const[n,a]of t.async_deriveds){const o=this.async_deriveds.get(n);o&&a.promise.then(o.resolve)}const r=n=>{var a=n.reactions;if(a!==null)for(const s of a){var o=s.f;if((o&fe)!==0)r(s);else{var l=s;o&(Ut|Ue)&&!this.async_deriveds.has(l)&&(this.#c.delete(l),ee(l,ue),this.schedule(l))}}};for(const n of this.current.keys())r(n);this.oncommit(()=>t.discard()),t.#w(),O=this,this.#g()}#p(t){for(var r=0;r<t.length;r+=1)da(t[r],this.#d,this.#c)}capture(t,r,n=!1){t.v!==re&&!this.previous.has(t)&&this.previous.set(t,t.v),(t.f&gt)===0&&(this.current.set(t,[r,n]),Ve?.set(t,r)),this.is_fork||(t.v=r)}activate(){O=this}deactivate(){O=null,Ve=null}flush(){try{hn=!0,O=this,this.#g()}finally{ga=0,fn=null,Ht=null,Er=null,hn=!1,O=null,Ve=null,At.clear()}}discard(){for(const t of this.#n)t(this);this.#n.clear(),this.#o.clear(),this.#w()}register_created_effect(t){this.#v.push(t)}#E(){this.#w();for(let h=cn;h!==null;h=h.#r){var t=h.id<this.id,r=[];for(const[v,[d,b]]of this.current){if(h.current.has(v)){var n=h.current.get(v)[0];if(t&&d!==n)h.current.set(v,[d,b]);else continue}r.push(v)}if(t)for(const[v,d]of this.async_deriveds){const b=h.async_deriveds.get(v);b&&d.promise.then(b.resolve)}if(h.#e){var a=[...h.current.keys()].filter(v=>!this.current.has(v));if(a.length===0)t&&h.discard();else if(r.length>0){if(t)for(const v of this.#f)h.unskip_effect(v,d=>{(d.f&(Ue|Ut))!==0?h.schedule(d):h.#p([d])});h.activate();var o=new Set,l=new Map;for(var s of r)ma(s,a,o,l);l=new Map;var u=[...h.current.keys()].filter(v=>this.current.has(v)?this.current.get(v)[0]!==v.v:!0);if(u.length>0)for(const v of this.#v)(v.f&(Fe|Ie|wr))===0&&dn(v,u,l)&&((v.f&(Ut|Ue))!==0?(ee(v,ue),h.schedule(v)):h.#d.add(v));if(h.#l.length>0){h.apply();for(var c of h.#l)h.#k(c,[],[]);h.#l=[]}h.deactivate()}}}}increment(t,r){if(this.#a+=1,t){let n=this.#i.get(r)??0;this.#i.set(r,n+1)}}decrement(t,r){if(this.#a-=1,t){let n=this.#i.get(r)??0;n===1?this.#i.delete(r):this.#i.set(r,n-1)}this.#b||(this.#b=!0,lt(()=>{this.#b=!1,this.linked&&this.flush()}))}transfer_effects(t,r){for(const n of t)this.#d.add(n);for(const n of r)this.#c.add(n);t.clear(),r.clear()}oncommit(t){this.#s.add(t)}ondiscard(t){this.#n.add(t)}on_fork_commit(t){this.#o.add(t)}run_fork_commit_callbacks(){for(const t of this.#o)t(this);this.#o.clear()}settled(){return(this.#h??=Jn()).promise}static ensure(){if(O===null){const t=O=new ct;t.#y(),!hn&&!er&&lt(()=>{t.#e||t.flush()})}return O}apply(){{Ve=null;return}}schedule(t){if(fn=t,t.b?.is_pending&&(t.f&(Nt|yr|qr))!==0&&(t.f&vt)===0){t.b.defer_effect(t);return}for(var r=t;r.parent!==null;){r=r.parent;var n=r.f;if(Ht!==null&&r===A&&(N===null||(N.f&fe)===0))return;if((n&(at|He))!==0){if((n&oe)===0)return;r.f^=oe}}this.#l.push(r)}#y(){Bt===null?cn=Bt=this:(Bt.#r=this,this.#t=Bt),Bt=this}#w(){var t=this.#t,r=this.#r;t===null?cn=r:t.#r=r,r===null?Bt=t:r.#t=t,this.linked=!1}}function H(e){var t=er;er=!0;try{for(var r;;){if(ao(),O===null)return r;O.flush()}}finally{er=t}}function po(){try{Yi()}catch(e){bt(e,fn)}}let ut=null;function ba(e){var t=e.length;if(t!==0){for(var r=0;r<t;){var n=e[r++];if((n.f&(Fe|Ie))===0&&nr(n)&&(ut=new Set,Kt(n),n.deps===null&&n.first===null&&n.nodes===null&&n.teardown===null&&n.ac===null&&Ba(n),ut?.size>0)){At.clear();for(const a of ut){if((a.f&(Fe|Ie))!==0)continue;const o=[a];let l=a.parent;for(;l!==null;)ut.has(l)&&(ut.delete(l),o.push(l)),l=l.parent;for(let s=o.length-1;s>=0;s--){const u=o[s];(u.f&(Fe|Ie))===0&&Kt(u)}}ut.clear()}}ut=null}}function ma(e,t,r,n){if(!r.has(e)&&(r.add(e),e.reactions!==null))for(const a of e.reactions){const o=a.f;(o&fe)!==0?ma(a,t,r,n):(o&(Ut|Ue))!==0&&(o&ue)===0&&dn(a,t,n)&&(ee(a,ue),vn(a))}}function dn(e,t,r){const n=r.get(e);if(n!==void 0)return n;if(e.deps!==null)for(const a of e.deps){if(rt.call(t,a))return!0;if((a.f&fe)!==0&&dn(a,t,r))return r.set(a,!0),!0}return r.set(e,!1),!1}function vn(e){O.schedule(e)}function ya(e,t){if(!((e.f&He)!==0&&(e.f&oe)!==0)){(e.f&ue)!==0?t.d.push(e):(e.f&Ke)!==0&&t.m.push(e),ee(e,oe);for(var r=e.first;r!==null;)ya(r,t),r=r.next}}function wa(e){ee(e,oe);for(var t=e.first;t!==null;)wa(t),t=t.next}function go(e){let t=0,r=tr(0),n;return()=>{bn()&&(i(r),Or(()=>(t===0&&(n=ir(()=>e(()=>rr(r)))),t+=1,()=>{lt(()=>{t-=1,t===0&&(n?.(),n=void 0,rr(r))})})))}}var bo=pt|xt;function mo(e,t,r,n){new yo(e,t,r,n)}class yo{parent;is_pending=!1;transform_error;#e;#t=I?M:null;#r;#s;#n;#o=null;#a=null;#i=null;#h=null;#l=0;#v=0;#d=!1;#c=new Set;#u=new Set;#f=null;#b=go(()=>(this.#f=tr(this.#l),()=>{this.#f=null}));constructor(t,r,n,a){this.#e=t,this.#r=r,this.#s=o=>{var l=A;l.b=this,l.f|=Wr,n(o)},this.parent=A.b,this.transform_error=a??this.parent?.transform_error??(o=>o),this.#n=or(()=>{if(I){const o=this.#t;Tt();const l=o.data===ea;if(o.data.startsWith(ta)){const u=JSON.parse(o.data.slice(ta.length));this.#g(u)}else l?this.#k():this.#_()}else this.#x()},bo),I&&(this.#e=M)}#_(){try{this.#o=Je(()=>this.#s(this.#e))}catch(t){this.error(t)}}#g(t){const r=this.#r.failed;r&&(this.#i=Je(()=>{r(this.#e,()=>t,()=>()=>{})}))}#k(){const t=this.#r.pending;t&&(this.is_pending=!0,this.#a=Je(()=>t(this.#e)),lt(()=>{var r=this.#h=document.createDocumentFragment(),n=Ge();r.append(n),this.#o=this.#p(()=>Je(()=>this.#s(n))),this.#v===0&&(this.#e.before(r),this.#h=null,lr(this.#a,()=>{this.#a=null}),this.#m(O))}))}#x(){try{if(this.is_pending=this.has_pending_snippet(),this.#v=0,this.#l=0,this.#o=Je(()=>{this.#s(this.#e)}),this.#v>0){var t=this.#h=document.createDocumentFragment();Ya(this.#o,t);const r=this.#r.pending;this.#a=Je(()=>r(this.#e))}else this.#m(O)}catch(r){this.error(r)}}#m(t){this.is_pending=!1,t.transfer_effects(this.#c,this.#u)}defer_effect(t){da(t,this.#c,this.#u)}is_rendered(){return!this.is_pending&&(!this.parent||this.parent.is_rendered())}has_pending_snippet(){return!!this.#r.pending}#p(t){var r=A,n=N,a=ye;We(this.#n),Oe(this.#n),Vt(this.#n.ctx);try{return ct.ensure(),t()}catch(o){return fa(o),null}finally{We(r),Oe(n),Vt(a)}}#E(t,r){if(!this.has_pending_snippet()){this.parent&&this.parent.#E(t,r);return}this.#v+=t,this.#v===0&&(this.#m(r),this.#a&&lr(this.#a,()=>{this.#a=null}),this.#h&&(this.#e.before(this.#h),this.#h=null))}update_pending_count(t,r){this.#E(t,r),this.#l+=t,!(!this.#f||this.#d)&&(this.#d=!0,lt(()=>{this.#d=!1,this.#f&&$r(this.#f,this.#l)}))}get_effect_pending(){return this.#b(),i(this.#f)}error(t){if(!this.#r.onerror&&!this.#r.failed)throw t;O?.is_fork?(this.#o&&O.skip_effect(this.#o),this.#a&&O.skip_effect(this.#a),this.#i&&O.skip_effect(this.#i),O.on_fork_commit(()=>{this.#y(t)})):this.#y(t)}#y(t){this.#o&&(he(this.#o),this.#o=null),this.#a&&(he(this.#a),this.#a=null),this.#i&&(he(this.#i),this.#i=null),I&&(ge(this.#t),tn(),ge(rn()));var r=this.#r.onerror;let n=this.#r.failed;var a=!1,o=!1;const l=()=>{if(a){lo();return}a=!0,o&&Zi(),this.#i!==null&&lr(this.#i,()=>{this.#i=null}),this.#p(()=>{this.#x()})},s=u=>{try{o=!0,r?.(u,l),o=!1}catch(c){bt(c,this.#n&&this.#n.parent)}n&&(this.#i=this.#p(()=>{try{return Je(()=>{var c=A;c.b=this,c.f|=Wr,n(this.#e,()=>u,()=>l)})}catch(c){return bt(c,this.#n.parent),null}}))};lt(()=>{var u;try{u=this.transform_error(t)}catch(c){bt(c,this.#n&&this.#n.parent);return}u!==null&&typeof u=="object"&&typeof u.then=="function"?u.then(s,c=>bt(c,this.#n&&this.#n.parent)):s(u)})}}function _a(e,t,r,n){const a=pn;var o=e.filter(d=>!d.settled);if(r.length===0&&o.length===0){n(t.map(a));return}var l=A,s=wo(),u=o.length===1?o[0].promise:o.length>1?Promise.all(o.map(d=>d.promise)):null;function c(d){if((l.f&Fe)===0){s();try{n(d)}catch(b){bt(b,l)}Sr()}}var h=ka();if(r.length===0){u.then(()=>c(t.map(a))).finally(h);return}function v(){Promise.all(r.map(d=>_o(d))).then(d=>c([...t.map(a),...d])).catch(d=>bt(d,l)).finally(h)}u?u.then(()=>{s(),v(),Sr()}):v()}function wo(){var e=A,t=N,r=ye,n=O;return function(o=!0){We(e),Oe(t),Vt(r),o&&(e.f&Fe)===0&&(n?.activate(),n?.apply())}}function Sr(e=!0){We(null),Oe(null),Vt(null),e&&O?.deactivate()}function ka(){var e=A,t=e.b,r=O,n=t.is_rendered();return t.update_pending_count(1,r),r.increment(n,e),()=>{t.update_pending_count(-1,r),r.decrement(n,e)}}function pn(e){var t=fe|ue;return A!==null&&(A.f|=xt),{ctx:ye,deps:null,effects:null,equals:Xn,f:t,fn:e,reactions:null,rv:0,v:re,wv:0,parent:A,ac:null}}const Cr=Symbol("obsolete");function _o(e,t,r){let n=A;n===null&&zi();var a=void 0,o=tr(re),l=!N,s=new Set;return Lo(()=>{var u=A,c=Jn();a=c.promise;try{Promise.resolve(e()).then(c.resolve,b=>{b!==kr&&c.reject(b)}).finally(Sr)}catch(b){c.reject(b),Sr()}var h=O;if(l){if((u.f&vt)!==0)var v=ka();if(n.b.is_rendered())h.async_deriveds.get(u)?.reject(Cr);else for(const b of s.values())b.reject(Cr);s.add(c),h.async_deriveds.set(u,c)}const d=(b,g=void 0)=>{v?.(),s.delete(c),g!==Cr&&(h.activate(),g?(o.f|=gt,$r(o,g)):((o.f&gt)!==0&&(o.f^=gt),$r(o,b)),h.deactivate())};c.promise.then(d,b=>d(null,b||"unknown"))}),Ir(()=>{for(const u of s)u.reject(Cr)}),new Promise(u=>{function c(h){function v(){h===a?u(o):c(a)}h.then(v,v)}c(a)})}function be(e){const t=pn(e);return Ia(t),t}function ko(e){var t=e.effects;if(t!==null){e.effects=null;for(var r=0;r<t.length;r+=1)he(t[r])}}function gn(e){var t,r=A,n=e.parent;if(!ft&&n!==null&&e.v!==re&&(n.f&(Fe|Ie))!==0)return io(),e.v;We(n);try{e.f&=~Et,ko(e),t=Da(e)}finally{We(r)}return t}function xa(e){var t=gn(e);if(!e.equals(t)&&(e.wv=Pa(),(!O?.is_fork||e.deps===null)&&(O!==null?(O.capture(e,t,!0),un?.capture(e,t,!0)):e.v=t,e.deps===null))){ee(e,oe);return}ft||(Ve!==null?(bn()||O?.is_fork)&&Ve.set(e,t):ln(e))}function xo(e){if(e.effects!==null)for(const t of e.effects)(t.teardown||t.ac)&&(t.teardown?.(),t.ac?.abort(kr),t.fn!==null&&(t.teardown=dt),t.ac=null,ar(t,0),yn(t))}function Ea(e){if(e.effects!==null)for(const t of e.effects)t.teardown&&t.fn!==null&&Kt(t)}let Tr=new Set;const At=new Map;let Sa=!1;function tr(e,t){var r={f:0,v:e,reactions:null,equals:Xn,rv:0,wv:0};return r}function L(e,t){const r=tr(e);return Ia(r),r}function Ca(e,t=!1,r=!0){const n=tr(e);return t||(n.equals=Vi),n}function w(e,t,r=!1){N!==null&&(!je||(N.f&wr)!==0)&&aa()&&(N.f&(fe|Ue|Ut|wr))!==0&&(Le===null||!rt.call(Le,e))&&Ji();let n=r?st(t):t;return $r(e,n,Er)}function $r(e,t,r=null){if(!e.equals(t)){At.set(e,ft?t:e.v);var n=ct.ensure();if(n.capture(e,t),(e.f&fe)!==0){const a=e;(e.f&ue)!==0&&gn(a),Ve===null&&ln(a)}e.wv=Pa(),Ta(e,ue,r),A!==null&&(A.f&oe)!==0&&(A.f&(He|at))===0&&(Pe===null?To([e]):Pe.push(e)),!n.is_fork&&Tr.size>0&&!Sa&&Eo()}return t}function Eo(){Sa=!1;for(const e of Tr){(e.f&oe)!==0&&ee(e,Ke);let t;try{t=nr(e)}catch{t=!0}t&&Kt(e)}Tr.clear()}function rr(e){w(e,e.v+1)}function Ta(e,t,r){var n=e.reactions;if(n!==null)for(var a=n.length,o=0;o<a;o++){var l=n[o],s=l.f,u=(s&ue)===0;if(u&&ee(l,t),(s&wr)!==0)Tr.add(l);else if((s&fe)!==0){var c=l;Ve?.delete(c),(s&Et)===0&&(s&Re&&(A===null||(A.f&_r)===0)&&(l.f|=Et),Ta(c,Ke,r))}else if(u){var h=l;(s&Ue)!==0&&ut!==null&&ut.add(h),r!==null?r.push(h):vn(h)}}}function So(e,t){if(t){const r=document.body;e.autofocus=!0,lt(()=>{document.activeElement===r&&e.focus()})}}let $a=!1;function Aa(){$a||($a=!0,document.addEventListener("reset",e=>{Promise.resolve().then(()=>{if(!e.defaultPrevented)for(const t of e.target.elements)t[qt]?.()})},{capture:!0}))}function Ar(e){var t=N,r=A;Oe(null),We(null);try{return e()}finally{Oe(t),We(r)}}function Co(e,t,r,n=r){e.addEventListener(t,()=>Ar(r));const a=e[qt];a?e[qt]=()=>{a(),n(!0)}:e[qt]=()=>n(!0),Aa()}let Rr=!1,ft=!1;function Ra(e){ft=e}let N=null,je=!1;function Oe(e){N=e}let A=null;function We(e){A=e}let Le=null;function Ia(e){N!==null&&(Le===null?Le=[e]:Le.push(e))}let we=null,Ee=0,Pe=null;function To(e){Pe=e}let Oa=1,Rt=0,It=Rt;function La(e){It=e}function Pa(){return++Oa}function nr(e){var t=e.f;if((t&ue)!==0)return!0;if(t&fe&&(e.f&=~Et),(t&Ke)!==0){for(var r=e.deps,n=r.length,a=0;a<n;a++){var o=r[a];if(nr(o)&&xa(o),o.wv>e.wv)return!0}(t&Re)!==0&&Ve===null&&ee(e,oe)}return!1}function Ma(e,t,r=!0){var n=e.reactions;if(n!==null&&!(Le!==null&&rt.call(Le,e)))for(var a=0;a<n.length;a++){var o=n[a];(o.f&fe)!==0?Ma(o,t,!1):t===o&&(r?ee(o,ue):(o.f&oe)!==0&&ee(o,Ke),vn(o))}}function Da(e){var t=we,r=Ee,n=Pe,a=N,o=Le,l=ye,s=je,u=It,c=e.f;we=null,Ee=0,Pe=null,N=(c&(He|at))===0?e:null,Le=null,Vt(e.ctx),je=!1,It=++Rt,e.ac!==null&&(Ar(()=>{e.ac.abort(kr)}),e.ac=null);try{e.f|=_r;var h=e.fn,v=h();e.f|=vt;var d=e.deps,b=O?.is_fork;if(we!==null){var g;if(b||ar(e,Ee),d!==null&&Ee>0)for(d.length=Ee+we.length,g=0;g<we.length;g++)d[Ee+g]=we[g];else e.deps=d=we;if(bn()&&(e.f&Re)!==0)for(g=Ee;g<d.length;g++)(d[g].reactions??=[]).push(e)}else!b&&d!==null&&Ee<d.length&&(ar(e,Ee),d.length=Ee);if(aa()&&Pe!==null&&!je&&d!==null&&(e.f&(fe|Ke|ue))===0)for(g=0;g<Pe.length;g++)Ma(Pe[g],e);if(a!==null&&a!==e){if(Rt++,a.deps!==null)for(let x=0;x<r;x+=1)a.deps[x].rv=Rt;if(t!==null)for(const x of t)x.rv=Rt;Pe!==null&&(n===null?n=Pe:n.push(...Pe))}return(e.f&gt)!==0&&(e.f^=gt),v}catch(x){return fa(x)}finally{e.f^=_r,we=t,Ee=r,Pe=n,N=a,Le=o,Vt(l),je=s,It=u}}function $o(e,t){let r=t.reactions;if(r!==null){var n=br.call(r,e);if(n!==-1){var a=r.length-1;a===0?r=t.reactions=null:(r[n]=r[a],r.pop())}}if(r===null&&(t.f&fe)!==0&&(we===null||!rt.call(we,t))){var o=t;(o.f&Re)!==0&&(o.f^=Re,o.f&=~Et),o.v!==re&&ln(o),xo(o),ar(o,0)}}function ar(e,t){var r=e.deps;if(r!==null)for(var n=t;n<r.length;n++)$o(e,r[n])}function Kt(e){var t=e.f;if((t&Fe)===0){ee(e,oe);var r=A,n=Rr;A=e,Rr=!0;try{(t&(Ue|qr))!==0?Po(e):yn(e),ja(e);var a=Da(e);e.teardown=typeof a=="function"?a:null,e.wv=Oa;var o;Kr&&Xi&&(e.f&ue)!==0&&e.deps}finally{Rr=n,A=r}}}async function Ot(){await Promise.resolve(),H()}function i(e){var t=e.f,r=(t&fe)!==0;if(N!==null&&!je){var n=A!==null&&(A.f&Fe)!==0;if(!n&&(Le===null||!rt.call(Le,e))){var a=N.deps;if((N.f&_r)!==0)e.rv<Rt&&(e.rv=Rt,we===null&&a!==null&&a[Ee]===e?Ee++:we===null?we=[e]:we.push(e));else{(N.deps??=[]).push(e);var o=e.reactions;o===null?e.reactions=[N]:rt.call(o,N)||o.push(N)}}}if(ft&&At.has(e))return At.get(e);if(r){var l=e;if(ft){var s=l.v;return((l.f&oe)===0&&l.reactions!==null||Ua(l))&&(s=gn(l)),At.set(l,s),s}var u=(l.f&Re)===0&&!je&&N!==null&&(Rr||(N.f&Re)!==0),c=(l.f&vt)===0;nr(l)&&(u&&(l.f|=Re),xa(l)),u&&!c&&(Ea(l),Na(l))}if(Ve?.has(e))return Ve.get(e);if((e.f&gt)!==0)throw e.v;return e.v}function Na(e){if(e.f|=Re,e.deps!==null)for(const t of e.deps)(t.reactions??=[]).push(e),(t.f&fe)!==0&&(t.f&Re)===0&&(Ea(t),Na(t))}function Ua(e){if(e.v===re)return!0;if(e.deps===null)return!1;for(const t of e.deps)if(At.has(t)||(t.f&fe)!==0&&Ua(t))return!0;return!1}function ir(e){var t=je;try{return je=!0,e()}finally{je=t}}function Ao(e){A===null&&(N===null&&Ki(),Hi()),ft&&Bi()}function Ro(e,t){var r=t.last;r===null?t.last=t.first=e:(r.next=e,e.prev=r,t.last=e)}function ze(e,t){var r=A;r!==null&&(r.f&Ie)!==0&&(e|=Ie);var n={ctx:ye,deps:null,nodes:null,f:e|ue|Re,first:null,fn:t,last:null,next:null,parent:r,b:r&&r.b,prev:null,teardown:null,wv:0,ac:null};O?.register_created_effect(n);var a=n;if((e&Nt)!==0)Ht!==null?Ht.push(n):ct.ensure().schedule(n);else if(t!==null){try{Kt(n)}catch(l){throw he(n),l}a.deps===null&&a.teardown===null&&a.nodes===null&&a.first===a.last&&(a.f&xt)===0&&(a=a.first,(e&Ue)!==0&&(e&pt)!==0&&a!==null&&(a.f|=pt))}if(a!==null&&(a.parent=r,r!==null&&Ro(a,r),N!==null&&(N.f&fe)!==0&&(e&at)===0)){var o=N;(o.effects??=[]).push(a)}return n}function bn(){return N!==null&&!je}function Ir(e){const t=ze(yr,null);return ee(t,oe),t.teardown=e,t}function Se(e){Ao();var t=A.f,r=!N&&(t&He)!==0&&(t&vt)===0;if(r){var n=ye;(n.e??=[]).push(e)}else return Fa(e)}function Fa(e){return ze(Nt|Ni,e)}function Io(e){ct.ensure();const t=ze(at|xt,e);return()=>{he(t)}}function Oo(e){ct.ensure();const t=ze(at|xt,e);return(r={})=>new Promise(n=>{r.outro?lr(t,()=>{he(t),n(void 0)}):(he(t),n(void 0))})}function mn(e){return ze(Nt,e)}function Lo(e){return ze(Ut|xt,e)}function Or(e,t=0){return ze(yr|t,e)}function ve(e,t=[],r=[],n=[]){_a(n,t,r,a=>{ze(yr,()=>e(...a.map(i)))})}function or(e,t=0){var r=ze(Ue|t,e);return r}function Va(e,t=0){var r=ze(qr|t,e);return r}function Je(e){return ze(He|xt,e)}function ja(e){var t=e.teardown;if(t!==null){const r=ft,n=N;Ra(!0),Oe(null);try{t.call(null)}finally{Ra(r),Oe(n)}}}function yn(e,t=!1){var r=e.first;for(e.first=e.last=null;r!==null;){const a=r.ac;a!==null&&Ar(()=>{a.abort(kr)});var n=r.next;(r.f&at)!==0?r.parent=null:he(r,t),r=n}}function Po(e){for(var t=e.first;t!==null;){var r=t.next;(t.f&He)===0&&he(t),t=r}}function he(e,t=!0){var r=!1;(t||(e.f&Di)!==0)&&e.nodes!==null&&e.nodes.end!==null&&(za(e.nodes.start,e.nodes.end),r=!0),ee(e,Jr),yn(e,t&&!r),ar(e,0);var n=e.nodes&&e.nodes.t;if(n!==null)for(const o of n)o.stop();ja(e),e.f^=Jr,e.f|=Fe;var a=e.parent;a!==null&&a.first!==null&&Ba(e),e.next=e.prev=e.teardown=e.ctx=e.deps=e.fn=e.nodes=e.ac=e.b=null}function za(e,t){for(;e!==null;){var r=e===t?null:qe(e);e.remove(),e=r}}function Ba(e){var t=e.parent,r=e.prev,n=e.next;r!==null&&(r.next=n),n!==null&&(n.prev=r),t!==null&&(t.first===e&&(t.first=n),t.last===e&&(t.last=r))}function lr(e,t,r=!0){var n=[];Ha(e,n,!0);var a=()=>{r&&he(e),t&&t()},o=n.length;if(o>0){var l=()=>--o||a();for(var s of n)s.out(l)}else a()}function Ha(e,t,r){if((e.f&Ie)===0){e.f^=Ie;var n=e.nodes&&e.nodes.t;if(n!==null)for(const s of n)(s.is_global||r)&&t.push(s);for(var a=e.first;a!==null;){var o=a.next;if((a.f&at)===0){var l=(a.f&pt)!==0||(a.f&He)!==0&&(e.f&Ue)!==0;Ha(a,t,l?r:!1)}a=o}}}function Mo(e){Ka(e,!0)}function Ka(e,t){if((e.f&Ie)!==0){e.f^=Ie,(e.f&oe)===0&&(ee(e,ue),ct.ensure().schedule(e));for(var r=e.first;r!==null;){var n=r.next,a=(r.f&pt)!==0||(r.f&He)!==0;Ka(r,a?t:!1),r=n}var o=e.nodes&&e.nodes.t;if(o!==null)for(const l of o)(l.is_global||t)&&l.in()}}function Ya(e,t){if(e.nodes)for(var r=e.nodes.start,n=e.nodes.end;r!==null;){var a=r===n?null:qe(r);t.append(r),r=a}}function Ga(e){const t={get:r=>Qt(t.store)[r],set:(r,n)=>{typeof r=="string"?Object.assign(Qt(t.store),{[r]:n}):Object.assign(Qt(t.store),r),t.store.set(Qt(t.store))},store:fo(e)};return t}globalThis.$altcha=globalThis.$altcha||{algorithms:new Map,defaults:Ga({}),i18n:Ga({}),instances:new Set,plugins:new Set};const Do={ariaLinkLabel:"Altcha (official website)",cancel:"Cancel",enterCode:"Enter code",enterCodeAria:"Enter code you hear. Press Space to play audio.",enterCodeFromImage:"To proceed, please enter the code from the image below.",error:"Verification failed. Try again later.",expired:"Verification expired. Try again.",footer:'Protected by <a href="https://altcha.org/" tabindex="-1" target="_blank" aria-label="Altcha (official website)">ALTCHA</a>',getAudioChallenge:"Get an audio challenge",label:"I'm not a robot",loading:"Loading...",reload:"Reload",verify:"Verify",verificationRequired:"Verification required!",verified:"Verified",verifying:"Verifying...",waitAlert:"Verifying... please wait."};"$altcha"in globalThis&&globalThis.$altcha.i18n.set("en",Do);const No="5";typeof window<"u"&&((window.__svelte??={}).v??=new Set).add(No);const sr=Symbol("events"),qa=new Set,wn=new Set;function Wa(e,t,r,n={}){function a(o){if(n.capture||_n.call(t,o),!o.cancelBubble)return Ar(()=>r?.call(this,o))}return e.startsWith("pointer")||e.startsWith("touch")||e==="wheel"?lt(()=>{t.addEventListener(e,a,n)}):t.addEventListener(e,a,n),a}function le(e,t,r,n,a){var o={capture:n,passive:a},l=Wa(e,t,r,o);(t===document.body||t===window||t===document||t instanceof HTMLMediaElement)&&Ir(()=>{t.removeEventListener(e,l,o)})}function Lr(e,t,r){(t[sr]??={})[e]=r}function Pr(e){for(var t=0;t<e.length;t++)qa.add(e[t]);for(var r of wn)r(e)}let Ja=null;function _n(e){var t=this,r=t.ownerDocument,n=e.type,a=e.composedPath?.()||[],o=a[0]||e.target;Ja=e;var l=0,s=Ja===e&&e[sr];if(s){var u=a.indexOf(s);if(u!==-1&&(t===document||t===window)){e[sr]=t;return}var c=a.indexOf(t);if(c===-1)return;u<=c&&(l=u)}if(o=a[l]||e.target,o!==t){ht(e,"currentTarget",{configurable:!0,get(){return o||r}});var h=N,v=A;Oe(null),We(null);try{for(var d,b=[];o!==null;){var g=o.assignedSlot||o.parentNode||o.host||null;try{var x=o[sr]?.[n];x!=null&&(!o.disabled||e.target===o)&&x.call(o,e)}catch($){d?b.push($):d=$}if(e.cancelBubble||g===t||g===null)break;o=g}if(d){for(let $ of b)queueMicrotask(()=>{throw $});throw d}}finally{e[sr]=t,delete e.currentTarget,Oe(h),We(v)}}}const Uo=globalThis?.window?.trustedTypes&&globalThis.window.trustedTypes.createPolicy("svelte-trusted-html",{createHTML:e=>e});function Fo(e){return Uo?.createHTML(e)??e}function Za(e){var t=on("template");return t.innerHTML=Fo(e.replaceAll("<!>","<!---->")),t.content}function Ce(e,t){var r=A;r.nodes===null&&(r.nodes={start:e,end:t,a:null,t:null})}function J(e,t){var r=(t&Qi)!==0,n=(t&eo)!==0,a,o=!e.startsWith("<!>");return()=>{if(I)return Ce(M,null),M;a===void 0&&(a=Za(o?e:"<!>"+e),r||(a=xe(a)));var l=n||sa?document.importNode(a,!0):a.cloneNode(!0);if(r){var s=xe(l),u=l.lastChild;Ce(s,u)}else Ce(l,l);return l}}function Vo(e,t,r="svg"){var n=!e.startsWith("<!>"),a=`<${r}>${n?e:"<!>"+e}</${r}>`,o;return()=>{if(I)return Ce(M,null),M;if(!o){var l=Za(a),s=xe(l);o=xe(s)}var u=o.cloneNode(!0);return Ce(u,u),u}}function kn(e,t){return Vo(e,t,"svg")}function Mr(e=""){if(!I){var t=Ge(e+"");return Ce(t,t),t}var r=M;return r.nodeType!==Jt?(r.before(r=Ge()),ge(r)):xr(r),Ce(r,r),r}function Xa(){if(I)return Ce(M,null),M;var e=document.createDocumentFragment(),t=document.createComment(""),r=Ge();return e.append(t,r),Ce(t,r),e}function D(e,t){if(I){var r=A;((r.f&vt)===0||r.nodes.end===null)&&(r.nodes.end=M),Tt();return}e!==null&&e.before(t)}function jo(e){return e.endsWith("capture")&&e!=="gotpointercapture"&&e!=="lostpointercapture"}const zo=["beforeinput","click","change","dblclick","contextmenu","focusin","focusout","input","keydown","keyup","mousedown","mousemove","mouseout","mouseover","mouseup","pointerdown","pointermove","pointerout","pointerover","pointerup","touchend","touchmove","touchstart"];function Bo(e){return zo.includes(e)}const Ho={formnovalidate:"formNoValidate",ismap:"isMap",nomodule:"noModule",playsinline:"playsInline",readonly:"readOnly",defaultvalue:"defaultValue",defaultchecked:"defaultChecked",srcobject:"srcObject",novalidate:"noValidate",allowfullscreen:"allowFullscreen",disablepictureinpicture:"disablePictureInPicture",disableremoteplayback:"disableRemotePlayback"};function Ko(e){return e=e.toLowerCase(),Ho[e]??e}const Yo=["touchstart","touchmove"];function Go(e){return Yo.includes(e)}function Ze(e,t){var r=t==null?"":typeof t=="object"?`${t}`:t;r!==(e[Qr]??=e.nodeValue)&&(e[Qr]=r,e.nodeValue=`${r}`)}function Qa(e,t){return ei(e,t)}function qo(e,t){an(),t.intro=t.intro??!1;const r=t.target,n=I,a=M;try{for(var o=xe(r);o&&(o.nodeType!==Zt||o.data!==en);)o=qe(o);if(!o)throw St;Ye(!0),ge(o);const l=ei(e,{...t,anchor:o});return Ye(!1),l}catch(l){if(l instanceof Error&&l.message.split(`
`).some(s=>s.startsWith("https://svelte.dev/e/")))throw l;return l!==St&&console.warn("Failed to hydrate: ",l),t.recover===!1&&Gi(),an(),co(r),Ye(!1),Qa(e,t)}finally{Ye(n),ge(a)}}const Dr=new Map;function ei(e,{target:t,anchor:r,props:n={},events:a,context:o,intro:l=!0,transformError:s}){an();var u=void 0,c=Oo(()=>{var h=r??t.appendChild(Ge());mo(h,{pending:()=>{}},b=>{it({});var g=ye;if(o&&(g.c=o),a&&(n.$$events=a),I&&Ce(b,null),u=e(b,n)||{},I&&(A.nodes.end=M,M===null||M.nodeType!==Zt||M.data!==ra))throw Xt(),St;ot()},s);var v=new Set,d=b=>{for(var g=0;g<b.length;g++){var x=b[g];if(!v.has(x)){v.add(x);var $=Go(x);for(const ne of[t,document]){var P=Dr.get(ne);P===void 0&&(P=new Map,Dr.set(ne,P));var ce=P.get(x);ce===void 0?(ne.addEventListener(x,_n,{passive:$}),P.set(x,1)):P.set(x,ce+1)}}}};return d(Yr(qa)),wn.add(d),()=>{for(var b of v)for(const $ of[t,document]){var g=Dr.get($),x=g.get(b);--x==0?($.removeEventListener(b,_n),g.delete(b),g.size===0&&Dr.delete($)):g.set(b,x)}wn.delete(d),h!==r&&h.parentNode?.removeChild(h)}});return xn.set(u,c),u}let xn=new WeakMap;function Wo(e,t){const r=xn.get(e);return r?(xn.delete(e),r(t)):Promise.resolve()}class Nr{anchor;#e=new Map;#t=new Map;#r=new Map;#s=new Set;#n=!0;constructor(t,r=!0){this.anchor=t,this.#n=r}#o=t=>{if(this.#e.has(t)){var r=this.#e.get(t),n=this.#t.get(r);if(n)Mo(n),this.#s.delete(r);else{var a=this.#r.get(r);a&&(this.#t.set(r,a.effect),this.#r.delete(r),a.fragment.lastChild.remove(),this.anchor.before(a.fragment),n=a.effect)}for(const[o,l]of this.#e){if(this.#e.delete(o),o===t)break;const s=this.#r.get(l);s&&(he(s.effect),this.#r.delete(l))}for(const[o,l]of this.#t){if(o===r||this.#s.has(o))continue;const s=()=>{if(Array.from(this.#e.values()).includes(o)){var c=document.createDocumentFragment();Ya(l,c),c.append(Ge()),this.#r.set(o,{effect:l,fragment:c})}else he(l);this.#s.delete(o),this.#t.delete(o)};this.#n||!n?(this.#s.add(o),lr(l,s,!1)):s()}}};#a=t=>{this.#e.delete(t);const r=Array.from(this.#e.values());for(const[n,a]of this.#r)r.includes(n)||(he(a.effect),this.#r.delete(n))};ensure(t,r){var n=O;r&&!this.#t.has(t)&&!this.#r.has(t)&&this.#t.set(t,Je(()=>r(this.anchor))),this.#e.set(n,t),I&&(this.anchor=M),this.#o(n)}}function Jo(e,t,...r){var n=new Nr(e);or(()=>{const a=t()??null;n.ensure(a,a&&(o=>a(o,...r)))},pt)}function En(e){ye===null&&ji(),Se(()=>{const t=ir(e);if(typeof t=="function")return t})}function se(e,t,r=!1){var n;I&&(n=M,Tt());var a=new Nr(e),o=r?pt:0;function l(s,u){if(I){var c=oa(n);if(s!==parseInt(c.substring(1))){var h=rn();ge(h),a.anchor=h,Ye(!1),a.ensure(s,u),Ye(!0);return}}a.ensure(s,u)}or(()=>{var s=!1;t((u,c=0)=>{s=!0,l(c,u)}),s||l(-1,null)},o)}const Zo=Symbol("NaN");function Xo(e,t,r){I&&Tt();var n=new Nr(e);or(()=>{var a=t();a!==a&&(a=Zo),n.ensure(a,r)})}function ti(e,t,r=!1,n=!1,a=!1,o=!1){var l=e,s="";if(r){var u=e;I&&(l=ge(xe(u)))}ve(()=>{var c=A;if(s===(s=t()??"")){I&&Tt();return}if(r&&!I){c.nodes=null,u.innerHTML=s,s!==""&&Ce(xe(u),u.lastChild);return}if(c.nodes!==null&&(za(c.nodes.start,c.nodes.end),c.nodes=null),s!==""){if(I){M.data;for(var h=Tt(),v=h;h!==null&&(h.nodeType!==Zt||h.data!=="");)v=h,h=qe(h);if(h===null)throw Xt(),St;Ce(M,v),l=ge(h);return}var d=n?to:a?ro:void 0,b=on(n?"svg":a?"math":"template",d);b.innerHTML=s;var g=n||a?b:b.content;if(Ce(xe(g),g.lastChild),n||a)for(;xe(g);)l.before(xe(g));else l.before(g)}})}function Qo(e,t,r){var n;I&&(n=M,Tt());var a=new Nr(e);or(()=>{var o=t()??null;if(I){var l=oa(n),s=l===en,u=o!==null;if(s!==u){var c=rn();ge(c),a.anchor=c,Ye(!1),a.ensure(o,o&&(h=>r(h,o))),Ye(!0);return}}a.ensure(o,o&&(h=>r(h,o)))},pt)}function el(e,t){var r=void 0,n;Va(()=>{r!==(r=t())&&(n&&(he(n),n=null),r&&(n=Je(()=>{mn(()=>r(e))})))})}function ri(e){var t,r,n="";if(typeof e=="string"||typeof e=="number")n+=e;else if(typeof e=="object")if(Array.isArray(e)){var a=e.length;for(t=0;t<a;t++)e[t]&&(r=ri(e[t]))&&(n&&(n+=" "),n+=r)}else for(r in e)e[r]&&(n&&(n+=" "),n+=r);return n}function tl(){for(var e,t,r=0,n="",a=arguments.length;r<a;r++)(e=arguments[r])&&(t=ri(e))&&(n&&(n+=" "),n+=t);return n}function rl(e){return typeof e=="object"?tl(e):e??""}const ni=[...` 	
\r\f \v\uFEFF`];function nl(e,t,r){var n=e==null?"":""+e;if(r){for(var a of Object.keys(r))if(r[a])n=n?n+" "+a:a;else if(n.length)for(var o=a.length,l=0;(l=n.indexOf(a,l))>=0;){var s=l+o;(l===0||ni.includes(n[l-1]))&&(s===n.length||ni.includes(n[s]))?n=(l===0?"":n.substring(0,l))+n.substring(s+1):l=s}}return n===""?null:n}function ai(e,t=!1){var r=t?" !important;":";",n="";for(var a of Object.keys(e)){var o=e[a];o!=null&&o!==""&&(n+=" "+a+": "+o+r)}return n}function Sn(e){return e[0]!=="-"||e[1]!=="-"?e.toLowerCase():e}function al(e,t){if(t){var r="",n,a;if(Array.isArray(t)?(n=t[0],a=t[1]):n=t,e){e=String(e).replaceAll(/\s*\/\*.*?\*\/\s*/g,"").trim();var o=!1,l=0,s=!1,u=[];n&&u.push(...Object.keys(n).map(Sn)),a&&u.push(...Object.keys(a).map(Sn));var c=0,h=-1;const x=e.length;for(var v=0;v<x;v++){var d=e[v];if(s?d==="/"&&e[v-1]==="*"&&(s=!1):o?o===d&&(o=!1):d==="/"&&e[v+1]==="*"?s=!0:d==='"'||d==="'"?o=d:d==="("?l++:d===")"&&l--,!s&&o===!1&&l===0){if(d===":"&&h===-1)h=v;else if(d===";"||v===x-1){if(h!==-1){var b=Sn(e.substring(c,h).trim());if(!u.includes(b)){d!==";"&&v++;var g=e.substring(c,v).trim();r+=" "+g+";"}}c=v+1,h=-1}}}}return n&&(r+=ai(n)),a&&(r+=ai(a,!0)),r=r.trim(),r===""?null:r}return e==null?null:String(e)}function il(e,t,r,n,a,o){var l=e[Zr];if(I||l!==r||l===void 0){var s=nl(r,n,o);(!I||s!==e.getAttribute("class"))&&(s==null?e.removeAttribute("class"):t?e.className=s:e.setAttribute("class",s)),e[Zr]=r}else if(o&&a!==o)for(var u in o){var c=!!o[u];(a==null||c!==!!a[u])&&e.classList.toggle(u,c)}return o}function Cn(e,t={},r,n){for(var a in r){var o=r[a];t[a]!==o&&(r[a]==null?e.style.removeProperty(a):e.style.setProperty(a,o,n))}}function ol(e,t,r,n){var a=e[Xr];if(I||a!==t){var o=al(t,n);(!I||o!==e.getAttribute("style"))&&(o==null?e.removeAttribute("style"):e.style.cssText=o),e[Xr]=t}else n&&(Array.isArray(n)?(Cn(e,r?.[0],n[0]),Cn(e,r?.[1],n[1],"important")):Cn(e,r,n));return n}function Tn(e,t,r=!1){if(e.multiple){if(t==null)return;if(!gr(t))return oo();for(var n of e.options)n.selected=t.includes(ii(n));return}for(n of e.options){var a=ii(n);if(so(a,t)){n.selected=!0;return}}(!r||t!==void 0)&&(e.selectedIndex=-1)}function ll(e){var t=new MutationObserver(()=>{Tn(e,e.__value)});t.observe(e,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["value"]}),Ir(()=>{t.disconnect()})}function ii(e){return"__value"in e?e.__value:e.value}const cr=Symbol("class"),ur=Symbol("style"),oi=Symbol("is custom element"),li=Symbol("is html"),sl=Wt?"link":"LINK",cl=Wt?"input":"INPUT",ul=Wt?"option":"OPTION",fl=Wt?"select":"SELECT",hl=Wt?"progress":"PROGRESS";function $n(e){if(I){var t=!1,r=()=>{if(!t){if(t=!0,e.hasAttribute("value")){var n=e.value;j(e,"value",null),e.value=n}if(e.hasAttribute("checked")){var a=e.checked;j(e,"checked",null),e.checked=a}}};e[qt]=r,lt(r),Aa()}}function dl(e,t){var r=An(e);r.value===(r.value=t??void 0)||e.value===t&&(t!==0||e.nodeName!==hl)||(e.value=t??"")}function vl(e,t){t?e.hasAttribute("selected")||e.setAttribute("selected",""):e.removeAttribute("selected")}function j(e,t,r,n){var a=An(e);I&&(a[t]=e.getAttribute(t),t==="src"||t==="srcset"||t==="href"&&e.nodeName===sl)||a[t]!==(a[t]=r)&&(t==="loading"&&(e[Fi]=r),r==null?e.removeAttribute(t):typeof r!="string"&&ci(e).includes(t)?e[t]=r:e.setAttribute(t,r))}function pl(e,t,r,n,a=!1,o=!1){if(I&&a&&e.nodeName===cl){var l=e,s=l.type==="checkbox"?"defaultChecked":"defaultValue";s in r||$n(l)}var u=An(e),c=u[oi],h=!u[li];let v=I&&c;v&&Ye(!1);var d=t||{},b=e.nodeName===ul;for(var g in t)g in r||(r[g]=null);r.class?r.class=rl(r.class):r[cr]&&(r.class=null),r[ur]&&(r.style??=null);var x=ci(e);for(const F in r){let S=r[F];if(b&&F==="value"&&S==null){e.value=e.__value="",d[F]=S;continue}if(F==="class"){var $=e.namespaceURI==="http://www.w3.org/1999/xhtml";il(e,$,S,n,t?.[cr],r[cr]),d[F]=S,d[cr]=r[cr];continue}if(F==="style"){ol(e,S,t?.[ur],r[ur]),d[F]=S,d[ur]=r[ur];continue}var P=d[F];if(!(S===P&&!(S===void 0&&e.hasAttribute(F)))){d[F]=S;var ce=F[0]+F[1];if(ce!=="$$")if(ce==="on"){const G={},me="$$"+F;let R=F.slice(2);var ne=Bo(R);if(jo(R)&&(R=R.slice(0,-7),G.capture=!0),!ne&&P){if(S!=null)continue;e.removeEventListener(R,d[me],G),d[me]=null}if(ne)Lr(R,e,S),Pr([R]);else if(S!=null){let ae=function(Xe){d[F].call(this,Xe)};d[me]=Wa(R,e,ae,G)}}else if(F==="style")j(e,F,S);else if(F==="autofocus")So(e,!!S);else if(!c&&(F==="__value"||F==="value"&&S!=null))e.value=e.__value=S;else if(F==="selected"&&b)vl(e,S);else{var U=F;h||(U=Ko(U));var pe=U==="defaultValue"||U==="defaultChecked";if(S==null&&!c&&!pe)if(u[F]=null,U==="value"||U==="checked"){let G=e;const me=t===void 0;if(U==="value"){let R=G.defaultValue;G.removeAttribute(U),G.defaultValue=R,G.value=G.__value=me?R:null}else{let R=G.defaultChecked;G.removeAttribute(U),G.defaultChecked=R,G.checked=me?R:!1}}else e.removeAttribute(F);else pe||x.includes(U)&&(c||typeof S!="string")?(e[U]=S,U in u&&(u[U]=re)):typeof S!="function"&&j(e,U,S)}}}return v&&Ye(!0),d}function Ur(e,t,r=[],n=[],a=[],o,l=!1,s=!1){_a(a,r,n,u=>{var c=void 0,h={},v=e.nodeName===fl,d=!1;if(Va(()=>{var g=t(...u.map(i)),x=pl(e,c,g,o,l,s);d&&v&&"value"in g&&Tn(e,g.value);for(let P of Object.getOwnPropertySymbols(h))g[P]||he(h[P]);for(let P of Object.getOwnPropertySymbols(g)){var $=g[P];P.description===no&&(!c||$!==c[P])&&(h[P]&&he(h[P]),h[P]=Je(()=>el(e,()=>$))),x[P]=$}c=x}),v){var b=e;mn(()=>{Tn(b,c.value,!0),ll(b)})}d=!0})}function An(e){return e[Zn]??={[oi]:e.nodeName.includes("-"),[li]:e.namespaceURI===na}}var si=new Map;function ci(e){var t=e.getAttribute("is")||e.nodeName,r=si.get(t);if(r)return r;si.set(t,r=[]);for(var n,a=e,o=Element.prototype;o!==a;){n=Dt(a);for(var l in n)n[l].set&&l!=="innerHTML"&&l!=="textContent"&&l!=="innerText"&&r.push(l);a=kt(a)}return r}function gl(e,t,r=t){var n=new WeakSet;Co(e,"input",async a=>{var o=a?e.defaultValue:e.value;if(o=Rn(e)?In(o):o,r(o),O!==null&&n.add(O),await Ot(),o!==(o=t())){var l=e.selectionStart,s=e.selectionEnd,u=e.value.length;if(e.value=o??"",s!==null){var c=e.value.length;l===s&&s===u&&c>u?(e.selectionStart=c,e.selectionEnd=c):(e.selectionStart=l,e.selectionEnd=Math.min(s,c))}}}),(I&&e.defaultValue!==e.value||ir(t)==null&&e.value)&&(r(Rn(e)?In(e.value):e.value),O!==null&&n.add(O)),Or(()=>{var a=t();if(e===document.activeElement){var o=O;if(n.has(o))return}Rn(e)&&a===In(e.value)||e.type==="date"&&!a&&!e.value||a!==e.value&&(e.value=a??"")})}function Rn(e){var t=e.type;return t==="number"||t==="range"}function In(e){return e===""?null:+e}function On(e,t){return e===t||e?.[Ft]===t}function mt(e={},t,r,n){var a=ye.r,o=A;return mn(()=>{var l,s;return Or(()=>{l=s,s=[],ir(()=>{On(r(...s),e)||(t(e,...s),l&&On(r(...l),e)&&t(null,...l))})}),()=>{let u=o;for(;u!==a&&u.parent!==null&&u.parent.f&Jr;)u=u.parent;const c=()=>{s&&On(r(...s),e)&&t(null,...s)},h=u.teardown;u.teardown=()=>{c(),h?.()}}}),e}const bl={get(e,t){if(!e.exclude.includes(t))return e.props[t]},set(e,t){return!1},getOwnPropertyDescriptor(e,t){if(!e.exclude.includes(t)&&t in e.props)return{enumerable:!0,configurable:!0,value:e.props[t]}},has(e,t){return e.exclude.includes(t)?!1:t in e.props},ownKeys(e){return Reflect.ownKeys(e.props).filter(t=>!e.exclude.includes(t))}};function Fr(e,t,r){return new Proxy({props:e,exclude:t},bl)}function Z(e,t,r,n){var a=n,o=!0,l=()=>(o&&(o=!1,a=n),a),s;s=e[t],s===void 0&&n!==void 0&&(s=l());var u;u=()=>{var d=e[t];return d===void 0?l():(o=!0,d)};var c=!1,h=pn(()=>(c=!1,u())),v=A;return(function(d,b){if(arguments.length>0){const g=b?i(h):d;return w(h,g),c=!0,a!==void 0&&(a=g),d}return ft&&c||(v.f&Fe)!==0?h.v:i(h)})}function ml(e){return new yl(e)}class yl{#e;#t;constructor(t){var r=new Map,n=(o,l)=>{var s=Ca(l,!1,!1);return r.set(o,s),s};const a=new Proxy({...t.props||{},$$events:{}},{get(o,l){return i(r.get(l)??n(l,Reflect.get(o,l)))},has(o,l){return l===Ui?!0:(i(r.get(l)??n(l,Reflect.get(o,l))),Reflect.has(o,l))},set(o,l,s){return w(r.get(l)??n(l,s),s),Reflect.set(o,l,s)}});this.#t=(t.hydrate?qo:Qa)(t.component,{target:t.target,anchor:t.anchor,props:a,context:t.context,intro:t.intro??!1,recover:t.recover,transformError:t.transformError}),(!t?.props?.$$host||t.sync===!1)&&H(),this.#e=a.$$events;for(const o of Object.keys(this.#t))o==="$set"||o==="$destroy"||o==="$on"||ht(this,o,{get(){return this.#t[o]},set(l){this.#t[o]=l},enumerable:!0});this.#t.$set=o=>{Object.assign(a,o)},this.#t.$destroy=()=>{Wo(this.#t)}}$set(t){this.#t.$set(t)}$on(t,r){this.#e[t]=this.#e[t]||[];const n=(...a)=>r.call(this,...a);return this.#e[t].push(n),()=>{this.#e[t]=this.#e[t].filter(a=>a!==n)}}$destroy(){this.#t.$destroy()}}let ui=class{};typeof HTMLElement=="function"&&(ui=class extends HTMLElement{$$ctor;$$s;$$c;$$cn=!1;$$d={};$$r=!1;$$p_d={};$$l={};$$l_u=new Map;$$me;$$shadowRoot=null;constructor(e,t,r){super(),this.$$ctor=e,this.$$s=t,r&&(this.$$shadowRoot=this.attachShadow(r))}addEventListener(e,t,r){if(this.$$l[e]=this.$$l[e]||[],this.$$l[e].push(t),this.$$c){const n=this.$$c.$on(e,t);this.$$l_u.set(t,n)}super.addEventListener(e,t,r)}removeEventListener(e,t,r){if(super.removeEventListener(e,t,r),this.$$c){const n=this.$$l_u.get(t);n&&(n(),this.$$l_u.delete(t))}}async connectedCallback(){if(this.$$cn=!0,!this.$$c){let e=function(n){return a=>{const o=on("slot");n!=="default"&&(o.name=n),D(a,o)}};if(await Promise.resolve(),!this.$$cn||this.$$c)return;const t={},r=wl(this);for(const n of this.$$s)n in r&&(n==="default"&&!this.$$d.children?(this.$$d.children=e(n),t.default=!0):t[n]=e(n));for(const n of this.attributes){const a=this.$$g_p(n.name);a in this.$$d||(this.$$d[a]=Vr(a,n.value,this.$$p_d,"toProp"))}for(const n in this.$$p_d)!(n in this.$$d)&&this[n]!==void 0&&(this.$$d[n]=this[n],delete this[n]);this.$$c=ml({component:this.$$ctor,target:this.$$shadowRoot||this,props:{...this.$$d,$$slots:t,$$host:this}}),this.$$me=Io(()=>{Or(()=>{this.$$r=!0;for(const n of nt(this.$$c)){if(!this.$$p_d[n]?.reflect)continue;this.$$d[n]=this.$$c[n];const a=Vr(n,this.$$d[n],this.$$p_d,"toAttribute");a==null?this.removeAttribute(this.$$p_d[n].attribute||n):this.setAttribute(this.$$p_d[n].attribute||n,a)}this.$$r=!1})});for(const n in this.$$l)for(const a of this.$$l[n]){const o=this.$$c.$on(n,a);this.$$l_u.set(a,o)}this.$$l={}}}attributeChangedCallback(e,t,r){this.$$r||(e=this.$$g_p(e),this.$$d[e]=Vr(e,r,this.$$p_d,"toProp"),this.$$c?.$set({[e]:this.$$d[e]}))}disconnectedCallback(){this.$$cn=!1,Promise.resolve().then(()=>{!this.$$cn&&this.$$c&&(this.$$c.$destroy(),this.$$me(),this.$$c=void 0)})}$$g_p(e){return nt(this.$$p_d).find(t=>this.$$p_d[t].attribute===e||!this.$$p_d[t].attribute&&t.toLowerCase()===e)||e}});function Vr(e,t,r,n){const a=r[e]?.type;if(t=a==="Boolean"&&typeof t!="boolean"?t!=null:t,!n||!r[e])return t;if(n==="toAttribute")switch(a){case"Object":case"Array":return t==null?null:JSON.stringify(t);case"Boolean":return t?"":null;case"Number":return t??null;default:return t}else switch(a){case"Object":case"Array":return t&&JSON.parse(t);case"Boolean":return t;case"Number":return t!=null?+t:t;default:return t}}function wl(e){const t={};return e.childNodes.forEach(r=>{t[r.slot||"default"]=!0}),t}function yt(e,t,r,n,a,o){let l=class extends ui{constructor(){super(e,r,a),this.$$p_d=t}static get observedAttributes(){return nt(t).map(s=>(t[s].attribute||s).toLowerCase())}};return nt(t).forEach(s=>{ht(l.prototype,s,{get(){return this.$$c&&s in this.$$c?this.$$c[s]:this.$$d[s]},set(u){u=Vr(s,u,t),this.$$d[s]=u;var c=this.$$c;if(c){var h=Be(c,s)?.get;h?c[s]=u:c.$set({[s]:u})}}})}),n.forEach(s=>{ht(l.prototype,s,{get(){return this.$$c?.[s]}})}),e.element=l,l}var _l=J('<div class="altcha-checkbox"><input/> <svg aria-hidden="true" width="12" height="9" viewBox="0 0 12 9"><polyline points="1 5 4 8 11 1"></polyline></svg> <div class="altcha-spinner altcha-checkbox-spinner" aria-hidden="true"></div></div>');function fi(e,t){it(t,!0);let r=Z(t,"loading"),n=Fr(t,["$$slots","$$events","$$legacy","$$host","loading"]),a;function o(){a?.click()}var l={get loading(){return r()},set loading(h){r(h),H()}},s=_l(),u=X(s);Ur(u,()=>({type:"checkbox",...n}),void 0,void 0,void 0,void 0,!0),mt(u,h=>a=h,()=>a);var c=W(u,2);return tn(2),Y(s),ve(()=>j(s,"data-loading",r())),Lr("click",c,o),D(e,s),ot(l)}Pr(["click"]),yt(fi,{loading:{}},[],[],{mode:"open"});var kl=J('<div class="altcha-checkbox-native"><input/> <div class="altcha-spinner altcha-checkbox-native-spinner"></div></div>');function hi(e,t){it(t,!0);let r=Z(t,"loading"),n=Fr(t,["$$slots","$$events","$$legacy","$$host","loading"]);var a={get loading(){return r()},set loading(s){r(s),H()}},o=kl(),l=X(o);return Ur(l,()=>({type:"checkbox",...n}),void 0,void 0,void 0,void 0,!0),tn(2),Y(o),ve(()=>j(o,"data-loading",r())),D(e,o),ot(a)}yt(hi,{loading:{}},[],[],{mode:"open"});var xl=J('<div><a target="_blank" class="altcha-logo" aria-hidden="true" tabindex="-1"><svg width="22" height="22" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2.33955 16.4279C5.88954 20.6586 12.1971 21.2105 16.4279 17.6604C18.4699 15.947 19.6548 13.5911 19.9352 11.1365L17.9886 10.4279C17.8738 12.5624 16.909 14.6459 15.1423 16.1284C11.7577 18.9684 6.71167 18.5269 3.87164 15.1423C1.03163 11.7577 1.4731 6.71166 4.8577 3.87164C8.24231 1.03162 13.2883 1.4731 16.1284 4.8577C16.9767 5.86872 17.5322 7.02798 17.804 8.2324L19.9522 9.01429C19.7622 7.07737 19.0059 5.17558 17.6604 3.57212C14.1104 -0.658624 7.80283 -1.21043 3.57212 2.33956C-0.658625 5.88958 -1.21046 12.1971 2.33955 16.4279Z" fill="currentColor"></path><path d="M3.57212 2.33956C1.65755 3.94607 0.496389 6.11731 0.12782 8.40523L2.04639 9.13961C2.26047 7.15832 3.21057 5.25375 4.8577 3.87164C8.24231 1.03162 13.2883 1.4731 16.1284 4.8577L13.8302 6.78606L19.9633 9.13364C19.7929 7.15555 19.0335 5.20847 17.6604 3.57212C14.1104 -0.658624 7.80283 -1.21043 3.57212 2.33956Z" fill="currentColor"></path><path d="M7 10H5C5 12.7614 7.23858 15 10 15C12.7614 15 15 12.7614 15 10H13C13 11.6569 11.6569 13 10 13C8.3431 13 7 11.6569 7 10Z" fill="currentColor"></path></svg></a></div>');function Ln(e,t){it(t,!0);let r=Z(t,"strings");const n="https://altcha.org";var a={get strings(){return r()},set strings(s){r(s),H()}},o=xl(),l=X(o);return j(l,"href",n),Y(o),ve(()=>j(l,"aria-label",r().ariaLinkLabel)),D(e,o),ot(a)}yt(Ln,{strings:{}},[],[],{mode:"open"});var El=J('<div class="altcha-footer"><p></p> <!></div>');function Pn(e,t){it(t,!0);let r=Z(t,"logo"),n=Z(t,"strings");var a={get logo(){return r()},set logo(c){r(c),H()},get strings(){return n()},set strings(c){n(c),H()}},o=El(),l=X(o);ti(l,()=>n().footer,!0),Y(l);var s=W(l,2);{var u=c=>{Ln(c,{get strings(){return n()}})};se(s,c=>{r()&&c(u)})}return Y(o),D(e,o),ot(a)}yt(Pn,{logo:{},strings:{}},[],[],{mode:"open"});var Sl=J('<div class="altcha-switch"><input/>  <div class="altcha-switch-toggle"><div class="altcha-spinner altcha-switch-spinner"></div></div></div>');function di(e,t){it(t,!0);let r=Z(t,"loading"),n=Fr(t,["$$slots","$$events","$$legacy","$$host","loading"]),a;function o(){a?.click()}var l={get loading(){return r()},set loading(h){r(h),H()}},s=Sl(),u=X(s);Ur(u,()=>({type:"checkbox",...n}),void 0,void 0,void 0,void 0,!0),mt(u,h=>a=h,()=>a);var c=W(u,2);return Y(s),ve(()=>j(s,"data-loading",r())),Lr("click",c,o),D(e,s),ot(l)}Pr(["click"]),yt(di,{loading:{}},[],[],{mode:"open"});var de=(e=>(e.ERROR="error",e.LOADING="loading",e.PLAYING="playing",e.PAUSED="paused",e.READY="ready",e))(de||{}),V=(e=>(e.CODE="code",e.ERROR="error",e.VERIFIED="verified",e.VERIFYING="verifying",e.UNVERIFIED="unverified",e.EXPIRED="expired",e))(V||{}),Cl=J('<div class="altcha-code-challenge-title"> </div>'),Tl=J('<div class="altcha-spinner"></div>'),$l=kn('<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M12.8659 3.00017L22.3922 19.5002C22.6684 19.9785 22.5045 20.5901 22.0262 20.8662C21.8742 20.954 21.7017 21.0002 21.5262 21.0002H2.47363C1.92135 21.0002 1.47363 20.5525 1.47363 20.0002C1.47363 19.8246 1.51984 19.6522 1.60761 19.5002L11.1339 3.00017C11.41 2.52187 12.0216 2.358 12.4999 2.63414C12.6519 2.72191 12.7782 2.84815 12.8659 3.00017ZM10.9999 16.0002V18.0002H12.9999V16.0002H10.9999ZM10.9999 9.00017V14.0002H12.9999V9.00017H10.9999Z"></path></svg>'),Al=kn('<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M15 7C15 6.44772 15.4477 6 16 6C16.5523 6 17 6.44772 17 7V17C17 17.5523 16.5523 18 16 18C15.4477 18 15 17.5523 15 17V7ZM7 7C7 6.44772 7.44772 6 8 6C8.55228 6 9 6.44772 9 7V17C9 17.5523 8.55228 18 8 18C7.44772 18 7 17.5523 7 17V7Z"></path></svg>'),Rl=kn('<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M4 12H7C8.10457 12 9 12.8954 9 14V19C9 20.1046 8.10457 21 7 21H4C2.89543 21 2 20.1046 2 19V12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12V19C22 20.1046 21.1046 21 20 21H17C15.8954 21 15 20.1046 15 19V14C15 12.8954 15.8954 12 17 12H20C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12Z"></path></svg>'),Il=J('<button type="button" class="altcha-button altcha-button-secondary"><!></button>'),Ol=J('<audio hidden="" autoplay=""></audio>'),Ll=J('<div class="altcha-code-challenge"><form data-code-challenge="true"><!> <div class="altcha-code-challenge-text"> </div> <img class="altcha-code-challenge-image" alt=""/> <div class="altcha-code-challenge-row"><input type="text" class="altcha-input" autocomplete="off" name="" required=""/> <!> <button type="button" class="altcha-button altcha-button-secondary"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2V4C16.4183 4 20 7.58172 20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12C4 9.25022 5.38734 6.82447 7.50024 5.38451L7.5 8H9.5V2L3.5 2V4L5.99918 3.99989C3.57075 5.82434 2 8.72873 2 12Z"></path></svg></button></div> <div class="altcha-code-challenge-buttons"><button type="submit" class="altcha-button"> </button> <button type="button" class="altcha-button altcha-button-secondary"> </button></div></form> <!></div>');function vi(e,t){it(t,!0);let r=Z(t,"audioUrl"),n=Z(t,"codeChallenge"),a=Z(t,"config"),o=Z(t,"imageUrl"),l=Z(t,"onCancel"),s=Z(t,"onReload"),u=Z(t,"onSubmit"),c=Z(t,"strings"),h=L(void 0),v=L(void 0),d=L(void 0),b=L(!1),g=L(""),x=L(!1);En(()=>(a().disableAutoFocus||Ot().then(()=>{i(d)?.focus()}),()=>{i(v)&&(i(v).pause(),w(v,void 0))}));function $(){w(h,de.PAUSED,!0)}function P(y){w(h,de.ERROR,!0)}function ce(){w(h,de.READY,!0)}function ne(){w(h,de.LOADING,!0)}function U(){w(h,de.PLAYING,!0)}function pe(){w(h,de.PAUSED,!0)}function F(y){y.code==="Space"?(y.preventDefault(),y.stopPropagation(),G()):y.code==="Escape"&&(y.preventDefault(),y.stopPropagation(),l()?.())}function S(y){y.preventDefault(),y.stopPropagation(),u()?.(i(g))}function G(){i(v)?i(h)===de.LOADING||(i(v).paused?(r()&&i(v).src!==r()&&(i(v).src=r()),i(v).currentTime=0,i(v).play()):i(v).pause()):(w(x,!0),requestAnimationFrame(()=>{i(v)&&r()&&(i(v).src=r(),i(v).play())}))}var me={get audioUrl(){return r()},set audioUrl(y){r(y),H()},get codeChallenge(){return n()},set codeChallenge(y){n(y),H()},get config(){return a()},set config(y){a(y),H()},get imageUrl(){return o()},set imageUrl(y){o(y),H()},get onCancel(){return l()},set onCancel(y){l(y),H()},get onReload(){return s()},set onReload(y){s(y),H()},get onSubmit(){return u()},set onSubmit(y){u(y),H()},get strings(){return c()},set strings(y){c(y),H()}},R=Ll(),ae=X(R),Xe=X(ae);{var Te=y=>{var te=Cl(),Mt=X(te,!0);Y(te),ve(()=>Ze(Mt,c().verificationRequired)),D(y,te)};se(Xe,y=>{a().codeChallengeDisplay!=="standard"&&y(Te)})}var _e=W(Xe,2),Q=X(_e,!0);Y(_e);var Qe=W(_e,2),E=W(Qe,2),B=X(E);$n(B),B.disabled=i(b),mt(B,y=>w(d,y),()=>i(d));var $e=W(B,2);{var m=y=>{var te=Il(),Mt=X(te);{var Fn=ke=>{var et=Tl();D(ke,et)},vr=ke=>{var et=$l();D(ke,et)},Vn=ke=>{var et=Al();D(ke,et)},jn=ke=>{var et=Rl();D(ke,et)};se(Mt,ke=>{i(h)===de.LOADING?ke(Fn):i(h)===de.ERROR?ke(vr,1):i(h)===de.PLAYING?ke(Vn,2):ke(jn,-1)})}Y(te),ve(()=>{j(te,"title",c().getAudioChallenge),te.disabled=i(h)===de.LOADING||i(h)===de.ERROR,j(te,"aria-label",i(h)===de.LOADING?c().loading:c().getAudioChallenge)}),le("click",te,()=>G(),!0),D(y,te)};se($e,y=>{n().audio&&y(m)})}var Lt=W($e,2);Y(E);var jr=W(E,2),Me=X(jr),Un=X(Me,!0);Y(Me);var Pt=W(Me,2),fr=X(Pt,!0);Y(Pt),Y(jr),Y(ae);var hr=W(ae,2);{var dr=y=>{var te=Ol();mt(te,Mt=>w(v,Mt),()=>i(v)),le("error",te,P),le("loadstart",te,ne),le("canplay",te,ce),le("pause",te,pe),le("playing",te,U),le("ended",te,$),D(y,te)};se(hr,y=>{i(x)&&y(dr)})}return Y(R),ve(()=>{Ze(Q,c().enterCodeFromImage),j(Qe,"src",o()),j(B,"minlength",n().length||1),j(B,"maxlength",n().length),j(B,"placeholder",c().enterCode),j(B,"aria-label",i(h)===de.LOADING?c().loading:i(h)===de.PLAYING?"":c().enterCodeAria),j(B,"aria-live",i(h)?"assertive":"polite"),j(B,"aria-busy",i(h)===de.LOADING),j(Lt,"title",c().reload),j(Lt,"aria-label",c().reload),j(Me,"aria-label",c().verify),Ze(Un,c().verify),j(Pt,"aria-label",c().cancel),Ze(fr,c().cancel)}),le("submit",ae,S,!0),Lr("keydown",B,F),gl(B,()=>i(g),y=>w(g,y)),le("click",Lt,()=>s()?.(),!0),le("click",Pt,()=>l()?.(),!0),D(e,R),ot(me)}Pr(["keydown"]),yt(vi,{audioUrl:{},codeChallenge:{},config:{},imageUrl:{},onCancel:{},onReload:{},onSubmit:{},strings:{}},[],[],{mode:"open"});var Pl=J('<div class="altcha-popover-backdrop" data-backdrop=""></div>'),Ml=J('<div class="altcha-popover-arrow"></div>'),Dl=J('<div role="button" class="altcha-popover-close">&times;</div>'),Nl=J('<!> <div><!> <!> <div class="altcha-popover-content"><!></div></div>',1);function Mn(e,t){it(t,!0);let r=Z(t,"anchor"),n=Z(t,"children"),a=Z(t,"display",7,"standard"),o=Z(t,"backdrop",7,!1),l=Z(t,"onClickOutside"),s=Z(t,"onClickOutsideDelay",7,600),u=Z(t,"onClose"),c=Z(t,"placement",7,"auto"),h=Z(t,"updateUISignal"),v=Z(t,"variant",7,"neutral"),d=Fr(t,["$$slots","$$events","$$legacy","$$host","anchor","children","display","backdrop","onClickOutside","onClickOutsideDelay","onClose","placement","updateUISignal","variant"]),b=L(void 0),g=L(void 0),x=L(!1),$=L(0);Se(()=>{c()!=="auto"&&w(x,c()==="top")}),Se(()=>{h()&&pe()}),En(()=>{const E=a()==="bottomsheet"||a()==="overlay";return E&&(i(g)&&document.body.append(i(g)),i(b)&&document.body.append(i(b))),pe(),Ot().then(()=>{w($,Date.now(),!0)}),()=>{E&&(i(g)&&document.body.removeChild(i(g)),i(b)&&document.body.removeChild(i(b)))}});function P(){u()?.()}function ce(E){const B=E.target;!i(b)?.contains(B)&&(!s()||i($)+s()<Date.now())&&l()?.()}function ne(){pe()}function U(){pe()}function pe(){if(r()&&c()==="auto"&&i(b)){const E=r().getBoundingClientRect(),$e=document.documentElement.clientHeight-(E.top+E.height)<i(b).clientHeight;i(x)!==$e&&w(x,$e)}}var F={get anchor(){return r()},set anchor(E){r(E),H()},get children(){return n()},set children(E){n(E),H()},get display(){return a()},set display(E="standard"){a(E),H()},get backdrop(){return o()},set backdrop(E=!1){o(E),H()},get onClickOutside(){return l()},set onClickOutside(E){l(E),H()},get onClickOutsideDelay(){return s()},set onClickOutsideDelay(E=600){s(E),H()},get onClose(){return u()},set onClose(E){u(E),H()},get placement(){return c()},set placement(E="auto"){c(E),H()},get updateUISignal(){return h()},set updateUISignal(E){h(E),H()},get variant(){return v()},set variant(E="neutral"){v(E),H()}},S=Nl();le("click",$t,ce,!0),le("resize",$t,ne),le("scroll",$t,U);var G=jt(S);{var me=E=>{var B=Pl();mt(B,$e=>w(g,$e),()=>i(g)),D(E,B)};se(G,E=>{o()&&E(me)})}var R=W(G,2);Ur(R,()=>({...d,class:`altcha-popover ${(t.class||"")??""}`,"data-popover":!0,"data-variant":v(),"data-top":i(x),"data-display":a()}));var ae=X(R);{var Xe=E=>{var B=Ml();D(E,B)};se(ae,E=>{a()==="standard"&&E(Xe)})}var Te=W(ae,2);{var _e=E=>{var B=Dl();le("click",B,P,!0),D(E,B)};se(Te,E=>{a()!=="standard"&&E(_e)})}var Q=W(Te,2),Qe=X(Q);return Jo(Qe,()=>n()??dt),Y(Q),Y(R),mt(R,E=>w(b,E),()=>i(b)),D(e,S),ot(F)}yt(Mn,{anchor:{},children:{},display:{},backdrop:{},onClickOutside:{},onClickOutsideDelay:{},onClose:{},placement:{},updateUISignal:{},variant:{}},[],[],{mode:"open"});function Ul(e){return Array.from(new Uint8Array(e)).map(t=>t.toString(16).padStart(2,"0")).join("")}function Fl(e,t="altcha-css",r){if(typeof document<"u"&&document&&!document.getElementById(t)){const n=document.createElement("style");n.id=t,n.textContent=e;const a=document.currentScript?.nonce??document.querySelector('meta[name="csp-nonce"]')?.content;a&&(n.nonce=a),document.head.appendChild(n)}}async function pi(e){const{challenge:t,concurrency:r=navigator.hardwareConcurrency,controller:n=new AbortController,createWorker:a,onOutOfMemory:o=d=>d>1?Math.floor(d/2):0,counterMode:l,timeout:s=9e4}=e,u=Math.min(16,Math.max(1,r)),c=[],h=()=>{for(const d of c)d.terminate()};for(let d=0;d<u;d++)c.push(await a(t.parameters.algorithm));let v=null;try{v=await Promise.race(c.map((d,b)=>(n.signal.addEventListener("abort",()=>{d.postMessage({type:"abort"})}),new Promise((g,x)=>{d.addEventListener("error",$=>{x($)}),d.addEventListener("message",$=>{if($.data){for(const P of c)P!==d&&P.postMessage({type:"abort"});if($.data.error)return x(new Error($.data.error))}g($.data)}),d.postMessage({challenge:t,counterMode:l,counterStart:b,counterStep:u,timeout:s,type:"work"})}))))}catch(d){if(d instanceof Error&&!!d?.message?.includes("Out of memory")&&o){h();const g=o(u);if(g)return pi({...e,challenge:t,controller:n,concurrency:g,createWorker:a})}throw d}finally{h()}return n.signal.aborted?null:v||null}class Vl{TAG_CODES={INPUT:1,TEXTAREA:2,SELECT:3,BUTTON:4,A:5,DETAILS:6,SUMMARY:7,IFRAME:8,VIDEO:9,AUDIO:10};maxSamples;sampleInterval;target;focusStartTime=0;focusInteraction=0;focusInteractionTimer=null;lastPointerSample=0;lastTouchSample=0;lastScrollSample=0;pendingPointer=null;pendingTouch=null;focus=[];pointer=[];scroll=[];touch=[];constructor(t={}){const{maxSamples:r=60,sampleInterval:n=50,target:a=window}=t;this.maxSamples=r,this.sampleInterval=n,this.target=a,this.attach()}destroy(){const t={capture:!0};this.target.removeEventListener("focusin",this.onFocus,t),this.target.removeEventListener("keydown",this.onInteraction,t),this.target.removeEventListener("pointerdown",this.onInteraction,t),this.target.removeEventListener("pointermove",this.onPointer,t),this.target.removeEventListener("scroll",this.onScroll,t),this.target.removeEventListener("touchmove",this.onTouchMove,t)}export(){return{focus:this.focus,maxTouchPoints:navigator.maxTouchPoints||0,pointer:this.pointer,scroll:this.scroll,time:Date.now(),touch:this.touch}}attach(){const t={passive:!0,capture:!0};this.target.addEventListener("focusin",this.onFocus,t),this.target.addEventListener("keydown",this.onInteraction,t),this.target.addEventListener("pointerdown",this.onInteraction,t),this.target.addEventListener("pointermove",this.onPointer,t),this.target.addEventListener("scroll",this.onScroll,t),this.target.addEventListener("touchmove",this.onTouchMove,t)}evict(t){t.length>this.maxSamples&&t.splice(0,t.length-this.maxSamples)}onFocus=t=>{if(this.focusInteraction===2)return;const r=t.target;if(!(r instanceof Element))return;const n=performance.now();this.focusStartTime===0&&(this.focusStartTime=n),this.focus.push([Math.round(n-this.focusStartTime),r.tabIndex,this.TAG_CODES[r.tagName]??0,this.focusInteraction?1:0]),this.evict(this.focus)};onInteraction=t=>{this.focusInteraction="keyCode"in t?1:2,this.focusInteractionTimer&&clearTimeout(this.focusInteractionTimer),this.focusInteractionTimer=setTimeout(()=>{this.focusInteraction=0},100)};onPointer=t=>{if(t.pointerType==="touch")return;const r=t.timeStamp||performance.now();this.pendingPointer=[Math.round(t.clientX),Math.round(t.clientY),Math.round(r)],r-this.lastPointerSample>=this.sampleInterval&&(this.pointer.push(this.pendingPointer),this.lastPointerSample=r,this.pendingPointer=null,this.evict(this.pointer))};onScroll=()=>{const t=performance.now();t-this.lastScrollSample<this.sampleInterval||(this.scroll.push([Math.round(window.scrollY),Math.round(t)]),this.lastScrollSample=t,this.evict(this.scroll))};onTouchMove=t=>{const r=t.timeStamp||performance.now(),n=t.touches[0];n&&(this.pendingTouch=[Math.round(n.clientX),Math.round(n.clientY),Math.round(r),Math.round(n.force*1e3)/1e3,Math.round(n.radiusX||0),Math.round(n.radiusY||0)],r-this.lastTouchSample>=this.sampleInterval&&(this.touch.push(this.pendingTouch),this.lastTouchSample=r,this.pendingTouch=null,this.evict(this.touch)))}}var jl=J('<div class="altcha-overlay-backdrop" data-backdrop=""></div>'),zl=J('<div class="altcha-overlay-content"></div>'),Bl=J('<div role="button" class="altcha-overlay-close">&times;</div> <!>',1),Hl=J('<div class="altcha-floating-arrow"></div>'),Kl=J('<input type="hidden"/>'),Yl=J('<div class="altcha-error">Secure context (HTTPS) required.</div>'),Gl=J('<div class="altcha-error"> </div>'),ql=J('<div class="altcha-error"> </div>'),Wl=J("<!> <!>",1),Jl=J('<!> <div class="altcha"><!> <div class="altcha-main"><div><div class="altcha-checkbox-wrap"><!> <label><!></label></div> <!></div> <!> <!> <!></div> <!></div>',1);function Zl(e,t){it(t,!0);const r=()=>pa(h,"$altchaDefaults",a),n=()=>pa(g,"$altchaI18nStore",a),[a,o]=ho(),l='input[type="text"]:not([data-no-spamfilter]), textarea:not([data-no-spamfilter])',s='input[type="submit"], button[type="submit"], button:not([type="button"]):not([type="reset"])',u=["ar","fa","he","ur"],{isSecureContext:c}=globalThis,{store:h}=globalThis.$altcha.defaults,v=navigator.hardwareConcurrency||2,d=navigator.deviceMemory||0,b=d&&d<=4?Math.min(4,v):v,g=globalThis.$altcha.i18n.store,x=t.$$host,$=(f,p)=>{Ot().then(()=>{x?.dispatchEvent(new CustomEvent(f,{detail:p}))})};let P=null,ce=L(st(new URL(location.origin))),ne=L(!1),U=L(null),pe=L(null),F=L(null),S=L(st(V.UNVERIFIED)),G=L(void 0),me=L(void 0),R=L(null),ae=L(void 0),Xe=L(null),Te=L(null),_e=L(null),Q=L(null),Qe=L(st([])),E=L(0),B=L(st({})),$e=L(!0);const m=be(()=>({fetch:(f,p)=>fetch(f,p),audioChallengeLanguage:"",auto:"off",barPlacement:"bottom",challenge:"",codeChallenge:null,codeChallengeDisplay:"standard",credentials:null,debug:!1,disableAutoFocus:!1,display:"standard",floatingAnchor:"",floatingOffset:8,floatingPersist:!1,floatingPlacement:"auto",hideFooter:!1,hideLogo:!1,humanInteractionSignature:!0,language:"",mockError:!1,minDuration:500,overlayContent:"",name:"altcha",popoverPlacement:"auto",retryOnOutOfMemoryError:!0,setCookie:null,serverVerificationFields:!1,serverVerificationTimeZone:!1,test:!1,timeout:9e4,type:"checkbox",validationMessage:"",verifyFunction:null,verifyUrl:"",workers:b,...r(),...i(B)})),Lt=be(()=>`altcha-checkbox-${t.id||Math.floor(Math.random()*1e12).toString(16)}`),jr=be(()=>es(i(m).type)),Me=be(()=>i(m).auto),Un=be(()=>i(S)===V.VERIFYING),Pt=be(()=>!i(m).hideFooter),fr=be(()=>!i(m).hideLogo&&i(m).display!=="bar"),hr=be(()=>ts(n(),[i(m).language,document.documentElement.lang,...navigator.languages])),dr=be(()=>u.includes(i(hr).language)?"rtl":void 0),y=be(()=>({...i(hr).strings})),te=be(()=>i(U)?.audio?.match(/^(https?:)?\//)?zr(i(U).audio,i(ce),{language:i(m).audioChallengeLanguage||i(hr).language}).toString():i(U)?.audio),Mt=be(()=>i(U)?.image?.match(/^(https?:)?\//)?zr(i(U).image,i(ce)):i(U)?.image);Se(()=>{pr({auto:t.auto,challenge:t.challenge,display:t.display,language:t.language,name:t.name,type:t.type,workers:t.workers})}),Se(()=>{if(t.configuration)try{pr(JSON.parse(t.configuration))}catch{K("unable to parse the `configuration` attribute (JSON expected)")}}),Se(()=>{i(F)!==i(m).display&&Br(i(m).display)}),Se(()=>{i(ne)&&i(S)===V.VERIFYING&&w(ne,!1)}),Se(()=>{!i(ne)&&i(S)===V.VERIFIED&&w(ne,!0)}),Se(()=>{if(!i(ne)){const f=zn();f&&f.checked&&(f.checked=!1)}}),Se(()=>{i(S)===V.VERIFIED&&zn()?.setCustomValidity("")}),Se(()=>{if(i(Me)==="onload"){const f=setTimeout(()=>{Yt()},1);return()=>{f&&clearTimeout(f)}}}),Se(()=>{i(Te)&&K("error:",i(Te))}),Se(()=>{i(Q)&&i(m).setCookie&&ps(i(Q),i(m).setCookie)}),En(()=>(K("mounted","3.1.0"),x&&globalThis.$altcha.instances.add(x),w(R,i(ae)?.closest("form"),!0),i(R)?.addEventListener("reset",ki),i(R)?.addEventListener("submit",xi,{capture:!0}),i(R)?.addEventListener("focusin",_i),Fn(),i(m).humanInteractionSignature&&(K("human interaction signature enabled"),P=new Vl),$("load"),c||K("secure context (HTTPS) required"),()=>{Vn(),x&&globalThis.$altcha.instances.delete(x),i(_e)&&clearTimeout(i(_e)),i(R)?.removeEventListener("reset",ki),i(R)?.removeEventListener("submit",xi,{capture:!0}),i(R)?.removeEventListener("focusin",_i),P?.destroy()}));function Fn(){w(Qe,[...globalThis.$altcha.plugins].map(f=>new f(x)),!0),K("activating plugins",i(Qe).map(f=>f.constructor.name));for(const f of i(Qe))f.activate()}async function vr(f,...p){let _;for(const k of i(Qe))_=await k[f].call(k,...p);return _}function Vn(){for(const f of i(Qe))f.destroy()}function jn(f){const[p,_]=f.salt.split("?"),k={};if(_)try{Object.assign(k,Object.fromEntries(new URLSearchParams(_).entries()))}catch{}const T={codeChallenge:f.codeChallenge,parameters:{algorithm:f.algorithm,cost:1,data:k,expiresAt:k?.expires?parseInt(k.expires,10):void 0,keyLength:f.algorithm==="SHA-512"?64:f.algorithm==="SHA-384"?48:32,nonce:Ul(new TextEncoder().encode(f.salt)),keyPrefix:f.challenge,salt:""},signature:f.signature};return Object.defineProperties(T,{_originalSalt:{enumerable:!1,value:f.salt,writable:!1},_version:{enumerable:!1,value:1,writable:!1}}),T}function ke(f,p){return{algorithm:f.parameters.algorithm,challenge:f.parameters.keyPrefix,number:p.counter,salt:"_originalSalt"in f?f._originalSalt:f.parameters.nonce,signature:f.signature,took:p.time||0}}async function et(f){await new Promise(p=>setTimeout(p,f))}async function wi(f=i(m).challenge,p){const _=await vr("onFetchChallenge",f);let k=null;if(_!==void 0)return _;if(typeof f=="string")if(f.startsWith("{")){K("parsing JSON challenge");try{k=JSON.parse(f)}catch{throw new Error("Unable to parse JSON challenge.")}}else{K("fetching challenge from",p?.method||"GET",f),w(ce,new URL(f,location.origin),!0);const T=await i(m).fetch(f,{credentials:i(m).credentials||void 0,...p});await Si(T);const C=T.headers.get("x-altcha-config");C&&hs(C);const z=await T.json();if(z&&"his"in z&&z.his){if(K("requested HIS"),!P)throw new Error("Server requested HIS data but collector is disabled.");return wi(zr(z.his.url,i(ce)),{body:JSON.stringify({his:P.export()}),headers:{"content-type":"application/json"},method:"POST"})}z&&"hisResult"in z&&z.hisResult&&K("HIS result",z.hisResult),k=z}else if(f&&typeof f=="object")try{k=JSON.parse(JSON.stringify(f))}catch{throw new Error("Unable to parse JSON challenge.")}if(Xl(k)&&(k=jn(k)),!Ql(k))throw new Error("Challenge validation failed.");return k}function Xl(f){return typeof f=="object"&&"challenge"in f}function Ql(f){return!!f&&typeof f=="object"&&"parameters"in f&&!!f.parameters&&typeof f.parameters=="object"&&"algorithm"in f.parameters&&"nonce"in f.parameters&&"salt"in f.parameters&&"keyPrefix"in f.parameters}function zn(){return document.getElementById(i(Lt))}function es(f){switch(f){case"checkbox":return fi;case"switch":return di;default:return hi}}function ts(f,p){const _=Object.keys(f).map(T=>T.toLowerCase());let k=p.reduce((T,C)=>(C=C.toLowerCase(),T||(f[C]?C:null)||_.find(z=>C.split("-")[0]===z.split("-")[0])||null),null);return f[k||""]||(k="en"),{language:k,strings:f[k]}}function rs(f){switch(f){case"bar":return i(m).barPlacement||"bottom";case"floating":return i(m).floatingPlacement||"auto";default:return}}function ns(f){return[...i(R)?.querySelectorAll(l)||[]].reduce((_,k)=>{const T=k.name,C=k.value;return T&&C&&(_[T]=/\n/.test(C)?C.replace(new RegExp("(?<!\\r)\\n","g"),`\r
`):C),_},{})}function as(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone}catch{}}function zr(f,p,_){const k=new URL(f,p);if(k.search||(k.search=p.search),_)for(const T in _)_[T]!==void 0&&_[T]!==null&&k.searchParams.set(T,_[T]);return k.toString()}function is(f){!i(ne)&&f.currentTarget.checked?(f.preventDefault(),f.currentTarget.checked=!1,i(S)!==V.VERIFYING&&Yt()):f.currentTarget.checked||(f.preventDefault(),De())}function os(f){i(S)===V.VERIFYING?f.currentTarget.setCustomValidity(i(y).waitAlert):i(m).validationMessage&&f.currentTarget.setCustomValidity(i(m).validationMessage)}function ls(){Br(i(m).display),De()}function ss(){Hr()}function cs(f){const p=f.target;i(m).display==="floating"&&p&&!x?.contains(p)&&!p.hasAttribute("data-backdrop")&&!p.closest("[data-popover]")&&i(S)!==V.VERIFIED&&!i(m).floatingPersist&&Bn()}function _i(f){i(Me)==="onfocus"&&i(S)===V.UNVERIFIED&&Yt()}function ki(){Br(i(m).display),De()}function xi(f){f.target?.getAttribute("data-code-challenge")!=="true"&&i(Me)==="onsubmit"&&i(S)===V.UNVERIFIED&&(f.preventDefault(),f.stopPropagation(),w(Xe,f.submitter,!0),Hn(),Yt().then(_=>{_&&!i(U)&&Ot().then(()=>{Ei(i(Xe))})}))}function us(f){f.persisted&&(Br(i(m).display),De())}function fs(){Hr()}function hs(f){try{const p=JSON.parse(f);p&&typeof p=="object"&&pr({serverVerificationFields:p?.sentinel?.fields,serverVerificationTimeZone:p?.sentinel?.timeZone,verifyUrl:p.verifyurl,...p})}catch(p){K("unable to configure from x-altcha-config header",p)}}function ds(f=20){if(!i(ae))return;const p=i(m).floatingPlacement;if(!i(me)&&(w(me,(i(m).floatingAnchor instanceof HTMLElement?i(m).floatingAnchor:i(m).floatingAnchor?document.querySelector(i(m).floatingAnchor):i(R)?.querySelector(s))||i(R),!0),!i(me))){K("unable to find floating anchor element");return}const _=parseInt(i(m).floatingOffset,10)||12,k=i(me).getBoundingClientRect(),T=i(ae).getBoundingClientRect(),C=document.documentElement.clientHeight,z=document.documentElement.clientWidth,Ae=!p||p==="auto"?k.bottom+T.height+_+f>C:p==="top",q=Math.max(f,Math.min(z-f-T.width,k.left+k.width/2-T.width/2));if(i(ae).style.setProperty("--altcha-floating-left",`${q}px`),i(ae).style.setProperty("--altcha-floating-top",Ae?`${k.top-(T.height+_)}px`:`${k.bottom+_}px`),i(ae).setAttribute("data-floating-position",Ae?"top":"bottom"),i(G)){const ie=i(G).getBoundingClientRect();i(G).style.left=k.left-q+k.width/2-ie.width/2+"px"}}async function vs(f,p){const _=await vr("onRequestServerVerification",f,p);if(_!==void 0)return _;if(K("requesting server verification from",i(m).verifyUrl),!i(m).verifyUrl)throw new Error("Parameter verifyUrl must be set for server verification.");const k=await i(m).fetch(zr(i(m).verifyUrl,i(ce)),{body:JSON.stringify({code:p,fields:i(m).serverVerificationFields?ns():void 0,payload:f,timeZone:i(m).serverVerificationTimeZone?as():void 0}),credentials:i(m).credentials||void 0,headers:{"Content-Type":"application/json"},method:"POST"});await Si(k);const T=await k.json();return T&&typeof T=="object"&&"payload"in T&&T.payload&&$("serververification",T),T}function Ei(f){i(R)&&"requestSubmit"in i(R)?i(R).requestSubmit(f):i(R)?.reportValidity()&&(f?f.click():i(R).submit())}function ps(f,p={}){const{domain:_,name:k=i(m).name,maxAge:T,path:C,sameSite:z,secure:Ae}=p;let q=`${encodeURIComponent(k)}=${encodeURIComponent(f)}`;_&&(q+=`; Domain=${_}`),T!=null&&(q+=`; Max-Age=${T}`),C&&(q+=`; Path=${C}`),z&&(q+=`; SameSite=${z}`),Ae&&(q+="; Secure"),document.cookie=q}function Br(f){switch(f){case"bar":case"floating":case"overlay":Bn(),(!i(Me)||i(Me)==="off")&&(i(B).auto="onsubmit");break;case"standard":Hn()}i(F)!==f&&w(F,f,!0)}function gs(f){i(_e)&&clearTimeout(i(_e));const p=()=>{i(S)!==V.UNVERIFIED?(w(ne,!1),Ne(V.EXPIRED)):De(),$("expired")},_=f*1e3-Date.now();_>=1?w(_e,setTimeout(p,_),!0):p()}async function Si(f){if(f.status>=400){if(f.headers.get("content-type")?.includes("/json")){let _;try{_=await f.json()}catch{}if(_&&"error"in _)throw new Error(`Server responded with ${f.status} - ${_.error}`)}throw new Error(`Server responded with ${f.status}.`)}const p=f.headers.get("content-type");if(!p||!p.includes("/json"))throw new Error(`Server responded with invalid content-type. Expected application/json, received ${p}.`)}async function Ci(f){if(!i(Q)){Ne(V.ERROR,"Cannot verify code challenge without PoW payload.");return}Ne(V.VERIFYING);let p=null;if(i(m).verifyUrl)p=await vs(i(Q),f);else if(i(m).verifyFunction)p=await i(m).verifyFunction(i(Q),f);else{Ne(V.ERROR,"Parameter verifyUrl is required for code challenge verification.");return}p?.payload&&(w(Q,p.payload,!0),K("server payload",i(Q))),p?.verified===!0?(K("verified"),Ne(V.VERIFIED),$("verified",{payload:i(Q)}),i(Me)==="onsubmit"&&Ot().then(()=>{Ei(i(Xe))})):Ne(V.ERROR,p?.reason||"Verification failed."),i(m).disableAutoFocus||zn()?.focus()}function pr(f){Object.assign(i(B),{...Object.fromEntries(Object.entries(f).filter(([p,_])=>_!==void 0))})}function bs(){return{...i(m)}}function ms(){return i(S)}function Bn(){w($e,!1)}function K(...f){(i(m).debug||f.some(p=>p instanceof Error))&&console[f[0]instanceof Error?"error":"log"]("ALTCHA",`[name=${i(m).name}]`,...f)}function De(f=V.UNVERIFIED,p=null){w(ne,!1),w(Te,p,!0),w(Q,null),i(pe)&&i(pe).abort(),i(_e)&&(clearTimeout(i(_e)),w(_e,null)),Ne(f)}function Ne(f,p=null){w(S,f,!0),w(Te,p,!0),$("statechange",{payload:i(Q),state:i(S)})}function Hn(){w($e,!0),Ot().then(()=>{Hr()})}function Hr(){if(i(m).display==="floating")return ds();w(E,i(E)+1)}async function Yt(f={}){const{concurrency:p=Math.max(1,i(m).workers),controller:_=new AbortController,minDuration:k=i(m).minDuration}=f,T=performance.now();let C=null,z=null,Ae=!1;const q=await vr("onVerify",f);if(q!==void 0)return q;De(V.VERIFYING),w(pe,_,!0);try{if(!c)throw new Error("Secure context (HTTPS) required.");if(i(m).mockError)throw new Error("Mock error.");if(i(m).test)return K("running test mode with null challenge"),await et(Math.max(0,k-(performance.now()-T))),i(pe)?.signal.aborted?(De(),null):(w(Q,btoa(JSON.stringify({challenge:null,solution:null,test:!0})),!0),K("verified"),Ne(V.VERIFIED),$("verified",{payload:i(Q)}),{payload:i(Q)});if(C=await wi(),!C)throw new Error("Failed to fetch challenge.");K("challenge",C),"configuration"in C&&(K("re-configuring from challenge",C.configuration),pr(C.configuration)),C.parameters.expiresAt&&gs(C.parameters.expiresAt),Ae="_version"in C&&C._version===1;const ie=globalThis.$altcha.algorithms.get(C.parameters.algorithm);if(!ie)throw new Error(`Unsupported algorithm ${C.parameters.algorithm}.`);if(z=await pi({challenge:C,concurrency:p,controller:_,createWorker:ie,counterMode:Ae?"string":"uint32",onOutOfMemory:wt=>{if(K("out of memory error received"),$("outofmemory"),i(m).retryOnOutOfMemoryError&&wt>1){const _t=Math.floor(wt/2);return K(`retrying with ${_t} workers...`),_t}},timeout:i(m).timeout}),i(pe)?.signal.aborted)return De(),null;if(!z)throw new Error("Failed to find solution.");K("solution",z),await et(Math.max(0,k-(performance.now()-T))),w(U,C.codeChallenge||i(m).codeChallenge||null,!0),Ae?w(Q,btoa(JSON.stringify(ke(C,z))),!0):w(Q,btoa(JSON.stringify({challenge:{parameters:C.parameters,signature:C.signature},solution:z})),!0),i(U)?(K("requesting code verification"),Ne(V.CODE),$("codechallenge",{codeChallenge:i(U)})):i(m).verifyUrl?await Ci():(K("verified"),Ne(V.VERIFIED),$("verified",{payload:i(Q)}))}catch(ie){return K("verification failed",ie),Ne(V.ERROR,String(ie)),null}finally{w(pe,null)}return{challenge:C,payload:i(Q),solution:z}}var ys={configure:pr,getConfiguration:bs,getState:ms,hide:Bn,log:K,reset:De,setState:Ne,show:Hn,updateUI:Hr,verify:Yt},Ti=Jl();le("scroll",nn,ss),le("click",nn,cs),le("pageshow",$t,us),le("resize",$t,fs);var $i=jt(Ti);{var ws=f=>{var p=jl();D(f,p)};se($i,f=>{i(m).display==="overlay"&&i($e)&&f(ws)})}var tt=W($i,2),Ai=X(tt);{var _s=f=>{var p=Bl(),_=jt(p),k=W(_,2);{var T=C=>{var z=zl();ti(z,()=>document.querySelector(i(m).overlayContent)?.innerHTML,!0),Y(z),D(C,z)};se(k,C=>{i(m).overlayContent&&C(T)})}le("click",_,ls,!0),D(f,p)};se(Ai,f=>{i(m).display==="overlay"&&i($e)&&f(_s)})}var Kn=W(Ai,2),Yn=X(Kn),Gn=X(Yn),Ri=X(Gn);{let f=be(()=>i(m).display==="standard"&&i(Me)!=="onsubmit"||i(S)===V.VERIFYING);Qo(Ri,()=>i(jr),(p,_)=>{_(p,{get id(){return i(Lt)},name:"",get required(){return i(f)},get loading(){return i(Un)},get checked(){return i(ne)},onchange:is,oninvalid:os})})}var qn=W(Ri,2),ks=X(qn);{var xs=f=>{var p=Mr();ve(()=>Ze(p,i(y).verificationRequired)),D(f,p)},Es=f=>{var p=Mr();ve(()=>Ze(p,i(y).verifying)),D(f,p)},Ss=f=>{var p=Mr();ve(()=>Ze(p,i(y).verified)),D(f,p)},Cs=f=>{var p=Mr();ve(()=>Ze(p,i(y).label)),D(f,p)};se(ks,f=>{i(S)===V.CODE&&i(U)?f(xs):i(S)===V.VERIFYING?f(Es,1):i(S)===V.VERIFIED?f(Ss,2):f(Cs,-1)})}Y(qn),Y(Gn);var Ts=W(Gn,2);{var $s=f=>{Ln(f,{get strings(){return i(y)}})};se(Ts,f=>{i(fr)&&f($s)})}Y(Yn);var Ii=W(Yn,2);{var As=f=>{{let p=be(()=>i(m).display==="bar"&&i(fr));Pn(f,{get logo(){return i(p)},get strings(){return i(y)}})}};se(Ii,f=>{i(Pt)&&f(As)})}var Oi=W(Ii,2);{var Rs=f=>{var p=Hl();mt(p,_=>w(G,_),()=>i(G)),D(f,p)};se(Oi,f=>{i(m).display==="floating"&&f(Rs)})}var Is=W(Oi,2);{var Os=f=>{var p=Kl();$n(p),ve(()=>{j(p,"name",i(m).name),dl(p,i(Q))}),D(f,p)};se(Is,f=>{i(m).setCookie||f(Os)})}Y(Kn);var Ls=W(Kn,2);{var Ps=f=>{Mn(f,{get anchor(){return i(ae)},onClickOutside:()=>{c&&De()},get placement(){return i(m).popoverPlacement},role:"alert",variant:"error",get dir(){return i(dr)},get updateUISignal(){return i(E)},children:(p,_)=>{var k=Xa(),T=jt(k);{var C=q=>{var ie=Yl();D(q,ie)},z=q=>{var ie=Gl(),wt=X(ie,!0);Y(ie),ve(()=>Ze(wt,i(y).expired)),D(q,ie)},Ae=q=>{var ie=ql(),wt=X(ie,!0);Y(ie),ve(()=>{j(ie,"title",i(Te)),Ze(wt,i(y).error)}),D(q,ie)};se(T,q=>{!i(Te)&&!c?q(C):!i(Te)&&i(S)===V.EXPIRED?q(z,1):q(Ae,-1)})}D(p,k)},$$slots:{default:!0}})},Ms=f=>{var p=Xa(),_=jt(p);Xo(_,()=>i(U),k=>{{let T=be(()=>i(m).codeChallengeDisplay!=="standard");Mn(k,{get anchor(){return i(ae)},get backdrop(){return i(T)},get display(){return i(m).codeChallengeDisplay},onClose:()=>{De()},get placement(){return i(m).popoverPlacement},role:"dialog",get"aria-label"(){return i(y).verificationRequired},get dir(){return i(dr)},get updateUISignal(){return i(E)},children:(C,z)=>{var Ae=Wl(),q=jt(Ae);vi(q,{get audioUrl(){return i(te)},get imageUrl(){return i(Mt)},onCancel:()=>De(),onReload:()=>Yt(),onSubmit:_t=>Ci(_t),get codeChallenge(){return i(U)},get config(){return i(m)},get strings(){return i(y)}});var ie=W(q,2);{var wt=_t=>{Pn(_t,{get logo(){return i(fr)},get strings(){return i(y)}})};se(ie,_t=>{i(Pt)&&i(m).codeChallengeDisplay!=="standard"&&_t(wt)})}D(C,Ae)},$$slots:{default:!0}})}}),D(f,p)};se(Ls,f=>{i(Te)||i(S)===V.EXPIRED||!c?f(Ps):i(U)&&i(S)===V.CODE&&f(Ms,1)})}Y(tt),mt(tt,f=>w(ae,f),()=>i(ae)),ve(f=>{j(tt,"data-state",i(S)),j(tt,"data-display",i(m).display||void 0),j(tt,"data-placement",f),j(tt,"data-visible",i($e)||void 0),j(tt,"dir",i(dr)),j(qn,"for",i(Lt)),tt.dir=tt.dir},[()=>rs(i(m).display)]),D(e,Ti);var Ds=ot(ys);return o(),Ds}typeof window<"u"&&window.customElements&&!customElements.get("altcha-widget")&&customElements.define("altcha-widget",yt(Zl,{auto:{type:"String"},challenge:{type:"String"},configuration:{type:"String"},display:{type:"String"},language:{type:"String"},name:{type:"String"},theme:{type:"String"},type:{type:"String"},workers:{type:"Number"}},[],["configure","getConfiguration","getState","hide","log","reset","setState","show","updateUI","verify"]));const gi=`(function() {
  "use strict";
  function bufferStartsWith(buffer, prefix) {
    if (prefix.length > buffer.length) {
      return false;
    }
    for (let i = 0; i < prefix.length; i++) {
      if (buffer[i] !== prefix[i]) {
        return false;
      }
    }
    return true;
  }
  function bufferToHex(buffer) {
    return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  function concatBuffers(a, b) {
    const out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }
  function hexToBuffer(hex) {
    if (hex.length % 2 !== 0) {
      throw new Error(\`Hex string must have an even length. Got: \${hex}\`);
    }
    const buffer = new ArrayBuffer(hex.length / 2);
    const view = new DataView(buffer);
    for (let i = 0; i < hex.length; i += 2) {
      const byteString = hex.substring(i, i + 2);
      const byteValue = parseInt(byteString, 16);
      view.setUint8(i / 2, byteValue);
    }
    return new Uint8Array(buffer);
  }
  async function delay(ms) {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
  function timeDuration(start) {
    return Math.floor((performance.now() - start) * 10) / 10;
  }
  class PasswordBuffer {
    constructor(nonce, mode = "uint32") {
      this.nonce = nonce;
      this.mode = mode;
      this.buffer = new Uint8Array(this.nonce.length + this.COUNTER_BYTES);
      this.buffer.set(this.nonce, 0);
      this.dataView = new DataView(this.buffer.buffer);
    }
    COUNTER_BYTES = 4;
    buffer;
    dataView;
    encoder = new TextEncoder();
    /**
     * Appends the counter to the nonce buffer.
     * In 'string' mode, encodes the counter as a UTF-8 string.
     * In 'uint32' mode, writes the counter as a big-endian 32-bit integer.
     */
    setCounter(n) {
      if (this.mode === "string") {
        return concatBuffers(this.nonce, this.encoder.encode(n.toString()));
      }
      this.dataView.setUint32(this.nonce.length, n, false);
      return this.buffer;
    }
  }
  async function solveChallenge(options) {
    const {
      challenge,
      controller,
      counterMode = "uint32",
      counterStart = 0,
      counterStep = 1,
      deriveKey: deriveKey2,
      timeout = 9e4
    } = options;
    const { nonce, keyPrefix, salt } = challenge.parameters;
    const nonceBuf = hexToBuffer(nonce);
    const saltBuf = hexToBuffer(salt);
    const keyPrefixBuf = keyPrefix.length % 2 === 0 ? hexToBuffer(keyPrefix) : null;
    const password = new PasswordBuffer(nonceBuf, counterMode);
    const start = performance.now();
    let counter = counterStart;
    let iterations = 0;
    let derivedKeyHex = "";
    let lastYield = start;
    while (true) {
      if (controller?.signal.aborted || timeout && iterations % 10 === 0 && performance.now() - start > timeout) {
        return null;
      }
      const { derivedKey } = await deriveKey2(
        challenge.parameters,
        saltBuf,
        password.setCounter(counter)
      );
      if (iterations % 10 === 0 && performance.now() - lastYield > 200) {
        await delay(0);
        lastYield = performance.now();
      }
      if (keyPrefixBuf ? bufferStartsWith(derivedKey, keyPrefixBuf) : bufferToHex(derivedKey).startsWith(keyPrefix)) {
        derivedKeyHex = bufferToHex(derivedKey);
        break;
      }
      counter = counter + counterStep;
      iterations = iterations + 1;
    }
    return {
      counter,
      derivedKey: derivedKeyHex,
      time: timeDuration(start)
    };
  }
  function handler(options) {
    const { deriveKey: deriveKey2 } = options;
    let controller = void 0;
    self.onmessage = async (message) => {
      const { challenge, counterMode, counterStart, counterStep, timeout, type } = message.data;
      if (type === "abort") {
        controller?.abort();
      } else if (type === "work") {
        controller = new AbortController();
        let solution;
        try {
          solution = await solveChallenge({
            challenge,
            controller,
            counterStart,
            counterStep,
            deriveKey: deriveKey2,
            counterMode,
            timeout
          });
        } catch (err) {
          return self.postMessage({ error: err });
        }
        self.postMessage(solution);
      }
    };
  }
  function getDigest(algorithm) {
    switch (algorithm) {
      case "PBKDF2/SHA-512":
        return "SHA-512";
      case "PBKDF2/SHA-384":
        return "SHA-384";
      case "PBKDF2/SHA-256":
      default:
        return "SHA-256";
    }
  }
  async function deriveKey(parameters, salt, password) {
    const { algorithm, cost, keyLength = 32 } = parameters;
    const passwordKey = await crypto.subtle.importKey(
      "raw",
      password,
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    const derivedKey = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt,
        iterations: cost,
        hash: getDigest(algorithm)
      },
      passwordKey,
      { name: "AES-GCM", length: keyLength * 8 },
      true,
      ["encrypt"]
    );
    return {
      derivedKey: new Uint8Array(await crypto.subtle.exportKey("raw", derivedKey))
    };
  }
  handler({
    deriveKey
  });
})();
`,bi=typeof self<"u"&&self.Blob&&new Blob(["(self.URL || self.webkitURL).revokeObjectURL(self.location.href);",gi],{type:"text/javascript;charset=utf-8"});function Dn(e){let t;try{if(t=bi&&(self.URL||self.webkitURL).createObjectURL(bi),!t)throw"";const r=new Worker(t,{name:e?.name});return r.addEventListener("error",()=>{(self.URL||self.webkitURL).revokeObjectURL(t)}),r}catch{return new Worker("data:text/javascript;charset=utf-8,"+encodeURIComponent(gi),{name:e?.name})}}const mi=`(function() {
  "use strict";
  function bufferStartsWith(buffer, prefix) {
    if (prefix.length > buffer.length) {
      return false;
    }
    for (let i = 0; i < prefix.length; i++) {
      if (buffer[i] !== prefix[i]) {
        return false;
      }
    }
    return true;
  }
  function bufferToHex(buffer) {
    return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  function concatBuffers(a, b) {
    const out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }
  function hexToBuffer(hex) {
    if (hex.length % 2 !== 0) {
      throw new Error(\`Hex string must have an even length. Got: \${hex}\`);
    }
    const buffer = new ArrayBuffer(hex.length / 2);
    const view = new DataView(buffer);
    for (let i = 0; i < hex.length; i += 2) {
      const byteString = hex.substring(i, i + 2);
      const byteValue = parseInt(byteString, 16);
      view.setUint8(i / 2, byteValue);
    }
    return new Uint8Array(buffer);
  }
  async function delay(ms) {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
  function timeDuration(start) {
    return Math.floor((performance.now() - start) * 10) / 10;
  }
  class PasswordBuffer {
    constructor(nonce, mode = "uint32") {
      this.nonce = nonce;
      this.mode = mode;
      this.buffer = new Uint8Array(this.nonce.length + this.COUNTER_BYTES);
      this.buffer.set(this.nonce, 0);
      this.dataView = new DataView(this.buffer.buffer);
    }
    COUNTER_BYTES = 4;
    buffer;
    dataView;
    encoder = new TextEncoder();
    /**
     * Appends the counter to the nonce buffer.
     * In 'string' mode, encodes the counter as a UTF-8 string.
     * In 'uint32' mode, writes the counter as a big-endian 32-bit integer.
     */
    setCounter(n) {
      if (this.mode === "string") {
        return concatBuffers(this.nonce, this.encoder.encode(n.toString()));
      }
      this.dataView.setUint32(this.nonce.length, n, false);
      return this.buffer;
    }
  }
  async function solveChallenge(options) {
    const {
      challenge,
      controller,
      counterMode = "uint32",
      counterStart = 0,
      counterStep = 1,
      deriveKey: deriveKey2,
      timeout = 9e4
    } = options;
    const { nonce, keyPrefix, salt } = challenge.parameters;
    const nonceBuf = hexToBuffer(nonce);
    const saltBuf = hexToBuffer(salt);
    const keyPrefixBuf = keyPrefix.length % 2 === 0 ? hexToBuffer(keyPrefix) : null;
    const password = new PasswordBuffer(nonceBuf, counterMode);
    const start = performance.now();
    let counter = counterStart;
    let iterations = 0;
    let derivedKeyHex = "";
    let lastYield = start;
    while (true) {
      if (controller?.signal.aborted || timeout && iterations % 10 === 0 && performance.now() - start > timeout) {
        return null;
      }
      const { derivedKey } = await deriveKey2(
        challenge.parameters,
        saltBuf,
        password.setCounter(counter)
      );
      if (iterations % 10 === 0 && performance.now() - lastYield > 200) {
        await delay(0);
        lastYield = performance.now();
      }
      if (keyPrefixBuf ? bufferStartsWith(derivedKey, keyPrefixBuf) : bufferToHex(derivedKey).startsWith(keyPrefix)) {
        derivedKeyHex = bufferToHex(derivedKey);
        break;
      }
      counter = counter + counterStep;
      iterations = iterations + 1;
    }
    return {
      counter,
      derivedKey: derivedKeyHex,
      time: timeDuration(start)
    };
  }
  function handler(options) {
    const { deriveKey: deriveKey2 } = options;
    let controller = void 0;
    self.onmessage = async (message) => {
      const { challenge, counterMode, counterStart, counterStep, timeout, type } = message.data;
      if (type === "abort") {
        controller?.abort();
      } else if (type === "work") {
        controller = new AbortController();
        let solution;
        try {
          solution = await solveChallenge({
            challenge,
            controller,
            counterStart,
            counterStep,
            deriveKey: deriveKey2,
            counterMode,
            timeout
          });
        } catch (err) {
          return self.postMessage({ error: err });
        }
        self.postMessage(solution);
      }
    };
  }
  async function deriveKey(parameters, salt, password) {
    const { algorithm, keyLength = 32 } = parameters;
    const iterations = Math.max(1, parameters.cost);
    let data = void 0;
    let derivedKey = void 0;
    for (let i = 0; i < iterations; i++) {
      if (i === 0) {
        data = concatBuffers(salt, password);
      } else {
        data = derivedKey;
      }
      derivedKey = new Uint8Array(
        (await crypto.subtle.digest(algorithm, data)).slice(0, keyLength)
      );
    }
    return {
      parameters: {},
      derivedKey
    };
  }
  handler({
    deriveKey
  });
})();
`,yi=typeof self<"u"&&self.Blob&&new Blob(["(self.URL || self.webkitURL).revokeObjectURL(self.location.href);",mi],{type:"text/javascript;charset=utf-8"});function Nn(e){let t;try{if(t=yi&&(self.URL||self.webkitURL).createObjectURL(yi),!t)throw"";const r=new Worker(t,{name:e?.name});return r.addEventListener("error",()=>{(self.URL||self.webkitURL).revokeObjectURL(t)}),r}catch{return new Worker("data:text/javascript;charset=utf-8,"+encodeURIComponent(mi),{name:e?.name})}}return Fl(`:root {
  --altcha-border-color: var(--altcha-color-neutral);
  --altcha-border-width: 1px;
  --altcha-border-radius: 6px;
  --altcha-color-base: light-dark(oklch(100% 0.00011 271.152), oklch(20.904% 0.00002 271.152));
  --altcha-color-base-content: light-dark(
  	oklch(20.904% 0.00002 271.152),
  	oklch(100% 0.00011 271.152)
  );
  --altcha-color-error: oklch(51.284% 0.20527 28.678);
  --altcha-color-error-content: oklch(100% 0.00011 271.152);
  --altcha-color-neutral: light-dark(oklch(83.591% 0.0001 271.152), oklch(46.04% 0.00005 271.152));
  --altcha-color-neutral-content: light-dark(
  	oklch(46.76% 0.00005 271.152),
  	oklch(100% 0.00011 271.152)
  );
  --altcha-color-primary: oklch(40.279% 0.2449 268.131);
  --altcha-color-primary-content: oklch(100% 0.00011 271.152);
  --altcha-color-success: oklch(55.748% 0.18968 142.511);
  --altcha-color-success-content: oklch(100% 0.00011 271.152);
  --altcha-checkbox-border-color: light-dark(
  	oklch(66.494% 0.00233 15.434),
  	oklch(51.028% 0.00006 271.152)
  );
  --altcha-checkbox-border-radius: 5px;
  --altcha-checkbox-border-width: var(--altcha-border-width);
  --altcha-checkbox-outline: 2px solid var(--altcha-checkbox-outline-color);
  --altcha-checkbox-outline-color: -webkit-focus-ring-color;
  --altcha-checkbox-outline-offset: 2px;
  --altcha-checkbox-size: 22px;
  --altcha-checkbox-transition-duration: var(--altcha-transition-duration);
  --altcha-input-background-color: var(--altcha-color-base);
  --altcha-input-border-radius: 3px;
  --altcha-input-border-width: 1px;
  --altcha-input-color: var(--altcha-color-base-content);
  --altcha-max-width: 320px;
  --altcha-padding: 0.75rem;
  --altcha-popover-arrow-size: 6px;
  --altcha-popover-color: var(--altcha-border-color);
  --altcha-shadow: drop-shadow(3px 3px 6px oklch(0% 0 0 / 0.2));
  --altcha-spinner-color: var(--altcha-color-base-content);
  --altcha-switch-background-color: var(--altcha-color-neutral);
  --altcha-switch-border-radius: calc(infinity * 1px);
  --altcha-switch-height: var(--altcha-checkbox-size);
  --altcha-switch-padding: 0.25rem;
  --altcha-switch-width: calc(var(--altcha-checkbox-size) * 1.75);
  --altcha-switch-toggle-border-radius: 100%;
  --altcha-switch-toggle-color: var(--altcha-color-neutral-content);
  --altcha-switch-toggle-size: calc(
  	var(--altcha-switch-height) - calc(var(--altcha-switch-padding) * 2)
  );
  --altcha-transition-duration: 0.6s;
  --altcha-z-index: 99999999;
  --altcha-z-index-popover: 999999999;
}

@supports (-moz-appearance: none) {
  :root {
    --altcha-checkbox-outline-color: var(--altcha-color-primary);
  }
}
.altcha {
  all: revert-layer;
  display: none;
  font-family: inherit;
  font-size: inherit;
  position: relative;
}
.altcha[data-visible] {
  display: block;
}
.altcha-popover, .altcha-popover * {
  all: revert-layer;
  box-sizing: border-box;
  font-family: inherit;
  font-size: inherit;
  line-height: 1.25;
}
.altcha * {
  all: revert-layer;
  box-sizing: border-box;
  font-family: inherit;
  font-size: inherit;
  line-height: 1.25;
}
.altcha a, .altcha-popover a {
  color: currentColor;
  text-decoration: none;
}
.altcha a:hover, .altcha-popover a:hover {
  color: currentColor;
}
.altcha-main {
  align-items: start;
  background-color: var(--altcha-color-base);
  border: var(--altcha-border-width, 1px) solid var(--altcha-border-color);
  border-radius: var(--altcha-border-radius, 0);
  color: var(--altcha-color-base-content);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  justify-content: space-between;
  padding: var(--altcha-padding);
  max-width: var(--altcha-max-width, 100%);
}
.altcha-main > * {
  display: flex;
  width: 100%;
}
.altcha-main > *:first-child {
  flex-grow: 1;
}
.altcha-checkbox-wrap {
  align-items: center;
  display: flex;
  flex-direction: row;
  flex-grow: 1;
  gap: 0.5rem;
}
.altcha-checkbox-wrap > * {
  display: flex;
}
.altcha-logo {
  opacity: 0.7;
}
.altcha-footer {
  align-items: center;
  display: flex;
  flex-grow: 1;
  gap: 0.5rem;
  justify-content: flex-end;
  font-size: 0.7rem;
  opacity: 0.7;
}
.altcha-footer p {
  margin: 0;
  padding: 0;
}
.altcha-error {
  font-size: 0.85rem;
}
.altcha-button {
  align-items: center;
  background: var(--altcha-color-primary);
  border: var(--altcha-input-border-width) solid var(--altcha-color-primary);
  border-radius: var(--altcha-input-border-radius);
  color: var(--altcha-color-primary-content);
  cursor: pointer;
  display: flex;
  font-size: 0.9rem;
  gap: 0.5rem;
  padding: 0.35rem;
}
.altcha-button:focus {
  border-color: var(--altcha-color-primary);
  outline: var(--altcha-checkbox-outline);
  outline-offset: var(--altcha-checkbox-outline-offset);
}
.altcha-button > .altcha-spinner, .altcha-button > svg {
  height: 20px;
  width: 20px;
}
.altcha-button-secondary {
  background: transparent;
  border-color: var(--altcha-color-neutral);
  color: var(--altcha-color-neutral-content);
}
.altcha-input {
  background: var(--altcha-input-background-color);
  border: var(--altcha-input-border-width) solid var(--altcha-color-neutral);
  border-radius: var(--altcha-input-border-radius);
  color: var(--altcha-input-color);
  flex-grow: 1;
  font-size: 1rem;
  min-width: 0;
  padding: 0.25rem;
  width: auto;
}
.altcha-input:focus {
  border-color: var(--altcha-color-primary);
  outline: var(--altcha-checkbox-outline);
  outline-offset: var(--altcha-checkbox-outline-offset);
}
.altcha-spinner {
  animation: altcha-rotate 0.6s linear infinite;
  border-radius: 100%;
  border: var(--altcha-checkbox-border-width) solid var(--altcha-spinner-color);
  border-bottom-color: transparent;
  border-right-color: transparent;
  opacity: 0.7;
}
.altcha-popover {
  background-color: var(--altcha-color-base);
  border: var(--altcha-border-width) solid var(--altcha-border-color);
  border-radius: var(--altcha-border-radius);
  color: var(--altcha-color-base-content);
  filter: var(--altcha-shadow);
  position: absolute;
  left: calc(var(--altcha-padding) / 2);
  max-width: calc(var(--altcha-max-width) - var(--altcha-padding));
  top: calc(var(--altcha-padding) + var(--altcha-checkbox-size) + var(--altcha-popover-arrow-size));
  z-index: var(--altcha-z-index-popover);
}
.altcha-popover-arrow {
  border: var(--altcha-popover-arrow-size) solid transparent;
  border-bottom-color: var(--altcha-popover-color);
  content: "";
  height: 0;
  left: calc(var(--altcha-checkbox-size) / 2);
  position: absolute;
  top: calc(var(--altcha-popover-arrow-size) * -2);
  width: 0;
}
.altcha-popover-content {
  max-height: 100dvh;
  overflow: auto;
  padding: var(--altcha-padding);
}
.altcha-popover[data-top=true][data-display=standard] {
  bottom: calc(100% - (var(--altcha-padding) - var(--altcha-popover-arrow-size)));
  top: auto;
}
.altcha-popover[data-top=true][data-display=standard] .altcha-popover-arrow {
  border-bottom-color: transparent;
  border-top-color: var(--altcha-popover-color);
  bottom: calc(var(--altcha-popover-arrow-size) * -2);
  top: auto;
}
.altcha-popover[data-variant=error] {
  --altcha-popover-color: var(--altcha-color-error);
  background-color: var(--altcha-color-error);
  border-color: var(--altcha-color-error);
  color: var(--altcha-color-error-content);
}
.altcha-popover[data-variant=error] .altcha-popover-content {
  padding: calc(var(--altcha-padding) / 1.5) var(--altcha-padding);
}
.altcha-popover[data-display=overlay] {
  animation: altcha-overlay-slidein 0.5s forwards;
  left: 50%;
  position: fixed;
  top: 45%;
  transform: translate(-50%, -50%);
  width: var(--altcha-max-width);
  z-index: var(--altcha-z-index);
}
.altcha-popover[data-display=bottomsheet] {
  animation: altcha-bottomsheet-slideup 0.5s forwards;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border-bottom: 0;
  bottom: -100%;
  left: 50%;
  position: fixed;
  top: auto;
  transform: translate(-50%, 0);
  width: var(--altcha-max-width);
  z-index: var(--altcha-z-index);
}
.altcha-popover[data-display=bottomsheet] .altcha-popover-content {
  padding-bottom: calc(var(--altcha-padding) * 2);
}
.altcha-popover-backdrop {
  background: var(--altcha-color-base-content);
  bottom: 0;
  left: 0;
  opacity: 0.1;
  position: fixed;
  right: 0;
  top: 0;
  transition: opacity 0.5s;
  z-index: var(--altcha-z-index);
}
.altcha-popover-close {
  color: var(--altcha-color-base-content);
  cursor: pointer;
  display: inline-block;
  font-size: 1rem;
  height: 1.25rem;
  line-height: 0.95;
  position: absolute;
  right: 0;
  text-align: center;
  text-shadow: 0 0 1px var(--altcha-color-base);
  top: -1.5rem;
  width: 1.25rem;
  z-index: var(--altcha-z-index);
}
[dir=rtl] .altcha-popover {
  left: auto;
  right: calc(var(--altcha-padding) / 2);
}
[dir=rtl] .altcha-popover-arrow {
  left: auto;
  right: calc(var(--altcha-checkbox-size) / 2);
}
[dir=rtl] .altcha-popover-close {
  left: 0;
  right: auto;
}
.altcha-popover[data-display=bottomsheet] .altcha-footer, .altcha-popover[data-display=overlay] .altcha-footer {
  align-items: center;
  justify-content: center;
  padding-top: 1rem;
  gap: 0.5rem;
}
.altcha-popover[data-display=bottomsheet] .altcha-footer svg, .altcha-popover[data-display=overlay] .altcha-footer svg {
  height: 18px;
  width: 18px;
  vertical-align: middle;
}
.altcha-code-challenge > form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.altcha-code-challenge-title {
  font-weight: 600;
}
.altcha-code-challenge-text {
  font-size: 0.85rem;
}
.altcha-code-challenge-image {
  background: white;
  border: var(--altcha-input-border-width) solid var(--altcha-color-neutral);
  border-radius: var(--altcha-input-border-radius);
  object-fit: contain;
  height: 50px;
}
.altcha-code-challenge-row {
  display: flex;
  gap: 0.5rem;
}
.altcha-code-challenge-buttons {
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: var(--altcha-padding);
  justify-content: space-between;
}
.altcha-code-challenge-buttons button {
  justify-content: center;
  width: 100%;
}
.altcha-checkbox {
  cursor: pointer;
  height: var(--altcha-checkbox-size);
  position: relative;
  width: var(--altcha-checkbox-size);
}
.altcha-checkbox input {
  appearance: none;
  background: var(--altcha-input-background-color);
  border: var(--altcha-checkbox-border-width, 2px) solid var(--altcha-checkbox-border-color);
  border-radius: var(--altcha-checkbox-border-radius);
  cursor: pointer;
  height: var(--altcha-checkbox-size);
  left: 0;
  margin: 0;
  padding: 0;
  position: absolute;
  top: 0;
  width: var(--altcha-checkbox-size);
}
.altcha-checkbox input:before {
  border-radius: var(--altcha-checkbox-border-radius);
  content: "";
  width: 100%;
  height: 100%;
  background: var(--altcha-color-neutral);
  display: block;
  transform: scale(0);
}
.altcha-checkbox input:checked {
  background-color: var(--altcha-color-success);
  border-color: var(--altcha-color-success);
}
.altcha-checkbox input:checked::before {
  background-color: var(--altcha-color-success);
  opacity: 0;
  transform: scale(2.2);
  transition: all var(--altcha-checkbox-transition-duration) ease;
  transition-delay: 0.1s;
}
.altcha-checkbox svg {
  --altcha-radio-svg-size: calc(var(--altcha-checkbox-size) * 0.5);
  --altcha-radio-svg-offset: calc(var(--altcha-checkbox-size) * 0.25);
  fill: none;
  left: var(--altcha-radio-svg-offset);
  height: var(--altcha-radio-svg-size);
  opacity: 0;
  position: absolute;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 16px;
  stroke-dashoffset: 16px;
  top: var(--altcha-radio-svg-offset);
  transform: translate3d(0, 0, 0);
  width: var(--altcha-radio-svg-size);
}
.altcha-checkbox input:checked + svg {
  color: var(--altcha-color-success-content);
  opacity: 1;
  stroke-dashoffset: 0;
  transition: all var(--altcha-checkbox-transition-duration) ease;
  transition-delay: 0.1s;
}
.altcha-checkbox-spinner {
  display: none;
  left: 0;
  height: var(--altcha-checkbox-size);
  position: absolute;
  top: 0;
  width: var(--altcha-checkbox-size);
}
.altcha-checkbox[data-loading=true] input {
  appearance: none;
  opacity: 0;
  pointer-events: none;
}
.altcha-checkbox[data-loading=true] .altcha-checkbox-spinner {
  display: block;
}
.altcha-checkbox-native {
  height: var(--altcha-checkbox-size);
  position: relative;
  width: var(--altcha-checkbox-size);
}
.altcha-checkbox-native input {
  height: var(--altcha-checkbox-size);
  margin: 0;
  width: var(--altcha-checkbox-size);
}
.altcha-checkbox-native-spinner {
  display: none;
  left: 0;
  height: var(--altcha-checkbox-size);
  position: absolute;
  top: 0;
  width: var(--altcha-checkbox-size);
}
.altcha-checkbox-native[data-loading=true] input {
  appearance: none;
  opacity: 0;
  pointer-events: none;
}
.altcha-checkbox-native[data-loading=true] .altcha-checkbox-native-spinner {
  display: block;
}
.altcha-switch {
  align-items: center;
  border-radius: var(--altcha-switch-border-radius);
  background-color: var(--altcha-switch-background-color);
  display: flex;
  height: var(--altcha-switch-height);
  padding: var(--altcha-switch-padding);
  position: relative;
  width: var(--altcha-switch-width);
}
.altcha-switch:focus-within {
  outline: var(--altcha-checkbox-outline);
  outline-offset: var(--altcha-checkbox-outline-offset);
}
.altcha-switch input {
  appearance: none;
  cursor: pointer;
  height: 100%;
  left: 0;
  opacity: 0;
  position: absolute;
  top: 0;
  width: 100%;
}
.altcha-switch-toggle {
  align-items: center;
  background-color: var(--altcha-switch-toggle-color);
  border-radius: var(--altcha-switch-toggle-border-radius);
  cursor: pointer;
  display: flex;
  height: var(--altcha-switch-toggle-size);
  justify-content: center;
  left: var(--altcha-switch-padding);
  position: absolute;
  transition: width 150ms ease-out, left 150ms ease-out;
  width: var(--altcha-switch-toggle-size);
}
.altcha-switch-spinner {
  display: none;
  height: var(--altcha-switch-toggle-size);
  width: var(--altcha-switch-toggle-size);
}
.altcha-switch[data-loading=true] {
  pointer-events: none;
}
.altcha-switch[data-loading=true] .altcha-switch-spinner {
  display: block;
}
.altcha-switch[data-loading=true] .altcha-switch-toggle {
  background-color: transparent;
  left: calc(50% - var(--altcha-switch-toggle-size) / 2);
}
[data-state=verified] .altcha-switch {
  --altcha-switch-background-color: var(--altcha-color-success);
}
[data-state=verified] .altcha-switch-toggle {
  background-color: var(--altcha-color-success-content);
  left: calc(100% - var(--altcha-switch-height) + var(--altcha-switch-padding));
}
[dir=rtl] .altcha-switch-toggle {
  left: calc(100% - var(--altcha-switch-height) + var(--altcha-switch-padding));
}
[dir=rtl][data-state=verified] .altcha-switch-toggle {
  left: var(--altcha-switch-padding);
}
.altcha-floating-arrow {
  border: 6px solid transparent;
  border-bottom-color: var(--altcha-border-color);
  content: "";
  height: 0;
  left: 12px;
  position: absolute;
  top: -12px;
  width: 0;
}
.altcha-overlay-backdrop {
  bottom: 0;
  left: 0;
  position: fixed;
  right: 0;
  top: 0;
  transition: opacity var(--altcha-transition-duration);
  z-index: var(--altcha-z-index);
}
.altcha-overlay-close {
  display: inline-block;
  color: currentColor;
  cursor: pointer;
  font-size: 1rem;
  height: 1rem;
  line-height: 0.85;
  position: absolute;
  right: 0;
  text-align: center;
  text-shadow: 0 0 1px var(--altcha-color-base);
  top: -1.5rem;
  width: 1rem;
  z-index: var(--altcha-z-index);
}
.altcha[data-display=overlay] {
  animation: altcha-overlay-slidein var(--altcha-transition-duration) forwards;
  filter: var(--altcha-shadow);
  left: 50%;
  opacity: 0;
  position: fixed;
  top: 45%;
  transform: translate(-50%, -50%);
  z-index: var(--altcha-z-index);
}
.altcha[data-display=overlay] .altcha-main {
  width: var(--altcha-max-width);
}
.altcha[data-display=floating] {
  display: none;
  filter: var(--altcha-shadow);
  left: var(--altcha-floating-left, -100%);
  position: fixed;
  top: var(--altcha-floating-top, -100%);
  z-index: var(--altcha-z-index);
}
.altcha[data-display=floating] .altcha-main {
  width: var(--altcha-max-width);
}
.altcha[data-display=floating][data-floating-position=top] .altcha-floating-arrow {
  border-bottom-color: transparent;
  border-top-color: var(--altcha-border-color);
  bottom: -12px;
  top: auto;
}
.altcha[data-display=floating][data-visible] {
  display: flex;
}
.altcha[data-display=bar] {
  bottom: -100%;
  filter: var(--altcha-shadow);
  left: 0;
  position: fixed;
  right: 0;
  transition: bottom var(--altcha-transition-duration), top var(--altcha-transition-duration);
  z-index: var(--altcha-z-index);
}
.altcha[data-display=bar] .altcha-main {
  align-items: center;
  border-radius: 0;
  border-width: var(--altcha-border-width) 0 0 0;
  flex-direction: row;
  max-width: 100% !important;
}
.altcha[data-display=bar] .altcha-main > * {
  width: auto;
}
.altcha[data-display=bar][data-placement=top] {
  bottom: auto;
  top: -100%;
}
.altcha[data-display=bar][data-placement=top] .altcha-main {
  border-width: 0 0 var(--altcha-border-width) 0;
}
.altcha[data-display=bar][data-placement=bottom]:not([data-state=unverified]) {
  bottom: 0;
}
.altcha[data-display=bar][data-placement=top]:not([data-state=unverified]) {
  top: 0;
}
.altcha[data-display=invisible] {
  display: none;
}

@keyframes altcha-rotate {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}
@keyframes altcha-bottomsheet-slideup {
  100% {
    bottom: 0;
  }
}
@keyframes altcha-overlay-slidein {
  100% {
    opacity: 1;
    top: 50%;
  }
}`),$altcha.algorithms.set("SHA-256",()=>new Nn),$altcha.algorithms.set("SHA-384",()=>new Nn),$altcha.algorithms.set("SHA-512",()=>new Nn),$altcha.algorithms.set("PBKDF2/SHA-256",()=>new Dn),$altcha.algorithms.set("PBKDF2/SHA-384",()=>new Dn),$altcha.algorithms.set("PBKDF2/SHA-512",()=>new Dn),Li}Ns();const js=Gt.forwardRef(function({challengeUrl:gr,onError:br,onVerified:rt},Yr){const nt=Gt.useRef(null),[ht,Be]=Gt.useState(null);return Gt.useImperativeHandle(Yr,()=>({reset(){nt.current?.reset(),Be(null)},get value(){return ht},async verify(){return(await nt.current?.verify())?.payload??null}}),[ht]),Gt.useEffect(()=>{const Dt=nt.current;if(!Dt)return;const mr=Gr=>{const kt=Gr.detail;kt?.state==="verified"&&kt.payload?(Be(kt.payload),rt?.()):kt?.state==="error"&&(Be(null),br?.())};return Dt.addEventListener("statechange",mr),()=>Dt.removeEventListener("statechange",mr)},[br,rt]),Gt.createElement("altcha-widget",{configuration:JSON.stringify({challenge:gr,display:"standard",hideFooter:!0,hideLogo:!0}),ref:nt,style:{"--altcha-border-color":"var(--color-divider)","--altcha-border-radius":"var(--radius-control)","--altcha-checkbox-border-color":"var(--color-divider-strong)","--altcha-checkbox-border-radius":"var(--radius-control)","--altcha-checkbox-outline":"none","--altcha-checkbox-size":"20px","--altcha-checkbox-transition-duration":"0s","--altcha-color-base":"var(--color-surface-raised)","--altcha-color-base-content":"var(--color-foreground)","--altcha-color-primary":"#dc7036","--altcha-color-success":"oklch(0.6 0.1 145)","--altcha-max-width":"100%","--altcha-padding":"0.625rem","--altcha-spinner-color":"var(--color-text-tertiary)",fontSize:"0.875rem",width:"100%"}})});export{js as default};
