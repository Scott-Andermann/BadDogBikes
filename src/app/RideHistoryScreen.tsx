import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native'
import { color, space } from '../design/theme'
import { ExportFitButton } from './ExportFitButton'
import { shareSavedFit } from './exportRideFit'
import { loadChart } from './rideChart'
import { deleteRide, loadRides, type RideEntry, type SavedRide } from './rideHistory'
import { describeRide, formatMinutes } from './rideHistoryRow'
import { formatKm, formatTime } from './routeFormat'
import { SavedRideSummary } from './SavedRideSummary'
import { tellRider } from './tellRider'
import { Button, H, P, Panel } from './ui'

const when = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })

function RideRow({ entry, onOpen }: { entry: RideEntry; onOpen: () => void }) {
  const { title, outcome } = describeRide(entry)
  return (
    <Panel>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens the Ride summary"
        onPress={onOpen}
        style={({ pressed }) => ({ gap: space.md, opacity: pressed ? 0.7 : 1 })}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: space.sm,
          }}
        >
          <View style={{ flex: 1 }}>
            <H size="sub">{title}</H>
          </View>
          <P dim>›</P>
        </View>
        <P dim>{when(entry.finishedAtMs)}</P>
        <P>{outcome}</P>
        <P dim>
          {formatMinutes(entry.minutesRidden)} · {entry.rep.toLocaleString()} Rep
          {entry.averageWatts !== null ? ` · avg ${entry.averageWatts} W` : ''}
        </P>
      </Pressable>
      {entry.fitFile !== null && (
        <ExportFitButton
          hasHeartRate={entry.hasHeartRate}
          onExport={() => shareSavedFit(entry.fitFile!)}
        />
      )}
    </Panel>
  )
}

export function RideHistoryScreen({
  initialRide,
  pendingRideSaves,
  onBack,
}: {
  initialRide?: RideEntry
  pendingRideSaves: Promise<void>
  onBack: () => void
}) {
  const [rides, setRides] = useState<RideEntry[] | null>(null)
  const [selected, setSelected] = useState<RideEntry | null>(initialRide ?? null)
  const [detail, setDetail] = useState<SavedRide | null>(null)
  const [failed, setFailed] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  useEffect(() => {
    pendingRideSaves.then(loadRides).then(setRides, () => setFailed(true))
  }, [pendingRideSaves])
  // The result shows at once; what needs the chart and the Rides before this one follows.
  useEffect(() => {
    let current = true
    setDetail(null)
    // Without the Rides before it, every lap would look like a first.
    if (selected && rides)
      void loadChart(selected.id).then((chart) => {
        if (current)
          setDetail({
            entry: selected,
            chart,
            past: rides.filter((ride) => ride.finishedAtMs < selected.finishedAtMs),
          })
      })
    return () => {
      current = false
    }
  }, [selected, rides])

  const remove = async (entry: RideEntry) => {
    setDeleting(true)
    // A Ride still being saved could write its files after they were removed.
    await pendingRideSaves
    const result = await deleteRide(entry)
    setDeleting(false)
    setConfirming(false)
    if (result === 'failed') {
      tellRider('Ride not deleted', 'This Ride is still in your Ride history. Try again.')
      return
    }
    if (result === 'filesLeft')
      tellRider(
        'Ride deleted',
        "Its files couldn't be removed yet. The app tries again the next time it starts.",
      )
    if (initialRide) {
      onBack()
      return
    }
    setRides((all) => all && all.filter((ride) => ride.id !== entry.id))
    setSelected(null)
  }

  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <View style={{ flex: 1, display: selected ? 'none' : 'flex' }}>
        <View style={{ padding: space.lg, paddingBottom: space.sm }}>
          <H size="title">Ride history</H>
        </View>
        {failed ? (
          <P dim style={{ flex: 1, padding: space.lg }}>
            Your Rides could not be read. Go back and try again.
          </P>
        ) : rides === null ? (
          <ActivityIndicator color={color.primary} style={{ flex: 1 }} />
        ) : (
          <FlatList
            style={{ flex: 1 }}
            data={rides}
            keyExtractor={(entry) => String(entry.id)}
            renderItem={({ item }) => <RideRow entry={item} onOpen={() => setSelected(item)} />}
            contentContainerStyle={{ padding: space.lg, paddingTop: space.sm, gap: space.md }}
            ListEmptyComponent={<P dim>No Rides yet. Finish a Ride and it will be kept here.</P>}
          />
        )}
        <View style={{ padding: space.lg }}>
          <Button kind="secondary" label="Back" onPress={onBack} />
        </View>
      </View>
      {selected && (
        <>
          <View style={{ padding: space.lg, paddingBottom: space.sm, gap: space.sm }}>
            <H size="sub">{describeRide(selected).title}</H>
            {/* Pad watts are made up. */}
            <P dim>
              {when(selected.finishedAtMs)}
              {!selected.numbers &&
              selected.trainerActiveSeconds !== null &&
              selected.averageWatts !== null
                ? ` · avg ${selected.averageWatts} W`
                : ''}
            </P>
            {selected.virtualDistanceMeters != null && (
              <P dim>In-app distance · {formatKm(selected.virtualDistanceMeters)}</P>
            )}
            {selected.trainerDistanceMeters != null && (
              <P dim>Trainer distance · {formatKm(selected.trainerDistanceMeters)}</P>
            )}
            {/* The key numbers below have the time and the watts. */}
            {!selected.numbers && selected.trainerActiveSeconds != null && (
              <P dim>Active trainer time · {formatTime(selected.trainerActiveSeconds)}</P>
            )}
          </View>
          <SavedRideSummary entry={selected} saved={detail} />
          <View style={{ padding: space.lg, gap: space.md }}>
            {confirming ? (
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
                <H size="sub">Delete this Ride?</H>
                <P>
                  Its numbers, charts and FIT file are removed from this device. You keep the Rep
                  and Chain it earned. This can't be undone.
                </P>
                <Button
                  label="Delete Ride"
                  disabled={deleting}
                  onPress={() => {
                    void remove(selected)
                  }}
                />
                <Button
                  kind="secondary"
                  label="Keep it"
                  disabled={deleting}
                  onPress={() => setConfirming(false)}
                />
              </View>
            ) : (
              <>
                {selected.fitFile !== null && (
                  <ExportFitButton
                    hasHeartRate={selected.hasHeartRate}
                    onExport={() => shareSavedFit(selected.fitFile!)}
                  />
                )}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  <Button
                    kind="secondary"
                    style={{ flexGrow: 1 }}
                    label={initialRide ? 'Back to Records Hall' : 'Back to Ride history'}
                    onPress={initialRide ? onBack : () => setSelected(null)}
                  />
                  <Button
                    kind="secondary"
                    style={{ flexGrow: 1 }}
                    label="Delete this Ride"
                    onPress={() => setConfirming(true)}
                  />
                </View>
              </>
            )}
          </View>
        </>
      )}
    </View>
  )
}
