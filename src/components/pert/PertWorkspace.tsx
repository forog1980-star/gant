import React, { useMemo, useRef, useState } from 'react';
import { Diamond, Flame, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { formatJalaliDayMonth, toPersianDigits } from '../../engine/jalali';
import { ProjectData, TaskItem } from '../../types/gantt';

interface PertWorkspaceProps {
  project: ProjectData;
  selectedIds: number[];
  onSelectIds: (ids: number[]) => void;
  onOpenTaskModal: (taskId: number) => void;
  onToggleCriticalPath: () => void;
}

const NODE_W = 240;
const NODE_H = 96;
const COL_GAP = 88;
const ROW_GAP = 26;
const PAD = 48;

export const PertWorkspace: React.FC<PertWorkspaceProps> = ({
  project,
  selectedIds,
  onSelectIds,
  onOpenTaskModal,
  onToggleCriticalPath,
}) => {
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [includeSummaries, setIncludeSummaries] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);

  const visibleTasks = useMemo(() => {
    if (includeSummaries) return project.tasks;
    return project.tasks.filter((t) => !t.isSummary);
  }, [project.tasks, includeSummaries]);

  // Topological rank assignment for PERT columns
  const { positions, edges, canvasW, canvasH } = useMemo(() => {
    const taskSet = new Set(visibleTasks.map((t) => t.id));
    const relevantDeps = project.dependencies.filter(
      (d) => taskSet.has(d.predecessorId) && taskSet.has(d.successorId)
    );

    const incoming = new Map<number, number[]>();
    const outgoing = new Map<number, number[]>();
    visibleTasks.forEach((t) => {
      incoming.set(t.id, []);
      outgoing.set(t.id, []);
    });
    relevantDeps.forEach((d) => {
      outgoing.get(d.predecessorId)!.push(d.successorId);
      incoming.get(d.successorId)!.push(d.predecessorId);
    });

    // Compute longest path rank using BFS / relaxation
    const rank = new Map<number, number>();
    visibleTasks.forEach((t) => rank.set(t.id, 0));

    for (let pass = 0; pass < visibleTasks.length; pass++) {
      let changed = false;
      relevantDeps.forEach((d) => {
        const pr = rank.get(d.predecessorId) ?? 0;
        const sr = rank.get(d.successorId) ?? 0;
        if (sr < pr + 1) {
          rank.set(d.successorId, pr + 1);
          changed = true;
        }
      });
      if (!changed) break;
    }

    const columns = new Map<number, TaskItem[]>();
    visibleTasks.forEach((t) => {
      const r = rank.get(t.id) ?? 0;
      const arr = columns.get(r) ?? [];
      arr.push(t);
      columns.set(r, arr);
    });

    const maxRank = Math.max(...Array.from(columns.keys()), 0);
    let maxColLen = 1;
    const pos = new Map<number, { x: number; y: number; task: TaskItem }>();

    for (let c = 0; c <= maxRank; c++) {
      const colTasks = columns.get(c) ?? [];
      maxColLen = Math.max(maxColLen, colTasks.length);
      colTasks.forEach((t, rIdx) => {
        pos.set(t.id, {
          x: PAD + c * (NODE_W + COL_GAP),
          y: PAD + rIdx * (NODE_H + ROW_GAP),
          task: t,
        });
      });
    }

    const edgeList = relevantDeps
      .map((dep) => {
        const p = pos.get(dep.predecessorId);
        const s = pos.get(dep.successorId);
        if (!p || !s) return null;
        const x1 = p.x + NODE_W;
        const y1 = p.y + NODE_H / 2;
        const x2 = s.x;
        const y2 = s.y + NODE_H / 2;
        const dx = Math.max(36, Math.abs(x2 - x1) * 0.45);
        const pathD = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
        const isCritical =
          project.criticalPathEnabled && p.task.isCritical && s.task.isCritical;
        const lagText = dep.lag !== 0 ? `${dep.lag > 0 ? '+' : ''}${dep.lag}d` : '';
        return {
          dep,
          pathD,
          labelX: (x1 + x2) / 2,
          labelY: (y1 + y2) / 2,
          label: `${dep.type}${lagText}`,
          isCritical,
        };
      })
      .filter(Boolean) as Array<{
      dep: (typeof project.dependencies)[number];
      pathD: string;
      labelX: number;
      labelY: number;
      label: string;
      isCritical: boolean;
    }>;

    return {
      positions: pos,
      edges: edgeList,
      canvasW: Math.max(960, PAD * 2 + (maxRank + 1) * NODE_W + maxRank * COL_GAP),
      canvasH: Math.max(540, PAD * 2 + maxColLen * NODE_H + (maxColLen - 1) * ROW_GAP),
    };
  }, [visibleTasks, project.dependencies, project.criticalPathEnabled]);

  const handlePanStart = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('[data-pert-node]')) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origPan = { ...pan };
    const onMove = (ev: MouseEvent) => {
      setPan({
        x: origPan.x + (ev.clientX - startX),
        y: origPan.y + (ev.clientY - startY),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const resetView = () => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  };

  const selectedSet = new Set(selectedIds);

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-slate-50">
      {/* PERT Toolbar */}
      <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleCriticalPath}
            aria-pressed={project.criticalPathEnabled}
            className={`px-2.5 py-1 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              project.criticalPathEnabled
                ? 'bg-red-50 border-red-300 text-red-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Flame className={`w-3.5 h-3.5 ${project.criticalPathEnabled ? 'text-red-600' : 'text-slate-500'}`} />
            نمایش مسیر بحرانی
          </button>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeSummaries}
              onChange={(e) => setIncludeSummaries(e.target.checked)}
              className="rounded border-slate-300 text-slate-900 focus:ring-amber-500"
            />
            نمایش گروه‌های خلاصه
          </label>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden md:inline text-xs text-slate-500">
            برای جابه‌جایی صفحه را بکشید · دوبار کلیک روی گره برای ویرایش
          </span>
          <div className="flex items-center bg-white border border-slate-200 rounded-md overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.45, Math.round((s - 0.1) * 10) / 10))}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              title="کوچک‌نمایی"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-mono-num text-slate-700 border-x border-slate-200 whitespace-nowrap">
              {toPersianDigits(Math.round(scale * 100))}٪
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(1.6, Math.round((s + 0.1) * 10) / 10))}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              title="بزرگ‌نمایی"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={resetView}
            className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            بازنشانی نما
          </button>
        </div>
      </div>

      {/* Interactive Network Canvas (LTR geometry for deterministic pan & SVG edges) */}
      <div
        ref={viewportRef}
        dir="ltr"
        onMouseDown={handlePanStart}
        className="flex-1 overflow-auto relative cursor-grab active:cursor-grabbing"
        style={{
          backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        {visibleTasks.length === 0 ? (
          <div dir="rtl" className="h-full flex items-center justify-center text-xs text-slate-500">
            برای مشاهده شبکه پرت (PERT)، ابتدا در نمودار گانت فعالیت اضافه کنید.
          </div>
        ) : (
          <div
            style={{
              width: canvasW,
              height: canvasH,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
              transformOrigin: '0 0',
            }}
            className="relative"
          >
            {/* SVG Edges */}
            <svg width={canvasW} height={canvasH} className="absolute inset-0 pointer-events-none">
              <defs>
                <marker
                  id="pert-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748b" />
                </marker>
                <marker
                  id="pert-arrow-crit"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#dc2626" />
                </marker>
              </defs>

              {edges.map((edge) => (
                <g key={edge.dep.id}>
                  <path
                    d={edge.pathD}
                    fill="none"
                    stroke={edge.isCritical ? '#dc2626' : '#64748b'}
                    strokeWidth={edge.isCritical ? 2 : 1.4}
                    strokeDasharray={edge.dep.hardness === 'Rubber' ? '4 3' : undefined}
                    markerEnd={edge.isCritical ? 'url(#pert-arrow-crit)' : 'url(#pert-arrow)'}
                  />
                  <rect
                    x={edge.labelX - 20}
                    y={edge.labelY - 9}
                    width={40}
                    height={16}
                    rx={3}
                    fill="#ffffff"
                    stroke={edge.isCritical ? '#fecaca' : '#e2e8f0'}
                  />
                  <text
                    x={edge.labelX}
                    y={edge.labelY + 3}
                    textAnchor="middle"
                    fontSize={9}
                    fontFamily="JetBrains Mono, monospace"
                    fill={edge.isCritical ? '#b91c1c' : '#475569'}
                  >
                    {edge.label}
                  </text>
                </g>
              ))}
            </svg>

            {/* PERT Task Cards */}
            {Array.from(positions.values()).map(({ x, y, task }) => {
              const isSelected = selectedSet.has(task.id);
              const isCrit = project.criticalPathEnabled && task.isCritical;
              return (
                <div
                  key={task.id}
                  dir="rtl"
                  data-pert-node="true"
                  style={{ left: x, top: y, width: NODE_W, height: NODE_H }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectIds([task.id]);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onOpenTaskModal(task.id);
                  }}
                  className={`absolute bg-white rounded-md border p-2.5 flex flex-col justify-between cursor-pointer transition-shadow shadow-xs hover:shadow-md select-none ${
                    isSelected
                      ? 'border-amber-500 ring-2 ring-amber-400/50'
                      : isCrit
                        ? 'border-red-500 ring-1 ring-red-200'
                        : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Top metadata line */}
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-mono-num font-medium text-slate-500 flex items-center gap-1">
                      {task.isMilestone && <Diamond className="w-2.5 h-2.5 fill-slate-700 text-slate-700" />}
                      #{toPersianDigits(task.outlineNumber)}
                    </span>
                    <span className={`font-mono-num ${isCrit ? 'text-red-700 font-semibold' : 'text-slate-500'}`}>
                      {isCrit
                        ? 'بحرانی · ۰ روز شناوری'
                        : `شناوری ${toPersianDigits(task.slack)} روز`}
                    </span>
                  </div>

                  {/* Task Title */}
                  <div className="text-xs font-semibold text-slate-900 truncate" title={task.name}>
                    {task.name}
                  </div>

                  {/* Dates & Duration */}
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-600">
                    <span className="truncate">
                      {formatJalaliDayMonth(task.startDate)} تا {formatJalaliDayMonth(task.displayEndDate)}
                    </span>
                    <span className="font-medium text-slate-800 shrink-0">
                      {task.isMilestone ? 'نقطه عطف' : `${toPersianDigits(task.duration)} روز`}
                    </span>
                  </div>

                  {/* Completion bar */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${task.completion}%`,
                          backgroundColor: isCrit ? '#dc2626' : task.color,
                        }}
                      />
                    </div>
                    <span className="text-[10px] font-mono-num text-slate-500 w-8 text-left">
                      {toPersianDigits(task.completion)}٪
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
