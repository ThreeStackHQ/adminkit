'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { TaskDialog } from '@/components/tasks/TaskDialog'
import { TaskDetailPanel } from '@/components/tasks/TaskDetailPanel'
import { usePageContext } from '@/lib/usePageContext'
import { useAutoRefresh, triggerRefresh } from '@/lib/useAutoRefresh'
import { getTaskPriorityIcon, getTaskTypeIcon } from '@/lib/icons'
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
} from '@dnd-kit/core'

interface Task {
  id: string
  displayId: string | null
  title: string
  description: string | null
  status: string
  priority: string
  isCodeTask: boolean
  icon: string | null
  project: { id: string; name: string; businessUnitId: string } | null
  epic: { id: string; title: string } | null
  assignee: { id: string; name: string; email: string } | null
}

interface BusinessUnit {
  id: string
  name: string
  slug: string
}

interface Project {
  id: string
  name: string
  businessUnitId: string | null
}

const columns = [
  { id: 'backlog', label: 'Backlog', color: 'border-t-slate-500' },
  { id: 'todo', label: 'To Do', color: 'border-t-purple-500' },
  { id: 'in_progress', label: 'In Progress', color: 'border-t-primary' },
  { id: 'review', label: 'Review', color: 'border-t-orange-500' },
  { id: 'done', label: 'Done', color: 'border-t-green-500' },
]

const priorityOrder: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
}

const priorityConfig: Record<string, { label: string; bg: string; border: string; text: string }> = {
  low: { label: 'Low', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
  medium: { label: 'Medium', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', text: 'text-yellow-400' },
  high: { label: 'High', bg: 'bg-orange-500/10', border: 'border-orange-500/20', text: 'text-orange-400' },
  critical: { label: 'Critical', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
}

function TaskCard({ task, isDragging, onClick, onDoubleClick }: { task: Task; isDragging?: boolean; onClick?: () => void; onDoubleClick?: () => void }) {
  const priority = priorityConfig[task.priority] || priorityConfig.medium
  const priorityIcon = getTaskPriorityIcon(task.priority)
  const typeIcon = getTaskTypeIcon(task.title, task.isCodeTask, task.icon)
  const isDone = task.status === 'done'

  return (
    <div
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      className={cn(
        'bg-[#141414] p-3 rounded-lg border cursor-grab group transition-all',
        isDragging
          ? 'border-primary/60 shadow-[0_0_20px_-4px_rgba(59,130,246,0.4)] opacity-90 rotate-1'
          : 'border-white/[0.06] hover:border-white/[0.12]',
        isDone && 'opacity-50'
      )}
    >
      <div className="flex justify-between items-start mb-1.5">
        <div className="flex items-center gap-1">
          <span className={cn('material-symbols-outlined text-[12px]', isDone ? 'text-slate-600' : typeIcon.color)}>
            {typeIcon.icon}
          </span>
          <span className={cn('text-[10px] font-mono text-slate-600', isDone && 'line-through')}>
            {task.displayId ? `${task.displayId} · ` : ''}{task.project?.name || 'No project'}
          </span>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border font-medium',
            isDone ? 'bg-slate-800 text-slate-500 border-slate-700' : cn(priority.bg, priority.border, priority.text)
          )}
        >
          {!isDone && (
            <span className={cn('material-symbols-outlined text-[10px]', priorityIcon.color, priorityIcon.animate && 'animate-pulse')}>
              {priorityIcon.icon}
            </span>
          )}
          {isDone ? 'Done' : priority.label}
        </span>
      </div>

      <h3 className={cn('text-sm leading-snug group-hover:text-primary transition-colors', isDone ? 'text-slate-500 line-through' : 'text-slate-200')}>
        {task.title}
      </h3>

      <div className="flex items-center justify-between mt-2.5">
        <div className="flex items-center gap-1.5 text-slate-500 text-[10px]">
          {task.epic ? (
            <>
              <span className="material-symbols-outlined text-[14px]">rocket_launch</span>
              <span className="truncate max-w-[100px]">{task.epic.title}</span>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-[14px]">folder</span>
              <span className="truncate max-w-[100px]">{task.project?.name || 'No project'}</span>
            </>
          )}
        </div>
        {task.assignee ? (
          <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-[9px] font-medium text-white border border-[#141414]">
            {(task.assignee.name || '?').slice(0, 2).toUpperCase()}
          </div>
        ) : (
          <div className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center">
            <span className="material-symbols-outlined text-[12px] text-slate-400">person</span>
          </div>
        )}
      </div>
    </div>
  )
}

function DraggableTask({ task, onDetail, onEdit }: { task: Task; onDetail: (task: Task) => void; onEdit: (task: Task) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { task },
  })

  const style: React.CSSProperties = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.3 : 1,
    zIndex: isDragging ? 50 : undefined,
    position: 'relative' as const,
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <TaskCard task={task} onClick={() => onDetail(task)} onDoubleClick={() => onEdit(task)} />
    </div>
  )
}

