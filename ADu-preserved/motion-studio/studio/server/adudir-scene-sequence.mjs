// ADuDir: semantic scene windows are checked against engine-discovered source bytes, never trusted renderer declarations.
import {readSourceControls} from './adudir-source-text.mjs';
import {sceneGroups,checkSceneSequenceOp} from '../../src/adudir-scene-sequence.mjs';
/** @param {new (...args:any[]) => Error} [ErrorType] */
export async function verifySceneSequence(root,film,ops,ErrorType=Error){
 const sequence=ops.filter(op=>op.op==='sceneSequence');if(!sequence.length)return;
 if(sequence.length!==1||ops.length!==1)throw new ErrorType('场景编排须作为一次独立编辑提交','invalid');
 const op=sequence[0];checkSceneSequenceOp(op);
 const source=await readSourceControls(root,film,op.clip);
 if(!source||source.src!==op.src||source.base!==op.base)throw new ErrorType('场景源文件已有新修改，请刷新后重新编排','conflict');
 const groups=sceneGroups(source);
 if(groups.length!==op.groups.length||groups.some((g,i)=>['id','label','start','end'].some(k=>g[k]!==op.groups[i]?.[k])))throw new ErrorType('场景声明已经变化，请重新编排','conflict');
}
