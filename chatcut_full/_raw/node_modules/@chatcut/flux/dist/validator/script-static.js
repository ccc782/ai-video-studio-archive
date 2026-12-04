import * as acorn from "acorn";
import * as walk from "acorn-walk";
import { transform } from "sucrase";
/** Shared static gates for the script runtimes Flux executes at playback time. */
export const MAX_SCRIPT_CODE_LENGTH = 1_000_000;
const BLOCKED_GLOBALS = new Set([
    "alert",
    "close",
    "confirm",
    "crypto",
    "document",
    "eval",
    "fetch",
    "Function",
    "global",
    "globalThis",
    "history",
    "indexedDB",
    "localStorage",
    "location",
    "navigator",
    "open",
    "process",
    "prompt",
    "require",
    "sessionStorage",
    "setImmediate",
    "setInterval",
    "setTimeout",
    "WebSocket",
    "window",
    "Worker",
    "XMLHttpRequest",
]);
const BLOCKED_MEMBERS = new Set([
    "__proto__",
    "constructor",
    "innerHTML",
    "outerHTML",
    "prototype",
]);
/** Strip a Markdown fence so generated code pasted as prose still validates. */
export function cleanGeneratedScriptCode(code) {
    const block = code.match(/```(?:typescript|javascript|jsx|tsx|js|ts)?\n([\s\S]*?)```/);
    return block?.[1]?.trim() ?? code.trim();
}
export function prepareScript(code) {
    const fixedCode = cleanGeneratedScriptCode(code);
    return {
        code: fixedCode,
        fixes: fixedCode === code.trim() ? [] : ["Stripped Markdown code block"],
    };
}
export function transpileScript(code) {
    try {
        return {
            code: transform(code, {
                transforms: ["typescript"],
                disableESTransforms: true,
            }).code,
            error: null,
        };
    }
    catch (error) {
        return {
            code: null,
            error: `TypeScript transpile error: ${error instanceof Error ? error.message : String(error)}`,
        };
    }
}
/** Blocked globals/members and dynamic imports; label names the asset kind. */
export function checkScriptSecurity(code, label) {
    if (code.length > MAX_SCRIPT_CODE_LENGTH) {
        return [`${label} code exceeds 1,000,000 characters`];
    }
    let ast;
    try {
        ast = acorn.parse(code, { ecmaVersion: 2022, sourceType: "module" });
    }
    catch (error) {
        return [
            `Syntax error: ${error instanceof Error ? error.message : String(error)}`,
        ];
    }
    const errors = [];
    walk.simple(ast, {
        Identifier(node) {
            if (BLOCKED_GLOBALS.has(node.name)) {
                errors.push(`Blocked global: "${node.name}"`);
            }
        },
        ImportExpression(node) {
            if (node.source.type !== "Literal" ||
                typeof node.source.value !== "string")
                errors.push("Module imports must use literal paths");
        },
        MemberExpression(node) {
            const property = node.property;
            const name = property.type === "Identifier"
                ? property.name
                : property.type === "Literal"
                    ? String(property.value)
                    : null;
            if (name && BLOCKED_MEMBERS.has(name)) {
                errors.push(`Blocked property: ".${name}"`);
            }
        },
    });
    return errors;
}
/** Prepare, transpile and run the shared gates, then the caller's own checks. */
export function runScriptStaticChecks(code, label, extraChecks) {
    const prepared = prepareScript(code);
    const transpiled = transpileScript(prepared.code);
    const errors = transpiled.error
        ? [transpiled.error]
        : [
            ...checkScriptSecurity(transpiled.code ?? "", label),
            ...extraChecks(prepared.code),
        ];
    return {
        errors,
        ...(prepared.code !== code.trim() ? { fixedCode: prepared.code } : {}),
        ...(prepared.fixes.length > 0 ? { fixes: prepared.fixes } : {}),
        isValid: errors.length === 0,
        warnings: [],
    };
}
