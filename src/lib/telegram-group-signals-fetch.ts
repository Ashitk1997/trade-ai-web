function telegramChatIdAliases(chatId: string): string[] {
  const keys = new Set<string>();
  const raw = chatId.trim();
  if (!raw) return [];
  keys.add(raw);
  if (raw.startsWith('-100')) keys.add(raw.slice(4));
  if (raw.startsWith('-')) keys.add(raw.slice(1));
  if (!raw.startsWith('-')) {
    keys.add(`-${raw}`);
    keys.add(`-100${raw}`);
  }
  return [...keys];
}

function canonicalTelegramStorageChatId(chatId: string): string {
  const aliases = telegramChatIdAliases(chatId);
  const supergroup = aliases.find((alias) => alias.startsWith('-100'));
  if (supergroup) return supergroup;
  const negative = aliases.find((alias) => alias.startsWith('-'));
  if (negative) return negative;
  return chatId.trim();
}

function normalizeTelegramGroupTitleKey(title: string): string {
  return title
    .replace(/\s*\(channel\)\s*$/i, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

type GroupListRow = { chatId: string; title: string; enabled: boolean; isOwnGroup: boolean };

function preferGroupRow(a: GroupListRow, b: GroupListRow): GroupListRow {
  const score = (row: GroupListRow) => {
    let s = 0;
    if (row.chatId.startsWith('-100')) s += 8;
    else if (row.chatId.startsWith('-')) s += 2;
    if (row.enabled) s += 4;
    if (row.isOwnGroup) s += 1;
    return s;
  };
  return score(a) >= score(b) ? a : b;
}

export function dedupeTelegramGroupList(rows: GroupListRow[]): GroupListRow[] {
  const byCanon = new Map<string, GroupListRow>();
  for (const row of rows) {
    const key = canonicalTelegramStorageChatId(row.chatId);
    const next = { ...row, chatId: key };
    const prev = byCanon.get(key);
    byCanon.set(key, prev ? preferGroupRow(prev, next) : next);
  }
  const byTitle = new Map<string, GroupListRow>();
  for (const row of byCanon.values()) {
    const titleKey = normalizeTelegramGroupTitleKey(row.title);
    if (!titleKey) continue;
    const prev = byTitle.get(titleKey);
    byTitle.set(titleKey, prev ? preferGroupRow(prev, row) : row);
  }
  return [...byTitle.values()].sort((a, b) => a.title.localeCompare(b.title));
}

export function normalizeGroupRow(
  raw: unknown,
): { chatId: string; title: string; enabled: boolean; isOwnGroup: boolean } | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const rawId = row.chatId ?? row.chat_id;
  const chatId =
    rawId !== undefined && rawId !== null && rawId !== ''
      ? String(rawId).trim()
      : '';
  if (!chatId) return null;
  return {
    chatId,
    title: String(row.title ?? chatId),
    enabled: Boolean(row.enabled),
    isOwnGroup: Boolean(row.isOwnGroup),
  };
}

export function parseDiscoverPayload(payload: unknown): { discovered: number; groups: ReturnType<typeof parseGroupList> } {
  if (Array.isArray(payload)) {
    const groups = parseGroupList(payload);
    return { discovered: groups.length, groups };
  }
  if (payload && typeof payload === 'object') {
    const body = payload as Record<string, unknown>;
    const groups = parseGroupList(body.groups ?? body.data);
    const discovered =
      typeof body.discovered === 'number' && Number.isFinite(body.discovered)
        ? body.discovered
        : groups.length;
    return { discovered, groups };
  }
  return { discovered: 0, groups: [] };
}

export function parseGroupList(
  payload: unknown,
): Array<{ chatId: string; title: string; enabled: boolean; isOwnGroup: boolean }> {
  if (!Array.isArray(payload)) return [];
  const rows = payload.map(normalizeGroupRow).filter((row): row is NonNullable<typeof row> => row !== null);
  return dedupeTelegramGroupList(rows);
}

export function tgApiMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const row = payload as { message?: string | string[] };
  if (Array.isArray(row.message)) return row.message.join(' ');
  if (typeof row.message === 'string' && row.message.trim()) return row.message;
  return fallback;
}

export async function tgFetchBlob(
  path: string,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; blob: Blob; filename: string; rowCount: number | null }> {
  const response = await fetch(`/api/telegram-group-signals/${path}`, {
    ...init,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1]?.trim() || 'tg-signals-export.xlsx';
  const blob = await response.blob();
  const rowHeader = response.headers.get('x-tg-export-rows');
  const rowCount =
    rowHeader != null && rowHeader !== '' && Number.isFinite(Number(rowHeader))
      ? Number(rowHeader)
      : null;
  return { ok: response.ok, status: response.status, blob, filename, rowCount };
}

export async function tgFetchJson(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; payload: unknown }> {
  const response = await fetch(`/api/telegram-group-signals/${path}`, {
    ...init,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const payload = await response.json().catch(() => ({ message: 'Request failed.' }));
  return { ok: response.ok, status: response.status, payload };
}