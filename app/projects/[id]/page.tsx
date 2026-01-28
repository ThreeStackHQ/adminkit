'use client'

import { useParams } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  ExternalLink,
  Github,
  Server,
  Database,
  Globe,
  CheckCircle,
  Clock,
  XCircle,
  RefreshCw,
} from 'lucide-react'

// Mock data
const mockProject = {
  id: '1',
  name: 'Customer Portal',
  slug: 'customer-portal',
  description: 'A self-service portal for customers to manage their accounts, view invoices, and submit support tickets.',
  status: 'active',
  businessUnit: { name: 'SolveMatiq', slug: 'solvematiq' },
  githubOwner: 'CodeVier',
  githubRepo: 'customer-portal',
  frontendUrl: 'https://customerportal.codevier.com',
  backendUrl: 'https://api-customerportal.codevier.com',
  coolifyProjectUuid: 'abc123',
  coolifyFrontendUuid: 'def456',
  coolifyBackendUuid: 'ghi789',
  coolifyDbUuid: 'jkl012',
  createdAt: '2024-01-15T10:30:00Z',
  provisioningSteps: [
    { step: 'github_repo', status: 'completed' },
    { step: 'cloudflare_dns', status: 'completed' },
    { step: 'coolify_project', status: 'completed' },
    { step: 'coolify_database', status: 'completed' },
    { step: 'coolify_frontend', status: 'completed' },
    { step: 'coolify_backend', status: 'completed' },
    { step: 'health_check', status: 'completed' },
  ],
  epics: [
    { id: '1', title: 'User Authentication', status: 'completed', tasksCount: 5 },
    { id: '2', title: 'Dashboard', status: 'in_progress', tasksCount: 8 },
    { id: '3', title: 'Invoice Management', status: 'planned', tasksCount: 12 },
  ],
}

const stepIcons = {
  github_repo: Github,
  cloudflare_dns: Globe,
  coolify_project: Server,
  coolify_database: Database,
  coolify_frontend: Globe,
  coolify_backend: Server,
  health_check: CheckCircle,
}

const stepLabels = {
  github_repo: 'GitHub Repository',
  cloudflare_dns: 'DNS Records',
  coolify_project: 'Coolify Project',
  coolify_database: 'Database',
  coolify_frontend: 'Frontend App',
  coolify_backend: 'Backend App',
  health_check: 'Health Check',
}

const statusIcons = {
  completed: CheckCircle,
  in_progress: Clock,
  failed: XCircle,
  pending: Clock,
}

const statusColors = {
  completed: 'text-green-600',
  in_progress: 'text-blue-600',
  failed: 'text-red-600',
  pending: 'text-gray-400',
}

export default function ProjectDetailPage() {
  const params = useParams()
  const project = mockProject // In real app, fetch based on params.id

  return (
    <div className="p-6">
      {/* Back link */}
      <Link
        href="/projects"
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Projects
      </Link>

      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold text-gray-900">{project.name}</h1>
            <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-800 rounded-full">
              {project.status}
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {project.businessUnit.name} &middot; {project.slug}
          </p>
          {project.description && (
            <p className="text-gray-600 mt-2 max-w-2xl">{project.description}</p>
          )}
        </div>
        <div className="flex gap-2">
          <button className="flex items-center gap-2 px-3 py-2 text-sm border rounded-lg hover:bg-gray-50">
            <RefreshCw className="h-4 w-4" />
            Redeploy
          </button>
        </div>
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {project.frontendUrl && (
          <a
            href={project.frontendUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 bg-white rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <Globe className="h-5 w-5 text-blue-600" />
            </div>
            <div className="flex-1">
              <p className="font-medium text-gray-900">Frontend</p>
              <p className="text-xs text-gray-500 truncate">{project.frontendUrl}</p>
            </div>
            <ExternalLink className="h-4 w-4 text-gray-400" />
          </a>
        )}

        {project.backendUrl && (
          <a
            href={project.backendUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 bg-white rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
              <Server className="h-5 w-5 text-purple-600" />
            </div>
            <div className="flex-1">
              <p className="font-medium text-gray-900">Backend API</p>
              <p className="text-xs text-gray-500 truncate">{project.backendUrl}</p>
            </div>
            <ExternalLink className="h-4 w-4 text-gray-400" />
          </a>
        )}

        {project.githubRepo && (
          <a
            href={`https://github.com/${project.githubOwner}/${project.githubRepo}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 bg-white rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
              <Github className="h-5 w-5 text-gray-700" />
            </div>
            <div className="flex-1">
              <p className="font-medium text-gray-900">GitHub Repository</p>
              <p className="text-xs text-gray-500">
                {project.githubOwner}/{project.githubRepo}
              </p>
            </div>
            <ExternalLink className="h-4 w-4 text-gray-400" />
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Infrastructure Status */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="font-medium text-gray-900 mb-4">Infrastructure</h2>
          <div className="space-y-3">
            {project.provisioningSteps.map((step) => {
              const Icon = stepIcons[step.step as keyof typeof stepIcons]
              const StatusIcon = statusIcons[step.status as keyof typeof statusIcons]
              const statusColor = statusColors[step.status as keyof typeof statusColors]

              return (
                <div key={step.step} className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-gray-100 rounded flex items-center justify-center">
                    <Icon className="h-4 w-4 text-gray-600" />
                  </div>
                  <span className="flex-1 text-sm text-gray-700">
                    {stepLabels[step.step as keyof typeof stepLabels]}
                  </span>
                  <StatusIcon className={`h-4 w-4 ${statusColor}`} />
                </div>
              )
            })}
          </div>
        </div>

        {/* Epics */}
        <div className="lg:col-span-2 bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-medium text-gray-900">Epics</h2>
            <button className="text-sm text-blue-600 hover:underline">
              + Add Epic
            </button>
          </div>
          <div className="space-y-3">
            {project.epics.map((epic) => (
              <div
                key={epic.id}
                className="flex items-center gap-4 p-3 bg-gray-50 rounded-lg"
              >
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{epic.title}</p>
                  <p className="text-xs text-gray-500">{epic.tasksCount} tasks</p>
                </div>
                <span
                  className={`px-2 py-1 text-xs rounded-full ${
                    epic.status === 'completed'
                      ? 'bg-green-100 text-green-800'
                      : epic.status === 'in_progress'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {epic.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
