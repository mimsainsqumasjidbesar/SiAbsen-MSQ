import { useEffect, useRef, useState } from 'react';

const CUSTOM_OPTION = '__CUSTOM__';

interface ClassFieldProps {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  allowEmpty?: boolean;
  emptyLabel?: string;
  prefixLabel?: string;
  required?: boolean;
  placeholder?: string;
  selectClassName?: string;
  inputClassName?: string;
}

export function ClassField({
  value,
  onChange,
  options,
  allowEmpty = false,
  emptyLabel = 'Tidak Ada',
  prefixLabel = 'Kelas ',
  required = false,
  placeholder = 'Contoh: 1C atau 4 Tahfidz',
  selectClassName = 'w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#004aad]',
  inputClassName = 'w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#004aad]',
}: ClassFieldProps) {
  const [isCustom, setIsCustom] = useState<boolean>(
    () => Boolean(value.trim() && !options.includes(value))
  );
  const inputRef = useRef<HTMLInputElement | null>(null);
  const shouldFocusRef = useRef(false);

  useEffect(() => {
    if (value.trim() && !options.includes(value)) {
      setIsCustom(true);
    }
  }, [value, options]);

  useEffect(() => {
    if (isCustom && shouldFocusRef.current) {
      inputRef.current?.focus();
      shouldFocusRef.current = false;
    }
  }, [isCustom]);

  if (isCustom) {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            required={required}
            maxLength={40}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={inputClassName}
          />
          <button
            type="button"
            onClick={() => {
              setIsCustom(false);
              if (value && !options.includes(value)) {
                onChange(allowEmpty ? '' : options[0] || '');
              }
            }}
            className="shrink-0 px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
            title="Kembali ke daftar kelas"
          >
            Daftar
          </button>
        </div>
      </div>
    );
  }

  return (
    <select
      required={required}
      value={value}
      onChange={(e) => {
        if (e.target.value === CUSTOM_OPTION) {
          shouldFocusRef.current = true;
          setIsCustom(true);
          onChange('');
        } else {
          onChange(e.target.value);
        }
      }}
      className={selectClassName}
    >
      {allowEmpty && <option value="">{emptyLabel}</option>}
      {options.map((cls) => (
        <option key={cls} value={cls}>
          {prefixLabel}
          {cls}
        </option>
      ))}
      <option value={CUSTOM_OPTION}>+ Tulis kelas sendiri...</option>
    </select>
  );
}
