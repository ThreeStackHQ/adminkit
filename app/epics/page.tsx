'use client'

import { useState } from 'react'
import { Plus, Target, MoreVertical, ChevronRight } from 'lucide-react'
import Link from 'next/link'

// Mock data
const mockEpics = [
  {
    id: '1',
    title: 'User Authentication',
    description: 'Implement secure user authentication with OAuth and 2FA support',
    status: 'completed',
    project: { id: '1', name: 'Customer Portal' },
    tasksCount: 5,
    completedTasks: 5,
    githubMilestoneNumber: 1,
  },
  {
    id: '2',
    title: 'Dashboard',
    description: 'Create main dashboard with widgets and real-time data',
    status: 'in_progress',
    project: { id: '1', name: 'Customer Portal' },
    tasksCount: 8,
    completedTasks: 3,
    githubMilestoneNumber: 2,
  },
  {
    id: '3',
    title: 'Invoice Management',
    description: 'PDF generation, payment tracking, and email notifications',
    status: 'planned',
    project: { id: '1', name: 'Customer Portal' },
    tasksCount: 12,
    completedTasks: 0,
    githubMilestoneNumber: 3,
  },
  {
    id: '4',
    title: 'API Design',
    description: 'Design and implement RESTful API endpoints',
    status: 'in_progress',
    project: { id: '2', name: 'Internal Dashboard' },
    tasksCount: 6,
    completedTasks: 2,
    githubMilestoneNumber: 1,
  },
]

const statusColors = {
  planned: 'bg-gray-100 text-gray-800',
  in_progress: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
}

export default function EpicsPage() {
  const [filter, setFilter] = useState<string | null>(null)

  const filteredEpics = filter
    ? mockEpics.filter((e) => e.status === filter)
    : mockEpics

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Epics</h1>
          <p className="text-sm text-gray-500 mt-1">
            Track major features and milestones across projects
          </p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
          <Plus className="h-4 w-4" />
          New Epic
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 mb-6">
        {['All', 'planned', 'in_progress', 'completed'].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status === 'All' ? null : status)}
            className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
              (filter === null && status === 'All') || filter === status
                ? 'bg-blue-100 text-blue-700'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            {status === 'All' ? status : status.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Epics List */}
      <div className="space-y-4">
        {filteredEpics.map((epic) => {
          const progress =
            epic.tasksCount > 0
              ? Math.round((epic.completedTasks / epic.tasksCount) * 100)
              : 0

          return (
            <div
              key={epic.id}
              className="bg-white rounded-lg shadow hover:shadow-md transition-shadow"
            >
              <div className="p-4">
                <div className="flex items-start gap-4">
                  {/* Icon */}
                  <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Target className="h-5 w-5 text-purple-600" />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-medium text-gray-900">{epic.title}</h3>
                        <p className="text-sm text-gray-500 mt-1">
                          {epic.project.name}
                          {epic.githubMilestoneNumber && (
                            <span className="text-gray-400">
                              {' '}
                              &middot; Milestone #{epic.githubMilestoneNumber}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${
                            statusColors[epic.status as keyof typeof statusColors]
                          }`}
                        >
                          {epic.status.replace('_', ' ')}
                        </span>
                        <button className="p-1 hover:bg-gray-100 rounded">
                          <MoreVertical className="h-4 w-4 text-gray-400" />
                        </button>
                      </div>
                    </div>

                    {epic.description && (
                      <p className="text-sm text-gray-600 mt-2 line-clamp-2">
                        {epic.description}
                      </p>
                    )}

                    {/* Progress */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="text-gray-600">
                          {epic.completedTasks} of {epic.tasksCount} tasks
                        </span>
                        <span className="text-gray-500">{progress}%</span>
                      </div>
                      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Arrow */}
                  <Link
                    href={`/epics/${epic.id}`}
                    className="p-2 hover:bg-gray-100 rounded-lg"
                  >
                    <ChevronRight className="h-5 w-5 text-gray-400" />
                  </Link>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {filteredEpics.length === 0 && (
        <div className="text-center py-12">
          <Target className="h-12 w-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No epics found</p>
        </div>
      )}
    </div>
  )
}
