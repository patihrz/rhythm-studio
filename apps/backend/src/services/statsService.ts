import prisma from '../db';
import {
  AccountLimitSummary,
  DashboardStats,
  PrSocialAccountLimitsItem,
  TaskStatus,
  WorkerState,
} from '@pr-worker/shared';
import { ApiConfigService } from './apiConfigService';
import { SettingsService } from './settingsService';

function remaining(used?: number, cap?: number): number | null {
  if (typeof used !== 'number' || typeof cap !== 'number' || cap <= 0) return null;
  return Math.max(0, cap - used);
}

function summarizeAccountLimits(rows: Array<{ serverLimitsJson: string | null }>): {
  summary: AccountLimitSummary | null;
  warning: string | null;
} {
  const parsed: PrSocialAccountLimitsItem[] = [];
  for (const row of rows) {
    if (!row.serverLimitsJson) continue;
    try {
      parsed.push(JSON.parse(row.serverLimitsJson) as PrSocialAccountLimitsItem);
    } catch {
      // ignore malformed snapshot
    }
  }
  if (parsed.length === 0) {
    return { summary: null, warning: null };
  }

  const mins = {
    likeHour: Number.POSITIVE_INFINITY,
    followHour: Number.POSITIVE_INFINITY,
    likeDay: Number.POSITIVE_INFINITY,
    followDay: Number.POSITIVE_INFINITY,
  };
  let nearLimit = false;

  for (const item of parsed) {
    const buckets = [
      ['likeHour', item.like?.hour] as const,
      ['followHour', item.follow?.hour] as const,
      ['likeDay', item.like?.day] as const,
      ['followDay', item.follow?.day] as const,
    ];
    for (const [key, bucket] of buckets) {
      const left = remaining(bucket?.used, bucket?.cap);
      if (left == null) continue;
      mins[key] = Math.min(mins[key], left);
      if (bucket.cap > 0 && bucket.used / bucket.cap >= 0.9) nearLimit = true;
      if (left === 0) nearLimit = true;
    }
    if ((item.like?.wait || 0) > 0 || (item.follow?.wait || 0) > 0) nearLimit = true;
  }

  const toNull = (n: number) => (Number.isFinite(n) ? n : null);
  const summary: AccountLimitSummary = {
    accountsChecked: parsed.length,
    likeHourRemaining: toNull(mins.likeHour),
    followHourRemaining: toNull(mins.followHour),
    likeDayRemaining: toNull(mins.likeDay),
    followDayRemaining: toNull(mins.followDay),
    nearLimit,
  };

  return {
    summary,
    warning: nearLimit
      ? 'Batas aksi akun mendekati habis. Pengambilan order baru dijeda sampai kuota pulih.'
      : null,
  };
}

