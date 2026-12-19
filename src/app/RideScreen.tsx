import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { color, space } from '../design/theme'
import { icons } from '../design/art'
import { upgradeArt } from '../design/upgradeArt'
import { compliance, createChallenge, finishChallenge, holdingShortcut, onAutopilot, onShortcut, openShortcut, sim, slopeSpeed, startAutopilot, stepChallenge, takeShortcut, targetWatts, type ChallengeState } from '../game/challengeSim'
import { activeBonuses, newLedger, pickUpgrade, resolveChallenge, type Ledger } from '../game/ledger'
import { offerUpgrades, raceBoosts, type UpgradeId } from '../game/upgrades'
import { item } from '../progression/catalog'
import { calculateRep, challengeRep, streakMultiplier } from '../progression/rep'
import { rigEffects, rigStats } from '../progression/rig'
import type { Profile, RideResult } from './profile'
import { demo, planChallenges, rideTypes, type RideLength, type RideType } from './ridePlan'
import { UpgradeHand } from './UpgradeCard'
import { Bar, Button, GradeBadge, Icon, IconRow, P } from './ui'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { rigMessage, type FrameMsg, type RacePhase } from '../race/protocol'
import {
  advanceTrack, challengeSpeed, lapOf, offerShortcut, rivalMeters, shortcutView, slopeAt, startTrack, takeLane, type TrackState,
} from '../race/trackProgress'

type Phase =
  | { kind: 'warmup'; t: number }
  | { kind: 'challenge'; index: number; sim: ChallengeState }
  | { kind: 'recovery'; index: number; t: number; offer: UpgradeId[]; choice: UpgradeId | null; preview?: UpgradeId; confirmAt?: number }
  | { kind: 'cooldown'; t: number }

const tick = 0.1
export const glass = '#180F24D9' // panels over the scene

