export function encodeResourceId(id) {
    let name = encodeURIComponent(id).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
    if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))
        name = `%${name.charCodeAt(0).toString(16).toUpperCase()}${name.slice(1)}`;
    return name;
}
