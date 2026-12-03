// @ts-check
/**
 * A URL path as the file it names (upstream #403): its escapes decoded, a `%` not followed by one (a file called
 * `50% off.mp3`, which a browser asks for as `50%%20off.mp3`) left as itself. decodeURIComponent threw on it: the CLI
 * stopped, the preview's sound was refused. A run of escapes that is not UTF-8 is left as it is.
 * @param {string} path
 */
export function decodePath(path) {
  try { return decodeURIComponent(path); }
  catch {
    return path.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => { try { return decodeURIComponent(run); } catch { return run; } });
  }
}
