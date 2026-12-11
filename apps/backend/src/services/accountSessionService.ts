import fs from 'fs';
import path from 'path';
import { chromium, Cookie, LaunchOptions } from 'playwright-core';
import prisma from '../db';
import { BrowserChannel, LogLevel, SOCKET_EVENTS } from '@pr-worker/shared';
import { emitSocketEvent, broadcastStats } from '../socket';
import { SettingsService } from './settingsService';

const SESSIONS_ROOT = path.resolve(__dirname, '../../../../data/ig-sessions');
const LOGIN_PROFILES_ROOT = path.resolve(__dirname, '../../../../data/ig-login-tmp');

export function normalizeIgUsername(raw: string): string {
  const trimmed = raw.trim();
  // Support @name or full instagram.com/name URL
  const urlMatch = trimmed.match(/instagram\.com\/([^/?#]+)/i);
  const candidate = urlMatch ? urlMatch[1] : trimmed;
  return candidate.replace(/^@+/, '').trim().toLowerCase();
}

export function resolvePlaywrightLaunchOptions(
  channel: BrowserChannel,
  headless: boolean
): LaunchOptions {
  const baseArgs = [
    '--disable-blink-features=AutomationControlled',
    '--no-first-run',
    '--no-default-browser-check',
  ];

  const chromeWin = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const chromeWinX86 = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
  const edgeWin = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const edgeWin64 = 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

  if (channel === 'chrome') {
    if (fs.existsSync(chromeWin) || fs.existsSync(chromeWinX86)) {
      return { channel: 'chrome', headless, args: baseArgs };
    }
    if (fs.existsSync(edgeWin) || fs.existsSync(edgeWin64)) {
      return { channel: 'msedge', headless, args: baseArgs };
    }
  } else if (channel === 'msedge') {
    if (fs.existsSync(edgeWin) || fs.existsSync(edgeWin64)) {
      return { channel: 'msedge', headless, args: baseArgs };
    }
    if (fs.existsSync(chromeWin) || fs.existsSync(chromeWinX86)) {
      return { channel: 'chrome', headless, args: baseArgs };
    }
  }

  return { headless, args: baseArgs };
}

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function normalizeSameSite(raw?: unknown): 'Strict' | 'Lax' | 'None' {
  const val = String(raw || '').toLowerCase();
  if (val === 'strict') return 'Strict';
  if (val === 'no_restriction' || val === 'none') return 'None';
  return 'Lax';
}

function parseCookiesInput(input: string | Array<Record<string, unknown>>): Cookie[] {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      parsed = JSON.parse(trimmed);
    } else {
      // Raw Cookie header string (`key1=val1; key2=val2`) or bare sessionid value from DevTools
      if (!trimmed.includes('=') && !/\s/.test(trimmed) && trimmed.length >= 15) {
        return [
          {
            name: 'sessionid',
            value: trimmed,
            domain: '.instagram.com',
            path: '/',
            expires: -1,
            httpOnly: true,
            secure: true,
            sameSite: 'None' as const,
          },
        ];
      }

      const pairs = trimmed
        .split(';')
        .map((p) => p.trim())
        .filter((p) => p.includes('='));
      return pairs.map((pair) => {
        const idx = pair.indexOf('=');
        const name = pair.slice(0, idx).trim();
        const value = pair.slice(idx + 1).trim();
        return {
          name,
          value,
          domain: '.instagram.com',
          path: '/',
          expires: -1,
          httpOnly: name === 'sessionid' || name === 'rur',
          secure: true,
          sameSite: 'None' as const,
        };
      });
    }
  }

  if (parsed && !Array.isArray(parsed) && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.cookies)) {
      parsed = obj.cookies;
    } else {
      return Object.entries(obj).map(([name, value]) => ({
        name,
        value: String(value ?? ''),
        domain: '.instagram.com',
        path: '/',
        expires: -1,
        httpOnly: name === 'sessionid',
        secure: true,
        sameSite: 'None' as const,
      }));
    }
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Format cookies tidak valid. Gunakan JSON array, object, atau string Cookie.');
  }

  return parsed
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && c.name))
    .map((c) => {
      const exp =
        typeof c.expires === 'number'
          ? c.expires
          : typeof c.expirationDate === 'number'
          ? c.expirationDate
          : -1;
      const sameSite = normalizeSameSite(c.sameSite);
      return {
        name: String(c.name),
        value: String(c.value ?? ''),
        domain: String(c.domain || '.instagram.com'),
        path: String(c.path || '/'),
        expires: Number.isFinite(exp) ? exp : -1,
        httpOnly: Boolean(c.httpOnly),
        secure: sameSite === 'None' ? true : Boolean(c.secure ?? true),
        sameSite,
      };
    });
}

export class AccountSessionService {
  private static activeLogins = new Set<string>();

  public static getSessionFilePath(username: string): string {
    ensureDir(SESSIONS_ROOT);
    const clean = normalizeIgUsername(username);
    return path.join(SESSIONS_ROOT, `${clean}.json`);
  }

  public static hasSessionFile(username: string): boolean {
    return fs.existsSync(this.getSessionFilePath(username));
  }