function DroppableColumn({ id, children }: { id: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id })

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'p-2 flex-1 overflow-y-auto flex flex-col gap-2 min-h-[100px] transition-colors rounded-b-xl',
        isOver && 'bg-primary/5'
      )}
    >
      {children}
    </div>
  )
}

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-slate-500">Loading tasks...</div>}>
      <TasksContent />
    </Suspense>
  )
}

function TasksContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [activeTab, setActiveTab] = useState('All')
  const [selectedProject, setSelectedProject] = useState(searchParams.get('project') || '')
  const [selectedEpic, setSelectedEpic] = useState(searchParams.get('epic') || '')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedAssignee, setSelectedAssignee] = useState('')
  const [selectedPriority, setSelectedPriority] = useState('')
  const [tasks, setTasks] = useState<Task[]>([])
  const [archivedTasks, setArchivedTasks] = useState<Task[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>([])
  const [projectsList, setProjectsList] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<any>(null)

  // Detail panel state
  const [detailTaskId, setDetailTaskId] = useState<string | null>(searchParams.get('task'))

  const selectedTask = detailTaskId ? (tasks.find(t => t.id === detailTaskId) || archivedTasks.find(t => t.id === detailTaskId)) : null
  const selectedProj = selectedProject ? projectsList.find(p => p.id === selectedProject) : null

  usePageContext({
    filters: {
      tab: activeTab,
      ...(selectedProject ? { project: selectedProj?.name || selectedProject } : {}),
      ...(selectedAssignee ? { assignee: selectedAssignee } : {}),
      ...(selectedPriority ? { priority: selectedPriority } : {}),
      ...(searchQuery ? { search: searchQuery } : {}),
    },
    selectedTaskId: detailTaskId || undefined,
    selectedTaskTitle: selectedTask?.title || undefined,
    selectedProjectId: selectedProject || undefined,
    selectedProjectName: selectedProj?.name || undefined,
    viewMode: 'kanban',
  }, [activeTab, selectedProject, selectedAssignee, selectedPriority, searchQuery, detailTaskId, tasks, projectsList])

  const loadData = useCallback(() => {
    Promise.all([
      apiFetch<Task[]>('/api/tasks'),
      apiFetch<BusinessUnit[]>('/api/business-units'),
      apiFetch<Project[]>('/api/projects'),
      showArchived ? apiFetch<Task[]>('/api/tasks?status=archived') : Promise.resolve([]),
    ])
      .then(([t, b, p, a]) => {
        setTasks(t)
        setBusinessUnits(b)
        setProjectsList(p)
        setArchivedTasks(a)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [showArchived])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } })
  )

  useEffect(() => { loadData() }, [loadData])
  useAutoRefresh(loadData)

  // Sync filters and detail panel to URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (detailTaskId) params.set('task', detailTaskId); else params.delete('task')
    if (selectedEpic) params.set('epic', selectedEpic); else params.delete('epic')
    if (selectedProject) params.set('project', selectedProject); else params.delete('project')
    const newUrl = params.toString() ? `${window.location.pathname}?${params}` : window.location.pathname
    window.history.replaceState(null, '', newUrl)
  }, [detailTaskId, selectedEpic, selectedProject])

  const buMap = Object.fromEntries(businessUnits.map((b) => [b.id, b.name]))
  const tabs = ['All', ...businessUnits.map((b) => b.name)]

  // Projects filtered by active BU tab
  const visibleProjects =
    activeTab === 'All'
      ? projectsList
      : projectsList.filter((p) => p.businessUnitId && buMap[p.businessUnitId] === activeTab)

  // Unique assignees for filter dropdown
  const assignees = Array.from(
    new Map(
      tasks.filter((t) => t.assignee).map((t) => [t.assignee!.id, t.assignee!])
    ).values()
  )

  const filteredTasks = tasks.filter((t) => {
    if (activeTab !== 'All' && !(t.project && buMap[t.project.businessUnitId] === activeTab)) return false
    if (selectedProject && t.project?.id !== selectedProject) return false
    if (selectedEpic && t.epic?.id !== selectedEpic) return false
    if (searchQuery && !t.title.toLowerCase().includes(searchQuery.toLowerCase())) return false
    if (selectedAssignee && t.assignee?.id !== selectedAssignee) return false
    if (selectedPriority && t.priority !== selectedPriority) return false
    return true
  })

  // Get epic name for filter display
  const selectedEpicName = selectedEpic
    ? tasks.find(t => t.epic?.id === selectedEpic)?.epic?.title
    : null

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === event.active.id)
    setActiveTask(task || null)
  }, [tasks])

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    setActiveTask(null)
    const { active, over } = event
    if (!over) return

    const taskId = active.id as string
    const newStatus = over.id as string

    // Only process if dropped on a column
    if (!columns.find((c) => c.id === newStatus)) return

    const task = tasks.find((t) => t.id === taskId)
    if (!task || task.status === newStatus) return

    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
    )

    try {
      await apiFetch(`/api/tasks/${taskId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      })
      triggerRefresh()
    } catch (err) {
      console.error('Failed to update task status:', err)
      // Revert on failure
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: task.status } : t))
      )
    }
  }, [tasks])

  function openDetail(task: Task) {
    setDetailTaskId(task.id)
  }

  function openEdit(task: Task) {
    setEditingTask({
      id: task.id,
      title: task.title,
      description: task.description || '',
      projectId: task.project?.id || '',
      epicId: task.epic?.id || null,
      assigneeId: task.assignee?.id || null,
      priority: task.priority,
      status: task.status,
      isCodeTask: task.isCodeTask,
    })
    setDialogOpen(true)
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6 h-full -m-4 sm:-m-6 lg:-m-8">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3 sm:gap-4 px-4 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white">Tasks</h1>
          <p className="text-sm text-slate-400">
            Manage and track all tasks across projects
          </p>
        </div>
        <button
          onClick={() => { setEditingTask(null); setDialogOpen(true) }}
          className="flex items-center gap-2 h-9 px-3 sm:px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span className="hidden sm:inline">New Task</span>
        </button>
      </header>

      {/* Tabs */}
      <div className="border-b border-white/[0.08] px-4 sm:px-6 lg:px-8 overflow-x-auto">
        <div className="flex gap-4 sm:gap-6">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => { setActiveTab(tab); setSelectedProject('') }}
              className={cn(
                'pb-3 pt-1 px-1 text-sm font-medium border-b-2 transition-colors whitespace-nowrap',
                activeTab === tab
                  ? 'border-primary text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 sm:gap-3 px-4 sm:px-6 lg:px-8 -mt-2 flex-wrap">
        <div className="relative flex-1 min-w-[150px] max-w-xs">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-[18px]">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks..."
            className="w-full h-8 bg-[#1a1a1a] border border-white/[0.08] rounded-lg pl-9 pr-3 text-sm text-slate-300 placeholder-slate-500 focus:border-primary/50 focus:outline-none transition-colors"
          />
        </div>
        <select
          value={selectedProject}
          onChange={(e) => setSelectedProject(e.target.value)}
          className="h-8 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-2.5 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="" className="bg-[#1a1a1a] text-slate-300">All Projects</option>
          {visibleProjects.map((p) => (
            <option key={p.id} value={p.id} className="bg-[#1a1a1a] text-slate-300">{p.name}</option>
          ))}
        </select>
        <select
          value={selectedAssignee}
          onChange={(e) => setSelectedAssignee(e.target.value)}
          className="h-8 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-2.5 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="" className="bg-[#1a1a1a] text-slate-300">All Assignees</option>
          {assignees.map((a) => (
            <option key={a.id} value={a.id} className="bg-[#1a1a1a] text-slate-300">{a.name}</option>
          ))}
        </select>
        <select
          value={selectedPriority}
          onChange={(e) => setSelectedPriority(e.target.value)}
          className="h-8 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-2.5 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="" className="bg-[#1a1a1a] text-slate-300">All Priorities</option>
          <option value="critical" className="bg-[#1a1a1a] text-slate-300">Critical</option>
          <option value="high" className="bg-[#1a1a1a] text-slate-300">High</option>
          <option value="medium" className="bg-[#1a1a1a] text-slate-300">Medium</option>
          <option value="low" className="bg-[#1a1a1a] text-slate-300">Low</option>
        </select>
        {/* Epic filter badge */}
        {selectedEpic && (
          <div className="h-8 px-3 bg-purple-500/10 border border-purple-500/20 rounded-lg flex items-center gap-2 text-xs text-purple-400 font-medium">
            <span className="material-symbols-outlined text-[14px]">rocket_launch</span>
            {selectedEpicName || 'Epic'}
            <button
              onClick={() => setSelectedEpic('')}
              className="hover:text-white transition-colors"
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
        )}
        {(searchQuery || selectedProject || selectedAssignee || selectedPriority || selectedEpic) && (
          <button
            onClick={() => { setSearchQuery(''); setSelectedProject(''); setSelectedAssignee(''); setSelectedPriority(''); setSelectedEpic('') }}
            className="h-8 px-2.5 text-xs text-slate-400 hover:text-white border border-white/[0.08] rounded-lg hover:bg-white/5 transition-colors flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[14px]">close</span>
            Clear
          </button>
        )}
      </div>

      {/* Kanban Board */}
      {loading ? (
        <div className="text-center py-12 text-slate-500 px-4 sm:px-6 lg:px-8">Loading tasks...</div>
      ) : (
        <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div className="flex-1 overflow-x-auto overflow-y-hidden px-4 pb-4 sm:px-6 sm:pb-6 lg:px-8 lg:pb-8">
            <div className="flex gap-3 sm:gap-4 h-full snap-x snap-mandatory lg:snap-none">
              {columns.map((column) => {
                const columnTasks = filteredTasks
                  .filter((t) => t.status === column.id)
                  .sort((a, b) => (priorityOrder[a.priority] ?? 4) - (priorityOrder[b.priority] ?? 4))

                return (
                  <div
                    key={column.id}
                    className={cn(
                      'flex-1 min-w-[260px] sm:min-w-[240px] snap-center flex flex-col rounded-xl bg-white/[0.02] border border-white/[0.08] border-t-2',
                      column.color
                    )}
                  >
                    <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-white">{column.label}</span>
                        <span className="bg-white/5 text-slate-400 px-1.5 py-0.5 rounded text-xs border border-white/[0.08]">
                          {columnTasks.length}
                        </span>
                      </div>
                    </div>

                    <DroppableColumn id={column.id}>
                      {columnTasks.map((task) => (
                        <DraggableTask
                          key={task.id}
                          task={task}
                          onDetail={openDetail}
                          onEdit={openEdit}
                        />
                      ))}
                    </DroppableColumn>
                  </div>
                )
              })}
            </div>
          </div>

          <DragOverlay>
            {activeTask && <TaskCard task={activeTask} isDragging />}
          </DragOverlay>
        </DndContext>
      )}

      {/* Archived Tasks Section */}
      <div className="px-4 pb-4 sm:px-6 sm:pb-6 lg:px-8 lg:pb-8">
        <button
          onClick={() => setShowArchived(!showArchived)}
          className={cn(
            'flex items-center gap-2 h-8 px-3 rounded-lg text-sm font-medium transition-all border',
            showArchived
              ? 'bg-zinc-500/10 border-zinc-500/20 text-zinc-400'
              : 'bg-transparent border-white/[0.08] text-slate-500 hover:text-slate-300 hover:border-white/[0.12]'
          )}
        >
          <span className="material-symbols-outlined text-[16px]">
            {showArchived ? 'expand_less' : 'inventory_2'}
          </span>
          Archived
          {showArchived && archivedTasks.length > 0 && (
            <span className="bg-white/5 text-slate-400 px-1.5 py-0.5 rounded text-xs border border-white/[0.08]">
              {archivedTasks.length}
            </span>
          )}
        </button>

        {showArchived && (
          <div className="mt-3 rounded-xl bg-white/[0.02] border border-white/[0.08] overflow-hidden">
            {archivedTasks.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">No archived tasks</div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {archivedTasks.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => setDetailTaskId(task.id)}
                    className="flex items-center gap-4 px-4 py-3 hover:bg-white/[0.02] cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px] text-zinc-600">inventory_2</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-slate-400 truncate">{task.title}</div>
                      <div className="text-[10px] text-slate-600 mt-0.5">
                        {task.displayId ? `${task.displayId} · ` : ''}{task.project?.name || 'No project'}
                        {task.assignee && ` · ${task.assignee.name}`}
                      </div>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded border bg-zinc-500/10 border-zinc-500/20 text-zinc-500 font-medium">
                      Archived
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <TaskDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSaved={() => { loadData(); setDetailTaskId(null); triggerRefresh() }}
        task={editingTask}
      />

      {detailTaskId && (
        <TaskDetailPanel
          taskId={detailTaskId}
          onClose={() => setDetailTaskId(null)}
          onEdit={() => {
            const task = tasks.find((t) => t.id === detailTaskId)
            if (task) {
              openEdit(task)
              setDetailTaskId(null)
            }
          }}
        />
      )}
    </div>
  )
}
