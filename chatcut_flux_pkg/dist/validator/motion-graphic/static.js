import { createMotionGraphicAnalysisEntry, parseMotionGraphicAnalysisEntry, } from "../../motion-graphic-analysis.js";
import * as acorn from "acorn";
import acornJsx from "acorn-jsx";
import { transform } from "sucrase";
import { applyAutoFixes } from "./auto-fix.js";
import { validateApiUsage } from "./validate-api-usage.js";
import { validateIdentifiers } from "./validate-identifiers.js";
import { validateSecurity } from "./validate-security.js";
import { validateStructure } from "./validate-structure.js";
export { fixInterpolateOptions } from "./auto-fix.js";
export { validateMotionGraphicProperties, validateShaderProperties, } from "../property-validation.js";
export function validateMotionGraphicCodeStatic(code, options) {
    try {
        const prepared = parseMotionGraphicAnalysisEntry(code);
        if (prepared) {
            const validation = validateMotionGraphicCodeStatic(prepared.originalCode, options);
            return validation.fixedCode === undefined
                ? validation
                : {
                    ...validation,
                    fixedCode: createMotionGraphicAnalysisEntry(validation.fixedCode, prepared.bundle),
                };
        }
    }
    catch (error) {
        return {
            errors: [error instanceof Error ? error.message : String(error)],
            isValid: false,
            warnings: [],
        };
    }
    const result = options?.autoFix
        ? autoFixAndValidate(code, options?.properties)
        : validateCode(code, options?.properties);
    if (options?.strict && result.warnings.length > 0) {
        result.errors.push(...result.warnings);
        result.warnings = [];
        result.isValid = result.errors.length === 0;
    }
    return result;
}
// Canvas MGs carry their procedural drawing code inline, which outgrew 50k.
const MAX_MOTION_GRAPHIC_CODE_LENGTH = 100_000;
function validateCode(code, propertyKeys) {
    const errors = [];
    const warnings = [];
    if (code.length > MAX_MOTION_GRAPHIC_CODE_LENGTH) {
        errors.push(`Code exceeds maximum length of ${MAX_MOTION_GRAPHIC_CODE_LENGTH.toLocaleString("en-US")} characters`);
        return { errors, isValid: false, warnings };
    }
    let ast = null;
    try {
        const analysisCode = transform(code, {
            jsxRuntime: "preserve",
            transforms: ["typescript", "jsx"],
        }).code;
        const jsxPlugin = acornJsx();
        const JsxParser = acorn.Parser.extend(jsxPlugin);
        ast = JsxParser.parse(analysisCode, {
            allowReturnOutsideFunction: true,
            ecmaVersion: 2022,
            sourceType: "module",
        });
    }
    catch (parseError) {
        errors.push(`Syntax error: ${parseError.message}`);
    }
    if (ast) {
        const security = validateSecurity(ast);
        const identifiers = validateIdentifiers(ast);
        const apiUsage = validateApiUsage(ast, code, propertyKeys);
        const structure = validateStructure(ast);
        errors.push(...security.errors, ...identifiers.errors, ...apiUsage.errors, ...structure.errors);
        warnings.push(...security.warnings, ...identifiers.warnings, ...apiUsage.warnings, ...structure.warnings);
    }
    return {
        errors,
        isValid: errors.length === 0,
        warnings,
    };
}
function autoFixAndValidate(code, propertyKeys) {
    const { appliedFixes, fixedCode } = applyAutoFixes(code);
    const result = validateCode(fixedCode, propertyKeys);
    return {
        errors: result.errors,
        fixedCode: appliedFixes.length > 0 ? fixedCode : undefined,
        fixes: appliedFixes.length > 0 ? appliedFixes : undefined,
        isValid: result.isValid,
        warnings: result.warnings,
    };
}
