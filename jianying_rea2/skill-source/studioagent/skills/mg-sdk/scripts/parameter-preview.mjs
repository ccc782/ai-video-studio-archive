import {createHash} from 'node:crypto';

// Vary one parameter at a time. Unchanged samples are evidence about these frames only.
function alternateValue(rule, old, control) {
  if (rule.enum) return rule.enum.find(value => JSON.stringify(value) !== JSON.stringify(old));
  if (rule.type === 'boolean') return !old;
  if (rule.type === 'string') {
    if (control === 'color' || rule.pattern) return String(old).toLowerCase() === '#ff0000' ? '#00ff00' : '#ff0000';
    const chars = [...String(old ?? '')], limit = rule.maxLength ?? Math.max(chars.length + 1, rule.minLength ?? 1);
    const value = chars.slice(0, limit);
    if (value.length < limit) value.push('M');
    else if (limit) value[0] = value[0] === 'M' ? 'G' : 'M';
    while (value.length < (rule.minLength ?? 0) && value.length < limit && value.length < 65536) value.push('M');
    return value.join('');
  }
  if (rule.type === 'number' || rule.type === 'integer') {
    const lower = rule.type === 'integer' ? Math.ceil(rule.minimum ?? -Infinity) : rule.minimum ?? -Infinity;
    const upper = rule.type === 'integer' ? Math.floor(rule.maximum ?? Infinity) : rule.maximum ?? Infinity;
    return [lower, upper, (old ?? 0) + 1, (old ?? 0) - 1].find(n => Number.isFinite(n) && n >= lower && n <= upper && n !== old);
  }
  if (rule.type === 'array' && Array.isArray(old) && rule.items?.type === 'string') {
    const value = [...old];
    if (!value.length && rule.maxItems === 0) return;
    const text = alternateValue(rule.items,value[0]);
    if (text !== undefined) {value[0] = text; return value;}
  }
}

export function parameterPlan(description, {includeInternal = false} = {}) {
  const variants = [], untested = [];
  const controls = new Map(description.fields.map(field => [field.key,field.control]));
  const properties = description.parameter_schema.properties ?? {};
  const keys = [...controls.keys()];
  if (includeInternal) keys.push(...Object.keys(properties).filter(key => !controls.has(key)));
  for (const key of keys) {
    const old = description.parameters[key];
    const value = alternateValue(properties[key],old,controls.get(key));
    if (variants.length >= 32 || value === undefined || JSON.stringify(old) === JSON.stringify(value)) {
      if (controls.has(key)) untested.push(key);
      continue;
    }
    variants.push({key, exposed:controls.has(key), params:{...description.parameters,[key]:value}});
  }
  return {variants, untested};
}

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pixelHash = async (decode, png) => {
  const {width,height,data} = await decode(png);
  for (let i=3; i<data.length; i+=4) if (!data[i]) data[i-3] = data[i-2] = data[i-1] = 0;
  return width+'x'+height+':'+hash(data);
};

export async function inspectParameterFrames({plan, request, indices, forwardHashes, open, decode, signal, requireExecution}) {
  const result = {sampleFrames:indices, changedAtFrame:{}, noChangeObserved:[], untested:[...plan.untested]};
  signal?.throwIfAborted();
  if (!plan.variants.length) return result;
  const sample = async (params, visit) => {
    signal?.throwIfAborted();
    const surface = await open({...request, params});
    try {
      for (const index of indices) {
        signal?.throwIfAborted();
        await surface.present(Math.ceil(index * 1e6 / request.fps));
        await visit(index, surface);
      }
    } finally {await surface.close();}
  };
  const baseline = new Map();
  if (plan.variants.some(v => v.exposed)) {
    // Reuse required keyframes when available. Optional captures use their own surface:
    // a failed capture invalidates the SDK surface for subsequent present() calls.
    try {
      if (!forwardHashes) {
        forwardHashes = new Map();
        await sample(request.params,async (i,s) => {forwardHashes.set(i,hash(await s.capture()));});
      }
      await sample(request.params, async (i,s) => {
        const png = await s.capture(), fingerprint = hash(png);
        if (forwardHashes.get(i) === fingerprint)
          baseline.set(i,{png:fingerprint,pixels:await pixelHash(decode,png)});
      });
    } catch (error) {
      signal?.throwIfAborted();
      baseline.clear();
    }
  }
  if (!requireExecution && !baseline.size) {
    result.untested.push(...plan.variants.map(v => v.key));
    return result;
  }
  for (const {key,exposed,params} of plan.variants) {
    try {
      let changed, unreadable = false;
      await sample(params,async (i,s) => {
        const expected = baseline.get(i);
        if (!exposed || changed !== undefined || !expected) return;
        try {
          const png = await s.capture();
          if (hash(png) !== expected.png && await pixelHash(decode,png) !== expected.pixels) changed = i;
        } catch (error) {
          signal?.throwIfAborted();
          unreadable = true;
        }
      });
      if (!exposed) continue;
      if (changed !== undefined) result.changedAtFrame[key] = changed;
      else if (!unreadable && baseline.size === indices.length) result.noChangeObserved.push(key);
      else result.untested.push(key);
    } catch (error) {
      if (signal?.aborted || requireExecution) throw error;
      if (exposed) result.untested.push(key);
    }
  }
  return result;
}
