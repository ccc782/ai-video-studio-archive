// ADuDir: shared static source-unit boundary. Never evaluate template code in the main process or engine.
import { parse } from 'acorn';
export function sourceNodes(node) {
  const result = [], stack = [node];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    if (current.type) { result.push(current); if (result.length > 250000) throw new Error('场景源码结构过大'); }
    for (const value of Object.values(current)) {
      if (Array.isArray(value)) { for (const child of value) if (child?.type) stack.push(child); }
      else if (value?.type) stack.push(value);
    }
  }
  return result;
}
export function sourceProgramUnits(text, groups) {
  const program = parse(text, { ecmaVersion: 'latest', sourceType: 'script' }), units = [];
  for (const block of program.body.filter(node => node.type === 'BlockStatement')) {
    const calls = block.body.filter(node => node.type === 'ExpressionStatement').map(node => node.expression)
      .filter(node => node.type === 'CallExpression' && node.callee.type === 'ArrowFunctionExpression'
        && node.callee.params.map(p => p.name).join(',') === 'OUTPUT_SCENE,OUTPUT_FRAME,OUTPUT_TC,FORWARD_S'
        && node.arguments.map(p => p.name).join(',') === 'Scene,setFrame,tc,S');
    if (calls.length === 1) units.push(calls[0].callee.body);
  }
  if (units.length !== groups.length) throw new Error('场景源代码不符合已识别的模板版本');
  const checked = units.map((unit, index) => {
    const outer = unit.body.flatMap(node => node.type === 'VariableDeclaration' ? node.declarations : []).find(node => node.id.name === 'outer'
      && node.init?.type === 'NewExpression' && node.init.callee.name === 'OUTPUT_SCENE');
    if (!outer || outer.init.arguments[0]?.value !== groups[index].sourceStart) throw new Error('场景声明与源单元身份不一致');
    return unit;
  });
  return { program, units:checked };
}
export function sourceUnits(text, groups) { return sourceProgramUnits(text, groups).units; }
