import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { DEMO_USERS, useApp } from '../context/AppContext';
import type { Student, StudentParentKey } from '../types';
import {
  CLASS_LIST,
  DEFAULT_LOGO_PATH,
  LOGIN_CAMPUS_PATH,
  normalizePhoneWa,
} from '../lib/utils';
import { isFirebaseConfigured } from '../lib/firebase';
import { AvatarInitials } from './AvatarInitials';
import { ClassField } from './ClassField';

type AuthPanelTab = 'demo' | 'firebase' | 'register' | 'parent-id';

export function LoginScreen() {
  const {
    dataset,
    mode,
    setMode,
    authError,
    authNotice,
    clearAuthError,
    clearAuthNotice,
    loginDemo,
    loginFirebaseEmail,
    loginFirebaseGoogle,
    submitRegistrationWithGoogle,
    verifyParentByStudentIdentity,
    loginDemoParentForStudent,
    availableClasses,
  } = useApp();

  const [tab, setTab] = useState<AuthPanelTab>(mode === 'firebase' ? 'firebase' : 'demo');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // Self-registration form state
  const [regRole, setRegRole] = useState<'teacher' | 'parent'>('parent');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regClassId, setRegClassId] = useState('1A');
  const [regTeacherNote, setRegTeacherNote] = useState('');
  const [regStudentName, setRegStudentName] = useState('');
  const [regStudentNis, setRegStudentNis] = useState('');
  const [regStudentNisn, setRegStudentNisn] = useState('');
  const [regStudentDob, setRegStudentDob] = useState('');

  // Parent identity lookup state (Nama + NIS + NISN + Tanggal Lahir)
  const [pName, setPName] = useState('');
  const [pNis, setPNis] = useState('');
  const [pNisn, setPNisn] = useState('');
  const [pDob, setPDob] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [verifiedMatch, setVerifiedMatch] = useState<StudentParentKey | null>(null);
  const [verifiedDemoStudent, setVerifiedDemoStudent] = useState<Student | null>(null);

  const classOptions = Array.from(new Set([...CLASS_LIST, ...availableClasses])).sort();
  const visibleError = errorMsg || authError;
  const visibleNotice = noticeMsg || authNotice;

  const switchTab = (next: AuthPanelTab) => {
    setTab(next);
    setErrorMsg('');
    setNoticeMsg('');
    clearAuthError();
    clearAuthNotice();
    if (next === 'demo') setMode('demo');
    if (next === 'firebase') setMode('firebase');
  };

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');
    clearAuthError();
    clearAuthNotice();
    if (!email.trim() || !password) {
      setErrorMsg('Masukkan email dan password Anda.');
      return;
    }
    setSubmitting(true);
    const res = await loginFirebaseEmail(email, password);
    setSubmitting(false);
    if (!res.ok) setErrorMsg(res.error || 'Gagal masuk.');
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setNoticeMsg('');
    clearAuthError();
    clearAuthNotice();
    setSubmitting(true);
    const res = await loginFirebaseGoogle();
    setSubmitting(false);
    if (!res.ok) setErrorMsg(res.error || 'Gagal masuk dengan Google.');
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');
    clearAuthError();
    clearAuthNotice();

    if (!regName.trim()) {
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }
    if (regRole === 'teacher' && !regClassId.trim()) {
      setErrorMsg('Pilih kelas binaan yang diajukan.');
      return;
    }
    if (
      regRole === 'parent' &&
      (!regStudentName.trim() || !regStudentNis.trim() || !regStudentNisn.trim() || !regStudentDob)
    ) {
      setErrorMsg('Lengkapi Nama Anak, NIS, NISN, dan Tanggal Lahir Anak.');
      return;
    }

    setSubmitting(true);
    const res = await submitRegistrationWithGoogle({
      displayName: regName.trim(),
      requestedRole: regRole,
      phone: normalizePhoneWa(regPhone),
      requestedClassId: regRole === 'teacher' ? regClassId.trim() : undefined,
      teacherNote: regRole === 'teacher' ? regTeacherNote.trim() : undefined,
      studentName: regRole === 'parent' ? regStudentName.trim() : undefined,
      studentNis: regRole === 'parent' ? regStudentNis.trim() : undefined,
      studentNisn: regRole === 'parent' ? regStudentNisn.trim() : undefined,
      studentBirthDate: regRole === 'parent' ? regStudentDob : undefined,
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Gagal mengirim pendaftaran.');
      return;
    }
    if (res.message) setNoticeMsg(res.message);
  };

  const handleParentIdentityCheck = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');
    clearAuthError();
    clearAuthNotice();
    setVerifiedMatch(null);
    setVerifiedDemoStudent(null);

    setSubmitting(true);
    const res = await verifyParentByStudentIdentity({
      fullName: pName,
      nis: pNis,
      nisn: pNisn,
      birthDate: pDob,
    });
    setSubmitting(false);
    if (!res.ok || !res.match) {
      setErrorMsg(res.error || 'Data siswa tidak cocok.');
      return;
    }
    if (mode === 'demo' && res.demoStudent) {
      loginDemoParentForStudent(res.demoStudent);
      return;
    }
    setVerifiedMatch(res.match);
    setVerifiedDemoStudent(res.demoStudent || null);
  };

  const handleLinkVerifiedParentWithGoogle = async () => {
    if (!verifiedMatch) return;
    setErrorMsg('');
    setNoticeMsg('');
    clearAuthError();
    clearAuthNotice();
    setSubmitting(true);
    const res = await submitRegistrationWithGoogle({
      displayName: verifiedMatch.parentName,
      requestedRole: 'parent',
      phone: normalizePhoneWa(pPhone),
      studentName: verifiedMatch.studentName,
      studentNis: pNis.trim(),
      studentNisn: pNisn.trim(),
      studentBirthDate: pDob.trim(),
      matchedStudentId: verifiedMatch.studentId,
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Gagal menautkan akun Google.');
      return;
    }
    if (res.message) setNoticeMsg(res.message);
  };

  const roleMeta = (role: string, classId?: string) => {
    if (role === 'admin')
      return { label: 'Admin / Operator', sub: 'Akses seluruh kelas & kunci rekap', icon: ShieldCheck };
    if (role === 'teacher')
      return { label: `Wali Kelas ${classId || ''}`, sub: 'Absensi cepat & persetujuan izin', icon: UserCheck };
    return { label: 'Orang Tua / Wali', sub: 'Pantau anak & kirim izin sakit', icon: Users };
  };

  const fillSampleStudent = () => {
    const sample = dataset.students.find((s) => s.birthDate && s.nisn);
    if (!sample) return;
    setPName(sample.fullName);
    setPNis(sample.nis);
    setPNisn(sample.nisn || '');
    setPDob(sample.birthDate || '');
    setErrorMsg('');
  };

  return (
    <div className="min-h-screen bg-[#F6F9FC] grid lg:grid-cols-12">
      {/* Left architectural panel on desktop */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-6 relative overflow-hidden bg-[#004aad]">
        <img
          src={LOGIN_CAMPUS_PATH}
          alt="Halaman MI Muhammadiyah Sains Qur'an"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#002863]/95 via-[#004aad]/55 to-[#004aad]/20" />
        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white p-1.5 shrink-0">
              <img
                src={dataset.schoolProfile.logoUrl || DEFAULT_LOGO_PATH}
                alt={dataset.schoolProfile.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="text-lg font-bold leading-tight">SiAbsen MSQ</div>
              <div className="text-xs text-[#E1F5FE]">{dataset.schoolProfile.name}</div>
            </div>
          </div>

          <div className="max-w-lg">
            <h1 className="text-3xl xl:text-4xl font-bold leading-tight tracking-tight [text-wrap:balance]">
              Presensi tertib, komunikasi wali murid lebih cepat.
            </h1>
            <p className="mt-4 text-sm text-[#E1F5FE]/90 leading-relaxed">
              Sistem absensi harian, pengajuan izin sakit mandiri, peringatan dini ketidakhadiran, kartu QR, dan rekap bulanan berkop madrasah dalam satu ruang kerja ringan.
            </p>
            <div className="mt-8 pt-6 border-t border-white/20 flex items-center gap-6 text-xs text-[#E1F5FE] tabular-nums">
              <span>Tahun Ajaran {dataset.schoolProfile.academicYear}</span>
              <span aria-hidden="true">·</span>
              <span>Semester {dataset.schoolProfile.semester}</span>
              <span aria-hidden="true">·</span>
              <span>NSM {dataset.schoolProfile.nsm}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right login panel */}
      <div className="lg:col-span-7 xl:col-span-6 flex items-center justify-center p-5 sm:p-8 lg:p-10">
        <div className="w-full max-w-md">
          {/* Mobile Brand Header */}
          <div className="flex items-center gap-3 mb-6 lg:hidden">
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 p-1.5 shrink-0">
              <img
                src={dataset.schoolProfile.logoUrl || DEFAULT_LOGO_PATH}
                alt={dataset.schoolProfile.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-lg font-bold text-[#004aad] leading-tight truncate">
                SiAbsen MSQ
              </div>
              <div className="text-xs text-slate-600 truncate">{dataset.schoolProfile.name}</div>
            </div>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">SiAbsen MSQ</h2>
          <p className="text-sm text-slate-600 mt-1">
            Masuk dengan akun terdaftar, ajukan pendaftaran baru, atau verifikasi data siswa untuk orang tua.
          </p>

          {/* Primary Segmented Control */}
          <div className="mt-5 grid grid-cols-4 gap-1 p-1 bg-slate-200/75 rounded-lg text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => switchTab('demo')}
              className={`py-2 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                tab === 'demo'
                  ? 'bg-white text-[#004aad] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Demo
            </button>
            <button
              type="button"
              onClick={() => switchTab('firebase')}
              className={`py-2 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                tab === 'firebase'
                  ? 'bg-white text-[#004aad] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Google
            </button>
            <button
              type="button"
              onClick={() => switchTab('register')}
              className={`py-2 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                tab === 'register'
                  ? 'bg-white text-[#004aad] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar
            </button>
            <button
              type="button"
              onClick={() => switchTab('parent-id')}
              className={`py-2 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                tab === 'parent-id'
                  ? 'bg-white text-[#004aad] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Orang Tua
            </button>
          </div>

          {visibleNotice && (
            <div className="mt-4 p-3 rounded-lg bg-[#E1F5FE] border border-sky-200 text-xs text-[#004aad] leading-relaxed">
              {visibleNotice}
            </div>
          )}

          {visibleError && (
            <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed break-words">
              {visibleError}
            </div>
          )}

          {/* TAB 1: DEMO */}
          {tab === 'demo' && (
            <div className="mt-5 space-y-2.5">
              <p className="text-xs text-slate-500 mb-2">
                Data simulasi lokal untuk menguji seluruh fitur Admin, Wali Kelas, dan Orang Tua.
              </p>
              {DEMO_USERS.map((u) => {
                const info = roleMeta(u.role, u.assignedClassId);
                return (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => loginDemo(u)}
                    className="w-full flex items-center gap-3.5 p-3.5 bg-white border border-slate-200 rounded-xl hover:border-[#004aad] hover:bg-[#E1F5FE]/35 transition-colors text-left group"
                  >
                    <AvatarInitials name={u.displayName} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {u.displayName}
                      </div>
                      <div className="text-xs text-slate-600 truncate mt-0.5">
                        {info.label} · {info.sub}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#004aad] shrink-0 transition-colors" />
                  </button>
                );
              })}
            </div>
          )}

          {/* TAB 2: GOOGLE / FIREBASE */}
          {tab === 'firebase' && (
            <div className="mt-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              {!isFirebaseConfigured && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Konfigurasi Firebase belum lengkap. Gunakan tab Demo terlebih dahulu.
                </div>
              )}

              <p className="text-xs text-slate-600 leading-relaxed">
                Gunakan Akun Google untuk Admin, Wali Kelas, atau Wali Murid yang telah disetujui.
                Belum punya akses? Ajukan melalui tab{' '}
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className="font-semibold text-[#004aad] hover:underline"
                >
                  Daftar
                </button>
                .
              </p>

              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleLogin}
                className="w-full py-2.5 px-4 rounded-lg bg-[#004aad] text-white text-sm font-semibold hover:bg-[#0056B3] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Memproses...' : 'Masuk dengan Akun Google'}
              </button>

              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEmailForm((v) => !v)}
                  className="text-xs text-slate-500 hover:text-[#004aad] font-medium"
                >
                  {showEmailForm ? 'Sembunyikan login email/password' : 'Atau masuk dengan email & password'}
                </button>
              </div>

              {showEmailForm && (
                <form onSubmit={handleEmailLogin} className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Email Terdaftar
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@mimsainsqu.sch.id"
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2 px-4 rounded-lg border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60"
                  >
                    Masuk dengan Email
                  </button>
                </form>
              )}
            </div>
          )}

          {/* TAB 3: REGISTER (Google + Admin Approval) */}
          {tab === 'register' && (
            <form
              onSubmit={handleRegisterSubmit}
              className="mt-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 text-xs"
            >
              <div className="flex items-start gap-2.5">
                <UserPlus className="w-4 h-4 text-[#004aad] mt-0.5 shrink-0" />
                <p className="text-slate-600 leading-relaxed">
                  Ajukan akun baru dengan Akun Google. Akun akan aktif setelah disetujui oleh Admin madrasah.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRegRole('teacher')}
                  className={`py-2 px-3 rounded-lg border font-semibold transition-colors ${
                    regRole === 'teacher'
                      ? 'bg-[#E1F5FE] border-[#004aad] text-[#004aad]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Wali Kelas
                </button>
                <button
                  type="button"
                  onClick={() => setRegRole('parent')}
                  className={`py-2 px-3 rounded-lg border font-semibold transition-colors ${
                    regRole === 'parent'
                      ? 'bg-amber-50 border-[#FF8C00] text-amber-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Wali Murid
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Nama Lengkap <span className="text-rose-600">*</span>
                  </label>
                  <input
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder={regRole === 'teacher' ? 'Ustadz/Ustadzah...' : 'Nama orang tua'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">No. WhatsApp</label>
                  <input
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              </div>

              {regRole === 'teacher' ? (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Kelas Binaan <span className="text-rose-600">*</span>
                    </label>
                    <ClassField
                      required
                      value={regClassId}
                      onChange={setRegClassId}
                      options={classOptions}
                      placeholder="Contoh: 1C atau 4 Tahfidz"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Jabatan / Catatan
                    </label>
                    <input
                      value={regTeacherNote}
                      onChange={(e) => setRegTeacherNote(e.target.value)}
                      placeholder="Misal: Wali Kelas 1A"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 pt-1 border-t border-slate-100">
                  <div className="font-semibold text-slate-700">Data Anak untuk Verifikasi</div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Nama Lengkap Anak <span className="text-rose-600">*</span>
                    </label>
                    <input
                      required
                      value={regStudentName}
                      onChange={(e) => setRegStudentName(e.target.value)}
                      placeholder="Sesuai data madrasah"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        NIS <span className="text-rose-600">*</span>
                      </label>
                      <input
                        required
                        value={regStudentNis}
                        onChange={(e) => setRegStudentNis(e.target.value)}
                        placeholder="Contoh: 260101"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        NISN <span className="text-rose-600">*</span>
                      </label>
                      <input
                        required
                        value={regStudentNisn}
                        onChange={(e) => setRegStudentNisn(e.target.value)}
                        placeholder="Contoh: 318400101"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Tanggal Lahir Anak <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={regStudentDob}
                      onChange={(e) => setRegStudentDob(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#004aad]"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#004aad] text-white text-sm font-semibold hover:bg-[#0056B3] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Memproses...' : 'Daftar dengan Akun Google'}
              </button>
            </form>
          )}

          {/* TAB 4: PARENT IDENTITY LOOKUP (Nama + NIS + NISN + Tanggal Lahir) */}
          {tab === 'parent-id' && (
            <form
              onSubmit={handleParentIdentityCheck}
              className="mt-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-slate-600 leading-relaxed">
                  {mode === 'demo'
                    ? 'Masuk langsung sebagai Orang Tua di Mode Demo menggunakan data lengkap siswa.'
                    : 'Verifikasi data ananda (Nama, NIS, NISN, Tanggal Lahir) untuk menautkan Akun Google orang tua.'}
                </p>
                {mode === 'demo' && (
                  <button
                    type="button"
                    onClick={fillSampleStudent}
                    className="text-[11px] font-semibold text-[#004aad] hover:underline whitespace-nowrap shrink-0"
                  >
                    Isi Contoh
                  </button>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Nama Lengkap Siswa <span className="text-rose-600">*</span>
                </label>
                <input
                  required
                  value={pName}
                  onChange={(e) => {
                    setPName(e.target.value);
                    setVerifiedMatch(null);
                  }}
                  placeholder="Contoh: Aisyah Azzahra Pratama"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    NIS <span className="text-rose-600">*</span>
                  </label>
                  <input
                    required
                    value={pNis}
                    onChange={(e) => {
                      setPNis(e.target.value);
                      setVerifiedMatch(null);
                    }}
                    placeholder="260101"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    NISN <span className="text-rose-600">*</span>
                  </label>
                  <input
                    required
                    value={pNisn}
                    onChange={(e) => {
                      setPNisn(e.target.value);
                      setVerifiedMatch(null);
                    }}
                    placeholder="318400101"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Tanggal Lahir Siswa <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={pDob}
                  onChange={(e) => {
                    setPDob(e.target.value);
                    setVerifiedMatch(null);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#004aad]"
                />
              </div>

              {!verifiedMatch ? (
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#FF8C00] text-white text-sm font-semibold hover:bg-[#e67e00] disabled:opacity-60 transition-colors"
                >
                  {submitting
                    ? 'Memverifikasi...'
                    : mode === 'demo'
                      ? 'Masuk sebagai Orang Tua'
                      : 'Verifikasi Data Siswa'}
                </button>
              ) : (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2.5">
                  <div className="flex items-start gap-2 text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        {verifiedMatch.studentName} (Kelas {verifiedMatch.classId})
                      </div>
                      <div className="text-[11px] text-emerald-700">
                        Wali tercatat: {verifiedMatch.parentName}
                      </div>
                    </div>
                  </div>
                  {verifiedDemoStudent ? (
                    <button
                      type="button"
                      onClick={() => loginDemoParentForStudent(verifiedDemoStudent)}
                      className="w-full py-2 px-3 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                    >
                      Lanjut ke Portal Orang Tua
                    </button>
                  ) : (
                    <>
                      <input
                        value={pPhone}
                        onChange={(e) => setPPhone(e.target.value)}
                        placeholder="No. WhatsApp aktif (opsional)"
                        className="w-full px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#004aad]"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleLinkVerifiedParentWithGoogle}
                        className="w-full py-2 px-3 rounded-lg bg-[#004aad] text-white font-semibold hover:bg-[#0056B3] disabled:opacity-60"
                      >
                        {submitting ? 'Memproses...' : 'Tautkan Akun Google & Ajukan Persetujuan'}
                      </button>
                    </>
                  )}
                </div>
              )}

              {mode === 'firebase' && (
                <p className="text-[11px] text-slate-500 text-center">
                  Pastikan Admin sudah mengisi tanggal lahir siswa dan menekan tombol Sinkron Kunci Orang Tua di menu Kelola Akun Login.
                </p>
              )}
            </form>
          )}

          <p className="mt-6 text-xs text-slate-500 text-center">
            {dataset.schoolProfile.name} · Tahun Ajaran {dataset.schoolProfile.academicYear}
          </p>
        </div>
      </div>
    </div>
  );
}
