import { useState } from 'react'
import { Platform, View } from 'react-native'
import { space } from '../design/theme'
import { Button, P } from './ui'

/** One button for every screen: a phone shares the file, a browser downloads it. `onExport` returns 'shared' or the error to show. */
export function ExportFitButton({ onExport }: { onExport: () => Promise<string> }) {
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const press = async () => {
    setExporting(true)
    setError(null)
    const outcome = await onExport()
    setError(outcome === 'shared' ? null : outcome)
    setExporting(false)
  }
  const web = Platform.OS === 'web'
  return (
    <View style={{ gap: space.sm }}>
      <Button kind="secondary" label={exporting ? (web ? 'Downloading…' : 'Exporting…') : web ? 'Download FIT' : 'Export FIT'} disabled={exporting} onPress={press} />
      {error && <P dim>{error}</P>}
    </View>
  )
}
