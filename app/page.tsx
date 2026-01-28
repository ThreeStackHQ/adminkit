import { MoltBotChat } from '@/components/moltbot/MoltBotChat'

export default function DashboardPage() {
  return (
    <div className="flex h-full">
      {/* Main Dashboard Content */}
      <div className="flex-1 p-6">
        <h1 className="text-2xl font-semibold text-gray-900 mb-6">Dashboard</h1>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard title="Active Projects" value="0" />
          <StatCard title="Open Tasks" value="0" />
          <StatCard title="Pending Deployments" value="0" />
          <StatCard title="This Week" value="0 commits" />
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-medium text-gray-900 mb-4">Recent Activity</h2>
          <p className="text-gray-500 text-sm">No recent activity yet.</p>
        </div>
      </div>

      {/* MoltBot Chat Panel */}
      <div className="w-96 border-l border-gray-200 bg-white">
        <MoltBotChat />
      </div>
    </div>
  )
}

function StatCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="bg-white rounded-lg shadow p-4">
      <p className="text-sm text-gray-500">{title}</p>
      <p className="text-2xl font-semibold text-gray-900 mt-1">{value}</p>
    </div>
  )
}
