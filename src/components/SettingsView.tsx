import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CloudUpload,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AttendanceStatus } from '../types';
import { ATTENDANCE_META, DEFAULT_LOGO_PATH, compressImageFile } from '../lib/utils';
import { backupAllToGas, syncAttendanceToGas, testGasConnection } from '../lib/gasClient';
import gasScriptRaw from '../../gas/Code.gs?raw';

const ALL_STATUSES: AttendanceStatus[] = ['H', 'T', 'S', 'I', 'A'];

export function SettingsView() {
  const {
    dataset,
    mode,
    saveSchoolProfile,
    saveGasConfig,
    getEnrichedTeachersForGas,
    resetDemoData,
    seedDemoToFirestore,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'profile' | 'gas' | 'database'>('profile');
  const [profile, setProfile] = useState(dataset.schoolProfile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [gasUrl, setGasUrl] = useState(dataset.gasConfig.webAppUrl || '');
  const [gasToken, setGasToken] = useState(dataset.gasConfig.sharedToken || '');
  const [autoSendWa, setAutoSendWa] = useState<boolean>(dataset.gasConfig.autoSendWa !== false);
  const [autoSyncClass, setAutoSyncClass] = useState<boolean>(
    Boolean(dataset.gasConfig.autoSyncClass)
  );
  const [autoSendStatuses, setAutoSendStatuses] = useState<AttendanceStatus[]>(
    dataset.gasConfig.autoSendStatuses && dataset.gasConfig.autoSendStatuses.length > 0
      ? dataset.gasConfig.autoSendStatuses
      : ALL_STATUSES
  );
  const [showGasToken, setShowGasToken] = useState(false);
  const [gasBusy, setGasBusy] = useState(false);
  const [gasResult, setGasResult] = useState('');
  const [gasResultOk, setGasResultOk] = useState<boolean | null>(null);

  useEffect(() => {
    setProfile(dataset.schoolProfile);
  }, [dataset.schoolProfile]);

  useEffect(() => {
    setGasUrl(dataset.gasConfig.webAppUrl || '');
    setGasToken(dataset.gasConfig.sharedToken || '');
    setAutoSendWa(dataset.gasConfig.autoSendWa !== false);
    setAutoSyncClass(Boolean(dataset.gasConfig.autoSyncClass));
    if (dataset.gasConfig.autoSendStatuses && dataset.gasConfig.autoSendStatuses.length > 0) {
      setAutoSendStatuses(dataset.gasConfig.autoSendStatuses);
    }
  }, [dataset.gasConfig]);

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let dataUrl = await compressImageFile(file, 300, 0.78);
      if (dataUrl.length > 240000) {
        dataUrl = await compressImageFile(file, 200, 0.65);
      }
      setProfile((prev) => ({ ...prev, logoUrl: dataUrl }));
      notify('Logo madrasah berhasil dimuat. Klik Simpan Profil untuk menerapkan.', 'info');
    } catch {
      notify('Gagal memproses file logo.', 'error');
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await saveSchoolProfile(profile);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveGas = () => {
    saveGasConfig({
      webAppUrl: gasUrl.trim(),
      sharedToken: gasToken.trim(),
      autoSendWa,
      autoSyncClass,
      autoSendStatuses: autoSendStatuses.length > 0 ? autoSendStatuses : ALL_STATUSES,
      lastSyncAt: dataset.gasConfig.lastSyncAt,
      lastSyncStatus: dataset.gasConfig.lastSyncStatus,
    });
    notify('Konfigurasi Google Spreadsheet disimpan & otomatis dibagikan ke seluruh akun guru.');
  };

  const toggleAutoStatus = (st: AttendanceStatus) => {
    setAutoSendStatuses((prev) =>
      prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
    );
  };

  const handleTestGas = async () => {
    handleSaveGas();
    setGasBusy(true);
    setGasResult('');
    setGasResultOk(null);
    const res = await testGasConnection({ webAppUrl: gasUrl, sharedToken: gasToken });
    setGasBusy(false);
    setGasResultOk(res.ok);
    setGasResult(res.ok ? res.message || 'Koneksi berhasil.' : res.error || 'Koneksi gagal.');
    notify(res.ok ? 'Koneksi GAS aktif.' : res.error || 'Gagal terhubung ke GAS.', res.ok ? 'success' : 'error');
  };

  const handleSyncAttendance = async () => {
    handleSaveGas();
    setGasBusy(true);
    setGasResultOk(null);
    const res = await syncAttendanceToGas(
      { webAppUrl: gasUrl, sharedToken: gasToken },
      dataset.attendanceRecords,
      dataset.students
    );
    setGasBusy(false);
    setGasResultOk(res.ok);
    if (res.ok) {
      saveGasConfig({
        webAppUrl: gasUrl.trim(),
        sharedToken: gasToken.trim(),
        autoSendWa,
        autoSyncClass,
        autoSendStatuses: autoSendStatuses.length > 0 ? autoSendStatuses : ALL_STATUSES,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: `Tersinkron ${res.synced ?? 0} baris absensi.`,
      });
      setGasResult(`Berhasil sinkronisasi ${res.synced ?? 0} baris absensi ke Google Sheets.`);
      notify('Rekap absensi berhasil dikirim ke Google Sheets.');
    } else {
      setGasResult(res.error || 'Sinkronisasi gagal.');
      notify(res.error || 'Sinkronisasi gagal.', 'error');
    }
  };

  const handleBackupMaster = async () => {
    handleSaveGas();
    setGasBusy(true);
    setGasResultOk(null);
    const enrichedTeachers = getEnrichedTeachersForGas();
    const res = await backupAllToGas(
      { webAppUrl: gasUrl, sharedToken: gasToken },
      dataset.students,
      enrichedTeachers
    );
    setGasBusy(false);
    setGasResultOk(res.ok);
    if (res.ok) {
      const msg = `Backup selesai: ${res.students} siswa & ${res.teachers} guru (termasuk akun login) digabungkan ke Spreadsheet.`;
      saveGasConfig({
        webAppUrl: gasUrl.trim(),
        sharedToken: gasToken.trim(),
        autoSendWa,
        autoSyncClass,
        autoSendStatuses: autoSendStatuses.length > 0 ? autoSendStatuses : ALL_STATUSES,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: msg,
      });
      setGasResult(msg);
      notify('Seluruh data siswa & akun guru berhasil disinkronkan ke Spreadsheet.');
    } else {
      setGasResult(res.error || 'Backup gagal.');
      notify(res.error || 'Backup gagal.', 'error');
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

  const handleCopyGas = async () => {
    try {
      await navigator.clipboard.writeText(gasScriptRaw);
      notify('Kode Google Apps Script (Code.gs) disalin.');
    } catch {
      notify('Gagal menyalin otomatis. Gunakan tombol Unduh Code.gs.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-semibold ${
            tab === 'profile' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
          }`}
        >
          Profil & Kop Madrasah
        </button>
        <button
          type="button"
          onClick={() => setTab('gas')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-semibold ${
            tab === 'gas' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
          }`}
        >
          Google Apps Script (Sheets & WA)
        </button>
        <button
          type="button"
          onClick={() => setTab('database')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-semibold ${
            tab === 'database' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
          }`}
        >
          Database & Seed Data
        </button>
      </div>

      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-5 border-b border-slate-100">
            <img
              src={profile.logoUrl || DEFAULT_LOGO_PATH}
              alt="Logo Madrasah"
              referrerPolicy="no-referrer"
              className="w-20 h-20 object-contain rounded-xl border border-slate-200 bg-white p-2 shrink-0"
            />
            <div className="space-y-2 flex-1">
              <div className="text-sm font-semibold text-slate-900">Logo Madrasah</div>
              <p className="text-xs text-slate-500">
                Digunakan pada header aplikasi, kartu absen QR, dan kop cetak laporan resmi.
              </p>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#004aad] text-[#004aad] text-xs font-semibold hover:bg-[#E1F5FE] cursor-pointer">
                  <CloudUpload className="w-3.5 h-3.5" />
                  Upload Logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleLogoUpload(e)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setProfile((prev) => ({ ...prev, logoUrl: DEFAULT_LOGO_PATH }))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"
                >
                  Pakai Logo Default
                </button>
              </div>
              <input
                type="text"
                value={profile.logoUrl}
                onChange={(e) => setProfile({ ...profile, logoUrl: e.target.value })}
                placeholder="Atau tempel URL logo madrasah"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Nama Madrasah</label>
              <input
                required
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tahun Ajaran Aktif</label>
              <input
                required
                value={profile.academicYear}
                onChange={(e) => setProfile({ ...profile, academicYear: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">NSM</label>
              <input
                value={profile.nsm}
                onChange={(e) => setProfile({ ...profile, nsm: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">NPSN</label>
              <input
                value={profile.npsn}
                onChange={(e) => setProfile({ ...profile, npsn: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Semester</label>
              <select
                value={profile.semester}
                onChange={(e) =>
                  setProfile({ ...profile, semester: e.target.value as 'Ganjil' | 'Genap' })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block font-medium text-slate-700 mb-1">Alamat Lengkap</label>
              <input
                value={profile.address}
                onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Telepon / WA Resmi</label>
              <input
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Email Resmi</label>
              <input
                type="email"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Kepala Madrasah</label>
              <input
                required
                value={profile.principalName}
                onChange={(e) => setProfile({ ...profile, principalName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">NIP / NBM Kepala Madrasah</label>
              <input
                value={profile.principalNip}
                onChange={(e) => setProfile({ ...profile, principalNip: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Batas Jam Terlambat (WIB)</label>
              <input
                type="time"
                value={profile.lateCutoffTime}
                onChange={(e) => setProfile({ ...profile, lateCutoffTime: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Ambang Early Warning Alpha (kali/bulan)
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={profile.earlyWarningAlphaThreshold}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    earlyWarningAlphaThreshold: Number(e.target.value) || 3,
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Ambang Early Warning Terlambat (kali/bulan)
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={profile.earlyWarningLateThreshold}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    earlyWarningLateThreshold: Number(e.target.value) || 3,
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#004aad] text-white text-sm font-semibold hover:bg-[#0056B3] disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {savingProfile ? 'Menyimpan...' : 'Simpan Profil Madrasah'}
            </button>
          </div>
        </form>
      )}

      {tab === 'gas' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Endpoint Google Apps Script
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Menghubungkan SiAbsen MSQ ke Google Sheets (backup & rekap) serta trigger notifikasi WhatsApp otomatis (Fonnte/Wablas/Cloud API).
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Web App URL (VITE_GAS_WEBAPP_URL)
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
                  Shared Token (sama persis dengan Script Property <code className="font-mono text-[#004aad]">SHARED_TOKEN</code>)
                </label>
                <div className="relative">
                  <input
                    type={showGasToken ? 'text' : 'password'}
                    value={gasToken}
                    onChange={(e) => setGasToken(e.target.value)}
                    placeholder="Token rahasia sesuai Script Properties"
                    className="w-full pl-3 pr-9 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGasToken((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    title={showGasToken ? 'Sembunyikan token' : 'Tampilkan token'}
                  >
                    {showGasToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Pastikan di Google Apps Script → <strong>Project Settings → Script Properties</strong> nama propertinya tepat{' '}
              <code className="px-1 py-0.5 rounded bg-slate-100 text-slate-800 font-mono">SHARED_TOKEN</code> (bukan{' '}
              <code className="px-1 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">VITE_GAS_SHARED_TOKEN</code>) dengan nilai yang sama persis tanpa spasi tambahan.
            </p>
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
                    Sinkron otomatis absensi semua akun guru ke Spreadsheet ini
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Konfigurasi ini otomatis dibagikan ke seluruh akun guru. Setiap kali guru menyimpan presensi atau scan QR, data kelasnya langsung digabungkan ke tab <code className="font-mono">Rekap_Absensi</code> dalam file Spreadsheet ini.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer pt-2 border-t border-slate-200">
                <input
                  type="checkbox"
                  checked={autoSendWa}
                  onChange={(e) => setAutoSendWa(e.target.checked)}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-semibold text-slate-900">
                    Kirim absen otomatis ke WhatsApp wali murid
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Saat guru menyimpan presensi kelas atau siswa melakukan scan barcode/QR, pesan otomatis dikirim ke nomor WA wali yang valid (memerlukan <code className="font-mono">WA_GATEWAY_URL</code> &amp; <code className="font-mono">WA_GATEWAY_TOKEN</code> di Script Properties Apps Script).
                  </div>
                </div>
              </label>
              {autoSendWa && (
                <div className="flex flex-wrap items-center gap-3 pl-6">
                  <span className="text-[11px] font-medium text-slate-600">Status yang dikirim:</span>
                  {ALL_STATUSES.map((st) => (
                    <label key={st} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoSendStatuses.includes(st)}
                        onChange={() => toggleAutoStatus(st)}
                      />
                      <span className="text-[11px] font-medium text-slate-800">
                        {ATTENDANCE_META[st].label}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleSaveGas}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Simpan Konfigurasi
              </button>
              <button
                type="button"
                disabled={gasBusy}
                onClick={() => void handleTestGas()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#004aad] text-[#004aad] text-xs font-semibold hover:bg-[#E1F5FE]"
              >
                <Send className="w-3.5 h-3.5" />
                Uji Koneksi
              </button>
              <button
                type="button"
                disabled={gasBusy}
                onClick={() => void handleSyncAttendance()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${gasBusy ? 'animate-spin' : ''}`} />
                Sinkron Rekap Absensi
              </button>
              <button
                type="button"
                disabled={gasBusy}
                onClick={() => void handleBackupMaster()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <Database className="w-3.5 h-3.5" />
                Backup Siswa & Guru
              </button>
            </div>
            {gasResult && (
              <div
                className={`p-3 rounded-lg border text-xs ${
                  gasResultOk === false
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-[#E1F5FE] border-sky-200 text-[#004aad]'
                }`}
              >
                {gasResult}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Kode Google Apps Script (gas/Code.gs)
              </h3>
              <div className="flex gap-2">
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
            <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-96 leading-relaxed">
              {gasScriptRaw}
            </pre>
          </div>
        </div>
      )}

      {tab === 'database' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Mode Penyimpanan & Seed Data
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Saat ini aplikasi berjalan dalam mode{' '}
              <span className="font-semibold text-[#004aad]">
                {mode === 'demo' ? 'Demo (localStorage)' : 'Firebase Cloud Firestore'}
              </span>
              .
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="text-sm font-semibold text-slate-900">Reset Data Demo</div>
              <p className="text-xs text-slate-600">
                Kembalikan seluruh data simulasi (siswa, guru, absensi, izin, kalender) ke set awal.
              </p>
              <button
                type="button"
                onClick={resetDemoData}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Data Demo
              </button>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="text-sm font-semibold text-slate-900">
                Seed Data Awal ke Cloud Firestore
              </div>
              <p className="text-xs text-slate-600">
                Kirim profil madrasah dan contoh data awal (siswa, guru, kalender) ke database Firestore yang sudah terhubung. Hanya dijalankan saat tombol ini diklik.
              </p>
              <button
                type="button"
                onClick={() => void seedDemoToFirestore()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3]"
              >
                <Database className="w-3.5 h-3.5" />
                Kirim Seed ke Firestore
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
