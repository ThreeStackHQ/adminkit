'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'

interface Task {
  id: string
  code: string
  title: string
  priority: 'low' | 'medium' | 'high' | 'critical'
  status: 'backlog' | 'todo' | 'in_progress' | 'review' | 'done'
  project: string
  businessUnit: string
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
    project: 'Customer Portal',
    businessUnit: 'SolveMatiq',
    category: 'Wiki',
    categoryIcon: 'folder',
    assignees: [{ initials: 'N', color: 'bg-slate-600' }],
  },
  {
    id: '2',
    code: 'CV-1099',
    title: 'Audit unused S3 buckets in staging environment',
    priority: 'medium',
    status: 'backlog',
    project: 'Customer Portal',
    businessUnit: 'SolveMatiq',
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
    project: 'Payment Gateway',
    businessUnit: 'CodeVier',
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
    project: 'Identity Provider',
    businessUnit: 'CodeVier',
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
    project: 'Customer Portal',
    businessUnit: 'SolveMatiq',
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
    project: 'Legacy DB Sync',
    businessUnit: 'ServeMatiq',
    category: 'Infra',
    categoryIcon: 'database',
    assignees: [{ initials: 'RM', color: 'bg-teal-600' }],
  },
  {
    id: '7',
    code: 'CV-1056',
    title: 'Migration script for user tables',
    priority: 'medium',
    status: 'review',
    project: 'Legacy DB Sync',
    businessUnit: 'ServeMatiq',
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
    project: 'Customer Portal',
    businessUnit: 'SolveMatiq',
    category: 'Frontend',
    categoryIcon: 'palette',
    assignees: [{ initials: 'AL', color: 'bg-pink-600' }],
  },
  {
    id: '9',
    code: 'CV-0992',
    title: 'Deploy v2.4 to Staging environment',
    priority: 'low',
    status: 'done',
    project: 'Payment Gateway',
    businessUnit: 'CodeVier',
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
    project: 'Notify Service',
    businessUnit: 'ServeMatiq',
    category: 'HR',
    categoryIcon: 'group_add',
    assignees: [],
    closed: true,
  },
]

const columns = [
  { id: 'backlog', label: 'Backlog', color: 'border-t-slate-500' },
  { id: 'todo', label: 'To Do', color: 'border-t-purple-500' },
  { id: 'in_progress', label: 'In Progress', color: 'border-t-primary' },
  { id: 'review', label: 'Review', color: 'border-t-orange-500' },
  { id: 'done', label: 'Done', color: 'border-t-green-500' },
]

const priorityConfig = {
  low: { label: 'Low', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
  medium: { label: 'Medium', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', text: 'text-yellow-400' },
  high: { label: 'High', bg: 'bg-orange-500/10', border: 'border-orange-500/20', text: 'text-orange-400' },
  critical: { label: 'Critical', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
}

const businessUnitTabs = ['All', 'CodeVier', 'SolveMatiq', 'ServeMatiq']

export default function TasksPage() {
  const [activeTab, setActiveTab] = useState('All')

  const filteredTasks =
    activeTab === 'All'
      ? mockTasks
      : mockTasks.filter((t) => t.businessUnit === activeTab)

  return (
    <div className="flex flex-col gap-6 h-full -m-8">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4 px-8 pt-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-white">Tasks</h1>
          <p className="text-sm text-slate-400">
            Manage and track all tasks across projects
          </p>
        </div>
        <button className="flex items-center gap-2 h-9 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]">
          <span className="material-symbols-outlined text-[18px]">add</span>
          New Task
        </button>
      </header>

      {/* Tabs */}
      <div className="border-b border-white/[0.08] px-8">
        <div className="flex gap-6">
          {businessUnitTabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'pb-3 pt-1 px-1 text-sm font-medium border-b-2 transition-colors',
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

      {/* Kanban Board */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden px-8 pb-8">
        <div className="flex gap-4 h-full">
          {columns.map((column) => {
            const columnTasks = filteredTasks.filter((t) => t.status === column.id)

            return (
              <div
                key={column.id}
                className={cn(
                  'flex-1 min-w-[240px] flex flex-col rounded-xl bg-white/[0.02] border border-white/[0.08] border-t-2',
                  column.color
                )}
              >
                {/* Column Header */}
                <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white">{column.label}</span>
                    <span className="bg-white/5 text-slate-400 px-1.5 py-0.5 rounded text-xs border border-white/[0.08]">
                      {columnTasks.length}
                    </span>
                  </div>
                  <button className="text-slate-500 hover:text-white transition-colors">
                    <span className="material-symbols-outlined text-[16px]">more_horiz</span>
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
                          'bg-[#141414] p-3 rounded-lg border cursor-pointer group transition-all',
                          isHighlighted
                            ? 'border-primary/40 shadow-[0_0_12px_-4px_rgba(59,130,246,0.3)]'
                            : 'border-white/[0.06] hover:border-white/[0.12]',
                          task.closed && 'opacity-50'
                        )}
                      >
                        {/* Task Header */}
                        <div className="flex justify-between items-start mb-1.5">
                          <span
                            className={cn(
                              'text-[10px] font-mono text-slate-600',
                              task.closed && 'line-through'
                            )}
                          >
                            {task.code}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] px-1.5 py-0.5 rounded border font-medium',
                              task.closed
                                ? 'bg-slate-800 text-slate-500 border-slate-700'
                                : cn(priority.bg, priority.border, priority.text)
                            )}
                          >
                            {task.closed ? 'Closed' : priority.label}
                          </span>
                        </div>

                        {/* Task Title */}
                        <h3
                          className={cn(
                            'text-sm leading-snug group-hover:text-primary transition-colors',
                            task.closed ? 'text-slate-500 line-through' : 'text-slate-200'
                          )}
                        >
                          {task.title}
                        </h3>

                        {/* Progress Bar */}
                        {task.progress !== undefined && (
                          <div className="mt-2.5 w-full bg-white/5 rounded-full h-1 overflow-hidden">
                            <div
                              className="bg-primary h-full rounded-full"
                              style={{ width: `${task.progress}%` }}
                            />
                          </div>
                        )}

                        {/* Task Footer */}
                        <div className="flex items-center justify-between mt-2.5">
                          <div className="flex items-center gap-1 text-slate-600 text-[10px]">
                            {task.dueToday ? (
                              <>
                                <span className="material-symbols-outlined text-[12px] text-primary">
                                  schedule
                                </span>
                                <span className="text-primary font-medium">Due Today</span>
                              </>
                            ) : (
                              <>
                                <span className="material-symbols-outlined text-[12px]">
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
                                    'w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-medium text-white border border-[#141414]',
                                    assignee.color
                                  )}
                                >
                                  {assignee.initials}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center">
                              <span className="material-symbols-outlined text-[12px] text-slate-400">check</span>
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
