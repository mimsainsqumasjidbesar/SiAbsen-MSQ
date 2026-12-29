import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  FileSpreadsheet,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Student, Teacher } from '../types';
import {
  CLASS_LIST,
  buildWaLink,
  generateQrToken,
  normalizePhoneWa,
  slugId,
} from '../lib/utils';
import {
  downloadStudentTemplate,
  downloadTeacherTemplate,
  exportStudentsExcel,
  exportTeachersExcel,
  parseStudentsFile,
  parseTeachersFile,
  type ParsedStudentRow,
  type ParsedTeacherRow,
} from '../lib/excel';
import { AvatarInitials } from './AvatarInitials';
import { ClassField } from './ClassField';

export function DataMasterView() {
  const {
    currentUser,
    dataset,
    availableClasses,
    saveStudent,
    importStudentsBatch,
    deleteStudent,
    saveTeacher,
    importTeachersBatch,
    deleteTeacher,
    notify,
  } = useApp();

  const isTeacher = currentUser?.role === 'teacher';
  const teacherClass = (currentUser?.assignedClassId || '').trim();
  const teacherMissingClass = isTeacher && !teacherClass;

  const [tab, setTab] = useState<'students' | 'teachers'>('students');
  const activeTab: 'students' | 'teachers' = isTeacher ? 'students' : tab;
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const effectiveClassFilter = isTeacher ? teacherClass || '__NONE__' : classFilter;

  // Student modal state
  const [studentModal, setStudentModal] = useState<Student | null>(null);
  const [teacherModal, setTeacherModal] = useState<Teacher | null>(null);

  // Excel import preview modal
  const [stuImportRows, setStuImportRows] = useState<ParsedStudentRow[] | null>(null);
  const [tchImportRows, setTchImportRows] = useState<ParsedTeacherRow[] | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);

  const classOptions = Array.from(new Set([...CLASS_LIST, ...availableClasses])).sort();

  const visibleStudentsCount = useMemo(
    () =>
      isTeacher
        ? teacherClass
          ? dataset.students.filter((s) => s.classId === teacherClass).length
          : 0
        : dataset.students.length,
    [dataset.students, isTeacher, teacherClass]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.students
      .filter((s) => (effectiveClassFilter === 'ALL' ? true : s.classId === effectiveClassFilter))
      .filter(
        (s) =>
          !q ||
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.parentName.toLowerCase().includes(q)
      )
      .sort((a, b) => a.classId.localeCompare(b.classId) || a.fullName.localeCompare(b.fullName));
  }, [dataset.students, effectiveClassFilter, search]);

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.teachers.filter(
      (t) =>
        !q ||
        t.fullName.toLowerCase().includes(q) ||
        t.position.toLowerCase().includes(q) ||
        (t.assignedClassId || '').toLowerCase().includes(q)
    );
  }, [dataset.teachers, search]);

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setUpdateExisting(false);
      if (activeTab === 'students') {
        if (teacherMissingClass) {
          notify('Kelas binaan akun guru Anda belum diatur oleh Admin.', 'error');
          return;
        }
        const parsed = await parseStudentsFile(
          file,
          dataset.students,
          classOptions,
          isTeacher ? teacherClass : undefined
        );
        if (parsed.length === 0) {
          notify('File Excel kosong atau tidak memiliki data siswa.', 'error');
          return;
        }
        setStuImportRows(parsed);
      } else {
        const parsed = await parseTeachersFile(file, dataset.teachers);
        if (parsed.length === 0) {
          notify('File Excel kosong atau tidak memiliki data guru.', 'error');
          return;
        }
        setTchImportRows(parsed);
      }
    } catch {
      notify('Gagal membaca file Excel/CSV. Pastikan format sesuai template.', 'error');
    }
  };

  const confirmStudentImport = async () => {
    if (!stuImportRows) return;
    const valid = stuImportRows
      .filter((r) => r.errors.length === 0 && (updateExisting || !r.isDuplicateExisting))
      .map((r) => r.student);
    if (valid.length === 0) {
      notify('Tidak ada baris valid untuk diimpor.', 'error');
      return;
    }
    try {
      await importStudentsBatch(valid);
      setStuImportRows(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      notify(
        msg.toLowerCase().includes('permission')
          ? 'Izin ditolak saat mengimpor data siswa. Pastikan kelas binaan sesuai dan aturan database sudah aktif.'
          : 'Gagal menyimpan data impor siswa ke server.',
        'error'
      );
    }
  };

  const confirmTeacherImport = async () => {
    if (!tchImportRows) return;
    const valid = tchImportRows
      .filter((r) => r.errors.length === 0 && (updateExisting || !r.isDuplicateExisting))
      .map((r) => r.teacher);
    if (valid.length === 0) {
      notify('Tidak ada baris valid untuk diimpor.', 'error');
      return;
    }
    await importTeachersBatch(valid);
    setTchImportRows(null);
  };

  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentModal) return;
    const cleanClassId = (isTeacher ? teacherClass : studentModal.classId).trim().slice(0, 40);
    if (!cleanClassId) {
      notify('Kelas siswa wajib diisi.', 'error');
      return;
    }
    const phone = normalizePhoneWa(studentModal.parentPhone);
    try {
      await saveStudent({
        ...studentModal,
        classId: cleanClassId,
        parentPhone: phone,
        qrToken: studentModal.qrToken || generateQrToken(studentModal.nis, cleanClassId),
      });
      setStudentModal(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data siswa.';
      notify(msg.includes('permission') ? 'Izin ditolak saat menyimpan data siswa. Pastikan kelas binaan sesuai.' : 'Gagal menyimpan data siswa ke server.', 'error');
    }
  };

  const handleSaveTeacher = async (e: FormEvent) => {
    e.preventDefault();
    if (!teacherModal) return;
    await saveTeacher({
      ...teacherModal,
      assignedClassId: (teacherModal.assignedClassId || '').trim().slice(0, 40),
      phone: normalizePhoneWa(teacherModal.phone),
    });
    setTeacherModal(null);
  };

  return (
    <div className="space-y-5">
      {teacherMissingClass && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-xs">
          Akun guru Anda belum memiliki <strong>Kelas Binaan</strong>. Hubungi Admin Madrasah agar menetapkan kelas binaan pada menu Kelola Akun Login sebelum menambahkan atau mengimpor siswa.
        </div>
      )}

      {/* Top toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isTeacher ? (
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Data Siswa Kelas {teacherClass || '-'} ({visibleStudentsCount})
              </h2>
              <p className="text-[11px] text-slate-500">
                Penambahan, perubahan, atau import Excel otomatis tersinkron ke akun Admin.
              </p>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setTab('students')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold ${
                  activeTab === 'students' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
                }`}
              >
                Data Siswa ({visibleStudentsCount})
              </button>
              <button
                type="button"
                onClick={() => setTab('teachers')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold ${
                  activeTab === 'teachers' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
                }`}
              >
                Guru & Wali Kelas ({dataset.teachers.length})
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                activeTab === 'students'
                  ? downloadStudentTemplate(isTeacher ? teacherClass : undefined)
                  : downloadTeacherTemplate()
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Template Excel
            </button>

            <label
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#004aad] text-[#004aad] text-xs font-semibold ${
                teacherMissingClass
                  ? 'opacity-50 pointer-events-none'
                  : 'hover:bg-[#E1F5FE] cursor-pointer'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Import .xlsx
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                disabled={teacherMissingClass}
                onChange={(e) => void handleImportFile(e)}
              />
            </label>

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'students') {
                  const exportLabel = isTeacher ? `Kelas_${teacherClass || 'Guru'}` : classFilter;
                  exportStudentsExcel(filteredStudents, exportLabel);
                  notify(`Export ${filteredStudents.length} data siswa berhasil diunduh.`);
                } else {
                  exportTeachersExcel(filteredTeachers);
                  notify(`Export ${filteredTeachers.length} data guru berhasil diunduh.`);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
            >
              <Download className="w-3.5 h-3.5" />
              Export .xlsx
            </button>

            <button
              type="button"
              disabled={teacherMissingClass}
              onClick={() => {
                const nowIso = new Date().toISOString();
                if (activeTab === 'students') {
                  setStudentModal({
                    id: slugId('stu'),
                    nis: '',
                    nisn: '',
                    fullName: '',
                    gender: 'L',
                    classId: isTeacher ? teacherClass : '1A',
                    parentName: '',
                    parentPhone: '628',
                    qrToken: '',
                    status: 'aktif',
                    updatedAt: nowIso,
                  });
                } else {
                  setTeacherModal({
                    id: slugId('tch'),
                    nip: '',
                    fullName: '',
                    phone: '628',
                    position: 'Wali Kelas',
                    assignedClassId: '',
                    active: true,
                    updatedAt: nowIso,
                  });
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3] disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {activeTab === 'students' ? 'Tambah Siswa' : 'Tambah Guru'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === 'students'
                  ? 'Cari nama, NIS, atau wali murid...'
                  : 'Cari nama guru atau jabatan...'
              }
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          {activeTab === 'students' && !isTeacher && (
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Kelas</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          )}
          {activeTab === 'students' && isTeacher && teacherClass && (
            <span className="px-3 py-2 text-xs font-semibold text-[#004aad] bg-[#E1F5FE] border border-sky-200 rounded-lg">
              Kelas Binaan: {teacherClass}
            </span>
          )}
        </div>
      </div>

      {/* Tables */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {activeTab === 'students' ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-3 text-left font-semibold">Siswa</th>
                <th className="px-4 py-3 text-left font-semibold">NIS / NISN</th>
                <th className="px-4 py-3 text-center font-semibold">Kelas</th>
                <th className="px-4 py-3 text-left font-semibold">Wali Murid</th>
                <th className="px-4 py-3 text-left font-semibold">QR Token</th>
                <th className="px-4 py-3 text-center font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    Belum ada data siswa yang ditampilkan. Klik <strong>Tambah Siswa</strong> atau <strong>Import .xlsx</strong> untuk menambahkan.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <AvatarInitials name={stu.fullName} size="sm" />
                        <div>
                          <div className="font-semibold text-slate-900">{stu.fullName}</div>
                          <div className="text-[11px] text-slate-500">
                            {stu.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">
                      <div>{stu.nis}</div>
                      <div className="text-[11px] text-slate-400">{stu.nisn || '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-[#004aad]">
                      {stu.classId}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{stu.parentName}</div>
                      <a
                        href={buildWaLink(stu.parentPhone, `Assalamu'alaikum Wr. Wb. Bapak/Ibu ${stu.parentName}`)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline tabular-nums"
                      >
                        <MessageCircle className="w-3 h-3" />
                        {stu.parentPhone}
                      </a>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">{stu.qrToken}</td>
                    <td className="px-4 py-3 text-center capitalize text-slate-700">{stu.status}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setStudentModal(stu)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#004aad] hover:bg-[#E1F5FE]"
                        title="Edit siswa"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {!isTeacher && (
                        <button
                          type="button"
                          onClick={() => void deleteStudent(stu.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 ml-1"
                          title="Hapus siswa"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-3 text-left font-semibold">Guru / Tenaga Kependidikan</th>
                <th className="px-4 py-3 text-left font-semibold">NIP / NBM</th>
                <th className="px-4 py-3 text-left font-semibold">Jabatan</th>
                <th className="px-4 py-3 text-center font-semibold">Kelas Binaan</th>
                <th className="px-4 py-3 text-left font-semibold">WhatsApp</th>
                <th className="px-4 py-3 text-center font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTeachers.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <AvatarInitials name={t.fullName} size="sm" />
                      <span className="font-semibold text-slate-900">{t.fullName}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-600">{t.nip || '-'}</td>
                  <td className="px-4 py-3 text-slate-800">{t.position}</td>
                  <td className="px-4 py-3 text-center font-semibold text-[#004aad]">
                    {t.assignedClassId || '-'}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-700">{t.phone}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={t.active ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                      {t.active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setTeacherModal(t)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-[#004aad] hover:bg-[#E1F5FE]"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteTeacher(t.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 ml-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Student Modal */}
      {studentModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setStudentModal(null)}
        >
          <form
            onSubmit={handleSaveStudent}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-lg w-full p-5 space-y-4 border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Form Data Siswa</h3>
              <button type="button" onClick={() => setStudentModal(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">NIS</label>
                <input
                  required
                  value={studentModal.nis}
                  onChange={(e) => setStudentModal({ ...studentModal, nis: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">NISN (opsional)</label>
                <input
                  value={studentModal.nisn || ''}
                  onChange={(e) => setStudentModal({ ...studentModal, nisn: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  required
                  value={studentModal.fullName}
                  onChange={(e) => setStudentModal({ ...studentModal, fullName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal Lahir Siswa</label>
                <input
                  type="date"
                  value={studentModal.birthDate || ''}
                  onChange={(e) => setStudentModal({ ...studentModal, birthDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jenis Kelamin</label>
                <select
                  value={studentModal.gender}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, gender: e.target.value as 'L' | 'P' })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kelas</label>
                {isTeacher ? (
                  <input
                    readOnly
                    value={teacherClass}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-700 font-semibold"
                  />
                ) : (
                  <ClassField
                    required
                    value={studentModal.classId}
                    onChange={(val) => setStudentModal({ ...studentModal, classId: val })}
                    options={classOptions}
                    prefixLabel=""
                    placeholder="Contoh: 1C atau 4 Tahfidz"
                  />
                )}
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Wali Murid</label>
                <input
                  required
                  value={studentModal.parentName}
                  onChange={(e) => setStudentModal({ ...studentModal, parentName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">No. WA Wali (628...)</label>
                <input
                  required
                  value={studentModal.parentPhone}
                  onChange={(e) => setStudentModal({ ...studentModal, parentPhone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={studentModal.status}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      status: e.target.value as Student['status'],
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="aktif">Aktif</option>
                  <option value="lulus">Lulus</option>
                  <option value="pindah">Pindah</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">QR Token (auto)</label>
                <input
                  value={studentModal.qrToken}
                  onChange={(e) => setStudentModal({ ...studentModal, qrToken: e.target.value })}
                  placeholder="Otomatis jika dikosongkan"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudentModal(null)}
                className="px-3.5 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#004aad] text-white text-xs font-semibold rounded-lg hover:bg-[#0056B3]"
              >
                Simpan Siswa
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Teacher Modal */}
      {teacherModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setTeacherModal(null)}
        >
          <form
            onSubmit={handleSaveTeacher}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 border border-slate-200"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Form Data Guru</h3>
              <button type="button" onClick={() => setTeacherModal(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">NIP / NBM (opsional)</label>
                <input
                  value={teacherModal.nip || ''}
                  onChange={(e) => setTeacherModal({ ...teacherModal, nip: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  required
                  value={teacherModal.fullName}
                  onChange={(e) => setTeacherModal({ ...teacherModal, fullName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nomor WA (628...)</label>
                <input
                  required
                  value={teacherModal.phone}
                  onChange={(e) => setTeacherModal({ ...teacherModal, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jabatan</label>
                <input
                  required
                  value={teacherModal.position}
                  onChange={(e) => setTeacherModal({ ...teacherModal, position: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kelas Binaan (opsional)</label>
                <ClassField
                  allowEmpty
                  emptyLabel="Tidak Ada"
                  value={teacherModal.assignedClassId || ''}
                  onChange={(val) => setTeacherModal({ ...teacherModal, assignedClassId: val })}
                  options={classOptions}
                  placeholder="Contoh: 1C atau 4 Tahfidz"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={teacherModal.active}
                  onChange={(e) => setTeacherModal({ ...teacherModal, active: e.target.checked })}
                />
                <span>Status Aktif</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTeacherModal(null)}
                className="px-3.5 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#004aad] text-white text-xs font-semibold rounded-lg hover:bg-[#0056B3]"
              >
                Simpan Guru
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import Preview Modal — Students */}
      {stuImportRows && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setStuImportRows(null)}
        >
          <div
            className="bg-white rounded-xl max-w-3xl w-full p-5 space-y-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Pratinjau Import Data Siswa
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {stuImportRows.filter((r) => r.errors.length === 0 && !r.isDuplicateExisting).length} baru ·{' '}
                  {stuImportRows.filter((r) => r.errors.length === 0 && r.isDuplicateExisting).length} duplikat NIS ·{' '}
                  {stuImportRows.filter((r) => r.errors.length > 0).length} perlu perbaikan
                </p>
              </div>
              <button type="button" onClick={() => setStuImportRows(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            {isTeacher && teacherClass && (
              <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-xs text-[#004aad]">
                Seluruh baris pada file Excel otomatis dimasukkan ke kelas binaan Anda: <strong>Kelas {teacherClass}</strong> dan langsung tersinkron ke akun Admin.
              </div>
            )}
            {stuImportRows.some((r) => r.errors.length === 0 && r.isDuplicateExisting) && (
              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#E1F5FE] border border-sky-200 text-xs text-[#004aad] cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                />
                <span>Perbarui data siswa yang sudah ada jika NIS sama</span>
              </label>
            )}
            <div className="overflow-auto flex-1 border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="p-2 text-left">Baris</th>
                    <th className="p-2 text-left">NIS</th>
                    <th className="p-2 text-left">Nama</th>
                    <th className="p-2 text-center">Kls</th>
                    <th className="p-2 text-left">WA</th>
                    <th className="p-2 text-left">Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stuImportRows.map((r) => (
                    <tr
                      key={r.rowIndex}
                      className={
                        r.errors.length > 0
                          ? 'bg-rose-50'
                          : r.isDuplicateExisting
                            ? 'bg-amber-50/70'
                            : ''
                      }
                    >
                      <td className="p-2 tabular-nums">{r.rowIndex}</td>
                      <td className="p-2 tabular-nums">{r.student.nis}</td>
                      <td className="p-2">{r.student.fullName}</td>
                      <td className="p-2 text-center">{r.student.classId}</td>
                      <td className="p-2 tabular-nums">{r.student.parentPhone}</td>
                      <td className="p-2">
                        {r.errors.length > 0 ? (
                          <span className="text-rose-700">{r.errors.join(', ')}</span>
                        ) : r.isDuplicateExisting ? (
                          <span className="text-amber-800 font-medium">
                            {updateExisting ? 'Akan diperbarui' : 'Dilewati (NIS ada)'}
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-medium">Siap</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStuImportRows(null)}
                className="px-3.5 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void confirmStudentImport()}
                className="px-4 py-2 bg-[#004aad] text-white text-xs font-semibold rounded-lg hover:bg-[#0056B3]"
              >
                Simpan Baris Valid
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Preview Modal — Teachers */}
      {tchImportRows && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setTchImportRows(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full p-5 space-y-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Pratinjau Import Data Guru
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {tchImportRows.filter((r) => r.errors.length === 0 && !r.isDuplicateExisting).length} baru ·{' '}
                  {tchImportRows.filter((r) => r.errors.length === 0 && r.isDuplicateExisting).length} duplikat ·{' '}
                  {tchImportRows.filter((r) => r.errors.length > 0).length} error
                </p>
              </div>
              <button type="button" onClick={() => setTchImportRows(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            {tchImportRows.some((r) => r.errors.length === 0 && r.isDuplicateExisting) && (
              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#E1F5FE] border border-sky-200 text-xs text-[#004aad] cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                />
                <span>Perbarui data guru yang sudah ada jika NIP/Nama sama</span>
              </label>
            )}
            <div className="overflow-auto flex-1 border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="p-2 text-left">Baris</th>
                    <th className="p-2 text-left">Nama</th>
                    <th className="p-2 text-left">Jabatan</th>
                    <th className="p-2 text-left">WA</th>
                    <th className="p-2 text-left">Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tchImportRows.map((r) => (
                    <tr
                      key={r.rowIndex}
                      className={
                        r.errors.length > 0
                          ? 'bg-rose-50'
                          : r.isDuplicateExisting
                            ? 'bg-amber-50/70'
                            : ''
                      }
                    >
                      <td className="p-2 tabular-nums">{r.rowIndex}</td>
                      <td className="p-2">{r.teacher.fullName}</td>
                      <td className="p-2">{r.teacher.position}</td>
                      <td className="p-2 tabular-nums">{r.teacher.phone}</td>
                      <td className="p-2">
                        {r.errors.length > 0 ? (
                          <span className="text-rose-700">{r.errors.join(', ')}</span>
                        ) : r.isDuplicateExisting ? (
                          <span className="text-amber-800 font-medium">
                            {updateExisting ? 'Akan diperbarui' : 'Dilewati (sudah ada)'}
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-medium">Siap</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTchImportRows(null)}
                className="px-3.5 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void confirmTeacherImport()}
                className="px-4 py-2 bg-[#004aad] text-white text-xs font-semibold rounded-lg hover:bg-[#0056B3]"
              >
                Simpan Baris Valid
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
