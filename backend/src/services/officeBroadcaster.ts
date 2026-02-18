/**
 * Office status broadcaster.
 * Periodically checks office status and emits changes via eventBus → WebSocket.
 * Only emits when something actually changed (diff detection).
 */

import { officeService } from './officeService.js'
import { eventBus } from './eventBus.js'

const BROADCAST_INTERVAL_MS = 5000 // 5 seconds
let lastHash = ''
let intervalId: ReturnType<typeof setInterval> | null = null

function hashStatus(status: unknown): string {
  // Simple hash: JSON stringify relevant fields
  return JSON.stringify(status)
}

async function checkAndBroadcast(): Promise<void> {
  try {
    const status = await officeService.getStatus()
    const currentHash = hashStatus(status)

    if (currentHash !== lastHash) {
      lastHash = currentHash
      eventBus.emit('office', {
        action: 'status_update',
        ...status,
      })
    }
  } catch (error) {
    console.error('[OfficeBroadcaster] Error:', error)
  }
}

export function startOfficeBroadcaster(): void {
  if (intervalId) return
  console.log('🏢 Office broadcaster started (5s interval)')
  // Initial broadcast
  checkAndBroadcast()
  intervalId = setInterval(checkAndBroadcast, BROADCAST_INTERVAL_MS)
}

export function stopOfficeBroadcaster(): void {
  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
}

/**
 * Force an immediate broadcast (e.g., after a presence event).
 */
export function broadcastOfficeNow(): void {
  checkAndBroadcast()
}
