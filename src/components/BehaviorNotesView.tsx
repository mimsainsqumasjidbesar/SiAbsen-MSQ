import { useMemo, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { BehaviorCategory } from '../types';
import { formatDateId, todayIso } from '../lib/utils';

const CATEGORIES: { value: BehaviorCategory; label: string }[] = [
  { value: 'adab', label: 'Adab & Akhlak' },
  { value: 'hafalan', label: 'Tahfidz / Hafalan' },
  { value: 'kedisiplinan', label: 'Kedisiplinan' },
  { value: 'apresiasi', label: 'Apresiasi' },
];

const QUICK_TEMPLATES = [
  'Apresiasi kehadiran penuh dan tepat waktu selama 1 bulan.',
  'Setoran hafalan Al-Qur\'an hari ini lancar dengan makhraj yang baik.',
  'Perlu pendampingan disiplin hadir sebelum bel masuk pukul 07:15.',
  'Menunjukkan adab santun dan aktif membantu teman di kelas.',
];

export function BehaviorNotesView() {
  const { currentUser, dataset, visibleStudents, saveBehaviorNote, deleteBehaviorNote } =
    useApp();
  const [studentId, setStudentId] = useState(visibleStudents[0]?.id || '');
  const [category, setCategory] = useState<BehaviorCategory>('adab');
  const [date, setDate] = useState(todayIso());
  const [content, setContent] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | BehaviorCategory>('all');

  const visibleNotes = useMemo(() => {
    const allowedIds = new Set(visibleStudents.map((s) => s.id));
    return dataset.behaviorNotes
      .filter((n) => {
        if (!allowedIds.has(n.studentId)) return false;
        if (filterCategory !== 'all' && n.category !== filterCategory) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [dataset.behaviorNotes, filterCategory, visibleStudents]);

  const stuMap = useMemo(
    () => new Map(dataset.students.map((s) => [s.id, s])),
    [dataset.students]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const stu = visibleStudents.find((s) => s.id === studentId) || visibleStudents[0];
    if (!stu || content.trim().length < 3) return;
    await saveBehaviorNote({
      studentId: stu.id,
      classId: stu.classId,
      date,
      category,
      content: content.trim(),
    });
    setContent('');
  };

  return (
    <div className="space-y-6">
      {(currentUser?.role === 'admin' || currentUser?.role === 'teacher') && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Tambah Catatan Pembinaan, Adab & Hafalan
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Siswa</label>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {visibleStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.classId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BehaviorCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <textarea
            rows={2}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Tuliskan catatan ringkas untuk dibaca bersama orang tua..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />

          <div className="flex flex-wrap gap-2">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => setContent(tpl)}
                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-[#E1F5FE] hover:text-[#004aad] text-xs text-slate-600 transition-colors"
              >
                + {tpl.slice(0, 38)}...
              </button>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#004aad] text-white text-sm font-semibold hover:bg-[#0056B3]"
            >
              Simpan Catatan
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setFilterCategory('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
              filterCategory === 'all' ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
            }`}
          >
            Semua
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setFilterCategory(c.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                filterCategory === c.value ? 'bg-white text-[#004aad] shadow-sm' : 'text-slate-600'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 tabular-nums">{visibleNotes.length} catatan</span>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {visibleNotes.map((n) => {
          const stu = stuMap.get(n.studentId);
          return (
            <div key={n.id} className="p-4 sm:p-5 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900">
                  {stu?.fullName || n.studentId}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Kelas {n.classId} · {formatDateId(n.date)} ·{' '}
                  {CATEGORIES.find((c) => c.value === n.category)?.label} · {n.authorName}
                </div>
                <p className="text-sm text-slate-700 mt-2 leading-relaxed">{n.content}</p>
              </div>
              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => void deleteBehaviorNote(n.id)}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                  title="Hapus catatan"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        })}
        {visibleNotes.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada catatan pembinaan, adab, atau hafalan.
          </div>
        )}
      </div>
    </div>
  );
}
