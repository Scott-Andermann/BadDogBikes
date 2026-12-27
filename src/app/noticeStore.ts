/** A message drawn in the page. Alert.alert does nothing in a browser, so the web shows its messages here. */
export type Notice = { title: string; message: string }

let current: Notice | null = null
const listeners = new Set<() => void>()
const change = (next: Notice | null) => {
  current = next
  listeners.forEach((listener) => listener())
}

export const showNotice = (title: string, message: string) => change({ title, message })
export const dismissNotice = () => change(null)
export const currentNotice = () => current
export function subscribeNotice(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
