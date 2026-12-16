import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { formatJalaliShort, formatPersianNumber, toPersianDigits } from '../../engine/jalali';
import {
  ConstraintType,
  CustomColumnDef,
  DependencyHardness,
  HumanResource,
  ProjectMode,
  ResourceAllocation,
  Role,
  TaskDependency,
  TaskItem,
  TaskPriority,
} from '../../types/gantt';
import { JalaliDateInput } from '../common/JalaliDateInput';

interface TaskPropertiesModalProps {
  projectMode: ProjectMode;
  task: TaskItem;
  allTasks: TaskItem[];
  dependencies: TaskDependency[];
  resources: HumanResource[];
  allocations: ResourceAllocation[];
  roles: Role[];
  customColumns: CustomColumnDef[];
  onClose: () => void;
  onSaveTask: (taskId: number, patch: Partial<TaskItem>) => void;
  onAddDependency: (
    predecessorId: number,
    successorId: number,
    type: ConstraintType,
    lag: number,
    hardness: DependencyHardness
  ) => { ok: boolean; error?: string };
  onUpdateDependency: (depId: string, patch: Partial<TaskDependency>) => void;
  onDeleteDependency: (depId: string) => void;
  onSetTaskAllocations: (
    taskId: number,
    allocs: Array<{ resourceId: number; load: number; responsible: boolean; roleId: string }>
  ) => void;
}

const COLOR_PRESETS = [
  '#2563eb',
  '#0ea5e9',
  '#0d9488',
  '#16a34a',
  '#d97706',
  '#e11d48',
  '#7c3aed',
  '#0f172a',
];

