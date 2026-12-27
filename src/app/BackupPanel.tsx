import { useState } from 'react'
import { View } from 'react-native'
import { color, space } from '../design/theme'
import {
  checkBackupFile,
  createBackup,
  restoreBackup,
  storedRides,
  type Backup,
  type Preview,
} from './backup'
import { download } from './downloadFit'
import { pickBackupFile } from './pickBackupFile'
import type { Profile } from './profile'
import { Button, H, P, Panel } from './ui'

type Message = { kind: 'done' | 'error'; text: string }
type Choice = {
  backup: Backup
  preview: Preview
  stored: { total: number; unreadable: number } | null
}

const rides = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'Ride' : 'Rides'}`
const saved = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

/** Web only: a phone keeps its progress with the app. */
export function BackupPanel({
  profile,
  settled,
  onRestored,
}: {
  profile: Profile
  settled: () => Promise<void>
  onRestored: (profile: Profile) => void
}) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  const [choice, setChoice] = useState<Choice | null>(null)

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
    } catch {
      setMessage({ kind: 'error', text: 'Something went wrong. Reload the page and try again.' })
    } finally {
      setBusy(false)
    }
  }

  const downloadBackup = () =>
    run(async () => {
      setMessage(null)
      await settled()
      const made = await createBackup(profile)
      if (!made.ok) {
        setMessage({ kind: 'error', text: made.message })
        return
      }
      download(made.fileName, new TextEncoder().encode(made.text), undefined, 'application/json')
      setMessage({
        kind: 'done',
        text: `Downloaded ${made.fileName}. Keep it somewhere safe: it is all you need to bring your progress back.${made.leftOut > 0 ? ` ${made.leftOut} ${made.leftOut === 1 ? 'Ride' : 'Rides'} could not be read and ${made.leftOut === 1 ? 'was' : 'were'} left out.` : ''}`,
      })
    })

  // The chooser must open straight from the tap, before anything is awaited.
  const chooseBackup = async () => {
    const file = await pickBackupFile()
    if (!file) return
    await run(async () => {
      setMessage(null)
      setChoice(null)
      const checked = await checkBackupFile(file)
      if (!checked.ok) {
        setMessage({ kind: 'error', text: checked.message })
        return
      }
      const stored = await settled()
        .then(storedRides)
        .catch(() => null)
      setChoice({ backup: checked.backup, preview: checked.preview, stored })
    })
  }

  const restore = (chosen: Choice) =>
    run(async () => {
      const result = await restoreBackup(chosen.backup, { pendingSaves: settled() })
      setChoice(null)
      if (!result.ok) {
        setMessage({ kind: 'error', text: result.message })
        return
      }
      onRestored(result.profile)
      setMessage({
        kind: 'done',
        text: `Restored. You now have Rep ${result.profile.rep.toLocaleString()} and ${rides(chosen.preview.rides)}.`,
      })
    })

  return (
    <Panel>
      <H size="sub">Back up your progress</H>
      <P dim>
        Your progress is kept in this browser only, for this web address. Clearing site data, or
        using another browser or computer, starts again from nothing. A backup holds your Rep, Rig,
        FTP and Ride history. It includes your weight. Charts, heart rate and FIT files are not
        included.
      </P>
      {choice ? (
        <View
          style={{
            gap: space.sm,
            borderWidth: 2,
            borderColor: color.warning,
            borderRadius: 12,
            padding: space.md,
          }}
          accessibilityRole="alert"
        >
          <H size="sub">Replace your progress?</H>
          <P>
            This replaces what this browser has now: Rep {profile.rep.toLocaleString()}
            {choice.stored === null
              ? ', and every saved Ride'
              : `, ${rides(choice.stored.total - choice.stored.unreadable)}`}
            .
          </P>
          {choice.stored !== null && choice.stored.unreadable > 0 && (
            <P style={{ color: color.warning }}>
              Also here: {rides(choice.stored.unreadable)} that cannot be read, so no backup can
              hold {choice.stored.unreadable === 1 ? 'it' : 'them'}. Restoring removes{' '}
              {choice.stored.unreadable === 1 ? 'it' : 'them'} for good.
            </P>
          )}
          <P>
            It is replaced by the backup saved {saved(choice.preview.exportedAt)}: Rep{' '}
            {choice.preview.rep.toLocaleString()}, {rides(choice.preview.rides)}.
          </P>
          <P dim>A Ride keeps its FIT download only if this browser still has the file.</P>
          <Button
            label="Replace my progress"
            disabled={busy}
            onPress={() => {
              void restore(choice)
            }}
          />
          <Button
            kind="secondary"
            label="Keep what I have"
            disabled={busy}
            onPress={() => setChoice(null)}
          />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Button
            kind="secondary"
            label="Download backup"
            disabled={busy}
            onPress={() => {
              void downloadBackup()
            }}
          />
          <Button
            kind="secondary"
            label="Restore backup"
            disabled={busy}
            onPress={() => {
              void chooseBackup()
            }}
          />
        </View>
      )}
      {message && (
        <View accessibilityRole={message.kind === 'error' ? 'alert' : undefined}>
          <P style={{ color: message.kind === 'error' ? color.error : color.connected }}>
            {message.text}
          </P>
        </View>
      )}
    </Panel>
  )
}
