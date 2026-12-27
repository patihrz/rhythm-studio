import { useState, useEffect } from 'react';
import { Topbar } from '@/components/layout/Topbar';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useI18nStore, useT } from '@/lib/i18n';
import { RhythmTheme, useThemeStore } from '@/store/useThemeStore';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  BrowserChannel,
  DashboardLocale,
  NotificationEventFlags,
  NotificationSettingsPublic,
  NotificationTestResult,
  WorkerOperationalSettings,
} from '@pr-worker/shared';
import { Save, Loader2, Sun, Moon } from 'lucide-react';

const DEFAULT_EVENTS: NotificationEventFlags = {
  workerLifecycle: true,
  consecutiveErrors: true,
  accountIssue: true,
  apiConnection: true,
  limitPause: true,
  taskCompleted: false,
  periodicSummary: false,
};

export function Settings() {
  const t = useT();
  const { setLocale } = useI18nStore();
  const { theme, setTheme } = useThemeStore();

  const [browserChannel, setBrowserChannel] = useState<BrowserChannel>('chrome');
  const [headless, setHeadless] = useState(true);
  const [extensionUsername, setExtensionUsername] = useState('');
  const [uiLocale, setUiLocale] = useState<DashboardLocale>('id');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [panelPin, setPanelPin] = useState('');
  const [pinNotice, setPinNotice] = useState<string | null>(null);

  const [notify, setNotify] = useState<NotificationSettingsPublic | null>(null);
  const [discordEnabled, setDiscordEnabled] = useState(false);
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState('');
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [events, setEvents] = useState<NotificationEventFlags>(DEFAULT_EVENTS);
  const [summaryInterval, setSummaryInterval] = useState<'hour' | 'day'>('hour');
  const [notifySaving, setNotifySaving] = useState(false);
  const [notifyTesting, setNotifyTesting] = useState<'discord' | 'telegram' | null>(null);
  const [notifyNotice, setNotifyNotice] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.get('/worker/settings'), api.get('/notifications')])
      .then(([settingsRes, notifyRes]) => {
        const s: WorkerOperationalSettings | undefined = settingsRes.data?.data;
        if (s) {
          setBrowserChannel(s.browserChannel);
          setHeadless(s.headless);
          setExtensionUsername(s.extensionUsername || '');
          setUiLocale(s.locale);
          setLocale(s.locale);
        }
        const n: NotificationSettingsPublic | undefined = notifyRes.data?.data;
        if (n) applyNotify(n);
      })
      .finally(() => setLoading(false));
  }, [setLocale]);

  function applyNotify(n: NotificationSettingsPublic) {
    setNotify(n);
    setDiscordEnabled(n.discordEnabled);
    setTelegramEnabled(n.telegramEnabled);
    setTelegramChatId(n.telegramChatId || '');
    setEvents(n.events);
    setSummaryInterval(n.summaryInterval);
    setDiscordWebhookUrl('');
    setTelegramBotToken('');
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    try {
      setSaving(true);
      await api.put('/worker/settings', {
        browserChannel,
        headless,
        extensionUsername,
        locale: uiLocale,
      });
      setLocale(uiLocale);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveNotify() {
    try {
      setNotifySaving(true);
      const res = await api.put('/notifications', {
        discordEnabled,
        discordWebhookUrl: discordWebhookUrl.trim() || undefined,
        telegramEnabled,
        telegramBotToken: telegramBotToken.trim() || undefined,
        telegramChatId,
        events,
        summaryInterval,
      });
      if (res.data?.data) applyNotify(res.data.data);
      setNotifyNotice(t.settings.notifySaved);
    } catch (err: unknown) {
      setNotifyNotice(err instanceof Error ? err.message : t.settings.notifySaved);
    } finally {
      setNotifySaving(false);
    }
  }

  async function handleTest(channel: 'discord' | 'telegram') {
    try {
      setNotifyTesting(channel);
      const res = await api.post(
        '/notifications/test',
        {
          channel,
          discordWebhookUrl: discordWebhookUrl.trim() || undefined,
          telegramBotToken: telegramBotToken.trim() || undefined,
          telegramChatId: telegramChatId.trim() || undefined,
        },
        { timeout: 30_000 }
      );
      const result: NotificationTestResult | undefined = res.data?.data;
      setNotifyNotice(result?.message || t.settings.notifyStatusFail);
      const refreshed = await api.get('/notifications');
      if (refreshed.data?.data) {
        const n = refreshed.data.data as NotificationSettingsPublic;
        setNotify(n);
      }
    } catch (err: unknown) {
      setNotifyNotice(err instanceof Error ? err.message : t.settings.notifyStatusFail);
    } finally {
      setNotifyTesting(null);
    }
  }

  const eventRows: Array<{ key: keyof NotificationEventFlags; label: string }> = [
    { key: 'workerLifecycle', label: t.settings.notifyEventWorker },
    { key: 'consecutiveErrors', label: t.settings.notifyEventErrors },
    { key: 'accountIssue', label: t.settings.notifyEventAccount },
    { key: 'apiConnection', label: t.settings.notifyEventApi },
    { key: 'limitPause', label: t.settings.notifyEventLimit },
    { key: 'taskCompleted', label: t.settings.notifyEventTask },
    { key: 'periodicSummary', label: t.settings.notifyEventSummary },
  ];

  return (
    <>
      <Topbar title={t.settings.title} subtitle={t.settings.subtitle} />

      <main className="flex-1 overflow-y-auto px-5 lg:px-8 pb-8 pt-2 space-y-5 max-w-3xl">
        {savedNotice && (
          <div
            role="status"
            className="rounded-[16px] bg-status-success-bg text-status-success px-4 py-3 text-xs sm:text-sm font-medium"
          >
            {t.settings.savedSuccess}
          </div>
        )}

        {/* Theme Switcher Card (persisted in localStorage rhythm_theme) */}
        <section className="rhythm-card-hero p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-forest-ink">
              {t.settings.themeTitle}
            </h2>
            <p className="text-xs text-forest-muted">{t.settings.themeDesc}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                { key: 'light', label: t.settings.themeLight, Icon: Sun },
                { key: 'dark', label: t.settings.themeDark, Icon: Moon },
              ] as Array<{ key: RhythmTheme; label: string; Icon: typeof Sun }>
            ).map(({ key, label, Icon }) => {
              const active = theme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTheme(key)}
                  aria-pressed={active}
                  className={cn(
                    'flex items-center justify-center gap-2.5 min-h-[44px] px-4 py-2.5 rounded-[10px] text-xs sm:text-sm font-medium transition-colors border',
                    active
                      ? 'bg-lime border-lime text-lime-ink font-semibold'
                      : 'border-forest-border bg-white/10 text-forest-ink hover:bg-white/15'
                  )}
                >
                  <Icon size={15} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <form onSubmit={handleSave} className="space-y-5">
          {/* Browser Engine Card */}
          <div className="rhythm-card p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-ink">
              {t.settings.browserSectionTitle}
            </h3>

            {loading ? (
              <div className="py-4">
                <Loader2 size={20} className="animate-spin text-muted" />
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1.5">
                    {t.settings.browserChannelLabel}
                  </label>
                  <select
                    value={browserChannel}
                    onChange={(e) => setBrowserChannel(e.target.value as BrowserChannel)}
                    className="rhythm-input text-xs sm:text-sm"
                  >
                    <option value="chrome">{t.settings.chromeOption}</option>
                    <option value="msedge">{t.settings.edgeOption}</option>
                    <option value="chromium">{t.settings.chromiumOption}</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-4 p-4 rounded-[18px] bg-surface-subtle">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium text-ink">
                      {t.settings.headlessLabel}
                    </div>
                    <div className="text-xs text-muted mt-0.5 leading-relaxed">
                      {t.settings.headlessDesc}
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={headless}
                    onCheckedChange={setHeadless}
                    aria-label={t.settings.headlessLabel}
                  />
                </div>
              </>
            )}
          </div>

          {/* Extension Companion + Language */}
          <div className="rhythm-card p-6 space-y-5">
            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-ink">
                {t.settings.extSectionTitle}
              </h3>
              <label className="block text-xs font-medium text-ink">
                {t.settings.extUsernameLabel}
              </label>
              <input
                type="text"
                value={extensionUsername}
                onChange={(e) => setExtensionUsername(e.target.value)}
                placeholder="@username_ig_aktif"
                className="rhythm-input font-mono text-xs sm:text-sm"
              />
              <p className="text-xs text-muted leading-relaxed">{t.settings.extDesc}</p>
            </div>

            <div className="pt-4 border-t border-border space-y-2.5">
              <div className="text-xs font-medium text-ink">{t.settings.languageLabel}</div>
              <div className="flex flex-wrap gap-2.5">
                {(['id', 'en'] as DashboardLocale[]).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setUiLocale(loc)}
                    className={cn(
                      'min-h-[44px] px-4 rounded-[10px] text-xs sm:text-sm font-medium border transition-colors',
                      uiLocale === loc
                        ? 'bg-forest border-forest text-forest-ink'
                        : 'bg-surface border-border text-ink hover:bg-surface-hover'
                    )}
                  >
                    {loc === 'id' ? 'ID · Bahasa Indonesia' : 'EN · English'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rhythm-card p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-ink">{t.settings.pinTitle}</h3>
            <p className="text-xs text-muted leading-relaxed">{t.settings.pinDesc}</p>
            <input
              type="password"
              value={panelPin}
              onChange={(e) => setPanelPin(e.target.value)}
              placeholder={t.settings.pinPlaceholder}
              className="rhythm-input text-xs sm:text-sm"
            />
            <button
              type="button"
              className="btn-forest text-xs sm:text-sm"
              onClick={async () => {
                try {
                  await api.post('/panel/pin', { pin: panelPin });
                  setPanelPin('');
                  setPinNotice(t.settings.pinSaved);
                } catch (err: unknown) {
                  setPinNotice(err instanceof Error ? err.message : t.panel.pinWrong);
                }
              }}
            >
              {t.settings.pinSaveBtn}
            </button>
            {pinNotice && <p className="text-xs text-muted">{pinNotice}</p>}
            <div className="pt-3 border-t border-border">
              <div className="text-xs font-medium text-ink">{t.settings.lanHelpTitle}</div>
              <p className="text-xs text-muted mt-1 leading-relaxed">{t.settings.lanHelpDesc}</p>
            </div>
          </div>

          {/* Isolation Notice + Save Button */}
          <div className="rhythm-card-lime p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-display text-sm font-bold">{t.settings.safetyNoteTitle}</div>
              <p className="text-xs opacity-85 leading-relaxed">{t.settings.safetyNoteDesc}</p>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-forest text-xs sm:text-sm shrink-0"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {t.settings.saveBtn}
            </button>
          </div>
        </form>

        <section className="rhythm-card p-6 space-y-5">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-ink">{t.settings.notifyTitle}</h3>
            <p className="text-xs text-muted leading-relaxed">{t.settings.notifyDesc}</p>
            <p className="text-xs text-ink leading-relaxed">{t.settings.notifySecretWarn}</p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4 p-4 rounded-[18px] bg-surface-subtle">
              <div className="text-xs sm:text-sm font-medium text-ink">{t.settings.notifyDiscordEnable}</div>
              <ToggleSwitch
                checked={discordEnabled}
                onCheckedChange={setDiscordEnabled}
                aria-label={t.settings.notifyDiscordEnable}
              />
            </div>
            <label className="block text-xs font-medium text-ink">{t.settings.notifyDiscordUrl}</label>
            <input
              type="password"
              autoComplete="off"
              value={discordWebhookUrl}
              onChange={(e) => setDiscordWebhookUrl(e.target.value)}
              placeholder={notify?.hasDiscordWebhook ? t.settings.notifyDiscordSaved : 'https://discord.com/api/webhooks/...'}
              className="rhythm-input text-xs sm:text-sm"
            />
            {notify?.maskedDiscordWebhook && (
              <p className="text-xs text-muted font-mono">{notify.maskedDiscordWebhook}</p>
            )}
            {notify?.discordStatus && (
              <p className="text-xs text-muted">
                {notify.discordStatus.ok ? t.settings.notifyStatusOk : t.settings.notifyStatusFail}: {notify.discordStatus.message}
              </p>
            )}
            <button
              type="button"
              className="btn-forest text-xs sm:text-sm"
              disabled={notifyTesting !== null}
              onClick={() => handleTest('discord')}
            >
              {notifyTesting === 'discord' ? <Loader2 size={14} className="animate-spin" /> : null}
              {t.settings.notifyTestDiscord}
            </button>
          </div>

          <div className="pt-4 border-t border-border space-y-3">
            <div className="flex items-center justify-between gap-4 p-4 rounded-[18px] bg-surface-subtle">
              <div className="text-xs sm:text-sm font-medium text-ink">{t.settings.notifyTelegramEnable}</div>
              <ToggleSwitch
                checked={telegramEnabled}
                onCheckedChange={setTelegramEnabled}
                aria-label={t.settings.notifyTelegramEnable}
              />
            </div>
            <label className="block text-xs font-medium text-ink">{t.settings.notifyTelegramToken}</label>
            <input
              type="password"
              autoComplete="off"
              value={telegramBotToken}
              onChange={(e) => setTelegramBotToken(e.target.value)}
              placeholder={notify?.hasTelegramToken ? t.settings.notifyTelegramSaved : ''}
              className="rhythm-input text-xs sm:text-sm"
            />
            {notify?.maskedTelegramToken && (
              <p className="text-xs text-muted font-mono">{notify.maskedTelegramToken}</p>
            )}
            <label className="block text-xs font-medium text-ink">{t.settings.notifyChatId}</label>
            <input
              type="text"
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              className="rhythm-input text-xs sm:text-sm"
            />
            {notify?.telegramStatus && (
              <p className="text-xs text-muted">
                {notify.telegramStatus.ok ? t.settings.notifyStatusOk : t.settings.notifyStatusFail}: {notify.telegramStatus.message}
              </p>
            )}
            <button
              type="button"
              className="btn-forest text-xs sm:text-sm"
              disabled={notifyTesting !== null}
              onClick={() => handleTest('telegram')}
            >
              {notifyTesting === 'telegram' ? <Loader2 size={14} className="animate-spin" /> : null}
              {t.settings.notifyTestTelegram}
            </button>
          </div>

          <div className="pt-4 border-t border-border space-y-3">
            <div className="text-xs font-medium text-ink">{t.settings.notifyEventsTitle}</div>
            {eventRows.map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-4">
                <div className="text-xs sm:text-sm text-ink">{row.label}</div>
                <ToggleSwitch
                  checked={events[row.key]}
                  onCheckedChange={(checked) => setEvents((prev) => ({ ...prev, [row.key]: checked }))}
                  aria-label={row.label}
                />
              </div>
            ))}
            {events.periodicSummary && (
              <div className="flex flex-wrap gap-2.5">
                {(['hour', 'day'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSummaryInterval(value)}
                    className={cn(
                      'min-h-[44px] px-4 rounded-[10px] text-xs sm:text-sm font-medium border transition-colors',
                      summaryInterval === value
                        ? 'bg-forest border-forest text-forest-ink'
                        : 'bg-surface border-border text-ink hover:bg-surface-hover'
                    )}
                  >
                    {value === 'hour' ? t.settings.notifySummaryHour : t.settings.notifySummaryDay}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn-forest text-xs sm:text-sm"
            disabled={notifySaving}
            onClick={handleSaveNotify}
          >
            {notifySaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {t.settings.notifySave}
          </button>
          {notifyNotice && <p className="text-xs text-muted">{notifyNotice}</p>}

          <div className="pt-4 border-t border-border space-y-3">
            <div>
              <div className="text-xs font-medium text-ink">{t.settings.notifyHelpDiscordTitle}</div>
              <p className="text-xs text-muted mt-1 leading-relaxed">{t.settings.notifyHelpDiscord}</p>
            </div>
            <div>
              <div className="text-xs font-medium text-ink">{t.settings.notifyHelpTelegramTitle}</div>
              <p className="text-xs text-muted mt-1 leading-relaxed">{t.settings.notifyHelpTelegram}</p>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
