import * as walk from "acorn-walk";
import { MOTION_GRAPHIC_TOOLKIT_NAMESPACES } from "../../motion-graphic-globals.js";
import { getJsxAttributeName, getJsxTagName, jsxWalkBase, } from "./jsx-walk-base.js";
const SVG_CSS_ONLY_TRANSFORM_FUNCTION_PATTERN = /\b(translateX|translateY|translateZ|translate3d|scaleX|scaleY|scaleZ|scale3d|rotateX|rotateY|rotateZ|rotate3d|perspective)\s*\(/i;
const DATA_URI_PATTERN = /^\s*data:/i;
const CSS_URL_DATA_URI_PATTERN = /url\s*\(\s*(?:["'])?\s*data:/i;
const ASSET_URL_ATTRIBUTE_NAMES = new Set(["poster", "src"]);
const CSS_IMAGE_PROPERTY_NAMES = new Set(["background", "backgroundImage"]);
// These objects exist in the MG sandbox with a fixed surface area, so invalid
// member access is better rejected here than discovered at render time.
const VALID_MEMBERS = {
    console: new Set(["error", "log", "warn"]),
    Easing: new Set([
        "back",
        "bezier",
        "bounce",
        "circle",
        "cubic",
        "ease",
        "elastic",
        "exp",
        "in",
        "inOut",
        "linear",
        "out",
        "poly",
        "quad",
        "sin",
        "step0",
        "step1",
    ]),
    ...Object.fromEntries(Object.entries(MOTION_GRAPHIC_TOOLKIT_NAMESPACES).map(([name, members]) => [
        name,
        new Set(members),
    ])),
    React: new Set([
        "Children",
        "cloneElement",
        "createElement",
        "createRef",
        "forwardRef",
        "Fragment",
        "isValidElement",
        "memo",
        "useCallback",
        "useContext",
        "useEffect",
        "useId",
        "useImperativeHandle",
        "useMemo",
        "useReducer",
        "useRef",
        "useState",
    ]),
};
// Injected as bare globals, which models often try to pull off React instead.
const SUPPORTED_BARE_GLOBALS = new Set([
    "FitText",
    "interpolate",
    "interpolateColors",
    "spring",
    "useCurrentFrame",
    "useVideoConfig",
]);
function getIdentifierName(node) {
    return node?.type === "Identifier" ? node.name : null;
}
function isItemPropsExpression(node) {
    return (node.type === "MemberExpression" &&
        !(node.computed ?? false) &&
        getIdentifierName(node.object) === "item" &&
        getIdentifierName(node.property) === "props");
}
function getPropsPropertyName(node) {
    const propName = node.computed && node.property.type === "Literal"
        ? typeof node.property.value === "string"
            ? node.property.value
            : null
        : getIdentifierName(node.property);
    if (!propName)
        return null;
    if (getIdentifierName(node.object) === "props")
        return propName;
    if (isItemPropsExpression(node.object))
        return propName;
    return null;
}
function isPropsSourceExpression(node) {
    if (getIdentifierName(node) === "props")
        return true;
    if (isItemPropsExpression(node))
        return true;
    if (node.type === "LogicalExpression") {
        const logical = node;
        return isPropsSourceExpression(logical.left);
    }
    return false;
}
function collectObjectPatternPropertyKeys(pattern) {
    const bindings = [];
    for (const prop of pattern.properties) {
        if (prop.type !== "Property")
            continue;
        const key = prop.key;
        const value = prop.value;
        const keyName = key.type === "Identifier"
            ? key.name
            : key.type === "Literal" &&
                typeof key.value === "string"
                ? key.value
                : null;
        const localName = getPatternBindingName(value);
        if (keyName && localName)
            bindings.push({ key: keyName, localName });
    }
    return bindings;
}
function getPatternBindingName(node) {
    if (node.type === "Identifier")
        return node.name;
    if (node.type === "AssignmentPattern") {
        const left = node.left;
        return left.type === "Identifier" ? left.name : null;
    }
    return null;
}
function isIdentifierUsedOutsideRange(code, identifier, start, end) {
    const escaped = escapeRegExp(identifier);
    const pattern = new RegExp(`\\b${escaped}\\b`, "g");
    for (const match of code.matchAll(pattern)) {
        const index = match.index ?? 0;
        if (index < start || index >= end)
            return true;
    }
    return false;
}
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function getInterpolateArgumentError(node, ancestors) {
    if (node.callee.type !== "Identifier" ||
        node.callee.name !== "interpolate") {
        return null;
    }
    if (node.arguments.length < 3) {
        return null;
    }
    const outputRangeNode = resolveStaticNode(node.arguments[2] ?? null, ancestors);
    if (!outputRangeNode || outputRangeNode.type === "ArrayExpression") {
        return null;
    }
    const nextArg = resolveStaticNode(node.arguments[3] ?? null, ancestors);
    if (outputRangeNode.type === "Literal" &&
        typeof outputRangeNode.value === "number" &&
        nextArg?.type === "Literal" &&
        typeof nextArg.value === "number") {
        return `interpolate() outputRange must be an array as the third argument. Received numeric arguments ${outputRangeNode.value}, ${nextArg.value}. Did you mean [${outputRangeNode.value}, ${nextArg.value}]?`;
    }
    return `interpolate() outputRange must be an array as the third argument. Received ${describeNode(outputRangeNode)}.`;
}
function getInterpolateInputRangeError(node, ancestors) {
    if (node.callee.type !== "Identifier" ||
        node.callee.name !== "interpolate") {
        return null;
    }
    const inputRange = getStaticNumberArray(node.arguments[1] ?? null, ancestors);
    if (!inputRange || isStrictlyIncreasing(inputRange)) {
        return null;
    }
    return `interpolate() inputRange must be strictly monotonically increasing. Received: [${inputRange.join(", ")}].`;
}
function getInterpolateOutputRangeValueError(node, ancestors) {
    if (node.callee.type !== "Identifier" ||
        node.callee.name !== "interpolate") {
        return null;
    }
    const outputRangeNode = resolveStaticNode(node.arguments[2] ?? null, ancestors);
    if (!outputRangeNode || outputRangeNode.type !== "ArrayExpression") {
        return null;
    }
    const elements = outputRangeNode.elements;
    for (let index = 0; index < elements.length; index += 1) {
        const element = elements[index];
        if (!element) {
            return `interpolate() outputRange must contain only finite numbers. Element ${index} is empty.`;
        }
        const nonNumberDescription = getStaticNonNumberDescription(element, ancestors);
        if (nonNumberDescription) {
            return `interpolate() outputRange must contain only finite numbers. Element ${index} is ${nonNumberDescription}.`;
        }
    }
    return null;
}
function getStaticNonNumberDescription(node, ancestors) {
    if (node.type === "SpreadElement") {
        return null;
    }
    if (getStaticNumber(node, ancestors) !== null) {
        return null;
    }
    const resolved = resolveStaticNode(node, ancestors);
    if (!resolved)
        return null;
    switch (resolved.type) {
        case "ArrayExpression":
        case "ArrowFunctionExpression":
        case "FunctionDeclaration":
        case "FunctionExpression":
        case "ObjectExpression":
        case "TemplateLiteral":
            return describeNode(resolved);
        case "Literal":
            return typeof resolved.value === "number"
                ? null
                : describeNode(resolved);
        default:
            return null;
    }
}
function getInterpolateRangeLengthError(node, ancestors) {
    if (node.callee.type !== "Identifier" ||
        node.callee.name !== "interpolate") {
        return null;
    }
    const inputRangeLength = getStaticArrayLength(node.arguments[1] ?? null, ancestors);
    const outputRangeLength = getStaticArrayLength(node.arguments[2] ?? null, ancestors);
    if (inputRangeLength === null ||
        outputRangeLength === null ||
        inputRangeLength === outputRangeLength) {
        return null;
    }
    return `interpolate() inputRange and outputRange must have the same length. Received lengths ${inputRangeLength} and ${outputRangeLength}.`;
}
const INTERPOLATE_OPTION_KEYS = new Set([
    "easing",
    "extrapolateLeft",
    "extrapolateRight",
]);
function getInterpolateOptionsWarning(node) {
    if (node.callee.type !== "Identifier" ||
        node.callee.name !== "interpolate") {
        return null;
    }
    const options = node.arguments[3];
    if (options?.type !== "ObjectExpression")
        return null;
    for (const property of options.properties) {
        if (property.type !== "Property" || property.computed)
            continue;
        const key = property.key.type === "Identifier"
            ? property.key.name
            : String(property.key.value);
        if (!INTERPOLATE_OPTION_KEYS.has(key)) {
            return `interpolate() has no "${key}" option, so it is ignored. Valid options: easing, extrapolateLeft, extrapolateRight (e.g. { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }).`;
        }
    }
    return null;
}
function getStaticJsxAttributeValue(node) {
    if (!node)
        return null;
    if (node.type === "Literal") {
        const value = node.value;
        return typeof value === "string" ? value : null;
    }
    if (node.type !== "JSXExpressionContainer") {
        return null;
    }
    const expression = node
        .expression;
    if (!expression)
        return null;
    if (expression.type === "Literal") {
        const value = expression.value;
        return typeof value === "string" ? value : null;
    }
    if (expression.type === "TemplateLiteral") {
        const quasis = expression.quasis;
        return (quasis ?? [])
            .map((quasi) => quasi.value?.cooked ?? quasi.value?.raw ?? "")
            .join("${}");
    }
    return null;
}
function getStaticString(node, ancestors, seenIdentifiers = new Set()) {
    if (!node)
        return null;
    if (node.type === "Literal") {
        const value = node.value;
        return typeof value === "string" ? value : null;
    }
    if (node.type === "BinaryExpression") {
        const binary = node;
        if (binary.operator !== "+")
            return null;
        const left = getStaticString(binary.left, ancestors, seenIdentifiers);
        const right = getStaticString(binary.right, ancestors, seenIdentifiers);
        return left !== null && right !== null ? left + right : null;
    }
    if (node.type === "Identifier") {
        const name = node.name;
        if (seenIdentifiers.has(name))
            return null;
        const resolved = resolveStaticBinding(name, ancestors);
        if (!resolved)
            return null;
        const nextSeen = new Set(seenIdentifiers);
        nextSeen.add(name);
        return getStaticString(resolved, ancestors, nextSeen);
    }
    if (node.type === "JSXExpressionContainer") {
        const expression = node
            .expression;
        return getStaticString(expression, ancestors, seenIdentifiers);
    }
    if (node.type === "TemplateLiteral") {
        const template = node;
        let value = "";
        for (let index = 0; index < template.quasis.length; index++) {
            const quasi = template.quasis[index];
            value += quasi?.value.cooked ?? quasi?.value.raw ?? "";
            const expression = template.expressions[index];
            if (!expression)
                continue;
            const resolved = getStaticString(expression, ancestors, seenIdentifiers);
            if (resolved === null)
                return null;
            value += resolved;
        }
        return value;
    }
    return null;
}
function getObjectPropertyName(node) {
    if (node.type === "Identifier")
        return node.name;
    if (node.type === "Literal")
        return String(node.value);
    return null;
}
function getStaticJsxAttributeString(node, ancestors) {
    return getStaticString(node ?? null, ancestors);
}
function isDataUri(value) {
    return DATA_URI_PATTERN.test(value);
}
function isCssDataUri(value) {
    return CSS_URL_DATA_URI_PATTERN.test(value);
}
function getStaticNumber(node, ancestors, seenIdentifiers = new Set()) {
    if (!node)
        return null;
    if (node.type === "Literal") {
        const value = node.value;
        return typeof value === "number" && Number.isFinite(value) ? value : null;
    }
    if (node.type === "UnaryExpression") {
        const unary = node;
        const value = getStaticNumber(unary.argument, ancestors, seenIdentifiers);
        if (value === null)
            return null;
        if (unary.operator === "+")
            return value;
        if (unary.operator === "-")
            return -value;
        return null;
    }
    if (node.type !== "Identifier") {
        return null;
    }
    const name = node.name;
    if (seenIdentifiers.has(name))
        return null;
    const resolved = resolveStaticBinding(name, ancestors);
    if (!resolved)
        return null;
    const nextSeen = new Set(seenIdentifiers);
    nextSeen.add(name);
    return getStaticNumber(resolved, ancestors, nextSeen);
}
function getStaticArrayLength(node, ancestors, seenIdentifiers = new Set()) {
    if (!node)
        return null;
    if (node.type === "ArrayExpression") {
        for (const element of node.elements) {
            if (!element || element.type === "SpreadElement")
                return null;
        }
        return node.elements.length;
    }
    if (node.type !== "Identifier") {
        return null;
    }
    const name = node.name;
    if (seenIdentifiers.has(name))
        return null;
    const resolved = resolveStaticBinding(name, ancestors);
    if (!resolved)
        return null;
    const nextSeen = new Set(seenIdentifiers);
    nextSeen.add(name);
    return getStaticArrayLength(resolved, ancestors, nextSeen);
}
function getStaticNumberArray(node, ancestors, seenIdentifiers = new Set()) {
    if (!node)
        return null;
    if (node.type === "ArrayExpression") {
        const values = [];
        for (const element of node.elements) {
            if (!element || element.type === "SpreadElement")
                return null;
            const value = getStaticNumber(element, ancestors, seenIdentifiers);
            if (value === null)
                return null;
            values.push(value);
        }
        return values;
    }
    if (node.type !== "Identifier") {
        return null;
    }
    const name = node.name;
    if (seenIdentifiers.has(name))
        return null;
    const resolved = resolveStaticBinding(name, ancestors);
    if (!resolved)
        return null;
    const nextSeen = new Set(seenIdentifiers);
    nextSeen.add(name);
    return getStaticNumberArray(resolved, ancestors, nextSeen);
}
function getUnsupportedSvgTransformFunction(transformValue) {
    const match = transformValue.match(SVG_CSS_ONLY_TRANSFORM_FUNCTION_PATTERN);
    return match?.[1] ?? null;
}
function isStrictlyIncreasing(values) {
    for (let i = 1; i < values.length; i += 1) {
        const current = values[i];
        const previous = values[i - 1];
        if (current === undefined || previous === undefined)
            return false;
        if (current <= previous)
            return false;
    }
    return true;
}
function patternContainsIdentifier(node, name) {
    if (!node)
        return false;
    switch (node.type) {
        case "ArrayPattern":
            return node.elements.some((element) => patternContainsIdentifier(element ?? null, name));
        case "AssignmentPattern":
            return patternContainsIdentifier(node.left, name);
        case "Identifier":
            return node.name === name;
        case "ObjectPattern":
            return node.properties.some((prop) => {
                if (prop.type === "Property") {
                    return patternContainsIdentifier(prop.value, name);
                }
                if (prop.type === "RestElement") {
                    return patternContainsIdentifier(prop.argument, name);
                }
                return false;
            });
        case "RestElement":
            return patternContainsIdentifier(node.argument, name);
        default:
            return false;
    }
}
function resolveStaticBinding(name, ancestors) {
    for (let i = ancestors.length - 1; i >= 0; i -= 1) {
        const ancestor = ancestors[i];
        if (!ancestor)
            continue;
        if (ancestor.type === "ArrowFunctionExpression" ||
            ancestor.type === "FunctionDeclaration" ||
            ancestor.type === "FunctionExpression") {
            const params = ancestor.params ?? [];
            if (params.some((param) => patternContainsIdentifier(param, name))) {
                return null;
            }
        }
        if (ancestor.type === "CatchClause") {
            const param = ancestor.param;
            if (patternContainsIdentifier(param ?? null, name)) {
                return null;
            }
        }
        if (ancestor.type !== "BlockStatement" && ancestor.type !== "Program") {
            continue;
        }
        const body = ancestor.type === "Program"
            ? ancestor.body
            : ancestor.body;
        for (const statement of body) {
            if (statement.type !== "VariableDeclaration")
                continue;
            const declarations = statement
                .declarations;
            for (const declaration of declarations) {
                if (!patternContainsIdentifier(declaration.id, name)) {
                    continue;
                }
                if (declaration.id.type !== "Identifier") {
                    return null;
                }
                return declaration.init ? declaration.init : null;
            }
        }
    }
    return null;
}
function resolveStaticNode(node, ancestors, seenIdentifiers = new Set()) {
    if (!node)
        return null;
    if (node.type !== "Identifier") {
        return node;
    }
    const name = node.name;
    if (seenIdentifiers.has(name)) {
        return null;
    }
    const resolved = resolveStaticBinding(name, ancestors);
    if (!resolved) {
        return null;
    }
    const nextSeen = new Set(seenIdentifiers);
    nextSeen.add(name);
    return resolveStaticNode(resolved, ancestors, nextSeen) ?? resolved;
}
function describeNode(node) {
    switch (node.type) {
        case "ArrayExpression":
            return "an array";
        case "ArrowFunctionExpression":
        case "FunctionDeclaration":
        case "FunctionExpression":
            return "a function";
        case "Literal": {
            const value = node.value;
            if (typeof value === "number") {
                return `number literal ${value}`;
            }
            if (typeof value === "string") {
                return `string literal "${value}"`;
            }
            if (typeof value === "boolean") {
                return `boolean literal ${value}`;
            }
            if (value === null) {
                return "null";
            }
            return "a literal";
        }
        case "ObjectExpression":
            return "an object literal";
        case "TemplateLiteral":
            return "a template literal";
        case "UnaryExpression": {
            const unary = node;
            if ((unary.operator === "+" || unary.operator === "-") &&
                unary.argument.type === "Literal" &&
                typeof unary.argument.value === "number") {
                return `number literal ${unary.operator}${unary.argument.value}`;
            }
            return "a unary expression";
        }
        default:
            return `a ${node.type}`;
    }
}
export function validateApiUsage(ast, code, propertyKeys) {
    const errors = [];
    const warnings = [];
    const usedPropKeys = new Set();
    walk.ancestor(ast, {
        CallExpression(node, ancestors) {
            const interpolateErrors = [
                getInterpolateArgumentError(node, ancestors),
                getInterpolateInputRangeError(node, ancestors),
                getInterpolateOutputRangeValueError(node, ancestors),
                getInterpolateRangeLengthError(node, ancestors),
            ];
            for (const error of interpolateErrors) {
                if (error) {
                    errors.push(error);
                }
            }
            // A warning, not an error: isValid also gates rendering saved assets.
            const optionsWarning = getInterpolateOptionsWarning(node);
            if (optionsWarning) {
                warnings.push(optionsWarning);
            }
        },
        JSXOpeningElement(node, ancestors) {
            const opening = node;
            const tagName = getJsxTagName(opening.name) ?? "element";
            for (const attr of opening.attributes ?? []) {
                if (attr.type !== "JSXAttribute")
                    continue;
                const jsxAttr = attr;
                const attrName = getJsxAttributeName(jsxAttr.name);
                if (!attrName || !ASSET_URL_ATTRIBUTE_NAMES.has(attrName))
                    continue;
                const rawValue = getStaticJsxAttributeString(jsxAttr.value, ancestors);
                if (!rawValue || !isDataUri(rawValue))
                    continue;
                errors.push(`${tagName} ${attrName} uses a data: URI. Do not embed image/video bytes directly in MG code. Use a normal URL or an image/video property backed by asset properties instead.`);
            }
        },
        Property(node, ancestors) {
            const property = node;
            const keyName = getObjectPropertyName(property.key);
            if (!keyName || !CSS_IMAGE_PROPERTY_NAMES.has(keyName))
                return;
            const rawValue = getStaticString(property.value, ancestors);
            if (!rawValue || !isCssDataUri(rawValue))
                return;
            errors.push(`${keyName} uses a data: URI. Do not embed image bytes directly in MG code. Use a normal URL or an image property backed by asset properties instead.`);
        },
    }, jsxWalkBase);
    walk.simple(ast, {
        CallExpression(node) {
            if (node.callee.type === "Identifier" && node.callee.name === "loop") {
                errors.push("loop() is not a function. Use the <Loop durationInFrames={N}>...</Loop> component instead.");
            }
            if (node.callee.type === "Identifier" &&
                node.callee.name === "interpolateColor") {
                errors.push("Use interpolateColors (plural), not interpolateColor.");
            }
            if (node.callee.type === "Identifier" &&
                node.callee.name === "interpolate" &&
                node.arguments.length === 2) {
                errors.push("interpolate() called with 2 arguments — missing outputRange. Use: interpolate(value, inputRange, outputRange).");
            }
        },
        JSXOpeningElement(node) {
            const opening = node;
            const tagName = getJsxTagName(opening.name);
            if (tagName === "AbsoluteFill") {
                for (const attr of opening.attributes ?? []) {
                    if (attr.type !== "JSXAttribute")
                        continue;
                    const jsxAttr = attr;
                    if (getJsxAttributeName(jsxAttr.name) !== "style")
                        continue;
                    const container = jsxAttr.value;
                    const expr = container?.expression;
                    if (!expr || expr.type !== "ObjectExpression")
                        continue;
                    const POSITION_PROPS = new Set(["top", "left", "right", "bottom"]);
                    const badProps = [];
                    for (const prop of expr.properties) {
                        if (prop.type !== "Property")
                            continue;
                        const key = prop.key;
                        const keyName = key.type === "Identifier"
                            ? key.name
                            : key.type === "Literal"
                                ? String(key.value)
                                : null;
                        if (keyName && POSITION_PROPS.has(keyName)) {
                            badProps.push(keyName);
                        }
                    }
                    if (badProps.length > 0) {
                        warnings.push(`<AbsoluteFill> ignores style props: ${badProps.join(", ")}. Its inline styles always set top:0/left:0/right:0/bottom:0. Wrap content in a positioned <div> instead.`);
                    }
                }
            }
            if (!tagName || tagName !== tagName.toLowerCase()) {
                return;
            }
            for (const attr of opening.attributes ?? []) {
                if (attr.type !== "JSXAttribute")
                    continue;
                const jsxAttr = attr;
                const attrName = getJsxAttributeName(jsxAttr.name);
                if (attrName !== "transform")
                    continue;
                const rawValue = getStaticJsxAttributeValue(jsxAttr.value);
                if (!rawValue)
                    continue;
                const badFn = getUnsupportedSvgTransformFunction(rawValue);
                if (!badFn)
                    continue;
                errors.push(`SVG transform attribute uses CSS-only function "${badFn}()". Use SVG transform syntax like translate(x, y), scale(sx, sy), or rotate(angle).`);
            }
        },
        LogicalExpression(node) {
            if ((node.operator === "||" || node.operator === "??") &&
                node.left.type === "MemberExpression" &&
                node.left.object.type === "Identifier" &&
                node.left.object
                    .name === "props" &&
                (node.right.type === "Literal" ||
                    node.right.type === "TemplateLiteral")) {
                const prop = node.left.property;
                const propName = prop.type === "Identifier"
                    ? prop.name
                    : String(prop.value);
                warnings.push(`props.${propName} has a hardcoded fallback via "${node.operator}". Remove it — the property system guarantees values are always present via defaultValue.`);
            }
        },
        MemberExpression(node) {
            const usedPropName = getPropsPropertyName(node);
            if (usedPropName) {
                usedPropKeys.add(usedPropName);
            }
            if (node.object.type === "Identifier" &&
                node.property.type === "Identifier" &&
                !node.computed) {
                const objName = node.object.name;
                const propName = node.property.name;
                const validSet = VALID_MEMBERS[objName];
                if (validSet && !validSet.has(propName)) {
                    errors.push(`${objName}.${propName} does not exist. Valid ${objName} members: ${[...validSet].join(", ")}.`);
                }
            }
        },
        SpreadElement(node) {
            if (node.argument.type === "Identifier" &&
                node.argument.name === "AbsoluteFill") {
                errors.push("AbsoluteFill is a component, not a style object. Do not spread it.");
            }
        },
        VariableDeclarator(node) {
            // `const { useCurrentFrame } = React` passes the identifier check (the
            // local binding is declared) yet is undefined at runtime.
            if (node.id.type === "ObjectPattern" &&
                node.init?.type === "Identifier") {
                const objName = node.init.name;
                const validSet = VALID_MEMBERS[objName];
                if (validSet) {
                    for (const prop of node.id.properties) {
                        if (prop.type !== "Property" || prop.computed)
                            continue;
                        const key = getIdentifierName(prop.key);
                        if (key && !validSet.has(key)) {
                            errors.push(`${objName}.${key} does not exist, so destructuring it from ${objName} yields undefined.${SUPPORTED_BARE_GLOBALS.has(key) ? ` ${key} is a global: call it directly without destructuring.` : ""} Valid ${objName} members: ${[...validSet].join(", ")}.`);
                        }
                    }
                }
            }
            if (node.id.type === "ObjectPattern" &&
                node.init &&
                isPropsSourceExpression(node.init)) {
                for (const { key, localName } of collectObjectPatternPropertyKeys(node.id)) {
                    usedPropKeys.add(key);
                    if (!isIdentifierUsedOutsideRange(code, localName, node.start, node.end)) {
                        warnings.push(`props.${key} is read into "${localName}", but that local binding is never used. Remove the unused read or use "${localName}" in the rendered component.`);
                    }
                }
            }
            if (node.id.type === "Identifier" &&
                node.init &&
                node.init.type === "MemberExpression") {
                const key = getPropsPropertyName(node.init);
                if (key) {
                    const localName = node.id.name;
                    usedPropKeys.add(key);
                    if (!isIdentifierUsedOutsideRange(code, localName, node.start, node.end)) {
                        warnings.push(`props.${key} is read into "${localName}", but that local binding is never used. Remove the unused read or use "${localName}" in the rendered component.`);
                    }
                }
            }
            if (node.init &&
                node.init.type === "CallExpression" &&
                node.init.callee.type === "Identifier" &&
                node.init.callee
                    .name === "useVideoConfig" &&
                node.id.type === "ObjectPattern") {
                const pattern = node.id;
                for (const prop of pattern.properties) {
                    if (prop.type === "Property" &&
                        prop.key.type === "Identifier" &&
                        prop.key.name ===
                            "frame") {
                        errors.push("Get frame from useCurrentFrame(), not useVideoConfig().");
                        break;
                    }
                }
            }
        },
    }, jsxWalkBase);
    if (/<img[\s/>]/.test(code)) {
        errors.push("Use Remotion's <Img> component instead of HTML <img>. <Img> handles loading and frame-accurate rendering.");
    }
    // Blink's glyph advance + letter-spacing in vertical writing modes shifted
    // across M120–M130. Remotion Lambda's bundled Chromium and the editor's
    // local Chrome land on different versions, so cloud export visibly diverges
    // from preview. Layout each character explicitly to bypass the vertical
    // text rules entirely.
    if (/writingMode\s*:\s*["']vertical-(?:rl|lr)/.test(code) &&
        /letterSpacing\s*:/.test(code)) {
        warnings.push('writing-mode: vertical-rl/lr combined with letter-spacing renders with different glyph spacing between local preview and Remotion Lambda export (Blink version drift). Lay out each character manually instead, e.g. [...line].map(ch => <span style={{marginBottom: "0.15em", lineHeight: 1}}>{ch}</span>) inside a flex column.');
    }
    const absoluteFillSpreadMsg = "AbsoluteFill is a component, not a style object. Do not spread it.";
    if (/\{\s*\.\.\.AbsoluteFill\s*\}/.test(code) &&
        !errors.includes(absoluteFillSpreadMsg)) {
        errors.push(absoluteFillSpreadMsg);
    }
    if (propertyKeys) {
        const declaredSet = new Set(propertyKeys);
        for (const key of usedPropKeys) {
            if (!declaredSet.has(key)) {
                errors.push(`props.${key} is used in code but not declared in properties array. Add { key: "${key}", ... } to properties or remove the usage.`);
            }
        }
        for (const key of declaredSet) {
            if (!usedPropKeys.has(key)) {
                warnings.push(`Motion Graphic property "${key}" is declared in properties array but not used in code. Remove the property entry or read props.${key} in the component.`);
            }
        }
    }
    return { errors, warnings };
}
