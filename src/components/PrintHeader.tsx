import type { SchoolProfile } from '../types';
import { DEFAULT_LOGO_PATH, formatDateId, todayIso } from '../lib/utils';

interface PrintHeaderProps {
  school: SchoolProfile;
  title: string;
  subtitle?: string;
}

export function PrintHeader({ school, title, subtitle }: PrintHeaderProps) {
  return (
    <div className="print-only mb-5">
      <div className="flex items-center gap-4 pb-3 border-b-2 border-[#004aad]">
        <img
          src={school.logoUrl || DEFAULT_LOGO_PATH}
          alt={school.name}
          referrerPolicy="no-referrer"
          className="w-16 h-16 object-contain shrink-0"
        />
        <div className="flex-1 text-center">
          <div className="text-[11px] font-medium tracking-wide text-slate-600">
            Pimpinan Cabang Muhammadiyah · Majelis Dikdasmen
          </div>
          <h1 className="text-xl font-bold text-[#004aad] leading-tight">
            {school.name}
          </h1>
          <div className="text-[11px] text-slate-700 mt-0.5">
            {school.address}
          </div>
          <div className="text-[11px] text-slate-600 tabular-nums">
            NSM: {school.nsm || '-'} · NPSN: {school.npsn || '-'} · Telp/WA: {school.phone || '-'} · Email: {school.email || '-'}
          </div>
        </div>
        <div className="w-16 shrink-0" />
      </div>
      <div className="text-center mt-4 mb-2">
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        {subtitle && <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}

interface PrintSignaturesProps {
  school: SchoolProfile;
  homeroomName?: string;
  homeroomNip?: string;
  classLabel?: string;
}

export function PrintSignatures({
  school,
  homeroomName,
  homeroomNip,
  classLabel,
}: PrintSignaturesProps) {
  return (
    <div className="print-only mt-10 print-break-inside-avoid">
      <div className="grid grid-cols-2 gap-8 text-xs text-slate-900">
        <div>
          <p className="text-slate-600">Mengetahui,</p>
          <p className="font-semibold">Kepala Madrasah</p>
          <div className="h-16" />
          <p className="font-bold underline">{school.principalName}</p>
          <p className="text-slate-600 tabular-nums">{school.principalNip || 'NIP/NBM. -'}</p>
        </div>
        <div className="text-right">
          <p className="text-slate-600">Dicetak pada {formatDateId(todayIso())}</p>
          <p className="font-semibold">
            {classLabel ? `Wali Kelas ${classLabel}` : 'Petugas / Wali Kelas'}
          </p>
          <div className="h-16" />
          <p className="font-bold underline">{homeroomName || '___________________________'}</p>
          <p className="text-slate-600 tabular-nums">{homeroomNip || 'NIP/NBM. -'}</p>
        </div>
      </div>
    </div>
  );
}
