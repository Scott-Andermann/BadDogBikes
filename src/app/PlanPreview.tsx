import { Text, View } from 'react-native'
import type { Plan, WorkoutShape } from '../core/plan'
import { color, space } from '../design/theme'
import { H, P, Panel } from './ui'

const shapeName: Record<WorkoutShape, string> = {
  pyramid: 'Pyramid',
  ladder: 'Ladder',
  mixed: 'Mixed',
}
const chartHeight = 72

const clock = (ms: number) => {
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** The whole Ride at a glance: every phase by length and power, then each Challenge's numbers. */
export function PlanPreview({ plan }: { plan: Plan }) {
  const challenges = plan.phases.filter((p) => p.kind === 'challenge')
  const peak = Math.max(...plan.phases.map((p) => p.targetWatts))
  const name = plan.shape ? shapeName[plan.shape] : 'Ride'
  return (
    <Panel>
      <H size="sub">{name}</H>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${name} Ride with ${challenges.length} Challenges`}
        style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: chartHeight }}
      >
        {plan.phases.map((phase, i) => (
          <View
            key={i}
            style={{
              flex: phase.durationMs,
              height: (chartHeight * phase.targetWatts) / peak,
              borderRadius: 2,
              backgroundColor: phase.kind === 'challenge' ? color.primary : color.raised,
            }}
          />
        ))}
      </View>
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm, rowGap: space.xs }}
      >
        {challenges.map((phase, i) => (
          <View key={i} style={{ width: '47%' }}>
            <P style={{ fontSize: 14, fontVariant: ['tabular-nums'] }}>
              <Text style={{ color: color.secondary }}>{i + 1} · </Text>
              {clock(phase.durationMs)} · {phase.targetWatts} W
            </P>
          </View>
        ))}
      </View>
    </Panel>
  )
}
