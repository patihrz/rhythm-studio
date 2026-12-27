import { useState, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Topbar } from '@/components/layout/Topbar';
import { useStatsStore } from '@/store/useStatsStore';
import { useT } from '@/lib/i18n';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { Task, TaskStatus } from '@pr-worker/shared';
import { taskLifecycle, LifecycleKey } from '@/lib/orderLifecycle';
import {
  Search,
  RefreshCw,
  Ban,
  RotateCw,
  FileText,
  ExternalLink,
  Loader2,
  X,
  AlertTriangle,
} from 'lucide-react';
import { format } from 'date-fns';

export function Orders() {
  const t = useT();
  const { lastOrderUpdateAt } = useStatsStore();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    fetchTasks();
  }, [page, statusFilter, search, lastOrderUpdateAt]);

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  function showNotice(text: string, error = false) {
    setNotice({ text, error });
    setTimeout(() => setNotice(null), 5000);
  }

  async function fetchTasks() {
    try {
      setLoading(true);
      const params: Record<string, string | number> = { page, pageSize };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (search) params.search = search;

      const res = await api.get('/tasks', { params });
      setTasks(res.data.data || []);
      setTotal(res.data.total || 0);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  async function handlePullBatch() {
    try {
      setPulling(true);
      const res = await api.post('/tasks/pull', { count: 50 });
      const d = res.data?.data;
      showNotice(
        `Tarik batch selesai: ${d?.pulled ?? 0} order diambil${d?.errors?.length ? ` (${d.errors.join('; ')})` : ''
        }`
      );
      await fetchTasks();
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Gagal menarik order', true);
    } finally {
      setPulling(false);
    }
  }

  async function handleReportAll() {
    try {
      setReporting(true);
      const res = await api.post('/tasks/report', {});
      showNotice(`Dilaporkan selesai: ${res.data?.data?.settled ?? 0} order.`);
      await fetchTasks();
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Gagal melapor order', true);
    } finally {
      setReporting(false);
    }
  }

  async function handleIgnore(id: string) {
    await api.post(`/tasks/${id}/ignore`).catch(() => { });
    await fetchTasks();
  }

  async function handleCancelBroken(id: string) {
    await api.post(`/tasks/${id}/cancel?broken=1`, { broken: true }).catch(() => { });
    await fetchTasks();
  }

  async function handleRetry(id: string) {
    await api.post(`/tasks/${id}/retry`).catch(() => { });
    await fetchTasks();
  }

  function lifecycleLabel(key: LifecycleKey) {
    const map = {
      waiting: t.orders.lifeWaiting,
      working: t.orders.lifeWorking,
      sent: t.orders.lifeSent,
      checking: t.orders.lifeChecking,
      approved: t.orders.lifeApproved,
      rejected: t.orders.lifeRejected,
      cancelled: t.orders.lifeCancelled,
    };
    return map[key];
  }

  function renderLifecycle(task: Task) {
    const key = taskLifecycle(task);
    const label = lifecycleLabel(key);
    if (key === 'approved') return <span className="badge-success">{label}</span>;
    if (key === 'working' || key === 'checking' || key === 'sent') return <span className="badge-info">{label}</span>;
    if (key === 'rejected') return <span className="badge-danger">{label}</span>;
    if (key === 'cancelled') return <span className="badge-muted">{label}</span>;
    return <span className="badge-warn">{label}</span>;
  }

  const statusChips = [
    { val: 'ALL', label: t.orders.allStatuses },
    { val: TaskStatus.PENDING, label: t.orders.statusPending },
    { val: TaskStatus.PROCESSING, label: t.orders.statusProcessing },
    { val: TaskStatus.COMPLETED, label: t.orders.statusCompleted },
    { val: TaskStatus.FAILED, label: t.orders.statusFailed },
    { val: TaskStatus.CANCELLED, label: t.orders.statusCancelled },
  ];

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <>
      <Topbar
        title={t.orders.title}
        subtitle={t.orders.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReportAll}
              disabled={reporting}
              className="btn-surface text-xs sm:text-sm"
            >
              {reporting && <Loader2 size={14} className="animate-spin" />}
              {t.orders.reportAllBtn}
            </button>

            <button
              type="button"
              onClick={handlePullBatch}
              disabled={pulling}
              className="btn-lime text-xs sm:text-sm font-semibold"
            >
              {pulling && <Loader2 size={14} className="animate-spin" />}
              {t.orders.pullBatchBtn}
            </button>

            <button
              type="button"
              onClick={fetchTasks}
              aria-label="Muat ulang order"
              className="btn-surface px-3"
            >
              <RefreshCw size={15} />
            </button>
          </div>
        }
      />

      <main className="flex-1 overflow-y-auto px-5 lg:px-8 pb-8 pt-2 space-y-5">
        {notice && (
          <div
            role="status"
            className={cn(
              'rounded-[16px] px-4 py-3 text-xs sm:text-sm font-medium',
              notice.error
                ? 'bg-status-danger-bg text-status-danger'
                : 'bg-status-info-bg text-status-info'
            )}
          >
            {notice.text}
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder={t.orders.searchPlaceholder}
                className="rhythm-input pl-10 text-xs sm:text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {statusChips.map((chip) => (
                <button
                  key={chip.val}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setStatusFilter(chip.val);
                  }}
                  className={cn(
                    'inline-flex items-center min-h-[44px] px-4 rounded-full text-xs font-medium transition-colors',
                    statusFilter === chip.val
                      ? 'bg-forest text-forest-ink'
                      : 'bg-surface border border-border text-ink hover:bg-surface-hover'
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <span className="text-xs font-mono text-muted">Total: {total}</span>
        </div>

        {/* Mobile order cards */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <div className="rhythm-card py-10 flex justify-center">
              <Loader2 size={20} className="animate-spin text-muted" />
            </div>
          ) : tasks.length === 0 ? (
            <div className="rhythm-card py-10 text-center text-muted text-sm">{t.orders.noOrders}</div>
          ) : (
            tasks.map((task) => {
              const target = task.targetUrl || String(task.payload?.targetUrl || '-');
              const ttlLeftSec = task.expiresAt
                ? Math.max(0, Math.round((new Date(task.expiresAt).getTime() - nowTick) / 1000))
                : null;
              return (
                <div key={task.id} className="rhythm-card p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-semibold text-ink">
                        {task.externalOrderId ? `#${task.externalOrderId}` : task.id.slice(-8)}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="badge-info capitalize">{task.action || 'follow'}</span>
                        {renderLifecycle(task)}
                      </div>
                    </div>
                    <div className="font-mono text-xs font-semibold text-emerald-text">
                      ${(task.reward ?? 0).toFixed(4)}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-muted break-all">{target}</div>
                  <div className="text-xs text-ink">
                    {task.assignedAccount ? `@${task.assignedAccount}` : '-'}
                    {ttlLeftSec !== null ? ` · ${Math.floor(ttlLeftSec / 60)}m ${ttlLeftSec % 60}s` : ''}
                  </div>
                  {task.errorMsg && <div className="text-[11px] text-muted">{task.errorMsg}</div>}
                  <button
                    type="button"
                    onClick={() => setSelectedTask(task)}
                    className="btn-surface w-full text-xs"
                  >
                    {t.orders.inspectBtn}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Orders Table */}
        <div className="rhythm-card p-4 sm:p-5 overflow-hidden hidden md:block">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <th className="py-3 px-3">{t.orders.thOrder}</th>
                  <th className="py-3 px-3">{t.orders.thTarget}</th>
                  <th className="py-3 px-3">{t.orders.thAccount}</th>
                  <th className="py-3 px-3">{t.orders.thReward}</th>
                  <th className="py-3 px-3">{t.orders.thTtl}</th>
                  <th className="py-3 px-3">{t.orders.thReportStatus}</th>
                  <th className="py-3 px-3 text-right">{t.orders.thActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70 text-xs sm:text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center">
                      <Loader2 size={20} className="animate-spin mx-auto text-muted" />
                    </td>
                  </tr>
                ) : tasks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-muted text-sm">
                      {t.orders.noOrders}
                    </td>
                  </tr>
                ) : (
                  tasks.map((task) => {
                    const target = task.targetUrl || String(task.payload?.targetUrl || '-');
                    const ttlLeftSec = task.expiresAt
                      ? Math.max(0, Math.round((new Date(task.expiresAt).getTime() - nowTick) / 1000))
                      : null;

                    return (
                      <tr key={task.id} className="hover:bg-surface-hover transition-colors">
                        <td className="py-3.5 px-3 space-y-1.5">
                          <div className="font-mono font-semibold text-ink">
                            {task.externalOrderId ? `#${task.externalOrderId}` : task.id.slice(-8)}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="badge-info capitalize">{task.action || 'follow'}</span>
                            {renderLifecycle(task)}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 max-w-xs truncate">
                          {target.startsWith('http') ? (
                            <a
                              href={target}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-xs text-emerald-text underline underline-offset-4 hover:opacity-80"
                            >
                              {target.replace('https://www.instagram.com', 'ig:')}
                              <ExternalLink size={11} />
                            </a>
                          ) : (
                            <span className="font-mono text-xs text-muted">{target}</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 font-mono text-xs text-ink">
                          {task.assignedAccount
                            ? `@${task.assignedAccount}`
                            : task.account?.username || '-'}
                        </td>

                        <td className="py-3.5 px-3 font-mono text-xs font-semibold text-emerald-text">
                          ${(task.reward ?? 0).toFixed(4)}
                        </td>

                        <td className="py-3.5 px-3 font-mono text-xs">
                          {ttlLeftSec !== null ? (
                            <span className={ttlLeftSec < 90 ? 'text-status-danger font-semibold' : 'text-muted'}>
                              {Math.floor(ttlLeftSec / 60)}m {ttlLeftSec % 60}s
                            </span>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3">
                          {renderLifecycle(task)}
                          {task.errorMsg && (
                            <div
                              className={cn(
                                'text-[11px] mt-1 max-w-[180px] truncate',
                                task.reportStatus === 'checked' ? 'text-muted' : 'text-status-danger'
                              )}
                              title={task.errorMsg}
                            >
                              {task.errorMsg}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedTask(task)}
                              title={t.orders.inspectBtn}
                              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[10px] bg-surface-subtle text-ink hover:bg-border"
                            >
                              <FileText size={15} />
                            </button>

                            {(task.status === TaskStatus.FAILED ||
                              task.status === TaskStatus.CANCELLED) &&
                              !task.externalOrderId && (
                                <button
                                  type="button"
                                  onClick={() => handleRetry(task.id)}
                                  title={t.orders.retryBtn}
                                  className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[10px] bg-status-info-bg text-status-info"
                                >
                                  <RotateCw size={15} />
                                </button>
                              )}

                            {(task.status === TaskStatus.PENDING ||
                              task.status === TaskStatus.PROCESSING) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleIgnore(task.id)}
                                    title={t.orders.ignoreBtn}
                                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[10px] bg-status-warn-bg text-status-warn"
                                  >
                                    <Ban size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCancelBroken(task.id)}
                                    title={t.orders.brokenBtn}
                                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[10px] bg-status-danger-bg text-status-danger"
                                  >
                                    <AlertTriangle size={15} />
                                  </button>
                                </>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 mt-4 border-t border-border text-xs">
              <span className="font-mono text-muted">
                {page} / {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-surface px-3 text-xs"
                >
                  {t.orders.prevPage}
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="btn-surface px-3 text-xs"
                >
                  {t.orders.nextPage}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Detail Modal */}
        <Dialog.Root
          open={!!selectedTask}
          onOpenChange={(open) => !open && setSelectedTask(null)}
        >
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
            <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-2xl max-h-[85vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-[26px] bg-surface border border-border p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <Dialog.Title className="font-display text-base font-bold text-ink">
                  {t.orders.drawerTitle} —{' '}
                  {selectedTask?.externalOrderId
                    ? `#${selectedTask.externalOrderId}`
                    : selectedTask?.id}
                </Dialog.Title>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Tutup"
                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[10px] text-muted hover:text-ink hover:bg-surface-hover"
                  >
                    <X size={18} />
                  </button>
                </Dialog.Close>
              </div>

              {selectedTask && (
                <>
                  <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
                    <div>
                      <span className="text-muted">{t.orders.accountLabel}:</span>{' '}
                      <span className="font-mono font-medium text-ink">
                        @{selectedTask.assignedAccount || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted">{t.orders.createdLabel}:</span>{' '}
                      <span className="font-mono text-ink">
                        {format(new Date(selectedTask.createdAt), 'dd/MM HH:mm:ss')}
                      </span>
                    </div>
                    {selectedTask.errorMsg && (
                      <div className="col-span-2 rounded-[12px] bg-status-danger-bg text-status-danger p-3 text-xs">
                        {t.orders.errorLabel}: {selectedTask.errorMsg}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-ink">{t.orders.evidenceLabel}</div>
                    <pre className="p-3.5 rounded-[14px] bg-surface-subtle text-[11px] font-mono overflow-x-auto text-ink">
                      {JSON.stringify(selectedTask.result || selectedTask.payload, null, 2)}
                    </pre>
                    {selectedTask.executions?.map((ex) => (
                      <pre
                        key={ex.id}
                        className="p-3.5 rounded-[14px] bg-surface-subtle text-[11px] font-mono overflow-x-auto text-muted whitespace-pre-wrap"
                      >
                        {ex.log}
                      </pre>
                    ))}
                  </div>
                </>
              )}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </main>
    </>
  );
}
