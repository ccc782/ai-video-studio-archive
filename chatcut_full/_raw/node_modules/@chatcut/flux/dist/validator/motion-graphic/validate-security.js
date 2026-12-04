import * as walk from "acorn-walk";
import { jsxWalkBase } from "./jsx-walk-base.js";
const BLOCKED_GLOBALS = new Set([
    "Remotion",
    "__dirname",
    "__filename",
    "alert",
    "close",
    "confirm",
    "crypto",
    "Crypto",
    "CryptoKey",
    "document",
    "eval",
    "EventSource",
    "fetch",
    "Function",
    "global",
    "globalThis",
    "history",
    "importScripts",
    "indexedDB",
    "localStorage",
    "location",
    "navigator",
    "open",
    "postMessage",
    "process",
    "prompt",
    "queueMicrotask",
    "requestAnimationFrame",
    "requestIdleCallback",
    "require",
    "ServiceWorker",
    "sessionStorage",
    "setImmediate",
    "setInterval",
    "setTimeout",
    "SharedWorker",
    "SubtleCrypto",
    "WebSocket",
    "window",
    "Worker",
    "XMLHttpRequest",
]);
const BLOCKED_MEMBER_PATTERNS = new Set([
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__",
    "__proto__",
    "constructor",
    "innerHTML",
    "insertAdjacentHTML",
    "outerHTML",
    "prototype",
]);
const UNSUPPORTED_FONT_LOADING_APIS = new Set(["loadFont"]);
export function validateSecurity(ast) {
    const errors = [];
    walk.simple(ast, {
        CallExpression(node) {
            if (node.callee.type === "Identifier" &&
                UNSUPPORTED_FONT_LOADING_APIS.has(node.callee.name)) {
                errors.push(`Unsupported font loading API: ${node.callee.name}(). Use fontFamily declarations only; do not load fonts imperatively inside MG code.`);
            }
            if (node.callee.type === "Identifier" &&
                node.callee.name === "Function") {
                errors.push("Function constructor is not allowed");
            }
            if (node.callee.type === "MemberExpression") {
                const callee = node.callee;
                if (callee.property.type === "Identifier" &&
                    callee.property.name === "eval") {
                    errors.push("eval is not allowed");
                }
            }
        },
        Identifier(node) {
            if (BLOCKED_GLOBALS.has(node.name)) {
                errors.push(`Blocked global: "${node.name}" is not allowed`);
            }
        },
        MemberExpression(node) {
            if (node.property.type === "Identifier") {
                if (BLOCKED_MEMBER_PATTERNS.has(node.property.name)) {
                    errors.push(`Blocked property: "${node.property.name}" is not allowed`);
                }
            }
            if (node.property.type === "Literal") {
                if (BLOCKED_MEMBER_PATTERNS.has(String(node.property.value))) {
                    errors.push(`Blocked property: "${node.property.value}" is not allowed`);
                }
            }
        },
        NewExpression(node) {
            if (node.callee.type === "Identifier" &&
                node.callee.name === "Function") {
                errors.push("new Function() is not allowed");
            }
        },
    }, jsxWalkBase);
    return { errors, warnings: [] };
}
