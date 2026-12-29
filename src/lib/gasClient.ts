import type { AttendanceRecord, GasConfig, Student, Teacher } from '../types';

export interface GasResponse {
  ok: boolean;
  message?: string;
  error?: string;
  synced?: number;
  students?: number;
  teachers?: number;
  sent?: number;
  failed?: number;
  skipped?: number;
  spreadsheetName?: string;
  info?: string;
}

async function postToGas(config: GasConfig, body: Record<string, unknown>): Promise<GasResponse> {
  const cleanUrl = config.webAppUrl.trim();
  if (!cleanUrl) {
    return { ok: false, error: 'URL Web App Google Apps Script belum diisi.' };
  }
  if (cleanUrl.endsWith('/dev')) {
    return {
      ok: false,
      error: 'Gunakan URL deployment yang berakhiran /exec (bukan /dev) dari Deploy → Manage deployments.',
    };
  }
  const cleanToken = config.sharedToken.trim().replace(/^["']|["']$/g, '').trim();
  if (!cleanToken) {
    return { ok: false, error: 'Token rahasia GAS belum diisi.' };
  }

  try {
    // text/plain prevents CORS preflight rejection on Google Apps Script Web Apps
    const res = await fetch(cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        token: cleanToken,
        ...body,
      }),
    });
    const text = await res.text();
    try {
      const parsed = JSON.parse(text) as GasResponse;
      if (parsed.error === 'Unauthorized: token tidak valid.') {
        return {
          ok: false,
          error:
            'Deployment GAS Anda masih menjalankan versi Code.gs lama. Salin kode terbaru, klik Deploy → Manage deployments → Edit → Version: New version → Deploy, lalu pastikan Script Property bernama SHARED_TOKEN sama persis dengan token di atas.',
        };
      }
      return parsed;
    } catch {
      return { ok: res.ok, message: text.slice(0, 200) };
    }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Gagal terhubung ke GAS: ${err.message}`
          : 'Gagal terhubung ke endpoint Google Apps Script.',
    };
  }
}

export function testGasConnection(config: GasConfig): Promise<GasResponse> {
  return postToGas(config, { action: 'testPing' });
}

export function syncAttendanceToGas(
  config: GasConfig,
  records: AttendanceRecord[],
  students: Student[],
  syncMode: 'replace' | 'merge' = 'replace'
): Promise<GasResponse> {
  const stuMap = new Map(students.map((s) => [s.id, s]));
  const enriched = records.map((r) => {
    const stu = stuMap.get(r.studentId);
    return {
      ...r,
      nis: stu?.nis || '',
      studentName: stu?.fullName || r.studentId,
    };
  });
  return postToGas(config, {
    action: 'syncAttendance',
    mode: syncMode,
    records: enriched,
  });
}

export function backupAllToGas(
  config: GasConfig,
  students: Student[],
  teachers: Array<Teacher & { email?: string }>,
  syncMode: 'replace' | 'merge' = 'replace'
): Promise<GasResponse> {
  return postToGas(config, {
    action: 'backupAll',
    mode: syncMode,
    payload: { students, teachers },
  });
}

export function sendWaViaGas(
  config: GasConfig,
  phone: string,
  message: string
): Promise<GasResponse> {
  return postToGas(config, { action: 'sendWaSummary', phone, message });
}

export interface WaBatchItem {
  phone: string;
  message: string;
  studentName?: string;
}

export async function sendWaBatchViaGas(
  config: GasConfig,
  items: WaBatchItem[]
): Promise<GasResponse> {
  if (items.length === 0) return { ok: true, sent: 0, failed: 0, skipped: 0 };
  if (items.length === 1) {
    const res = await sendWaViaGas(config, items[0].phone, items[0].message);
    return {
      ...res,
      sent: res.ok ? 1 : 0,
      failed: res.ok ? 0 : 1,
      skipped: 0,
    };
  }
  const res = await postToGas(config, { action: 'sendWaBatch', items });
  // Graceful fallback if deployed Code.gs is older than v2.2
  if (!res.ok && res.error && res.error.includes('sendWaBatch')) {
    return {
      ok: false,
      error:
        'Perbarui & re-deploy gas/Code.gs (v2.2) di Google Apps Script untuk mengaktifkan kirim massal WA.',
    };
  }
  return res;
}
