/**
 * Quint Status Tracker — singleton that tracks what Quint is currently doing.
 * Used by the living avatar on the frontend.
 */

// Last modified: 2026-02-05T08:25:26Z - CV-T109 test

export interface QuintState {
  status: 'idle' | 'thinking' | 'chatting' | 'reviewing' | 'coding' | 'assigning' | 'sleeping'
  platform: 'discord' | 'telegram' | 'opshub' | 'vscode' | null
  activity: string
  startedAt: string
  user?: string
}

type StatusCallback = (state: QuintState) => void

const listeners = new Set<StatusCallback>()

let currentState: QuintState = {
  status: 'idle',
  platform: null,
  activity: '',
  startedAt: new Date().toISOString(),
}

let idleTimer: ReturnType<typeof setTimeout> | null = null
let sleepCheckInterval: ReturnType<typeof setInterval> | null = null

/**
 * Check if it's sleeping time (00:00 – 07:00 CET).
 */
function isSleepingTime(): boolean {
  const now = new Date()
  // Convert to CET (Europe/Amsterdam)
  const cetStr = now.toLocaleString('en-US', { timeZone: 'Europe/Amsterdam' })
  const cetDate = new Date(cetStr)
  const hour = cetDate.getHours()
  return hour >= 0 && hour < 7
}

/**
 * Start the sleep schedule checker.
 */
function startSleepCheck() {
  if (sleepCheckInterval) return

  // Check every 60 seconds
  sleepCheckInterval = setInterval(() => {
    if (isSleepingTime() && currentState.status === 'idle') {
      setQuintStatus({ status: 'sleeping', platform: null, activity: 'Zzz...' })
    } else if (!isSleepingTime() && currentState.status === 'sleeping') {
      setQuintStatus({ status: 'idle', platform: null, activity: '' })
    }
  }, 60_000)

  // Initial check
  if (isSleepingTime()) {
    setQuintStatus({ status: 'sleeping', platform: null, activity: 'Zzz...' })
  }
}

/**
 * Update Quint's status. Partial updates merge with current state.
 */
export function setQuintStatus(state: Partial<QuintState>): void {
  // Clear any pending idle timer
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }

  const newState: QuintState = {
    ...currentState,
    ...state,
    startedAt: state.status && state.status !== currentState.status
      ? new Date().toISOString()
      : currentState.startedAt,
  }

  // Don't override sleeping with idle
  if (newState.status === 'idle' && isSleepingTime()) {
    newState.status = 'sleeping'
    newState.activity = 'Zzz...'
    newState.platform = null
  }

  currentState = newState

  // Notify all listeners
  for (const cb of listeners) {
    try {
      cb(currentState)
    } catch (err) {
      console.error('[QuintStatus] Listener error:', err)
    }
  }
}

/**
 * Set status and auto-reset to idle after a delay.
 */
export function setQuintStatusWithReset(state: Partial<QuintState>, resetMs = 10_000): void {
  setQuintStatus(state)

  idleTimer = setTimeout(() => {
    setQuintStatus({ status: 'idle', platform: null, activity: '', user: undefined })
  }, resetMs)
}

/**
 * Get the current Quint state.
 */
export function getQuintStatus(): QuintState {
  return { ...currentState }
}

/**
 * Register a callback for state changes.
 * Returns an unsubscribe function.
 */
export function onQuintStatusChange(callback: StatusCallback): () => void {
  listeners.add(callback)
  return () => { listeners.delete(callback) }
}

// Start sleep schedule on import
startSleepCheck()
