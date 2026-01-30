'use client'

import { cn } from '@/lib/utils'
import type { QuintState } from '@/lib/useQuintStatus'
import styles from './QuintAvatar.module.css'

interface QuintAvatarProps {
  state: QuintState
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const sizeMap = {
  sm: 40,
  md: 80,
  lg: 160,
}

const glowColors: Record<QuintState['status'], string> = {
  idle: '60, 131, 246',       // blue
  thinking: '168, 85, 247',   // purple
  chatting: '34, 197, 94',    // green
  reviewing: '245, 158, 11',  // amber
  coding: '6, 182, 212',      // cyan
  assigning: '59, 130, 246',  // blue bright
  sleeping: '30, 58, 138',    // dim blue
}

const statusIcons: Record<string, string> = {
  discord: 'forum',
  telegram: 'send',
  opshub: 'dashboard',
  vscode: 'terminal',
}

export function QuintAvatar({ state, size = 'md', className }: QuintAvatarProps) {
  const px = sizeMap[size]
  const rgb = glowColors[state.status]
  const eyeScale = size === 'sm' ? 0.5 : size === 'md' ? 1 : 2
  const showPlatform = size !== 'sm' && state.platform
  const showExtras = size !== 'sm'

  return (
    <div
      className={cn(styles.avatarWrap, className)}
      style={{
        width: px,
        height: px,
        '--glow-rgb': rgb,
        '--glow-color': `rgb(${rgb})`,
      } as React.CSSProperties}
    >
      {/* Outer glow ring */}
      <div
        className={cn(
          styles.glowRing,
          state.status === 'sleeping' && styles.sleeping,
          state.status === 'thinking' && styles.pulseFast,
          state.status === 'idle' && styles.breathe,
          state.status === 'chatting' && styles.bounce,
          state.status === 'reviewing' && styles.scan,
          state.status === 'coding' && styles.matrixPulse,
          state.status === 'assigning' && styles.expandContract,
        )}
      />

      {/* Main orb / face */}
      <div className={cn(
        styles.orb,
        state.status === 'sleeping' && styles.orbSleeping,
      )}>
        {/* Gradient hologram effect */}
        <div className={styles.holoGradient} />

        {/* Eyes */}
        <div className={styles.eyes} style={{ transform: `scale(${eyeScale})` }}>
          {state.status === 'sleeping' ? (
            <>
              <div className={cn(styles.eye, styles.eyeClosed)} />
              <div className={cn(styles.eye, styles.eyeClosed)} />
            </>
          ) : state.status === 'thinking' ? (
            <>
              <div className={cn(styles.eye, styles.eyeLookUp)} />
              <div className={cn(styles.eye, styles.eyeLookUp)} />
            </>
          ) : state.status === 'reviewing' ? (
            <>
              <div className={cn(styles.eye, styles.eyeSquint, styles.scanEye)} />
              <div className={cn(styles.eye, styles.eyeSquint, styles.scanEye)} />
            </>
          ) : state.status === 'coding' ? (
            <>
              <div className={cn(styles.eye, styles.eyeFocused)} />
              <div className={cn(styles.eye, styles.eyeFocused)} />
            </>
          ) : state.status === 'assigning' ? (
            <>
              <div className={cn(styles.eye, styles.eyeWide)} />
              <div className={cn(styles.eye, styles.eyeWide)} />
            </>
          ) : (
            <>
              <div className={cn(styles.eye, styles.eyeNormal, styles.blink)} />
              <div className={cn(styles.eye, styles.eyeNormal, styles.blink)} />
            </>
          )}
        </div>

        {/* Thinking dots */}
        {showExtras && state.status === 'thinking' && (
          <div className={styles.thinkingDots}>
            <span className={styles.dot} />
            <span className={cn(styles.dot, styles.dotDelay1)} />
            <span className={cn(styles.dot, styles.dotDelay2)} />
          </div>
        )}

        {/* Chat bubble indicator */}
        {showExtras && state.status === 'chatting' && (
          <div className={styles.chatBubble}>
            <span className="material-symbols-outlined" style={{ fontSize: px * 0.15 }}>
              chat_bubble
            </span>
          </div>
        )}

        {/* Code brackets */}
        {showExtras && state.status === 'reviewing' && (
          <div className={styles.codeBrackets}>
            <span style={{ fontSize: px * 0.12, fontFamily: 'monospace', color: `rgb(${rgb})` }}>{'{ }'}</span>
          </div>
        )}

        {/* Coding cursor */}
        {showExtras && state.status === 'coding' && (
          <div className={styles.cursorBlink}>
            <span style={{ fontSize: px * 0.12, fontFamily: 'monospace', color: `rgb(${rgb})` }}>▊</span>
          </div>
        )}

        {/* Assigning arrow */}
        {showExtras && state.status === 'assigning' && (
          <div className={styles.arrowOut}>
            <span className="material-symbols-outlined" style={{ fontSize: px * 0.15, color: `rgb(${rgb})` }}>
              arrow_outward
            </span>
          </div>
        )}

        {/* Sleeping Zzz */}
        {showExtras && state.status === 'sleeping' && (
          <div className={styles.zzz}>
            <span className={styles.z1}>z</span>
            <span className={styles.z2}>Z</span>
            <span className={styles.z3}>Z</span>
          </div>
        )}
      </div>

      {/* Platform indicator */}
      {showPlatform && state.platform && (
        <div className={styles.platformBadge}>
          <span
            className="material-symbols-outlined"
            style={{ fontSize: Math.max(12, px * 0.14) }}
          >
            {statusIcons[state.platform] || 'public'}
          </span>
        </div>
      )}
    </div>
  )
}
