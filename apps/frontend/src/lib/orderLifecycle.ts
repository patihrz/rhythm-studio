import { Task, TaskStatus } from '@pr-worker/shared';

export type LifecycleKey =
  | 'waiting'
  | 'working'
  | 'sent'
  | 'checking'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export function taskLifecycle(task: Pick<Task, 'status' | 'reportStatus' | 'expiresAt'>): LifecycleKey {
  if (task.status === TaskStatus.CANCELLED) return 'cancelled';
  if (task.status === TaskStatus.FAILED) return 'rejected';
  if (task.status === TaskStatus.PENDING) return 'waiting';
  if (task.status === TaskStatus.PROCESSING) return 'working';

  switch (task.reportStatus) {
    case 'on_check':
      return 'checking';
    case 'settled':
      return 'approved';
    case 'checked':
      return 'checking';
    case 'error':
      return 'rejected';
    case 'ignored':
    case 'cancelled':
      return 'cancelled';
    default:
      return task.status === TaskStatus.COMPLETED ? 'sent' : 'waiting';
  }
}
