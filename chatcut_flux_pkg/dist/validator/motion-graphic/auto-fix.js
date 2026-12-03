// Remotion's interpolate() has no `extrapolate` option and silently ignores
// it, so the curve keeps extending past its range: a scale meant to settle at 1
// runs negative and flips its element upside down.
const EXTRAPOLATE_SHORTHAND = /\bextrapolate\s*:\s*(['"])(clamp|extend|identity|wrap)\1/g;
export function fixInterpolateOptions(code) {
    return code.replace(EXTRAPOLATE_SHORTHAND, "extrapolateLeft: $1$2$1, extrapolateRight: $1$2$1");
}
const AUTO_FIXES = [
    {
        apply: fixInterpolateOptions,
        label: "Expanded interpolate() extrapolate shorthand into extrapolateLeft/extrapolateRight",
    },
    {
        apply: (code) => code.replace(/\binterpolateColor\s*\(/g, "interpolateColors("),
        label: "Fixed interpolateColor → interpolateColors",
    },
    {
        apply: (code) => code.replace(/<img(\s|\/?>)/g, "<Img$1").replace(/<\/img>/g, "</Img>"),
        label: "Fixed <img> → <Img> (Remotion component)",
    },
    {
        apply: (code) => {
            const pattern = /const\s+\{([^}]*\bframe\b[^}]*)\}\s*=\s*useVideoConfig\s*\(\s*\)/g;
            return code.replace(pattern, (_match, propsStr) => {
                const props = propsStr
                    .split(",")
                    .map((p) => p.trim())
                    .filter(Boolean);
                const remaining = props.filter((p) => p !== "frame");
                const lines = ["const frame = useCurrentFrame()"];
                if (remaining.length > 0) {
                    lines.push(`const { ${remaining.join(", ")} } = useVideoConfig()`);
                }
                return lines.join(";\n");
            });
        },
        label: "Fixed frame hook: useVideoConfig() → useCurrentFrame()",
    },
    {
        apply: (code) => {
            return code.replace(/const\s+([A-Z][a-zA-Z0-9]*)\s*=\s*\(\s*(\{[^}]*\})?\s*\)\s*=>/g, (_match, name, destructured) => {
                if (destructured) {
                    if (/\bitem\b/.test(destructured))
                        return _match;
                    const inner = destructured.slice(1, -1).trim();
                    const params = inner ? `{ ${inner}, item }` : "{ item }";
                    return `const ${name} = (${params}) =>`;
                }
                return `const ${name} = ({item}) =>`;
            });
        },
        label: "Injected missing ({item}) prop to satisfy validator contract",
    },
];
export function applyAutoFixes(code) {
    let fixedCode = code;
    const appliedFixes = [];
    for (const fix of AUTO_FIXES) {
        const before = fixedCode;
        fixedCode = fix.apply(fixedCode);
        if (fixedCode !== before) {
            appliedFixes.push(fix.label);
        }
    }
    fixedCode = fixedCode.replace(/\n{3,}/g, "\n\n").trim();
    return { appliedFixes, fixedCode };
}
