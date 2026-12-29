import { useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CLASS_LIST } from '../lib/utils';
import {
  downloadStudentTemplate,
  downloadTeacherTemplate,
  exportMasterWorkbookExcel,
  exportStudentsExcel,
  exportTeachersExcel,
  parseStudentsFile,
  parseTeachersFile,
  type ParsedStudentRow,
  type ParsedTeacherRow,
} from '../lib/excel';

export function ExcelTransferView() {
  const {
    dataset,
    availableClasses,
    importStudentsBatch,
    importTeachersBatch,
    notify,
  } = useApp();

  const classOptions = Array.from(new Set([...CLASS_LIST, ...availableClasses])).sort();
  const [exportClass, setExportClass] = useState<string>('ALL');
  const [updateExisting, setUpdateExisting] = useState<boolean>(false);
  const [stuPreview, setStuPreview] = useState<ParsedStudentRow[] | null>(null);
  const [tchPreview, setTchPreview] = useState<ParsedTeacherRow[] | null>(null);

  const filteredExportStudents = dataset.students.filter((s) =>
    exportClass === 'ALL' ? true : s.classId === exportClass
  );

  const handleStudentFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseStudentsFile(file, dataset.students, classOptions);
      if (parsed.length === 0) {
        notify('File Excel kosong atau tidak memiliki baris data siswa.', 'error');
        return;
      }
      setUpdateExisting(false);
      setStuPreview(parsed);
    } catch {
      notify('Gagal membaca file Excel siswa. Gunakan template .xlsx yang disediakan.', 'error');
    }
  };

  const handleTeacherFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseTeachersFile(file, dataset.teachers);
      if (parsed.length === 0) {
        notify('File Excel kosong atau tidak memiliki baris data guru.', 'error');
        return;
      }
      setUpdateExisting(false);
      setTchPreview(parsed);
    } catch {
      notify('Gagal membaca file Excel guru. Gunakan template .xlsx yang disediakan.', 'error');
    }
  };

  const confirmStudentImport = async () => {
    if (!stuPreview) return;
    const ready = stuPreview.filter(
      (r) => r.errors.length === 0 && (updateExisting || !r.isDuplicateExisting)
    );
    if (ready.length === 0) {
      notify('Tidak ada baris valid baru untuk disimpan.', 'error');
      return;
    }
    await importStudentsBatch(ready.map((r) => r.student));
    setStuPreview(null);
  };

  const confirmTeacherImport = async () => {
    if (!tchPreview) return;
    const ready = tchPreview.filter(
      (r) => r.errors.length === 0 && (updateExisting || !r.isDuplicateExisting)
    );
    if (ready.length === 0) {
      notify('Tidak ada baris valid baru untuk disimpan.', 'error');
      return;
    }
    await importTeachersBatch(ready.map((r) => r.teacher));
    setTchPreview(null);
  };

  const stuCounts = stuPreview
    ? {
        fresh: stuPreview.filter((r) => r.errors.length === 0 && !r.isDuplicateExisting).length,
        dup: stuPreview.filter((r) => r.errors.length === 0 && r.isDuplicateExisting).length,
        err: stuPreview.filter((r) => r.errors.length > 0).length,
      }
    : null;

  const tchCounts = tchPreview
    ? {
        fresh: tchPreview.filter((r) => r.errors.length === 0 && !r.isDuplicateExisting).length,
        dup: tchPreview.filter((r) => r.errors.length === 0 && r.isDuplicateExisting).length,
        err: tchPreview.filter((r) => r.errors.length > 0).length,
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Combined export bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Import & Export Data Master (.xlsx / .csv)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Unggah massal data siswa dan guru dari Excel dengan validasi otomatis, atau unduh seluruh data untuk arsip dan pembaruan ulang.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            exportMasterWorkbookExcel(dataset.students, dataset.teachers);
            notify('File gabungan Data Siswa & Guru (.xlsx) berhasil diunduh.');
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3] whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Export Semua (2 Sheet)
        </button>
      </div>

      {/* Two side-by-side panels */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Students Excel Panel */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Data Siswa</h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {dataset.students.length} siswa terdaftar · Tanpa foto profil
              </p>
            </div>
            <FileSpreadsheet className="w-5 h-5 text-[#004aad] shrink-0" />
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700">1. Unduh Template atau Export</div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadStudentTemplate();
                  notify('Template Excel Data Siswa berhasil diunduh.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Template .xlsx
              </button>

              <select
                value={exportClass}
                onChange={(e) => setExportClass(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="ALL">Semua Kelas</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    Kelas {c}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  exportStudentsExcel(filteredExportStudents, exportClass);
                  notify(`Export ${filteredExportStudents.length} data siswa berhasil diunduh.`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
              >
                <Download className="w-3.5 h-3.5" />
                Export Siswa ({filteredExportStudents.length})
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-700">2. Import Massal dari Excel</div>
            <label className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/70 hover:bg-[#E1F5FE]/40 hover:border-[#004aad] transition-colors cursor-pointer text-center">
              <Upload className="w-6 h-6 text-[#004aad]" />
              <span className="text-sm font-semibold text-slate-900">
                Pilih File Excel Data Siswa
              </span>
              <span className="text-xs text-slate-500">
                Mendukung .xlsx, .xls, dan .csv · Cek duplikat NIS & format WA otomatis
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => void handleStudentFile(e)}
              />
            </label>
          </div>
        </section>

        {/* Teachers Excel Panel */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Data Guru & Wali Kelas</h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {dataset.teachers.length} guru terdaftar · Tanpa foto profil
              </p>
            </div>
            <FileSpreadsheet className="w-5 h-5 text-[#004aad] shrink-0" />
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700">1. Unduh Template atau Export</div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadTeacherTemplate();
                  notify('Template Excel Data Guru berhasil diunduh.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Template .xlsx
              </button>

              <button
                type="button"
                onClick={() => {
                  exportTeachersExcel(dataset.teachers);
                  notify(`Export ${dataset.teachers.length} data guru berhasil diunduh.`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
              >
                <Download className="w-3.5 h-3.5" />
                Export Guru ({dataset.teachers.length})
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-700">2. Import Massal dari Excel</div>
            <label className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/70 hover:bg-[#E1F5FE]/40 hover:border-[#004aad] transition-colors cursor-pointer text-center">
              <Upload className="w-6 h-6 text-[#004aad]" />
              <span className="text-sm font-semibold text-slate-900">
                Pilih File Excel Data Guru
              </span>
              <span className="text-xs text-slate-500">
                Mendukung .xlsx, .xls, dan .csv · Cek duplikat NIP/NBM & format WA otomatis
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => void handleTeacherFile(e)}
              />
            </label>
          </div>
        </section>
      </div>

      {/* Format guide strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Catatan Validasi & Pembaruan Ulang
        </h3>
        <div className="grid sm:grid-cols-3 gap-4 text-xs text-slate-600 leading-relaxed">
          <div className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>Nomor WhatsApp format 08... otomatis dikonversi ke format standar 628...</span>
          </div>
          <div className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>File hasil export bisa diedit di Excel lalu diimpor kembali untuk pembaruan massal.</span>
          </div>
          <div className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>Baris kosong di akhir file otomatis dilewati dan data bermasalah ditandai merah.</span>
          </div>
        </div>
      </div>

      {/* Import Preview Modal — Students */}
      {stuPreview && stuCounts && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setStuPreview(null)}
        >
          <div
            className="bg-white rounded-xl max-w-4xl w-full p-5 space-y-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Pratinjau Import Data Siswa
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  Baru: {stuCounts.fresh} · Duplikat NIS: {stuCounts.dup} · Error: {stuCounts.err}
                </p>
              </div>
              <button type="button" onClick={() => setStuPreview(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {stuCounts.dup > 0 && (
              <label className="flex items-center gap-2 p-3 rounded-lg bg-[#E1F5FE] border border-sky-200 text-xs text-[#004aad] cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                />
                <span>
                  Perbarui data siswa yang sudah ada apabila NIS sama ({stuCounts.dup} baris)
                </span>
              </label>
            )}

            <div className="overflow-auto flex-1 border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 sticky top-0">
                  <tr>
                    <th className="p-2.5 text-left">Baris</th>
                    <th className="p-2.5 text-left">NIS</th>
                    <th className="p-2.5 text-left">Nama Lengkap</th>
                    <th className="p-2.5 text-center">Kls</th>
                    <th className="p-2.5 text-left">Wali & WA</th>
                    <th className="p-2.5 text-left">Status Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stuPreview.map((r) => (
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
                      <td className="p-2.5 tabular-nums">{r.rowIndex}</td>
                      <td className="p-2.5 tabular-nums">{r.student.nis}</td>
                      <td className="p-2.5 font-medium">{r.student.fullName}</td>
                      <td className="p-2.5 text-center">{r.student.classId}</td>
                      <td className="p-2.5 tabular-nums">
                        {r.student.parentName} · {r.student.parentPhone}
                      </td>
                      <td className="p-2.5">
                        {r.errors.length > 0 ? (
                          <span className="text-rose-700">{r.errors.join(', ')}</span>
                        ) : r.isDuplicateExisting ? (
                          <span className="text-amber-800 font-medium">
                            {updateExisting ? 'Akan diperbarui' : 'Dilewati (NIS sudah ada)'}
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-medium">Siap ditambah</span>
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
                onClick={() => setStuPreview(null)}
                className="px-3.5 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void confirmStudentImport()}
                className="px-4 py-2 bg-[#004aad] text-white text-xs font-semibold rounded-lg hover:bg-[#0056B3]"
              >
                Simpan ({updateExisting ? stuCounts.fresh + stuCounts.dup : stuCounts.fresh} Baris)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Preview Modal — Teachers */}
      {tchPreview && tchCounts && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setTchPreview(null)}
        >
          <div
            className="bg-white rounded-xl max-w-4xl w-full p-5 space-y-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Pratinjau Import Data Guru
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  Baru: {tchCounts.fresh} · Duplikat NIP/Nama: {tchCounts.dup} · Error: {tchCounts.err}
                </p>
              </div>
              <button type="button" onClick={() => setTchPreview(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {tchCounts.dup > 0 && (
              <label className="flex items-center gap-2 p-3 rounded-lg bg-[#E1F5FE] border border-sky-200 text-xs text-[#004aad] cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                />
                <span>
                  Perbarui data guru yang sudah ada apabila NIP/Nama sama ({tchCounts.dup} baris)
                </span>
              </label>
            )}

            <div className="overflow-auto flex-1 border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 sticky top-0">
                  <tr>
                    <th className="p-2.5 text-left">Baris</th>
                    <th className="p-2.5 text-left">NIP/NBM</th>
                    <th className="p-2.5 text-left">Nama Lengkap</th>
                    <th className="p-2.5 text-left">Jabatan / Kelas</th>
                    <th className="p-2.5 text-left">WA</th>
                    <th className="p-2.5 text-left">Status Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tchPreview.map((r) => (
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
                      <td className="p-2.5 tabular-nums">{r.rowIndex}</td>
                      <td className="p-2.5 tabular-nums">{r.teacher.nip || '-'}</td>
                      <td className="p-2.5 font-medium">{r.teacher.fullName}</td>
                      <td className="p-2.5">
                        {r.teacher.position}
                        {r.teacher.assignedClassId ? ` (${r.teacher.assignedClassId})` : ''}
                      </td>
                      <td className="p-2.5 tabular-nums">{r.teacher.phone}</td>
                      <td className="p-2.5">
                        {r.errors.length > 0 ? (
                          <span className="text-rose-700">{r.errors.join(', ')}</span>
                        ) : r.isDuplicateExisting ? (
                          <span className="text-amber-800 font-medium">
                            {updateExisting ? 'Akan diperbarui' : 'Dilewati (sudah ada)'}
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-medium">Siap ditambah</span>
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
                onClick={() => setTchPreview(null)}
                className="px-3.5 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void confirmTeacherImport()}
                className="px-4 py-2 bg-[#004aad] text-white text-xs font-semibold rounded-lg hover:bg-[#0056B3]"
              >
                Simpan ({updateExisting ? tchCounts.fresh + tchCounts.dup : tchCounts.fresh} Baris)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
