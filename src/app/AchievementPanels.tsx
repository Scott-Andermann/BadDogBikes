// Achievements after a Ride, in the Records Hall, and on Home once past Rides have been counted.
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { color, space } from '../design/theme'
import { Trophy } from './AchievementPopup'
import { achievement, achievements, type AchievementId, type Achievements } from './achievements'
import { Small } from './detail/parts'
import { shortDate } from './milestones'
import { Bar, Button, H, P, Panel } from './ui'

function Row({
  first,
  locked,
  label,
  children,
}: {
  first: boolean
  locked?: boolean
  label?: string
  children: ReactNode
}) {
  return (
    <View
      accessible={label !== undefined}
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 7,
        ...(!first && { borderTopWidth: 1, borderTopColor: color.raised }),
      }}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: locked ? color.raised : color.warning,
        }}
      >
        <Trophy size={20} tint={locked ? color.outline : color.onPrimary} />
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  )
}

function Unlocked({ id, first, atMs }: { id: AchievementId; first: boolean; atMs?: number }) {
  const { name, how, rep } = achievement(id)
  return (
    <Row first={first}>
      <P style={{ fontWeight: '700' }}>{name}</P>
      <Small>{how}</Small>
      <Small>
        {rep.toLocaleString()} Rep{atMs === undefined ? '' : ` · ${shortDate(atMs)}`}
      </Small>
    </Row>
  )
}

/** What one Ride unlocked. Nothing if it unlocked none. */
export function NewAchievements({ ids = [] }: { ids?: readonly AchievementId[] }) {
  if (ids.length === 0) return null
  return (
    <Panel style={{ borderWidth: 2, borderColor: color.warning, gap: space.xs }}>
      <H size="sub">
        {ids.length === 1 ? 'Achievement unlocked' : `${ids.length} Achievements unlocked`}
      </H>
      {ids.map((id, i) => (
        <Unlocked key={id} id={id} first={i === 0} />
      ))}
    </Panel>
  )
}

const shown = 5

/** Unlocked ones first, newest at the top. A locked one gives away its name and nothing else. */
export function AchievementList({ saved }: { saved: Achievements }) {
  const [all, setAll] = useState(false)
  const had = new Set(saved.unlocked.map(({ id }) => id))
  const left = achievements.length - had.size
  const rows = [
    ...[...saved.unlocked]
      .reverse()
      .map(({ id, atMs }) => (first: boolean) => (
        <Unlocked key={id} id={id} atMs={atMs} first={first} />
      )),
    ...achievements
      .filter(({ id }) => !had.has(id))
      .map(({ id, name }) => (first: boolean) => (
        <Row key={id} first={first} locked label={`${name}, locked`}>
          <P dim>{name}</P>
        </Row>
      )),
  ]
  return (
    <Panel>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
        <H size="sub">Achievements</H>
        <P>
          {had.size} of {achievements.length}
        </P>
      </View>
      <Bar value={had.size} max={achievements.length} tint={color.warning} height={8} />
      <Small>{left === 0 ? 'Every one unlocked. Good dog.' : `${left} still to unlock`}</Small>
      <View>{(all ? rows : rows.slice(0, shown)).map((row, i) => row(i === 0))}</View>
      <Button
        kind="secondary"
        label={all ? 'Show fewer' : `Show all ${achievements.length}`}
        onPress={() => setAll(!all)}
      />
    </Panel>
  )
}

/** Once, after the Rides from before Achievements were counted. */
export function PastAchievements({ count, onSee }: { count: number; onSee: () => void }) {
  return (
    <Panel style={{ borderWidth: 2, borderColor: color.warning }}>
      <H>New: Achievements</H>
      <P>
        Your past Rides already unlocked {count} of {achievements.length}, and their Rep is yours.
      </P>
      <Button label="See them" onPress={onSee} />
    </Panel>
  )
}
