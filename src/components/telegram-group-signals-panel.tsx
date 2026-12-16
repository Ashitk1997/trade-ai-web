'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { LossGuardFields } from './loss-guard-fields';
import { ReentrySlBySymbol } from './reentry-sl-by-symbol';
import { InfoTip } from './info-tip';
import { TelegramParserTemplates } from './telegram-parser-templates';
import {
  EMPTY_LOSS_GUARD_FORM,
  lossGuardFromForm,
  lossGuardToForm,
  reentrySlFromForm,
  reentrySlToForm,
  type ReentrySlFormRow,
  type ReentrySlRow,
  type LossGuardForm,
  type LossGuardSettings,
} from '@/lib/profit-protect-types';
import { Download, FileSpreadsheet, LoaderCircle, Radio, RefreshCw, Search, Unplug, TrendingUp, Wifi } from 'lucide-react';
import { GroupMultiSelect } from './group-multi-select';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import {
  dedupeTelegramGroupList,
  parseDiscoverPayload,
  parseGroupList,
  tgApiMessage,
  tgFetchBlob,
  tgFetchJson,
} from '@/lib/telegram-group-signals-fetch';

type ProfitProtectSettings = {
  enabled?: boolean;
  lossGuard?: LossGuardSettings;
  bookPct?: number;
  bookRetracePct?: number;
  bookVolumePct?: number;
  fullCloseRetracePct?: number;
  minPeakPoints?: number;
  minPeakMode?: 'POINTS' | 'RISK_PCT';
  minRiskPct?: number;
  reEntryEnabled?: boolean;
  reEntryUseLastBookVolume?: boolean;
  reEntrySlPoints?: number;
  reEntrySlBySymbol?: ReentrySlRow[];
  maxCycles?: number;
  untilTpOnly?: boolean;
  oppositeFilter?: boolean;
  targetLadderEnabled?: boolean;
  targetLadderTp1Pct?: number;
  targetLadderTp2Pct?: number;
};

type SmartOrderSettings = {
  enabled?: boolean;
  volume?: number;
  stopLossPoints?: number;
  takeProfitPoints?: number;
};

type AutoTradeAccountRow = {
  accountId: string;
  volume: number;
  profitProtect?: ProfitProtectSettings;
  smartOrder?: SmartOrderSettings;
};

type SmartOrder = { accountId: string; volume: number; stopLossPoints: number; takeProfitPoints: number };
type SmartOrderAccountForm = {
  enabled: boolean;
  volume: string;
  stopLossPoints: string;
  takeProfitPoints: string;
};

type ProfitProtectForm = {
  enabled: boolean;
  lossGuard: LossGuardForm;
  bookPct: string;
  bookRetracePct: string;
  bookVolumePct: string;
  fullCloseRetracePct: string;
  minPeakPoints: string;
  minPeakMode: 'POINTS' | 'RISK_PCT';
  minRiskPct: string;
  reEntryEnabled: boolean;
  reEntryUseLastBookVolume: boolean;
  reEntrySlPoints: string;
  reEntrySlBySymbol: ReentrySlFormRow[];
  maxCycles: string;
  untilTpOnly: boolean;
  oppositeFilter: boolean;
  targetLadderEnabled: boolean;
  targetLadderTp1Pct: string;
  targetLadderTp2Pct: string;
};

const DEFAULT_SMART_ORDER: SmartOrderAccountForm = {
  enabled: false,
  volume: '0.01',
  stopLossPoints: '',
  takeProfitPoints: '',
};

const DEFAULT_PROFIT_PROTECT: ProfitProtectForm = {
  enabled: false,
  lossGuard: { ...EMPTY_LOSS_GUARD_FORM },
  bookPct: '75',
  bookRetracePct: '',
  bookVolumePct: '50',
  fullCloseRetracePct: '40',
  minPeakPoints: '10',
  minPeakMode: 'POINTS',
  minRiskPct: '50',
  reEntryEnabled: true,
  reEntryUseLastBookVolume: true,
  reEntrySlPoints: '10',
  reEntrySlBySymbol: [],
  maxCycles: '2',
  untilTpOnly: true,
  oppositeFilter: true,
  targetLadderEnabled: false,
  targetLadderTp1Pct: '25',
  targetLadderTp2Pct: '25',
};

function impliedBookRetrace(form: ProfitProtectForm): number {
  const explicit = Number.parseInt(form.bookRetracePct, 10);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const peakLock = Number.parseInt(form.bookPct, 10);
  const lock = Number.isFinite(peakLock) ? Math.min(99, Math.max(50, peakLock)) : 80;
  return Math.min(50, Math.max(1, 100 - lock));
}

function profitProtectFromApi(raw?: ProfitProtectSettings): ProfitProtectForm {
  if (!raw) return { ...DEFAULT_PROFIT_PROTECT };
  return {
    enabled: Boolean(raw.enabled),
    lossGuard: lossGuardToForm(raw.lossGuard),
    bookPct: String(raw.bookPct ?? 75),
    bookRetracePct:
      raw.bookRetracePct !== undefined && raw.bookRetracePct > 0
        ? String(raw.bookRetracePct)
        : '',
    bookVolumePct: String(raw.bookVolumePct ?? 50),
    fullCloseRetracePct: String(raw.fullCloseRetracePct ?? 40),
    minPeakPoints: String(raw.minPeakPoints ?? 10),
    minPeakMode: raw.minPeakMode === 'RISK_PCT' ? 'RISK_PCT' : 'POINTS',
    minRiskPct: String(raw.minRiskPct ?? 50),
    reEntryEnabled: raw.reEntryEnabled !== false,
    reEntryUseLastBookVolume: raw.reEntryUseLastBookVolume !== false,
    reEntrySlPoints: String(raw.reEntrySlPoints ?? 10),
    reEntrySlBySymbol: reentrySlToForm(raw.reEntrySlBySymbol),
    maxCycles: String(raw.maxCycles ?? 2),
    untilTpOnly: raw.untilTpOnly !== false,
    oppositeFilter: raw.oppositeFilter !== false,
    targetLadderEnabled: Boolean(raw.targetLadderEnabled),
    targetLadderTp1Pct: String(raw.targetLadderTp1Pct ?? 25),
    targetLadderTp2Pct: String(raw.targetLadderTp2Pct ?? 25),
  };
}

function parseProfitProtectPayload(form: ProfitProtectForm): ProfitProtectSettings {
  const bookPct = Number.parseInt(form.bookPct, 10);
  const bookRetraceRaw = Number.parseInt(form.bookRetracePct, 10);
  const bookVolumePct = Number.parseInt(form.bookVolumePct, 10);
  const fullCloseRetrace = Number.parseInt(form.fullCloseRetracePct, 10);
  const minPeak = Number.parseFloat(form.minPeakPoints);
  const minRisk = Number.parseInt(form.minRiskPct, 10);
  const reSl = Number.parseFloat(form.reEntrySlPoints);
  const maxCy = Number.parseInt(form.maxCycles, 10);
  const ladderTp1 = Number.parseInt(form.targetLadderTp1Pct, 10);
  const ladderTp2 = Number.parseInt(form.targetLadderTp2Pct, 10);
  return {
    enabled: form.enabled,
    lossGuard: lossGuardFromForm(form.lossGuard ?? EMPTY_LOSS_GUARD_FORM),
    bookPct: Number.isFinite(bookPct) ? Math.min(99, Math.max(50, bookPct)) : 75,
    ...(Number.isFinite(bookRetraceRaw) && bookRetraceRaw > 0
      ? { bookRetracePct: Math.min(99, Math.max(1, bookRetraceRaw)) }
      : {}),
    bookVolumePct: Number.isFinite(bookVolumePct)
      ? Math.min(100, Math.max(1, bookVolumePct))
      : 50,
    fullCloseRetracePct: Number.isFinite(fullCloseRetrace)
      ? Math.min(99, Math.max(0, fullCloseRetrace))
      : 40,
    minPeakPoints: Number.isFinite(minPeak) ? Math.max(0, minPeak) : 10,
    minPeakMode: form.minPeakMode,
    minRiskPct: Number.isFinite(minRisk) ? Math.min(99, Math.max(1, minRisk)) : 50,
    reEntryEnabled: form.reEntryEnabled,
    reEntryUseLastBookVolume: form.reEntryUseLastBookVolume,
    reEntrySlPoints: Number.isFinite(reSl) ? Math.min(500, Math.max(0.01, reSl)) : 10,
    reEntrySlBySymbol: reentrySlFromForm(form.reEntrySlBySymbol),
    maxCycles: Number.isFinite(maxCy) ? Math.min(50, Math.max(0, maxCy)) : 2,
    untilTpOnly: form.untilTpOnly,
    oppositeFilter: form.oppositeFilter,
    targetLadderEnabled: form.targetLadderEnabled,
    targetLadderTp1Pct: Number.isFinite(ladderTp1)
      ? Math.min(100, Math.max(1, ladderTp1))
      : 25,
    targetLadderTp2Pct: Number.isFinite(ladderTp2)
      ? Math.min(100, Math.max(1, ladderTp2))
      : 25,
  };
}

