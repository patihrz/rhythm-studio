import axios, { AxiosError } from 'axios';
import prisma from '../db';
import { redactSecrets } from '../utils/redact';
import {
  NotificationChannelStatus,
  NotificationEventFlags,
  NotificationEventKey,
  NotificationSettingsPublic,
  NotificationTestResult,
} from '@pr-worker/shared';

const SETTINGS_KEY = 'notification_settings';
const DEBOUNCE_MS = 5 * 60_000;
const SEND_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 3;

export const DEFAULT_NOTIFICATION_EVENTS: NotificationEventFlags = {
  workerLifecycle: true,
  consecutiveErrors: true,
  accountIssue: true,
  apiConnection: true,
  limitPause: true,
  taskCompleted: false,
  periodicSummary: false,
};

interface StoredNotificationSettings {
  discordEnabled: boolean;
  discordWebhookUrl: string;
  telegramEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;
  events: NotificationEventFlags;
  summaryInterval: 'hour' | 'day';
  lastSummaryAt: string | null;
  discordStatus: NotificationChannelStatus | null;
  telegramStatus: NotificationChannelStatus | null;
}

interface DebounceState {
  lastSentAt: number;
  suppressed: number;
}

const debounceMap = new Map<string, DebounceState>();
let sendChain: Promise<void> = Promise.resolve();
let sendPausedUntil = 0;

function emptySettings(): StoredNotificationSettings {
  return {
    discordEnabled: false,
    discordWebhookUrl: '',
    telegramEnabled: false,
    telegramBotToken: '',
    telegramChatId: '',
    events: { ...DEFAULT_NOTIFICATION_EVENTS },
    summaryInterval: 'hour',
    lastSummaryAt: null,
    discordStatus: null,
    telegramStatus: null,
  };
}

function maskSecret(value: string): string | undefined {
  if (!value) return undefined;
  if (value.length <= 8) return '••••••••';
  return `••••••••${value.slice(-4)}`;
}

function maskWebhook(url: string): string | undefined {
  if (!url) return undefined;
  return 'https://discord.com/api/webhooks/••••••••';
}

function safeAccountLabel(username?: string | null): string {
  const clean = String(username || '')
    .replace(/^@/, '')
    .replace(/[^A-Za-z0-9._]/g, '')
    .slice(0, 30);
  return clean ? `@${clean}` : 'akun';
}

function sanitizeMessage(message: string): string {
  const redacted = String(redactSecrets(message) || '');
  return redacted
    .replace(/prsa_[A-Za-z0-9]+/g, '[REDACTED]')
    .replace(/https:\/\/(?:canary\.|ptb\.)?(?:discord|discordapp)\.com\/api\/webhooks\/\S+/gi, '[REDACTED]')
    .replace(/\b\d{6,12}:[A-Za-z0-9_-]{20,}\b/g, '[REDACTED]')
    .replace(/\bHWID\b[:\s]*\S+/gi, '[REDACTED]')
    .slice(0, 400);
}

export function isDiscordWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    const allowed =
      host === 'discord.com' ||
      host === 'discordapp.com' ||
      host === 'canary.discord.com' ||
      host === 'ptb.discord.com';
    return url.protocol === 'https:' && allowed && /^\/api\/webhooks\/\d+\/[\w-]+\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}

export function isTelegramBotToken(value: string): boolean {
  return /^\d{6,12}:[A-Za-z0-9_-]{20,}$/.test(value.trim());
}

export function isTelegramChatId(value: string): boolean {
  const clean = value.trim();
  return /^-?\d{5,20}$/.test(clean) || /^@[A-Za-z0-9_]{5,32}$/.test(clean);
}

function classifyHttpFailure(
  channel: 'discord' | 'telegram',
  status?: number,
  network?: boolean
): NotificationTestResult {
  if (network) {
    return { success: false, message: 'Jaringan gagal.', reason: 'network' };
  }
  if (status === 401 || status === 403 || status === 404) {
    return {
      success: false,
      message: channel === 'discord' ? 'URL webhook salah.' : 'Token bot atau chat ID salah.',
      reason: 'invalid',
    };
  }
  if (status === 400) {
    return {
      success: false,
      message: channel === 'discord' ? 'URL webhook salah.' : 'Token bot atau chat ID salah.',
      reason: 'invalid',
    };
  }
  return { success: false, message: 'Pengiriman gagal.', reason: 'network' };
}

