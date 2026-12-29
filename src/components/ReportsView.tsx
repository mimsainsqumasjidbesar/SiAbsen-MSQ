import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Lock, LockOpen, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ATTENDANCE_META,
  currentMonthKey,
  formatDateId,
  formatDateLongId,
  formatMonthLabel,
  getDatesInRange,
  getDaysInMonth,
  getHolidayForDate,
  isSunday,
  shiftMonthKey,
  todayIso,
} from '../lib/utils';
import {
  exportDailyRecapExcel,
  exportDateRangeRecapExcel,
  exportMonthlyRecapExcel,
} from '../lib/excel';
import { PrintHeader, PrintSignatures } from './PrintHeader';

type ReportTab = 'monthly' | 'range' | 'daily' | 'student';

export function ReportsView() {
  const {
    currentUser,
    dataset,
    visibleStudents,
    availableClasses,
    getMonthLock,
    toggleMonthLock,
  } = useApp();

  const isParent = currentUser?.role === 'parent';
  const [tab, setTab] = useState<ReportTab>(isParent ? 'student' : 'monthly');
  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [dailyDate, setDailyDate] = useState(todayIso());
  const [rangeStart, setRangeStart] = useState(`${currentMonthKey()}-01`);
  const [rangeEnd, setRangeEnd] = useState(todayIso());
  const [rangeView, setRangeView] = useState<'summary' | 'detail'>('summary');
  const [selectedClass, setSelectedClass] = useState<string>(
    currentUser?.role === 'teacher' && currentUser.assignedClassId
      ? currentUser.assignedClassId
      : isParent
        ? 'ALL'
        : availableClasses[0] || '1A'
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    visibleStudents[0]?.id || ''
  );
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [lockReason, setLockReason] = useState('');

  const lockInfo = getMonthLock(monthKey);
  const locked = Boolean(lockInfo?.locked);

  const reportStudents = useMemo(() => {
    return visibleStudents
      .filter((s) => (selectedClass === 'ALL' ? true : s.classId === selectedClass))
      .sort((a, b) => a.classId.localeCompare(b.classId) || a.fullName.localeCompare(b.fullName));
  }, [selectedClass, visibleStudents]);

  const homeroom = useMemo(() => {
    if (selectedClass === 'ALL') return undefined;
    return dataset.teachers.find((t) => t.assignedClassId === selectedClass && t.active);
  }, [dataset.teachers, selectedClass]);

  const days = useMemo(() => getDaysInMonth(monthKey), [monthKey]);
  const monthRecMap = useMemo(() => {
    const map = new Map<string, string>();
    dataset.attendanceRecords
      .filter((r) => r.monthKey === monthKey)
      .forEach((r) => map.set(`${r.date}_${r.studentId}`, r.status));
    return map;
  }, [dataset.attendanceRecords, monthKey]);

  const normalizedRange = useMemo(() => {
    const from = rangeStart <= rangeEnd ? rangeStart : rangeEnd;
    const to = rangeStart <= rangeEnd ? rangeEnd : rangeStart;
    return { from, to, swapped: rangeStart > rangeEnd };
  }, [rangeEnd, rangeStart]);

  const rangeDays = useMemo(
    () => getDatesInRange(normalizedRange.from, normalizedRange.to),
    [normalizedRange.from, normalizedRange.to]
  );

  const rangeRecMap = useMemo(() => {
    const map = new Map<string, string>();
    dataset.attendanceRecords
      .filter((r) => r.date >= normalizedRange.from && r.date <= normalizedRange.to)
      .forEach((r) => map.set(`${r.date}_${r.studentId}`, r.status));
    return map;
  }, [dataset.attendanceRecords, normalizedRange.from, normalizedRange.to]);

  const applyRangePreset = (preset: '7d' | '30d' | 'month') => {
    const end = todayIso();
    if (preset === 'month') {
      setRangeStart(`${end.slice(0, 7)}-01`);
      setRangeEnd(end);
      return;
    }
    const [y, m, d] = end.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - (preset === '7d' ? 6 : 29));
    const startStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    setRangeStart(startStr);
    setRangeEnd(end);
  };

  // Student report calculations
  const activeStudent =
    visibleStudents.find((s) => s.id === selectedStudentId) || visibleStudents[0];
  const studentHistory = useMemo(() => {
    if (!activeStudent) return [];
    return dataset.attendanceRecords
      .filter((r) => r.studentId === activeStudent.id && r.monthKey === monthKey)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [activeStudent, dataset.attendanceRecords, monthKey]);

  const studentSummary = useMemo(() => {
    const s = { H: 0, T: 0, S: 0, I: 0, A: 0 };
    studentHistory.forEach((r) => {
      if (isSunday(r.date) || getHolidayForDate(r.date, dataset.academicCalendar)) return;
      s[r.status]++;
    });
    const total = s.H + s.T + s.S + s.I + s.A;
    const pct = total > 0 ? Math.round(((s.H + s.T) / total) * 100) : 0;
    return { ...s, total, pct };
  }, [dataset.academicCalendar, studentHistory]);

  const studentChartData = [
    { name: 'Hadir', Jumlah: studentSummary.H },
    { name: 'Terlambat', Jumlah: studentSummary.T },
    { name: 'Sakit', Jumlah: studentSummary.S },
    { name: 'Izin', Jumlah: studentSummary.I },
    { name: 'Alpha', Jumlah: studentSummary.A },
  ];

  const handleConfirmLock = async () => {
    await toggleMonthLock(
      monthKey,
      !locked,
      lockReason || (locked ? 'Kunci dibuka oleh Admin.' : 'Rekap bulanan diverifikasi.')
    );
    setLockReason('');
    setLockModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Control bar (hidden on print) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {!isParent ? (
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setTab('monthly')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                  tab === 'monthly' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
                }`}
              >
                Per Bulan (1–31)
              </button>
              <button
                type="button"
                onClick={() => setTab('range')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                  tab === 'range' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
                }`}
              >
                Rentang Tanggal
              </button>
              <button
                type="button"
                onClick={() => setTab('daily')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                  tab === 'daily' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
                }`}
              >
                Per Tanggal
              </button>
              <button
                type="button"
                onClick={() => setTab('student')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                  tab === 'student' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
                }`}
              >
                Per Siswa
              </button>
            </div>
          ) : (
            <div className="text-sm font-semibold text-slate-900">Rekap Kehadiran Ananda</div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {currentUser?.role === 'admin' && tab === 'monthly' && (
              <button
                type="button"
                onClick={() => setLockModalOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                  locked
                    ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {locked ? <LockOpen className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {locked ? 'Buka Kunci Bulan' : 'Kunci Rekap Bulan'}
              </button>
            )}

            {tab !== 'student' && (
              <button
                type="button"
                onClick={() => {
                  if (tab === 'monthly') {
                    exportMonthlyRecapExcel(
                      monthKey,
                      selectedClass,
                      reportStudents,
                      dataset.attendanceRecords.filter((r) => r.monthKey === monthKey),
                      dataset.academicCalendar
                    );
                  } else if (tab === 'range') {
                    exportDateRangeRecapExcel(
                      normalizedRange.from,
                      normalizedRange.to,
                      selectedClass,
                      reportStudents,
                      dataset.attendanceRecords,
                      dataset.academicCalendar
                    );
                  } else {
                    exportDailyRecapExcel(
                      dailyDate,
                      selectedClass,
                      reportStudents,
                      dataset.attendanceRecords
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
              >
                <Download className="w-3.5 h-3.5" />
                Export Excel
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3]"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak BerkOP
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          {tab === 'daily' ? (
            <input
              type="date"
              value={dailyDate}
              onChange={(e) => setDailyDate(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          ) : tab === 'range' ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Dari</span>
                <input
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                />
              </label>
              <label className="inline-flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">s.d.</span>
                <input
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                />
              </label>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => applyRangePreset('7d')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 font-medium"
                >
                  7 Hari
                </button>
                <button
                  type="button"
                  onClick={() => applyRangePreset('30d')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 font-medium"
                >
                  30 Hari
                </button>
                <button
                  type="button"
                  onClick={() => applyRangePreset('month')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 font-medium"
                >
                  Bulan Ini
                </button>
              </div>
              {rangeDays.length <= 31 && (
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setRangeView('summary')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                      rangeView === 'summary' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Ringkasan
                  </button>
                  <button
                    type="button"
                    onClick={() => setRangeView('detail')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                      rangeView === 'detail' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Detail Harian
                  </button>
                </div>
              )}
              {normalizedRange.swapped && (
                <span className="text-[11px] text-amber-700 font-medium">
                  Urutan tanggal disesuaikan otomatis.
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMonthKey(shiftMonthKey(monthKey, -1))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs hover:bg-slate-50"
              >
                ‹
              </button>
              <span className="text-xs font-semibold text-slate-800 min-w-[115px] text-center">
                {formatMonthLabel(monthKey)}
              </span>
              <button
                type="button"
                onClick={() => setMonthKey(shiftMonthKey(monthKey, 1))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs hover:bg-slate-50"
              >
                ›
              </button>
            </div>
          )}

          {!isParent && tab !== 'student' && (
            <select
              value={selectedClass}
              disabled={currentUser?.role === 'teacher'}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            >
              {currentUser?.role === 'admin' && <option value="ALL">Semua Kelas</option>}
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          )}

          {tab === 'student' && (
            <select
              value={activeStudent?.id || ''}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white min-w-[220px]"
            >
              {visibleStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} (Kelas {s.classId})
                </option>
              ))}
            </select>
          )}

          {tab === 'monthly' && locked && (
            <span className="text-xs text-amber-800 font-medium inline-flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-[#FF8C00]" />
              Terkunci oleh {lockInfo?.lockedByName}
            </span>
          )}
        </div>
      </div>

      {/* Printable Report Surface */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 print-full">
        <PrintHeader
          school={dataset.schoolProfile}
          title={
            tab === 'monthly'
              ? `REKAPITULASI ABSENSI BULANAN (${formatMonthLabel(monthKey).toUpperCase()})`
              : tab === 'range'
                ? 'REKAPITULASI ABSENSI RENTANG TANGGAL'
                : tab === 'daily'
                  ? `REKAPITULASI ABSENSI HARIAN`
                  : `LAPORAN KEHADIRAN SISWA`
          }
          subtitle={
            tab === 'monthly'
              ? `${selectedClass === 'ALL' ? 'Seluruh Kelas' : `Kelas ${selectedClass}`} · Tahun Ajaran ${dataset.schoolProfile.academicYear}`
              : tab === 'range'
                ? `${formatDateLongId(normalizedRange.from)} s.d. ${formatDateLongId(normalizedRange.to)} (${rangeDays.length} hari) · ${selectedClass === 'ALL' ? 'Seluruh Kelas' : `Kelas ${selectedClass}`}`
                : tab === 'daily'
                  ? `${formatDateLongId(dailyDate)} · ${selectedClass === 'ALL' ? 'Seluruh Kelas' : `Kelas ${selectedClass}`}`
                  : activeStudent
                    ? `${activeStudent.fullName} · NIS ${activeStudent.nis} · Kelas ${activeStudent.classId} · ${formatMonthLabel(monthKey)}`
                    : ''
          }
        />

        {/* Monthly Matrix */}
        {tab === 'monthly' && (
          <div className="overflow-x-auto msq-scroll">
            <table className="w-full text-[11px] border-collapse tabular-nums">
              <thead>
                <tr className="bg-[#004aad] text-white">
                  <th className="p-2 border border-slate-300 text-left sticky left-0 bg-[#004aad] z-10 min-w-[160px]">
                    Nama Siswa
                  </th>
                  <th className="p-1.5 border border-slate-300">Kls</th>
                  {days.map((d) => {
                    const hol = isSunday(d) || Boolean(getHolidayForDate(d, dataset.academicCalendar));
                    return (
                      <th
                        key={d}
                        title={
                          isSunday(d)
                            ? 'Ahad'
                            : getHolidayForDate(d, dataset.academicCalendar)?.title || d
                        }
                        className={`p-1 border border-slate-300 min-w-[22px] ${
                          hol ? 'bg-slate-600' : ''
                        }`}
                      >
                        {Number(d.slice(8, 10))}
                      </th>
                    );
                  })}
                  <th className="p-1.5 border border-slate-300">H</th>
                  <th className="p-1.5 border border-slate-300">T</th>
                  <th className="p-1.5 border border-slate-300">S</th>
                  <th className="p-1.5 border border-slate-300">I</th>
                  <th className="p-1.5 border border-slate-300">A</th>
                  <th className="p-1.5 border border-slate-300">%</th>
                </tr>
              </thead>
              <tbody>
                {reportStudents.map((stu) => {
                  let h = 0;
                  let t = 0;
                  let s = 0;
                  let i = 0;
                  let a = 0;
                  let eff = 0;
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50">
                      <td className="p-2 border border-slate-200 font-medium text-slate-900 sticky left-0 bg-white z-10">
                        {stu.fullName}
                      </td>
                      <td className="p-1 border border-slate-200 text-center text-slate-600">
                        {stu.classId}
                      </td>
                      {days.map((d) => {
                        const hol =
                          isSunday(d) || Boolean(getHolidayForDate(d, dataset.academicCalendar));
                        const code = monthRecMap.get(`${d}_${stu.id}`);
                        if (!hol && code) {
                          eff++;
                          if (code === 'H') h++;
                          if (code === 'T') t++;
                          if (code === 'S') s++;
                          if (code === 'I') i++;
                          if (code === 'A') a++;
                        }
                        const cellCls = hol
                          ? 'bg-slate-100 text-slate-400'
                          : code === 'A'
                            ? 'bg-rose-50 text-rose-700 font-bold'
                            : code === 'T'
                              ? 'bg-amber-50 text-amber-800 font-semibold'
                              : code === 'S'
                                ? 'bg-[#E1F5FE] text-[#004aad] font-semibold'
                                : code === 'I'
                                  ? 'bg-indigo-50 text-indigo-700 font-semibold'
                                  : 'text-emerald-700';
                        return (
                          <td key={d} className={`p-1 border border-slate-200 text-center ${cellCls}`}>
                            {hol ? 'L' : code || '·'}
                          </td>
                        );
                      })}
                      <td className="p-1 border border-slate-200 text-center font-semibold">{h}</td>
                      <td className="p-1 border border-slate-200 text-center font-semibold text-amber-700">{t}</td>
                      <td className="p-1 border border-slate-200 text-center font-semibold text-[#004aad]">{s}</td>
                      <td className="p-1 border border-slate-200 text-center font-semibold text-indigo-700">{i}</td>
                      <td className="p-1 border border-slate-200 text-center font-semibold text-rose-700">{a}</td>
                      <td className="p-1.5 border border-slate-200 text-center font-bold">
                        {eff > 0 ? `${Math.round(((h + t) / eff) * 100)}%` : '0%'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-[11px] text-slate-500 mt-3">
              Keterangan: H = Hadir · T = Terlambat · S = Sakit · I = Izin · A = Alpha · L = Libur (Ahad / Kalender Akademik, dikecualikan dari pembagi persentase).
            </p>
          </div>
        )}

        {/* Date Range Report */}
        {tab === 'range' && (
          <div className="overflow-x-auto msq-scroll">
            {rangeView === 'detail' && rangeDays.length <= 31 ? (
              <table className="w-full text-[11px] border-collapse tabular-nums">
                <thead>
                  <tr className="bg-[#004aad] text-white">
                    <th className="p-2 border border-slate-300 text-left sticky left-0 bg-[#004aad] z-10 min-w-[160px]">
                      Nama Siswa
                    </th>
                    <th className="p-1.5 border border-slate-300">Kls</th>
                    {rangeDays.map((d) => {
                      const hol =
                        isSunday(d) || Boolean(getHolidayForDate(d, dataset.academicCalendar));
                      return (
                        <th
                          key={d}
                          title={
                            isSunday(d)
                              ? `Ahad (${formatDateId(d)})`
                              : getHolidayForDate(d, dataset.academicCalendar)?.title ||
                                formatDateId(d)
                          }
                          className={`p-1 border border-slate-300 min-w-[30px] whitespace-nowrap ${
                            hol ? 'bg-slate-600' : ''
                          }`}
                        >
                          {d.slice(8, 10)}/{d.slice(5, 7)}
                        </th>
                      );
                    })}
                    <th className="p-1.5 border border-slate-300">H</th>
                    <th className="p-1.5 border border-slate-300">T</th>
                    <th className="p-1.5 border border-slate-300">S</th>
                    <th className="p-1.5 border border-slate-300">I</th>
                    <th className="p-1.5 border border-slate-300">A</th>
                    <th className="p-1.5 border border-slate-300">%</th>
                  </tr>
                </thead>
                <tbody>
                  {reportStudents.map((stu) => {
                    let h = 0;
                    let t = 0;
                    let s = 0;
                    let i = 0;
                    let a = 0;
                    let eff = 0;
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50">
                        <td className="p-2 border border-slate-200 font-medium text-slate-900 sticky left-0 bg-white z-10">
                          {stu.fullName}
                        </td>
                        <td className="p-1 border border-slate-200 text-center text-slate-600">
                          {stu.classId}
                        </td>
                        {rangeDays.map((d) => {
                          const hol =
                            isSunday(d) || Boolean(getHolidayForDate(d, dataset.academicCalendar));
                          const code = rangeRecMap.get(`${d}_${stu.id}`);
                          if (!hol && code) {
                            eff++;
                            if (code === 'H') h++;
                            if (code === 'T') t++;
                            if (code === 'S') s++;
                            if (code === 'I') i++;
                            if (code === 'A') a++;
                          }
                          const cellCls = hol
                            ? 'bg-slate-100 text-slate-400'
                            : code === 'A'
                              ? 'bg-rose-50 text-rose-700 font-bold'
                              : code === 'T'
                                ? 'bg-amber-50 text-amber-800 font-semibold'
                                : code === 'S'
                                  ? 'bg-[#E1F5FE] text-[#004aad] font-semibold'
                                  : code === 'I'
                                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                                    : 'text-emerald-700';
                          return (
                            <td
                              key={d}
                              className={`p-1 border border-slate-200 text-center ${cellCls}`}
                            >
                              {hol ? 'L' : code || '·'}
                            </td>
                          );
                        })}
                        <td className="p-1 border border-slate-200 text-center font-semibold">{h}</td>
                        <td className="p-1 border border-slate-200 text-center font-semibold text-amber-700">{t}</td>
                        <td className="p-1 border border-slate-200 text-center font-semibold text-[#004aad]">{s}</td>
                        <td className="p-1 border border-slate-200 text-center font-semibold text-indigo-700">{i}</td>
                        <td className="p-1 border border-slate-200 text-center font-semibold text-rose-700">{a}</td>
                        <td className="p-1.5 border border-slate-200 text-center font-bold">
                          {eff > 0 ? `${Math.round(((h + t) / eff) * 100)}%` : '0%'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="bg-[#004aad] text-white">
                    <th className="p-2.5 border border-slate-300 text-center w-10">No</th>
                    <th className="p-2.5 border border-slate-300 text-left">NIS</th>
                    <th className="p-2.5 border border-slate-300 text-left min-w-[180px]">Nama Siswa</th>
                    <th className="p-2.5 border border-slate-300 text-center">Kelas</th>
                    <th className="p-2.5 border border-slate-300 text-center">Tercatat</th>
                    <th className="p-2.5 border border-slate-300 text-center">H</th>
                    <th className="p-2.5 border border-slate-300 text-center">T</th>
                    <th className="p-2.5 border border-slate-300 text-center">S</th>
                    <th className="p-2.5 border border-slate-300 text-center">I</th>
                    <th className="p-2.5 border border-slate-300 text-center">A</th>
                    <th className="p-2.5 border border-slate-300 text-center">% Hadir</th>
                  </tr>
                </thead>
                <tbody>
                  {reportStudents.map((stu, idx) => {
                    let h = 0;
                    let t = 0;
                    let s = 0;
                    let i = 0;
                    let a = 0;
                    let eff = 0;
                    rangeDays.forEach((d) => {
                      const hol =
                        isSunday(d) || Boolean(getHolidayForDate(d, dataset.academicCalendar));
                      if (hol) return;
                      const code = rangeRecMap.get(`${d}_${stu.id}`);
                      if (!code) return;
                      eff++;
                      if (code === 'H') h++;
                      if (code === 'T') t++;
                      if (code === 'S') s++;
                      if (code === 'I') i++;
                      if (code === 'A') a++;
                    });
                    const pct = eff > 0 ? Math.round(((h + t) / eff) * 100) : 0;
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50">
                        <td className="p-2 border border-slate-200 text-center text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="p-2 border border-slate-200 text-slate-600">{stu.nis}</td>
                        <td className="p-2 border border-slate-200 font-medium text-slate-900">
                          {stu.fullName}
                        </td>
                        <td className="p-2 border border-slate-200 text-center text-slate-600">
                          {stu.classId}
                        </td>
                        <td className="p-2 border border-slate-200 text-center text-slate-700">
                          {eff} hari
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-semibold text-emerald-700">
                          {h}
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-semibold text-amber-700">
                          {t}
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-semibold text-[#004aad]">
                          {s}
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-semibold text-indigo-700">
                          {i}
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-semibold text-rose-700">
                          {a}
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-bold text-slate-900">
                          {pct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            <p className="text-[11px] text-slate-500 mt-3">
              Menampilkan periode {formatDateId(normalizedRange.from)} s.d.{' '}
              {formatDateId(normalizedRange.to)} ({rangeDays.length} hari kalender). Hari Ahad dan
              libur kalender akademik otomatis dikecualikan dari perhitungan persentase kehadiran.
              {rangeDays.length > 31 && ' Untuk rentang > 31 hari, tabel detail tersedia di file Export Excel (maks. 93 hari).'}
            </p>
          </div>
        )}

        {/* Daily Report */}
        {tab === 'daily' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse tabular-nums">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="p-2.5 border border-slate-200 text-left">NIS</th>
                  <th className="p-2.5 border border-slate-200 text-left">Nama Siswa</th>
                  <th className="p-2.5 border border-slate-200 text-center">Kelas</th>
                  <th className="p-2.5 border border-slate-200 text-center">Status</th>
                  <th className="p-2.5 border border-slate-200 text-center">Jam</th>
                  <th className="p-2.5 border border-slate-200 text-left">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {reportStudents.map((stu) => {
                  const rec = dataset.attendanceRecords.find(
                    (r) => r.date === dailyDate && r.studentId === stu.id
                  );
                  return (
                    <tr key={stu.id}>
                      <td className="p-2.5 border border-slate-200">{stu.nis}</td>
                      <td className="p-2.5 border border-slate-200 font-medium text-slate-900">
                        {stu.fullName}
                      </td>
                      <td className="p-2.5 border border-slate-200 text-center">{stu.classId}</td>
                      <td className="p-2.5 border border-slate-200 text-center font-semibold">
                        {rec ? (
                          <span className={ATTENDANCE_META[rec.status].textClass}>
                            {ATTENDANCE_META[rec.status].label}
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum Diisi</span>
                        )}
                      </td>
                      <td className="p-2.5 border border-slate-200 text-center">
                        {rec?.checkInTime || '-'}
                      </td>
                      <td className="p-2.5 border border-slate-200 text-slate-600">
                        {rec?.note || '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Per-Student Report */}
        {tab === 'student' && activeStudent && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 tabular-nums">
              <div className="p-3 rounded-lg bg-[#E1F5FE] border border-sky-200">
                <div className="text-[11px] text-[#004aad]">Kehadiran</div>
                <div className="text-xl font-bold text-[#004aad]">{studentSummary.pct}%</div>
              </div>
              {(['H', 'T', 'S', 'I', 'A'] as const).map((k) => (
                <div key={k} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">{ATTENDANCE_META[k].label}</div>
                  <div className={`text-xl font-bold ${ATTENDANCE_META[k].textClass}`}>
                    {studentSummary[k]}
                  </div>
                </div>
              ))}
            </div>

            <div className="h-52 w-full no-print">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={studentChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="Jumlah" fill="#004aad" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Riwayat Kehadiran ({formatMonthLabel(monthKey)})
              </h3>
              <table className="w-full text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="p-2 border border-slate-200 text-left">Tanggal</th>
                    <th className="p-2 border border-slate-200 text-center">Status</th>
                    <th className="p-2 border border-slate-200 text-center">Jam</th>
                    <th className="p-2 border border-slate-200 text-left">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {studentHistory.map((r) => (
                    <tr key={r.id}>
                      <td className="p-2 border border-slate-200">{formatDateId(r.date)}</td>
                      <td className={`p-2 border border-slate-200 text-center font-semibold ${ATTENDANCE_META[r.status].textClass}`}>
                        {ATTENDANCE_META[r.status].label}
                      </td>
                      <td className="p-2 border border-slate-200 text-center">{r.checkInTime || '-'}</td>
                      <td className="p-2 border border-slate-200 text-slate-600">{r.note || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Catatan Pembinaan / Adab / Hafalan
              </h3>
              <div className="space-y-2">
                {dataset.behaviorNotes
                  .filter((n) => n.studentId === activeStudent.id)
                  .map((n) => (
                    <div key={n.id} className="p-3 rounded-lg border border-slate-200 text-xs">
                      <div className="text-slate-500 mb-0.5">
                        {formatDateId(n.date)} · {n.category} · {n.authorName}
                      </div>
                      <div className="text-slate-800">{n.content}</div>
                    </div>
                  ))}
                {dataset.behaviorNotes.filter((n) => n.studentId === activeStudent.id).length === 0 && (
                  <p className="text-xs text-slate-500">Belum ada catatan pembinaan untuk siswa ini.</p>
                )}
              </div>
            </div>
          </div>
        )}

        <PrintSignatures
          school={dataset.schoolProfile}
          classLabel={selectedClass === 'ALL' ? undefined : selectedClass}
          homeroomName={homeroom?.fullName}
          homeroomNip={homeroom?.nip}
        />
      </div>

      {/* Lock Month Modal */}
      {lockModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setLockModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900">
              {locked ? `Buka Kunci Periode ${formatMonthLabel(monthKey)}?` : `Kunci Rekap ${formatMonthLabel(monthKey)}?`}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {locked
                ? 'Membuka kunci mengizinkan wali kelas kembali mengubah absensi pada bulan ini. Catat alasan pembukaan kunci untuk arsip.'
                : 'Setelah dikunci, wali kelas tidak dapat mengubah absensi pada bulan ini sehingga angka cetak laporan tetap konsisten.'}
            </p>
            <input
              type="text"
              value={lockReason}
              onChange={(e) => setLockReason(e.target.value)}
              placeholder="Catatan / alasan (contoh: Revisi izin susulan)"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLockModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmLock()}
                className="px-4 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3]"
              >
                {locked ? 'Ya, Buka Kunci' : 'Ya, Kunci Periode'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