export class StatsService {
  public static async getDashboardStats(): Promise<DashboardStats> {
    const now = new Date();
    const hourAgo = new Date(now.getTime() - 3600_000);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [
      totalAccounts,
      linkedAccounts,
      confirmedAccounts,
      loggedInAccounts,
      cooldownAccountsCount,
      availableServices,
      taskCounts,
      onCheckOrders,
      activeOrders,
      settledTodayAgg,
      settledTotalAgg,
      followHourCount,
      likeHourCount,
      workerRecord,
      apiConfigRow,
      browserSession,
      settings,
      runtimeMetrics,
      client,
      apiCheck,
      accountLimitRows,
    ] = await Promise.all([
      prisma.account.count(),
      prisma.account.count({ where: { remoteStatus: 'active', status: 'ACTIVE' } }),
      prisma.account.count({ where: { remoteStatus: 'active', confirmState: 'confirmed' } }),
      prisma.account.count({ where: { sessionStatus: 'logged_in' } }),
      prisma.account.count({ where: { cooldownUntil: { gt: now } } }),
      prisma.service.count({ where: { enabled: true } }),
      prisma.task.groupBy({ by: ['status'], _count: true }),
      prisma.task.count({ where: { reportStatus: 'on_check' } }),
      prisma.task.count({
        where: { status: { in: [TaskStatus.PENDING, TaskStatus.PROCESSING] } },
      }),
      prisma.task.aggregate({
        where: {
          status: TaskStatus.COMPLETED,
          reportStatus: { in: ['settled', 'on_check', 'checked'] },
          completedAt: { gte: startOfToday },
        },
        _count: true,
        _sum: { reward: true },
      }),
      prisma.task.aggregate({
        where: {
          status: TaskStatus.COMPLETED,
          reportStatus: { in: ['settled', 'on_check', 'checked'] },
        },
        _count: true,
        _sum: { reward: true },
      }),
      prisma.accountActionLog.count({
        where: {
          action: 'follow',
          outcome: { in: ['followed', 'already'] },
          createdAt: { gte: hourAgo },
        },
      }),
      prisma.accountActionLog.count({
        where: {
          action: { in: ['like', 'confirm_post'] },
          outcome: { in: ['liked', 'already'] },
          createdAt: { gte: hourAgo },
        },
      }),
      prisma.worker.findFirst({ orderBy: { createdAt: 'desc' } }),
      prisma.apiConfiguration.findFirst({ where: { name: 'default' } }),
      prisma.browserSession.findFirst({ orderBy: { createdAt: 'desc' } }),
      SettingsService.getSettings(),
      SettingsService.getRuntimeMetrics(),
      ApiConfigService.getClient(),
      SettingsService.getApiCheckStatus(),
      prisma.account.findMany({
        where: { remoteStatus: 'active' },
        select: { serverLimitsJson: true },
      }),
    ]);

    const countByStatus = Object.fromEntries(taskCounts.map((r) => [r.status, r._count]));
    const limits = summarizeAccountLimits(accountLimitRows);
    const pullPauseUntil = await SettingsService.getPullPauseUntil();
    const pullPaused = pullPauseUntil > Date.now();

    return {
      totalAccounts,
      linkedAccounts,
      confirmedAccounts,
      loggedInAccounts,
      cooldownAccountsCount,
      availableServices,
      totalTasks: Object.values(countByStatus).reduce((a, b) => a + b, 0),
      pendingTasks: countByStatus['PENDING'] ?? 0,
      completedTasks: countByStatus['COMPLETED'] ?? 0,
      failedTasks: countByStatus['FAILED'] ?? 0,
      onCheckOrders,
      activeOrders,
      settledOrdersToday: settledTodayAgg._count || 0,
      earnedToday: Number((settledTodayAgg._sum.reward || 0).toFixed(6)),
      localEarnedToday: Number((settledTodayAgg._sum.reward || 0).toFixed(6)),
      localEarnedTotal: Number((settledTotalAgg._sum.reward || 0).toFixed(6)),
      completedToday: settledTodayAgg._count || 0,
      completedTotal: settledTotalAgg._count || 0,
      earnedSession: runtimeMetrics.earnedSession || 0,
      followThisHour: followHourCount,
      likeThisHour: likeHourCount,
      workerState: (workerRecord?.state as WorkerState) ?? WorkerState.IDLE,
      browserConnected: browserSession?.status === 'connected',
      apiConnected: apiCheck ? apiCheck.ok : Boolean(apiConfigRow?.token || client.hasToken() || client.mockMode),
      apiLastCheckedAt: apiCheck?.checkedAt || null,
      apiLastCheckMessage: apiCheck?.message || null,
      apiLastCheckReason: apiCheck?.reason || null,
      officialBalance: null,
      officialBalanceAvailable: false,
      apiRequestRemaining: null,
      apiRequestRemainingAvailable: false,
      accountLimits: limits.summary,
      limitWarning:
        limits.warning ||
        (pullPaused ? 'Pengambilan order baru dijeda sementara karena batas API atau error beruntun.' : null),
      mockMode: client.mockMode,
      executionMode: settings.executionMode,
      serviceCooldowns: client.getAllServiceCooldowns(),
      uptime: process.uptime(),
    };
  }
}
