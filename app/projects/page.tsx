'use client'

import { useState } from 'react'
import { Plus, FolderKanban, ExternalLink, MoreVertical } from 'lucide-react'

// Placeholder data until API is connected
const mockProjects = [
  {
    id: '1',
    name: 'Customer Portal',
    slug: 'customer-portal',
    status: 'active',
    businessUnit: { name: 'SolveMatiq' },
    frontendUrl: 'https://customerportal.codevier.com',
    backendUrl: 'https://api-customerportal.codevier.com',
    tasksCount: 12,
    openTasks: 5,
  },
  {
    id: '2',
    name: 'Internal Dashboard',
    slug: 'internal-dashboard',
    status: 'provisioning',
    businessUnit: { name: 'CodeVier Operations Hub' },
    frontendUrl: null,
    backendUrl: null,
    tasksCount: 0,
    openTasks: 0,
  },
]

const statusColors = {
  draft: 'bg-gray-100 text-gray-800',
  provisioning: 'bg-yellow-100 text-yellow-800',
  active: 'bg-green-100 text-green-800',
  archived: 'bg-gray-100 text-gray-500',
  failed: 'bg-red-100 text-red-800',
}

export default function ProjectsPage() {
  const [filter, setFilter] = useState<string | null>(null)

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Projects</h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage your development projects and deployments
          </p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
          <Plus className="h-4 w-4" />
          New Project
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 mb-6">
        {['All', 'CodeVier Operations Hub', 'SolveMatiq', 'ServeMatiq'].map((unit) => (
          <button
            key={unit}
            onClick={() => setFilter(unit === 'All' ? null : unit)}
            className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
              (filter === null && unit === 'All') || filter === unit
                ? 'bg-blue-100 text-blue-700'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            {unit}
          </button>
        ))}
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {mockProjects.map((project) => (
          <div
            key={project.id}
            className="bg-white rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <div className="p-4">
              {/* Header */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                    <FolderKanban className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="font-medium text-gray-900">{project.name}</h3>
                    <p className="text-xs text-gray-500">
                      {project.businessUnit.name}
                    </p>
                  </div>
                </div>
                <button className="p-1 hover:bg-gray-100 rounded">
                  <MoreVertical className="h-4 w-4 text-gray-400" />
                </button>
              </div>

              {/* Status */}
              <div className="mb-3">
                <span
                  className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                    statusColors[project.status as keyof typeof statusColors]
                  }`}
                >
                  {project.status}
                </span>
              </div>

              {/* Stats */}
              <div className="flex items-center gap-4 text-sm text-gray-600 mb-3">
                <span>{project.tasksCount} tasks</span>
                <span>{project.openTasks} open</span>
              </div>

              {/* URLs */}
              {project.frontendUrl && (
                <div className="flex gap-2">
                  <a
                    href={project.frontendUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs text-blue-600 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Frontend
                  </a>
                  {project.backendUrl && (
                    <a
                      href={project.backendUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-xs text-blue-600 hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Backend
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 bg-gray-50 rounded-b-lg border-t">
              <a
                href={`/projects/${project.id}`}
                className="text-sm text-blue-600 hover:underline"
              >
                View Details
              </a>
            </div>
          </div>
        ))}

        {/* Empty state / Create new */}
        <div className="bg-white rounded-lg border-2 border-dashed border-gray-300 hover:border-blue-400 transition-colors cursor-pointer">
          <div className="p-8 flex flex-col items-center justify-center text-center h-full">
            <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center mb-3">
              <Plus className="h-6 w-6 text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-600">Create New Project</p>
            <p className="text-xs text-gray-400 mt-1">
              Start with MoltBot or click here
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
