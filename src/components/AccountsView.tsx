import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  MailPlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  AccountInvite,
  RegistrationRequest,
  UserAccount,
  UserRole,
} from '../types';
import { CLASS_LIST, normalizeIdentityText, normalizePhoneWa } from '../lib/utils';
import { backupAllToGas, syncAttendanceToGas, testGasConnection } from '../lib/gasClient';
import { AvatarInitials } from './AvatarInitials';
import { ClassField } from './ClassField';

interface InviteDraft {
  id?: string;
  email: string;
  displayName: string;
  role: 'teacher' | 'parent';
  assignedClassId: string;
  linkedStudentIds: string[];
  phone: string;
  active: boolean;
}

interface UserDraft {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  assignedClassId: string;
  linkedStudentIds: string[];
  phone: string;
  active: boolean;
  isNew: boolean;
}

export function AccountsView() {
  const {
    currentUser,
    dataset,
    availableClasses,
    userAccounts,
    accountInvites,
    registrationRequests,
    approveRegistrationRequest,
    rejectRegistrationRequest,
    syncStudentParentKeys,
    syncAccountsToMaster,
    teacherGasConfigs,
    getTeacherGasConfig,
    getEffectiveGasConfig,
    getEnrichedTeachersForGas,
    saveTeacherGasConfig,
    saveAccountInvite,
    deleteAccountInvite,
    saveUserAccount,
    deleteUserAccount,
    refreshFirestoreData,
    dataLoading,
    mode,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'requests' | 'invites' | 'users'>('requests');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [saving, setSaving] = useState(false);
  const [syncingKeys, setSyncingKeys] = useState(false);
  const [syncingMaster, setSyncingMaster] = useState(false);
  const [syncingSheetAll, setSyncingSheetAll] = useState(false);
  const [formError, setFormError] = useState('');

  const [inviteModal, setInviteModal] = useState<InviteDraft | null>(null);
  const [userModal, setUserModal] = useState<UserDraft | null>(null);
  const [approveModal, setApproveModal] = useState<{
    req: RegistrationRequest;
    assignedClassId: string;
    linkedStudentIds: string[];
    reviewNote: string;
  } | null>(null);
  const [rejectModal, setRejectModal] = useState<{
    req: RegistrationRequest;
    reviewNote: string;
  } | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [confirmDeleteInviteId, setConfirmDeleteInviteId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [sheetModal, setSheetModal] = useState<{
    teacher: UserAccount;
    useCustom: boolean;
    webAppUrl: string;
    sharedToken: string;
    autoSyncClass: boolean;
    autoSendWa: boolean;
    showToken: boolean;
    busy: boolean;
    resultMsg: string;
    resultOk: boolean | null;
  } | null>(null);

  const classOptions = useMemo(
    () => Array.from(new Set([...CLASS_LIST, ...availableClasses])).sort(),
    [availableClasses]
  );

  const studentMap = useMemo(
    () => new Map(dataset.students.map((s) => [s.id, s])),
    [dataset.students]
  );

  const filteredInvites = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accountInvites
      .filter((i) => (roleFilter === 'ALL' ? true : i.role === roleFilter))
      .filter(
        (i) =>
          !q ||
          i.email.toLowerCase().includes(q) ||
          i.displayName.toLowerCase().includes(q) ||
          (i.assignedClassId || '').toLowerCase().includes(q)
      )
      .sort((a, b) => Number(a.claimedUid ? 1 : 0) - Number(b.claimedUid ? 1 : 0));
  }, [accountInvites, roleFilter, search]);

  const pendingCount = useMemo(
    () => registrationRequests.filter((r) => r.status === 'pending').length,
    [registrationRequests]
  );

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrationRequests
      .filter((r) => (roleFilter === 'ALL' ? true : r.requestedRole === roleFilter))
      .filter(
        (r) =>
          !q ||
          r.email.toLowerCase().includes(q) ||
          r.displayName.toLowerCase().includes(q) ||
          (r.studentName || '').toLowerCase().includes(q) ||
          (r.studentNis || '').toLowerCase().includes(q) ||
          (r.requestedClassId || '').toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const order = { pending: 0, rejected: 1, approved: 2 };
        return order[a.status] - order[b.status];
      });
  }, [registrationRequests, roleFilter, search]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return userAccounts
      .filter((u) => (roleFilter === 'ALL' ? true : u.role === roleFilter))
      .filter(
        (u) =>
          !q ||
          u.email.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q) ||
          (u.assignedClassId || '').toLowerCase().includes(q)
      );
  }, [roleFilter, search, userAccounts]);

  const pickerStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return dataset.students
      .filter((s) => s.status === 'aktif')
      .filter(
        (s) =>
          !q ||
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.classId.toLowerCase().includes(q) ||
          s.parentName.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [dataset.students, studentSearch]);

  const openNewInvite = (role: 'teacher' | 'parent' = 'teacher') => {
    setFormError('');
    setStudentSearch('');
    setInviteModal({
      email: '',
      displayName: '',
      role,
      assignedClassId: role === 'teacher' ? classOptions[0] || '' : '',
      linkedStudentIds: [],
      phone: '',
      active: true,
    });
  };

  const openEditInvite = (inv: AccountInvite) => {
    setFormError('');
    setStudentSearch('');
    setInviteModal({
      id: inv.id,
      email: inv.email,
      displayName: inv.displayName,
      role: inv.role,
      assignedClassId: inv.assignedClassId || '',
      linkedStudentIds: inv.linkedStudentIds || [],
      phone: inv.phone || '',
      active: inv.active,
    });
  };

  const openNewUserDirect = () => {
    setFormError('');
    setStudentSearch('');
    setUserModal({
      uid: '',
      email: '',
      displayName: '',
      role: 'teacher',
      assignedClassId: classOptions[0] || '',
      linkedStudentIds: [],
      phone: '',
      active: true,
      isNew: true,
    });
  };

  const openEditUser = (u: UserAccount) => {
    setFormError('');
    setStudentSearch('');
    setUserModal({
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
      role: u.role,
      assignedClassId: u.assignedClassId || '',
      linkedStudentIds: u.linkedStudentIds || [],
      phone: u.phone || '',
      active: u.active,
      isNew: false,
    });
  };

  const handleSaveInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteModal) return;
    setFormError('');
    if (!inviteModal.email.trim() || !inviteModal.email.includes('@')) {
      setFormError('Masukkan alamat email Google yang valid.');
      return;
    }
    if (!inviteModal.displayName.trim()) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    if (inviteModal.role === 'teacher' && !inviteModal.assignedClassId.trim()) {
      setFormError('Pilih kelas binaan untuk wali kelas.');
      return;
    }
    if (inviteModal.role === 'parent' && inviteModal.linkedStudentIds.length === 0) {
      setFormError('Pilih minimal satu siswa untuk ditautkan ke akun wali murid.');
      return;
    }
    setSaving(true);
    const res = await saveAccountInvite({
      id: inviteModal.id,
      email: inviteModal.email.trim().toLowerCase(),
      displayName: inviteModal.displayName.trim(),
      role: inviteModal.role,
      assignedClassId:
        inviteModal.role === 'teacher' ? inviteModal.assignedClassId.trim() : undefined,
      linkedStudentIds:
        inviteModal.role === 'parent' ? inviteModal.linkedStudentIds : undefined,
      phone: inviteModal.phone ? normalizePhoneWa(inviteModal.phone) : undefined,
      active: inviteModal.active,
    });
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error || 'Gagal menyimpan pemetaan email.');
      return;
    }
    setInviteModal(null);
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!userModal) return;
    setFormError('');
    if (!userModal.uid.trim()) {
      setFormError('UID Firebase wajib diisi.');
      return;
    }
    if (!userModal.email.trim() || !userModal.email.includes('@')) {
      setFormError('Masukkan alamat email yang valid.');
      return;
    }
    if (!userModal.displayName.trim()) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    if (userModal.role === 'teacher' && !userModal.assignedClassId.trim()) {
      setFormError('Pilih kelas binaan untuk wali kelas.');
      return;
    }
    if (userModal.role === 'parent' && userModal.linkedStudentIds.length === 0) {
      setFormError('Pilih minimal satu siswa untuk ditautkan ke akun wali murid.');
      return;
    }
    setSaving(true);
    const res = await saveUserAccount({
      uid: userModal.uid.trim(),
      email: userModal.email.trim().toLowerCase(),
      displayName: userModal.displayName.trim(),
      role: userModal.role,
      assignedClassId: userModal.role === 'teacher' ? userModal.assignedClassId.trim() : undefined,
      linkedStudentIds: userModal.role === 'parent' ? userModal.linkedStudentIds : undefined,
      phone: userModal.phone ? normalizePhoneWa(userModal.phone) : undefined,
      active: userModal.active,
    });
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error || 'Gagal menyimpan dokumen users/{uid}.');
      return;
    }
    setUserModal(null);
  };

  const toggleStudentInDraft = (
    studentId: string,
    selected: string[],
    onChange: (next: string[]) => void
  ) => {
    if (selected.includes(studentId)) {
      onChange(selected.filter((id) => id !== studentId));
    } else if (selected.length < 10) {
      onChange([...selected, studentId]);
    }
  };

  const openApproveModal = (req: RegistrationRequest) => {
    setFormError('');
    setStudentSearch('');
    let matchedIds: string[] = [];
    if (req.requestedRole === 'parent') {
      if (req.matchedStudentId && studentMap.has(req.matchedStudentId)) {
        matchedIds = [req.matchedStudentId];
      } else {
        const autoMatch = dataset.students.find((s) => {
          const sameNis = req.studentNis && s.nis.trim().toLowerCase() === req.studentNis.trim().toLowerCase();
          const sameNisn =
            req.studentNisn &&
            (s.nisn || '').trim().toLowerCase() === req.studentNisn.trim().toLowerCase();
          const sameName =
            req.studentName &&
            normalizeIdentityText(s.fullName) === normalizeIdentityText(req.studentName);
          return sameNis || sameNisn || sameName;
        });
        if (autoMatch) matchedIds = [autoMatch.id];
      }
    }
    setApproveModal({
      req,
      assignedClassId: req.requestedClassId || classOptions[0] || '',
      linkedStudentIds: matchedIds,
      reviewNote: '',
    });
  };

  const handleConfirmApprove = async (e: FormEvent) => {
    e.preventDefault();
    if (!approveModal) return;
    setFormError('');
    setSaving(true);
    const res = await approveRegistrationRequest(approveModal.req.uid, {
      assignedClassId:
        approveModal.req.requestedRole === 'teacher' ? approveModal.assignedClassId : undefined,
      linkedStudentIds:
        approveModal.req.requestedRole === 'parent' ? approveModal.linkedStudentIds : undefined,
      reviewNote: approveModal.reviewNote,
    });
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error || 'Gagal menyetujui pendaftaran.');
      return;
    }
    setApproveModal(null);
  };

  const handleConfirmReject = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectModal) return;
    setSaving(true);
    await rejectRegistrationRequest(rejectModal.req.uid, rejectModal.reviewNote);
    setSaving(false);
    setRejectModal(null);
  };

  const handleSyncParentKeys = async () => {
    setSyncingKeys(true);
    await syncStudentParentKeys();
    setSyncingKeys(false);
  };

  const roleText = (r: UserRole) =>
    r === 'admin' ? 'Admin' : r === 'teacher' ? 'Wali Kelas' : 'Wali Murid';

  const roleColor = (r: UserRole) =>
    r === 'admin'
      ? 'text-[#004aad] bg-[#E1F5FE]'
      : r === 'teacher'
        ? 'text-emerald-800 bg-emerald-50'
        : 'text-amber-800 bg-amber-50';

  return (
    <div className="space-y-6">
      {/* Header Explanation */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">
            Kelola Akun Login (Guru &amp; Wali Murid)
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl">
            Daftarkan email Google wali kelas atau wali murid di tab{' '}
            <span className="font-semibold text-slate-800">Pemetaan Email</span>. Saat mereka
            pertama kali menekan <span className="font-semibold">Masuk dengan Akun Google</span>,
            dokumen <code className="text-[#004aad]">users/&#123;uid&#125;</code> otomatis dibuat
            sesuai kelas binaan atau daftar anak yang sudah ditentukan Admin.
          </p>
          {mode === 'demo' && (
            <p className="text-[11px] text-amber-700 font-medium">
              Mode Demo aktif — perubahan disimpan sementara di perangkat ini. Masuk lewat Akun
              Firebase Admin untuk menyinkronkan ke Cloud Firestore.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {mode === 'firebase' && (
            <button
              type="button"
              disabled={dataLoading}
              onClick={() => void refreshFirestoreData()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-60"
              title="Muat ulang daftar pendaftaran, undangan, dan akun aktif dari Firestore"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
          )}
          <button
            type="button"
            disabled={syncingSheetAll}
            onClick={async () => {
              const sharedCfg = dataset.gasConfig;
              if (!sharedCfg.webAppUrl?.trim() || !sharedCfg.sharedToken?.trim()) {
                notify(
                  'Atur URL & Token Spreadsheet utama dulu di Pengaturan → Integrasi GAS.',
                  'error'
                );
                return;
              }
              setSyncingSheetAll(true);
              try {
                const enrichedTeachers = getEnrichedTeachersForGas();
                const res = await backupAllToGas(
                  sharedCfg,
                  dataset.students,
                  enrichedTeachers,
                  'merge'
                );
                if (res.ok) {
                  notify(
                    `Seluruh akun guru (${res.teachers ?? enrichedTeachers.length}) & siswa (${res.students ?? dataset.students.length}) berhasil digabungkan ke Spreadsheet utama.`
                  );
                } else {
                  notify(res.error || 'Gagal menyinkronkan ke Spreadsheet.', 'error');
                }
              } finally {
                setSyncingSheetAll(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-300 bg-[#E1F5FE] hover:bg-sky-100 text-[#004aad] text-xs font-semibold transition-colors disabled:opacity-60"
            title="Gabungkan seluruh data akun guru (termasuk email) & siswa ke satu Spreadsheet utama madrasah"
          >
            <FileSpreadsheet className={`w-3.5 h-3.5 ${syncingSheetAll ? 'animate-pulse' : ''}`} />
            Sinkron ke Spreadsheet
          </button>
          <button
            type="button"
            disabled={syncingMaster}
            onClick={async () => {
              setSyncingMaster(true);
              try {
                await syncAccountsToMaster();
              } finally {
                setSyncingMaster(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors disabled:opacity-60"
            title="Salin semua akun wali kelas ke Data Guru & lengkapi kontak wali pada Data Siswa"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingMaster ? 'animate-spin' : ''}`} />
            Sinkron Data Master
          </button>
          <button
            type="button"
            disabled={syncingKeys}
            onClick={() => void handleSyncParentKeys()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-60"
            title="Sinkronkan kunci SHA-256 Nama+NIS+NISN+Tanggal Lahir untuk verifikasi orang tua"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingKeys ? 'animate-spin' : ''}`} />
            Sinkron Kunci Ortu
          </button>
          <button
            type="button"
            onClick={() => openNewInvite('teacher')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#004aad] hover:bg-[#003b8c] text-white text-xs font-semibold transition-colors"
          >
            <MailPlus className="w-4 h-4" />
            Tambah Wali Kelas
          </button>
          <button
            type="button"
            onClick={() => openNewInvite('parent')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF8C00] hover:bg-[#e67e00] text-white text-xs font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            Tambah Wali Murid
          </button>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pemetaan Email</div>
          <div className="text-2xl font-bold text-[#004aad] tabular-nums mt-1">
            {accountInvites.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {accountInvites.filter((i) => !i.claimedUid).length} menunggu login pertama
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Akun Aktif (users)</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {userAccounts.filter((u) => u.active).length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            dari {userAccounts.length} dokumen terdaftar
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Wali Kelas</div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {userAccounts.filter((u) => u.role === 'teacher').length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            + {accountInvites.filter((i) => i.role === 'teacher' && !i.claimedUid).length} undangan
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Wali Murid</div>
          <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {userAccounts.filter((u) => u.role === 'parent').length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            + {accountInvites.filter((i) => i.role === 'parent' && !i.claimedUid).length} undangan
          </div>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-slate-200">
          <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 self-start">
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'requests'
                  ? 'bg-white text-[#004aad] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Persetujuan ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('invites')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'invites'
                  ? 'bg-white text-[#004aad] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MailPlus className="w-3.5 h-3.5" />
              Pemetaan Email ({accountInvites.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'users'
                  ? 'bg-white text-[#004aad] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Akun Aktif ({userAccounts.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari email, nama, kelas..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#004aad]"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-[#004aad]"
            >
              <option value="ALL">Semua Role</option>
              <option value="teacher">Wali Kelas</option>
              <option value="parent">Wali Murid</option>
              {tab === 'users' && <option value="admin">Admin</option>}
            </select>
            {tab === 'users' && (
              <button
                type="button"
                onClick={openNewUserDirect}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#004aad] text-[#004aad] hover:bg-[#E1F5FE] text-xs font-semibold whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Input Manual UID
              </button>
            )}
          </div>
        </div>

        {/* Registration Requests Table */}
        {tab === 'requests' && (
          <div className="overflow-x-auto">
            {filteredRequests.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  Belum ada pengajuan pendaftaran baru
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Pengajuan mandiri dari guru maupun wali murid melalui tab <strong>Daftar</strong>{' '}
                  atau verifikasi orang tua di halaman login akan tampil di sini untuk disetujui
                  Admin.
                </p>
                {mode === 'demo' && (
                  <p className="text-[11px] text-amber-700 font-medium max-w-md mx-auto pt-1">
                    Anda sedang berada di Mode Demo. Untuk melihat pendaftaran Akun Google yang
                    nyata, masuk melalui tab Google dengan akun Admin.
                  </p>
                )}
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Pendaftar</th>
                    <th className="py-2.5 px-3 font-semibold">Role</th>
                    <th className="py-2.5 px-3 font-semibold">Detail Pengajuan</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRequests.map((req) => (
                    <tr key={req.uid} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <AvatarInitials name={req.displayName} size="sm" />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {req.displayName}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{req.email}</div>
                            {req.phone && (
                              <div className="text-[10px] text-slate-400">WA: {req.phone}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${roleColor(
                            req.requestedRole
                          )}`}
                        >
                          {roleText(req.requestedRole)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-700">
                        {req.requestedRole === 'teacher' ? (
                          <div>
                            <div className="font-medium">
                              Kelas diajukan: {req.requestedClassId || '-'}
                            </div>
                            {req.teacherNote && (
                              <div className="text-slate-500">{req.teacherNote}</div>
                            )}
                          </div>
                        ) : (
                          <div>
                            <div className="font-medium">{req.studentName || '-'}</div>
                            <div className="text-slate-500">
                              NIS: {req.studentNis || '-'} · NISN: {req.studentNisn || '-'}
                              {req.studentBirthDate ? ` · Lahir: ${req.studentBirthDate}` : ''}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {req.status === 'pending' ? (
                          <span className="text-[#FF8C00] font-semibold text-[11px]">
                            Menunggu
                          </span>
                        ) : req.status === 'approved' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Disetujui
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-semibold text-[11px]">
                            <XCircle className="w-3.5 h-3.5" />
                            Ditolak
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {req.status === 'pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openApproveModal(req)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectModal({ req, reviewNote: '' })}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold"
                            >
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {req.reviewerName || '-'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Invites Table */}
        {tab === 'invites' && (
          <div className="overflow-x-auto">
            {filteredInvites.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <MailPlus className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  Belum ada pemetaan email Google
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Klik <strong>Tambah Wali Kelas</strong> atau <strong>Tambah Wali Murid</strong>{' '}
                  untuk mendaftarkan email Google mereka. Begitu mereka masuk dengan akun Google
                  tersebut, hak akses langsung aktif otomatis.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Nama &amp; Email Google</th>
                    <th className="py-2.5 px-3 font-semibold">Role</th>
                    <th className="py-2.5 px-3 font-semibold">Akses Kelas / Anak</th>
                    <th className="py-2.5 px-3 font-semibold">Status Login</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvites.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <AvatarInitials name={inv.displayName} size="sm" />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {inv.displayName}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{inv.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${roleColor(
                            inv.role
                          )}`}
                        >
                          {roleText(inv.role)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {inv.role === 'teacher' ? (
                          <span>Kelas {inv.assignedClassId || '-'}</span>
                        ) : (
                          <span className="text-[11px]">
                            {(inv.linkedStudentIds || [])
                              .map((id) => {
                                const s = studentMap.get(id);
                                return s ? `${s.fullName} (${s.classId})` : id;
                              })
                              .join(', ') || '-'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {inv.claimedUid ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Sudah Aktif
                          </span>
                        ) : inv.active ? (
                          <span className="text-[#004aad] font-medium text-[11px]">
                            Menunggu Login
                          </span>
                        ) : (
                          <span className="text-slate-400 font-medium text-[11px]">Nonaktif</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditInvite(inv)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#004aad]"
                          title="Edit pemetaan"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteInviteId === inv.id ? (
                          <span className="inline-flex items-center gap-1 ml-1">
                            <button
                              type="button"
                              onClick={() => {
                                void deleteAccountInvite(inv.id);
                                setConfirmDeleteInviteId(null);
                              }}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold hover:bg-rose-700"
                            >
                              Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteInviteId(null)}
                              className="px-2 py-1 rounded border border-slate-200 text-slate-600 text-[10px] font-medium hover:bg-slate-50"
                            >
                              Batal
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteInviteId(inv.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 ml-1"
                            title="Hapus pemetaan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Active Users Table */}
        {tab === 'users' && (
          <div className="overflow-x-auto">
            {filteredUsers.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <UserCheck className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">Belum ada dokumen akun</p>
                <p className="text-xs text-slate-500">
                  Akun akan muncul di sini setelah pengguna berhasil login atau ditambahkan manual
                  dengan UID Firebase.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Nama &amp; Email</th>
                    <th className="py-2.5 px-3 font-semibold">Role</th>
                    <th className="py-2.5 px-3 font-semibold">Akses Kelas / Anak</th>
                    <th className="py-2.5 px-3 font-semibold">UID</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <AvatarInitials name={u.displayName} size="sm" />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {u.displayName}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${roleColor(
                            u.role
                          )}`}
                        >
                          {roleText(u.role)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {u.role === 'admin' ? (
                          <span className="text-[11px] text-slate-500">Semua Kelas</span>
                        ) : u.role === 'teacher' ? (
                          <span>Kelas {u.assignedClassId || '-'}</span>
                        ) : (
                          <span className="text-[11px]">
                            {(u.linkedStudentIds || [])
                              .map((id) => {
                                const s = studentMap.get(id);
                                return s ? `${s.fullName} (${s.classId})` : id;
                              })
                              .join(', ') || '-'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[10px] text-slate-500 max-w-[140px] truncate">
                        {u.uid}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`text-[11px] font-semibold ${
                            u.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {u.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {u.role === 'teacher' && (
                          <button
                            type="button"
                            onClick={() => {
                              const cfg = getTeacherGasConfig(u.uid);
                              const customExists = Boolean(
                                cfg.webAppUrl?.trim() && cfg.sharedToken?.trim()
                              );
                              setSheetModal({
                                teacher: u,
                                useCustom: customExists,
                                webAppUrl: cfg.webAppUrl || '',
                                sharedToken: cfg.sharedToken || '',
                                autoSyncClass: Boolean(
                                  cfg.autoSyncClass ?? dataset.gasConfig.autoSyncClass
                                ),
                                autoSendWa: (cfg.autoSendWa ?? dataset.gasConfig.autoSendWa) !== false,
                                showToken: false,
                                busy: false,
                                resultMsg:
                                  cfg.lastSyncStatus || dataset.gasConfig.lastSyncStatus || '',
                                resultOk: cfg.lastSyncAt || dataset.gasConfig.lastSyncAt ? true : null,
                              });
                            }}
                            className={`p-1.5 rounded-lg mr-1 ${
                              (teacherGasConfigs[u.uid]?.webAppUrl &&
                                teacherGasConfigs[u.uid]?.sharedToken) ||
                              (dataset.gasConfig.webAppUrl && dataset.gasConfig.sharedToken)
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                : 'text-slate-500 hover:bg-[#E1F5FE] hover:text-[#004aad]'
                            }`}
                            title={
                              teacherGasConfigs[u.uid]?.webAppUrl &&
                              teacherGasConfigs[u.uid]?.sharedToken
                                ? 'Spreadsheet khusus terhubung — kelola atau sinkronkan'
                                : dataset.gasConfig.webAppUrl && dataset.gasConfig.sharedToken
                                  ? 'Terhubung ke Spreadsheet Madrasah bersama — kelola atau sinkronkan'
                                  : 'Atur sinkronisasi Google Spreadsheet'
                            }
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#004aad]"
                          title="Edit akun"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {currentUser?.uid !== u.uid && u.role !== 'admin' && (
                          confirmDeleteUserId === u.uid ? (
                            <span className="inline-flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteUserAccount(u.uid);
                                  setConfirmDeleteUserId(null);
                                }}
                                className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold hover:bg-rose-700"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(null)}
                                className="px-2 py-1 rounded border border-slate-200 text-slate-600 text-[10px] font-medium hover:bg-slate-50"
                              >
                                Batal
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserId(u.uid)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 ml-1"
                              title="Hapus akun"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Modal: Add/Edit Email Invite */}
      {inviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 shrink-0">
              <h3 className="text-sm font-semibold text-slate-900">
                {inviteModal.id ? 'Edit Pemetaan Email' : 'Tambah Pemetaan Email Google'}
              </h3>
              <button
                type="button"
                onClick={() => setInviteModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveInvite} className="overflow-y-auto p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Role Akun</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setInviteModal({
                        ...inviteModal,
                        role: 'teacher',
                        assignedClassId: inviteModal.assignedClassId || classOptions[0] || '',
                      })
                    }
                    className={`py-2 px-3 rounded-lg border font-semibold transition-colors ${
                      inviteModal.role === 'teacher'
                        ? 'bg-[#E1F5FE] border-[#004aad] text-[#004aad]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Wali Kelas (teacher)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setInviteModal({
                        ...inviteModal,
                        role: 'parent',
                        assignedClassId: '',
                      })
                    }
                    className={`py-2 px-3 rounded-lg border font-semibold transition-colors ${
                      inviteModal.role === 'parent'
                        ? 'bg-amber-50 border-[#FF8C00] text-amber-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Wali Murid (parent)
                  </button>
                </div>
              </div>

              {inviteModal.role === 'teacher' && !inviteModal.id && dataset.teachers.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Isi Cepat dari Data Guru (opsional)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const t = dataset.teachers.find((item) => item.id === e.target.value);
                      if (!t) return;
                      setInviteModal({
                        ...inviteModal,
                        displayName: t.fullName,
                        phone: t.phone || '',
                        assignedClassId: t.assignedClassId || inviteModal.assignedClassId,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                  >
                    <option value="">-- Pilih guru dari data master --</option>
                    {dataset.teachers
                      .filter((t) => t.active)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName} {t.assignedClassId ? `— Kelas ${t.assignedClassId}` : ''}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Email Google <span className="text-rose-600">*</span>
                </label>
                <input
                  type="email"
                  required
                  disabled={Boolean(inviteModal.id)}
                  value={inviteModal.email}
                  onChange={(e) => setInviteModal({ ...inviteModal, email: e.target.value })}
                  placeholder="contoh: walikelas1a@gmail.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:border-[#004aad]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Lengkap <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteModal.displayName}
                    onChange={(e) =>
                      setInviteModal({ ...inviteModal, displayName: e.target.value })
                    }
                    placeholder="Nama guru / wali murid"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    No. WhatsApp (opsional)
                  </label>
                  <input
                    type="text"
                    value={inviteModal.phone}
                    onChange={(e) => setInviteModal({ ...inviteModal, phone: e.target.value })}
                    placeholder="6281234567890"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              </div>

              {inviteModal.role === 'teacher' ? (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kelas Binaan (`assignedClassId`) <span className="text-rose-600">*</span>
                  </label>
                  <ClassField
                    required
                    allowEmpty
                    emptyLabel="-- Pilih kelas --"
                    value={inviteModal.assignedClassId}
                    onChange={(val) =>
                      setInviteModal({ ...inviteModal, assignedClassId: val })
                    }
                    options={classOptions}
                    selectClassName="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#004aad]"
                    inputClassName="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-700">
                      Tautkan Anak (`linkedStudentIds`) <span className="text-rose-600">*</span>
                    </label>
                    <span className="text-[11px] text-slate-500">
                      {inviteModal.linkedStudentIds.length}/10 dipilih
                    </span>
                  </div>
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama siswa, NIS, kelas, atau nama wali..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                  />
                  <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {pickerStudents.length === 0 ? (
                      <div className="p-3 text-center text-slate-500">
                        Tidak ada siswa aktif yang cocok.
                      </div>
                    ) : (
                      pickerStudents.map((s) => {
                        const checked = inviteModal.linkedStudentIds.includes(s.id);
                        return (
                          <label
                            key={s.id}
                            className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer ${
                              checked ? 'bg-[#E1F5FE]' : 'hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  toggleStudentInDraft(
                                    s.id,
                                    inviteModal.linkedStudentIds,
                                    (next) => {
                                      setInviteModal({
                                        ...inviteModal,
                                        linkedStudentIds: next,
                                        displayName: inviteModal.displayName || s.parentName,
                                        phone: inviteModal.phone || s.parentPhone || '',
                                      });
                                    }
                                  )
                                }
                              />
                              <span className="truncate font-medium text-slate-800">
                                {s.fullName}
                              </span>
                            </span>
                            <span className="text-[10px] text-slate-500 shrink-0">
                              {s.classId} · {s.parentName}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={inviteModal.active}
                  onChange={(e) => setInviteModal({ ...inviteModal, active: e.target.checked })}
                />
                <span>Pemetaan aktif (izinkan login)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setInviteModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#004aad] hover:bg-[#003b8c] disabled:opacity-60 text-white font-semibold"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pemetaan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add/Edit Direct users/{uid} */}
      {userModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 shrink-0">
              <h3 className="text-sm font-semibold text-slate-900">
                {userModal.isNew
                  ? 'Input Manual Dokumen users/{uid}'
                  : `Edit Akun ${userModal.displayName}`}
              </h3>
              <button
                type="button"
                onClick={() => setUserModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="overflow-y-auto p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Firebase UID <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!userModal.isNew}
                  value={userModal.uid}
                  onChange={(e) => setUserModal({ ...userModal, uid: e.target.value })}
                  placeholder="Contoh: U7pZ82LaIOZ92dqMs7lpSTKiely1"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:border-[#004aad]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={userModal.email}
                    onChange={(e) => setUserModal({ ...userModal, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Lengkap <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={userModal.displayName}
                    onChange={(e) => setUserModal({ ...userModal, displayName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role</label>
                  <select
                    value={userModal.role}
                    disabled={currentUser?.uid === userModal.uid}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setUserModal({
                        ...userModal,
                        role: nextRole,
                        assignedClassId:
                          nextRole === 'teacher'
                            ? userModal.assignedClassId || classOptions[0] || ''
                            : '',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 disabled:bg-slate-50 focus:outline-none focus:border-[#004aad]"
                  >
                    <option value="teacher">Wali Kelas (teacher)</option>
                    <option value="parent">Wali Murid (parent)</option>
                    {!userModal.isNew && userModal.role === 'admin' && (
                      <option value="admin">Admin</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. WhatsApp</label>
                  <input
                    type="text"
                    value={userModal.phone}
                    onChange={(e) => setUserModal({ ...userModal, phone: e.target.value })}
                    placeholder="6281234567890"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              </div>

              {userModal.role === 'teacher' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kelas Binaan (`assignedClassId`) <span className="text-rose-600">*</span>
                  </label>
                  <ClassField
                    required
                    allowEmpty
                    emptyLabel="-- Pilih kelas --"
                    value={userModal.assignedClassId}
                    onChange={(val) =>
                      setUserModal({ ...userModal, assignedClassId: val })
                    }
                    options={classOptions}
                    selectClassName="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#004aad]"
                    inputClassName="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              )}

              {userModal.role === 'parent' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-700">
                      Tautkan Anak (`linkedStudentIds`) <span className="text-rose-600">*</span>
                    </label>
                    <span className="text-[11px] text-slate-500">
                      {userModal.linkedStudentIds.length}/10 dipilih
                    </span>
                  </div>
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama siswa, NIS, atau kelas..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                  />
                  <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {pickerStudents.map((s) => {
                      const checked = userModal.linkedStudentIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer ${
                            checked ? 'bg-[#E1F5FE]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleStudentInDraft(
                                  s.id,
                                  userModal.linkedStudentIds,
                                  (next) => setUserModal({ ...userModal, linkedStudentIds: next })
                                )
                              }
                            />
                            <span className="truncate font-medium text-slate-800">{s.fullName}</span>
                          </span>
                          <span className="text-[10px] text-slate-500 shrink-0">{s.classId}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  disabled={currentUser?.uid === userModal.uid}
                  checked={userModal.active}
                  onChange={(e) => setUserModal({ ...userModal, active: e.target.checked })}
                />
                <span>Akun aktif</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUserModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#004aad] hover:bg-[#003b8c] disabled:opacity-60 text-white font-semibold"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Approve Registration Request */}
      {approveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 shrink-0">
              <h3 className="text-sm font-semibold text-slate-900">
                Setujui Pendaftaran {roleText(approveModal.req.requestedRole)}
              </h3>
              <button
                type="button"
                onClick={() => setApproveModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmApprove} className="overflow-y-auto p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                  {formError}
                </div>
              )}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-900">{approveModal.req.displayName}</div>
                <div className="text-slate-600">{approveModal.req.email}</div>
                {approveModal.req.requestedRole === 'parent' && (
                  <div className="text-[11px] text-slate-500 mt-1">
                    Data diajukan: {approveModal.req.studentName || '-'} · NIS{' '}
                    {approveModal.req.studentNis || '-'} · NISN{' '}
                    {approveModal.req.studentNisn || '-'}
                  </div>
                )}
              </div>

              {approveModal.req.requestedRole === 'teacher' ? (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tetapkan Kelas Binaan (`assignedClassId`)
                  </label>
                  <ClassField
                    required
                    value={approveModal.assignedClassId}
                    onChange={(val) =>
                      setApproveModal({ ...approveModal, assignedClassId: val })
                    }
                    options={classOptions}
                    selectClassName="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#004aad]"
                    inputClassName="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-700">
                      Tautkan Siswa (`linkedStudentIds`)
                    </label>
                    <span className="text-[11px] text-slate-500">
                      {approveModal.linkedStudentIds.length}/10 dipilih
                    </span>
                  </div>
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama siswa, NIS, atau kelas..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                  />
                  <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {pickerStudents.map((s) => {
                      const checked = approveModal.linkedStudentIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer ${
                            checked ? 'bg-[#E1F5FE]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleStudentInDraft(
                                  s.id,
                                  approveModal.linkedStudentIds,
                                  (next) =>
                                    setApproveModal({ ...approveModal, linkedStudentIds: next })
                                )
                              }
                            />
                            <span className="truncate font-medium text-slate-800">{s.fullName}</span>
                          </span>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            {s.classId} · {s.nis}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catatan Persetujuan (opsional)
                </label>
                <input
                  value={approveModal.reviewNote}
                  onChange={(e) => setApproveModal({ ...approveModal, reviewNote: e.target.value })}
                  placeholder="Contoh: Diverifikasi oleh operator"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setApproveModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold"
                >
                  {saving ? 'Menyimpan...' : 'Setujui & Aktifkan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reject Registration Request */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleConfirmReject}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-5 space-y-4 text-xs shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Tolak Pendaftaran</h3>
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600">
              Tolak pengajuan dari <strong>{rejectModal.req.displayName}</strong> (
              {rejectModal.req.email})?
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Alasan Penolakan (tampil ke pendaftar)
              </label>
              <textarea
                rows={3}
                value={rejectModal.reviewNote}
                onChange={(e) => setRejectModal({ ...rejectModal, reviewNote: e.target.value })}
                placeholder="Misal: NIS/NISN tidak sesuai data madrasah."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#004aad]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-60"
              >
                Tolak Pengajuan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Teacher Spreadsheet Sync Modal */}
      {sheetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Spreadsheet Guru — {sheetModal.teacher.displayName}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Kelas binaan: <strong>{sheetModal.teacher.assignedClassId || '-'}</strong> · Default terhubung ke satu <strong>Spreadsheet Madrasah</strong> bersama (mode <em>merge</em>).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {!sheetModal.useCustom && (
                <div
                  className={`p-3 rounded-lg border text-[11px] ${
                    dataset.gasConfig.webAppUrl && dataset.gasConfig.sharedToken
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {dataset.gasConfig.webAppUrl && dataset.gasConfig.sharedToken
                    ? 'Menggunakan satu Spreadsheet Madrasah yang sudah tersimpan. Data akun guru & kelas ini langsung digabungkan ke file yang sama.'
                    : 'Spreadsheet Madrasah belum diatur di Pengaturan → Integrasi GAS.'}
                </div>
              )}

              <label className="flex items-start gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={sheetModal.autoSyncClass}
                  onChange={(e) =>
                    setSheetModal({ ...sheetModal, autoSyncClass: e.target.checked })
                  }
                  className="mt-0.5"
                />
                <span className="text-slate-700">
                  Sinkron otomatis saat guru ini menyimpan absensi / scan QR
                </span>
              </label>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sheetModal.autoSendWa}
                  onChange={(e) =>
                    setSheetModal({ ...sheetModal, autoSendWa: e.target.checked })
                  }
                  className="mt-0.5"
                />
                <span className="text-slate-700">
                  Kirim notifikasi WA otomatis wali murid
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer pt-2 border-t border-slate-100">
                <input
                  type="checkbox"
                  checked={sheetModal.useCustom}
                  onChange={(e) =>
                    setSheetModal({ ...sheetModal, useCustom: e.target.checked })
                  }
                />
                <span className="text-[11px] text-slate-600">
                  Gunakan Spreadsheet terpisah khusus guru ini (opsional)
                </span>
              </label>

              {sheetModal.useCustom && (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      URL Web App Google Apps Script (<code className="font-mono">/exec</code>)
                    </label>
                    <input
                      value={sheetModal.webAppUrl}
                      onChange={(e) =>
                        setSheetModal({ ...sheetModal, webAppUrl: e.target.value })
                      }
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Shared Token (<code className="font-mono text-[#004aad]">SHARED_TOKEN</code>)
                    </label>
                    <div className="relative">
                      <input
                        type={sheetModal.showToken ? 'text' : 'password'}
                        value={sheetModal.sharedToken}
                        onChange={(e) =>
                          setSheetModal({ ...sheetModal, sharedToken: e.target.value })
                        }
                        placeholder="Token rahasia sesuai Script Properties"
                        className="w-full pl-3 pr-9 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSheetModal({ ...sheetModal, showToken: !sheetModal.showToken })
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {sheetModal.showToken ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {sheetModal.resultMsg && (
              <div
                className={`p-3 rounded-lg border text-xs ${
                  sheetModal.resultOk === false
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-[#E1F5FE] border-sky-200 text-[#004aad]'
                }`}
              >
                {sheetModal.resultMsg}
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={sheetModal.busy}
                  onClick={async () => {
                    const target = sheetModal.useCustom
                      ? {
                          webAppUrl: sheetModal.webAppUrl,
                          sharedToken: sheetModal.sharedToken,
                        }
                      : getEffectiveGasConfig(sheetModal.teacher.uid);
                    setSheetModal((prev) => (prev ? { ...prev, busy: true, resultMsg: '' } : null));
                    await saveTeacherGasConfig(sheetModal.teacher.uid, {
                      classId: sheetModal.teacher.assignedClassId,
                      webAppUrl: sheetModal.useCustom ? sheetModal.webAppUrl : '',
                      sharedToken: sheetModal.useCustom ? sheetModal.sharedToken : '',
                      autoSyncClass: sheetModal.autoSyncClass,
                      autoSendWa: sheetModal.autoSendWa,
                    });
                    const res = await testGasConnection(target);
                    setSheetModal((prev) =>
                      prev
                        ? {
                            ...prev,
                            busy: false,
                            resultOk: res.ok,
                            resultMsg: res.ok
                              ? `${res.message || 'Koneksi berhasil.'}${res.spreadsheetName ? ` (${res.spreadsheetName})` : ''}`
                              : res.error || 'Koneksi gagal.',
                          }
                        : null
                    );
                    notify(
                      res.ok ? 'Koneksi Spreadsheet aktif.' : res.error || 'Koneksi gagal.',
                      res.ok ? 'success' : 'error'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#004aad] text-[#004aad] font-semibold hover:bg-[#E1F5FE] disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  Uji Koneksi
                </button>
                <button
                  type="button"
                  disabled={sheetModal.busy}
                  onClick={async () => {
                    const target = sheetModal.useCustom
                      ? {
                          webAppUrl: sheetModal.webAppUrl,
                          sharedToken: sheetModal.sharedToken,
                        }
                      : {
                          webAppUrl: dataset.gasConfig.webAppUrl,
                          sharedToken: dataset.gasConfig.sharedToken,
                        };
                    setSheetModal((prev) => (prev ? { ...prev, busy: true, resultMsg: '' } : null));
                    await saveTeacherGasConfig(sheetModal.teacher.uid, {
                      classId: sheetModal.teacher.assignedClassId,
                      webAppUrl: sheetModal.useCustom ? sheetModal.webAppUrl : '',
                      sharedToken: sheetModal.useCustom ? sheetModal.sharedToken : '',
                      autoSyncClass: sheetModal.autoSyncClass,
                      autoSendWa: sheetModal.autoSendWa,
                    });
                    const cls = sheetModal.teacher.assignedClassId || '';
                    const recs = dataset.attendanceRecords.filter((r) =>
                      cls ? r.classId === cls : true
                    );
                    const classStudents = dataset.students.filter((s) =>
                      cls ? s.classId === cls : true
                    );
                    const teacherRow = getEnrichedTeachersForGas().filter(
                      (t) =>
                        t.email?.toLowerCase() === sheetModal.teacher.email.toLowerCase() ||
                        (cls && t.assignedClassId === cls)
                    );
                    const [attRes, masterRes] = await Promise.all([
                      syncAttendanceToGas(target, recs, dataset.students, 'merge'),
                      backupAllToGas(target, classStudents, teacherRow, 'merge'),
                    ]);
                    const allOk = attRes.ok && masterRes.ok;
                    if (allOk) {
                      const statusText = `Tersinkron ke Spreadsheet: ${attRes.synced ?? recs.length} absensi & ${masterRes.students ?? classStudents.length} siswa kelas ${cls || '-'}.`;
                      await saveTeacherGasConfig(sheetModal.teacher.uid, {
                        classId: cls,
                        webAppUrl: sheetModal.useCustom ? sheetModal.webAppUrl : '',
                        sharedToken: sheetModal.useCustom ? sheetModal.sharedToken : '',
                        autoSyncClass: sheetModal.autoSyncClass,
                        autoSendWa: sheetModal.autoSendWa,
                        lastSyncAt: new Date().toISOString(),
                        lastSyncStatus: statusText,
                      });
                      setSheetModal((prev) =>
                        prev ? { ...prev, busy: false, resultOk: true, resultMsg: statusText } : null
                      );
                      notify(`Data guru & kelas ${cls} berhasil digabungkan ke Spreadsheet.`);
                    } else {
                      const errText = attRes.error || masterRes.error || 'Sinkronisasi gagal.';
                      setSheetModal((prev) =>
                        prev ? { ...prev, busy: false, resultOk: false, resultMsg: errText } : null
                      );
                      notify(errText, 'error');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sheetModal.busy ? 'animate-spin' : ''}`} />
                  Sinkron Kelas
                </button>
              </div>
              <button
                type="button"
                disabled={sheetModal.busy}
                onClick={async () => {
                  setSheetModal((prev) => (prev ? { ...prev, busy: true } : null));
                  const res = await saveTeacherGasConfig(sheetModal.teacher.uid, {
                    classId: sheetModal.teacher.assignedClassId,
                    webAppUrl: sheetModal.useCustom ? sheetModal.webAppUrl : '',
                    sharedToken: sheetModal.useCustom ? sheetModal.sharedToken : '',
                    autoSyncClass: sheetModal.autoSyncClass,
                    autoSendWa: sheetModal.autoSendWa,
                  });
                  setSheetModal((prev) => (prev ? { ...prev, busy: false } : null));
                  if (res.ok) {
                    notify('Preferensi Spreadsheet guru berhasil disimpan.');
                    setSheetModal(null);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#004aad] text-white font-semibold hover:bg-[#0056B3] disabled:opacity-60"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
