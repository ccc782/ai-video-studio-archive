import * as walk from "acorn-walk";
// acorn-walk's default base skips JSX-specific nodes, which would leave parts
// of MG code unvalidated.
export const jsxWalkBase = {
    ...walk.base,
    JSXAttribute(node, state, callback) {
        const jsxNode = node;
        if (jsxNode.value)
            callback(jsxNode.value, state);
    },
    JSXClosingElement() { },
    JSXClosingFragment() { },
    JSXElement(node, state, callback) {
        const jsxNode = node;
        if (jsxNode.openingElement)
            callback(jsxNode.openingElement, state);
        for (const child of jsxNode.children || []) {
            callback(child, state);
        }
        if (jsxNode.closingElement)
            callback(jsxNode.closingElement, state);
    },
    JSXEmptyExpression() { },
    JSXExpressionContainer(node, state, callback) {
        const jsxNode = node;
        if (jsxNode.expression)
            callback(jsxNode.expression, state);
    },
    JSXFragment(node, state, callback) {
        const jsxNode = node;
        for (const child of jsxNode.children || []) {
            callback(child, state);
        }
    },
    JSXIdentifier() { },
    JSXMemberExpression(node, state, callback) {
        const jsxNode = node;
        if (jsxNode.object)
            callback(jsxNode.object, state);
        if (jsxNode.property)
            callback(jsxNode.property, state);
    },
    JSXNamespacedName() { },
    JSXOpeningElement(node, state, callback) {
        const jsxNode = node;
        for (const attr of jsxNode.attributes || []) {
            callback(attr, state);
        }
    },
    JSXOpeningFragment() { },
    JSXSpreadAttribute(node, state, callback) {
        const jsxNode = node;
        if (jsxNode.argument)
            callback(jsxNode.argument, state);
    },
    JSXText() { },
};
export function getJsxTagName(node) {
    if (!node)
        return null;
    if (node.type === "JSXIdentifier") {
        return node.name ?? null;
    }
    return null;
}
export function getJsxAttributeName(node) {
    if (!node)
        return null;
    if (node.type === "JSXIdentifier") {
        return node.name ?? null;
    }
    return null;
}