export function RideScreen({ profile, type, length, onFinish }: { profile: Profile; type: RideType; length: RideLength; onFinish: (r: RideResult) => void }) {
  const [plan] = useState(() => planChallenges(type, length, profile.depths[type], profile.rideCount))
  const effects = rigEffects(rigStats(profile.rig))
  const perk = item(profile.rig.dog).perk
  const phaseRef = useRef<Phase>({ kind: 'warmup', t: 0 })
  const [, render] = useState(0)
  const setPhase = (next: Phase | ((p: Phase) => Phase)) => {
    phaseRef.current = typeof next === 'function' ? next(phaseRef.current) : next
    render((n) => n + 1)
  }
  const phase = phaseRef.current
  const ledger = useRef<Ledger>(newLedger({ shields: effects.shields + (perk === 'extraShield' ? 1 : 0), firstPassBump: perk === 'firstPassBump' }))
  // Which demo pads or keys are held down. On a real trainer the rider's legs replace these.
  const held = useRef({ pedal: false, push: false })
  const minutes = useRef(0)
  const runShortcutTaken = useRef(false)
  const done = useRef(false)
  const host = useRaceHost()
  const trackRef = useRef<TrackState>(startTrack())
  const budget = useRef(0)
  const reducedMotion = useRef(false)
  const { layout, region, track: trackId, challengeMinutes, hint } = rideTypes[type]

  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((on) => { reducedMotion.current = on }, () => {}) }, [])

  const hold = (input: 'pedal' | 'push', on: boolean) => { held.current = { ...held.current, [input]: on }; render((n) => n + 1) }

  const startChallenge = (index: number): Phase => {
    const c = plan[index]!
    const boosts = raceBoosts(ledger.current.upgrades)
    budget.current = effects.shortcutsPerChallenge + boosts.extraShortcuts + (c.isBoss && perk === 'bossExtraShortcut' ? 1 : 0)
    host.send(rigMessage(trackId, profile.rig, c))
    return {
      kind: 'challenge',
      index,
      sim: createChallenge({
        planWatts: Math.round(profile.ftp * c.pctFtp),
        ftp: profile.ftp,
        durationS: demo.challengeSeconds,
        // Shortcuts open as the Dog nears a Shortcut corner on the track (offerShortcut), up to this budget.
        shortcuts: [],
        burstMultiplier: effects.burstMultiplier * boosts.burst,
        firstShortcutDouble: perk === 'firstShortcutDouble' && !runShortcutTaken.current,
        rivalPace: c.rivalPace,
        rivalQuirk: c.quirk,
        boosts,
      }),
    }
  }

  /** Leaves Recovery with the chosen Upgrade, or the first one if the rider didn't choose. */
  const endRecovery = (p: Extract<Phase, { kind: 'recovery' }>): Phase => {
    const pick = p.choice ?? p.preview ?? p.offer[0]
    if (pick) ledger.current = pickUpgrade(ledger.current, pick)
    return startChallenge(p.index + 1)
  }

  const finish = (forfeited: boolean) => {
    if (done.current) return
    done.current = true
    onFinish({ type, records: ledger.current.records, minutesRidden: Math.round(minutes.current), forfeited })
  }

  const doShortcut = () => setPhase((p) => {
    if (p.kind !== 'challenge') return p
    const next = takeShortcut(p.sim)
    if (next === p.sim) return p
    runShortcutTaken.current = true
    trackRef.current = takeLane(trackRef.current)
    return { ...p, sim: next }
  })

  const choose = (i: number) => setPhase((p) => {
    if (p.kind !== 'recovery') return p
    const preview = p.offer[i]
    if (!preview) return p
    if (preview === p.preview) return { ...p, choice: preview }
    return { ...p, preview, choice: null, confirmAt: p.t + 5 }
  })

  const doAutopilot = () => setPhase((p) => (p.kind === 'challenge' ? { ...p, sim: startAutopilot(p.sim) } : p))

  const frameFor = (p: Phase): FrameMsg => {
    const track = trackRef.current
    const s = p.kind === 'challenge' ? p.sim : null
    const view = shortcutView(s, track)
    return {
      v: 1, type: 'frame', phase: p.kind as RacePhase,
      dogMeters: track.dogMeters,
      rivalMeters: s ? rivalMeters(track, s) : null,
      cadence: s ? s.cadence : 80,
      effort: s ? s.power / s.planWatts : 0.7,
      shortcut: view.shortcut, shortcutIndex: view.index,
      reducedMotion: reducedMotion.current,
    }
  }

  const cruise = () => { trackRef.current = advanceTrack(trackRef.current, tick, demo.cruiseSpeed * slopeSpeed(slopeAt(trackRef.current, layout))) }

  useEffect(() => { host.send(rigMessage(trackId, profile.rig, null)) }, [])

  useEffect(() => {
    const id = setInterval(() => {
      setPhase((p) => {
        switch (p.kind) {
          case 'warmup': {
            const d = (tick / demo.warmupSeconds) * demo.minutes.warmup
            minutes.current += d
            cruise()
            return p.t + tick >= demo.warmupSeconds ? startChallenge(0) : { ...p, t: p.t + tick }
          }
          case 'challenge': {
            minutes.current += (tick / demo.challengeSeconds) * challengeMinutes
            let s = stepChallenge(p.sim, tick, { pedaling: held.current.pedal, push: held.current.push, slope: slopeAt(trackRef.current, layout) })
            let track = advanceTrack(trackRef.current, tick, challengeSpeed(p.sim, s))
            ;({ s, state: track } = offerShortcut(s, track, layout, budget.current))
            trackRef.current = track
            if (s.t < s.durationS) return { ...p, sim: s }
            // A Shortcut still being ridden carries on into Recovery; the Dog leaves it at its exit.
            trackRef.current = { ...track, offered: null }
            host.send(rigMessage(trackId, profile.rig, null))
            const result = finishChallenge(s)
            const c = plan[p.index]!
            ledger.current = resolveChallenge(ledger.current, { ...result, isBoss: c.isBoss }, { roll: Math.random(), chance: effects.noseChance })
            return p.index === plan.length - 1 ? { kind: 'cooldown', t: 0 } : { kind: 'recovery', index: p.index, t: 0, offer: offerUpgrades(ledger.current.upgrades, Math.random), choice: null }
          }
          case 'recovery': {
            const d = (tick / demo.recoverySeconds) * demo.minutes.recovery
            minutes.current += d
            cruise()
            const t = p.t + tick
            if (t >= demo.recoverySeconds) return endRecovery(p)
            const choice = p.preview && p.confirmAt && t + 1e-6 >= p.confirmAt ? p.preview : p.choice
            return { ...p, t, choice }
          }
          case 'cooldown': {
            const d = (tick / demo.cooldownSeconds) * demo.minutes.cooldown
            minutes.current += d
            cruise()
            if (p.t + tick >= demo.cooldownSeconds) { setTimeout(() => finish(false), 0); return p }
            return { ...p, t: p.t + tick }
          }
        }
      })
      host.send(frameFor(phaseRef.current))
    }, tick * 1000)
    return () => clearInterval(id)
  }, [])

  // Keyboard on web: hold Space to pedal, hold P to push, S or Enter for a Shortcut, A for Autopilot, 1–3 to pick an Upgrade.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') { e.preventDefault(); if (!held.current.pedal) hold('pedal', true) }
      if (e.code === 'KeyP' && !held.current.push) hold('push', true)
      if (e.code === 'KeyA') doAutopilot()
      const digit = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)
      if (digit >= 0) choose(digit)
      if (e.code === 'KeyS' || e.code === 'Enter') doShortcut()
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') hold('pedal', false)
      if (e.code === 'KeyP') hold('push', false)
    }
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up) }
  }, [])

  const { streak, shieldsLeft, records, upgrades: owned } = ledger.current
  const last = records[records.length - 1]
  const s = phase.kind === 'challenge' ? phase.sim : null
  const c = phase.kind === 'challenge' ? plan[phase.index]! : null
  const gap = s ? s.dogDist - s.rivalDist : 0
  const target = s ? Math.round(targetWatts(s)) : 0
  const dogMeters = trackRef.current.dogMeters

  // The only data row. Everything else on the screen is the race.
  const cells = s && c ? [
    { label: c.isBoss ? c.name : `vs ${c.name}`, icon: c.isBoss ? icons.boss : undefined, value: `${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)}`, tint: gap >= 0 ? color.connected : color.warning },
    { label: `Power / ${target} W`, value: `${Math.round(s.power)}`, tint: s.power >= target * (1 - sim.tolerance) ? color.connected : color.warning },
    { label: 'Cadence', value: `${Math.round(s.cadence)}`, tint: s.cadence >= sim.cadenceFloor || onAutopilot(s) ? color.text : color.error },
    { label: `${Math.round(minutes.current)} min in`, value: `${Math.ceil(s.durationS - s.t)}s`, tint: color.text },
  ] : [
    { label: region, value: phase.kind === 'warmup' ? 'Warm-up' : phase.kind === 'recovery' ? 'Recovery' : 'Cool-down', tint: color.text },
    { label: `${Math.round(minutes.current)} min ridden`, value: `${Math.ceil((phase.kind === 'warmup' ? demo.warmupSeconds : phase.kind === 'recovery' ? demo.recoverySeconds : demo.cooldownSeconds) - (phase as { t: number }).t)}s`, tint: color.text },
  ]
  const comp = s ? compliance(s) : 1
  const openIndex = s ? openShortcut(s) : null
  const open = s && openIndex !== null ? s.shortcuts[openIndex]! : null
  const holding = !!s && holdingShortcut(s)
  const slope = Math.round(slopeAt(trackRef.current, layout) * 100)
  const hill = slope === 0 ? '' : ` · ${slope > 0 ? '▲' : '▼'} ${Math.abs(slope)}%`
  // The same sums as the summary, without the Boss and Chain Rep that are only settled at the end.
  const repSoFar = calculateRep({
    challenges: records, minutesRidden: Math.round(minutes.current), bossDepth: null, chainLength: 0, chainBonusEligible: false,
    hustleMultiplier: effects.hustleMultiplier,
  }).total
  const bonuses = activeBonuses(ledger.current)

  return (
    <View style={{ flex: 1 }}>
      <RaceView style={{ flex: 1 }} strip={{ dog: s?.dogDist ?? 0, rival: s ? s.rivalDist : null, rivalTint: c?.tint ?? '#AC8AFF', boosted: holding }} />

      <HudBar cells={cells} onQuit={() => finish(true)}>
        {/* Share of the Challenge on target: green once it is enough for a Pass. */}
        {s && <Bar value={comp} max={1} height={4} tint={comp >= sim.passCompliance ? color.connected : color.warning} />}
      </HudBar>

      <View pointerEvents="none" style={{ position: 'absolute', top: 68, left: space.sm, right: space.sm, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Chip>Lap {lapOf(dogMeters, layout)} · {((dogMeters % layout.lapMeters) / 1000).toFixed(1)} km</Chip>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: glass, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Icon source={icons.streak} />
          <Text style={chipText}>{streak} ×{streakMultiplier(streak).toFixed(1)}</Text>
          {shieldsLeft > 0 && <><Icon source={upgradeArt['streak-keeper']} /><Text style={chipText}>{shieldsLeft}</Text></>}
          {owned.filter((id) => id !== 'streak-keeper').map((id, i) => <Icon key={i} source={upgradeArt[id]} />)}
        </View>
      </View>

      {s ? (
        <View style={{ position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, gap: space.sm }}>
          {open ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Take the Shortcut" onPress={doShortcut} style={{ backgroundColor: color.primary, borderRadius: 16, minHeight: 76, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: color.onPrimary, fontSize: 24, fontWeight: '900' }}>{'⤴\uFE0E'} TAKE SHORTCUT</Text>
              <Text style={{ color: color.onPrimary, fontSize: 14, fontWeight: '700' }}>+10% watts for {Math.round(open.duration)} s · {Math.ceil(open.closesAt - s.t)} s to decide</Text>
            </Pressable>
          ) : onShortcut(s) ? (
            <Banner tint={holding ? color.connected : color.warning}>{holding ? `Shortcut: holding ${target} W, gaining` : `Shortcut: hold ${target} W to gain`}{hill} · {Math.ceil(s.active!.until - s.t)}s</Banner>
          ) : onAutopilot(s) ? (
            <Banner tint={color.connected} icon={upgradeArt.autopilot}>Autopilot: pedal easy · {Math.ceil(s.autopilot!.until - s.t)}s</Banner>
          ) : null}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Pad label="PEDAL" hint="ride the target · Space" on={held.current.pedal} tint={color.connected} onHold={(on) => hold('pedal', on)} />
            <Pad label="PUSH" hint={`legs ${Math.round(s.legs * 100)}% · P`} on={held.current.push} tint={color.primary} onHold={(on) => hold('push', on)} />
            {s.boosts.autopilots > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Autopilot" disabled={s.autopilotsLeft === 0 || onShortcut(s)} onPress={doAutopilot}
                style={{ width: 76, borderRadius: 16, backgroundColor: glass, borderWidth: 2, borderColor: color.warning, alignItems: 'center', justifyContent: 'center', opacity: s.autopilotsLeft === 0 || onShortcut(s) ? 0.35 : 1 }}>
                <Icon source={upgradeArt.autopilot} size={32} />
                <Text style={{ color: color.warning, fontSize: 12, fontWeight: '700' }}>×{s.autopilotsLeft} · A</Text>
              </Pressable>
            )}
          </View>
        </View>
      ) : phase.kind === 'recovery' ? (
        <Sheet>
          {last && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
              <P style={{ fontWeight: '700', flex: 1 }}>
                {last.passed ? (last.raceWon ? 'Pass · race won' : 'Pass') : last.shieldUsed ? 'Missed · Streak kept' : 'Missed · Streak reset'}{last.bumped ? ' · Grade up' : ''} · +{challengeRep(last)} Rep
              </P>
              <GradeBadge grade={last.grade} />
            </View>
          )}
          <UpgradeHand offer={phase.offer} owned={owned} preview={phase.preview} choice={phase.choice}
            seconds={Math.ceil(Math.min(phase.confirmAt ?? Infinity, demo.recoverySeconds) - phase.t)}
            onPick={choose} />
          <Button label={`${phase.choice ? 'Ready' : 'Pick an Upgrade'} · next: ${plan[phase.index + 1]!.name}`} disabled={!phase.choice} onPress={() => setPhase(endRecovery(phase))} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View>
              <Text style={{ color: color.warning, fontSize: 32, fontWeight: '900', letterSpacing: -0.5 }}>{repSoFar.toLocaleString()}</Text>
              <Text style={{ color: color.secondary, fontSize: 13, fontWeight: '700' }}>Rep this Ride</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <IconRow source={icons.streak}>
                <Text style={{ flex: 1, color: color.text, fontSize: 14, fontWeight: '700' }}>Streak {streak} · ×{streakMultiplier(streak).toFixed(1)} Challenge Rep</Text>
              </IconRow>
              {bonuses.map((b) => (
                <IconRow key={b.id} source={upgradeArt[b.id]}>
                  <Text style={{ flex: 1, color: color.text, fontSize: 14 }}>{b.text}</Text>
                </IconRow>
              ))}
            </View>
          </View>
        </Sheet>
      ) : phase.kind === 'warmup' ? (
        <Sheet>
          {plan.map((entry, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <P style={{ color: entry.isBoss ? color.warning : color.text, fontWeight: '700' }}>{i + 1}. {entry.name}</P>
                {entry.isBoss && <Icon source={icons.boss} />}
              </View>
              <P dim>{Math.round(entry.pctFtp * 100)}% FTP</P>
            </View>
          ))}
          <P dim style={{ fontSize: 14 }}>{hint}</P>
        </Sheet>
      ) : null}
    </View>
  )
}

