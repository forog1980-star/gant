import React, { useEffect, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { todayISO } from '../../engine/calendar';
import {
  formatJalaliNumeric,
  getJalaliMonthName,
  isoToJalali,
  jalaliMonthLength,
  jalaliToIso,
  parseJalaliStringToIso,
  toPersianDigits,
} from '../../engine/jalali';

interface JalaliDateInputProps {
  value: string; // Gregorian ISO YYYY-MM-DD
  onChange: (isoDate: string) => void;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
  autoFocus?: boolean;
  onBlurCommit?: () => void;
}

const WEEKDAY_HEADERS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export const JalaliDateInput: React.FC<JalaliDateInputProps> = ({
  value,
  onChange,
  disabled = false,
  className = '',
  compact = false,
  autoFocus = false,
  onBlurCommit,
}) => {
  const safeIso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayISO();
  const initialJ = isoToJalali(safeIso);

  const [open, setOpen] = useState(autoFocus);
  const [textVal, setTextVal] = useState(() => formatJalaliNumeric(safeIso));
  const [viewYear, setViewYear] = useState(initialJ.jy);
  const [viewMonth, setViewMonth] = useState(initialJ.jm);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTextVal(formatJalaliNumeric(safeIso));
    const j = isoToJalali(safeIso);
    setViewYear(j.jy);
    setViewMonth(j.jm);
  }, [safeIso]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        onBlurCommit?.();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open, onBlurCommit]);

  const commitText = () => {
    const parsed = parseJalaliStringToIso(textVal);
    if (parsed) {
      onChange(parsed);
      setTextVal(formatJalaliNumeric(parsed));
    } else {
      setTextVal(formatJalaliNumeric(safeIso));
    }
  };

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const daysInMonth = jalaliMonthLength(viewYear, viewMonth);
  const firstDayIso = jalaliToIso(viewYear, viewMonth, 1);
  const [fgY, fgM, fgD] = firstDayIso.split('-').map(Number);
  const firstDow = new Date(Date.UTC(fgY, fgM - 1, fgD)).getUTCDay();
  // Saturday = 0, Sunday = 1 .. Friday = 6
  const leadingBlanks = (firstDow + 1) % 7;

  const selectedJ = isoToJalali(safeIso);
  const todayJ = isoToJalali(todayISO());

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          dir="ltr"
          disabled={disabled}
          autoFocus={autoFocus}
          value={textVal}
          onChange={(e) => setTextVal(e.target.value)}
          onFocus={() => !disabled && setOpen(true)}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitText();
              setOpen(false);
              onBlurCommit?.();
            } else if (e.key === 'Escape') {
              setOpen(false);
              onBlurCommit?.();
            }
          }}
          placeholder="۱۴۰۵/۰۹/۰۹"
          className={`w-full text-center border rounded-md bg-white text-slate-900 tabular-nums focus:outline-none focus:border-amber-500 disabled:bg-slate-100 disabled:text-slate-400 ${
            compact
              ? 'h-7 px-1.5 text-xs border-amber-500'
              : 'pl-7 pr-2.5 py-1.5 text-xs border-slate-200'
          }`}
        />
        {!compact && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setOpen((v) => !v)}
            aria-label="باز کردن تقویم شمسی"
            className="absolute left-1.5 p-1 text-slate-400 hover:text-slate-700 disabled:pointer-events-none cursor-pointer"
          >
            <CalendarIcon className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && !disabled && (
        <div
          dir="rtl"
          className="absolute right-0 mt-1 w-64 bg-white border border-slate-200 rounded-lg shadow-xl p-3 z-50"
        >
          {/* Month / Year Navigation */}
          <div className="flex items-center justify-between mb-2.5">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="ماه قبل"
              className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="text-xs font-semibold text-slate-900">
              {getJalaliMonthName(viewMonth)} {toPersianDigits(viewYear)}
            </div>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="ماه بعد"
              className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-0.5 mb-1">
            {WEEKDAY_HEADERS.map((w, idx) => (
              <div
                key={w}
                className={`text-center text-[11px] font-medium py-1 ${
                  idx === 6 ? 'text-red-600' : 'text-slate-400'
                }`}
              >
                {w}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} className="h-7" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const isSelected =
                selectedJ.jy === viewYear &&
                selectedJ.jm === viewMonth &&
                selectedJ.jd === day;
              const isToday =
                todayJ.jy === viewYear && todayJ.jm === viewMonth && todayJ.jd === day;
              const colIdx = (leadingBlanks + idx) % 7;
              const isFriday = colIdx === 6;

              return (
                <button
                  key={day}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    const iso = jalaliToIso(viewYear, viewMonth, day);
                    onChange(iso);
                    setTextVal(formatJalaliNumeric(iso));
                    setOpen(false);
                    onBlurCommit?.();
                  }}
                  className={`h-7 w-full rounded text-xs tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white font-semibold'
                      : isToday
                        ? 'bg-amber-100 text-amber-900 font-semibold border border-amber-400'
                        : isFriday
                          ? 'text-red-600 hover:bg-red-50'
                          : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {toPersianDigits(day)}
                </button>
              );
            })}
          </div>

          {/* Footer Today shortcut */}
          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                const t = todayISO();
                onChange(t);
                setTextVal(formatJalaliNumeric(t));
                setOpen(false);
                onBlurCommit?.();
              }}
              className="text-[11px] font-medium text-amber-700 hover:text-amber-900 cursor-pointer"
            >
              برو به امروز
            </button>
            <span className="text-[10px] text-slate-400">
              {formatJalaliNumeric(todayISO())}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
