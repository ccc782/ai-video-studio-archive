const maxUrlLength = 2_000;

export type MediaCollectionFetch = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export interface MediaCollectionHttpTransport {
  fetch(input: string | URL, init?: RequestInit): Promise<Response>;
}

export class MediaCollectionNetworkTimeoutError extends Error {
  public constructor(timeoutMs: number) {
    super(`Network request timed out after ${timeoutMs}ms.`);
    this.name = "MediaCollectionNetworkTimeoutError";
  }
}

export function mediaCollectionHttpTransportFromFetch(
  fetcher: MediaCollectionFetch = requiredGlobalFetch(),
): MediaCollectionHttpTransport {
  return {
    fetch: (input, init) => fetcher(String(input), init),
  };
}

export async function withMediaCollectionNetworkTimeout<T>(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  externalSignal?.throwIfAborted();
  const controller = new AbortController();
  const abortFromExternal = (): void =>
    controller.abort(externalSignal?.reason);
  externalSignal?.addEventListener("abort", abortFromExternal, { once: true });
  let rejectOnAbort = (): void => undefined;
  const aborted = new Promise<never>((_resolve, reject) => {
    rejectOnAbort = () => reject(controller.signal.reason);
    controller.signal.addEventListener("abort", rejectOnAbort, { once: true });
  });
  const timeout = setTimeout(
    () =>
      controller.abort(
        new MediaCollectionNetworkTimeoutError(timeoutMs),
      ),
    timeoutMs,
  );
  try {
    const result = await Promise.race([
      Promise.resolve().then(() => {
        controller.signal.throwIfAborted();
        return operation(controller.signal);
      }),
      aborted,
    ]);
    controller.signal.throwIfAborted();
    return result;
  } catch (error) {
    controller.signal.throwIfAborted();
    throw error;
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", abortFromExternal);
    controller.signal.removeEventListener("abort", rejectOnAbort);
  }
}

export function validateMediaCollectionUrl(
  value: string,
  options: Readonly<{
    allowPrivateNetwork?: boolean;
    privateNetworkGuidance?: string;
  }> = {},
): { ok: true; url: URL } | { ok: false; error: string } {
  if (value.length > maxUrlLength) {
    return {
      ok: false,
      error:
        `WebFetch url is invalid: URL exceeds ${maxUrlLength} characters.`,
    };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: "WebFetch url is invalid." };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return {
      ok: false,
      error: "WebFetch only supports http and https URLs.",
    };
  }
  if (url.username || url.password) {
    return {
      ok: false,
      error:
        "WebFetch url is invalid: username/password URLs are not supported.",
    };
  }
  const blockedHostReason = blockedFetchHostReason(url.hostname);
  if (blockedHostReason && !options.allowPrivateNetwork) {
    const guidance = options.privateNetworkGuidance
      ? ` ${options.privateNetworkGuidance}`
      : "";
    return {
      ok: false,
      error: `WebFetch url is blocked: ${blockedHostReason}.${guidance}`,
    };
  }
  const hostname = normalizedFetchHostname(url.hostname);
  if (
    hostname.split(".").filter(Boolean).length < 2
    && hostname !== "localhost"
    && !isIpLiteralHostname(hostname)
  ) {
    return {
      ok: false,
      error: "WebFetch url is invalid: hostname must be fully qualified.",
    };
  }
  return { ok: true, url };
}

function requiredGlobalFetch(): MediaCollectionFetch {
  const fetcher = globalThis.fetch?.bind(globalThis);
  if (!fetcher) {
    throw new Error("Media collection requires a fetch implementation.");
  }
  return fetcher;
}

function normalizedFetchHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/^\[|\]$/g, "");
}

function blockedFetchHostReason(hostname: string): string | undefined {
  const host = normalizedFetchHostname(hostname);
  if (host === "localhost" || host.endsWith(".localhost")) {
    return "localhost targets are disabled by default";
  }
  if (host === "local" || host.endsWith(".local")) {
    return "local network hostnames are disabled by default";
  }
  const ipv4 = ipv4Octets(host);
  if (ipv4) {
    const [first, second] = ipv4;
    if (first === 0) {
      return "unspecified IPv4 targets are disabled by default";
    }
    if (first === 10) {
      return "private IPv4 10.0.0.0/8 targets are disabled by default";
    }
    if (first === 127) {
      return "loopback IPv4 targets are disabled by default";
    }
    if (first === 169 && second === 254) {
      return "link-local and metadata IPv4 targets are disabled by default";
    }
    if (first === 172 && second >= 16 && second <= 31) {
      return "private IPv4 172.16.0.0/12 targets are disabled by default";
    }
    if (first === 192 && second === 168) {
      return "private IPv4 192.168.0.0/16 targets are disabled by default";
    }
    return undefined;
  }
  const mappedIpv4 = host.match(
    /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i,
  );
  if (mappedIpv4) {
    return blockedFetchHostReason(mappedIpv4[1] ?? "");
  }
  const firstIpv6Group = firstIpv6GroupValue(host);
  if (firstIpv6Group !== undefined) {
    if (host === "::" || host === "0:0:0:0:0:0:0:0") {
      return "unspecified IPv6 targets are disabled by default";
    }
    if (host === "::1" || host === "0:0:0:0:0:0:0:1") {
      return "loopback IPv6 targets are disabled by default";
    }
    if ((firstIpv6Group & 0xfe00) === 0xfc00) {
      return "private IPv6 fc00::/7 targets are disabled by default";
    }
    if ((firstIpv6Group & 0xffc0) === 0xfe80) {
      return "link-local IPv6 fe80::/10 targets are disabled by default";
    }
  }
  return undefined;
}

function isIpLiteralHostname(hostname: string): boolean {
  return Boolean(
    ipv4Octets(hostname)
      || firstIpv6GroupValue(hostname) !== undefined,
  );
}

function ipv4Octets(
  hostname: string,
): [number, number, number, number] | undefined {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) {
    return undefined;
  }
  const octets = hostname.split(".").map((part) => Number(part));
  if (
    octets.some((octet) =>
      !Number.isInteger(octet) || octet < 0 || octet > 255
    )
  ) {
    return undefined;
  }
  return octets as [number, number, number, number];
}

function firstIpv6GroupValue(hostname: string): number | undefined {
  if (!hostname.includes(":")) {
    return undefined;
  }
  const firstGroup = hostname.split(":")[0] || "0";
  if (!/^[0-9a-f]{1,4}$/i.test(firstGroup)) {
    return undefined;
  }
  return Number.parseInt(firstGroup, 16);
}
