// ADuDir: bounded lexical constant inspection for source controls. Never eval template code, getters or functions.
import { parseExpressionAt } from 'acorn';
import { sourceNodes } from './adudir-source-ast.mjs';
const UNKNOWN = Symbol('not a static value'), forbidden = new Set(['__proto__','prototype','constructor']);
export function staticSourceValues(program) {
  const scopes=new WeakMap(),root={parent:null,bindings:new Map(),fn:true};
  const scope=parent=>({parent,bindings:new Map(),fn:false});
  const declare=(id,init,kind,home)=>{
    if(!id)return;
    if(id.type==='Identifier')home.bindings.set(id.name,{name:id.name,init,kind,scope:home,unsafe:false});
    else for(const n of sourceNodes(id))if(n.type==='Identifier')home.bindings.set(n.name,{name:n.name,init:null,kind:'unknown',scope:home,unsafe:true});
  };
  const walk=(node,home,depth=0)=>{
    if(!node?.type)return;if(depth>256)throw new Error('场景源码作用域嵌套过深');
    if(node.type==='FunctionDeclaration')declare(node.id,node,'function',home);
    if(/FunctionExpression|FunctionDeclaration/.test(node.type)){
      home=scope(home);home.fn=true;
      if(node.type==='FunctionExpression')declare(node.id,node,'function',home);
      for(const p of node.params)declare(p,null,'runtime',home);
    }else if(node.type==='BlockStatement'||['ForStatement','ForInStatement','ForOfStatement','CatchClause'].includes(node.type)){
      home=scope(home);if(node.type==='CatchClause')declare(node.param,null,'runtime',home);
    }
    scopes.set(node,home);
    if(node.type==='VariableDeclaration'){
      let destination=home;if(node.kind==='var')while(!destination.fn&&destination.parent)destination=destination.parent;
      for(const d of node.declarations)declare(d.id,d.init,node.kind,destination);
    }
    if(node.type==='ClassDeclaration')declare(node.id,null,'runtime',home);
    for(const value of Object.values(node))if(Array.isArray(value)){for(const c of value)if(c?.type)walk(c,home,depth+1);}else if(value?.type)walk(value,home,depth+1);
  };
  walk(program,root);
  const find=(name,home)=>{for(let s=home;s;s=s.parent)if(s.bindings.has(name))return s.bindings.get(name);};
  const binding=node=>node?.type==='Identifier'?find(node.name,scopes.get(node)):undefined;
  const rootId=n=>n?.type==='Identifier'?n:n?.type==='MemberExpression'?rootId(n.object):undefined;
  const mark=(b,field,seen=new Set())=>{if(!b||seen.has(b))return;b[field]=true;seen.add(b);if(b.init?.type==='Identifier')mark(binding(b.init),field,seen);};
  let mathOverridden=false;
  // An object that escapes or is mutated is not a fixed palette/constant container.
  for(const n of sourceNodes(program)){
    if(['AssignmentExpression','UpdateExpression'].includes(n.type)){const id=rootId(n.left??n.argument),b=binding(id);mark(b,'unsafe');if(id?.name==='Math'&&!b)mathOverridden=true;if(n.left?.type==='MemberExpression'&&n.left.object.name==='window'&&n.left.property.name==='Math')mathOverridden=true;}
    if(n.type==='ReturnStatement')mark(binding(n.argument),'escaped');
    if(n.type==='Property'&&n.kind==='init')mark(binding(n.value),'escaped');
    if(n.type==='AssignmentExpression')mark(binding(n.right),'escaped');
    if(n.type==='CallExpression'||n.type==='NewExpression')for(const arg of n.arguments){const b=binding(arg);mark(b,'escaped');if(arg.type==='Identifier'&&arg.name==='Math'&&!b)mathOverridden=true;}
  }
  const primitive=v=>v!==UNKNOWN&&!(v&&typeof v==='object');
  const read=(node,home=scopes.get(node),seen=new Set(),depth=0)=>{
    if(!node||depth>100||seen.size>64)return UNKNOWN;
    const next=(n,s=home,visited=seen)=>read(n,s,visited,depth+1);
    switch(node.type){
      case 'Literal':return ['string','number','boolean'].includes(typeof node.value)||node.value===null?node.value:UNKNOWN;
      case 'ParenthesizedExpression':return next(node.expression);
      case 'TemplateLiteral':return node.expressions.length===0?node.quasis[0].value.cooked:UNKNOWN;
      case 'Identifier':{
        const b=find(node.name,home);if(!b)return node.name==='undefined'?undefined:UNKNOWN;
        if(b.kind!=='const'||b.unsafe||seen.has(b))return UNKNOWN;
        const result=read(b.init,b.scope,new Set([...seen,b]),depth+1);return b.escaped&&result&&typeof result==='object'?UNKNOWN:result;
      }
      case 'ObjectExpression':
        if(node.properties.some(p=>p.type!=='Property'||p.computed||p.method||p.kind!=='init'))return UNKNOWN;
        return{node,home,seen};
      case 'ArrayExpression':return{node,home,seen};
      case 'MemberExpression':{
        const key=node.computed?next(node.property):node.property.name;if(typeof key!=='string'&&typeof key!=='number'||forbidden.has(String(key)))return UNKNOWN;
        if(node.object.type==='Identifier'&&node.object.name==='Math'&&!mathOverridden&&!find('Math',home)&&['PI','E','SQRT2','LN2'].includes(String(key)))return Math[key];
        const object=next(node.object);if(!object||typeof object!=='object'||!object.node)return UNKNOWN;
        if(object.node.type==='ArrayExpression')return key==='length'?object.node.elements.length:(typeof key==='number'||/^(0|[1-9][0-9]*)$/.test(key))&&Number.isInteger(Number(key))&&Number(key)>=0?read(object.node.elements[Number(key)],object.home,object.seen,depth+1):UNKNOWN;
        const props=object.node.properties.filter(p=>(p.key.name??p.key.value)===key);return props.length===1?read(props[0].value,object.home,object.seen,depth+1):UNKNOWN;
      }
      case 'UnaryExpression':{
        const v=next(node.argument);if(!primitive(v))return UNKNOWN;
        return node.operator==='+'?Number(v):node.operator==='-'?-Number(v):node.operator==='!'?!v:UNKNOWN;
      }
      case 'BinaryExpression':{
        const a=next(node.left),b=next(node.right);if(!primitive(a)||!primitive(b))return UNKNOWN;
        if(node.operator==='+'&&(typeof a==='string'||typeof b==='string'))return String(a)+String(b);
        if(typeof a!=='number'||typeof b!=='number')return UNKNOWN;
        return node.operator==='+'?a+b:node.operator==='-'?a-b:node.operator==='*'?a*b:node.operator==='/'?a/b:UNKNOWN;
      }
      case 'ConditionalExpression':{const v=next(node.test);return primitive(v)?next(v?node.consequent:node.alternate):UNKNOWN;}
      default:return UNKNOWN;
    }
  };
  const expression=(text,context)=>{
    if(typeof text!=='string'||text.length>500)return UNKNOWN;
    try{const node=parseExpressionAt(text,0,{ecmaVersion:'latest',preserveParens:true});return node.end===text.length?read(node,scopes.get(context)):UNKNOWN;}catch{return UNKNOWN;}
  };
  return{binding,number:node=>{const v=read(node);return typeof v==='number'&&Number.isFinite(v)?v:NaN;},text:node=>{const v=read(node);return typeof v==='string'?v:null;},expression};
}
