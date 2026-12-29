import { useMemo, useState } from 'react';
import { MessageCircle, Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { EscalationStatus } from '../types';
import {
  buildWaLink,
  currentMonthKey,
  formatDateId,
  formatMonthLabel,
  getHolidayForDate,
  isSunday,
  shiftMonthKey,
} from '../lib/utils';
import { AvatarInitials } from './AvatarInitials';

const ESCALATION_OPTIONS: EscalationStatus[] = [
  'Belum Ditindaklanjuti',
  'Sudah Dihubungi',
  'Dijadwalkan Home Visit',
  'Selesai',
];

export function EarlyWarningView() {
  const {
    currentUser,
    dataset,
    visibleStudents,
    saveEarlyWarningLog,
  } = useApp();

  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<EscalationStatus>('Sudah Dihubungi');
  const [editNote, setEditNote] = useState('');

  const flagged = useMemo(() => {
    const counts = new Map<string, { a: number; t: number }>();
    dataset.attendanceRecords
      .filter((r) => r.monthKey === monthKey)
      .forEach((r) => {
        if (isSunday(r.date) || getHolidayForDate(r.date, dataset.academicCalendar)) return;
        const cur = counts.get(r.studentId) || { a: 0, t: 0 };
        if (r.status === 'A') cur.a++;
        if (r.status === 'T') cur.t++;
        counts.set(r.studentId, cur);
      });

    return visibleStudents
      .map((stu) => {
        const c = counts.get(stu.id) || { a: 0, t: 0 };
        const log = dataset.earlyWarningLogs.find(
          (l) => l.monthKey === monthKey && l.studentId === stu.id
        );
        return { student: stu, alpha: c.a, late: c.t, log };
      })
      .filter(
        (x) =>
          x.alpha >= dataset.schoolProfile.earlyWarningAlphaThreshold ||
          x.late >= dataset.schoolProfile.earlyWarningLateThreshold
      )
      .sort((a, b) => b.alpha - a.alpha || b.late - a.late);
  }, [dataset.academicCalendar, dataset.attendanceRecords, dataset.earlyWarningLogs, dataset.schoolProfile, monthKey, visibleStudents]);

  const statusStyle = (st: EscalationStatus) => {
    if (st === 'Selesai') return 'text-emerald-700';
    if (st === 'Dijadwalkan Home Visit') return 'text-[#004aad]';
    if (st === 'Sudah Dihubungi') return 'text-amber-700';
    return 'text-rose-700';
  };

  const handleSave = async (studentId: string, classId: string) => {
    if (!currentUser) return;
    await saveEarlyWarningLog({
      id: `${monthKey}_${studentId}`,
      monthKey,
      studentId,
      classId,
      status: editStatus,
      note: editNote.trim(),
      officerName: currentUser.displayName,
    });
    setEditingStudentId(null);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Pemantauan Early Warning & Eskalasi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Ambang batas aktif: Alpha ≥ {dataset.schoolProfile.earlyWarningAlphaThreshold}× atau Terlambat ≥ {dataset.schoolProfile.earlyWarningLateThreshold}× dalam sebulan.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMonthKey(shiftMonthKey(monthKey, -1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Bulan Lalu
          </button>
          <span className="text-xs font-semibold text-slate-900 min-w-[110px] text-center">
            {formatMonthLabel(monthKey)}
          </span>
          <button
            type="button"
            onClick={() => setMonthKey(shiftMonthKey(monthKey, 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Berikutnya
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {flagged.map(({ student, alpha, late, log }) => {
          const currentStatus: EscalationStatus = log?.status || 'Belum Ditindaklanjuti';
          const waMsg = [
            `Assalamu'alaikum Wr. Wb.`,
            `Yth. Bapak/Ibu ${student.parentName},`,
            ``,
            `Kami dari ${dataset.schoolProfile.name} ingin berkoordinasi mengenai kehadiran ananda ${student.fullName} (Kelas ${student.classId}) pada bulan ${formatMonthLabel(monthKey)}:`,
            `- Alpha (tanpa keterangan): ${alpha} kali`,
            `- Terlambat: ${late} kali`,
            ``,
            `Mohon berkenan berkomunikasi dengan wali kelas agar kita dapat mendampingi ananda bersama. Terima kasih.`,
          ].join('\n');

          return (
            <div key={student.id} className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarInitials name={student.fullName} size="md" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {student.fullName}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      Kelas {student.classId} · NIS {student.nis} · Wali: {student.parentName}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums shrink-0">
                  <span className={alpha >= dataset.schoolProfile.earlyWarningAlphaThreshold ? 'font-bold text-rose-600' : 'text-slate-600'}>
                    Alpha: {alpha}×
                  </span>
                  <span className={late >= dataset.schoolProfile.earlyWarningLateThreshold ? 'font-bold text-[#FF8C00]' : 'text-slate-600'}>
                    Terlambat: {late}×
                  </span>
                  <span className={`font-semibold ${statusStyle(currentStatus)}`}>
                    {currentStatus}
                  </span>
                </div>
              </div>

              {log?.note && editingStudentId !== student.id && (
                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  Catatan tindak lanjut: {log.note} · Petugas: {log.officerName} · {formatDateId(log.updatedAt)}
                </div>
              )}

              {editingStudentId === student.id ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
                  <div className="md:col-span-4">
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as EscalationStatus)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {ESCALATION_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-5">
                    <input
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="Catatan singkat progres tindak lanjut..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSave(student.id, student.classId)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3]"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingStudentId(null)}
                      className="px-2 py-2 text-xs text-slate-500 hover:text-slate-800"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStudentId(student.id);
                      setEditStatus(currentStatus);
                      setEditNote(log?.note || '');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Perbarui Status
                  </button>
                  <a
                    href={buildWaLink(student.parentPhone, waMsg)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-medium hover:bg-emerald-100"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Hubungi Wali via WA
                  </a>
                </div>
              )}
            </div>
          );
        })}

        {flagged.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            Alhamdulillah, tidak ada siswa yang melewati ambang batas Early Warning pada {formatMonthLabel(monthKey)}.
          </div>
        )}
      </div>
    </div>
  );
}
