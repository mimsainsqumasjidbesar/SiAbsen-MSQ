import { useEffect, useMemo, useState } from 'react';
import { CalendarOff, CheckCheck, Lock, MessageCircle, Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AttendanceRecord, AttendanceStatus } from '../types';
import {
  ATTENDANCE_META,
  buildAttendanceWaMessage,
  buildWaLink,
  formatDateLongId,
  getHolidayForDate,
  isSunday,
  todayIso,
} from '../lib/utils';
import { AvatarInitials } from './AvatarInitials';

const STATUS_KEYS: AttendanceStatus[] = ['H', 'T', 'S', 'I', 'A'];

export function AttendanceView() {
  const {
    currentUser,
    dataset,
    availableClasses,
    isMonthLocked,
    saveAttendanceBatch,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState<string>(todayIso());
  const [selectedClass, setSelectedClass] = useState<string>(
    currentUser?.role === 'teacher' && currentUser.assignedClassId
      ? currentUser.assignedClassId
      : availableClasses[0] || '1A'
  );
  const [draftStatus, setDraftStatus] = useState<Record<string, AttendanceStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const monthKey = selectedDate.slice(0, 7);
  const locked = isMonthLocked(monthKey);
  const readOnlyForUser = locked && currentUser?.role !== 'admin';
  const holiday = getHolidayForDate(selectedDate, dataset.academicCalendar);
  const sunday = isSunday(selectedDate);

  const classStudents = useMemo(
    () =>
      dataset.students
        .filter((s) => s.classId === selectedClass && s.status === 'aktif')
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [dataset.students, selectedClass]
  );

  // Sync draft state when date, class, or stored records change
  useEffect(() => {
    const recMap = new Map<string, AttendanceRecord>();
    dataset.attendanceRecords
      .filter((r) => r.date === selectedDate && r.classId === selectedClass)
      .forEach((r) => recMap.set(r.studentId, r));

    const nextStatus: Record<string, AttendanceStatus> = {};
    const nextNotes: Record<string, string> = {};
    classStudents.forEach((s) => {
      const existing = recMap.get(s.id);
      if (existing) {
        nextStatus[s.id] = existing.status;
        nextNotes[s.id] = existing.note || '';
      } else {
        nextStatus[s.id] = 'H';
        nextNotes[s.id] = '';
      }
    });
    setDraftStatus(nextStatus);
    setDraftNotes(nextNotes);
  }, [classStudents, dataset.attendanceRecords, selectedClass, selectedDate]);

  const summary = useMemo(() => {
    const counts = { H: 0, T: 0, S: 0, I: 0, A: 0 };
    classStudents.forEach((s) => {
      const st = draftStatus[s.id] || 'H';
      counts[st]++;
    });
    return counts;
  }, [classStudents, draftStatus]);

  const handleMarkAllPresent = () => {
    if (readOnlyForUser) return;
    const all: Record<string, AttendanceStatus> = {};
    classStudents.forEach((s) => {
      all[s.id] = 'H';
    });
    setDraftStatus(all);
  };

  const handleSave = async () => {
    if (!currentUser || classStudents.length === 0) return;
    setSaving(true);
    const nowIso = new Date().toISOString();
    const records: AttendanceRecord[] = classStudents.map((s) => {
      const status = draftStatus[s.id] || 'H';
      const existing = dataset.attendanceRecords.find(
        (r) => r.id === `${selectedDate}_${s.id}`
      );
      return {
        id: `${selectedDate}_${s.id}`,
        date: selectedDate,
        monthKey,
        studentId: s.id,
        classId: s.classId,
        status,
        checkInTime:
          existing?.checkInTime ||
          (status === 'H' ? '07:00' : status === 'T' ? '07:25' : ''),
        note: (draftNotes[s.id] || '').trim(),
        source: existing?.source === 'leave_approved' && (status === 'S' || status === 'I')
          ? 'leave_approved'
          : 'manual',
        recordedBy: currentUser.uid,
        recordedByName: currentUser.displayName,
        updatedAt: nowIso,
      };
    });
    await saveAttendanceBatch(records);
    setSaving(false);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 flex-1 max-w-xl">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/25 focus:border-[#004aad]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kelas</label>
            <select
              value={selectedClass}
              disabled={currentUser?.role === 'teacher'}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#004aad]/25 focus:border-[#004aad]"
            >
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={readOnlyForUser || classStudents.length === 0}
            onClick={handleMarkAllPresent}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#004aad] text-[#004aad] text-xs font-semibold hover:bg-[#E1F5FE] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4" />
            Tandai Semua Hadir
          </button>
          <button
            type="button"
            disabled={readOnlyForUser || saving || classStudents.length === 0}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Absensi'}
          </button>
        </div>
      </div>

      {/* Notices */}
      {locked && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#FF8C00]" />
          <div>
            <span className="font-semibold">Periode {monthKey} berstatus terkunci.</span>{' '}
            {currentUser?.role === 'admin'
              ? 'Sebagai Admin, Anda masih dapat melakukan koreksi darurat.'
              : 'Wali kelas tidak dapat mengubah absensi pada bulan yang telah dikunci.'}
          </div>
        </div>
      )}

      {(holiday || sunday) && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-[#E1F5FE] border border-sky-200 text-xs text-[#004aad]">
          <CalendarOff className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">
              {sunday ? 'Hari Ahad (Libur Pekan)' : holiday?.title}.
            </span>{' '}
            Tanggal ini otomatis dikecualikan dari perhitungan persentase kehadiran efektif.
          </div>
        </div>
      )}

      {/* Live summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-slate-600 tabular-nums">
        <span>{formatDateLongId(selectedDate)} · {classStudents.length} siswa aktif</span>
        <div className="flex flex-wrap items-center gap-4">
          {STATUS_KEYS.map((k) => (
            <span key={k}>
              <span className={`font-semibold ${ATTENDANCE_META[k].textClass}`}>
                {ATTENDANCE_META[k].label}:
              </span>{' '}
              {summary[k]}
            </span>
          ))}
        </div>
      </div>

      {/* Attendance List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="hidden md:grid md:grid-cols-12 gap-4 px-5 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
          <div className="col-span-4">Siswa</div>
          <div className="col-span-4">Status Kehadiran</div>
          <div className="col-span-3">Catatan Pembinaan / Adab</div>
          <div className="col-span-1 text-right">WA</div>
        </div>

        <div className="divide-y divide-slate-100">
          {classStudents.map((stu) => {
            const st = draftStatus[stu.id] || 'H';
            const waUrl = buildWaLink(
              stu.parentPhone,
              buildAttendanceWaMessage(
                dataset.schoolProfile,
                stu,
                selectedDate,
                st,
                draftNotes[stu.id]
              )
            );
            return (
              <div
                key={stu.id}
                className="p-4 md:px-5 md:py-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 md:items-center hover:bg-slate-50/70 transition-colors"
              >
                <div className="md:col-span-4 flex items-center gap-3 min-w-0">
                  <AvatarInitials name={stu.fullName} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {stu.fullName}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums truncate">
                      NIS {stu.nis} · Wali: {stu.parentName}
                    </div>
                  </div>
                </div>

                {/* Segmented Attendance Status Buttons */}
                <div className="md:col-span-4 flex items-center gap-1.5">
                  {STATUS_KEYS.map((key) => {
                    const active = st === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={readOnlyForUser}
                        onClick={() =>
                          setDraftStatus((prev) => ({ ...prev, [stu.id]: key }))
                        }
                        title={ATTENDANCE_META[key].label}
                        className={`flex-1 min-w-[40px] h-10 md:h-9 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-60 ${
                          active
                            ? ATTENDANCE_META[key].activeBg
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {key}
                      </button>
                    );
                  })}
                </div>

                {/* Inline note */}
                <div className="md:col-span-3">
                  <input
                    type="text"
                    disabled={readOnlyForUser}
                    value={draftNotes[stu.id] || ''}
                    onChange={(e) =>
                      setDraftNotes((prev) => ({ ...prev, [stu.id]: e.target.value }))
                    }
                    placeholder="Catatan singkat (opsional)"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#004aad]/20 focus:border-[#004aad]"
                  />
                </div>

                {/* Direct WA link */}
                <div className="md:col-span-1 flex justify-end">
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={`Kirim pesan WhatsApp ke ${stu.parentName}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 md:p-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-medium transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span className="md:hidden">Kirim WA Wali</span>
                  </a>
                </div>
              </div>
            );
          })}
          {classStudents.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada siswa aktif pada kelas {selectedClass}.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
