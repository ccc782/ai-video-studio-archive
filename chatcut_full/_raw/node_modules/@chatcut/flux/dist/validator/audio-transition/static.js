import { runScriptStaticChecks } from "../script-static.js";
function checkStructure(code) {
    const errors = [];
    if (/class\s+[A-Za-z_$][\w$]*\s+extends\s+EffectProcessor\b/.test(code))
        errors.push("Audio Transition code mounts an audio graph; it must not define a pixel EffectProcessor class");
    if (!/export\s+default\s+(?:async\s+)?function\b/.test(code) &&
        !/export\s+default\s+[A-Za-z_$][\w$]*\s*;?/.test(code))
        errors.push("Audio Transition module must export a default mount function");
    if (!/\boutgoing\b/.test(code) || !/\bincoming\b/.test(code))
        errors.push("A transition must wire both outgoing and incoming audio into the output");
    return errors;
}
export function validateAudioTransitionCodeStatic(code, _options) {
    return runScriptStaticChecks(code, "Audio Transition", checkStructure);
}
