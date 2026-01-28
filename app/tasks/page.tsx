'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'

interface Task {
  id: string
  code: string
  title: string
  priority: 'low' | 'medium' | 'high' | 'critical'
  status: 'backlog' | 'todo' | 'in_progress' | 'review' | 'done'
  category: string
  categoryIcon: string
  assignees: { initials: string; color: string }[]
  dueToday?: boolean
  progress?: number
  closed?: boolean
}

const mockTasks: Task[] = [
  {
    id: '1',
    code: 'CV-1024',
    title: 'Update documentation for CI pipeline runner configuration',
    priority: 'low',
    status: 'backlog',
    category: 'Wiki',
    categoryIcon: 'folder',
    assignees: [{ initials: 'N', color: 'bg-slate-700' }],
  },
  {
    id: '2',
    code: 'CV-1099',
    title: 'Audit unused S3 buckets in staging environment',
    priority: 'medium',
    status: 'backlog',
    category: 'AWS',
    categoryIcon: 'cloud',
    assignees: [{ initials: 'MK', color: 'bg-indigo-600' }],
  },
  {
    id: '3',
    code: 'CV-1102',
    title: 'Investigate memory leak in Auth Service v2.1',
    priority: 'high',
    status: 'todo',
    category: 'Backend',
    categoryIcon: 'bug_report',
    assignees: [
      { initials: 'AL', color: 'bg-pink-600' },
      { initials: 'JD', color: 'bg-blue-600' },
    ],
  },
  {
    id: '4',
    code: 'CV-1145',
    title: 'Implement refresh token rotation',
    priority: 'medium',
    status: 'todo',
    category: 'Auth',
    categoryIcon: 'security',
    assignees: [{ initials: 'SP', color: 'bg-orange-600' }],
  },
  {
    id: '5',
    code: 'CV-1088',
    title: 'Fix API latency on /orders endpoint causing timeouts',
    priority: 'critical',
    status: 'in_progress',
    category: 'Backend',
    categoryIcon: 'bug_report',
    assignees: [{ initials: 'JD', color: 'bg-blue-600' }],
    dueToday: true,
    progress: 75,
  },
  {
    id: '6',
    code: 'CV-1110',
    title: 'Update Redis cluster configuration',
    priority: 'low',
    status: 'in_progress',
    category: 'Infra',
    categoryIcon: 'database',
    assignees: [{ initials: 'RM', color: 'bg-teal-700' }],
  },
  {
    id: '7',
    code: 'CV-1056',
    title: 'Migration script for user tables',
    priority: 'medium',
    status: 'review',
    category: 'DB',
    categoryIcon: 'terminal',
    assignees: [{ initials: 'TS', color: 'bg-purple-600' }],
  },
  {
    id: '8',
    code: 'CV-1120',
    title: 'CSS Adjustments for dark mode toggle',
    priority: 'low',
    status: 'review',
    category: 'Frontend',
    categoryIcon: 'palette',
    assignees: [{ initials: 'AL', color: 'bg-pink-500' }],
  },
  {
    id: '9',
    code: 'CV-0992',
    title: 'Deploy v2.4 to Staging environment',
    priority: 'low',
    status: 'done',
    category: 'DevOps',
    categoryIcon: 'rocket_launch',
    assignees: [],
    closed: true,
  },
  {
    id: '10',
    code: 'CV-0985',
    title: 'Onboard new SRE team members',
    priority: 'low',
    status: 'done',
    category: 'HR',
    categoryIcon: 'group_add',
    assignees: [],
    closed: true,
  },
]

const columns = [
  { id: 'backlog', label: 'Backlog', color: 'border-t-slate-500', count: 8 },
  { id: 'todo', label: 'To Do', color: 'border-t-purple-500', count: 4 },
  { id: 'in_progress', label: 'In Progress', color: 'border-t-primary', count: 2 },
  { id: 'review', label: 'Review', color: 'border-t-orange-500', count: 3 },
  { id: 'done', label: 'Done', color: 'border-t-green-500', count: 12 },
]