type ConnectionStatus = {
  status: string;
  phoneNumberMasked?: string;
  notifyLiveSignals?: boolean;
  autoTradeEnabled?: boolean;
  autoTradeAccountId?: string;
  autoTradeVolume?: number;
  autoTradeAccounts?: AutoTradeAccountRow[];
  smartOrderEnabled?: boolean;
  smartOrders?: SmartOrder[];
  autoTradeEntryTolerancePoints?: number;
  autoTradeTrailSlEnabled?: boolean;
  autoTradeTrailStartPoints?: number;
  autoTradeTrailSlUpsidePoints?: number;
  autoTradeTrailSlDownsidePoints?: number;
  autoTradeOmitTakeProfit?: boolean;
  enabledGroups?: number;
  forwardMessagesEnabled?: boolean;
  forwardMessagesToChatId?: string;
  forwardMessagesToTitle?: string;
  lastError?: string;
};

type GroupRow = {
  _id?: string;
  chatId: string;
  title: string;
  enabled: boolean;
  isOwnGroup?: boolean;
  historyImportLimit?: number;
};

type ExportRange = 'today' | 'last_week' | 'last_3_months' | 'custom';

function istDateInputValue(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

type SignalRow = {
  id: string;
  status: string;
  ingestKind: string;
  rejectReason?: string;
  tradeTicket?: number;
  tradePending?: boolean;
  tradeAccountId?: string;
  tradeAccountLabel?: string;
  brokerTicketState?: 'pending' | 'position' | 'missing';
  tradeExecutions?: Array<{ accountId: string; tradeTicket: number; tradePending?: boolean }>;
  tradeExecutionError?: string;
  rawMessage?: string;
  signal: {
    symbol: string;
    direction: string;
    stopLoss: number | null;
    entry?: {
      type?: string;
      price?: number | null;
      low?: number | null;
      high?: number | null;
    };
    targets?: Array<{ target: number; price: number }>;
    source?: { groupName?: string; messageId?: number };
  };
  createdAt?: string;
};

type BrokerPick = {
  id: string;
  platform: string;
  brokerName: string;
  accountLogin: string;
  displayName?: string;
  connectionStatus: string;
};

export function TelegramGroupSignalsPanel() {
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [pickedAccounts, setPickedAccounts] = useState<Record<string, boolean>>({});
  const [volumesByAccount, setVolumesByAccount] = useState<Record<string, string>>({});
  const [profitProtectByAccount, setProfitProtectByAccount] = useState<Record<string, ProfitProtectForm>>({});
  const [defaultVolume, setDefaultVolume] = useState('0.01');
  const [smartOrderByAccount, setSmartOrderByAccount] = useState<Record<string, SmartOrderAccountForm>>({});
  const [entryTol, setEntryTol] = useState('3');
  const [trailEnabled, setTrailEnabled] = useState(false);
  const [trailStart, setTrailStart] = useState('20');
  const [trailUpside, setTrailUpside] = useState('5');
  const [trailDownside, setTrailDownside] = useState('5');
  const [brokerAccounts, setBrokerAccounts] = useState<BrokerPick[]>([]);
  const [groupQuery, setGroupQuery] = useState('');
  const [groupsOnlyEnabled, setGroupsOnlyEnabled] = useState(false);
  const [forwardManualDest, setForwardManualDest] = useState('');
  const [forwardNote, setForwardNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [exportSelected, setExportSelected] = useState<Record<string, boolean>>({});
  const [exportRange, setExportRange] = useState<ExportRange>('last_3_months');
  const [exportFrom, setExportFrom] = useState(() => istDateInputValue());
  const [exportTo, setExportTo] = useState(() => istDateInputValue());

  const loadStatus = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('status');
    if (!ok) throw new Error(tgApiMessage(payload, 'Could not load status.'));
    const row = payload as ConnectionStatus;
    setStatus(row);
    const configured = row.autoTradeAccounts?.length
      ? row.autoTradeAccounts
      : row.autoTradeAccountId
        ? [{ accountId: row.autoTradeAccountId, volume: row.autoTradeVolume ?? 0.01 }]
        : [];
    const smartByAccount: Record<string, SmartOrderAccountForm> = {};
    for (const item of configured) {
      if (item.smartOrder) {
        smartByAccount[item.accountId] = {
          enabled: Boolean(item.smartOrder.enabled),
          volume:
            item.smartOrder.volume !== undefined
              ? String(item.smartOrder.volume)
              : String(item.volume ?? defaultVolume),
          stopLossPoints:
            item.smartOrder.stopLossPoints !== undefined ? String(item.smartOrder.stopLossPoints) : '',
          takeProfitPoints:
            item.smartOrder.takeProfitPoints !== undefined ? String(item.smartOrder.takeProfitPoints) : '',
        };
      }
    }
    for (const order of row.smartOrders ?? []) {
      if (!smartByAccount[order.accountId]) {
        smartByAccount[order.accountId] = {
          enabled: true,
          volume: String(order.volume),
          stopLossPoints: String(order.stopLossPoints),
          takeProfitPoints: String(order.takeProfitPoints),
        };
      }
    }
    setSmartOrderByAccount(smartByAccount);
    if (configured.length > 0) {
      const picked: Record<string, boolean> = {};
      const vols: Record<string, string> = {};
      const pp: Record<string, ProfitProtectForm> = {};
      for (const item of configured) {
        picked[item.accountId] = true;
        vols[item.accountId] = String(item.volume);
        pp[item.accountId] = profitProtectFromApi(item.profitProtect);
      }
      setPickedAccounts(picked);
      setVolumesByAccount(vols);
      setProfitProtectByAccount(pp);
      setDefaultVolume(String(configured[0]?.volume ?? 0.01));
    }
    if (row.autoTradeEntryTolerancePoints != null) {
      setEntryTol(String(row.autoTradeEntryTolerancePoints));
    }
    setTrailEnabled(Boolean(row.autoTradeTrailSlEnabled));
    if (row.autoTradeTrailStartPoints != null) setTrailStart(String(row.autoTradeTrailStartPoints));
    if (row.autoTradeTrailSlUpsidePoints != null) setTrailUpside(String(row.autoTradeTrailSlUpsidePoints));
    if (row.autoTradeTrailSlDownsidePoints != null) setTrailDownside(String(row.autoTradeTrailSlDownsidePoints));
  }, []);

  const loadGroups = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('groups');
    if (!ok) throw new Error(tgApiMessage(payload, 'Could not load groups.'));
    setGroups(parseGroupList(payload));
  }, []);

  const loadSignals = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('signals?limit=80&today=true&listening=1');
    if (!ok) throw new Error(tgApiMessage(payload, 'Could not load signals.'));
    setSignals(Array.isArray(payload) ? (payload as SignalRow[]) : []);
  }, []);

  const refreshAll = useCallback(async () => {
    setBusy('refresh');
    setError('');
    const [st, gr, sg] = await Promise.allSettled([loadStatus(), loadGroups(), loadSignals()]);
    if (st.status === 'rejected') {
      setError(st.reason instanceof Error ? st.reason.message : 'Could not load connection status.');
    } else if (gr.status === 'rejected') {
      setError(gr.reason instanceof Error ? gr.reason.message : 'Could not load saved groups.');
    } else if (sg.status === 'rejected') {
      setError(sg.reason instanceof Error ? sg.reason.message : 'Could not load recent signals.');
    }
    setBusy('');
  }, [loadGroups, loadSignals, loadStatus]);

  const displayGroups = useMemo(
    () =>
      dedupeTelegramGroupList(
        groups.map((row) => ({
          chatId: row.chatId,
          title: row.title,
          enabled: Boolean(row.enabled),
          isOwnGroup: Boolean(row.isOwnGroup),
        })),
      ).map((row) => ({ ...row })),
    [groups],
  );

  const filteredGroups = useMemo(() => {
    const q = groupQuery.trim().toLowerCase();
    return displayGroups.filter((row) => {
      if (groupsOnlyEnabled && !row.enabled) return false;
      if (!q) return true;
      return row.title.toLowerCase().includes(q) || row.chatId.includes(q);
    });
  }, [displayGroups, groupQuery, groupsOnlyEnabled]);

  const exportPickCount = useMemo(
    () => displayGroups.filter((row) => exportSelected[row.chatId]).length,
    [displayGroups, exportSelected],
  );

  useEffect(() => {
    if (displayGroups.length === 0) return;
    setExportSelected((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const row of displayGroups) {
        if (next[row.chatId] === undefined) {
          next[row.chatId] = row.enabled;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [displayGroups]);

  const mt5Accounts = useMemo(
    () => brokerAccounts.filter((row) => row.platform === 'MT5'),
    [brokerAccounts],
  );

  useEffect(() => {
    setVolumesByAccount((prev) => {
      const next = { ...prev };
      for (const account of mt5Accounts) {
        if (next[account.id] === undefined) next[account.id] = defaultVolume;
      }
      return next;
    });
    setProfitProtectByAccount((prev) => {
      const next = { ...prev };
      for (const account of mt5Accounts) {
        if (next[account.id] === undefined) next[account.id] = { ...DEFAULT_PROFIT_PROTECT };
      }
      return next;
    });
  }, [mt5Accounts, defaultVolume]);

  function patchSmartOrder(accountId: string, patch: Partial<SmartOrderAccountForm>) {
    setSmartOrderByAccount((prev) => ({
      ...prev,
      [accountId]: { ...(prev[accountId] ?? DEFAULT_SMART_ORDER), ...patch },
    }));
  }

  function smartOrderPayloadForSave(
    form: SmartOrderAccountForm,
  ): SmartOrderSettings | undefined {
    if (!form.enabled) return { enabled: false };
    const volume = Number.parseFloat(form.volume);
    const stopLossPoints = Number.parseFloat(form.stopLossPoints);
    const takeProfitPoints = Number.parseFloat(form.takeProfitPoints);
    if (!Number.isFinite(volume) || volume < 0.01 || volume > 100) return undefined;
    if (!Number.isFinite(stopLossPoints) || stopLossPoints <= 0) return undefined;
    if (!Number.isFinite(takeProfitPoints) || takeProfitPoints <= 0) return undefined;
    return { enabled: true, volume, stopLossPoints, takeProfitPoints };
  }

  function patchProfitProtect(accountId: string, patch: Partial<ProfitProtectForm>) {
    setProfitProtectByAccount((prev) => ({
      ...prev,
      [accountId]: { ...(prev[accountId] ?? DEFAULT_PROFIT_PROTECT), ...patch },
    }));
  }

  function toggleAutoAccount(accountId: string) {
    setPickedAccounts((prev) => ({ ...prev, [accountId]: !prev[accountId] }));
  }

  function parseAccountVolume(accountId: string): number | undefined {
    const raw = (volumesByAccount[accountId] ?? defaultVolume).trim();
    const volume = Number.parseFloat(raw);
    if (!Number.isFinite(volume) || volume < 0.01) return undefined;
    return volume;
  }

  function buildAccountVolumes(): AutoTradeAccountRow[] | undefined {
    const rows: AutoTradeAccountRow[] = [];
    for (const account of mt5Accounts) {
      if (!pickedAccounts[account.id]) continue;
      const volume = parseAccountVolume(account.id);
      if (volume === undefined) return undefined;
      const smartForm = smartOrderByAccount[account.id] ?? DEFAULT_SMART_ORDER;
      let smartOrder: SmartOrderSettings;
      if (smartForm.enabled) {
        const parsed = smartOrderPayloadForSave(smartForm);
        if (parsed === undefined) return undefined;
        smartOrder = parsed;
      } else {
        smartOrder = { enabled: false };
      }
      rows.push({
        accountId: account.id,
        volume,
        profitProtect: parseProfitProtectPayload(
          profitProtectByAccount[account.id] ?? DEFAULT_PROFIT_PROTECT,
        ),
        smartOrder,
      });
    }
    return rows;
  }

  const enabledGroupCount = useMemo(
    () => displayGroups.filter((row) => row.enabled).length,
    [displayGroups],
  );

  const loadBrokers = useCallback(async () => {
    try {
      const response = await fetch('/api/brokers/accounts', { cache: 'no-store', credentials: 'same-origin' });
      const payload = await response.json();
      if (Array.isArray(payload)) setBrokerAccounts(payload as BrokerPick[]);
    } catch {
      /* optional */
    }
  }, []);

  useEffect(() => {
    void loadBrokers();
  }, [loadBrokers]);

  useEffect(() => {
    void refreshAll();
    const timer = setInterval(() => void loadSignals().catch(() => undefined), 30_000);
    return () => clearInterval(timer);
  }, [loadSignals, refreshAll]);

  async function postJson(path: string, body?: unknown) {
    const { ok, payload } = await tgFetchJson(path, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!ok) throw new Error(tgApiMessage(payload, 'Request failed.'));
    return payload;
  }

  async function patchJson(path: string, body: unknown) {
    const { ok, payload } = await tgFetchJson(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    if (!ok) throw new Error(tgApiMessage(payload, 'Request failed.'));
    return payload;
  }

  async function sendPhone() {
    setBusy('phone');
    setError('');
    try {
      await postJson('connect/phone', { phoneNumber: phone.trim() });
      setInfo('OTP sent on Telegram. Enter the code below.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send code.');
    } finally {
      setBusy('');
    }
  }

  async function sendCode() {
    setBusy('code');
    setError('');
    try {
      const result = await postJson('connect/code', { code: code.trim() }) as { status?: string };
      if (result.status === 'awaiting_password') {
        setInfo('2FA enabled — enter your Telegram password.');
      } else {
        setInfo('Telegram connected.');
        await refreshAll();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Code rejected.');
    } finally {
      setBusy('');
    }
  }

  async function sendPassword() {
    setBusy('password');
    setError('');
    try {
      await postJson('connect/password', { password });
      setInfo('Telegram connected with 2FA.');
      await refreshAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Password rejected.');
    } finally {
      setBusy('');
    }
  }

  async function disconnect() {
    setBusy('disconnect');
    setError('');
    try {
      await postJson('disconnect');
      setInfo('Disconnected.');
      await refreshAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Disconnect failed.');
    } finally {
      setBusy('');
    }
  }

  async function discoverGroups() {
    setBusy('discover');
    setError('');
    setInfo('');
    try {
      const { ok, status, payload } = await tgFetchJson('groups/discover');
      if (status === 401) {
        setError('Your web session expired. Reload the page and sign in again.');
        return;
      }
      if (!ok) throw new Error(tgApiMessage(payload, 'Discover failed.'));

      const { discovered: count, groups: synced } = parseDiscoverPayload(payload);
      let list = synced;
      if (list.length === 0) {
        const { ok: groupsOk, payload: groupsPayload } = await tgFetchJson('groups');
        if (groupsOk) list = parseGroupList(groupsPayload);
      }
      setGroups(list);
      const total = Math.max(count, list.length);
      if (total === 0) {
        setInfo('No Telegram groups or channels found on this account.');
      } else {
        setInfo(
          `Loaded ${total} chat(s). Enable “Read” on signal sources; same list for Message forward destination.`,
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Discover failed.');
    } finally {
      setBusy('');
    }
  }

  async function toggleGroup(chatId: string, enabled: boolean) {
    setBusy(`tg-${chatId}`);
    setError('');
    try {
      await patchJson(`groups/${encodeURIComponent(chatId)}`, { enabled });
      setExportSelected((prev) => ({ ...prev, [chatId]: enabled }));
      await loadGroups();
      await loadStatus();
      await loadSignals();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update group.');
    } finally {
      setBusy('');
    }
  }

  async function toggleTrailSl() {
    const next = !trailEnabled;
    setBusy('trail-sl');
    setError('');
    try {
      await patchJson('settings/trail-sl', { enabled: next });
      setTrailEnabled(next);
      setInfo(
        next
          ? 'SL trail ON — open trades will trail on SL; push/in-app alert when SL price changes.'
          : 'SL trail OFF — broker uses signal SL + TP.',
      );
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not toggle SL trail.');
    } finally {
      setBusy('');
    }
  }

  async function saveMessageForward(enabled: boolean, destinationChatId: string, destinationTitle: string) {
    if (enabled && !destinationChatId.trim()) {
      setForwardNote({ kind: 'error', text: 'Pick a destination group first, then turn forward on.' });
      return;
    }
    setBusy('forward');
    setError('');
    setForwardNote(null);
    try {
      await patchJson('settings/message-forward', {
        enabled,
        destinationChatId: destinationChatId.trim() || undefined,
        destinationTitle: destinationTitle.trim() || undefined,
      });
      await loadStatus();
      setForwardNote({
        kind: 'ok',
        text: enabled ? `Forward is ON → ${destinationTitle || destinationChatId}` : 'Forward is OFF.',
      });
    } catch (e) {
      setForwardNote({
        kind: 'error',
        text: e instanceof Error ? e.message : 'Could not save message forward settings.',
      });
    } finally {
      setBusy('');
    }
  }

  async function saveAutoTrade(enabled: boolean) {
    setBusy('auto-trade');
    setError('');
    const accountVolumes = buildAccountVolumes();
    if (enabled && (accountVolumes === undefined || accountVolumes.length === 0)) {
      setError(
        accountVolumes === undefined
          ? 'Each selected account needs lots ≥ 0.01; Smart Order rows need smart lots + SL/TP.'
          : 'Select at least one MT5 account for auto-trade.',
      );
      setBusy('');
      return;
    }
    try {
      const tol = Number.parseFloat(entryTol);
      const startPts = Number.parseFloat(trailStart);
      const upPts = Number.parseFloat(trailUpside);
      const downPts = Number.parseFloat(trailDownside);
      await patchJson('settings/auto-trade', {
        enabled,
        smartOrderEnabled: Boolean(accountVolumes?.some((row) => row.smartOrder?.enabled)),
        accountVolumes: accountVolumes ?? [],
        entryTolerancePoints: Number.isFinite(tol) ? tol : 3,
        trailSlEnabled: trailEnabled,
        trailStartPoints: Number.isFinite(startPts) ? startPts : 20,
        trailSlUpsidePoints: Number.isFinite(upPts) ? upPts : 5,
        trailSlDownsidePoints: Number.isFinite(downPts) ? downPts : 5,
        omitTakeProfit: trailEnabled,
      });
      setInfo(
        enabled
          ? `MT5 auto-trade on ${accountVolumes?.length ?? 0} account(s) — per-account lots saved.`
          : 'MT5 auto-trade disabled.',
      );
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update auto-trade.');
    } finally {
      setBusy('');
    }
  }

  async function exportSignalsXlsx() {
    const chatIds = displayGroups.filter((row) => exportSelected[row.chatId]).map((row) => row.chatId);
    if (chatIds.length === 0) {
      setError('Select at least one group to export.');
      return;
    }
    if (exportRange === 'custom' && (!exportFrom.trim() || !exportTo.trim())) {
      setError('Choose custom from and to dates (IST).');
      return;
    }
    setBusy('export');
    setError('');
    setInfo('');
    try {
      const body: Record<string, unknown> = { chatIds, range: exportRange };
      if (exportRange === 'custom') {
        body.fromDate = exportFrom.trim();
        body.toDate = exportTo.trim();
      }
      const { ok, blob, filename, rowCount } = await tgFetchBlob('signals/export', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (!ok) {
        const text = await blob.text();
        let msg = 'Export failed.';
        try {
          msg = tgApiMessage(JSON.parse(text) as unknown, msg);
        } catch {
          if (text.trim()) msg = text.trim();
        }
        throw new Error(msg);
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      const rows = rowCount ?? 0;
      setInfo(
        rows > 0
          ? `Downloaded ${filename} — ${rows} row(s), ${chatIds.length} sheet(s).`
          : `Downloaded ${filename} (headers only). Run History on the group, then export again.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setBusy('');
    }
  }

  async function importHistory(chatId: string) {
    setBusy(`hist-${chatId}`);
    setError('');
    try {
      const result = await postJson(`groups/${encodeURIComponent(chatId)}/import-history`, { limit: 200 }) as { processed?: number };
      setInfo(`History import: ${result.processed ?? 0} valid signals.`);
      await loadSignals();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      setBusy('');
    }
  }

  const connected = status?.status === 'connected';

  return (
    <div className="tg-signals-page">
      <header className="section-panel tg-signals-hero">
        <div className="tg-signals-hero-top">
          <div>
            <span className="eyebrow">TELEGRAM READER</span>
            <h2 className="tg-signals-hero-title">Group &amp; channel signals</h2>
          </div>
          <button type="button" className="lab-secondary-btn" disabled={!!busy} onClick={() => void refreshAll()}>
            {busy === 'refresh' ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
            {' '}Refresh
          </button>
        </div>
        <div className="tg-stat-row">
          <span className={`tg-stat-pill ${connected ? 'is-on' : ''}`}>
            <Radio size={12} />
            {status?.status ?? '…'}
          </span>
          {status?.phoneNumberMasked ? <span className="tg-stat-pill">{status.phoneNumberMasked}</span> : null}
          {connected ? (
            <span className="tg-stat-pill is-on">
              {enabledGroupCount} listening · {displayGroups.length} saved
            </span>
          ) : null}
        </div>
      </header>

      {info ? <p className="trade-success tg-signals-banner" role="status">{info}</p> : null}
      {error ? <p className="broker-alert tg-signals-banner" role="alert">{error}</p> : null}

      <div className="tg-signals-body">
        {!connected ? (
          <section className="section-panel tg-card tg-connect-card">
            <h3 className="tg-card-title"><Radio size={14} /> Connection</h3>
            <div className="tg-form-stack">
              <label>Phone number <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" /></label>
              <p className="zone-copy">Same as in the Telegram app (+ country code).</p>
              <button type="button" className="lab-primary-btn" disabled={!!busy} onClick={() => void sendPhone()}>
                {busy === 'phone' ? <LoaderCircle size={14} className="spin" /> : null} Send OTP
              </button>
              <label>OTP <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="12345" /></label>
              <button type="button" className="lab-secondary-btn" disabled={!!busy} onClick={() => void sendCode()}>Verify code</button>
              {status?.status === 'awaiting_password' ? (
                <>
                  <label>2FA <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
                  <button type="button" className="lab-secondary-btn" disabled={!!busy} onClick={() => void sendPassword()}>Verify password</button>
                </>
              ) : null}
            </div>
          </section>
        ) : (
          <div className="tg-row-2up tg-connected-strip">
            <section className="section-panel tg-card">
              <h3 className="tg-card-title"><Radio size={14} /> Connection</h3>
              <button type="button" className="lab-secondary-btn" disabled={!!busy} onClick={() => void disconnect()}>
                <Unplug size={14} /> Disconnect Telegram
              </button>
            </section>
            <section className="section-panel tg-card">
              <div className="tg-forward-head">
                <h3 className="tg-card-title">Message forward</h3>
                <label className="tg-forward-toggle" title={status?.forwardMessagesEnabled ? 'Turn forward off' : 'Turn forward on'}>
                  <span className={status?.forwardMessagesEnabled ? 'tg-forward-state on' : 'tg-forward-state'}>
                    {busy === 'forward' ? 'Saving…' : status?.forwardMessagesEnabled ? 'ON' : 'OFF'}
                  </span>
                  <span className="switch">
                    <input
                      type="checkbox"
                      aria-label="Message forward on/off"
                      checked={Boolean(status?.forwardMessagesEnabled)}
                      disabled={!!busy}
                      onChange={(e) =>
                        void saveMessageForward(
                          e.target.checked,
                          status?.forwardMessagesToChatId ?? '',
                          status?.forwardMessagesToTitle ?? '',
                        )
                      }
                    />
                    <span className="switch-slider" />
                  </span>
                </label>
              </div>
              {forwardNote ? (
                <p className={forwardNote.kind === 'ok' ? 'tg-forward-note ok' : 'tg-forward-note error'} role="status">
                  {forwardNote.text}
                </p>
              ) : null}
              {status?.forwardMessagesToChatId &&
              displayGroups.some((g) => g.enabled && g.chatId === status.forwardMessagesToChatId) ? (
                <p className="tg-forward-note error">
                  The destination group is also being read (listening). Messages forwarded there are not forwarded
                  again, but turn off Read on it to avoid duplicate signals.
                </p>
              ) : null}
              <p className="fusion-muted" style={{ margin: '0 0 10px', fontSize: 13 }}>
                Send messages as the configured Telegram bot without showing the original sender. Your connected
                account reads the sources; the bot needs send access only in the destination. Protected content
                cannot be sent. Do not enable “Read” on the destination (loop risk).
              </p>
              <label className="tg-form-stack" style={{ marginTop: 10 }}>
                <span className="fusion-muted">Destination group (your personal / maze group)</span>
                <select
                  className="tg-select-full"
                  value={status?.forwardMessagesToChatId ?? ''}
                  disabled={!!busy || displayGroups.length === 0}
                  onChange={(e) => {
                    const chatId = e.target.value;
                    const title = displayGroups.find((g) => g.chatId === chatId)?.title ?? '';
                    setForwardManualDest('');
                    void saveMessageForward(Boolean(status?.forwardMessagesEnabled), chatId, title);
                  }}
                >
                  <option value="">
                    {displayGroups.length === 0
                      ? '— Sync from Telegram first —'
                      : `— pick destination (${displayGroups.length} chats) —`}
                  </option>
                  {displayGroups.map((g) => (
                    <option key={g.chatId} value={g.chatId}>
                      {g.title}
                      {g.enabled ? ' · listening' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="tg-form-stack" style={{ marginTop: 8 }}>
                <span className="fusion-muted">Or @username / invite link / chat id</span>
                <span className="tg-forward-manual-row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    className="tg-select-full"
                    style={{ flex: '1 1 200px' }}
                    value={forwardManualDest}
                    disabled={!!busy}
                    placeholder="@MyGroup or -100… or t.me/…"
                    onChange={(e) => setForwardManualDest(e.target.value)}
                  />
                  <button
                    type="button"
                    className="lab-secondary-btn"
                    disabled={!!busy || !forwardManualDest.trim()}
                    onClick={() =>
                      void saveMessageForward(
                        Boolean(status?.forwardMessagesEnabled),
                        forwardManualDest.trim(),
                        '',
                      )
                    }
                  >
                    Set destination
                  </button>
                </span>
              </label>
            </section>
          </div>
        )}

        {connected ? <TelegramParserTemplates groups={displayGroups} /> : null}

        {connected ? (
          <section className="section-panel tg-card tg-card-accent tg-auto-trade-card">
              <h3 className="tg-card-title"><Wifi size={14} /> MT5 auto-trade</h3>
              <div className="tg-auto-trade-hints zone-copy">
                <div className="tg-hint-row tg-hint-row-duo">
                  <p>Market or pending limit/stop entry · SL from signal</p>
                  <p>Deleted signal message closes or cancels tickets</p>
                </div>
                <p className="tg-hint-row tg-hint-row-solo">
                  Optional step trail SL from entry (no fixed TP) — see fields below. Profit protection books on peak retrace; remaining lots trail after a partial book using the same step-trail settings (runner SL).
                </p>
              </div>
              <label className="lab-inline-check tg-card-check">
                <input
                  type="checkbox"
                  checked={Boolean(status?.autoTradeEnabled)}
                  onChange={(e) => void saveAutoTrade(e.target.checked)}
                  disabled={!!busy}
                />
                  <span>
                    Place orders on live signals (independent of main Auto-Trade engine — same MT5 account OK)
                  </span>
              </label>
              <div className="tg-form-stack tg-auto-trade-form">
                {mt5Accounts.length === 0 ? (
                  <p className="zone-copy">Add and connect an MT5 account under Broker accounts first.</p>
                ) : (
                  <>
                    <div className="tg-auto-trade-default">
                      <label>
                        Default lots
                        <input
                          value={defaultVolume}
                          onChange={(e) => setDefaultVolume(e.target.value)}
                          placeholder="0.01"
                          inputMode="decimal"
                        />
                      </label>
                      <label>
                        <span className="field-label-row">Entry tolerance (pts)<InfoTip k="tgEntryTol" /></span>
                        <input value={entryTol} onChange={(e) => setEntryTol(e.target.value)} placeholder="3" />
                      </label>
                    </div>
                    <p className="zone-copy tg-hint-row-solo">
                      Within tolerance → market; farther away → BUY/SELL limit or stop on broker (e.g. breakout = Buy Stop).
                    </p>
                    <div className="tg-trail-toggle-row">
                      <button
                        type="button"
                        className={trailEnabled ? 'lab-primary-btn' : 'lab-secondary-btn'}
                        disabled={!!busy}
                        onClick={() => void toggleTrailSl()}
                      >
                        {busy === 'trail-sl' ? (
                          <LoaderCircle size={14} className="spin" />
                        ) : (
                          <TrendingUp size={14} />
                        )}
                        {' '}
                        {trailEnabled ? 'SL trail: ON' : 'SL trail: OFF'}
                      </button>
                      <span className="zone-copy">
                        Click to trail on live SL (no fixed TP) or use signal TP when off.
                      </span>
                      <InfoTip k="tgTrail" />
                    </div>
                    {trailEnabled ? (
                      <div className="tg-auto-trade-default">
                        <label>
                          <span className="field-label-row">Start trail after (pts peak)<InfoTip k="tgTrailStart" /></span>
                          <input value={trailStart} onChange={(e) => setTrailStart(e.target.value)} placeholder="20" />
                        </label>
                        <label>
                          <span className="field-label-row">Trail SL upside (BUY step pts)<InfoTip k="tgTrailStep" /></span>
                          <input value={trailUpside} onChange={(e) => setTrailUpside(e.target.value)} placeholder="5" />
                        </label>
                        <label>
                          <span className="field-label-row">Trail SL downside (SELL step pts)<InfoTip k="tgTrailStep" /></span>
                          <input value={trailDownside} onChange={(e) => setTrailDownside(e.target.value)} placeholder="5" />
                        </label>
                      </div>
                    ) : null}
                    <p className="zone-copy tg-hint-row-solo">
                      Example BUY entry 4000, start 20, upside 5: at price 4025 SL trails to 4005; each +20 peak adds +5 on SL.
                    </p>
                    <div className="tg-acct-list" role="list" aria-label="Auto-trade accounts">
                      {mt5Accounts.map((account) => {
                        const on = Boolean(pickedAccounts[account.id]);
                        const pp = profitProtectByAccount[account.id] ?? DEFAULT_PROFIT_PROTECT;
                        const smart = smartOrderByAccount[account.id] ?? DEFAULT_SMART_ORDER;
                        return (
                          <article
                            key={account.id}
                            className={`tg-acct-block${on ? ' is-on' : ''}`}
                            role="listitem"
                          >
                            <div className={`tg-acct-row${on ? ' is-on' : ''}`}>
                              <label className="tg-acct-pick">
                                <input
                                  type="checkbox"
                                  checked={on}
                                  onChange={() => toggleAutoAccount(account.id)}
                                  aria-label={`Auto-trade on ${brokerAccountLabel(account)}`}
                                />
                              </label>
                              <div className="tg-acct-meta">
                                <strong title={brokerAccountLabel(account)}>{brokerAccountLabel(account)}</strong>
                                <span className={`manual-trade-status-badge ${account.connectionStatus.toLowerCase()}`}>
                                  {account.connectionStatus}
                                </span>
                              </div>
                              <label className="tg-acct-lots">
                                <span className="tg-acct-lots-label">Lots</span>
                                <input
                                  value={volumesByAccount[account.id] ?? defaultVolume}
                                  onChange={(e) =>
                                    setVolumesByAccount((prev) => ({ ...prev, [account.id]: e.target.value }))
                                  }
                                  inputMode="decimal"
                                  aria-label={`Lots for ${account.accountLogin}`}
                                />
                              </label>
                            </div>
                            {on ? (
                              <>
                              <div className="tg-pp-panel">
                                  <label className="lab-inline-check tg-pp-toggle">
                                    <input
                                      type="checkbox"
                                      checked={smart.enabled}
                                      onChange={(e) =>
                                        patchSmartOrder(account.id, { enabled: e.target.checked })
                                      }
                                    />
                                    <span>Smart Order (this account) — smart + signal order both</span> <InfoTip k="tgSmart" />
                                  </label>
                                  {smart.enabled ? (
                                    <div className="tg-auto-trade-default">
                                      <label>
                                        <span className="field-label-row">Smart lots<InfoTip k="tgSmartLevels" /></span>
                                        <input
                                          inputMode="decimal"
                                          value={smart.volume}
                                          onChange={(e) =>
                                            patchSmartOrder(account.id, { volume: e.target.value })
                                          }
                                          placeholder="0.01"
                                        />
                                      </label>
                                      <label>
                                        SL points
                                        <input
                                          inputMode="decimal"
                                          value={smart.stopLossPoints}
                                          onChange={(e) =>
                                            patchSmartOrder(account.id, { stopLossPoints: e.target.value })
                                          }
                                          placeholder="e.g. 5"
                                        />
                                      </label>
                                      <label>
                                        TP points
                                        <input
                                          inputMode="decimal"
                                          value={smart.takeProfitPoints}
                                          onChange={(e) =>
                                            patchSmartOrder(account.id, { takeProfitPoints: e.target.value })
                                          }
                                          placeholder="e.g. 10"
                                        />
                                      </label>
                                    </div>
                                  ) : null}
                                </div>
                              <div className="tg-pp-panel">
                                <label className="lab-inline-check tg-pp-toggle">
                                  <input
                                    type="checkbox"
                                    checked={pp.enabled}
                                    onChange={(e) =>
                                      patchProfitProtect(account.id, { enabled: e.target.checked })
                                    }
                                  />
                                  <span>Profit protection</span>
                                  <InfoTip k="ppMain" />
                                </label>
                                {pp.enabled ? (
                                  <>
                                    <p className="zone-copy tg-pp-hint">
                                      High varun {impliedBookRetrace(pp)}% retrace → {pp.bookVolumePct}% lots close.
                                      {Number(pp.fullCloseRetracePct) > 0 ? (
                                        <>
                                          {' '}
                                          {pp.fullCloseRetracePct}% retrace → urlele full close.
                                        </>
                                      ) : null}
                                      {pp.reEntryUseLastBookVolume ? ' Re-entry = last closed lots.' : ' Re-entry = account lots.'}
                                    </p>
                                    <div className="tg-pp-fields">
                                      <label>
                                        <span className="field-label-row">Peak lock % (50–99, optional)<InfoTip k="ppPeakLock" /></span>
                                        <input
                                          value={pp.bookPct}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, { bookPct: e.target.value })
                                          }
                                          inputMode="numeric"
                                          placeholder="75"
                                        />
                                      </label>
                                      <label>
                                        <span className="field-label-row">First book retrace % (blank = 100 − peak lock)<InfoTip k="ppBookRetrace" /></span>
                                        <input
                                          value={pp.bookRetracePct}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, { bookRetracePct: e.target.value })
                                          }
                                          inputMode="numeric"
                                          placeholder={String(impliedBookRetrace(pp))}
                                        />
                                      </label>
                                      <label>
                                        <span className="field-label-row">Close on first retrace % (1–100 lots)<InfoTip k="ppBookVolume" /></span>
                                        <input
                                          value={pp.bookVolumePct}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, { bookVolumePct: e.target.value })
                                          }
                                          inputMode="numeric"
                                        />
                                      </label>
                                      <label>
                                        <span className="field-label-row">Full close retrace % (0 = off)<InfoTip k="ppFullRetrace" /></span>
                                        <input
                                          value={pp.fullCloseRetracePct}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, {
                                              fullCloseRetracePct: e.target.value,
                                            })
                                          }
                                          inputMode="numeric"
                                          placeholder="40"
                                        />
                                      </label>
                                      <label>
                                        <span className="field-label-row">Min peak (pts)<InfoTip k="ppMinPeak" /></span>
                                        <input
                                          value={pp.minPeakPoints}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, { minPeakPoints: e.target.value })
                                          }
                                          inputMode="decimal"
                                          disabled={pp.minPeakMode === 'RISK_PCT'}
                                          placeholder="10"
                                        />
                                      </label>
                                      <label className="lab-inline-check tg-pp-check">
                                        <input
                                          type="checkbox"
                                          checked={pp.minPeakMode === 'RISK_PCT'}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, {
                                              minPeakMode: e.target.checked ? 'RISK_PCT' : 'POINTS',
                                            })
                                          }
                                        />
                                        <span>Min peak from signal risk (AUTO-style)</span> <InfoTip k="ppMinPeak" />
                                      </label>
                                      {pp.minPeakMode === 'RISK_PCT' ? (
                                        <label>
                                          <span className="field-label-row">Min peak (% of SL risk)<InfoTip k="ppMinPeak" /></span>
                                          <input
                                            value={pp.minRiskPct}
                                            onChange={(e) =>
                                              patchProfitProtect(account.id, { minRiskPct: e.target.value })
                                            }
                                            inputMode="numeric"
                                            placeholder="50"
                                          />
                                        </label>
                                      ) : null}
                                      <label>
                                        <span className="field-label-row">Re-entry SL (pts)<InfoTip k="ppReentrySl" /></span>
                                        <input
                                          value={pp.reEntrySlPoints}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, { reEntrySlPoints: e.target.value })
                                          }
                                          inputMode="decimal"
                                          disabled={!pp.reEntryEnabled}
                                        />
                                      </label>
                                      <label>
                                        <span className="field-label-row">Max cycles (0 = unlimited)<InfoTip k="ppMaxCycles" /></span>
                                        <input
                                          value={pp.maxCycles}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, { maxCycles: e.target.value })
                                          }
                                          inputMode="numeric"
                                        />
                                      </label>
                                      <label className="lab-inline-check tg-pp-check">
                                        <input
                                          type="checkbox"
                                          checked={pp.reEntryEnabled}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, { reEntryEnabled: e.target.checked })
                                          }
                                        />
                                        <span>Re-entry after flat</span> <InfoTip k="ppReentry" />
                                      </label>
                                      <label className="lab-inline-check tg-pp-check">
                                        <input
                                          type="checkbox"
                                          checked={pp.reEntryUseLastBookVolume}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, {
                                              reEntryUseLastBookVolume: e.target.checked,
                                            })
                                          }
                                          disabled={!pp.reEntryEnabled}
                                        />
                                        <span>Re-entry volume = last book close</span> <InfoTip k="ppReentryVolume" />
                                      </label>
                                      <label className="lab-inline-check tg-pp-check">
                                        <input
                                          type="checkbox"
                                          checked={pp.untilTpOnly}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, { untilTpOnly: e.target.checked })
                                          }
                                        />
                                        <span>Keep signal TP on broker</span> <InfoTip k="ppKeepTp" />
                                      </label>
                                      <label className="lab-inline-check tg-pp-check">
                                        <input
                                          type="checkbox"
                                          checked={pp.oppositeFilter}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, { oppositeFilter: e.target.checked })
                                          }
                                        />
                                        <span>Stop if price hits signal SL</span> <InfoTip k="ppOpposite" />
                                      </label>
                                      <label className="lab-inline-check tg-pp-check">
                                        <input
                                          type="checkbox"
                                          checked={pp.targetLadderEnabled}
                                          onChange={(e) =>
                                            patchProfitProtect(account.id, {
                                              targetLadderEnabled: e.target.checked,
                                            })
                                          }
                                        />
                                        <span>Partial close at signal TP1 / TP2</span> <InfoTip k="ppLadder" />
                                      </label>
                                      {pp.targetLadderEnabled ? (
                                        <p className="zone-copy tg-pp-hint">
                                          Ladder runs on each target before the final TP only (e.g. 2 TPs → TP1 partial;
                                          remainder uses profit protect + runner trail until final TP).
                                        </p>
                                      ) : null}
                                      {pp.targetLadderEnabled ? (
                                        <div className="tg-pp-fields tg-pp-fields-inline">
                                          <label>
                                            <span className="field-label-row">TP1 close (% of entry lots)<InfoTip k="tgLadderPct" /></span>
                                            <input
                                              value={pp.targetLadderTp1Pct}
                                              onChange={(e) =>
                                                patchProfitProtect(account.id, {
                                                  targetLadderTp1Pct: e.target.value,
                                                })
                                              }
                                              inputMode="numeric"
                                              placeholder="25"
                                            />
                                          </label>
                                          <label>
                                            <span className="field-label-row">TP2 close (% of entry lots)<InfoTip k="tgLadderPct" /></span>
                                            <input
                                              value={pp.targetLadderTp2Pct}
                                              onChange={(e) =>
                                                patchProfitProtect(account.id, {
                                                  targetLadderTp2Pct: e.target.value,
                                                })
                                              }
                                              inputMode="numeric"
                                              placeholder="25"
                                            />
                                          </label>
                                        </div>
                                      ) : null}
                                    </div>
                                  </>
                                ) : null}
                                <LossGuardFields
                                  value={pp.lossGuard ?? EMPTY_LOSS_GUARD_FORM}
                                  onChange={(lossGuard) => patchProfitProtect(account.id, { lossGuard })}
                                  disabled={!!busy}
                                />
                                {pp.enabled || pp.lossGuard?.enabled ? (
                                  <ReentrySlBySymbol
                                    rows={pp.reEntrySlBySymbol}
                                    onChange={(reEntrySlBySymbol) => patchProfitProtect(account.id, { reEntrySlBySymbol })}
                                    disabled={!!busy}
                                  />
                                ) : null}
                              </div>
                              </>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>
                  </>
                )}
                <div className="tg-save-row">
                  <button
                    type="button"
                    className="lab-primary-btn"
                    disabled={!!busy}
                    onClick={() => void saveAutoTrade(Boolean(status?.autoTradeEnabled))}
                  >
                    {busy === 'auto-trade' ? (
                      <>
                        <LoaderCircle size={14} className="spin" />
                        {' '}Saving…
                      </>
                    ) : (
                      'Save trade settings'
                    )}
                  </button>
                </div>
              </div>
            </section>
        ) : null}

        {connected && displayGroups.length > 0 ? (
          <section className="section-panel tg-card tg-export-card">
            <div className="tg-card-head tg-export-head">
              <div>
                <h3 className="tg-card-title"><FileSpreadsheet size={14} /> Export to Excel</h3>
                <p className="tg-export-sub">One sheet per group, every status (rejected too), times in IST.</p>
              </div>
            </div>

            <div className="tg-export-grid">
              <div className="tg-export-block">
                <span className="tg-export-label">Period</span>
                <div className="tg-export-seg" role="radiogroup" aria-label="Export period">
                  {(
                    [
                      ['today', 'Today'],
                      ['last_week', '7 days'],
                      ['last_3_months', '3 months'],
                      ['custom', 'Custom'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={exportRange === key}
                      className={exportRange === key ? 'active' : ''}
                      onClick={() => setExportRange(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {exportRange === 'custom' ? (
                  <div className="tg-export-dates">
                    <label>
                      <span>From</span>
                      <input type="date" value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} />
                    </label>
                    <span className="tg-export-dates-sep">→</span>
                    <label>
                      <span>To</span>
                      <input type="date" value={exportTo} onChange={(e) => setExportTo(e.target.value)} />
                    </label>
                  </div>
                ) : null}
              </div>

              <div className="tg-export-block">
                <span className="tg-export-label">
                  Groups
                  <button
                    type="button"
                    className="tg-export-quick"
                    onClick={() => {
                      const next: Record<string, boolean> = {};
                      for (const row of displayGroups) next[row.chatId] = row.enabled;
                      setExportSelected(next);
                    }}
                  >
                    Read ON only
                  </button>
                </span>
                <GroupMultiSelect
                  options={displayGroups}
                  value={displayGroups.filter((row) => exportSelected[row.chatId]).map((row) => row.chatId)}
                  onChange={(ids) => {
                    const picked = new Set(ids);
                    const next: Record<string, boolean> = {};
                    for (const row of displayGroups) next[row.chatId] = picked.has(row.chatId);
                    setExportSelected(next);
                  }}
                  emptyLabel="Select groups…"
                  disabled={busy === 'export'}
                />
              </div>
            </div>

            <div className="tg-export-footer">
              <span className="tg-export-summary">
                {exportPickCount === 0
                  ? 'Pick at least one group.'
                  : `${exportPickCount} group${exportPickCount === 1 ? '' : 's'} → ${exportPickCount} sheet${exportPickCount === 1 ? '' : 's'} · ${
                      exportRange === 'custom'
                        ? `${exportFrom || '…'} to ${exportTo || '…'}`
                        : exportRange === 'today'
                          ? 'today'
                          : exportRange === 'last_week'
                            ? 'last 7 days'
                            : 'last 3 months'
                    }`}
              </span>
              <button
                type="button"
                className="lab-primary-btn"
                disabled={!!busy || exportPickCount === 0}
                onClick={() => void exportSignalsXlsx()}
              >
                {busy === 'export' ? <LoaderCircle size={14} className="spin" /> : <Download size={14} />}
                {' '}
                Download .xlsx
              </button>
            </div>
            <p className="tg-export-tip">Empty file? Choose a longer period or run History on the group first.</p>
          </section>
        ) : null}

        <div className={`tg-row-2up tg-feed-split${connected ? '' : ' tg-feed-split-solo'}`}>
          {connected ? (
            <section className="section-panel tg-card tg-feed-col">
              <div className="tg-card-head">
                <h3 className="tg-card-title">Signal sources</h3>
                <button type="button" className="lab-primary-btn" disabled={!!busy} onClick={() => void discoverGroups()}>
                  {busy === 'discover' ? <LoaderCircle size={14} className="spin" /> : null}
                  Sync from Telegram
                </button>
              </div>
              <div className="tg-group-filters">
                <span className="tg-search-wrap">
                  <Search size={14} />
                  <input
                    value={groupQuery}
                    onChange={(e) => setGroupQuery(e.target.value)}
                    placeholder="Search chats…"
                    aria-label="Search chats"
                  />
                </span>
                <label className="lab-inline-check tg-wrap-check">
                  <input
                    type="checkbox"
                    checked={groupsOnlyEnabled}
                    onChange={(e) => setGroupsOnlyEnabled(e.target.checked)}
                  />
                  <span>Listening only</span>
                </label>
              </div>
              <div className="tg-group-scroll">
                {filteredGroups.map((row) => (
                  <article key={row.chatId} className={`tg-group-row${row.enabled ? ' is-active' : ''}`}>
                    <div className="tg-group-main">
                      <strong title={row.title}>{row.title}</strong>
                      <span className="tg-group-id" title={row.chatId}>{row.chatId}</span>
                    </div>
                    <div className="lab-toolbar tg-group-actions">
                      <label className="lab-inline-check tg-toggle">
                        <input
                          type="checkbox"
                          checked={row.enabled}
                          disabled={!!busy}
                          onChange={(e) => void toggleGroup(row.chatId, e.target.checked)}
                        />
                        <span>Read</span>
                      </label>
                      <button
                        type="button"
                        className="lab-secondary-btn tg-history-btn"
                        disabled={!!busy}
                        onClick={() => void importHistory(row.chatId)}
                      >
                        History
                      </button>
                    </div>
                  </article>
                ))}
                {filteredGroups.length === 0 ? (
                  <div className="broker-empty tg-group-empty">
                    <strong>{displayGroups.length === 0 ? 'No chats yet' : 'No matches'}</strong>
                    <p>
                      {displayGroups.length === 0
                        ? 'Sync from Telegram, then enable signal channels.'
                        : 'Try another search or turn off “Listening only”.'}
                    </p>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          <section className="section-panel tg-card tg-feed-col">
            <h3 className="tg-card-title">Today&apos;s signals (IST, Read ON groups)</h3>
            <ul className="tg-signal-feed tg-signal-feed-scroll">
              {signals.map((row) => (
                <li key={row.id} className="tg-signal-feed-row">
                  <SignalSummary row={row} />
                </li>
              ))}
              {signals.length === 0 ? (
                <li className="zone-copy tg-signal-empty">
                  No signals today from Read ON groups (by Telegram message time). Run History or wait for live posts.
                </li>
              ) : null}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function formatSignalEntry(signal: SignalRow['signal']): string | null {
  const entry = signal.entry;
  if (!entry?.type) return null;
  if (entry.type === 'MARKET') return 'market';
  if (entry.type === 'ZONE' && entry.low != null && entry.high != null) {
    return `${entry.low}–${entry.high}`;
  }
  if (entry.price != null && entry.price > 0) return String(entry.price);
  return null;
}

function SignalSummary({ row }: { row: SignalRow }) {
  const tps = row.signal.targets?.map((t) => `TP${t.target} ${t.price}`).join(' · ') ?? '';
  const entryLabel = formatSignalEntry(row.signal);
  const raw = row.rawMessage?.replace(/\s+/g, ' ').trim() ?? '';
  const ticket =
    row.tradeTicket
    ?? row.tradeExecutions?.find((ex) => ex.tradeTicket > 0)?.tradeTicket;
  const pending =
    row.tradePending
    ?? row.tradeExecutions?.some((ex) => ex.tradePending);
  return (
    <article className="tg-signal-item">
      <div className="tg-signal-head">
        <strong>
          {row.signal.symbol} {row.signal.direction}
        </strong>
        <div className="tg-signal-badges">
          <span
            className={`auto-trade-badge${row.status === 'REJECTED' || row.status === 'CANCELLED' ? ' auto-trade-badge-muted' : ''}`}
          >
            {row.status}
          </span>
          {ticket ? (
            <span
              className="auto-trade-badge"
              title={
                pending
                  ? 'Limit/stop order on MT5 — check Terminal → Trade → Orders (not open Positions).'
                  : 'Live position on MT5'
              }
            >
              {pending ? `Pending #${ticket}` : `MT5 #${ticket}`}
            </span>
          ) : row.status === 'NOTIFIED' && !row.tradeExecutionError ? (
            <span className="auto-trade-badge auto-trade-badge-muted" title="Parsed only; no broker ticket stored">
              No MT5 ticket
            </span>
          ) : null}
          <span className="tg-signal-kind">{row.ingestKind}</span>
        </div>
      </div>
      <p className="tg-signal-meta">
        {entryLabel ? <>Entry {entryLabel} · </> : null}
        SL {row.signal.stopLoss ?? '—'}
        {tps ? <> · {tps}</> : null}
        {row.signal.source?.groupName ? <> · {row.signal.source.groupName}</> : null}
      </p>
      {row.tradeAccountLabel ? (
        <p className="tg-signal-reason" style={{ opacity: 0.85 }}>
          Auto-trade account: <strong>{row.tradeAccountLabel}</strong> (Brokers page — same MT5 login).
        </p>
      ) : null}
      {pending && ticket && row.brokerTicketState === 'pending' ? (
        <p className="tg-signal-reason" style={{ opacity: 0.85 }}>
          Pending on broker — MT5 <strong>Trade → Orders</strong> #{ticket} (not Positions).
        </p>
      ) : null}
      {ticket && row.brokerTicketState === 'missing' ? (
        <p className="tg-signal-reason">
          Ticket #{ticket} not on that account now (cancelled, filled &amp; closed, or wrong terminal).
        </p>
      ) : null}
      {pending && ticket && !row.brokerTicketState ? (
        <p className="tg-signal-reason" style={{ opacity: 0.85 }}>
          Stored as pending #{ticket} — connect broker to verify Orders tab (not Positions).
        </p>
      ) : null}
      {row.tradeExecutionError ? <p className="tg-signal-reason">{row.tradeExecutionError}</p> : null}
      {row.rejectReason ? <p className="tg-signal-reason">{row.rejectReason}</p> : null}
      {(row.status === 'REJECTED' || row.status === 'CANCELLED') && raw ? (
        <p className="tg-signal-raw">
          {raw.slice(0, 200)}
          {raw.length > 200 ? '…' : ''}
        </p>
      ) : null}
    </article>
  );
}