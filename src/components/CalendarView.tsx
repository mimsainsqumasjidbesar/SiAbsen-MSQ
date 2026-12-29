import { useMemo, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CalendarEventType } from '../types';
import {
  currentMonthKey,
  formatDateId,
  formatMonthLabel,
  getDaysInMonth,
  isSunday,
  shiftMonthKey,
  slugId,
  todayIso,
} from '../lib/utils';

const EVENT_LABELS: Record<CalendarEventType, string> = {
  libur_nasional: 'Libur Nasional',
  cuti_bersama: 'Cuti Bersama',
  libur_madrasah: 'Libur Madrasah',
  ujian_efektif: 'Hari Efektif Ujian',
};

export function CalendarView() {
  const { currentUser, dataset, saveCalendarEvent, deleteCalendarEvent } = useApp();
  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [date, setDate] = useState(todayIso());
  const [title, setTitle] = useState('');
  const [type, setType] = useState<CalendarEventType>('libur_madrasah');
  const [description, setDescription] = useState('');

  const days = useMemo(() => getDaysInMonth(monthKey), [monthKey]);
  const eventsThisMonth = useMemo(
    () =>
      dataset.academicCalendar
        .filter((e) => e.date.startsWith(monthKey))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [dataset.academicCalendar, monthKey]
  );

  const firstDayOffset = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    return new Date(y, m - 1, 1).getDay(); // 0 = Sunday
  }, [monthKey]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await saveCalendarEvent({
      id: slugId('cal'),
      date,
      title: title.trim(),
      type,
      countsAsHoliday: type !== 'ujian_efektif',
      description: description.trim(),
      updatedAt: new Date().toISOString(),
    });
    setTitle('');
    setDescription('');
  };

  return (
    <div className="space-y-6">
      {currentUser?.role === 'admin' && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Tambah Hari Libur / Agenda Akademik
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jenis Agenda</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as CalendarEventType)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {Object.entries(EVENT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Nama Agenda</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Libur Hari Raya Idul Adha"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Keterangan tambahan (opsional)"
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#004aad] text-white text-xs font-semibold hover:bg-[#0056B3] whitespace-nowrap"
            >
              Simpan Agenda
            </button>
          </div>
        </form>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              {formatMonthLabel(monthKey)}
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMonthKey(shiftMonthKey(monthKey, -1))}
                className="px-3 py-1 rounded-lg border border-slate-200 text-xs hover:bg-slate-50"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                onClick={() => setMonthKey(shiftMonthKey(monthKey, 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 text-xs hover:bg-slate-50"
              >
                Berikutnya
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 mb-2">
            {['Ahd', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstDayOffset }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-12" />
            ))}
            {days.map((d) => {
              const ev = dataset.academicCalendar.find((e) => e.date === d);
              const sun = isSunday(d);
              const isToday = d === todayIso();
              return (
                <div
                  key={d}
                  title={ev?.title || (sun ? 'Libur Ahad' : '')}
                  className={`h-12 rounded-lg border p-1.5 flex flex-col justify-between text-xs tabular-nums ${
                    ev?.countsAsHoliday
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : ev
                        ? 'bg-[#E1F5FE] border-sky-200 text-[#004aad]'
                        : sun
                          ? 'bg-slate-50 border-slate-100 text-slate-400'
                          : isToday
                            ? 'bg-white border-[#004aad] text-[#004aad] font-bold'
                            : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <span>{Number(d.slice(8, 10))}</span>
                  {ev && (
                    <span className="text-[9px] leading-none truncate">
                      {ev.countsAsHoliday ? 'Libur' : 'Ujian'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Agenda {formatMonthLabel(monthKey)}
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {eventsThisMonth.map((ev) => (
              <div key={ev.id} className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{ev.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {formatDateId(ev.date)} · {EVENT_LABELS[ev.type]}
                    {ev.countsAsHoliday ? ' · Dikecualikan dari %' : ' · Hari efektif'}
                  </div>
                  {ev.description && (
                    <p className="text-xs text-slate-600 mt-1">{ev.description}</p>
                  )}
                </div>
                {currentUser?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => void deleteCalendarEvent(ev.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Hapus agenda"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {eventsThisMonth.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">
                Belum ada agenda khusus pada bulan ini.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
