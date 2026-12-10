function explicitPublicApiUrl(): string | undefined {
  const fromServer = process.env.TRADEAI_PUBLIC_API_URL?.trim();
  if (fromServer) return fromServer.replace(/\/$/, '');
  const fromClient = process.env.NEXT_PUBLIC_TRADEAI_API_URL?.trim();
  if (fromClient) return fromClient.replace(/\/$/, '');
  return undefined;
}

/**
 * API base URL for browser clients (Socket.IO, etc.).
 * Server-side proxy keeps using getApiUrl() (often loopback on EC2).
 */
export function getPublicApiUrl(request?: Request): string {
  const explicit = explicitPublicApiUrl();
  if (explicit) return explicit;

  const internal = (process.env.TRADEAI_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
  if (!isLoopbackApiUrl(internal)) return internal;

  if (!request) return internal;

  const hostHeader = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!hostHeader) return internal;

  const host = hostHeader.split(',')[0]?.trim() ?? '';
  if (!host || isLoopbackHost(host)) {
    try {
      const reqUrl = request.url ? new URL(request.url) : null;
      if (reqUrl && !isLoopbackHost(reqUrl.hostname)) {
        return publicApiBaseForHost(reqUrl.hostname, `${reqUrl.protocol}//`);
      }
    } catch {
      /* ignore */
    }
    return internal;
  }

  const proto = (request.headers.get('x-forwarded-proto') ?? 'http').split(',')[0]?.trim() || 'http';
  const hostname = host.includes(':') ? host.slice(0, host.indexOf(':')) : host;

  return publicApiBaseForHost(hostname, `${proto}://`);
}

function isLoopbackApiUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return isLoopbackHost(hostname);
  } catch {
    return /localhost|127\.0\.0\.1/i.test(url);
  }
}

export function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h.startsWith('127.');
}

function defaultPublicApiPort(): string {
  return (
    process.env.TRADEAI_PUBLIC_API_PORT?.trim()
    || process.env.NEXT_PUBLIC_TRADEAI_API_PORT?.trim()
    || '4000'
  );
}

function publicApiBaseForHost(hostname: string, proto: string): string {
  const port = defaultPublicApiPort();
  return `${proto}//${hostname}:${port}`;
}

/**
 * Socket.IO base URL in the browser. On EC2, ignores ws-config loopback URLs.
 */
export function positionsSocketApiBase(configUrlFromServer: string): string {
  const explicit = explicitPublicApiUrl();
  if (explicit) return explicit;

  const trimmed = configUrlFromServer.replace(/\/$/, '');

  if (typeof window !== 'undefined') {
    const pageHost = window.location.hostname;
    if (pageHost && !isLoopbackHost(pageHost)) {
      // Phone Safari / EC2: page is :3000, API Socket.IO is public :4000 (same host).
      if (isLoopbackApiUrl(trimmed) || sameHostDifferentPort(trimmed, pageHost)) {
        return publicApiBaseForHost(pageHost, window.location.protocol);
      }
    }
  }

  if (!isLoopbackApiUrl(trimmed)) return trimmed;

  return trimmed;
}

function sameHostDifferentPort(configUrl: string, pageHostname: string): boolean {
  try {
    const { hostname, port } = new URL(configUrl);
    return hostname === pageHostname && port !== '' && port !== window.location.port;
  } catch {
    return false;
  }
}

/** @deprecated use positionsSocketApiBase */
export function coerceSocketApiBaseForBrowser(configUrl: string): string {
  return positionsSocketApiBase(configUrl);
}