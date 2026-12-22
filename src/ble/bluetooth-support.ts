// Why this page cannot use Bluetooth, from what the browser lets a page find out.

/**
 * `browser`: no Web Bluetooth here. `insecure`: the page is not served over HTTPS, so the browser hides it.
 * `apple`: iPhone or iPad, where no browser has it.
 * `unavailable`: the browser says Bluetooth cannot be used. Chrome does not say whether it is off, missing or
 * blocked for this site.
 * `off` and `blocked` are only learned from a failed picker.
 */
export type BluetoothIssue = 'browser' | 'insecure' | 'apple' | 'unavailable' | 'off' | 'blocked'

/** The parts of the page this reads, so a test can stand in for them. */
export type Page = {
  navigator: {
    bluetooth?: {
      getAvailability?(): Promise<boolean>
      addEventListener?(type: 'availabilitychanged', listener: () => void): void
      removeEventListener?(type: 'availabilitychanged', listener: () => void): void
    }
    userAgent?: string
    platform?: string
    maxTouchPoints?: number
  }
  isSecureContext?: boolean
  /** Calls back when the rider may have changed a setting and come back. Returns how to stop. */
  onRecheck?(callback: () => void): () => void
}

export type BluetoothWatch = (onChange: (issue: BluetoothIssue | null) => void) => () => void

// There is no feature to check for: every browser on these lacks Web Bluetooth and the advice differs.
// iPadOS says it is a Mac, and a Mac has no touch screen.
const appleMobile = ({ userAgent = '', platform = '', maxTouchPoints = 0 }: Page['navigator']) =>
  /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)

/**
 * Reports the page's Bluetooth issue, or null when there is none, now and whenever it may have changed.
 * A page without Web Bluetooth is told at once, and only once.
 */
export function watchBluetoothIssue(
  page: Page,
  onChange: (issue: BluetoothIssue | null) => void,
): () => void {
  const { bluetooth } = page.navigator
  if (!bluetooth) {
    onChange(
      appleMobile(page.navigator)
        ? 'apple'
        : page.isSecureContext === false
          ? 'insecure'
          : 'browser',
    )
    return () => {}
  }
  let latest = 0
  let stopped = false
  async function check() {
    const mine = ++latest
    try {
      const available = await bluetooth!.getAvailability?.()
      // An older answer that arrives late says nothing about now.
      if (!stopped && mine === latest && available !== undefined)
        onChange(available ? null : 'unavailable')
    } catch {
      // A browser that cannot say: the picker will.
    }
  }
  const changed = () => void check()
  bluetooth.addEventListener?.('availabilitychanged', changed)
  const stopRechecking = page.onRecheck?.(changed)
  changed()
  return () => {
    stopped = true
    bluetooth.removeEventListener?.('availabilitychanged', changed)
    stopRechecking?.()
  }
}
