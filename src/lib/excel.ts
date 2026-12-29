import * as XLSX from 'xlsx';
import type { AcademicCalendarEvent, AttendanceRecord, Student, Teacher } from '../types';
import {
  formatDateId,
  formatMonthLabel,
  generateQrToken,
  getDatesInRange,
  getDaysInMonth,
  getHolidayForDate,
  isSunday,
  normalizePhoneWa,
  slugId,
} from './utils';

function autoFitColumns(ws: XLSX.WorkSheet, widths: number[]): void {
  ws['!cols'] = widths.map((wch) => ({ wch }));
}

function normalizeHeader(key: string): string {
  return key
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function pickField(raw: Record<string, unknown>, candidates: string[]): string {
  const entries = Object.entries(raw);
  for (const cand of candidates) {
    const target = normalizeHeader(cand);
    const match = entries.find(([k]) => normalizeHeader(k) === target);
    if (match && match[1] !== undefined && match[1] !== null && String(match[1]).trim() !== '') {
      return String(match[1]).trim();
    }
  }
  return '';
}

function isBlankRow(raw: Record<string, unknown>): boolean {
  return Object.values(raw).every((v) => v === null || v === undefined || String(v).trim() === '');
}

export function downloadStudentTemplate(defaultClassId?: string): void {
  const sampleClass = defaultClassId?.trim() || '1A';
  const rows = [
    {
      NIS: '260199',
      NISN: '318400199',
      'Nama Lengkap': 'Muhammad Azzam Al-Fatih',
      'Tanggal Lahir (YYYY-MM-DD)': '2017-05-12',
      'Jenis Kelamin (L/P)': 'L',
      Kelas: sampleClass,
      'Nama Wali Murid': 'Bpk. Ridwan Kamil',
      'No WA Wali (628xxx)': '6281234567890',
      'Status (aktif/lulus/pindah)': 'aktif',
    },
    {
      NIS: '260200',
      NISN: '318400200',
      'Nama Lengkap': 'Khadijah Azzahra',
      'Tanggal Lahir (YYYY-MM-DD)': '2017-08-21',
      'Jenis Kelamin (L/P)': 'P',
      Kelas: defaultClassId?.trim() || '2A',
      'Nama Wali Murid': 'Ibu Siti Nurjanah',
      'No WA Wali (628xxx)': '081298765432',
      'Status (aktif/lulus/pindah)': 'aktif',
    },
  ];
  const guide = [
    { Kolom: 'NIS', Wajib: 'Ya', Keterangan: 'Nomor Induk Siswa unik (contoh: 260199)' },
    { Kolom: 'NISN', Wajib: 'Tidak', Keterangan: 'Nomor Induk Siswa Nasional' },
    { Kolom: 'Nama Lengkap', Wajib: 'Ya', Keterangan: 'Nama lengkap siswa sesuai akta/rapor' },
    { Kolom: 'Tanggal Lahir (YYYY-MM-DD)', Wajib: 'Tidak', Keterangan: 'Format YYYY-MM-DD (contoh: 2017-05-12), digunakan untuk verifikasi wali murid' },
    { Kolom: 'Jenis Kelamin (L/P)', Wajib: 'Ya', Keterangan: 'Isi L atau P' },
    { Kolom: 'Kelas', Wajib: defaultClassId ? 'Otomatis' : 'Ya', Keterangan: defaultClassId ? `Otomatis diisi kelas binaan Anda (${sampleClass}) jika dikosongkan` : 'Contoh: 1A, 1B, 2A, 3A, 4A, 5A, 6A' },
    { Kolom: 'Nama Wali Murid', Wajib: 'Ya', Keterangan: 'Nama ayah/ibu/wali siswa' },
    { Kolom: 'No WA Wali (628xxx)', Wajib: 'Ya', Keterangan: 'Boleh 08xxx atau 628xxx (otomatis dinormalisasi ke 628...)' },
    { Kolom: 'Status', Wajib: 'Tidak', Keterangan: 'aktif / lulus / pindah (default: aktif)' },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  autoFitColumns(ws, [12, 14, 28, 24, 20, 12, 22, 22, 26]);
  const wsGuide = XLSX.utils.json_to_sheet(guide);
  autoFitColumns(wsGuide, [26, 10, 62]);
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk_Pengisian');
  const suffix = defaultClassId?.trim() ? `_${defaultClassId.trim().replace(/\s+/g, '_')}` : '';
  XLSX.writeFile(wb, `Template_Import_Siswa${suffix}_SiAbsen_MSQ.xlsx`);
}

export function downloadTeacherTemplate(): void {
  const rows = [
    {
      'NIP/NBM': 'NBM. 1234567',
      'Nama Lengkap': 'Ustadzah Fatimah Az-Zahra, S.Pd',
      'No WA (628xxx)': '6281234567891',
      Jabatan: 'Wali Kelas 1B',
      'Kelas Binaan': '1B',
      'Aktif (YA/TIDAK)': 'YA',
    },
    {
      'NIP/NBM': 'NBM. 1234568',
      'Nama Lengkap': 'Ustadz Ibrahim Malik, S.Pd.I',
      'No WA (628xxx)': '081345678910',
      Jabatan: 'Guru Tahfidz',
      'Kelas Binaan': '',
      'Aktif (YA/TIDAK)': 'YA',
    },
  ];
  const guide = [
    { Kolom: 'NIP/NBM', Wajib: 'Tidak', Keterangan: 'NIP atau NBM Muhammadiyah (unik jika diisi)' },
    { Kolom: 'Nama Lengkap', Wajib: 'Ya', Keterangan: 'Nama lengkap beserta gelar' },
    { Kolom: 'No WA (628xxx)', Wajib: 'Ya', Keterangan: 'Boleh 08xxx atau 628xxx (otomatis dinormalisasi ke 628...)' },
    { Kolom: 'Jabatan', Wajib: 'Ya', Keterangan: 'Contoh: Wali Kelas 1A, Kepala Madrasah, Guru Mapel' },
    { Kolom: 'Kelas Binaan', Wajib: 'Tidak', Keterangan: 'Kosongkan atau isi - jika bukan wali kelas' },
    { Kolom: 'Aktif (YA/TIDAK)', Wajib: 'Tidak', Keterangan: 'Isi YA atau TIDAK (default: YA)' },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  autoFitColumns(ws, [16, 32, 20, 22, 14, 18]);
  const wsGuide = XLSX.utils.json_to_sheet(guide);
  autoFitColumns(wsGuide, [20, 10, 56]);
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Guru');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk_Pengisian');
  XLSX.writeFile(wb, 'Template_Import_Guru_SiAbsen_MSQ.xlsx');
}

function buildStudentsSheet(students: Student[]): XLSX.WorkSheet {
  const rows = students.map((s, idx) => ({
    No: idx + 1,
    NIS: s.nis,
    NISN: s.nisn || '',
    'Nama Lengkap': s.fullName,
    'Tanggal Lahir': s.birthDate || '',
    'L/P': s.gender,
    Kelas: s.classId,
    'Wali Murid': s.parentName,
    'WA Wali': s.parentPhone,
    'QR Token': s.qrToken,
    Status: s.status,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  autoFitColumns(ws, [6, 12, 14, 28, 14, 6, 10, 22, 18, 22, 10]);
  return ws;
}

function buildTeachersSheet(teachers: Teacher[]): XLSX.WorkSheet {
  const rows = teachers.map((t, idx) => ({
    No: idx + 1,
    'NIP/NBM': t.nip || '',
    'Nama Lengkap': t.fullName,
    'No WA': t.phone,
    Jabatan: t.position,
    'Kelas Binaan': t.assignedClassId || '-',
    Status: t.active ? 'Aktif' : 'Nonaktif',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  autoFitColumns(ws, [6, 16, 32, 18, 22, 14, 12]);
  return ws;
}

export function exportStudentsExcel(students: Student[], label = 'Semua'): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildStudentsSheet(students), 'Data_Siswa');
  XLSX.writeFile(wb, `Data_Siswa_${label}_SiAbsen_MSQ.xlsx`);
}

export function exportTeachersExcel(teachers: Teacher[]): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildTeachersSheet(teachers), 'Data_Guru');
  XLSX.writeFile(wb, 'Data_Guru_SiAbsen_MSQ.xlsx');
}

export function exportMasterWorkbookExcel(students: Student[], teachers: Teacher[]): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildStudentsSheet(students), 'Data_Siswa');
  XLSX.utils.book_append_sheet(wb, buildTeachersSheet(teachers), 'Data_Guru');
  XLSX.writeFile(wb, 'Data_Master_Siswa_dan_Guru_SiAbsen_MSQ.xlsx');
}

export function exportMonthlyRecapExcel(
  monthKey: string,
  classLabel: string,
  students: Student[],
  records: AttendanceRecord[],
  calendarEvents: AcademicCalendarEvent[]
): void {
  const days = getDaysInMonth(monthKey);
  const recordMap = new Map<string, AttendanceRecord>();
  records.forEach((r) => recordMap.set(`${r.date}_${r.studentId}`, r));

  const rows = students.map((stu, idx) => {
    const row: Record<string, string | number> = {
      No: idx + 1,
      NIS: stu.nis,
      'Nama Siswa': stu.fullName,
      Kelas: stu.classId,
    };
    let h = 0;
    let t = 0;
    let s = 0;
    let i = 0;
    let a = 0;
    let effective = 0;

    days.forEach((d) => {
      const dayNum = Number(d.slice(8, 10));
      const isHol = isSunday(d) || Boolean(getHolidayForDate(d, calendarEvents));
      const rec = recordMap.get(`${d}_${stu.id}`);
      if (isHol) {
        row[String(dayNum)] = 'L';
      } else if (rec) {
        row[String(dayNum)] = rec.status;
        effective++;
        if (rec.status === 'H') h++;
        if (rec.status === 'T') t++;
        if (rec.status === 'S') s++;
        if (rec.status === 'I') i++;
        if (rec.status === 'A') a++;
      } else {
        row[String(dayNum)] = '-';
      }
    });

    row['H'] = h;
    row['T'] = t;
    row['S'] = s;
    row['I'] = i;
    row['A'] = a;
    row['% Hadir'] = effective > 0 ? `${Math.round(((h + t) / effective) * 100)}%` : '0%';
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Rekap_${monthKey}`);
  XLSX.writeFile(
    wb,
    `Rekap_Absensi_${classLabel}_${formatMonthLabel(monthKey).replace(/\s+/g, '_')}.xlsx`
  );
}

export function exportDailyRecapExcel(
  date: string,
  classLabel: string,
  students: Student[],
  records: AttendanceRecord[]
): void {
  const recMap = new Map<string, AttendanceRecord>();
  records.filter((r) => r.date === date).forEach((r) => recMap.set(r.studentId, r));

  const rows = students.map((stu, idx) => {
    const rec = recMap.get(stu.id);
    return {
      No: idx + 1,
      Tanggal: formatDateId(date),
      NIS: stu.nis,
      'Nama Siswa': stu.fullName,
      Kelas: stu.classId,
      Status: rec ? rec.status : '-',
      'Jam Masuk': rec?.checkInTime || '-',
      Catatan: rec?.note || '',
      Sumber: rec?.source || '-',
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  autoFitColumns(ws, [6, 14, 12, 26, 8, 8, 12, 30, 14]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Harian');
  XLSX.writeFile(wb, `Rekap_Harian_${classLabel}_${date}.xlsx`);
}

export function exportDateRangeRecapExcel(
  startDate: string,
  endDate: string,
  classLabel: string,
  students: Student[],
  records: AttendanceRecord[],
  calendarEvents: AcademicCalendarEvent[]
): void {
  const from = startDate <= endDate ? startDate : endDate;
  const to = startDate <= endDate ? endDate : startDate;
  const days = getDatesInRange(from, to);
  const recordMap = new Map<string, AttendanceRecord>();
  records
    .filter((r) => r.date >= from && r.date <= to)
    .forEach((r) => recordMap.set(`${r.date}_${r.studentId}`, r));

  const summaryRows = students.map((stu, idx) => {
    let h = 0;
    let t = 0;
    let s = 0;
    let i = 0;
    let a = 0;
    let effective = 0;

    days.forEach((d) => {
      const isHol = isSunday(d) || Boolean(getHolidayForDate(d, calendarEvents));
      if (isHol) return;
      const rec = recordMap.get(`${d}_${stu.id}`);
      if (!rec) return;
      effective++;
      if (rec.status === 'H') h++;
      if (rec.status === 'T') t++;
      if (rec.status === 'S') s++;
      if (rec.status === 'I') i++;
      if (rec.status === 'A') a++;
    });

    return {
      No: idx + 1,
      NIS: stu.nis,
      'Nama Siswa': stu.fullName,
      Kelas: stu.classId,
      'Hari Tercatat': effective,
      Hadir: h,
      Terlambat: t,
      Sakit: s,
      Izin: i,
      Alpha: a,
      '% Hadir': effective > 0 ? `${Math.round(((h + t) / effective) * 100)}%` : '0%',
    };
  });

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  autoFitColumns(wsSummary, [6, 12, 26, 10, 14, 8, 11, 8, 8, 8, 10]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');

  if (days.length > 0 && days.length <= 93) {
    const detailRows = students.map((stu, idx) => {
      const row: Record<string, string | number> = {
        No: idx + 1,
        NIS: stu.nis,
        'Nama Siswa': stu.fullName,
        Kelas: stu.classId,
      };
      let h = 0;
      let t = 0;
      let s = 0;
      let i = 0;
      let a = 0;
      let effective = 0;

      days.forEach((d) => {
        const col = `${d.slice(8, 10)}/${d.slice(5, 7)}`;
        const isHol = isSunday(d) || Boolean(getHolidayForDate(d, calendarEvents));
        const rec = recordMap.get(`${d}_${stu.id}`);
        if (isHol) {
          row[col] = 'L';
        } else if (rec) {
          row[col] = rec.status;
          effective++;
          if (rec.status === 'H') h++;
          if (rec.status === 'T') t++;
          if (rec.status === 'S') s++;
          if (rec.status === 'I') i++;
          if (rec.status === 'A') a++;
        } else {
          row[col] = '-';
        }
      });
      row['H'] = h;
      row['T'] = t;
      row['S'] = s;
      row['I'] = i;
      row['A'] = a;
      row['% Hadir'] = effective > 0 ? `${Math.round(((h + t) / effective) * 100)}%` : '0%';
      return row;
    });
    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail_Harian');
  }

  XLSX.writeFile(wb, `Rekap_Absensi_${classLabel}_${from}_sd_${to}.xlsx`);
}

export interface ParsedStudentRow {
  rowIndex: number;
  student: Student;
  errors: string[];
  isDuplicateExisting: boolean;
  existingId?: string;
}

export async function parseStudentsFile(
  file: File,
  existingStudents: Student[],
  validClasses: string[],
  forcedClassId?: string
): Promise<ParsedStudentRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('siswa')) || wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const existingByNis = new Map<string, Student>();
  existingStudents.forEach((s) => existingByNis.set(s.nis.trim(), s));

  const seenNis = new Set<string>();
  const nowIso = new Date().toISOString();
  const cleanForcedClass = (forcedClassId || '').trim().slice(0, 40);
  const results: ParsedStudentRow[] = [];

  json.forEach((raw, idx) => {
    if (isBlankRow(raw)) return;

    const nis = pickField(raw, ['NIS', 'nis']);
    const nisn = pickField(raw, ['NISN', 'nisn']);
    const fullName = pickField(raw, ['Nama Lengkap', 'Nama Siswa', 'Nama', 'fullName']);
    const rawBirthDate = pickField(raw, ['Tanggal Lahir', 'Tgl Lahir', 'birthDate']).slice(0, 12);
    const genderRaw = (pickField(raw, ['Jenis Kelamin', 'L/P', 'JK', 'gender']) || 'L').toUpperCase();
    const gender: 'L' | 'P' = genderRaw.startsWith('P') || genderRaw.includes('PEREMPUAN') ? 'P' : 'L';
    const rawClassId = pickField(raw, ['Kelas', 'Rombel', 'classId']).trim();
    const parsedClassId = rawClassId.length <= 3 ? rawClassId.toUpperCase() : rawClassId;
    const classId = cleanForcedClass || parsedClassId;
    const parentName = pickField(raw, ['Nama Wali Murid', 'Wali Murid', 'Orang Tua', 'Nama Wali', 'parentName']);
    const rawPhone = pickField(raw, ['No WA Wali', 'WA Wali', 'No WA', 'Nomor WA', 'Telepon', 'HP', 'parentPhone']);
    const parentPhone = normalizePhoneWa(rawPhone);
    const existingQr = pickField(raw, ['QR Token', 'qrToken']);
    const statusRaw = (pickField(raw, ['Status', 'status']) || 'aktif').toLowerCase();
    const status: 'aktif' | 'lulus' | 'pindah' =
      statusRaw === 'lulus' || statusRaw === 'pindah' ? statusRaw : 'aktif';

    const matched = nis ? existingByNis.get(nis) : undefined;
    const errors: string[] = [];

    if (!nis) errors.push('NIS kosong');
    else if (seenNis.has(nis)) errors.push(`NIS ${nis} duplikat di file`);
    if (nis) seenNis.add(nis);

    if (!fullName) errors.push('Nama lengkap kosong');
    if (!classId) errors.push('Kelas kosong');
    else if (classId.length > 40) errors.push('Nama kelas maksimal 40 karakter');
    void validClasses;
    if (!parentPhone || !parentPhone.startsWith('628') || parentPhone.length < 10)
      errors.push('No WA harus format 08.../628...');

    results.push({
      rowIndex: idx + 2,
      student: {
        id: matched?.id || slugId('stu'),
        nis,
        nisn,
        fullName,
        ...(rawBirthDate ? { birthDate: rawBirthDate } : matched?.birthDate ? { birthDate: matched.birthDate } : {}),
        gender,
        classId,
        parentName: parentName || matched?.parentName || 'Wali Murid',
        parentPhone,
        qrToken: existingQr || matched?.qrToken || generateQrToken(nis, classId),
        status,
        updatedAt: nowIso,
      },
      errors,
      isDuplicateExisting: Boolean(matched),
      existingId: matched?.id,
    });
  });

  return results;
}

export interface ParsedTeacherRow {
  rowIndex: number;
  teacher: Teacher;
  errors: string[];
  isDuplicateExisting: boolean;
  existingId?: string;
}

export async function parseTeachersFile(
  file: File,
  existingTeachers: Teacher[]
): Promise<ParsedTeacherRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('guru')) || wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const existingByNip = new Map<string, Teacher>();
  const existingByName = new Map<string, Teacher>();
  existingTeachers.forEach((t) => {
    if (t.nip?.trim()) existingByNip.set(t.nip.trim().toLowerCase(), t);
    existingByName.set(t.fullName.trim().toLowerCase(), t);
  });

  const seenKeys = new Set<string>();
  const nowIso = new Date().toISOString();
  const results: ParsedTeacherRow[] = [];

  json.forEach((raw, idx) => {
    if (isBlankRow(raw)) return;

    const nip = pickField(raw, ['NIP/NBM', 'NIP / NBM', 'NIP', 'NBM', 'nip']);
    const fullName = pickField(raw, ['Nama Lengkap', 'Nama Guru', 'Nama', 'fullName']);
    const phone = normalizePhoneWa(
      pickField(raw, ['No WA', 'Nomor WA', 'WhatsApp', 'Telepon', 'HP', 'phone'])
    );
    const position = pickField(raw, ['Jabatan', 'Peran', 'position']) || 'Guru Kelas';
    const assignedClassRaw = pickField(raw, ['Kelas Binaan', 'Wali Kelas', 'Kelas', 'assignedClassId']).trim();
    const assignedClassId =
      assignedClassRaw === '-'
        ? ''
        : assignedClassRaw.length <= 3
          ? assignedClassRaw.toUpperCase()
          : assignedClassRaw;
    const activeRaw = (pickField(raw, ['Aktif', 'Status', 'active']) || 'YA').toUpperCase();
    const active =
      activeRaw !== 'TIDAK' && activeRaw !== 'NONAKTIF' && activeRaw !== 'FALSE' && activeRaw !== '0';

    const matched =
      (nip ? existingByNip.get(nip.toLowerCase()) : undefined) ||
      (fullName ? existingByName.get(fullName.toLowerCase()) : undefined);

    const errors: string[] = [];
    const dedupeKey = nip ? `nip:${nip.toLowerCase()}` : `name:${fullName.toLowerCase()}`;
    if (fullName && seenKeys.has(dedupeKey)) errors.push('Duplikat di dalam file');
    if (fullName) seenKeys.add(dedupeKey);

    if (!fullName) errors.push('Nama guru kosong');
    if (!phone || !phone.startsWith('628') || phone.length < 10)
      errors.push('No WA harus format 08.../628...');

    results.push({
      rowIndex: idx + 2,
      teacher: {
        id: matched?.id || slugId('tch'),
        nip,
        fullName,
        phone,
        position,
        assignedClassId,
        active,
        updatedAt: nowIso,
      },
      errors,
      isDuplicateExisting: Boolean(matched),
      existingId: matched?.id,
    });
  });

  return results;
}
