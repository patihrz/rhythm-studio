import { PrSocialApiErrorCode } from '@pr-worker/shared';

const REASONS: Record<string, string> = {
  empty: 'Tidak ada order tersedia saat ini.',
  flood: 'Batas permintaan API tercapai. Sistem menunggu jeda resmi.',
  account_not_confirmed: 'Akun Instagram belum dikonfirmasi PR.Social.',
  account_limit: 'Akun mencapai batas aksi. Menunggu jeda akun.',
  account_paused: 'Akun sedang diistirahatkan PR.Social.',
  account_check_pending: 'Akun masih dicek PR.Social.',
  account_check_failed: 'Pemeriksaan akun PR.Social gagal.',
  account_not_linked: 'Akun belum tertaut ke kunci API.',
  account_identity_invalid: 'Identitas akun tidak valid.',
  order_not_taken: 'Order sudah tidak dipegang akun ini. Pemeriksaan mungkin sudah selesai.',
  completion_not_registered: 'Penyelesaian belum tercatat di PR.Social.',
  service_id_invalid: 'Layanan tidak valid.',
  service_not_for_software: 'Layanan ini tidak tersedia untuk software.',
  platform_not_allowed: 'Platform tidak diizinkan.',
  platform_invalid: 'Platform tidak valid.',
  usernames_required: 'Username akun wajib diisi.',
  reports_required: 'Laporan hasil wajib diisi.',
  too_many_accounts: 'Terlalu banyak akun dalam satu permintaan.',
  too_many_reports: 'Terlalu banyak laporan dalam satu permintaan.',
  invalid_item: 'Ada item order yang tidak valid.',
  api_token_invalid: 'API key salah.',
  api_key_not_active: 'API key tidak aktif.',
  api_key_blocked: 'API key diblokir.',
  service_unavailable: 'Layanan PR.Social sedang tidak tersedia.',
  server_error: 'Server PR.Social mengalami gangguan.',
  busy: 'PR.Social sedang sibuk. Coba lagi sebentar.',
  bad_json: 'Permintaan ke PR.Social tidak valid.',
  not_found: 'Data yang diminta tidak ditemukan.',
};

export function simplePrSocialReason(code?: PrSocialApiErrorCode | string | null, fallback?: string): string {
  if (!code) return fallback || 'PR.Social menolak permintaan ini.';
  return REASONS[String(code)] || fallback || `PR.Social menolak permintaan (${code}).`;
}

export function isAuthErrorCode(code?: string | null): boolean {
  return ['api_token_invalid', 'api_key_not_active', 'api_key_blocked'].includes(String(code || ''));
}

export function isNetworkFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
  return (
    msg.includes('network') ||
    msg.includes('eai_again') ||
    msg.includes('enotfound') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    msg.includes('timeout') ||
    msg.includes('socket')
  );
}