export const TaskPropertiesModal: React.FC<TaskPropertiesModalProps> = ({
  projectMode,
  task,
  allTasks,
  dependencies,
  resources,
  allocations,
  roles,
  customColumns,
  onClose,
  onSaveTask,
  onAddDependency,
  onUpdateDependency,
  onDeleteDependency,
  onSetTaskAllocations,
}) => {
  const isSimple = projectMode === 'simple';
  const [tab, setTab] = useState<'general' | 'predecessors' | 'resources' | 'cost'>('general');

  // General form state
  const [name, setName] = useState(task.name);
  const [isMilestone, setIsMilestone] = useState(task.isMilestone);
  const [startDate, setStartDate] = useState(task.startDate);
  const [duration, setDuration] = useState(task.duration);
  const [completion, setCompletion] = useState(task.completion);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [color, setColor] = useState(task.color);
  const [earliestStartEnabled, setEarliestStartEnabled] = useState(task.earliestStartEnabled);
  const [earliestStart, setEarliestStart] = useState(task.earliestStart || task.startDate);
  const [webLink, setWebLink] = useState(task.webLink);
  const [notes, setNotes] = useState(task.notes);
  const [costCalculated, setCostCalculated] = useState(task.costCalculated);
  const [costManualValue, setCostManualValue] = useState(task.costManualValue);
  const [customValues, setCustomValues] = useState<Record<string, string | number | boolean>>(
    { ...task.customValues }
  );

  // Predecessor add state
  const taskDeps = dependencies.filter((d) => d.successorId === task.id);
  const candidatePreds = allTasks.filter(
    (t) => t.id !== task.id && !taskDeps.some((d) => d.predecessorId === t.id)
  );
  const [newPredId, setNewPredId] = useState<number>(candidatePreds[0]?.id ?? -1);
  const [newPredType, setNewPredType] = useState<ConstraintType>('FS');
  const [newPredLag, setNewPredLag] = useState<number>(0);
  const [newPredHardness, setNewPredHardness] = useState<DependencyHardness>('Strong');
  const [depError, setDepError] = useState<string | null>(null);

  // Resource allocations draft
  const initialAllocs = allocations
    .filter((a) => a.taskId === task.id)
    .map((a) => ({
      resourceId: a.resourceId,
      load: a.load,
      responsible: a.responsible,
      roleId: a.roleId,
    }));
  const [allocDraft, setAllocDraft] = useState(initialAllocs);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveTask(task.id, {
      name: name.trim() || task.name,
      isMilestone: task.isSummary ? false : isMilestone,
      startDate,
      duration: isMilestone ? 0 : Math.max(1, duration),
      completion: Math.min(100, Math.max(0, completion)),
      priority,
      color,
      earliestStartEnabled,
      earliestStart: earliestStartEnabled ? earliestStart : task.earliestStart,
      webLink: webLink.trim(),
      notes,
      costCalculated,
      costManualValue: Number(costManualValue) || 0,
      customValues,
    });
    onSetTaskAllocations(task.id, allocDraft);
    onClose();
  };

  const handleAddPred = () => {
    if (newPredId < 0) return;
    const res = onAddDependency(newPredId, task.id, newPredType, newPredLag, newPredHardness);
    if (!res.ok) {
      setDepError(res.error ?? 'امکان افزودن وابستگی وجود ندارد.');
    } else {
      setDepError(null);
      const nextCand = allTasks.find(
        (t) =>
          t.id !== task.id &&
          t.id !== newPredId &&
          !taskDeps.some((d) => d.predecessorId === t.id)
      );
      setNewPredId(nextCand?.id ?? -1);
    }
  };

  const toggleResource = (res: HumanResource) => {
    const exists = allocDraft.some((a) => a.resourceId === res.id);
    if (exists) {
      setAllocDraft((prev) => prev.filter((a) => a.resourceId !== res.id));
    } else {
      setAllocDraft((prev) => [
        ...prev,
        { resourceId: res.id, load: 100, responsible: false, roleId: res.roleId },
      ]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-lg border border-slate-200 shadow-xl flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              مشخصات فعالیت · #{toPersianDigits(task.outlineNumber)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatJalaliShort(task.startDate)} تا {formatJalaliShort(task.displayEndDate)} ·{' '}
              {task.isCritical
                ? 'مسیر بحرانی'
                : `شناوری: ${toPersianDigits(task.slack)} روز`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        {!isSimple && (
          <div className="px-5 border-b border-slate-200 flex items-center gap-6 bg-slate-50 overflow-x-auto">
            {(
              [
                { id: 'general', label: 'عمومی' },
                { id: 'predecessors', label: `پیشنیازها (${toPersianDigits(taskDeps.length)})` },
                { id: 'resources', label: `منابع (${toPersianDigits(allocDraft.length)})` },
                { id: 'cost', label: 'هزینه و فیلدهای سفارشی' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  tab === t.id
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'general' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">نام فعالیت</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    تاریخ شروع
                  </label>
                  <JalaliDateInput
                    value={startDate}
                    disabled={task.isSummary}
                    onChange={(iso) => setStartDate(iso)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    مدت (روز)
                  </label>
                  <input
                    type="number"
                    min={isMilestone ? 0 : 1}
                    disabled={task.isSummary || isMilestone}
                    value={isMilestone ? 0 : duration}
                    onChange={(e) => setDuration(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    درصد پیشرفت (٪)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={task.isSummary}
                    value={completion}
                    onChange={(e) =>
                      setCompletion(Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0)))
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md disabled:bg-slate-100"
                  />
                </div>
                {!isSimple && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">اولویت</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TaskPriority)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                    >
                      <option value="LOWEST">بسیار پایین</option>
                      <option value="LOW">پایین</option>
                      <option value="NORMAL">عادی</option>
                      <option value="HIGH">بالا</option>
                      <option value="HIGHEST">بسیار بالا</option>
                    </select>
                  </div>
                )}
              </div>

              {!task.isSummary && (
                <div className="flex flex-wrap items-center gap-6 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isMilestone}
                      onChange={(e) => setIsMilestone(e.target.checked)}
                      className="rounded border-slate-300 text-slate-900 focus:ring-amber-500"
                    />
                    نقطه عطف (مدت صفر)
                  </label>

                  {!isSimple && (
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={earliestStartEnabled}
                          onChange={(e) => setEarliestStartEnabled(e.target.checked)}
                          className="rounded border-slate-300 text-slate-900 focus:ring-amber-500"
                        />
                        قید زودترین تاریخ شروع
                      </label>
                      {earliestStartEnabled && (
                        <div className="w-36">
                          <JalaliDateInput
                            value={earliestStart}
                            onChange={(iso) => setEarliestStart(iso)}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">رنگ نوار</span>
                <div className="flex items-center gap-2">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setColor(preset)}
                      style={{ backgroundColor: preset }}
                      aria-label={`انتخاب رنگ ${preset}`}
                      className={`w-6 h-6 rounded-md cursor-pointer transition-transform ${
                        color.toLowerCase() === preset ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : ''
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-8 h-6 border border-slate-200 rounded cursor-pointer"
                  />
                </div>
              </div>

              {!isSimple && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">لینک وب</label>
                  <input
                    type="url"
                    dir="ltr"
                    value={webLink}
                    onChange={(e) => setWebLink(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">یادداشت‌ها</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="توضیحات تکمیلی یا اقلام تحویلی..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                />
              </div>
            </div>
          )}

          {tab === 'predecessors' && (
            <div className="space-y-4">
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-right px-3 py-2 font-semibold">فعالیت پیشنیاز</th>
                      <th className="text-right px-2 py-2 font-semibold">نوع وابستگی</th>
                      <th className="text-left px-2 py-2 font-semibold">تأخیر (روز)</th>
                      <th className="text-right px-2 py-2 font-semibold">نوع قید</th>
                      <th className="w-10 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {taskDeps.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                          هیچ فعالیت پیشنیازی ثبت نشده است.
                        </td>
                      </tr>
                    ) : (
                      taskDeps.map((dep) => {
                        const pred = allTasks.find((t) => t.id === dep.predecessorId);
                        return (
                          <tr key={dep.id}>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              #{toPersianDigits(pred?.outlineNumber ?? dep.predecessorId)}{' '}
                              {pred?.name ?? ''}
                            </td>
                            <td className="px-2 py-2">
                              <select
                                value={dep.type}
                                onChange={(e) =>
                                  onUpdateDependency(dep.id, {
                                    type: e.target.value as ConstraintType,
                                  })
                                }
                                className="px-1.5 py-1 border border-slate-200 rounded text-xs bg-white"
                              >
                                <option value="FS">پایان به شروع (FS)</option>
                                <option value="SS">شروع به شروع (SS)</option>
                                <option value="FF">پایان به پایان (FF)</option>
                                <option value="SF">شروع به پایان (SF)</option>
                              </select>
                            </td>
                            <td className="px-2 py-2 text-left">
                              <input
                                type="number"
                                value={dep.lag}
                                onChange={(e) =>
                                  onUpdateDependency(dep.id, {
                                    lag: parseInt(e.target.value, 10) || 0,
                                  })
                                }
                                className="w-14 px-1.5 py-1 text-center font-mono-num border border-slate-200 rounded"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <select
                                value={dep.hardness}
                                onChange={(e) =>
                                  onUpdateDependency(dep.id, {
                                    hardness: e.target.value as DependencyHardness,
                                  })
                                }
                                className="px-1.5 py-1 border border-slate-200 rounded text-xs bg-white"
                              >
                                <option value="Strong">سخت</option>
                                <option value="Rubber">انعطاف‌پذیر</option>
                              </select>
                            </td>
                            <td className="px-2 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => onDeleteDependency(dep.id)}
                                title="حذف وابستگی"
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {candidatePreds.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">افزودن پیشنیاز</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={newPredId}
                      onChange={(e) => setNewPredId(Number(e.target.value))}
                      className="flex-1 min-w-[180px] px-2 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    >
                      {candidatePreds.map((t) => (
                        <option key={t.id} value={t.id}>
                          #{toPersianDigits(t.outlineNumber)} {t.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newPredType}
                      onChange={(e) => setNewPredType(e.target.value as ConstraintType)}
                      className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    >
                      <option value="FS">FS</option>
                      <option value="SS">SS</option>
                      <option value="FF">FF</option>
                      <option value="SF">SF</option>
                    </select>
                    <input
                      type="number"
                      value={newPredLag}
                      onChange={(e) => setNewPredLag(parseInt(e.target.value, 10) || 0)}
                      title="تأخیر بر حسب روز کاری"
                      className="w-16 px-2 py-1.5 text-xs font-mono-num bg-white border border-slate-200 rounded"
                    />
                    <select
                      value={newPredHardness}
                      onChange={(e) => setNewPredHardness(e.target.value as DependencyHardness)}
                      className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    >
                      <option value="Strong">سخت</option>
                      <option value="Rubber">انعطاف‌پذیر</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddPred}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      افزودن
                    </button>
                  </div>
                  {depError && <p className="text-xs text-red-600">{depError}</p>}
                </div>
              )}
            </div>
          )}

          {tab === 'resources' && (
            <div className="space-y-3">
              {resources.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  هنوز منبعی در این پروژه تعریف نشده است. برای افزودن اعضا به بخش «نمودار منابع» بروید.
                </p>
              ) : (
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                  {resources.map((res) => {
                    const alloc = allocDraft.find((a) => a.resourceId === res.id);
                    const assigned = Boolean(alloc);
                    return (
                      <div key={res.id} className="px-3 py-2.5 flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={assigned}
                            onChange={() => toggleResource(res)}
                            className="rounded border-slate-300 text-slate-900 focus:ring-amber-500"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {res.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              نرخ روزانه: {formatPersianNumber(res.standardRate)} ·{' '}
                              {roles.find((r) => r.id === res.roleId)?.name ?? 'نامشخص'}
                            </div>
                          </div>
                        </label>

                        {assigned && alloc && (
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                              بار (٪)
                              <input
                                type="number"
                                min={1}
                                max={400}
                                value={alloc.load}
                                onChange={(e) => {
                                  const v = Math.max(1, parseFloat(e.target.value) || 100);
                                  setAllocDraft((prev) =>
                                    prev.map((a) =>
                                      a.resourceId === res.id ? { ...a, load: v } : a
                                    )
                                  );
                                }}
                                className="w-16 px-2 py-1 text-xs font-mono-num border border-slate-200 rounded"
                              />
                            </label>
                            <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={alloc.responsible}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setAllocDraft((prev) =>
                                    prev.map((a) =>
                                      a.resourceId === res.id ? { ...a, responsible: checked } : a
                                    )
                                  );
                                }}
                                className="rounded border-slate-300"
                              />
                              هماهنگ‌کننده
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'cost' && (
            <div className="space-y-4">
              <div className="p-3.5 border border-slate-200 rounded-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">نحوه محاسبه هزینه</span>
                  <span className="text-xs font-mono-num text-slate-600">
                    مقدار محاسبه‌شده فعلی: {formatPersianNumber(task.calculatedCost)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-6">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      checked={costCalculated}
                      onChange={() => setCostCalculated(true)}
                    />
                    محاسبه از منابع تخصیص‌یافته
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      checked={!costCalculated}
                      onChange={() => setCostCalculated(false)}
                    />
                    مقدار ثابت دستی
                  </label>
                </div>
                {!costCalculated && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      هزینه دستی
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={costManualValue}
                      onChange={(e) => setCostManualValue(parseFloat(e.target.value) || 0)}
                      className="w-40 px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md"
                    />
                  </div>
                )}
              </div>

              {customColumns.length > 0 && (
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-slate-800">فیلدهای سفارشی</div>
                  {customColumns.map((cc) => {
                    const val = customValues[cc.id];
                    return (
                      <div key={cc.id} className="flex items-center justify-between gap-4">
                        <label className="text-xs text-slate-700 font-medium">{cc.name}</label>
                        {cc.type === 'boolean' ? (
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              setCustomValues((prev) => ({ ...prev, [cc.id]: e.target.checked }))
                            }
                            className="rounded border-slate-300"
                          />
                        ) : cc.type === 'date' ? (
                          <div className="w-60">
                            <JalaliDateInput
                              value={String(val ?? cc.defaultValue ?? '')}
                              onChange={(iso) =>
                                setCustomValues((prev) => ({ ...prev, [cc.id]: iso }))
                              }
                            />
                          </div>
                        ) : (
                          <input
                            type={cc.type === 'int' || cc.type === 'double' ? 'number' : 'text'}
                            value={String(val ?? cc.defaultValue ?? '')}
                            onChange={(e) =>
                              setCustomValues((prev) => ({ ...prev, [cc.id]: e.target.value }))
                            }
                            className="w-60 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Footer */}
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
              ذخیره تغییرات
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
