import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { GanttWorkspace } from './components/gantt/GanttWorkspace';
import { ResourceWorkspace } from './components/resources/ResourceWorkspace';
import { PertWorkspace } from './components/pert/PertWorkspace';
import { TaskPropertiesModal } from './components/modals/TaskPropertiesModal';
import { ResourcePropertiesModal } from './components/modals/ResourcePropertiesModal';
import { ProjectFilesModal } from './components/modals/ProjectFilesModal';
import { ProjectSettingsModal } from './components/modals/ProjectSettingsModal';
import { BaselineModal } from './components/modals/BaselineModal';
import { AsanSazModal } from './components/modals/AsanSazModal';
import { UpdatePromptModal } from './components/modals/UpdatePromptModal';
import { exportToGanXml, triggerFileDownload } from './engine/io';
import {
  checkForAppUpdates,
  getAutoUpdateEnabled,
  UpdateCheckResult,
} from './engine/updater';
import { useProjectStore } from './hooks/useProjectStore';
import { ProjectMode, ViewType } from './types/gantt';

interface ToastState {
  message: string;
  kind: 'info' | 'error';
}

export function App() {
  const store = useProjectStore();
  const { project } = store;

  const [activeView, setActiveView] = useState<ViewType>('gantt');
  const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editingResourceId, setEditingResourceId] = useState<number | null>(null);
  const [filesOpen, setFilesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [baselinesOpen, setBaselinesOpen] = useState(false);
  const [asanSazOpen, setAsanSazOpen] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateCheckResult | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const projectMode: ProjectMode = project.mode ?? 'pro';

  useEffect(() => {
    if (projectMode === 'simple' && activeView !== 'gantt') {
      setActiveView('gantt');
    }
  }, [projectMode, activeView]);

  // Automatic silent update check on startup when internet is available
  useEffect(() => {
    if (!getAutoUpdateEnabled()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await checkForAppUpdates();
      if (!cancelled && result.status === 'update-available') {
        setAvailableUpdate(result);
      }
    }, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const notify = useCallback((message: string, kind: 'info' | 'error' = 'info') => {
    setToast({ message, kind });
  }, []);

  const handleBackupProjectGan = useCallback(() => {
    const safeName = (project.name || 'project').replace(/[\\/:*?"<>|]/g, '_').trim() || 'project';
    const stamp = new Date().toISOString().slice(0, 10);
    const xml = exportToGanXml(project);
    triggerFileDownload(`${safeName}-backup-${stamp}.gan`, xml, 'application/xml;charset=utf-8');
    notify('فایل پشتیبان پروژه (.gan) با موفقیت ذخیره شد.', 'info');
  }, [notify, project]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isEditingInput) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        store.undo();
      } else if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        store.redo();
      } else if (e.key === 'Delete' && activeView === 'gantt' && selectedTaskIds.length > 0) {
        e.preventDefault();
        store.deleteTasks(selectedTaskIds);
        setSelectedTaskIds([]);
      } else if (e.key === 'Insert' && activeView === 'gantt') {
        e.preventDefault();
        const id = store.addTask();
        setSelectedTaskIds([id]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, selectedTaskIds, store]);

  const handlePrimaryAdd = () => {
    if (activeView === 'resources') {
      const id = store.addResource();
      setEditingResourceId(id);
    } else {
      const selectedTask =
        selectedTaskIds.length === 1
          ? project.tasks.find((t) => t.id === selectedTaskIds[0])
          : null;
      const id = store.addTask({
        parentId: selectedTask?.isSummary ? selectedTask.id : selectedTask?.parentId ?? null,
        afterTaskId: selectedTask?.id ?? null,
      });
      setSelectedTaskIds([id]);
    }
  };

  const handleToggleColumn = (colId: string) => {
    if (colId === 'name') return;
    store.setTaskColumns(
      project.taskColumns.map((c) => (c.id === colId ? { ...c, visible: !c.visible } : c))
    );
  };

  const handleResizeColumn = (colId: string, width: number) => {
    store.setTaskColumns(
      project.taskColumns.map((c) => (c.id === colId ? { ...c, width } : c))
    );
  };

  const editingTask =
    editingTaskId !== null ? project.tasks.find((t) => t.id === editingTaskId) ?? null : null;
  const editingResource =
    editingResourceId !== null
      ? project.resources.find((r) => r.id === editingResourceId) ?? null
      : null;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 text-slate-900">
      <TopBar
        projectName={project.name}
        projectMode={projectMode}
        activeView={activeView}
        onChangeView={setActiveView}
        onChangeMode={(mode) => {
          store.setProjectMode(mode);
          if (mode === 'simple') setActiveView('gantt');
          notify(
            mode === 'simple'
              ? 'حالت گانت چارت ساده فعال شد (داده‌های پروژه حفظ شده‌اند).'
              : 'حالت گانت چارت حرفه‌ای فعال شد.',
            'info'
          );
        }}
        onOpenProjectFiles={() => setFilesOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAsanSaz={() => setAsanSazOpen(true)}
        onPrimaryAdd={handlePrimaryAdd}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onUndo={store.undo}
        onRedo={store.redo}
      />

      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {activeView === 'gantt' && (
          <GanttWorkspace
            project={project}
            selectedIds={selectedTaskIds}
            onSelectIds={setSelectedTaskIds}
            onAddTask={(opts) => {
              const id = store.addTask(opts);
              setSelectedTaskIds([id]);
            }}
            onUpdateTask={store.updateTask}
            onDeleteTasks={store.deleteTasks}
            onIndentTasks={store.indentTasks}
            onOutdentTasks={store.outdentTasks}
            onMoveTask={store.moveTask}
            onToggleExpand={store.toggleTaskExpanded}
            onLinkSelected={store.linkSelectedTasks}
            onUnlinkTasks={store.unlinkTasks}
            onAddDependency={(pred, succ) => store.addDependency(pred, succ)}
            onUpdateDependency={store.updateDependency}
            onDeleteDependency={store.deleteDependency}
            onToggleCriticalPath={store.toggleCriticalPath}
            onZoomChange={store.setZoomLevel}
            onFilterChange={store.setFilter}
            onSelectBaseline={store.setActiveBaseline}
            onOpenBaselines={() => setBaselinesOpen(true)}
            onToggleColumn={handleToggleColumn}
            onResizeColumn={handleResizeColumn}
            onOpenTaskModal={(id) => setEditingTaskId(id)}
            onNotify={notify}
          />
        )}

        {activeView === 'resources' && (
          <ResourceWorkspace
            project={project}
            onAddResource={() => {
              const id = store.addResource();
              setEditingResourceId(id);
            }}
            onDeleteResource={store.deleteResource}
            onMoveResource={store.moveResource}
            onToggleResourceExpanded={store.toggleResourceExpanded}
            onOpenResourceModal={(id) => setEditingResourceId(id)}
            onOpenTaskModal={(id) => setEditingTaskId(id)}
            onZoomChange={store.setZoomLevel}
          />
        )}

        {activeView === 'pert' && (
          <PertWorkspace
            project={project}
            selectedIds={selectedTaskIds}
            onSelectIds={setSelectedTaskIds}
            onOpenTaskModal={(id) => setEditingTaskId(id)}
            onToggleCriticalPath={store.toggleCriticalPath}
          />
        )}
      </main>

      {/* Modals */}
      {editingTask && (
        <TaskPropertiesModal
          projectMode={projectMode}
          task={editingTask}
          allTasks={project.tasks}
          dependencies={project.dependencies}
          resources={project.resources}
          allocations={project.allocations}
          roles={project.roles}
          customColumns={project.customColumns}
          onClose={() => setEditingTaskId(null)}
          onSaveTask={store.updateTask}
          onAddDependency={store.addDependency}
          onUpdateDependency={store.updateDependency}
          onDeleteDependency={store.deleteDependency}
          onSetTaskAllocations={store.setTaskAllocations}
        />
      )}

      {editingResource && (
        <ResourcePropertiesModal
          resource={editingResource}
          roles={project.roles}
          onClose={() => setEditingResourceId(null)}
          onSave={store.updateResource}
        />
      )}

      {filesOpen && (
        <ProjectFilesModal
          project={project}
          onClose={() => setFilesOpen(false)}
          onLoadProject={(next) => {
            store.loadProject(next);
            setSelectedTaskIds([]);
          }}
          onResetSample={() => {
            store.resetSampleProject();
            setSelectedTaskIds([]);
          }}
          onNotify={notify}
        />
      )}

      {settingsOpen && (
        <ProjectSettingsModal
          project={project}
          projectMode={projectMode}
          onClose={() => setSettingsOpen(false)}
          onSaveSettings={store.updateProjectSettings}
          onAddCustomColumn={store.addCustomColumn}
          onDeleteCustomColumn={store.deleteCustomColumn}
          onBackupProject={handleBackupProjectGan}
        />
      )}

      {baselinesOpen && (
        <BaselineModal
          baselines={project.baselines}
          activeBaselineId={project.activeBaselineId}
          onClose={() => setBaselinesOpen(false)}
          onCreate={store.createBaseline}
          onSelectActive={store.setActiveBaseline}
          onRename={store.renameBaseline}
          onDelete={store.deleteBaseline}
        />
      )}

      {asanSazOpen && (
        <AsanSazModal
          onClose={() => setAsanSazOpen(false)}
          onBackupProject={handleBackupProjectGan}
        />
      )}

      {availableUpdate && (
        <UpdatePromptModal
          updateInfo={availableUpdate}
          onClose={() => setAvailableUpdate(null)}
          onBackupProject={handleBackupProjectGan}
        />
      )}

      {/* Toast Banner */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 left-4 z-50 px-4 py-2.5 rounded-lg border shadow-lg flex items-center gap-2.5 text-xs font-medium max-w-sm ${
            toast.kind === 'error'
              ? 'bg-red-50 border-red-300 text-red-900'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toast.kind === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="بستن اعلان"
            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
