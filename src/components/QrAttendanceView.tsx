import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, CheckCircle2, Printer, QrCode, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_LOGO_PATH,
  currentHHmm,
  isTimeLate,
  todayIso,
} from '../lib/utils';

export function QrAttendanceView() {
  const {
    currentUser,
    dataset,
    visibleStudents,
    availableClasses,
    saveSingleAttendance,
    notify,
  } = useApp();
  const [tab, setTab] = useState<'scan' | 'cards'>('scan');
  const [classFilter, setClassFilter] = useState<string>(availableClasses[0] || '1A');
  const [manualToken, setManualToken] = useState('');
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const [recentScans, setRecentScans] = useState<
    { id: string; name: string; classId: string; time: string; status: 'H' | 'T' }[]
  >([]);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastTokenRef = useRef<{ token: string; ts: number }>({ token: '', ts: 0 });

  const cardStudents = useMemo(
    () =>
      visibleStudents
        .filter((s) => (classFilter === 'ALL' ? true : s.classId === classFilter))
        .filter((s) => s.status === 'aktif'),
    [classFilter, visibleStudents]
  );

  // Generate real QR code data URLs when viewing Cards tab
  useEffect(() => {
    if (tab !== 'cards') return;
    let cancelled = false;
    const generateAll = async () => {
      const next: Record<string, string> = {};
      for (const s of cardStudents) {
        try {
          next[s.id] = await QRCode.toDataURL(s.qrToken, {
            width: 220,
            margin: 1,
            color: { dark: '#004aad', light: '#ffffff' },
          });
        } catch {
          // ignore
        }
      }
      if (!cancelled) setQrImages(next);
    };
    void generateAll();
    return () => {
      cancelled = true;
    };
  }, [cardStudents, tab]);

  const handleCheckInToken = async (rawToken: string) => {
    const token = rawToken.trim();
    if (!token || !currentUser) return;
    const nowMs = Date.now();
    if (lastTokenRef.current.token === token && nowMs - lastTokenRef.current.ts < 3500) {
      return;
    }
    lastTokenRef.current = { token, ts: nowMs };

    const student = visibleStudents.find(
      (s) => s.qrToken.toLowerCase() === token.toLowerCase() || s.nis === token
    );
    if (!student) {
      notify(`Kode QR / NIS "${token}" tidak ditemukan pada daftar kelas Anda.`, 'error');
      return;
    }

    const time = currentHHmm();
    const date = todayIso();
    const monthKey = date.slice(0, 7);
    const late = isTimeLate(time, dataset.schoolProfile.lateCutoffTime);
    const status: 'H' | 'T' = late ? 'T' : 'H';

    const res = await saveSingleAttendance({
      id: `${date}_${student.id}`,
      date,
      monthKey,
      studentId: student.id,
      classId: student.classId,
      status,
      checkInTime: time,
      note: late ? `Scan QR terlambat (${time})` : `Scan QR tepat waktu (${time})`,
      source: 'qr',
      recordedBy: currentUser.uid,
      recordedByName: currentUser.displayName,
      updatedAt: new Date().toISOString(),
    });

    if (res.ok) {
      setRecentScans((prev) => [
        { id: `${Date.now()}`, name: student.fullName, classId: student.classId, time, status },
        ...prev.slice(0, 9),
      ]);
    }
  };

  const stopScanner = async () => {
    try {
      if (scannerRef.current && scannerRef.current.isScanning) {
        await scannerRef.current.stop();
      }
      scannerRef.current?.clear();
    } catch {
      // ignore cleanup error
    }
    scannerRef.current = null;
    setScannerActive(false);
  };

  const startScanner = async () => {
    setScannerError('');
    try {
      const instance = new Html5Qrcode('msq-qr-reader');
      scannerRef.current = instance;
      setScannerActive(true);
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void handleCheckInToken(decodedText);
        },
        () => {
          // ignore frame read misses
        }
      );
    } catch (err) {
      setScannerActive(false);
      setScannerError(
        err instanceof Error
          ? `Kamera tidak dapat diakses (${err.message}). Gunakan input token manual di bawah.`
          : 'Kamera tidak tersedia pada perangkat ini.'
      );
    }
  };

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, []);

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await handleCheckInToken(manualToken);
    setManualToken('');
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('scan')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors ${
              tab === 'scan' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
            }`}
          >
            Pemindai Check-in QR
          </button>
          <button
            type="button"
            onClick={() => {
              void stopScanner();
              setTab('cards');
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors ${
              tab === 'cards' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
            }`}
          >
            Cetak Kartu Absen QR
          </button>
        </div>

        {tab === 'cards' && (
          <div className="flex items-center gap-2.5">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {currentUser?.role === 'admin' && <option value="ALL">Semua Kelas</option>}
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3]"
            >
              <Printer className="w-4 h-4" />
              Cetak Kartu QR
            </button>
          </div>
        )}
      </div>

      {tab === 'scan' ? (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Scanner Kamera QR</h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Batas tepat waktu: {dataset.schoolProfile.lateCutoffTime} WIB · Lewat jam tersebut otomatis tercatat Terlambat (T).
                </p>
              </div>
              {scannerActive ? (
                <button
                  type="button"
                  onClick={() => void stopScanner()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold shrink-0"
                >
                  <CameraOff className="w-4 h-4" />
                  Hentikan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startScanner()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3] shrink-0"
                >
                  <Camera className="w-4 h-4" />
                  Aktifkan Kamera
                </button>
              )}
            </div>

            <div className="rounded-xl overflow-hidden bg-slate-900/5 border border-slate-200 min-h-[260px] flex items-center justify-center relative">
              <div id="msq-qr-reader" className="w-full" />
              {!scannerActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 p-6 text-center pointer-events-none">
                  <QrCode className="w-10 h-10 text-slate-300 mb-2" />
                  <p className="text-xs">
                    Klik &ldquo;Aktifkan Kamera&rdquo; untuk memindai kartu QR siswa.
                  </p>
                </div>
              )}
            </div>

            {scannerError && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                {scannerError}
              </div>
            )}

            <form onSubmit={handleManualSubmit} className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Input Manual / USB Barcode Scanner (Kode QR atau NIS)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                    placeholder="Contoh: MSQ-1A-260101-A1 atau 260101"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3] whitespace-nowrap"
                >
                  Check-in
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Log Check-in QR Sesi Ini
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {recentScans.map((scan) => (
                <div key={scan.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        scan.status === 'H' ? 'text-emerald-600' : 'text-[#FF8C00]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{scan.name}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        Kelas {scan.classId} · {scan.time} WIB
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      scan.status === 'H' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {scan.status === 'H' ? 'Hadir' : 'Terlambat'}
                  </span>
                </div>
              ))}
              {recentScans.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">
                  Belum ada kartu siswa yang dipindai pada sesi ini.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 print-card-grid">
          {cardStudents.map((stu) => (
            <div
              key={stu.id}
              className="bg-white border border-slate-300 rounded-xl p-4 print-break-inside-avoid flex flex-col justify-between"
            >
              <div className="flex items-center gap-2.5 pb-2.5 border-b-2 border-[#004aad]">
                <img
                  src={dataset.schoolProfile.logoUrl || DEFAULT_LOGO_PATH}
                  alt={dataset.schoolProfile.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-[#004aad] leading-tight truncate">
                    {dataset.schoolProfile.name}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Kartu Absen QR · TA {dataset.schoolProfile.academicYear}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3.5 py-3">
                <div className="w-24 h-24 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0 p-1">
                  {qrImages[stu.id] ? (
                    <img src={qrImages[stu.id]} alt={stu.qrToken} className="w-full h-full object-contain" />
                  ) : (
                    <QrCode className="w-10 h-10 text-slate-300" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-bold text-slate-900 leading-snug">
                    {stu.fullName}
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">NIS: {stu.nis}</div>
                  <div className="text-xs text-slate-600">Kelas: {stu.classId}</div>
                  <div className="text-[10px] font-mono text-slate-500 pt-1 break-all">
                    {stu.qrToken}
                  </div>
                </div>
              </div>

              <div className="text-[10px] text-slate-400 border-t border-slate-100 pt-1.5 flex justify-between">
                <span>Wali: {stu.parentName}</span>
                <span>SiAbsen MSQ</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
