function isPascalCase(name) {
    return /^[A-Z][a-zA-Z0-9_$]*$/.test(name);
}
function isComponentInitializer(node) {
    if (!node)
        return false;
    if (node.type === "ArrowFunctionExpression" ||
        node.type === "FunctionExpression" ||
        node.type === "ClassExpression") {
        return true;
    }
    if (node.type !== "CallExpression")
        return false;
    const firstArgument = node.arguments[0];
    return Boolean(firstArgument && isComponentInitializer(firstArgument));
}
function countNamedExports(node) {
    if (node.specifiers.length > 0)
        return node.specifiers.length;
    const declaration = node.declaration;
    if (!declaration)
        return 0;
    if (declaration.type === "VariableDeclaration") {
        return declaration.declarations.length;
    }
    return 1;
}
export function validateStructure(ast) {
    const errors = [];
    const programBody = ast.body;
    let exportCount = 0;
    const topLevelComponents = new Set();
    for (const statement of programBody) {
        if (statement.type === "ExportDefaultDeclaration") {
            exportCount++;
            continue;
        }
        if (statement.type === "ExportNamedDeclaration") {
            exportCount += countNamedExports(statement);
            continue;
        }
        if (statement.type === "FunctionDeclaration" && statement.id) {
            if (isPascalCase(statement.id.name)) {
                topLevelComponents.add(statement.id.name);
            }
            continue;
        }
        if (statement.type === "ClassDeclaration" && statement.id) {
            if (isPascalCase(statement.id.name)) {
                topLevelComponents.add(statement.id.name);
            }
            continue;
        }
        if (statement.type !== "VariableDeclaration")
            continue;
        for (const declaration of statement.declarations) {
            if (declaration.id.type === "Identifier" &&
                isPascalCase(declaration.id.name) &&
                isComponentInitializer(declaration.init)) {
                topLevelComponents.add(declaration.id.name);
            }
        }
    }
    if (exportCount > 1) {
        errors.push("Motion Graphic code must export exactly one root component; multiple exports are ambiguous.");
    }
    else if (exportCount === 0 && topLevelComponents.size !== 1) {
        errors.push(topLevelComponents.size === 0
            ? "Motion Graphic code must export one root component or declare exactly one top-level component."
            : `Multiple top-level components found: ${[...topLevelComponents].join(", ")}. Export the intended root component.`);
    }
    return { errors, warnings: [] };
}
