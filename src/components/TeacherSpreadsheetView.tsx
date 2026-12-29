import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  RefreshCw,
  Save,
  Send,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AttendanceStatus } from '../types';
import {
  ATTENDANCE_META,
  currentMonthKey,
  formatMonthLabel,
} from '../lib/utils';
import { backupAllToGas, syncAttendanceToGas, testGasConnection } from '../lib/gasClient';
import gasScriptRaw from '../../gas/Code.gs?raw';

const ALL_STATUSES: AttendanceStatus[] = ['H', 'T', 'S', 'I', 'A'];

export function TeacherSpreadsheetView() {
  const {
    currentUser,
    dataset,
    getTeacherGasConfig,
    getEffectiveGasConfig,
    saveTeacherGasConfig,
    notify,
  } = useApp();

  const uid = currentUser?.uid || '';
  const classId = currentUser?.assignedClassId || '';
  const storedOwn = getTeacherGasConfig(uid);
  const sharedCfg = dataset.gasConfig;
  const effectiveCfg = getEffectiveGasConfig(uid);

  const hasCustomSaved = Boolean(storedOwn.webAppUrl?.trim() && storedOwn.sharedToken?.trim());
  const hasSharedSaved = Boolean(sharedCfg.webAppUrl?.trim() && sharedCfg.sharedToken?.trim());

  const [useCustom, setUseCustom] = useState(hasCustomSaved);
  const [gasUrl, setGasUrl] = useState(storedOwn.webAppUrl || '');
  const [gasToken, setGasToken] = useState(storedOwn.sharedToken || '');
  const [autoSyncClass, setAutoSyncClass] = useState(
    Boolean(storedOwn.autoSyncClass ?? sharedCfg.autoSyncClass)
  );
  const [autoSendWa, setAutoSendWa] = useState(
    (storedOwn.autoSendWa ?? sharedCfg.autoSendWa) !== false
  );
  const [autoSendStatuses, setAutoSendStatuses] = useState<AttendanceStatus[]>(
    effectiveCfg.autoSendStatuses && effectiveCfg.autoSendStatuses.length > 0
      ? effectiveCfg.autoSendStatuses
      : ALL_STATUSES
  );
  const [syncScope, setSyncScope] = useState<'all' | 'month'>('month');
  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [showToken, setShowToken] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resultMsg, setResultMsg] = useState('');
  const [resultOk, setResultOk] = useState<boolean | null>(null);

  useEffect(() => {
    const customExists = Boolean(storedOwn.webAppUrl?.trim() && storedOwn.sharedToken?.trim());
    setUseCustom(customExists);
    setGasUrl(storedOwn.webAppUrl || '');
    setGasToken(storedOwn.sharedToken || '');
    setAutoSyncClass(Boolean(storedOwn.autoSyncClass ?? sharedCfg.autoSyncClass));
    setAutoSendWa((storedOwn.autoSendWa ?? sharedCfg.autoSendWa) !== false);
    if (effectiveCfg.autoSendStatuses && effectiveCfg.autoSendStatuses.length > 0) {
      setAutoSendStatuses(effectiveCfg.autoSendStatuses);
    }
  }, [
    uid,
    storedOwn.webAppUrl,
    storedOwn.sharedToken,
    storedOwn.autoSyncClass,
    storedOwn.autoSendWa,
    sharedCfg.autoSyncClass,
    sharedCfg.autoSendWa,
    effectiveCfg.autoSendStatuses,
  ]);

  const classStudents = useMemo(
    () => dataset.students.filter((s) => (classId ? s.classId === classId : true)),
    [classId, dataset.students]
  );

  const classAttendance = useMemo(
    () =>
      dataset.attendanceRecords.filter((r) => {
        if (classId && r.classId !== classId) return false;
        if (syncScope === 'month' && r.monthKey !== monthKey) return false;
        return true;
      }),
    [classId, dataset.attendanceRecords, monthKey, syncScope]
  );

  const ownTeacherRecord = useMemo(() => {
    if (!currentUser) return [];
    const byClass = dataset.teachers.find(
      (t) =>
        (classId && t.assignedClassId === classId) ||
        t.fullName.trim().toLowerCase() === currentUser.displayName.trim().toLowerCase()
    );
    if (byClass) return [{ ...byClass, email: currentUser.email }];
    return [
      {
        id: `tch-acc-${currentUser.uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110)}`,
        fullName: currentUser.displayName,
        email: currentUser.email,
        phone: currentUser.phone || '',
        position: 'Wali Kelas',
        assignedClassId: classId || undefined,
        active: currentUser.active,
        updatedAt: new Date().toISOString(),
      },
    ];
  }, [classId, currentUser, dataset.teachers]);

  if (!currentUser) return null;

  const targetConfig = useCustom
    ? {
        webAppUrl: gasUrl.trim(),
        sharedToken: gasToken.trim(),
      }
    : {
        webAppUrl: sharedCfg.webAppUrl.trim(),
        sharedToken: sharedCfg.sharedToken.trim(),
      };

  const isConnected = Boolean(targetConfig.webAppUrl && targetConfig.sharedToken);
  const lastSyncAt = storedOwn.lastSyncAt || sharedCfg.lastSyncAt;
  const lastSyncStatus = storedOwn.lastSyncStatus || sharedCfg.lastSyncStatus;

  const persistPreferences = async (extra?: { lastSyncAt?: string; lastSyncStatus?: string }) => {
    return saveTeacherGasConfig(uid, {
      classId,
      webAppUrl: useCustom ? gasUrl.trim() : '',
      sharedToken: useCustom ? gasToken.trim() : '',
      autoSyncClass,
      autoSendWa,
      autoSendStatuses: autoSendStatuses.length > 0 ? autoSendStatuses : ALL_STATUSES,
      ...(extra?.lastSyncAt ? { lastSyncAt: extra.lastSyncAt } : {}),
      ...(extra?.lastSyncStatus ? { lastSyncStatus: extra.lastSyncStatus } : {}),
    });
  };

  const handleSave = async () => {
    setBusy(true);
    const res = await persistPreferences();
    setBusy(false);
    if (res.ok) {
      notify(
        useCustom
          ? 'Pengaturan Spreadsheet pribadi berhasil disimpan.'
          : 'Tersambung ke Spreadsheet Madrasah bersama.'
      );
    }
  };

  const handleTest = async () => {
    setBusy(true);
    setResultMsg('');
    setResultOk(null);
    await persistPreferences();
    const res = await testGasConnection(targetConfig);
    setBusy(false);
    setResultOk(res.ok);
    setResultMsg(
      res.ok
        ? `${res.message || 'Koneksi berhasil.'}${res.spreadsheetName ? ` (File: ${res.spreadsheetName})` : ''}`
        : res.error || 'Koneksi gagal.'
    );
    notify(
      res.ok ? 'Koneksi Spreadsheet aktif.' : res.error || 'Gagal terhubung.',
      res.ok ? 'success' : 'error'
    );
  };

  const handleSyncAttendance = async () => {
    setBusy(true);
    setResultMsg('');
    setResultOk(null);
    await persistPreferences();
    const res = await syncAttendanceToGas(
      targetConfig,
      classAttendance,
      dataset.students,
      'merge'
    );
    setBusy(false);
    setResultOk(res.ok);
    if (res.ok) {
      const stamp = new Date().toISOString();
      const labelScope = syncScope === 'month' ? formatMonthLabel(monthKey) : 'semua bulan';
      const statusText = `Tersinkron ${res.synced ?? classAttendance.length} baris kelas ${classId || '-'} (${labelScope}).`;
      await persistPreferences({ lastSyncAt: stamp, lastSyncStatus: statusText });
      setResultMsg(statusText);
      notify(`Rekap absensi kelas ${classId || ''} berhasil digabungkan ke Spreadsheet.`);
    } else {
      setResultMsg(res.error || 'Sinkronisasi gagal.');
      notify(res.error || 'Sinkronisasi gagal.', 'error');
    }
  };

  const handleBackupClassAndTeacher = async () => {
    setBusy(true);
    setResultMsg('');
    setResultOk(null);
    await persistPreferences();
    const res = await backupAllToGas(targetConfig, classStudents, ownTeacherRecord, 'merge');
    setBusy(false);
    setResultOk(res.ok);
    if (res.ok) {
      const stamp = new Date().toISOString();
      const statusText = `Data guru & ${res.students ?? classStudents.length} siswa kelas ${classId || '-'} digabungkan ke Spreadsheet.`;
      await persistPreferences({ lastSyncAt: stamp, lastSyncStatus: statusText });
      setResultMsg(statusText);
      notify(`Data guru & siswa kelas ${classId || ''} berhasil disinkronkan.`);
    } else {
      setResultMsg(res.error || 'Backup gagal.');
      notify(res.error || 'Backup gagal.', 'error');
    }
  };

  const toggleStatus = (st: AttendanceStatus) => {
    setAutoSendStatuses((prev) =>
      prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
    );
  };

  const handleCopyGas = async () => {
    try {
      await navigator.clipboard.writeText(gasScriptRaw);
      notify('Kode Google Apps Script (v2.5) disalin.');
    } catch {
      notify('Gagal menyalin otomatis. Gunakan tombol Unduh Code.gs.', 'error');
    }
  };

  const handleDownloadGas = () => {
    const blob = new Blob([gasScriptRaw], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header Summary Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#E1F5FE] text-[#004aad] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Sinkronisasi Spreadsheet — Kelas {classId || '-'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seluruh data guru, siswa, dan absensi kelas <strong>{currentUser.displayName}</strong> digabungkan aman (<em>merge</em>) ke dalam satu Google Spreadsheet utama madrasah tanpa menimpa data kelas guru lain.
            </p>
          </div>
        </div>
        <div className="text-xs text-right shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 font-semibold ${
              isConnected ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {!isConnected
              ? 'Spreadsheet Madrasah Belum Diatur'
              : useCustom
                ? 'Spreadsheet Khusus'
                : 'Terhubung ke Spreadsheet Madrasah'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {lastSyncAt
              ? `Terakhir: ${new Date(lastSyncAt).toLocaleString('id-ID', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}`
              : 'Belum pernah sinkron'}
          </div>
        </div>
      </div>

      {/* Quick Class Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Siswa Kelas {classId || '-'}</div>
          <div className="text-2xl font-bold text-[#004aad] mt-1 tabular-nums">
            {classStudents.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Baris Absensi Siap Kirim</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {classAttendance.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 sm:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Status Sinkron Terakhir</div>
          <div className="text-xs font-medium text-slate-700 mt-1.5 leading-snug">
            {lastSyncStatus || 'Belum ada riwayat sinkronisasi.'}
          </div>
        </div>
      </div>

      {/* Main Sync Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        {!useCustom && !hasSharedSaved && (
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
            Admin belum menyimpan URL &amp; Token Spreadsheet utama di menu{' '}
            <strong>Pengaturan → Integrasi GAS</strong>. Setelah Admin menyimpannya sekali, seluruh
            akun guru langsung terhubung otomatis tanpa perlu mengatur ulang.
          </div>
        )}

        {!useCustom && hasSharedSaved && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-3">
            <span>
              Otomatis menggunakan <strong>Spreadsheet Madrasah</strong> yang sudah disimpan Admin.
              Anda tidak perlu memasukkan URL atau token lagi.
            </span>
          </div>
        )}

        {/* Scope selector */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-medium text-slate-700">Cakupan Sinkron Absensi:</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              checked={syncScope === 'month'}
              onChange={() => setSyncScope('month')}
            />
            <span>Bulan terpilih</span>
          </label>
          <input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            disabled={syncScope !== 'month'}
            className="px-2.5 py-1 border border-slate-300 rounded-lg text-xs disabled:opacity-50"
          />
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              checked={syncScope === 'all'}
              onChange={() => setSyncScope('all')}
            />
            <span>Semua riwayat kelas {classId || ''}</span>
          </label>
        </div>

        {/* Automation Options */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSyncClass}
              onChange={(e) => setAutoSyncClass(e.target.checked)}
              className="mt-0.5"
            />
            <div>
              <div className="font-semibold text-slate-900">
                Sinkron otomatis ke Spreadsheet saat menyimpan absensi / scan QR
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Setiap presensi kelas {classId || ''} yang disimpan langsung digabungkan ke tab{' '}
                <code className="font-mono">Rekap_Absensi</code> pada Spreadsheet madrasah.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSendWa}
              onChange={(e) => setAutoSendWa(e.target.checked)}
              className="mt-0.5"
            />
            <div>
              <div className="font-semibold text-slate-900">
                Kirim notifikasi WhatsApp otomatis ke wali murid
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Menggunakan gateway WhatsApp pada Apps Script Spreadsheet madrasah.
              </div>
            </div>
          </label>

          {autoSendWa && (
            <div className="flex flex-wrap items-center gap-3 pl-6">
              <span className="text-[11px] font-medium text-slate-600">Status dikirim:</span>
              {ALL_STATUSES.map((st) => (
                <label key={st} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSendStatuses.includes(st)}
                    onChange={() => toggleStatus(st)}
                  />
                  <span className="text-[11px] font-medium text-slate-800">
                    {ATTENDANCE_META[st].label}
                  </span>
                </label>
              ))}
            </div>
          )}

          <label className="flex items-center gap-2 pt-2 border-t border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={useCustom}
              onChange={(e) => setUseCustom(e.target.checked)}
            />
            <span className="text-[11px] font-medium text-slate-600">
              Gunakan Spreadsheet terpisah untuk akun ini (opsional)
            </span>
          </label>
        </div>

        {useCustom && (
          <div className="grid sm:grid-cols-2 gap-4 text-xs pt-1">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                URL Web App Khusus (<code className="font-mono">/exec</code>)
              </label>
              <input
                value={gasUrl}
                onChange={(e) => setGasUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Shared Token Khusus (<code className="font-mono text-[#004aad]">SHARED_TOKEN</code>)
              </label>
              <div className="relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={gasToken}
                  onChange={(e) => setGasToken(e.target.value)}
                  placeholder="Sama persis dengan Script Property SHARED_TOKEN"
                  className="w-full pl-3 pr-9 py-2 border border-slate-300 rounded-lg font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  title={showToken ? 'Sembunyikan token' : 'Tampilkan token'}
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Preferensi
          </button>
          <button
            type="button"
            disabled={busy || !isConnected}
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#004aad] text-[#004aad] text-xs font-semibold hover:bg-[#E1F5FE] disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            Uji Koneksi
          </button>
          <button
            type="button"
            disabled={busy || !isConnected}
            onClick={() => void handleSyncAttendance()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            Sinkron Rekap Kelas
          </button>
          <button
            type="button"
            disabled={busy || !isConnected}
            onClick={() => void handleBackupClassAndTeacher()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
          >
            <Database className="w-3.5 h-3.5" />
            Sinkron Data Guru &amp; Siswa Kelas
          </button>
        </div>

        {resultMsg && (
          <div
            className={`p-3 rounded-lg border text-xs ${
              resultOk === false
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-[#E1F5FE] border-sky-200 text-[#004aad]'
            }`}
          >
            {resultMsg}
          </div>
        )}
      </div>

      {/* Script Setup Helper (collapsed by default since shared sheet is primary) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Kode Google Apps Script (v2.5 — Mendukung Merge &amp; Email Login Guru)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Dikelola oleh Admin di Spreadsheet utama madrasah. Guru hanya perlu memperbarui kode ini jika memakai Spreadsheet pribadi terpisah.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowScript((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {showScript ? 'Sembunyikan Kode' : 'Lihat Kode'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyGas()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Copy className="w-3.5 h-3.5" />
              Salin Kode
            </button>
            <button
              type="button"
              onClick={handleDownloadGas}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3]"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Code.gs
            </button>
          </div>
        </div>
        {showScript && (
          <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-80 leading-relaxed">
            {gasScriptRaw}
          </pre>
        )}
      </div>
    </div>
  );
}
