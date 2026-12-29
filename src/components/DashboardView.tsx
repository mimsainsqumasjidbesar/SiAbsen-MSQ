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
import { ArrowRight, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ATTENDANCE_META,
  currentMonthKey,
  formatDateId,
  formatMonthLabel,
  getHolidayForDate,
  isSunday,
  todayIso,
} from '../lib/utils';
import { AvatarInitials } from './AvatarInitials';

export function DashboardView() {
  const {
    currentUser,
    dataset,
    visibleStudents,
    setActiveView,
    isMonthLocked,
  } = useApp();

  const monthKey = currentMonthKey();
  const today = todayIso();
  const monthLocked = isMonthLocked(monthKey);
  const [selectedChildId, setSelectedChildId] = useState<string>(
    visibleStudents[0]?.id || ''
  );

  const monthRecords = useMemo(() => {
    const allowedIds = new Set(visibleStudents.map((s) => s.id));
    return dataset.attendanceRecords.filter(
      (r) => r.monthKey === monthKey && allowedIds.has(r.studentId)
    );
  }, [dataset.attendanceRecords, monthKey, visibleStudents]);

  const effectiveMonthStats = useMemo(() => {
    let h = 0;
    let t = 0;
    let s = 0;
    let i = 0;
    let a = 0;
    monthRecords.forEach((r) => {
      if (isSunday(r.date) || getHolidayForDate(r.date, dataset.academicCalendar)) return;
      if (r.status === 'H') h++;
      if (r.status === 'T') t++;
      if (r.status === 'S') s++;
      if (r.status === 'I') i++;
      if (r.status === 'A') a++;
    });
    const total = h + t + s + i + a;
    const pct = total > 0 ? Math.round(((h + t) / total) * 100) : 0;
    return { h, t, s, i, a, total, pct };
  }, [dataset.academicCalendar, monthRecords]);

  const pendingLeaves = useMemo(() => {
    return dataset.leaveRequests.filter((r) => {
      if (r.status !== 'pending') return false;
      if (currentUser?.role === 'teacher') return r.classId === currentUser.assignedClassId;
      if (currentUser?.role === 'parent') return r.parentUid === currentUser.uid;
      return true;
    });
  }, [currentUser, dataset.leaveRequests]);

  const earlyWarnings = useMemo(() => {
    const counts = new Map<string, { a: number; t: number }>();
    monthRecords.forEach((r) => {
      if (isSunday(r.date) || getHolidayForDate(r.date, dataset.academicCalendar)) return;
      const prev = counts.get(r.studentId) || { a: 0, t: 0 };
      if (r.status === 'A') prev.a++;
      if (r.status === 'T') prev.t++;
      counts.set(r.studentId, prev);
    });
    return visibleStudents
      .map((stu) => ({
        student: stu,
        alpha: counts.get(stu.id)?.a || 0,
        late: counts.get(stu.id)?.t || 0,
      }))
      .filter(
        (item) =>
          item.alpha >= dataset.schoolProfile.earlyWarningAlphaThreshold ||
          item.late >= dataset.schoolProfile.earlyWarningLateThreshold
      );
  }, [dataset.academicCalendar, dataset.schoolProfile, monthRecords, visibleStudents]);

  const chartData = useMemo(() => {
    const byDate = new Map<string, { date: string; Hadir: number; Terlambat: number; TidakHadir: number }>();
    monthRecords.forEach((r) => {
      if (isSunday(r.date) || getHolidayForDate(r.date, dataset.academicCalendar)) return;
      const key = r.date;
      const cur = byDate.get(key) || {
        date: r.date.slice(8, 10),
        Hadir: 0,
        Terlambat: 0,
        TidakHadir: 0,
      };
      if (r.status === 'H') cur.Hadir++;
      else if (r.status === 'T') cur.Terlambat++;
      else cur.TidakHadir++;
      byDate.set(key, cur);
    });
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-10)
      .map(([, v]) => v);
  }, [dataset.academicCalendar, monthRecords]);

  if (!currentUser) return null;

  // Parent-specific calm dashboard
  if (currentUser.role === 'parent') {
    const activeChild =
      visibleStudents.find((s) => s.id === selectedChildId) || visibleStudents[0];
    const childRecords = dataset.attendanceRecords
      .filter((r) => r.studentId === activeChild?.id && r.monthKey === monthKey)
      .sort((a, b) => b.date.localeCompare(a.date));
    const childStats = { H: 0, T: 0, S: 0, I: 0, A: 0 };
    childRecords.forEach((r) => {
      childStats[r.status]++;
    });
    const total = childRecords.length;
    const pct = total > 0 ? Math.round(((childStats.H + childStats.T) / total) * 100) : 0;
    const childNotes = dataset.behaviorNotes
      .filter((n) => n.studentId === activeChild?.id)
      .slice(0, 4);

    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              Assalamu&apos;alaikum, {currentUser.displayName}
            </p>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">
              Pantauan Kehadiran Ananda
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('leaves')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#004aad] text-white text-sm font-semibold hover:bg-[#0056B3] transition-colors whitespace-nowrap"
          >
            Ajukan Izin / Sakit
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {visibleStudents.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {visibleStudents.map((child) => (
              <button
                key={child.id}
                type="button"
                onClick={() => setSelectedChildId(child.id)}
                className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                  activeChild?.id === child.id
                    ? 'bg-[#E1F5FE] border-[#004aad] text-[#004aad]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {child.fullName} · Kelas {child.classId}
              </button>
            ))}
          </div>
        )}

        {activeChild ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Kehadiran Efektif</div>
                <div className="text-2xl font-bold text-[#004aad] mt-1 tabular-nums">{pct}%</div>
                <div className="text-xs text-slate-500 mt-1">{formatMonthLabel(monthKey)}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Hadir / Terlambat</div>
                <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {childStats.H} / {childStats.T}
                </div>
                <div className="text-xs text-slate-500 mt-1">Hari tercatat</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Sakit / Izin</div>
                <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {childStats.S} / {childStats.I}
                </div>
                <div className="text-xs text-slate-500 mt-1">Dengan keterangan</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Alpha</div>
                <div
                  className={`text-2xl font-bold mt-1 tabular-nums ${
                    childStats.A > 0 ? 'text-rose-600' : 'text-slate-900'
                  }`}
                >
                  {childStats.A}
                </div>
                <div className="text-xs text-slate-500 mt-1">Tanpa keterangan</div>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Riwayat Terkini — {activeChild.fullName}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveView('reports')}
                    className="text-xs font-medium text-[#004aad] hover:underline"
                  >
                    Lihat Rekap
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {childRecords.slice(0, 8).map((rec) => {
                    const meta = ATTENDANCE_META[rec.status];
                    return (
                      <div key={rec.id} className="px-5 py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 tabular-nums">
                            {formatDateId(rec.date)}
                          </div>
                          {rec.note && (
                            <div className="text-xs text-slate-500 truncate mt-0.5">{rec.note}</div>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className={`text-xs font-semibold ${meta.textClass}`}>
                            {meta.label}
                          </div>
                          {rec.checkInTime && (
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {rec.checkInTime}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {childRecords.length === 0 && (
                    <div className="p-6 text-sm text-slate-500 text-center">
                      Belum ada catatan kehadiran untuk bulan ini.
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Catatan Adab & Hafalan
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveView('notes')}
                    className="text-xs font-medium text-[#004aad] hover:underline"
                  >
                    Semua
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {childNotes.map((n) => (
                    <div key={n.id} className="p-4">
                      <div className="text-xs text-slate-500 mb-1">
                        {formatDateId(n.date)} · {n.category} · {n.authorName}
                      </div>
                      <p className="text-sm text-slate-800 leading-relaxed">{n.content}</p>
                    </div>
                  ))}
                  {childNotes.length === 0 && (
                    <div className="p-6 text-sm text-slate-500 text-center">
                      Belum ada catatan pembinaan dari wali kelas.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
            Belum ada data siswa yang tertaut ke akun wali murid ini. Hubungi Admin madrasah.
          </div>
        )}
      </div>
    );
  }

  // Admin & Teacher Dashboard
  return (
    <div className="space-y-6">
      {/* Top greeting banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs text-slate-500">
            {dataset.schoolProfile.name} · {formatMonthLabel(monthKey)} ·{' '}
            {currentUser.role === 'admin' ? 'Seluruh Kelas' : `Kelas Binaan ${currentUser.assignedClassId}`}
            {monthLocked && ' · Periode Terkunci'}
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-0.5 truncate">
            Assalamu&apos;alaikum, {currentUser.displayName}
          </h2>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {monthLocked && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 mr-1">
              <Lock className="w-3.5 h-3.5" />
              Rekap Terkunci
            </span>
          )}
          <button
            type="button"
            onClick={() => setActiveView('attendance')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#004aad] text-white text-sm font-semibold hover:bg-[#0056B3] transition-colors whitespace-nowrap"
          >
            Input Absensi Cepat
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500">Siswa Aktif</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {visibleStudents.filter((s) => s.status === 'aktif').length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {currentUser.role === 'admin' ? 'Terdaftar di madrasah' : `Kelas ${currentUser.assignedClassId}`}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500">Kehadiran Efektif</div>
          <div className="text-2xl font-bold text-[#004aad] mt-1 tabular-nums">
            {effectiveMonthStats.pct}%
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            H:{effectiveMonthStats.h} · T:{effectiveMonthStats.t} · A:{effectiveMonthStats.a}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500">Izin Menunggu</div>
          <div
            className={`text-2xl font-bold mt-1 tabular-nums ${
              pendingLeaves.length > 0 ? 'text-[#FF8C00]' : 'text-slate-900'
            }`}
          >
            {pendingLeaves.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Perlu verifikasi wali kelas</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500">Peringatan Dini</div>
          <div
            className={`text-2xl font-bold mt-1 tabular-nums ${
              earlyWarnings.length > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {earlyWarnings.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Alpha ≥ {dataset.schoolProfile.earlyWarningAlphaThreshold} / Terlambat ≥ {dataset.schoolProfile.earlyWarningLateThreshold}
          </div>
        </div>
      </div>

      {/* Main split grid: Chart + Action Lists */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Tren Kehadiran 10 Hari Efektif Terakhir
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Hari libur kalender akademik otomatis dikecualikan.
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">{formatDateId(today)}</span>
          </div>
          <div className="h-64 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Hadir" stackId="a" fill="#004aad" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="Terlambat" stackId="a" fill="#FF8C00" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="TidakHadir" name="S / I / A" stackId="a" fill="#e11d48" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Belum ada data absensi pada bulan ini.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Early Warning Preview */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Peringatan Dini</h3>
              <button
                type="button"
                onClick={() => setActiveView('early-warning')}
                className="text-xs font-medium text-[#004aad] hover:underline"
              >
                Kelola Eskalasi
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {earlyWarnings.slice(0, 4).map((item) => (
                <div key={item.student.id} className="px-5 py-3 flex items-center gap-3">
                  <AvatarInitials name={item.student.fullName} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {item.student.fullName}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      Kelas {item.student.classId} · Alpha {item.alpha}× · Terlambat {item.late}×
                    </div>
                  </div>
                </div>
              ))}
              {earlyWarnings.length === 0 && (
                <div className="p-5 text-xs text-slate-500 text-center">
                  Tidak ada siswa yang melewati ambang batas bulan ini.
                </div>
              )}
            </div>
          </div>

          {/* Pending Leave Preview */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Antrean Izin Terbaru</h3>
              <button
                type="button"
                onClick={() => setActiveView('leaves')}
                className="text-xs font-medium text-[#004aad] hover:underline"
              >
                Buka Antrean
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {pendingLeaves.slice(0, 3).map((req) => (
                <div key={req.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {req.studentName || req.studentId}
                    </span>
                    <span className="text-xs font-semibold text-[#FF8C00] shrink-0">
                      {req.type === 'S' ? 'Sakit' : 'Izin'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Kelas {req.classId} · {formatDateId(req.startDate)}
                  </div>
                </div>
              ))}
              {pendingLeaves.length === 0 && (
                <div className="p-5 text-xs text-slate-500 text-center">
                  Semua pengajuan izin sudah diproses.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
