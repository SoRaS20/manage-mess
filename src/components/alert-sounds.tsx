import { useEffect, useRef } from 'react'
import { useChats, useNotifications } from '@/api/hooks'
import { playSound, unlockSounds, type Sound } from '@/lib/sounds'

/** Plays when a newer ID shows up. What was already there when the app opened stays quiet. */
function useSoundForNew(sound: Sound, newestId: number | undefined) {
  const lastHeard = useRef<number>(undefined)
  useEffect(() => {
    if (newestId === undefined) return
    if (lastHeard.current !== undefined && newestId > lastHeard.current) playSound(sound)
    lastHeard.current = Math.max(newestId, lastHeard.current ?? 0)
  }, [sound, newestId])
}

/** A sound for each new message or notification while the app is on screen. */
export function AlertSounds() {
  const { data: chats } = useChats()
  const { data: notifications } = useNotifications()
  useSoundForNew('message', chats && Math.max(0, ...chats.map(({ last }) => (last && !last.isMine ? last.id : 0))))
  useSoundForNew('notification', notifications && Math.max(0, ...notifications.map((n) => n.id)))

  useEffect(() => {
    if (navigator.userActivation?.hasBeenActive) unlockSounds()
    window.addEventListener('click', unlockSounds)
    window.addEventListener('keydown', unlockSounds)
    return () => {
      window.removeEventListener('click', unlockSounds)
      window.removeEventListener('keydown', unlockSounds)
    }
  }, [])

  return null
}
