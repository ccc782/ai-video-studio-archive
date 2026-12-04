import { cleanGeneratedScriptCode, runScriptStaticChecks, } from "../script-static.js";
export { cleanGeneratedScriptCode as cleanGeneratedPixelEffectCode };
function checkStructure(code) {
    const errors = [];
    const classes = code.match(/\bclass(?:\s+[A-Za-z_$][\w$]*)?\s+extends\s+EffectProcessor\b/g) ?? [];
    if (classes.length === 0) {
        errors.push("Code must contain a class extending EffectProcessor");
        return errors;
    }
    if (classes.length > 1) {
        errors.push(`Pixel Effect code has ${classes.length} processor classes`);
    }
    if (!/\brender\s*\(/.test(code)) {
        errors.push("Pixel Effect processor must implement render(ctx)");
    }
    if (/\bconstructor\s*\(/.test(code)) {
        errors.push("Do not define a constructor; use initialize() or lazy render() state instead");
    }
    const compiledIds = new Set();
    for (const match of code.matchAll(/\.compileShader\s*\(\s*\{[^}]*id\s*:\s*["']([^"']+)["']/g)) {
        if (match[1])
            compiledIds.add(match[1]);
    }
    for (const match of code.matchAll(/\.renderPass\s*\(\s*\{[^}]*id\s*:\s*["']([^"']+)["']/g)) {
        const id = match[1];
        if (id && !compiledIds.has(id)) {
            errors.push(`renderPass uses id "${id}" without a matching compileShader id`);
        }
    }
    return errors;
}
function checkGlsl(code) {
    const errors = [];
    for (const match of code.matchAll(/(?:fragmentShader|vertexShader)\s*:\s*`([\s\S]*?)`/g)) {
        const glsl = match[1] ?? "";
        if (!/^\s*#version\s+300\s+es/m.test(glsl)) {
            errors.push("GLSL shader must start with '#version 300 es'");
        }
        if (!/void\s+main\s*\(\s*\)/m.test(glsl)) {
            errors.push("GLSL shader must have a void main() function");
        }
        if (/\bsampler2d\b/.test(glsl)) {
            errors.push("GLSL type is 'sampler2D' (capital D), not 'sampler2d'");
        }
        if (/\bVec[234]\b/.test(glsl)) {
            errors.push("GLSL vector types are lowercase: vec2, vec3, vec4");
        }
    }
    return errors;
}
export function validatePixelEffectCodeStatic(code, options) {
    return runScriptStaticChecks(code, "Pixel Effect", (prepared) => {
        const errors = [...checkStructure(prepared)];
        if (errors.length === 0)
            errors.push(...checkGlsl(prepared));
        return errors;
    });
}
