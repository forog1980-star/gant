import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { todayISO } from '../../engine/calendar';
import { formatJalaliNumeric } from '../../engine/jalali';
import { DaysOffRange, HumanResource, Role } from '../../types/gantt';
import { JalaliDateInput } from '../common/JalaliDateInput';

interface ResourcePropertiesModalProps {
  resource: HumanResource;
  roles: Role[];
  onClose: () => void;
  onSave: (id: number, patch: Partial<HumanResource>) => void;
}

export const ResourcePropertiesModal: React.FC<ResourcePropertiesModalProps> = ({
  resource,
  roles,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(resource.name);
  const [roleId, setRoleId] = useState(resource.roleId);
  const [email, setEmail] = useState(resource.email);
  const [phone, setPhone] = useState(resource.phone);
  const [standardRate, setStandardRate] = useState(resource.standardRate);
  const [daysOff, setDaysOff] = useState<DaysOffRange[]>([...resource.daysOff]);
  const [newOffStart, setNewOffStart] = useState(todayISO());
  const [newOffEnd, setNewOffEnd] = useState(todayISO());

  const handleAddDaysOff = () => {
    if (!newOffStart || !newOffEnd) return;
    const start = newOffStart <= newOffEnd ? newOffStart : newOffEnd;
    const end = newOffEnd >= newOffStart ? newOffEnd : newOffStart;
    setDaysOff((prev) => [...prev, { id: `vac-${Date.now()}`, start, end }]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(resource.id, {
      name: name.trim() || resource.name,
      roleId,
      email: email.trim(),
      phone: phone.trim(),
      standardRate: Math.max(0, Number(standardRate) || 0),
      daysOff,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white rounded-lg border border-slate-200 shadow-xl flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">مشخصات منبع</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نام کامل</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نقش پیش‌فرض</label>
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ایمیل</label>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تلفن</label>
              <input
                type="text"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                نرخ استاندارد (روزانه)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={standardRate}
                onChange={(e) => setStandardRate(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-800">مرخصی‌ها و روزهای غیرکاری</div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-36">
                <JalaliDateInput value={newOffStart} onChange={(iso) => setNewOffStart(iso)} />
              </div>
              <span className="text-xs text-slate-400">تا</span>
              <div className="w-36">
                <JalaliDateInput value={newOffEnd} onChange={(iso) => setNewOffEnd(iso)} />
              </div>
              <button
                type="button"
                onClick={handleAddDaysOff}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                افزودن بازه
              </button>
            </div>

            {daysOff.length > 0 && (
              <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                {daysOff.map((d) => (
                  <div
                    key={d.id}
                    className="px-3 py-2 flex items-center justify-between text-xs font-mono-num text-slate-700"
                  >
                    <span>
                      {formatJalaliNumeric(d.start)} تا {formatJalaliNumeric(d.end)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDaysOff((prev) => prev.filter((x) => x.id !== d.id))}
                      title="حذف بازه"
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md cursor-pointer"
            >
              ذخیره منبع
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
