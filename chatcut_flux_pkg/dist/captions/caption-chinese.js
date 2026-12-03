/// <reference path="../opencc-dictionaries.d.ts" />
import { ConverterFactory } from "opencc-js/core";
import traditional from "opencc-js/from/cn";
import simplified from "opencc-js/to/cn";
const converters = {
    simplified: ConverterFactory(simplified),
    traditional: ConverterFactory(traditional),
};
const cache = new WeakMap();
export function convertCaptionChineseText(text, script) {
    return script && script !== "original" ? converters[script](text) : text;
}
export function convertCaptionChineseTokens(tokens, script) {
    if (!script || script === "original")
        return tokens;
    const found = cache.get(tokens)?.get(script);
    if (found)
        return found;
    const result = [...tokens];
    let start = 0;
    while (start < tokens.length) {
        let end = start + 1;
        while (end < tokens.length &&
            tokens[end].lineIndex === tokens[start].lineIndex &&
            !tokens[end - 1].hidden &&
            !tokens[end].hidden)
            end++;
        const group = tokens.slice(start, end);
        const source = group.map((token) => token.text).join("");
        const converted = convertCaptionChineseText(source, script);
        let offset = 0;
        for (let index = start; index < end; index++) {
            const token = tokens[index];
            // Generic OpenCC script conversion preserves offsets; regional vocabulary conversion is intentionally not used.
            const text = converted.length === source.length
                ? converted.slice(offset, offset + token.text.length)
                : convertCaptionChineseText(token.text, script);
            result[index] = text === token.text ? token : { ...token, text };
            offset += token.text.length;
        }
        start = end;
    }
    const modes = cache.get(tokens) ?? new Map();
    modes.set(script, result);
    cache.set(tokens, modes);
    return result;
}
