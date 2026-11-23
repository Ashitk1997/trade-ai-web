const SKIP_HEADER = 'x-skip-api-loader';
const SHOW_DELAY_MS = 220;
const FIRST_VISIT_STORAGE_KEY = 'tradeai.global-api-loader.first-visit-done';
const FINISH_IDLE_MS = 400;

function firstVisitLoaderEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(FIRST_VISIT_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

function markFirstVisitLoaderDone() {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(FIRST_VISIT_STORAGE_KEY, '1');
  } catch {
    /* ignore */
  }
  if (showTimer !== null) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  if (finishIdleTimer !== null) {
    clearTimeout(finishIdleTimer);
    finishIdleTimer = null;
  }
  visible = false;
  notify();
}

/** Background GET polls — keep the top bar from flashing every few seconds. */
const SILENT_GET_PATHS = new Set([
  '/api/health',
  '/api/auto-trade',
  '/api/brokers/accounts/open-positions',
  '/api/strategies/chart-data',
  '/api/strategies/forward-test',
  '/api/strategies/tick-stream',
  '/api/telegram-group-signals/status',
  '/api/telegram-group-signals/signals',
]);

type Listener = () => void;
const listeners = new Set<Listener>();

let activeCount = 0;
let visible = false;
let showTimer: ReturnType<typeof setTimeout> | null = null;
let finishIdleTimer: ReturnType<typeof setTimeout> | null = null;
let installed = false;

function notify() {
  listeners.forEach((cb) => cb());
}

function beginShowTimer() {
  if (showTimer !== null) return;
  showTimer = setTimeout(() => {
    showTimer = null;
    if (activeCount > 0) {
      visible = true;
      notify();
    }
  }, SHOW_DELAY_MS);
}

function scheduleFirstVisitComplete() {
  if (!firstVisitLoaderEnabled()) return;
  if (finishIdleTimer !== null) clearTimeout(finishIdleTimer);
  finishIdleTimer = setTimeout(() => {
    finishIdleTimer = null;
    if (activeCount > 0) return;
    markFirstVisitLoaderDone();
  }, FINISH_IDLE_MS);
}

function bump(delta: number) {
  if (!firstVisitLoaderEnabled()) return;

  activeCount = Math.max(0, activeCount + delta);
  if (activeCount > 0) {
    beginShowTimer();
  } else {
    if (showTimer !== null) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    visible = false;
    scheduleFirstVisitComplete();
  }
  notify();
}

export function subscribeApiLoader(cb: Listener) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getApiLoaderVisible() {
  return firstVisitLoaderEnabled() && visible;
}

function shouldTrack(input: RequestInfo | URL, init?: RequestInit): boolean {
  if (!firstVisitLoaderEnabled()) return false;

  const url =
    typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.href;
  let pathname = '';
  try {
    const parsed = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
    if (typeof window !== 'undefined' && parsed.origin !== window.location.origin) return false;
    if (!parsed.pathname.startsWith('/api/')) return false;
    pathname = parsed.pathname;
  } catch {
    return false;
  }

  const headers = new Headers(init?.headers);
  if (input instanceof Request) {
    input.headers.forEach((value, key) => headers.set(key, value));
  }
  if (headers.get(SKIP_HEADER) === '1') return false;

  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  if (
    method === 'GET'
    && (SILENT_GET_PATHS.has(pathname)
      || (pathname.startsWith('/api/brokers/accounts/') && pathname.endsWith('/positions')))
  ) {
    return false;
  }

  return true;
}

export function installGlobalApiLoader() {
  if (typeof window === 'undefined' || installed) return;
  installed = true;

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const track = shouldTrack(input, init);
    if (track) bump(1);
    try {
      return await nativeFetch(input, init);
    } finally {
      if (track) bump(-1);
    }
  };
}

export type ApiFetchInit = RequestInit & { skipLoader?: boolean };

/** Same as `fetch` with optional global-loader bypass (also sets skip header for nested calls). */
export function apiFetch(input: RequestInfo | URL, init?: ApiFetchInit) {
  const { skipLoader, headers, ...rest } = init ?? {};
  const merged = new Headers(headers);
  if (skipLoader) merged.set(SKIP_HEADER, '1');
  return fetch(input, { ...rest, headers: merged });
}