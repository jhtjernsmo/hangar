import { useCallback, useEffect, useRef, useState } from 'react'
import type { Update as Found } from '@tauri-apps/plugin-updater'
import { isPreview } from './api'

/** Wait after start so the check never slows the first screen, then look again every few hours. */
const FIRST_CHECK_MS = 5000
const EVERY_MS = 6 * 60 * 60 * 1000

export interface Update {
  /** A newer version that is downloaded and ready to install. */
  ready: string | null
  problem: string | null
  restart: () => Promise<void>
}

/**
 * Looks for a newer release on GitHub and downloads it in the background. Tauri only accepts it
 * if it is signed with Hangar's key. Installing waits for the person, so a running agent is never
 * cut off by a restart.
 */
export function useUpdate(): Update {
  const [ready, setReady] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const found = useRef<Found | null>(null)

  useEffect(() => {
    if (isPreview) return
    let gone = false
    let busy = false
    const look = async () => {
      if (busy || found.current) return
      busy = true
      try {
        const { check } = await import('@tauri-apps/plugin-updater')
        const u = await check()
        if (u && !gone) {
          await u.download()
          found.current = u
          setReady(u.version)
        }
      } catch {
        // Offline, or no release yet: try again later without bothering anyone.
      } finally {
        busy = false
      }
    }
    const first = setTimeout(look, FIRST_CHECK_MS)
    const again = setInterval(look, EVERY_MS)
    return () => {
      gone = true
      clearTimeout(first)
      clearInterval(again)
    }
  }, [])

  const restart = useCallback(async () => {
    if (!found.current) return
    setProblem(null)
    try {
      await found.current.install()
      const { relaunch } = await import('@tauri-apps/plugin-process')
      await relaunch()
    } catch (e) {
      setProblem(`The update could not be installed: ${String(e)}`)
    }
  }, [])

  return { ready, problem, restart }
}