const priorityConfig = {
  low: { label: 'Low', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400' },
  medium: { label: 'Medium', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', text: 'text-yellow-400' },
  high: { label: 'High', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
  critical: { label: 'Critical', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
}

export default function TasksPage() {
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board')

  return (
    <div className="flex flex-col h-full -m-8">
      {/* Header */}
      <header className="flex-shrink-0 flex items-center justify-between px-6 py-4 border-b border-white/[0.08] bg-glass-dark/50 backdrop-blur-sm">
        {/* Left: Breadcrumb & View Toggle */}
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 text-slate-400 text-sm">
            <span>Home</span>
            <span className="text-slate-600">/</span>
            <span className="text-white font-medium">Tasks</span>
          </div>
          <div className="h-5 w-px bg-white/[0.08]" />
          <div className="flex bg-white/5 p-1 rounded-lg border border-white/[0.08]">
            <button
              onClick={() => setViewMode('board')}
              className={cn(
                'px-3 py-1 rounded text-xs font-medium flex items-center gap-2 transition-colors',
                viewMode === 'board'
                  ? 'bg-white/10 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <span className="material-symbols-outlined text-[16px]">view_kanban</span>
              Board
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                'px-3 py-1 rounded text-xs font-medium flex items-center gap-2 transition-colors',
                viewMode === 'list'
                  ? 'bg-white/10 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <span className="material-symbols-outlined text-[16px]">format_list_bulleted</span>
              List
            </button>
          </div>
        </div>

        {/* Right: Search & Actions */}
        <div className="flex items-center gap-4">
          {/* Search */}
          <div className="hidden lg:flex items-center relative w-64">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-[18px]">
              search
            </span>
            <input
              type="text"
              placeholder="Filter tasks..."
              className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
            />
          </div>

          {/* Avatars */}
          <div className="flex -space-x-2">
            <div className="size-8 rounded-full border-2 border-[#0a0a0a] bg-purple-500 flex items-center justify-center text-xs font-bold text-white">
              JD
            </div>
            <div className="size-8 rounded-full border-2 border-[#0a0a0a] bg-green-500 flex items-center justify-center text-xs font-bold text-white">
              MK
            </div>
            <button className="size-8 rounded-full border-2 border-[#0a0a0a] bg-white/5 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors">
              <span className="material-symbols-outlined text-[18px]">add</span>
            </button>
          </div>

          <div className="h-5 w-px bg-white/[0.08]" />

          {/* New Task Button */}
          <button className="bg-primary hover:bg-blue-600 text-white h-9 px-4 rounded-lg text-sm font-semibold shadow-[0_0_15px_-3px_rgba(60,131,246,0.5)] flex items-center gap-2 transition-colors">
            <span className="material-symbols-outlined text-[18px]">add</span>
            New Task
          </button>
        </div>
      </header>

      {/* Kanban Board */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-6">
        <div className="flex h-full gap-4 min-w-[1400px]">
          {columns.map((column) => {
            const columnTasks = mockTasks.filter((t) => t.status === column.id)

            return (
              <div
                key={column.id}
                className={cn(
                  'flex-1 min-w-[280px] max-w-xs flex flex-col h-full rounded-xl bg-white/5 border border-white/[0.08] border-t-2',
                  column.color
                )}
              >
                {/* Column Header */}
                <div className="p-3 border-b border-white/[0.08] flex items-center justify-between sticky top-0 bg-white/5 backdrop-blur-sm rounded-t-xl z-10">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-200">{column.label}</span>
                    <span className="bg-white/5 text-slate-400 px-2 py-0.5 rounded text-xs font-medium border border-white/[0.08]">
                      {columnTasks.length}
                    </span>
                  </div>
                  <button className="text-slate-500 hover:text-white transition-colors">
                    <span className="material-symbols-outlined text-[18px]">
                      {column.id === 'done' ? 'check_circle' : column.id === 'todo' ? 'add' : 'more_horiz'}
                    </span>
                  </button>
                </div>

                {/* Column Content */}
                <div className="p-2 flex-1 overflow-y-auto flex flex-col gap-2">
                  {columnTasks.map((task) => {
                    const priority = priorityConfig[task.priority]
                    const isHighlighted = task.status === 'in_progress' && task.dueToday

                    return (
                      <div
                        key={task.id}
                        className={cn(
                          'bg-[#1a1a1a] p-3 rounded-lg border cursor-pointer group shadow-sm transition-all',
                          isHighlighted
                            ? 'border-primary/40 shadow-[0_0_15px_-5px_rgba(59,130,246,0.3)] hover:border-primary'
                            : 'border-white/[0.08] hover:border-slate-500',
                          task.closed && 'opacity-60 hover:opacity-100'
                        )}
                      >
                        {/* Task Header */}
                        <div className="flex justify-between items-start mb-2">
                          <span
                            className={cn(
                              'text-xs font-mono text-slate-500',
                              task.closed && 'line-through'
                            )}
                          >
                            {task.code}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] px-1.5 py-0.5 rounded border font-medium',
                              task.closed
                                ? 'bg-slate-700 text-slate-400 border-slate-600'
                                : cn(priority.bg, priority.border, priority.text)
                            )}
                          >
                            {task.closed ? 'Closed' : priority.label}
                          </span>
                        </div>

                        {/* Task Title */}
                        <h3
                          className={cn(
                            'text-sm font-medium mb-3 leading-snug group-hover:text-primary transition-colors',
                            task.closed ? 'text-slate-400 line-through' : 'text-slate-200'
                          )}
                        >
                          {task.title}
                        </h3>

                        {/* Progress Bar (if applicable) */}
                        {task.progress !== undefined && (
                          <div className="mb-3 w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-primary h-full rounded-full"
                              style={{ width: `${task.progress}%` }}
                            />
                          </div>
                        )}

                        {/* Task Footer */}
                        <div className="flex items-center justify-between mt-auto">
                          <div className="flex items-center gap-1.5 text-slate-500 text-xs">
                            {task.dueToday ? (
                              <>
                                <span className="material-symbols-outlined text-[14px] text-primary">
                                  timelapse
                                </span>
                                <span className="text-primary font-medium">Due Today</span>
                              </>
                            ) : (
                              <>
                                <span className="material-symbols-outlined text-[14px]">
                                  {task.categoryIcon}
                                </span>
                                <span>{task.category}</span>
                              </>
                            )}
                          </div>

                          {/* Assignees */}
                          {task.assignees.length > 0 ? (
                            <div className="flex -space-x-1">
                              {task.assignees.map((assignee, i) => (
                                <div
                                  key={i}
                                  className={cn(
                                    'size-6 rounded-full flex items-center justify-center text-[10px] text-white border border-[#1a1a1a]',
                                    assignee.color,
                                    isHighlighted && i === 0 && 'ring-2 ring-primary/20'
                                  )}
                                >
                                  {assignee.initials}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="size-6 rounded-full bg-slate-700 flex items-center justify-center text-[10px] text-slate-300">
                              <span className="material-symbols-outlined text-[14px]">check</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
