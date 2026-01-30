'use client'

import { useState, useEffect, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { formatDistanceToNow } from 'date-fns'

interface Report {
  id: string
  reportNumber: string
  type: 'bug' | 'feature'
  description: string
  projectName: string
  projectId: string | null
  reporterDiscordName: string
  reporterEmail: string
  status: 'pending_approval' | 'approved' | 'rejected'
  isVerified: boolean
  stepsToReproduce?: string
  attachments: Array<{
    url: string
    filename: string
    contentType: string
  }>
  createdAt: string
  task?: {
    id: string
    title: string
    status: string
  }
  approvedBy?: string
}

interface Project {
  id: string
  name: string
}

const statusTabs = [
  { id: 'all', label: 'All', count: 0 },
  { id: 'pending_approval', label: 'Pending', count: 0 },
  { id: 'approved', label: 'Approved', count: 0 },
  { id: 'rejected', label: 'Rejected', count: 0 },
]

const typeFilters = [
  { id: 'all', label: 'All', icon: '' },
  { id: 'bug', label: 'Bugs', icon: '🐛' },
  { id: 'feature', label: 'Features', icon: '💡' },
]

function ReportCard({ report, onApprove, onReject, isProcessing }: {
  report: Report
  onApprove: (id: string) => void
  onReject: (id: string) => void
  isProcessing: boolean
}) {
  const isPending = report.status === 'pending_approval'
  const isApproved = report.status === 'approved'
  const isRejected = report.status === 'rejected'
  
  const statusConfig = {
    pending_approval: { bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', text: 'text-yellow-400' },
    approved: { bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400' },
    rejected: { bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
  }
  
  const status = statusConfig[report.status] || statusConfig.pending_approval
  
  const truncatedDescription = report.description.length > 150 
    ? report.description.substring(0, 150) + '...' 
    : report.description

  return (
    <div className="bg-[#141414] border border-white/[0.08] rounded-lg p-4 hover:border-white/[0.12] transition-colors">
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">
            {report.type === 'bug' ? '🐛' : '💡'}
          </span>
          <div className="flex flex-col">
            <span className="text-sm font-mono text-slate-300 font-medium">
              {report.reportNumber}
            </span>
            <span className="text-xs text-slate-500">
              {report.projectName}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {report.isVerified ? (
            <span className="text-xs text-green-400" title="Verified user">🟢 Geverifieerd</span>
          ) : (
            <span className="text-xs text-orange-400" title="Unverified user">🟠 Niet geverifieerd</span>
          )}
          <span className={cn(
            'text-xs px-2 py-1 rounded border font-medium capitalize',
            status.bg, status.border, status.text
          )}>
            {report.status === 'pending_approval' ? 'Pending' : report.status}
          </span>
        </div>
      </div>

      {/* Description */}
      <p className="text-sm text-slate-200 leading-relaxed mb-3">
        {truncatedDescription}
      </p>

      {/* Reporter and metadata */}
      <div className="flex items-center justify-between text-xs text-slate-500 mb-4">
        <div className="flex items-center gap-4">
          <span>
            Reporter: <span className="text-slate-300">{report.reporterDiscordName}</span>
          </span>
          <span>
            {formatDistanceToNow(new Date(report.createdAt), { addSuffix: true })}
          </span>
          {report.attachments.length > 0 && (
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">attach_file</span>
              {report.attachments.length}
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
      {isPending && (
        <div className="flex items-center gap-2 pt-3 border-t border-white/[0.08]">
          <button
            onClick={() => onApprove(report.id)}
            disabled={isProcessing}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-md text-sm font-medium transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">check</span>
            Approve ✅
          </button>
          <button
            onClick={() => onReject(report.id)}
            disabled={isProcessing}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-md text-sm font-medium transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
            Reject ❌
          </button>
        </div>
      )}

      {/* Task link for approved reports */}
      {isApproved && report.task && (
        <div className="pt-3 border-t border-white/[0.08]">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Task created:</span>
            <a 
              href={`/tasks?task=${report.task.id}`}
              className="text-primary hover:text-blue-400 transition-colors"
            >
              {report.task.title}
            </a>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [processingReports, setProcessingReports] = useState<Set<string>>(new Set())
  
  // Filters
  const [activeStatusTab, setActiveStatusTab] = useState('all')
  const [activeTypeFilter, setActiveTypeFilter] = useState('all')
  const [selectedProject, setSelectedProject] = useState('')
  
  const loadData = useCallback(async () => {
    try {
      const [reportsData, projectsData] = await Promise.all([
        apiFetch<Report[]>('/api/reports'),
        apiFetch<Project[]>('/api/projects')
      ])
      setReports(reportsData)
      setProjects(projectsData)
    } catch (error) {
      console.error('Failed to load reports data:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Filter reports
  const filteredReports = reports.filter(report => {
    if (activeStatusTab !== 'all' && report.status !== activeStatusTab) return false
    if (activeTypeFilter !== 'all' && report.type !== activeTypeFilter) return false
    if (selectedProject && report.projectId !== selectedProject) return false
    return true
  })

  // Calculate tab counts
  const tabCounts = statusTabs.reduce((acc, tab) => {
    if (tab.id === 'all') {
      acc[tab.id] = reports.length
    } else {
      acc[tab.id] = reports.filter(r => r.status === tab.id).length
    }
    return acc
  }, {} as Record<string, number>)

  const handleApprove = async (reportId: string) => {
    setProcessingReports(prev => new Set(prev).add(reportId))
    
    try {
      await apiFetch(`/api/reports/${reportId}/approve`, {
        method: 'PATCH'
      })
      
      // Show success toast
      // TODO: Add toast notification
      
      // Reload data to reflect changes
      await loadData()
    } catch (error) {
      console.error('Failed to approve report:', error)
      // TODO: Add error toast
    } finally {
      setProcessingReports(prev => {
        const newSet = new Set(prev)
        newSet.delete(reportId)
        return newSet
      })
    }
  }

  const handleReject = async (reportId: string) => {
    // Optional: Add confirmation dialog
    const reason = prompt('Reason for rejection (optional):')
    
    setProcessingReports(prev => new Set(prev).add(reportId))
    
    try {
      await apiFetch(`/api/reports/${reportId}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ reason })
      })
      
      // Show success toast
      // TODO: Add toast notification
      
      // Reload data to reflect changes
      await loadData()
    } catch (error) {
      console.error('Failed to reject report:', error)
      // TODO: Add error toast
    } finally {
      setProcessingReports(prev => {
        const newSet = new Set(prev)
        newSet.delete(reportId)
        return newSet
      })
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6 h-full">
        <header className="flex justify-between items-center">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold text-white">Reports</h1>
            <p className="text-sm text-slate-400">
              Manage incoming bug reports and feature requests
            </p>
          </div>
        </header>
        <div className="text-center py-12 text-slate-500">Loading reports...</div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 h-full">
      {/* Header */}
      <header className="flex justify-between items-center">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-white">Reports</h1>
          <p className="text-sm text-slate-400">
            Manage incoming bug reports and feature requests
          </p>
        </div>
      </header>

      {/* Status Tabs */}
      <div className="border-b border-white/[0.08]">
        <div className="flex gap-6">
          {statusTabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveStatusTab(tab.id)}
              className={cn(
                'pb-3 pt-1 px-1 text-sm font-medium border-b-2 transition-colors flex items-center gap-2',
                activeStatusTab === tab.id
                  ? 'border-primary text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              )}
            >
              <span>{tab.label}</span>
              <span className="bg-white/10 text-slate-300 px-1.5 py-0.5 rounded text-xs">
                {tabCounts[tab.id] || 0}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        {/* Type Filter */}
        <div className="flex items-center gap-1 bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-1">
          {typeFilters.map(filter => (
            <button
              key={filter.id}
              onClick={() => setActiveTypeFilter(filter.id)}
              className={cn(
                'px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5',
                activeTypeFilter === filter.id
                  ? 'bg-primary/20 text-primary border border-primary/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              )}
            >
              {filter.icon && <span>{filter.icon}</span>}
              {filter.label}
            </button>
          ))}
        </div>

        {/* Project Filter */}
        <select
          value={selectedProject}
          onChange={(e) => setSelectedProject(e.target.value)}
          className="h-9 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="" className="bg-[#1a1a1a] text-slate-300">All Projects</option>
          {projects.map(project => (
            <option key={project.id} value={project.id} className="bg-[#1a1a1a] text-slate-300">
              {project.name}
            </option>
          ))}
        </select>

        {/* Clear Filters — only show when multiple filters are active */}
        {(activeTypeFilter !== 'all' && selectedProject) && (
          <button
            onClick={() => {
              setActiveTypeFilter('all')
              setSelectedProject('')
            }}
            className="h-9 px-3 text-xs text-slate-400 hover:text-white border border-white/[0.08] rounded-lg hover:bg-white/5 transition-colors flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[14px]">close</span>
            Clear
          </button>
        )}
      </div>

      {/* Reports Grid */}
      {filteredReports.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <div className="flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[48px] text-slate-600">inbox</span>
            <div>
              <p className="text-lg font-medium">No reports found</p>
              <p className="text-sm">Try adjusting your filters or check back later.</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 pb-8">
          {filteredReports.map(report => (
            <ReportCard
              key={report.id}
              report={report}
              onApprove={handleApprove}
              onReject={handleReject}
              isProcessing={processingReports.has(report.id)}
            />
          ))}
        </div>
      )}
    </div>
  )
}