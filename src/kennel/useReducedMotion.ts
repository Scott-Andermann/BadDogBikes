import { useEffect, useState } from 'react'
import { AccessibilityInfo, AppState } from 'react-native'

export function observeReducedMotion(onChange: (reduced: boolean) => void): () => void {
  let revision = 0
  const refresh = () => {
    const requested = ++revision
    AccessibilityInfo.isReduceMotionEnabled().then(
      (reduced) => {
        if (requested === revision) onChange(reduced)
      },
      () => {},
    )
  }
  const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
    revision++
    onChange(reduced)
  })
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') refresh()
  })
  refresh()
  return () => {
    revision++
    listener.remove()
    appState.remove()
  }
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true)
  useEffect(() => observeReducedMotion(setReduced), [])
  return reduced
}
