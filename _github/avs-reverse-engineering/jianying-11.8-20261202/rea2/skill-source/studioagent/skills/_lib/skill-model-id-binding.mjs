// Declarative, page-local address checks. The Skill owns the fields and XML vocabulary.
const field = v => typeof v === 'string' && /^[a-zA-Z][a-zA-Z0-9_]*$/.test(v)
  && !['constructor', 'prototype', '__proto__'].includes(v);
export function compileSkillModelIdBindings(declarations, input) {
  if (declarations === undefined) return [];
  if (!Array.isArray(declarations) || !declarations.length || declarations.length > 16) throw new Error('skill_model_id_bindings_invalid');
  return declarations.map(d => {
    if (!d || Object.keys(d).some(k => !['inputXml', 'element', 'outputArray', 'fields'].includes(k))
      || !field(d.inputXml) || !field(d.element) || !field(d.outputArray) || !Array.isArray(d.fields)
      || d.fields.length > 8 || !d.fields.every(field) || typeof input?.[d.inputXml] !== 'string') {
      throw new Error('skill_model_id_binding_invalid');
    }
    const xml = input[d.inputXml];
    if (xml.length > 1024 * 1024) throw new Error('skill_model_id_binding_input_limit');
    // Source XML emits empty address elements; absent IDs (read-only context) are not writable.
    const ids = new Set([...xml.replace(/<!--[\s\S]*?-->/g, '').matchAll(
      new RegExp(`<${d.element}\\b[^>]*\\bid="([^"<>]+)"[^>]*\\/>`, 'g'))].map(m => m[1]));
    return { ...d, ids };
  });
}
export function validateSkillModelIdBindings(result, bindings) {
  const issues = [];
  for (const binding of bindings) {
    const rows = result[binding.outputArray];
    if (!Array.isArray(rows)) continue; // Base schema owns required/optional fields.
    for (let i = 0; i < rows.length && issues.length < 16; i++) {
      for (const key of binding.fields.length ? binding.fields : [null]) {
        const id = key === null ? rows[i] : rows[i]?.[key];
        if (!binding.ids.has(id)) issues.push(`id_binding: ${binding.outputArray}[${i}]${key ? '.' + key : ''} must copy an existing ${binding.element} id from input.${binding.inputXml}; do not invent or substitute an address.`);
      }
    }
  }
  return issues.slice(0, 16);
}