function retryAfterMs(err: AxiosError): number | null {
  const status = err.response?.status;
  if (status !== 429) return null;
  const header = err.response?.headers?.['retry-after'];
  const body = err.response?.data as
    | { retry_after?: number; parameters?: { retry_after?: number } }
    | undefined;
  const seconds = Number(body?.retry_after ?? body?.parameters?.retry_after ?? header ?? 1);
  if (!Number.isFinite(seconds) || seconds <= 0) return 1000;
  return Math.min(30_000, Math.ceil(seconds * 1000));
}

function isNetworkError(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  if (err.response) return false;
  return true;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export class NotificationService {
  public static safeAccountLabel = safeAccountLabel;

  public static notify(
    event: NotificationEventKey,
    message: string,
    dedupeKey?: string
  ): void {
    void this.enqueue(event, message, dedupeKey).catch(() => {});
  }

  public static async getPublicSettings(): Promise<NotificationSettingsPublic> {
    const stored = await this.load();
    return this.toPublic(stored);
  }

  public static async saveSettings(input: {
    discordEnabled?: boolean;
    discordWebhookUrl?: string;
    telegramEnabled?: boolean;
    telegramBotToken?: string;
    telegramChatId?: string;
    events?: Partial<NotificationEventFlags>;
    summaryInterval?: 'hour' | 'day';
  }): Promise<NotificationSettingsPublic> {
    const current = await this.load();
    const next: StoredNotificationSettings = {
      ...current,
      discordEnabled:
        typeof input.discordEnabled === 'boolean' ? input.discordEnabled : current.discordEnabled,
      telegramEnabled:
        typeof input.telegramEnabled === 'boolean' ? input.telegramEnabled : current.telegramEnabled,
      telegramChatId:
        typeof input.telegramChatId === 'string' ? input.telegramChatId.trim() : current.telegramChatId,
      events: { ...current.events, ...(input.events || {}) },
      summaryInterval: input.summaryInterval === 'day' ? 'day' : input.summaryInterval === 'hour' ? 'hour' : current.summaryInterval,
    };

    if (typeof input.discordWebhookUrl === 'string' && input.discordWebhookUrl.trim()) {
      const url = input.discordWebhookUrl.trim();
      if (!isDiscordWebhookUrl(url)) {
        throw new Error('URL webhook Discord tidak valid.');
      }
      next.discordWebhookUrl = url;
    }

    if (typeof input.telegramBotToken === 'string' && input.telegramBotToken.trim()) {
      const token = input.telegramBotToken.trim();
      if (!isTelegramBotToken(token)) {
        throw new Error('Token bot Telegram tidak valid.');
      }
      next.telegramBotToken = token;
    }

    if (next.telegramChatId && !isTelegramChatId(next.telegramChatId)) {
      throw new Error('Chat ID Telegram tidak valid.');
    }

    if (next.events.periodicSummary && !current.events.periodicSummary) {
      next.lastSummaryAt = new Date().toISOString();
    }

    await this.persist(next);
    return this.toPublic(next);
  }

  public static async testChannel(input: {
    channel: 'discord' | 'telegram';
    discordWebhookUrl?: string;
    telegramBotToken?: string;
    telegramChatId?: string;
  }): Promise<NotificationTestResult> {
    const stored = await this.load();
    if (input.channel === 'discord') {
      const url = (input.discordWebhookUrl || stored.discordWebhookUrl || '').trim();
      if (!url) {
        return { success: false, message: 'URL webhook Discord belum diisi.', reason: 'invalid' };
      }
      if (!isDiscordWebhookUrl(url)) {
        const result = { success: false, message: 'URL webhook salah.', reason: 'invalid' as const };
        await this.setChannelStatus('discord', result);
        return result;
      }
      const result = await this.deliverDiscord(url, 'Tes notifikasi Rhythm Studio. Jika Anda menerima pesan ini, webhook Discord sudah tersambung.');
      await this.setChannelStatus('discord', result);
      return result;
    }

    const token = (input.telegramBotToken || stored.telegramBotToken || '').trim();
    const chatId = (input.telegramChatId || stored.telegramChatId || '').trim();
    if (!token || !chatId) {
      return { success: false, message: 'Token bot dan chat ID Telegram wajib diisi.', reason: 'invalid' };
    }
    if (!isTelegramBotToken(token) || !isTelegramChatId(chatId)) {
      const result = { success: false, message: 'Token bot atau chat ID salah.', reason: 'invalid' as const };
      await this.setChannelStatus('telegram', result);
      return result;
    }
    const result = await this.deliverTelegram(
      token,
      chatId,
      'Tes notifikasi Rhythm Studio. Jika Anda menerima pesan ini, bot Telegram sudah tersambung.'
    );
    await this.setChannelStatus('telegram', result);
    return result;
  }

  public static async maybeSendPeriodicSummary(): Promise<void> {
    const stored = await this.load();
    if (!stored.events.periodicSummary) return;
    if (!stored.discordEnabled && !stored.telegramEnabled) return;

    const intervalMs = stored.summaryInterval === 'day' ? 24 * 60 * 60_000 : 60 * 60_000;
    const last = stored.lastSummaryAt ? Date.parse(stored.lastSummaryAt) : 0;
    if (last && Date.now() - last < intervalMs) return;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const now = new Date();
    const [completedToday, earnedAgg, activeOrders, problemAccounts] = await Promise.all([
      prisma.task.count({
        where: {
          status: 'COMPLETED',
          reportStatus: { in: ['settled', 'on_check', 'checked'] },
          completedAt: { gte: startOfToday },
        },
      }),
      prisma.task.aggregate({
        where: {
          status: 'COMPLETED',
          reportStatus: { in: ['settled', 'on_check', 'checked'] },
          completedAt: { gte: startOfToday },
        },
        _sum: { reward: true },
      }),
      prisma.task.count({ where: { status: { in: ['PENDING', 'PROCESSING'] } } }),
      prisma.account.count({
        where: {
          OR: [
            { sessionStatus: { in: ['expired', 'checkpoint', 'logged_out'] } },
            { cooldownUntil: { gt: now } },
          ],
        },
      }),
    ]);

    const earned = Number((earnedAgg._sum.reward || 0).toFixed(4));
    const message =
      `Ringkasan Studio: tugas selesai hari ini ${completedToday}, catatan lokal $${earned}, ` +
      `order aktif ${activeOrders}, akun bermasalah ${problemAccounts}. ` +
      `Ini catatan lokal, bukan janji penghasilan.`;

    this.notify('periodicSummary', message, `summary:${stored.summaryInterval}`);
    stored.lastSummaryAt = new Date().toISOString();
    await this.persist(stored);
  }

  private static async enqueue(
    event: NotificationEventKey,
    message: string,
    dedupeKey?: string
  ): Promise<void> {
    const stored = await this.load();
    if (!stored.events[event]) return;
    if (!stored.discordEnabled && !stored.telegramEnabled) return;

    const key = `${event}:${dedupeKey || message}`;
    const now = Date.now();
    const state = debounceMap.get(key);
    if (state && now - state.lastSentAt < DEBOUNCE_MS) {
      state.suppressed += 1;
      await this.log('INFO', `Notifikasi ${event} ditahan, kejadian berulang ${state.suppressed}x.`);
      return;
    }

    const suppressed = state?.suppressed || 0;
    debounceMap.set(key, { lastSentAt: now, suppressed: 0 });
    const suffix = suppressed > 0 ? ` Kejadian serupa sebelumnya: ${suppressed}x.` : '';
    const text = sanitizeMessage(`${message}${suffix}`);

    sendChain = sendChain.then(() => this.dispatch(stored, event, text)).catch(() => {});
    await sendChain;
  }

  private static async dispatch(
    stored: StoredNotificationSettings,
    event: NotificationEventKey,
    text: string
  ): Promise<void> {
    if (stored.discordEnabled && stored.discordWebhookUrl) {
      const result = await this.deliverDiscord(stored.discordWebhookUrl, text);
      await this.setChannelStatus('discord', result);
      await this.log(
        result.success ? 'INFO' : 'WARN',
        result.success
          ? `Notifikasi Discord terkirim untuk kejadian ${event}.`
          : `Notifikasi Discord gagal: ${result.message}`
      );
    }
    if (stored.telegramEnabled && stored.telegramBotToken && stored.telegramChatId) {
      const result = await this.deliverTelegram(stored.telegramBotToken, stored.telegramChatId, text);
      await this.setChannelStatus('telegram', result);
      await this.log(
        result.success ? 'INFO' : 'WARN',
        result.success
          ? `Notifikasi Telegram terkirim untuk kejadian ${event}.`
          : `Notifikasi Telegram gagal: ${result.message}`
      );
    }
  }

  private static async deliverDiscord(url: string, text: string): Promise<NotificationTestResult> {
    return this.deliverWithRetry('discord', async () => {
      await axios.post(
        url,
        { content: text.slice(0, 1800) },
        { timeout: SEND_TIMEOUT_MS, validateStatus: (status) => status >= 200 && status < 300 }
      );
    });
  }

  private static async deliverTelegram(
    token: string,
    chatId: string,
    text: string
  ): Promise<NotificationTestResult> {
    return this.deliverWithRetry('telegram', async () => {
      const res = await axios.post(
        `https://api.telegram.org/bot${token}/sendMessage`,
        { chat_id: chatId, text: text.slice(0, 3500) },
        { timeout: SEND_TIMEOUT_MS }
      );
      if (!res.data?.ok) {
        const err = new Error('telegram_rejected') as Error & { status?: number };
        err.status = 400;
        throw err;
      }
    });
  }

  private static async deliverWithRetry(
    channel: 'discord' | 'telegram',
    send: () => Promise<void>
  ): Promise<NotificationTestResult> {
    let last: NotificationTestResult = {
      success: false,
      message: 'Pengiriman gagal.',
      reason: 'network',
    };

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const waitMs = Math.max(0, sendPausedUntil - Date.now());
      if (waitMs > 0) await sleep(waitMs);

      try {
        await send();
        return { success: true, message: 'Terkirim.', reason: 'sent' };
      } catch (err) {
        if (axios.isAxiosError(err)) {
          const limited = retryAfterMs(err);
          if (limited) {
            sendPausedUntil = Date.now() + limited;
            last = { success: false, message: 'Pengiriman ditunda karena batas kirim.', reason: 'network' };
            if (attempt < MAX_ATTEMPTS) continue;
            break;
          }
          last = classifyHttpFailure(channel, err.response?.status, isNetworkError(err));
          if (last.reason === 'invalid') break;
        } else if ((err as { status?: number }).status) {
          last = classifyHttpFailure(channel, (err as { status?: number }).status, false);
          break;
        } else {
          last = { success: false, message: 'Jaringan gagal.', reason: 'network' };
        }
        if (attempt < MAX_ATTEMPTS) await sleep(attempt * 1000);
      }
    }

    return last;
  }

  private static async setChannelStatus(
    channel: 'discord' | 'telegram',
    result: NotificationTestResult
  ): Promise<void> {
    const stored = await this.load();
    const status: NotificationChannelStatus = {
      ok: result.success,
      message: result.message,
      checkedAt: new Date().toISOString(),
    };
    if (channel === 'discord') stored.discordStatus = status;
    else stored.telegramStatus = status;
    await this.persist(stored);
  }

  private static async load(): Promise<StoredNotificationSettings> {
    const row = await prisma.systemSetting.findUnique({ where: { key: SETTINGS_KEY } });
    if (!row?.value) return emptySettings();
    try {
      const parsed = JSON.parse(row.value) as Partial<StoredNotificationSettings>;
      return {
        ...emptySettings(),
        ...parsed,
        events: { ...DEFAULT_NOTIFICATION_EVENTS, ...(parsed.events || {}) },
        summaryInterval: parsed.summaryInterval === 'day' ? 'day' : 'hour',
      };
    } catch {
      return emptySettings();
    }
  }

  private static async persist(settings: StoredNotificationSettings): Promise<void> {
    await prisma.systemSetting.upsert({
      where: { key: SETTINGS_KEY },
      create: { key: SETTINGS_KEY, value: JSON.stringify(settings) },
      update: { value: JSON.stringify(settings) },
    });
  }

  private static toPublic(stored: StoredNotificationSettings): NotificationSettingsPublic {
    return {
      discordEnabled: stored.discordEnabled,
      hasDiscordWebhook: Boolean(stored.discordWebhookUrl),
      maskedDiscordWebhook: maskWebhook(stored.discordWebhookUrl),
      telegramEnabled: stored.telegramEnabled,
      hasTelegramToken: Boolean(stored.telegramBotToken),
      maskedTelegramToken: maskSecret(stored.telegramBotToken),
      telegramChatId: stored.telegramChatId,
      events: { ...stored.events },
      summaryInterval: stored.summaryInterval,
      discordStatus: stored.discordStatus,
      telegramStatus: stored.telegramStatus,
    };
  }

  private static async log(level: 'INFO' | 'WARN', message: string): Promise<void> {
    try {
      await prisma.activityLog.create({
        data: { level, source: 'notify', message: String(redactSecrets(message)) },
      });
    } catch {
      // Notification logging must never interrupt the worker.
    }
  }
}
