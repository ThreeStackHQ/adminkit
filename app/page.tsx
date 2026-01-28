import { StatCard } from '@/components/dashboard/StatCard'
import { ActivityList } from '@/components/dashboard/ActivityList'

export default function DashboardPage() {
  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-sm text-slate-400">
            Overview of system performance and activities
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 h-9 px-4 bg-white/5 border border-white/[0.08] hover:bg-white/10 text-white rounded-lg text-sm font-medium transition-colors">
            <span className="material-symbols-outlined text-[18px]">calendar_today</span>
            Last 7 days
          </button>
          <button className="flex items-center gap-2 h-9 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]">
            <span className="material-symbols-outlined text-[18px]">add</span>
            New Project
          </button>
        </div>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Active Projects"
          value="12"
          change="+2"
          changeType="positive"
          icon="folder"
          chartColor="#3c83f6"
          chartPath="M0 35 Q 20 20 40 30 T 100 5"
        />
        <StatCard
          title="Open Tasks"
          value="34"
          change="5 High Priority"
          changeType="neutral"
          icon="task_alt"
          chartColor="#a855f7"
          chartPath="M0 20 L 15 25 L 30 15 L 45 28 L 60 10 L 75 20 L 90 15 L 100 5"
        />
        <StatCard
          title="Pending Deploys"
          value="3"
          change="Waiting"
          changeType="warning"
          icon="pending"
          chartColor="#3c83f6"
          chartPath="M0 30 H 20 V 20 H 50 V 10 H 80 V 5 H 100"
        />
        <StatCard
          title="Weekly Commits"
          value="432"
          change="+15%"
          changeType="positive"
          icon="commit"
          chartColor="#a855f7"
          chartPath="M0 35 C 20 35, 20 10, 40 15 C 60 20, 70 5, 100 10"
        />
      </div>

      {/* Recent Activity */}
      <ActivityList />
    </div>
  )
}
