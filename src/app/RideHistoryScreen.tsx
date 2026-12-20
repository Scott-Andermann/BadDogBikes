import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native'
import { color, space } from '../design/theme'
import { ExportFitButton } from './ExportFitButton'
import { shareSavedFit } from './exportRideFit'
import { loadRides, type RideEntry } from './rideHistory'
import { describeRide, formatMinutes } from './rideHistoryRow'
import { SavedRideSummary } from './SavedRideSummary'
import { Button, H, P, Panel } from './ui'

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

function RideRow({ entry, onOpen }: { entry: RideEntry; onOpen: () => void }) {
  const { title, outcome } = describeRide(entry)
  return (
    <Panel>
      <Pressable accessibilityRole="button" accessibilityHint="Opens the Ride summary" onPress={onOpen}
        style={({ pressed }) => ({ gap: space.md, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
          <View style={{ flex: 1 }}><H size="sub">{title}</H></View>
          <P dim>›</P>
        </View>
        <P dim>{when(entry.finishedAtMs)}</P>
        <P>{outcome}</P>
        <P dim>
          {formatMinutes(entry.minutesRidden)} · {entry.rep.toLocaleString()} Rep{entry.averageWatts !== null ? ` · avg ${entry.averageWatts} W` : ''}
        </P>
      </Pressable>
      {entry.fitFile !== null && <ExportFitButton onExport={() => shareSavedFit(entry.fitFile!)} />}
    </Panel>
  )
}

export function RideHistoryScreen({ onBack }: { onBack: () => void }) {
  const [rides, setRides] = useState<RideEntry[] | null>(null)
  const [selected, setSelected] = useState<RideEntry | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => { loadRides().then(setRides, () => setFailed(true)) }, [])

  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <View style={{ flex: 1, display: selected ? 'none' : 'flex' }}>
        <View style={{ padding: space.lg, paddingBottom: space.sm }}>
          <H size="title">Ride history</H>
        </View>
        {failed ? (
          <P dim style={{ flex: 1, padding: space.lg }}>Your Rides could not be read. Go back and try again.</P>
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
            <P dim>{when(selected.finishedAtMs)}{selected.averageWatts !== null ? ` · avg ${selected.averageWatts} W` : ''}</P>
          </View>
          <SavedRideSummary entry={selected} />
          <View style={{ padding: space.lg, gap: space.md }}>
            {selected.fitFile !== null && <ExportFitButton onExport={() => shareSavedFit(selected.fitFile!)} />}
            <Button kind="secondary" label="Back to Ride history" onPress={() => setSelected(null)} />
          </View>
        </>
      )}
    </View>
  )
}
