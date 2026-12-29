import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, Eye, FileUp, Link2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LeaveRequest } from '../types';
import { compressImageFile, formatDateId, todayIso } from '../lib/utils';

export function LeaveRequestsView() {
  const {
    currentUser,
    dataset,
    visibleStudents,
    submitLeaveRequest,
    reviewLeaveRequest,
    notify,
  } = useApp();

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  // Parent form state
  const [studentId, setStudentId] = useState(visibleStudents[0]?.id || '');
  const [type, setType] = useState<'S' | 'I'>('S');
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [reason, setReason] = useState('');
  const [evidenceDataUrl, setEvidenceDataUrl] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [compressing, setCompressing] = useState(false);

  const filteredRequests = useMemo(() => {
    return dataset.leaveRequests
      .filter((r) => {
        if (currentUser?.role === 'teacher' && r.classId !== currentUser.assignedClassId)
          return false;
        if (currentUser?.role === 'parent' && r.parentUid !== currentUser.uid) return false;
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [currentUser, dataset.leaveRequests, statusFilter]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Pilih file gambar (JPG/PNG) untuk bukti surat/izin.', 'error');
      return;
    }
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file, 720, 0.7);
      setEvidenceDataUrl(compressed);
      notify('Foto bukti berhasil dikompresi.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengompresi gambar.', 'error');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmitParent = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const stu = visibleStudents.find((s) => s.id === studentId) || visibleStudents[0];
    if (!stu) return;
    if (endDate < startDate) {
      notify('Tanggal selesai tidak boleh sebelum tanggal mulai.', 'error');
      return;
    }
    if (reason.trim().length < 4) {
      notify('Tuliskan alasan sakit atau izin secara singkat.', 'error');
      return;
    }

    await submitLeaveRequest({
      studentId: stu.id,
      studentName: stu.fullName,
      classId: stu.classId,
      parentUid: currentUser.uid,
      parentName: currentUser.displayName,
      type,
      startDate,
      endDate,
      reason: reason.trim(),
      evidenceDataUrl,
      evidenceUrl: evidenceUrl.trim(),
    });
    setReason('');
    setEvidenceDataUrl('');
    setEvidenceUrl('');
  };

  const handleDecision = async (req: LeaveRequest, decision: 'approved' | 'rejected') => {
    await reviewLeaveRequest(req.id, decision, reviewNote.trim());
    setReviewingId(null);
    setReviewNote('');
  };

  const statusText = (status: LeaveRequest['status']) => {
    if (status === 'approved') return { label: 'Disetujui', cls: 'text-emerald-700' };
    if (status === 'rejected') return { label: 'Ditolak', cls: 'text-rose-700' };
    return { label: 'Menunggu', cls: 'text-[#FF8C00]' };
  };

  return (
    <div className="space-y-6">
      {/* Parent submission form */}
      {currentUser?.role === 'parent' && (
        <form
          onSubmit={handleSubmitParent}
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Form Pengajuan Izin / Sakit Mandiri
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pengajuan langsung masuk ke antrean wali kelas. Foto surat dokter/izin otomatis dikompresi agar hemat kuota.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Pilih Ananda</label>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {visibleStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} (Kelas {s.classId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jenis</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setType('S')}
                  className={`py-1.5 rounded-md text-xs font-semibold ${
                    type === 'S' ? 'bg-[#004aad] text-white' : 'text-slate-600'
                  }`}
                >
                  Sakit
                </button>
                <button
                  type="button"
                  onClick={() => setType('I')}
                  className={`py-1.5 rounded-md text-xs font-semibold ${
                    type === 'I' ? 'bg-[#004aad] text-white' : 'text-slate-600'
                  }`}
                >
                  Izin
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mulai</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (e.target.value > endDate) setEndDate(e.target.value);
                  }}
                  className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Selesai</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Alasan / Keterangan
            </label>
            <textarea
              rows={2}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Ananda sedang demam dan disarankan beristirahat 1 hari."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/25 focus:border-[#004aad]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Unggah Foto Surat / Bukti (Otomatis Kompres)
              </label>
              <label className="flex items-center justify-center gap-2 px-4 py-2.5 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <FileUp className="w-4 h-4 text-[#004aad]" />
                {compressing
                  ? 'Mengompresi...'
                  : evidenceDataUrl
                    ? 'Ganti Foto Bukti'
                    : 'Pilih Foto JPG / PNG'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e)}
                />
              </label>
              {evidenceDataUrl && (
                <div className="mt-2 flex items-center gap-2">
                  <img
                    src={evidenceDataUrl}
                    alt="Pratinjau bukti izin"
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => setEvidenceDataUrl('')}
                    className="text-xs text-rose-600 hover:underline"
                  >
                    Hapus foto
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Atau Tautan Bukti (Google Drive)
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={evidenceUrl}
                  onChange={(e) => setEvidenceUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#004aad] text-white text-sm font-semibold hover:bg-[#0056B3] transition-colors"
            >
              Kirim Pengajuan
            </button>
          </div>
        </form>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                statusFilter === f
                  ? 'bg-white text-[#004aad] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f === 'all'
                ? 'Semua'
                : f === 'pending'
                  ? 'Menunggu'
                  : f === 'approved'
                    ? 'Disetujui'
                    : 'Ditolak'}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          {filteredRequests.length} pengajuan
        </span>
      </div>

      {/* Queue List */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {filteredRequests.map((req) => {
          const st = statusText(req.status);
          const canReview =
            req.status === 'pending' &&
            (currentUser?.role === 'admin' || currentUser?.role === 'teacher');
          return (
            <div key={req.id} className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">
                    {req.studentName || req.studentId}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Kelas {req.classId} · {req.type === 'S' ? 'Sakit' : 'Izin'} ·{' '}
                    {formatDateId(req.startDate)}
                    {req.endDate !== req.startDate ? ` s.d. ${formatDateId(req.endDate)}` : ''}
                    {req.parentName ? ` · Oleh ${req.parentName}` : ''}
                  </div>
                </div>
                <span className={`text-xs font-semibold shrink-0 ${st.cls}`}>{st.label}</span>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{req.reason}</p>

              <div className="flex flex-wrap items-center gap-3">
                {req.evidenceDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewImg(req.evidenceDataUrl || null)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#004aad] hover:underline"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Lihat Foto Bukti
                  </button>
                )}
                {req.evidenceUrl && (
                  <a
                    href={req.evidenceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#004aad] hover:underline"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Buka Tautan Bukti
                  </a>
                )}
              </div>

              {req.reviewNote && (
                <div className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                  Tanggapan ({req.reviewerName || 'Wali Kelas'}): {req.reviewNote}
                </div>
              )}

              {canReview && (
                <div className="pt-2 border-t border-slate-100">
                  {reviewingId === req.id ? (
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="Catatan tanggapan (opsional)"
                        className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleDecision(req, 'approved')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Setujui & Isi Absen
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDecision(req, 'rejected')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                        >
                          <X className="w-3.5 h-3.5" />
                          Tolak
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewingId(null)}
                          className="px-2.5 py-2 text-xs text-slate-500 hover:text-slate-800"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewingId(req.id);
                        setReviewNote('');
                      }}
                      className="px-3.5 py-2 rounded-lg border border-[#004aad] text-[#004aad] text-xs font-semibold hover:bg-[#E1F5FE] transition-colors"
                    >
                      Proses Pengajuan
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {filteredRequests.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            Tidak ada pengajuan izin pada filter ini.
          </div>
        )}
      </div>

      {/* Image Preview Modal */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4"
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="bg-white rounded-xl p-3 max-w-lg w-full relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              className="absolute top-3 right-3 p-1.5 rounded-full bg-white border border-slate-200 text-slate-700"
              aria-label="Tutup pratinjau"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewImg}
              alt="Bukti surat izin"
              className="w-full max-h-[75vh] object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}
