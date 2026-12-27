import 'dotenv/config';
import axios from 'axios';
import { TASK_DEFAULTS, WorkerOperationalSettings, WorkerState } from '@pr-worker/shared';
import { InstagramExecutor } from './instagramExecutor';
import { formatHttpFailure, redactSecrets } from './redact';

const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
const POLL_INTERVAL_MS = 2500;
const HEARTBEAT_INTERVAL_MS = 5000;
const CONSECUTIVE_400_PAUSE = 3;

let isShuttingDown = false;
let workerState: WorkerState = WorkerState.IDLE;
let maxConcurrency = 2;
let activeCount = 0;
let currentSettings: WorkerOperationalSettings | null = null;
let consecutive400 = 0;
const activeTasks = new Set<string>();

function toUserFailureMessage(taskType: string, formatted: { status?: number; message: string }): string {
  if (formatted.status === 400) {
    return `Permintaan ${taskType} ditolak server. Worker akan jeda jika ini berulang.`;
  }
  if ((formatted.message || '').toLowerCase().includes('timed out')) {
    return 'Waktu eksekusi habis. Coba lagi sebentar.';
  }
  return 'Task gagal diproses. Cek log debug untuk detail teknis.';
}

async function pauseAfterRepeated400(taskType: string, detail: string) {
  consecutive400++;
  if (consecutive400 < CONSECUTIVE_400_PAUSE) return;

  const reason = `Worker dijeda: permintaan ${taskType} ditolak berulang (${consecutive400}x). Cek sesi Instagram, ketersediaan task, atau batas akun.`;
  console.error(`[worker] ${reason} debug=${detail}`);
  try {
    await api.post('/worker/pause', { reason });
    workerState = WorkerState.PAUSED;
  } catch (err) {
    console.error('[worker] Gagal menjeda worker setelah 400 beruntun:', formatHttpFailure(err).message);
  }
}

const api = axios.create({
  baseURL: `${BACKEND_URL}/api/v1`,
  timeout: 15_000,
});

async function sendHeartbeat() {
  try {
    const res = await api.post('/worker/heartbeat', {
      activeCount,
      pid: process.pid,
    });
    if (res.data?.success && res.data.data) {
      workerState = res.data.data.state;
      maxConcurrency = res.data.data.concurrency ?? 2;
      if (res.data.data.settings) {
        currentSettings = res.data.data.settings;
      }
    }
  } catch {
    // Backend may still be booting
  }
}

async function processTask(task: any, settings: WorkerOperationalSettings) {
  activeCount++;
  activeTasks.add(task.id);
  const startTime = Date.now();
  const label = task.assignedAccount ? `@${task.assignedAccount}` : task.id;
  console.log(`[worker] Slot acquired (${activeCount}/${maxConcurrency}) -> ${task.action || 'task'} ${label}`);

  try {
    const timeoutMs = TASK_DEFAULTS.TIMEOUT_MS;
    const outcome = await Promise.race([
      InstagramExecutor.executeTask(task, settings),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Task execution timed out after ${timeoutMs}ms`)), timeoutMs)
      ),
    ]);

    const duration = Date.now() - startTime;
    console.log(
      `[worker] Task ${task.id} (${label}) execution outcome=${outcome.outcome} verified=${outcome.verified} in ${duration}ms`
    );

    await api.post(`/worker/${task.id}/complete`, {
      result: {
        verified: outcome.verified,
        action: outcome.action,
        targetUrl: outcome.targetUrl,
        timestamp: outcome.timestamp,
        outcome: outcome.outcome,
        evidence: outcome.evidence,
      },
      executionLog: `${outcome.log}\nDuration: ${duration}ms`,
    });

    consecutive400 = 0;
    console.log(`[worker] Task ${task.id} (${label}) -> ${outcome.outcome} in ${duration}ms`);
  } catch (err: unknown) {
    const formatted = formatHttpFailure(err);
    const debugMsg = formatted.message;
    const isTransient = !task.externalOrderId && (debugMsg.includes('timed out') || debugMsg.includes('Network'));
    const taskType = task.action || task.service?.action || 'task';
    const userMsg = toUserFailureMessage(taskType, formatted);

    console.error(
      `[worker] Task ${task.id} failed: status=${formatted.status ?? 'n/a'} endpoint=${formatted.endpoint || 'n/a'} type=${taskType} error=${debugMsg}`
    );
    if (formatted.body !== undefined) {
      console.error(`[worker] Task ${task.id} error body: ${JSON.stringify(redactSecrets(formatted.body))}`);
    }

    if (formatted.status === 400) {
      await pauseAfterRepeated400(taskType, debugMsg);
    } else {
      consecutive400 = 0;
    }

    await api
      .post(`/worker/${task.id}/fail`, {
        errorMsg: userMsg,
        retryable: isTransient,
        executionLog: `[${new Date().toISOString()}] Worker failure: ${debugMsg}`,
      })
      .catch((failErr: unknown) => {
        const failFormatted = formatHttpFailure(failErr, 'Fail report error');
        console.error(
          `[worker] Task ${task.id} fail-report failed: status=${failFormatted.status ?? 'n/a'} endpoint=${failFormatted.endpoint || `/worker/${task.id}/fail`} type=${taskType} error=${failFormatted.message}`
        );
      });
  } finally {
    activeTasks.delete(task.id);
    activeCount--;
  }
}

async function pollLoop() {
  while (!isShuttingDown) {
    try {
      await sendHeartbeat();

      if (workerState === WorkerState.RUNNING && activeCount < maxConcurrency) {
        const availableSlots = maxConcurrency - activeCount;
        const leaseRes = await api.post('/worker/lease', { limit: availableSlots });
        const leasedTasks = leaseRes.data?.data || [];
        const settings: WorkerOperationalSettings =
          leaseRes.data?.settings ||
          currentSettings || {
            locale: 'id',
            executionMode: 'hybrid',
            browserChannel: 'chrome',
            headless: true,
            followEnabled: true,
            likeEnabled: true,
            followMaxPerHour: 12,
            followMaxPerDay: 100,
            likeMaxPerHour: 15,
            likeMaxPerDay: 120,
            igCooldownMinutes: 65,
            followDelayMinSec: 10,
            followDelayMaxSec: 18,
            likeDelayMinSec: 2,
            likeDelayMaxSec: 5,
            batchPullCount: 50,
            ttlSafetyMarginSec: 90,
            useSingleModeFallback: true,
          };

        for (const task of leasedTasks) {
          if (activeCount < maxConcurrency) {
            void processTask(task, settings);
          }
        }
      }
    } catch {
      // Tolerate transient backend downtime
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function bootstrap() {
  console.log('[worker] Rhythm Playwright & PR.Social Worker Engine starting...');
  console.log(`[worker] Backend endpoint: ${BACKEND_URL}`);

  try {
    await api.post('/worker/recover');
    console.log('[worker] Crash recovery check completed.');
  } catch {
    console.log('[worker] Waiting for backend to finish booting...');
  }

  setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
  void pollLoop();
}

async function shutdown(signal: string) {
  console.log(`\n[worker] ${signal} received. Waiting for ${activeCount} running task(s)...`);
  isShuttingDown = true;

  const deadline = Date.now() + 10_000;
  while (activeCount > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  await InstagramExecutor.closeAll();
  console.log('[worker] Worker cleanly stopped.');
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

void bootstrap();
