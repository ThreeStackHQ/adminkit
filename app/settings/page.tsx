'use client'

import { useState } from 'react'
import { Save, Github, Server, Globe, Bot } from 'lucide-react'

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('general')

  return (
    <div className="p-6">
      <div className="max-w-4xl">
        <h1 className="text-2xl font-semibold text-gray-900 mb-6">Settings</h1>

        {/* Tabs */}
        <div className="flex border-b mb-6">
          {[
            { id: 'general', label: 'General' },
            { id: 'integrations', label: 'Integrations' },
            { id: 'business-units', label: 'Business Units' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* General Settings */}
        {activeTab === 'general' && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="font-medium text-gray-900 mb-4">Profile</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    defaultValue="Ruud"
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    defaultValue="ruud@codevier.com"
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="font-medium text-gray-900 mb-4">Preferences</h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Dark Mode</p>
                    <p className="text-sm text-gray-500">
                      Enable dark theme for the interface
                    </p>
                  </div>
                  <button className="w-12 h-6 bg-gray-200 rounded-full relative">
                    <div className="w-5 h-5 bg-white rounded-full absolute left-0.5 top-0.5 shadow" />
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">Notifications</p>
                    <p className="text-sm text-gray-500">
                      Receive notifications for task updates
                    </p>
                  </div>
                  <button className="w-12 h-6 bg-blue-600 rounded-full relative">
                    <div className="w-5 h-5 bg-white rounded-full absolute right-0.5 top-0.5 shadow" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Integrations */}
        {activeTab === 'integrations' && (
          <div className="space-y-4">
            {/* GitHub */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center">
                  <Github className="h-6 w-6 text-gray-700" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium text-gray-900">GitHub</h3>
                    <span className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded-full">
                      Connected
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mt-1">
                    Sync repositories, issues, and pull requests
                  </p>
                  <div className="mt-3 text-sm text-gray-600">
                    <p>Organization: CodeVier</p>
                    <p>GitHub App: codevier-ops-hub</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Coolify */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                  <Server className="h-6 w-6 text-purple-600" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium text-gray-900">Coolify</h3>
                    <span className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded-full">
                      Connected
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mt-1">
                    Deploy applications and manage infrastructure
                  </p>
                  <div className="mt-3 text-sm text-gray-600">
                    <p>Server: coolify.codevier.com</p>
                    <p>Server IP: 46.224.238.157</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Cloudflare */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center">
                  <Globe className="h-6 w-6 text-orange-600" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium text-gray-900">Cloudflare</h3>
                    <span className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded-full">
                      Connected
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mt-1">
                    DNS management and domain routing
                  </p>
                  <div className="mt-3 text-sm text-gray-600">
                    <p>Zone: codevier.com</p>
                  </div>
                </div>
              </div>
            </div>

            {/* MoltBot */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                  <Bot className="h-6 w-6 text-blue-600" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium text-gray-900">MoltBot</h3>
                    <span className="px-2 py-1 text-xs bg-yellow-100 text-yellow-800 rounded-full">
                      Pending Setup
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mt-1">
                    AI assistant for project management via chat
                  </p>
                  <button className="mt-3 px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                    Configure MoltBot
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Business Units */}
        {activeTab === 'business-units' && (
          <div className="bg-white rounded-lg shadow">
            <div className="p-6 border-b">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-medium text-gray-900">Business Units</h2>
                  <p className="text-sm text-gray-500">
                    Organize projects by business unit
                  </p>
                </div>
                <button className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                  Add Unit
                </button>
              </div>
            </div>
            <div className="divide-y">
              {[
                { name: 'CodeVier Operations Hub', slug: 'codevier', projects: 1 },
                { name: 'SolveMatiq', slug: 'solvematiq', projects: 2 },
                { name: 'ServeMatiq', slug: 'servematiq', projects: 0 },
              ].map((unit) => (
                <div
                  key={unit.slug}
                  className="px-6 py-4 flex items-center justify-between"
                >
                  <div>
                    <p className="font-medium text-gray-900">{unit.name}</p>
                    <p className="text-sm text-gray-500">{unit.projects} projects</p>
                  </div>
                  <button className="text-sm text-gray-500 hover:text-gray-700">
                    Edit
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Save Button */}
        <div className="mt-6 flex justify-end">
          <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            <Save className="h-4 w-4" />
            Save Changes
          </button>
        </div>
      </div>
    </div>
  )
}
