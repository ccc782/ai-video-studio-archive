// ADuDir: system settings are read only.
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { isIP } from 'node:net';
const SET_PROXY_KEYS = ['https_proxy', 'http_proxy', 'all_proxy'];
const REG_INTERNET = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';

/**
 * `scutil --proxy` output, read: the keys of its top dictionary (HTTPSEnable, HTTPSProxy, HTTPSPort…) and the entries
 * of its ExceptionsList; the per-interface ones under __SCOPED__ left out.
 */
export function parseScutilProxy(text) {
  const values = {};
  const exceptions = [];
  let depth = 0;
  let list = null;
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const m = /^\s*([^\s:][^:]*?)\s*:\s*(.*?)\s*$/.exec(line);
    if (m && depth === 1 && !m[2].endsWith('{')) values[m[1]] = m[2];
    if (m && depth === 2 && list === 'ExceptionsList') exceptions.push(m[2]);
    if (line.trim().endsWith('{')) { depth += 1; if (depth === 2) list = m?.[1] ?? null; }
    if (line.trim() === '}') { depth -= 1; if (depth < 2) list = null; }
  }
  return { values, exceptions };
}

/** macOS's proxy (parseScutilProxy's), each kind as host:port; null when none is on. */
export function macProxy({ values = {}, exceptions = [] } = {}) {
  const at = (kind, port) => {
    if (values[`${kind}Enable`] !== '1') return null;
    const host = String(values[`${kind}Proxy`] ?? '').trim();
    if (!host) return null;
    const address = `${isIP(host) === 6 ? `[${host}]` : host}:${values[`${kind}Port`] || port}`;
    return proxyUrl(address, 'http') ? address : null;
  };
  const found = { http: at('HTTP', 80), https: at('HTTPS', 443), socks: at('SOCKS', 1080), bypass: exceptions };
  return found.http || found.https || found.socks ? found : null;
}

/**
 * Windows's proxy (the Internet settings' ProxyEnable, ProxyServer, ProxyOverride), each kind as host:port; null when
 * it is off. ProxyServer is one `host:port` for all, or `http=…;https=…;socks=…`.
 */
export function windowsProxy(settings = {}) {
  if (!/^(?:0x)?0*1$/i.test(String(settings.ProxyEnable ?? '').trim())) return null;
  const server = String(settings.ProxyServer ?? '').trim();
  if (!server) return null;
  const by = {};
  if (!server.includes('=')) by.http = by.https = server;
  else {
    for (const part of server.split(';')) {
      const eq = part.indexOf('=');
      if (eq > 0 && part.slice(eq + 1).trim()) by[part.slice(0, eq).trim().toLowerCase()] = part.slice(eq + 1).trim();
    }
  }
  const found = { http: by.http ?? null, https: by.https ?? null, socks: by.socks ?? null, bypass: String(settings.ProxyOverride ?? '').split(';') };
  return found.http || found.https || found.socks ? found : null;
}

/**
 * A proxy's exceptions as NO_PROXY has them: this computer always; `*.example.com` as `.example.com`, `10.*` and
 * `169.254/16` as address ranges; Windows's `<local>` and other wildcards, which NO_PROXY cannot say, left out.
 */
export function noProxyList(bypass = []) {
  const out = ['localhost', '127.0.0.1', '::1'];
  for (const raw of bypass) {
    const entry = String(raw ?? '').trim();
    if (!entry || entry === '<local>') continue;
    let m;
    if ((m = /^((?:\d{1,3}\.){1,3})\*$/.exec(entry))) {
      const octets = m[1].slice(0, -1).split('.');
      out.push(`${[...octets, '0', '0', '0'].slice(0, 4).join('.')}/${octets.length * 8}`);
    } else if ((m = /^(\d{1,3}(?:\.\d{1,3}){0,3})\/(\d{1,2})$/.exec(entry))) {
      out.push(`${[...m[1].split('.'), '0', '0', '0'].slice(0, 4).join('.')}/${m[2]}`);
    } else if (entry.startsWith('*.') && !entry.slice(2).includes('*')) out.push(entry.slice(1));
    else if (!entry.includes('*')) out.push(entry);
  }
  return [...new Set(out)].join(',');
}

/** Reject malformed OS settings rather than passing an unusable URL to every child process. */
function proxyUrl(address, scheme) {
  if (!address) return null;
  const value = /^[a-z][a-z\d+.-]*:\/\//i.test(address) ? address : `${scheme}://${address}`;
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:', 'socks:', 'socks4:', 'socks4a:', 'socks5:', 'socks5h:'].includes(parsed.protocol)
      || !parsed.hostname || parsed.port === '0' || (parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) return null;
    return value;
  } catch { return null; }
}

/** A proxy (macProxy's, windowsProxy's) as the variables programs read, in both cases; none: {}. */
export function proxyVariables(found) {
  if (!found) return {};
  const env = {};
  const set = (key, value) => { env[key] = value; env[key.toLowerCase()] = value; };
  const https = proxyUrl(found.https, 'http'), http = proxyUrl(found.http, 'http');
  const socks = proxyUrl(found.socks, 'socks5h');
  if (!https && !http && !socks) return {};
  if (https || http) {
    set('HTTPS_PROXY', https ?? http);
    set('HTTP_PROXY', http ?? https);
  } else set('ALL_PROXY', socks);
  set('NO_PROXY', noProxyList(found.bypass));
  return env;
}

/**
 * The person's variables, with the system's proxy (`proxy`, proxyVariables') unless they set one themselves; a
 * NO_PROXY of theirs stays.
 */
export function withSystemProxy(env, proxy) {
  if (Object.keys(env).some((key) => SET_PROXY_KEYS.includes(key.toLowerCase()) && env[key])) return env;
  // Any nonempty personal proxy already returned above. Empty variables must not mask one case of an OS value.
  const merged = { ...env, ...proxy };
  for (const key of Object.keys(env)) {
    if (SET_PROXY_KEYS.includes(key.toLowerCase()) && proxy[key.toUpperCase()]) merged[key] = proxy[key.toUpperCase()];
  }
  const ownBypass = Object.entries(env).find(([key]) => key.toLowerCase() === 'no_proxy');
  if (ownBypass) merged.NO_PROXY = merged.no_proxy = ownBypass[1];
  return merged;
}


/** Read only the OS proxy, with a bounded wait; PAC scripts are never executed. */
export async function systemProxyVariables({ platform = process.platform, timeoutMs = 2000, source = process.env } = {}) {
  const read = (command, args) => new Promise(resolve => execFile(command, args,
    { timeout: timeoutMs, encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 }, (error, stdout) => resolve(error ? '' : stdout)));
  if (platform === 'darwin') return proxyVariables(macProxy(parseScutilProxy(await read('/usr/sbin/scutil', ['--proxy']))));
  if (platform !== 'win32') return {};
  const text = await read(join(source.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe'), ['query', REG_INTERNET]);
  const settings = {};
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s{2,}(ProxyEnable|ProxyServer|ProxyOverride)\s{2,}(?:REG_SZ|REG_DWORD)\s{2,}(.*)$/.exec(line);
    if (m) settings[m[1]] = m[2].trim();
  }
  return proxyVariables(windowsProxy(settings));
}
