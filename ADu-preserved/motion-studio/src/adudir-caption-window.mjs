// ADuDir: one trim/speed visibility contract for engine captions and native gesture feedback.
export const MIN_CAPTION_MS=300;
export const CAPTION_SLACK_MS=60;
/** A word cut through by a clip edge needs at least this much of it played (or 40% of it, for a short one) to show. */
export const STRADDLE_MS=80;
/**
 * ADuDir (对比窗口 11-13 #4: 「本」「模」 dropped at cuts though heard): which played window a word belongs to. `played`:
 * every stretch ([fromMs, untilMs], source ms) the same recording plays in on the film. A word a clip edge cuts through
 * belongs to the window that plays most of it — when its mark sits in a stretch cut away (a recogniser's start often runs
 * early), to the one that plays the rest of it; once, never on two sides. -1: it plays nowhere (enough).
 * @param {number} startMs @param {number} endMs @param {readonly (readonly [number,number])[]} played
 */
export function wordOwner(startMs,endMs,played){
 const len=Math.max(1,endMs-startMs),least=Math.min(STRADDLE_MS,len*.4);
 let best=-1,most=0;
 played.forEach(([a,b],i)=>{const o=Math.min(endMs,b)-Math.max(startMs,a);if(o>most+.5){most=o;best=i;}});
 return most>=least||most>=len-1?best:-1;
}
/**
 * Whether a word (its mark to the next one's, the last to its piece's end) shows in this span: by ownership among the
 * recording's played stretches when the span knows them (`played`, `playedIndex`), else by where its mark starts.
 * @param {number} startMs @param {number} endMs @param {{fromMs:number,durMs:number,speed:number,played?:readonly (readonly [number,number])[],playedIndex?:number}} span
 */
export function wordInSpan(startMs,endMs,span){
 const speed=span.speed>0?span.speed:1,until=span.fromMs+span.durMs*speed;
 if(span.played&&Number.isInteger(span.playedIndex))return wordOwner(startMs,endMs,span.played)===span.playedIndex;
 return startMs>=span.fromMs-CAPTION_SLACK_MS&&startMs<until-CAPTION_SLACK_MS;
}
/** @param {{startMs:number,endMs:number,marks?:readonly {index:number,startMs:number}[]}} piece @param {{fromMs:number,startMs?:number,durMs:number,speed:number,preserveFragments?:boolean,played?:readonly (readonly [number,number])[],playedIndex?:number}} span */
export function captionWindow(piece,span) {
 const speed=span.speed>0?span.speed:1,until=span.fromMs+span.durMs*speed,from=Math.max(piece.startMs,span.fromMs),to=Math.min(piece.endMs,until);
 // ADuDir: automatic scene boundaries do not delete short words or cues; ordinary manual trims keep their policy.
 const mine=span.preserveFragments?to>from:piece.marks?.length?piece.marks.some((m,i,all)=>wordInSpan(m.startMs,all[i+1]?.startMs??piece.endMs,span)):(piece.startMs+piece.endMs)/2>=span.fromMs&&(piece.startMs+piece.endMs)/2<until;
 const cut=from>piece.startMs||to<piece.endMs;
 return{from,to,mine,cut,visible:mine&&to>from&&(span.preserveFragments||!cut||(to-from)/speed>=MIN_CAPTION_MS)};
}
