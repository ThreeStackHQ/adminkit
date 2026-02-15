'use client'

import { cn } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { getPriorityEmoji } from '@/lib/icons'

interface BoardTask {
  id: string
  title: string
  status: string
  priority: string
  displayId: string | null
  projectName: string | null
  projectSlug: string | null
  assigneeName: string | null
  hasBlockers?: boolean
}

interface TaskBoardProps {
  tasks: BoardTask[]
}

const columns = [
  { key: 'backlog', label: 'Backlog', color: 'text-slate-400', dotColor: 'bg-slate-400' },
  { key: 'todo', label: 'To Do', color: 'text-blue-400', dotColor: 'bg-blue-400' },
  { key: 'in_progress', label: 'In Progress', color: 'text-amber-400', dotColor: 'bg-amber-400' },
  { key: 'review', label: 'Review', color: 'text-purple-400', dotColor: 'bg-purple-400' },
]

const priorityConfig: Record<string, { color: string }> = {
  critical: { color: 'text-red-400' },
  high: { color: 'text-orange-400' },
  medium: { color: 'text-yellow-400' },
  low: { color: 'text-slate-400' },
}

const priorityOrder: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
}

function sortByPriority(tasks: BoardTask[]): BoardTask[] {
  return [...tasks].sort((a, b) => {
    const aOrder = priorityOrder[a.priority] ?? 4
    const bOrder = priorityOrder[b.priority] ?? 4
    return aOrder - bOrder
  })
}

export function TaskBoard({ tasks }: TaskBoardProps) {
  const router = useRouter()

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider">Task Board</h3>
        <button
          onClick={() => router.push('/tasks')}
          className="text-xs text-slate-400 hover:text-white transition-colors"
        >
          View all →
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {columns.map((col) => {
          const colTasks = sortByPriority(tasks.filter((t) => t.status === col.key)).slice(0, 5)
          return (
            <div key={col.key} className="flex flex-col gap-2">
              {/* Column header */}
              <div className="flex items-center gap-2 px-2 py-1.5">
                <span className={cn('w-2 h-2 rounded-full', col.dotColor)} />
                <span className={cn('text-xs font-semibold uppercase tracking-wider', col.color)}>
                  {col.label}
                </span>
                <span className="text-xs text-slate-600 ml-auto">
                  {colTasks.length}
                </span>
              </div>

              {/* Cards */}
              <div className="flex flex-col gap-2 min-h-[80px]">
                {colTasks.length === 0 ? (
                  <div className="text-xs text-slate-600 text-center py-4">Empty</div>
                ) : (
                  colTasks.map((task) => {
                    return (
                      <button
                        key={task.id}
                        onClick={() => router.push(`/tasks?selected=${task.id}`)}
                        className={cn(
                          'text-left p-2 sm:p-3 rounded-lg',
                          'bg-white/[0.03] border border-white/[0.06]',
                          'hover:bg-white/[0.06] hover:border-white/[0.1]',
                          'transition-all duration-200',
                          'animate-card-in',
                          task.hasBlockers && 'opacity-70'
                        )}
                      >
                        <div className="flex items-start justify-between gap-1 mb-1.5">
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            {task.hasBlockers && (
                              <span className="text-[12px] shrink-0" title="Blocked by other tasks">
                                🔒
                              </span>
                            )}
                            <p className="text-xs font-medium text-white leading-tight line-clamp-2">
                              {task.title}
                            </p>
                          </div>
                          <span className="text-[10px] shrink-0">{getPriorityEmoji(task.priority)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {task.projectName && (
                            <span className="text-[10px] text-slate-500 bg-white/[0.05] px-1.5 py-0.5 rounded">
                              {task.projectName}
                            </span>
                          )}
                          {task.assigneeName && (
                            <span className="text-[10px] text-slate-400 ml-auto">
                              {task.assigneeName.split(' ')[0]}
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
