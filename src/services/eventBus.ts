/**
 * In-process event bus for real-time WebSocket broadcasting.
 * Routes:  tasks | activity | deploys | notifications | sessions
 */

type Callback = (data: any) => void

class EventBus {
  private listeners = new Map<string, Set<Callback>>()

  on(channel: string, callback: Callback): void {
    if (!this.listeners.has(channel)) {
      this.listeners.set(channel, new Set())
    }
    this.listeners.get(channel)!.add(callback)
  }

  off(channel: string, callback: Callback): void {
    this.listeners.get(channel)?.delete(callback)
  }

  emit(channel: string, data: any): void {
    const cbs = this.listeners.get(channel)
    if (!cbs) return
    for (const cb of cbs) {
      try {
        cb(data)
      } catch (err) {
        console.error(`[EventBus] Error in listener for "${channel}":`, err)
      }
    }
  }
}

export const eventBus = new EventBus()
