import { useState } from 'react'
import { Text, View } from 'react-native'
import { color, space } from '../../design/theme'
import { describeMilestone, type Milestone } from '../milestones'
import { Button, H, P, Panel } from '../ui'
import { Small } from './parts'

const shown = 3

/** Records are gold; reaching a total or a goal is not one. */
function medal({ kind, value }: Milestone): { glyph: string; gold: boolean } {
  switch (kind) {
    case 'bossDepth':
      return { glyph: '♛', gold: true }
    case 'courseWin':
      return { glyph: '1', gold: true }
    case 'rideCount':
    case 'chainGoal':
      return { glyph: value < 1000 ? String(value) : '✓', gold: false }
    case 'distance':
      return { glyph: 'km', gold: false }
    default:
      return { glyph: '★', gold: true }
  }
}

export function MilestonesPanel({ milestones }: { milestones: Milestone[] }) {
  const [all, setAll] = useState(false)
  if (!milestones.length) return null
  return (
    <Panel style={{ borderWidth: 2, borderColor: color.warning, gap: space.xs }}>
      <H size="sub">Milestones</H>
      {(all ? milestones : milestones.slice(0, shown)).map((milestone, i) => {
        const { title, detail } = describeMilestone(milestone)
        const { glyph, gold } = medal(milestone)
        return (
          <View
            key={i}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingVertical: 7,
              ...(i > 0 && { borderTopWidth: 1, borderTopColor: color.raised }),
            }}
          >
            <View
              accessible={false}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: gold ? color.warning : color.secondary,
              }}
            >
              <Text
                maxFontSizeMultiplier={1}
                style={{
                  color: color.onPrimary,
                  fontSize: glyph.length > 1 ? 13 : 15,
                  fontWeight: '800',
                }}
              >
                {glyph}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <P style={{ fontWeight: '700' }}>{title}</P>
              {detail && <Small>{detail}</Small>}
            </View>
          </View>
        )
      })}
      {milestones.length > shown && (
        <Button
          kind="secondary"
          label={all ? 'Show fewer' : `Show all ${milestones.length}`}
          onPress={() => setAll(!all)}
        />
      )}
    </Panel>
  )
}