export type HudCell = { label: string; value: string; tint: string; icon?: number }

/** The one data row across the top of a Ride, with the Quit (Forfeit) button. */
export function HudBar({ cells, onQuit, children }: { cells: HudCell[]; onQuit: () => void; children?: ReactNode }) {
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: glass }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, paddingVertical: space.xs }}>
        {cells.map((cell, i) => (
          <View key={i} style={{ flexGrow: 1, flexShrink: 1, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' }}>
              {cell.icon !== undefined && <Icon source={cell.icon} size={14} />}
              <Text numberOfLines={1} style={{ flexShrink: 1, color: color.secondary, fontSize: 12, fontWeight: '600' }}>{cell.label}</Text>
            </View>
            <Text numberOfLines={1} style={{ color: cell.tint, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 }}>{cell.value}</Text>
          </View>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Quit Ride (Forfeit)" onPress={onQuit} style={{ width: 40, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: color.secondary, fontSize: 18, fontWeight: '800' }}>✕</Text>
        </Pressable>
      </View>
      {children}
    </View>
  )
}

export const chipText = { color: color.text, fontWeight: '800', fontSize: 13 } as const

export const Chip = ({ children }: { children: ReactNode }) => (
  <Text style={{ ...chipText, backgroundColor: glass, borderRadius: 8, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 3 }}>{children}</Text>
)

export const Banner = ({ tint, icon, children }: { tint: string; icon?: number; children: ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: glass, borderRadius: 12, padding: space.sm }}>
    {icon !== undefined && <Icon source={icon} size={24} />}
    <Text style={{ flexShrink: 1, color: tint, fontWeight: '800', fontSize: 16, textAlign: 'center' }}>{children}</Text>
  </View>
)

/** A panel over the bottom of the scene that never hides more than half of it. */
export const Sheet = ({ children }: { children: ReactNode }) => (
  <ScrollView style={{ position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, maxHeight: '50%', borderRadius: 18, backgroundColor: glass }} contentContainerStyle={{ padding: space.md, gap: space.sm }}>
    {children}
  </ScrollView>
)

export function Pad({ label, hint, on, tint, onHold }: { label: string; hint: string; on: boolean; tint: string; onHold: (on: boolean) => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Hold to ${label.toLowerCase()}`} onPressIn={() => onHold(true)} onPressOut={() => onHold(false)}
      style={{ flex: 1, minHeight: 76, borderRadius: 16, backgroundColor: on ? tint : glass, borderWidth: 2, borderColor: tint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: on ? color.onPrimary : tint, fontSize: 22, fontWeight: '900' }}>{label}</Text>
      <Text style={{ color: on ? color.onPrimary : color.secondary, fontSize: 12, fontWeight: '600' }}>{hint}</Text>
    </Pressable>
  )
}
