import type { AcademicCalendarEvent, AttendanceStatus, SchoolProfile, Student } from '../types';

export const DEFAULT_LOGO_PATH = '/src/assets/images/msq_madrasah_logo_1798014128526.jpg';
export const LOGIN_CAMPUS_PATH = '/src/assets/images/msq_login_campus_1798014129444.jpg';

export const CLASS_LIST = ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '5A', '6A'];

export const ATTENDANCE_META: Record<
  AttendanceStatus,
  { label: string; short: string; textClass: string; activeBg: string; subtleBg: string }
> = {
  H: {
    label: 'Hadir',
    short: 'H',
    textClass: 'text-emerald-700',
    activeBg: 'bg-emerald-600 text-white border-emerald-600',
    subtleBg: 'bg-emerald-50 text-emerald-800',
  },
  T: {
    label: 'Terlambat',
    short: 'T',
    textClass: 'text-amber-700',
    activeBg: 'bg-[#FF8C00] text-white border-[#FF8C00]',
    subtleBg: 'bg-amber-50 text-amber-800',
  },
  S: {
    label: 'Sakit',
    short: 'S',
    textClass: 'text-sky-700',
    activeBg: 'bg-[#0056B3] text-white border-[#0056B3]',
    subtleBg: 'bg-[#E1F5FE] text-[#004aad]',
  },
  I: {
    label: 'Izin',
    short: 'I',
    textClass: 'text-indigo-700',
    activeBg: 'bg-indigo-600 text-white border-indigo-600',
    subtleBg: 'bg-indigo-50 text-indigo-800',
  },
  A: {
    label: 'Alpha',
    short: 'A',
    textClass: 'text-rose-700',
    activeBg: 'bg-rose-600 text-white border-rose-600',
    subtleBg: 'bg-rose-50 text-rose-800',
  },
};

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  return todayIso().slice(0, 7);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  return `${months[(m - 1 + 12) % 12]} ${y}`;
}

export function formatDateId(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return isoDate;
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  return `${d} ${months[(m - 1 + 12) % 12]} ${y}`;
}

export function formatDateLongId(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return isoDate;
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const days = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  return `${days[dt.getDay()]}, ${d} ${months[m - 1]} ${y}`;
}

export function getDaysInMonth(monthKey: string): string[] {
  const [y, m] = monthKey.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  const list: string[] = [];
  for (let d = 1; d <= count; d++) {
    list.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return list;
}

export function getDatesInRange(startDate: string, endDate: string, maxDays = 366): string[] {
  if (!startDate || !endDate) return [];
  const start = startDate <= endDate ? startDate : endDate;
  const end = startDate <= endDate ? endDate : startDate;
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return [];
  const cur = new Date(sy, sm - 1, sd);
  const last = new Date(ey, em - 1, ed);
  const list: string[] = [];
  let guard = 0;
  while (cur <= last && guard < maxDays) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    list.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return list;
}

export function isSunday(isoDate: string): boolean {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 0;
}

export function getHolidayForDate(
  isoDate: string,
  events: AcademicCalendarEvent[]
): AcademicCalendarEvent | undefined {
  return events.find((e) => e.date === isoDate && e.countsAsHoliday);
}

export function expandDateRange(startDate: string, endDate: string): string[] {
  const out: string[] = [];
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return out;
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 60) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return out;
}

export function normalizePhoneWa(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildWaLink(phone: string, message: string): string {
  const normalized = normalizePhoneWa(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildAttendanceWaMessage(
  school: SchoolProfile,
  student: Student,
  date: string,
  status: AttendanceStatus,
  note?: string
): string {
  const statusLabel = ATTENDANCE_META[status].label.toUpperCase();
  const lines = [
    `Assalamu'alaikum Wr. Wb.`,
    `Yth. Bapak/Ibu ${student.parentName},`,
    ``,
    `Informasi kehadiran ananda dari ${school.name}:`,
    `Nama: ${student.fullName}`,
    `Kelas: ${student.classId}`,
    `Tanggal: ${formatDateLongId(date)}`,
    `Status: ${statusLabel}`,
  ];
  if (note && note.trim()) {
    lines.push(`Catatan: ${note.trim()}`);
  }
  lines.push(``);
  lines.push(`Mohon konfirmasi kepada wali kelas apabila terdapat informasi tambahan. Terima kasih.`);
  return lines.join('\n');
}

export function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'MS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const AVATAR_PALETTES = [
  'bg-[#004aad] text-white',
  'bg-[#0056B3] text-white',
  'bg-sky-700 text-white',
  'bg-teal-700 text-white',
  'bg-indigo-700 text-white',
  'bg-slate-700 text-white',
  'bg-[#d97706] text-white',
];

export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

export function generateQrToken(nis: string, classId: string): string {
  const cleanNis = String(nis || '').replace(/[^a-zA-Z0-9]/g, '');
  const cleanCls = String(classId || '').replace(/[^a-zA-Z0-9]/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `MSQ-${cleanCls}-${cleanNis || '000'}-${rand}`;
}

export function slugId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Deterministic Firestore document ID for an email address.
 * MUST stay strictly in sync with emailToInviteId() in firestore.rules.
 */
export function emailToInviteId(email: string): string {
  return String(email || '')
    .trim()
    .toLowerCase()
    .replace(/@/g, '_AT_')
    .replace(/\./g, '_DOT_')
    .replace(/\+/g, '_PLUS_')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function normalizeIdentityText(val: string): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Computes a deterministic SHA-256 document ID for student parent-lookup keys
 * so unauthenticated lookups require exact Nama + NIS + NISN + Tanggal Lahir
 * without exposing the students collection to listing.
 */
export async function computeStudentParentKeyId(
  fullName: string,
  nis: string,
  nisn: string,
  birthDate: string
): Promise<string> {
  const nName = normalizeIdentityText(fullName);
  const nNis = String(nis || '').trim().toLowerCase().replace(/\s+/g, '');
  const nNisn = String(nisn || '').trim().toLowerCase().replace(/\s+/g, '');
  const nDob = String(birthDate || '').trim();
  const payload = `${nName}|${nNis}|${nNisn}|${nDob}`;
  const bytes = new TextEncoder().encode(payload);
  const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Compress an uploaded image client-side so Firestore documents stay tiny
 * and page loading stays fast on mobile devices.
 */
export function compressImageFile(
  file: File,
  maxWidth = 760,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung kompresi gambar.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function isTimeLate(timeHHmm: string, cutoffHHmm: string): boolean {
  const [h1, m1] = (timeHHmm || '07:00').split(':').map(Number);
  const [h2, m2] = (cutoffHHmm || '07:15').split(':').map(Number);
  return h1 * 60 + m1 > h2 * 60 + m2;
}

export function currentHHmm(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}
