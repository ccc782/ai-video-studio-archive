import * as walk from "acorn-walk";
import { getJsxTagName, jsxWalkBase } from "./jsx-walk-base.js";
import { SUPPORTED_MOTION_GRAPHIC_GLOBALS } from "./supported-globals.js";
function createScope(parent) {
    return { bindings: new Set(), parent };
}
function declare(scope, name) {
    if (name)
        scope.bindings.add(name);
}
function hasBinding(scope, name) {
    let current = scope;
    while (current) {
        if (current.bindings.has(name))
            return true;
        current = current.parent;
    }
    return false;
}
function getIdentifierName(node) {
    return node?.type === "Identifier" ? node.name : null;
}
function isFunctionLike(node) {
    return (node?.type === "ArrowFunctionExpression" ||
        node?.type === "FunctionExpression" ||
        node?.type === "FunctionDeclaration");
}
function isFunctionLikeInitializer(node) {
    if (isFunctionLike(node))
        return true;
    if (node?.type !== "CallExpression")
        return false;
    const firstArg = node.arguments[0];
    return isFunctionLike(firstArg);
}
function isComponentTagName(tagName) {
    const rootName = tagName.split(".")[0] ?? tagName;
    return /^[A-Z]/.test(rootName);
}
function getTagRootName(tagName) {
    return tagName.split(".")[0] ?? tagName;
}
function declarePattern(node, scope) {
    if (!node)
        return;
    switch (node.type) {
        case "ArrayPattern":
            for (const element of node.elements) {
                declarePattern(element ?? null, scope);
            }
            break;
        case "AssignmentPattern":
            declarePattern(node.left, scope);
            break;
        case "Identifier":
            declare(scope, node.name);
            break;
        case "ObjectPattern":
            for (const prop of node.properties) {
                if (prop.type === "Property") {
                    declarePattern(prop.value, scope);
                }
                else if (prop.type === "RestElement") {
                    declarePattern(prop.argument, scope);
                }
            }
            break;
        case "RestElement":
            declarePattern(node.argument, scope);
            break;
    }
}
function visitPatternRuntimeExpressions(node, scope, visit) {
    if (!node)
        return;
    switch (node.type) {
        case "ArrayPattern":
            for (const element of node.elements) {
                visitPatternRuntimeExpressions(element ?? null, scope, visit);
            }
            break;
        case "AssignmentPattern":
            visit(node.right, scope);
            visitPatternRuntimeExpressions(node.left, scope, visit);
            break;
        case "ObjectPattern":
            for (const prop of node.properties) {
                if (prop.type === "Property") {
                    const property = prop;
                    if (property.computed)
                        visit(property.key, scope);
                    visitPatternRuntimeExpressions(property.value, scope, visit);
                }
                else if (prop.type === "RestElement") {
                    visitPatternRuntimeExpressions(prop.argument, scope, visit);
                }
            }
            break;
        case "RestElement":
            visitPatternRuntimeExpressions(node.argument, scope, visit);
            break;
    }
}
function predeclareFunctionDeclarations(body, scope) {
    for (const stmt of body) {
        if (stmt.type === "FunctionDeclaration") {
            declare(scope, getIdentifierName(stmt.id));
        }
    }
}
function predeclareImportBindings(body, scope) {
    for (const statement of body) {
        if (statement.type !== "ImportDeclaration")
            continue;
        for (const specifier of statement.specifiers) {
            declare(scope, specifier.local.name);
        }
    }
}
export function validateIdentifiers(ast) {
    const errors = [];
    const reported = new Set();
    const supported = SUPPORTED_MOTION_GRAPHIC_GLOBALS;
    function reportIfUndefined(name, scope) {
        if (supported.has(name) || hasBinding(scope, name))
            return;
        if (reported.has(name))
            return;
        reported.add(name);
        errors.push(`Undefined identifier "${name}". Declare it locally, read it from props, or use one of the supported MG globals.`);
    }
    const visitors = {
        BlockStatement(node, scope, visit) {
            const blockScope = createScope(scope);
            predeclareFunctionDeclarations(node.body, blockScope);
            for (const stmt of node.body) {
                visit(stmt, blockScope);
            }
        },
        FunctionDeclaration(node, scope, visit) {
            declare(scope, getIdentifierName(node.id));
            const functionScope = createScope(scope);
            declare(functionScope, getIdentifierName(node.id));
            for (const param of node.params) {
                visitPatternRuntimeExpressions(param, functionScope, visit);
                declarePattern(param, functionScope);
            }
            visit(node.body, functionScope);
        },
        CatchClause(node, scope, visit) {
            const catchScope = createScope(scope);
            if (node.param)
                declarePattern(node.param, catchScope);
            visit(node.body, catchScope);
        },
        FunctionExpression(node, scope, visit) {
            const functionScope = createScope(scope);
            declare(functionScope, getIdentifierName(node.id));
            for (const param of node.params) {
                visitPatternRuntimeExpressions(param, functionScope, visit);
                declarePattern(param, functionScope);
            }
            visit(node.body, functionScope);
        },
        ArrowFunctionExpression(node, scope, visit) {
            const functionScope = createScope(scope);
            for (const param of node.params) {
                visitPatternRuntimeExpressions(param, functionScope, visit);
                declarePattern(param, functionScope);
            }
            visit(node.body, functionScope);
        },
        Identifier(node, scope) {
            reportIfUndefined(node.name, scope);
        },
        JSXAttribute(node, scope, visit) {
            if (node.value)
                visit(node.value, scope);
        },
        JSXClosingElement() {
            return;
        },
        JSXExpressionContainer(node, scope, visit) {
            if (node.expression && node.expression.type !== "JSXEmptyExpression") {
                visit(node.expression, scope);
            }
        },
        JSXOpeningElement(node, scope, visit) {
            const tagName = getJsxTagName(node.name);
            if (tagName && isComponentTagName(tagName)) {
                reportIfUndefined(getTagRootName(tagName), scope);
            }
            for (const attr of node.attributes ?? []) {
                visit(attr, scope);
            }
        },
        MemberExpression(node, scope, visit) {
            visit(node.object, scope);
            if (node.computed)
                visit(node.property, scope);
        },
        Program(node, scope, visit) {
            predeclareImportBindings(node.body, scope);
            predeclareFunctionDeclarations(node.body, scope);
            for (const stmt of node.body) {
                visit(stmt, scope);
            }
        },
        Property(node, scope, visit) {
            if (node.computed)
                visit(node.key, scope);
            visit(node.value, scope);
        },
        VariableDeclaration(node, scope, visit) {
            for (const declaration of node.declarations) {
                visitPatternRuntimeExpressions(declaration.id, scope, visit);
                if (isFunctionLikeInitializer(declaration.init)) {
                    declarePattern(declaration.id, scope);
                }
                if (declaration.init) {
                    visit(declaration.init, scope);
                }
                declarePattern(declaration.id, scope);
            }
        },
    };
    walk.recursive(ast, createScope(null), visitors, jsxWalkBase);
    return { errors, warnings: [] };
}
