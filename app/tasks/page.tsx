'use client'

import { useState } from 'react'
import { Plus, CheckSquare, MoreVertical, User, Tag } from 'lucide-react'

// Mock data
const mockTasks = [
  {
    id: '1',
    title: 'Implement login form',
    description: 'Create responsive login form with email/password fields',
    status: 'done',
    priority: 'high',
    project: { name: 'Customer Portal' },
    epic: { title: 'User Authentication' },
    assignee: { name: 'John Doe' },
    githubIssueNumber: 12,
  },
  {
    id: '2',
    title: 'Add OAuth providers',
    description: 'Integrate Google and GitHub OAuth authentication',
    status: 'in_progress',
    priority: 'high',
    project: { name: 'Customer Portal' },
    epic: { title: 'User Authentication' },
    assignee: { name: 'Jane Smith' },
    githubIssueNumber: 15,
  },
  {
    id: '3',
    title: 'Design dashboard layout',
    description: 'Create wireframes and implement responsive dashboard grid',
    status: 'review',
    priority: 'medium',
    project: { name: 'Customer Portal' },
    epic: { title: 'Dashboard' },
    assignee: null,
    githubIssueNumber: 18,
  },
  {
    id: '4',
    title: 'Setup CI/CD pipeline',
    description: 'Configure GitHub Actions for automated testing and deployment',
    status: 'todo',
    priority: 'critical',
    project: { name: 'Internal Dashboard' },
    epic: null,
    assignee: null,
    githubIssueNumber: null,
  },
  {
    id: '5',
    title: 'Database migrations',
    description: 'Set up Drizzle migrations for initial schema',
    status: 'backlog',
    priority: 'low',
    project: { name: 'Internal Dashboard' },
    epic: { title: 'API Design' },
    assignee: null,
    githubIssueNumber: null,
  },
]

const columns = [
  { id: 'backlog', label: 'Backlog', color: 'bg-gray-100' },
  { id: 'todo', label: 'To Do', color: 'bg-yellow-100' },
  { id: 'in_progress', label: 'In Progress', color: 'bg-blue-100' },
  { id: 'review', label: 'Review', color: 'bg-purple-100' },
  { id: 'done', label: 'Done', color: 'bg-green-100' },
]

const priorityColors = {
  low: 'bg-gray-100 text-gray-600',
  medium: 'bg-blue-100 text-blue-600',
  high: 'bg-orange-100 text-orange-600',
  critical: 'bg-red-100 text-red-600',
}

export default function TasksPage() {
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban')

  return (
    <div className="p-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Tasks</h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage and track tasks across all projects
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* View Toggle */}
          <div className="flex bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1 text-sm rounded ${
                viewMode === 'kanban'
                  ? 'bg-white shadow text-gray-900'
                  : 'text-gray-600'
              }`}
            >
              Kanban
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 text-sm rounded ${
                viewMode === 'list'
                  ? 'bg-white shadow text-gray-900'
                  : 'text-gray-600'
              }`}
            >
              List
            </button>
          </div>
          <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            <Plus className="h-4 w-4" />
            New Task
          </button>
        </div>
      </div>

      {/* Kanban Board */}
      {viewMode === 'kanban' && (
        <div className="flex-1 overflow-x-auto">
          <div className="flex gap-4 h-full min-w-max pb-4">
            {columns.map((column) => {
              const columnTasks = mockTasks.filter((t) => t.status === column.id)

              return (
                <div
                  key={column.id}
                  className="w-72 flex-shrink-0 flex flex-col"
                >
                  {/* Column Header */}
                  <div
                    className={`px-3 py-2 rounded-t-lg ${column.color} flex items-center justify-between`}
                  >
                    <span className="font-medium text-gray-900">
                      {column.label}
                    </span>
                    <span className="text-sm text-gray-600">
                      {columnTasks.length}
                    </span>
                  </div>

                  {/* Column Content */}
                  <div className="flex-1 bg-gray-50 rounded-b-lg p-2 space-y-2 overflow-y-auto">
                    {columnTasks.map((task) => (
                      <div
                        key={task.id}
                        className="bg-white rounded-lg shadow p-3 cursor-pointer hover:shadow-md transition-shadow"
                      >
                        {/* Priority & Project */}
                        <div className="flex items-center justify-between mb-2">
                          <span
                            className={`px-2 py-0.5 text-xs rounded ${
                              priorityColors[
                                task.priority as keyof typeof priorityColors
                              ]
                            }`}
                          >
                            {task.priority}
                          </span>
                          <button className="p-1 hover:bg-gray-100 rounded">
                            <MoreVertical className="h-3 w-3 text-gray-400" />
                          </button>
                        </div>

                        {/* Title */}
                        <h4 className="font-medium text-gray-900 text-sm mb-1">
                          {task.title}
                        </h4>

                        {/* Project & Epic */}
                        <div className="flex items-center gap-1 text-xs text-gray-500 mb-2">
                          <span>{task.project.name}</span>
                          {task.epic && (
                            <>
                              <span>&middot;</span>
                              <span>{task.epic.title}</span>
                            </>
                          )}
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-between pt-2 border-t">
                          {task.githubIssueNumber ? (
                            <span className="text-xs text-gray-400">
                              #{task.githubIssueNumber}
                            </span>
                          ) : (
                            <span />
                          )}
                          {task.assignee ? (
                            <div className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center">
                              <span className="text-xs text-white font-medium">
                                {task.assignee.name.charAt(0)}
                              </span>
                            </div>
                          ) : (
                            <div className="w-6 h-6 bg-gray-100 rounded-full flex items-center justify-center">
                              <User className="h-3 w-3 text-gray-400" />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Add Task Button */}
                    <button className="w-full p-2 border-2 border-dashed border-gray-200 rounded-lg text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600 transition-colors">
                      + Add Task
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* List View */}
      {viewMode === 'list' && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Task
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Project
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Priority
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Assignee
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {mockTasks.map((task) => (
                <tr key={task.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <CheckSquare className="h-4 w-4 text-gray-400" />
                      <span className="font-medium text-gray-900">
                        {task.title}
                      </span>
                      {task.githubIssueNumber && (
                        <span className="text-xs text-gray-400">
                          #{task.githubIssueNumber}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {task.project.name}
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-gray-600">
                      {task.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-1 text-xs rounded ${
                        priorityColors[
                          task.priority as keyof typeof priorityColors
                        ]
                      }`}
                    >
                      {task.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {task.assignee ? (
                      <span className="text-sm text-gray-600">
                        {task.assignee.name}
                      </span>
                    ) : (
                      <span className="text-sm text-gray-400">Unassigned</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