  public static getStorageState(username: string): { cookies: Cookie[]; origins: unknown[] } | null {
    const file = this.getSessionFilePath(username);
    if (!fs.existsSync(file)) return null;
    try {
      const raw = fs.readFileSync(file, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.cookies)) {
        return parsed;
      }
    } catch {}
    return null;
  }

  public static saveStorageState(username: string, state: { cookies: Cookie[]; origins?: unknown[] }) {
    const file = this.getSessionFilePath(username);
    ensureDir(SESSIONS_ROOT);
    fs.writeFileSync(
      file,
      JSON.stringify({ cookies: state.cookies || [], origins: state.origins || [] }, null, 2),
      'utf8'
    );
  }

  public static async importCookies(
    accountId: string,
    cookiesInput: string | Array<Record<string, unknown>>
  ) {
    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account) throw new Error('Account tidak ditemukan');

    const cookies = parseCookiesInput(cookiesInput);
    const hasSessionId = cookies.some((c) => c.name === 'sessionid' && Boolean(c.value));
    if (!hasSessionId) {
      throw new Error('Cookies harus menyertakan "sessionid" Instagram yang valid.');
    }

    this.saveStorageState(account.username, { cookies, origins: [] });

    const updated = await prisma.account.update({
      where: { id: account.id },
      data: { sessionStatus: 'logged_in' },
    });

    await prisma.activityLog.create({
      data: {
        level: LogLevel.INFO,
        source: 'browser',
        message: `Cookies sesi Instagram diimpor untuk @${account.username} (${cookies.length} cookie)`,
      },
    });

    emitSocketEvent(SOCKET_EVENTS.ACCOUNTS_UPDATE, { total: 1 });
    await broadcastStats();
    return updated;
  }

  public static isLoginInProgress(username: string): boolean {
    return this.activeLogins.has(normalizeIgUsername(username));
  }

  /**
   * Launch an interactive headed browser window so the operator can log into Instagram
   * natively (supporting 2FA/verification) and automatically persist cookies cleanly.
   */
  public static async launchInteractiveLogin(accountId: string) {
    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account) throw new Error('Account tidak ditemukan');

    const clean = normalizeIgUsername(account.username);
    if (this.activeLogins.has(clean)) {
      throw new Error(`Jendela login untuk @${clean} sudah terbuka.`);
    }

    this.activeLogins.add(clean);
    await prisma.account.update({
      where: { id: account.id },
      data: { sessionStatus: 'login_in_progress' },
    });
    emitSocketEvent(SOCKET_EVENTS.ACCOUNTS_UPDATE, { synced: false });

    const settings = await SettingsService.getSettings();
    const launchOpts = resolvePlaywrightLaunchOptions(settings.browserChannel, false);
    const tmpProfileDir = path.join(LOGIN_PROFILES_ROOT, clean);
    ensureDir(tmpProfileDir);

    // Run login session asynchronously so HTTP endpoint returns immediately while browser opens
    void (async () => {
      let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | null = null;
      try {
        await prisma.activityLog.create({
          data: {
            level: LogLevel.INFO,
            source: 'browser',
            message: `Membuka jendela browser login Instagram untuk @${clean}... Silakan login manual di Chrome/Edge.`,
          },
        });

        context = await chromium.launchPersistentContext(tmpProfileDir, {
          ...launchOpts,
          viewport: { width: 1120, height: 780 },
        });

        const existingState = this.getStorageState(clean);
        if (existingState?.cookies?.length) {
          await context.addCookies(existingState.cookies).catch(() => {});
        }

        const page = context.pages()[0] || (await context.newPage());
        await page.goto('https://www.instagram.com/accounts/login/', {
          waitUntil: 'domcontentloaded',
          timeout: 30_000,
        });

        // Poll up to 4 minutes until sessionid + ds_user_id appear and not stuck on login/challenge page
        const deadline = Date.now() + 240_000;
        let loggedIn = false;

        while (Date.now() < deadline) {
          if (context.pages().length === 0) break;
          const cookies = await context.cookies('https://www.instagram.com');
          const sessionCookie = cookies.find((c) => c.name === 'sessionid' && Boolean(c.value));
          const dsUserCookie = cookies.find((c) => c.name === 'ds_user_id' && Boolean(c.value));
          const currentUrl = page.url();

          if (
            sessionCookie &&
            dsUserCookie &&
            !currentUrl.includes('/accounts/login') &&
            !currentUrl.includes('/challenge') &&
            !currentUrl.includes('/suspended')
          ) {
            // Brief settle for all IG cookies to flush
            await new Promise((r) => setTimeout(r, 2000));
            const state = await context.storageState();
            this.saveStorageState(clean, state);
            loggedIn = true;
            break;
          }

          await new Promise((r) => setTimeout(r, 1500));
        }

        await prisma.account.update({
          where: { id: account.id },
          data: { sessionStatus: loggedIn ? 'logged_in' : 'not_logged_in' },
        });

        await prisma.activityLog.create({
          data: {
            level: loggedIn ? LogLevel.INFO : LogLevel.WARN,
            source: 'browser',
            message: loggedIn
              ? `✓ Sesi login Instagram @${clean} berhasil disimpan!`
              : `Login Instagram @${clean} belum selesai / ditutup sebelum login.`,
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal meluncurkan browser login';
        await prisma.account
          .update({
            where: { id: account.id },
            data: { sessionStatus: 'not_logged_in' },
          })
          .catch(() => {});

        await prisma.activityLog.create({
          data: {
            level: LogLevel.ERROR,
            source: 'browser',
            message: `Error login browser @${clean}: ${msg}`,
          },
        });
      } finally {
        if (context) {
          await context.close().catch(() => {});
        }
        this.activeLogins.delete(clean);
        emitSocketEvent(SOCKET_EVENTS.ACCOUNTS_UPDATE, { synced: true });
        await broadcastStats();
      }
    })();

    return { started: true, username: clean };
  }
}
