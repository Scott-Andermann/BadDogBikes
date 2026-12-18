import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { color, grades, regions, space } from '../design/theme'
import { compliance, createChallenge, finishChallenge, onShortcut, openShortcut, sim, stepChallenge, takeShortcut, targetWatts, type ChallengeState } from '../game/challengeSim'
import { newLedger, resolveChallenge, type Ledger } from '../game/ledger'
import { item } from '../progression/catalog'
import { streakMultiplier } from '../progression/rep'
import { rigEffects, rigStats } from '../progression/rig'
import type { Profile, RideResult } from './profile'
import { demo, planChallenges, type RideLength } from './ridePlan'
import { Bar, Button, GradeBadge, H, P, Panel } from './ui'
import { furnaceLayout } from '../race/furnaceLayout'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { rigMessage, type FrameMsg, type RacePhase } from '../race/protocol'
import {
  advanceTrack, challengeSpeed, lapOf, lapsExpected, leaveLane, metersPerMinute, offerShortcut, rivalMeters,
  shortcutView, startTrack, syncLane, type TrackState,
} from '../race/trackProgress'
import { rideLengths } from './ridePlan'

type Phase =
  | { kind: 'warmup'; t: number }
  | { kind: 'challenge'; index: number; sim: ChallengeState }
  | { kind: 'recovery'; index: number; t: number }
  | { kind: 'cooldown'; t: number }

const tick = 0.1

export function RideScreen({ profile, length, onFinish }: { profile: Profile; length: RideLength; onFinish: (r: RideResult) => void }) {
  const [plan] = useState(() => planChallenges(length, profile.depth, profile.rideCount))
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
  const pedaling = useRef(false)
  const [pedalShown, setPedalShown] = useState(false)
  const minutes = useRef(0)
  const runShortcutTaken = useRef(false)
  const done = useRef(false)
  const host = useRaceHost()
  const trackRef = useRef<TrackState>(startTrack())
  const budget = useRef(0)
  const reducedMotion = useRef(false)
  const layout = furnaceLayout

  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((on) => { reducedMotion.current = on }, () => {}) }, [])

  const setPedal = (on: boolean) => { pedaling.current = on; setPedalShown(on) }

  const startChallenge = (index: number): Phase => {
    const c = plan[index]!
    budget.current = effects.shortcutsPerChallenge + (c.isBoss && perk === 'bossExtraShortcut' ? 1 : 0)
    host.send(rigMessage(profile.rig, c))
    return {
      kind: 'challenge',
      index,
      sim: createChallenge({
        planWatts: Math.round(profile.ftp * c.pctFtp),
        ftp: profile.ftp,
        durationS: demo.challengeSeconds,
        // Shortcuts open as the Dog nears a Shortcut corner on the track (offerShortcut), up to this budget.
        shortcuts: [],
        burstMultiplier: effects.burstMultiplier,
        firstShortcutDouble: perk === 'firstShortcutDouble' && !runShortcutTaken.current,
        rivalPace: c.rivalPace,
        rivalQuirk: c.quirk,
      }),
    }
  }

  const finish = (forfeited: boolean) => {
    if (done.current) return
    done.current = true
    onFinish({ records: ledger.current.records, minutesRidden: Math.round(minutes.current), forfeited })
  }

  const doShortcut = () => setPhase((p) => {
    if (p.kind !== 'challenge') return p
    const next = takeShortcut(p.sim)
    if (next !== p.sim) runShortcutTaken.current = true
    trackRef.current = syncLane(trackRef.current, next)
    return { ...p, sim: next }
  })

  const frameFor = (p: Phase): FrameMsg => {
    const track = trackRef.current
    const s = p.kind === 'challenge' ? p.sim : null
    const view = shortcutView(s, track)
    return {
      v: 1, type: 'frame', phase: p.kind as RacePhase,
      dogMeters: track.dogMeters,
      rivalMeters: s ? rivalMeters(track, s) : null,
      cadence: s ? s.cadence : pedaling.current ? 90 : 80,
      effort: s ? s.power / s.planWatts : 0.7,
      shortcut: view.shortcut, shortcutIndex: view.index,
      shortcutMeters: track.lane?.meters ?? 0, shortcutRemainingS: view.remainingS,
      reducedMotion: reducedMotion.current,
    }
  }

  /**
   * Moves the Dog along the track outside Challenges. The demo squeezes minutes into seconds, so the
   * Dog is capped at a believable on-screen speed; at real Ride timings the cap never applies.
   */
  const cruise = (deltaMinutes: number) => {
    const meters = metersPerMinute(layout) * deltaMinutes
    const factor = meters > 0 ? Math.min(1, (demo.maxCruiseMetersPerSecond * tick) / meters) : 1
    trackRef.current = advanceTrack(trackRef.current, layout, deltaMinutes, factor)
  }

  useEffect(() => { host.send(rigMessage(profile.rig, null)) }, [])

  useEffect(() => {
    const id = setInterval(() => {
      setPhase((p) => {
        switch (p.kind) {
          case 'warmup': {
            const d = (tick / demo.warmupSeconds) * demo.minutes.warmup
            minutes.current += d
            cruise(d)
            return p.t + tick >= demo.warmupSeconds ? startChallenge(0) : { ...p, t: p.t + tick }
          }
          case 'challenge': {
            const d = (tick / demo.challengeSeconds) * demo.minutes.challenge
            minutes.current += d
            let s = stepChallenge(p.sim, tick, { pedaling: pedaling.current })
            const speed = challengeSpeed(p.sim, s)
            let track = advanceTrack(trackRef.current, layout, d, speed)
            const metersPerSecond = metersPerMinute(layout) * (demo.minutes.challenge / demo.challengeSeconds) * Math.max(speed, 0.5)
            ;({ s, state: track } = offerShortcut(s, track, layout, budget.current, metersPerSecond, Math.random))
            trackRef.current = syncLane(track, s)
            if (s.t < s.durationS) return { ...p, sim: s }
            trackRef.current = { ...leaveLane(trackRef.current), offered: null }
            host.send(rigMessage(profile.rig, null))
            const result = finishChallenge(s)
            const c = plan[p.index]!
            ledger.current = resolveChallenge(ledger.current, { ...result, isBoss: c.isBoss }, { roll: Math.random(), chance: effects.noseChance })
            return p.index === plan.length - 1 ? { kind: 'cooldown', t: 0 } : { kind: 'recovery', index: p.index, t: 0 }
          }
          case 'recovery': {
            const d = (tick / demo.recoverySeconds) * demo.minutes.recovery
            minutes.current += d
            cruise(d)
            return p.t + tick >= demo.recoverySeconds ? startChallenge(p.index + 1) : { ...p, t: p.t + tick }
          }
          case 'cooldown': {
            const d = (tick / demo.cooldownSeconds) * demo.minutes.cooldown
            minutes.current += d
            cruise(d)
            if (p.t + tick >= demo.cooldownSeconds) { setTimeout(() => finish(false), 0); return p }
            return { ...p, t: p.t + tick }
          }
        }
      })
      host.send(frameFor(phaseRef.current))
    }, tick * 1000)
    return () => clearInterval(id)
  }, [])

  // Keyboard on web: hold Space to pedal, S or Enter to take a Shortcut.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') { e.preventDefault(); if (!pedaling.current) setPedal(true) }
      if (e.code === 'KeyS' || e.code === 'Enter') doShortcut()
    }
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') setPedal(false) }
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up) }
  }, [])

  const laps = lapsExpected(rideLengths[length].minutes)
  const lapLabel = (
    <View style={{ position: 'absolute', left: 12, top: 10, backgroundColor: '#180F24CC', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ color: color.text, fontWeight: '800' }}>Lap {Math.min(laps, lapOf(trackRef.current.dogMeters, layout))} / ~{laps}</Text>
    </View>
  )
  const soloRace = <RaceView style={{ height: 200 }} strip={{ dog: 0, rival: null, rivalTint: '#AC8AFF', boosted: false }}>{lapLabel}</RaceView>

  const records = ledger.current.records
  const last = records[records.length - 1]
  const streak = ledger.current.streak

  const header = (label: string, remaining: number, accent?: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <View>
        <Text style={{ color: accent ?? color.secondary, fontWeight: '700', fontSize: 14 }}>{regions.Threshold.name} · Depth {profile.depth}</Text>
        <H>{label}</H>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ color: color.text, fontSize: 28, fontWeight: '800' }}>{Math.ceil(remaining)}s</Text>
        <Text style={{ color: color.secondary, fontSize: 13 }}>{Math.round(minutes.current)} min ridden</Text>
      </View>
    </View>
  )

  const streakChip = (
    <View style={{ flexDirection: 'row', gap: space.md, flexWrap: 'wrap' }}>
      <Text style={{ color: color.text, fontWeight: '800', fontSize: 16 }}>🔥 Streak {streak} · ×{streakMultiplier(streak).toFixed(1)} Rep</Text>
      <Text style={{ color: color.secondary, fontWeight: '600', fontSize: 16 }}>🛡 {ledger.current.shieldsLeft} Shield{ledger.current.shieldsLeft === 1 ? '' : 's'}</Text>
    </View>
  )

  if (phase.kind === 'warmup' || phase.kind === 'cooldown') {
    const warm = phase.kind === 'warmup'
    return (
      <View style={{ flex: 1 }}>
        {/* The race view stays outside the ScrollView: scrolling would move it off the Unity layer behind. */}
        <View style={{ padding: space.lg, paddingBottom: 0, gap: space.lg }}>
          {header(warm ? 'Warm-up' : 'Cool-down', (warm ? demo.warmupSeconds : demo.cooldownSeconds) - phase.t)}
          {soloRace}
        </View>
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }}>
        <Panel>
          <H size="sub">{warm ? 'Tonight’s Map' : 'Ride complete'}</H>
          {plan.map((c, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <P style={{ color: c.isBoss ? color.warning : color.text, fontWeight: c.isBoss ? '800' : '500' }}>{i + 1}. {c.isBoss ? '👑 ' : ''}{c.name} · {Math.round(c.pctFtp * 100)}% FTP</P>
              {records[i] ? <GradeBadge grade={records[i]!.grade} /> : <P dim style={{ fontSize: 13 }}>{c.quirkText}</P>}
            </View>
          ))}
        </Panel>
        {warm && <P dim>Hold PEDAL (or Space) to stay on target. When a Shortcut appears, tap it (or press S): climb it for 20–30 s at +10% watts to gain ground.</P>}
        </ScrollView>
      </View>
    )
  }

  if (phase.kind === 'recovery') {
    const next = plan[phase.index + 1]!
    return (
      <View style={{ flex: 1 }}>
        <View style={{ padding: space.lg, paddingBottom: 0, gap: space.lg }}>
          {header('Recovery', demo.recoverySeconds - phase.t)}
          {soloRace}
        </View>
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }}>
        {last && (
          <Panel style={{ borderWidth: 2, borderColor: grades[last.grade] }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <H size="sub">{last.passed ? 'Pass' : 'Missed the target'}{last.raceWon ? ' · race won' : ''}</H>
              <GradeBadge grade={last.grade} />
            </View>
            {last.shieldUsed && <P>🛡 Shield used: your Streak survives.</P>}
            {last.bumped && <P>👃 Lucky find: Reward raised a Grade.</P>}
            {!last.passed && !last.shieldUsed && <P dim>Streak reset. The Run keeps going.</P>}
          </Panel>
        )}
        {streakChip}
        <Panel>
          <P dim>Up next</P>
          <H size="sub">{next.isBoss ? '👑 Boss: ' : ''}{next.name}</H>
          <P dim>{next.quirkText} · {Math.round(next.pctFtp * 100)}% FTP</P>
        </Panel>
        <Button label="Ready" onPress={() => setPhase(startChallenge(phase.index + 1))} />
        </ScrollView>
      </View>
    )
  }

  const s = phase.sim
  const c = plan[phase.index]!
  const target = Math.round(targetWatts(s))
  const comp = compliance(s)
  const riding = onShortcut(s)
  const openIndex = openShortcut(s)
  const open = openIndex === null ? null : s.shortcuts[openIndex]!
  const holding = riding && s.power >= target * sim.shortcutHold
  const ahead = Math.max(0, budget.current - s.shortcuts.length)
  const gap = s.dogDist - s.rivalDist

  return (
    <View style={{ flex: 1, padding: space.lg, gap: space.md }}>
      {header(`${c.isBoss ? '👑 ' : ''}vs ${c.name}`, s.durationS - s.t, c.isBoss ? color.warning : undefined)}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Readout label="Target" value={`${target}`} unit="W" tint={riding ? color.primary : color.text} />
        <Readout label="Power" value={`${Math.round(s.power)}`} unit="W" tint={Math.abs(s.power - target) <= target * sim.tolerance ? color.connected : color.warning} />
        <Readout label="Cadence" value={`${Math.round(s.cadence)}`} unit="rpm" tint={s.cadence >= sim.cadenceFloor ? color.text : color.error} />
      </View>

      <Pressable accessibilityLabel={open ? 'Take the Shortcut' : 'Race'} onPress={doShortcut} style={{ height: 220 }}>
        <RaceView style={{ flex: 1, borderWidth: open ? 2 : 0, borderColor: color.primary }} strip={{ dog: s.dogDist, rival: s.rivalDist, rivalTint: c.isBoss ? '#FFA45E' : '#AC8AFF', boosted: holding }}>
          {lapLabel}
          {open && (
            <View style={{ position: 'absolute', right: 12, bottom: 10, backgroundColor: color.primary, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={{ color: color.onPrimary, fontWeight: '900' }}>⤴ SHORTCUT</Text>
            </View>
          )}
        </RaceView>
      </Pressable>
      <Text style={{ color: gap >= 0 ? color.connected : color.secondary, fontWeight: '700', textAlign: 'center' }}>
        {gap >= 0 ? `Ahead by ${gap.toFixed(1)}` : `Behind by ${(-gap).toFixed(1)}`} · {c.quirkText}
      </Text>

      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: color.secondary, fontWeight: '600' }}>On target {Math.round(comp * 100)}%</Text>
          <Text style={{ color: comp >= sim.passCompliance ? color.connected : color.warning, fontWeight: '700' }}>
            {comp >= sim.passCompliance ? (gap >= 0 ? 'Pass + race win outlook' : 'Pass outlook') : `Need ${Math.round(sim.passCompliance * 100)}% for a Pass`}
          </Text>
        </View>
        <Bar value={comp} max={1} tint={comp >= sim.passCompliance ? color.connected : color.warning} />
      </View>
      {streakChip}

      <View style={{ flex: 1, flexDirection: 'row', gap: space.md, minHeight: 160 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hold to pedal"
          onPressIn={() => setPedal(true)}
          onPressOut={() => setPedal(false)}
          style={{ flex: 2, borderRadius: 20, backgroundColor: pedalShown ? color.connected : color.raised, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: color.connected }}
        >
          <Text style={{ color: pedalShown ? color.onPrimary : color.connected, fontSize: 28, fontWeight: '900' }}>{pedalShown ? 'PEDALING' : 'HOLD TO PEDAL'}</Text>
          <Text style={{ color: pedalShown ? color.onPrimary : color.secondary, fontSize: 13 }}>Space on keyboard</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open ? 'Take the Shortcut' : riding ? 'On a Shortcut' : 'No Shortcut open'}
          onPress={doShortcut}
          disabled={!open}
          style={{
            flex: 1, borderRadius: 20, padding: space.sm, alignItems: 'center', justifyContent: 'center',
            backgroundColor: open ? color.primary : riding ? color.panel : color.raised,
            borderWidth: riding ? 2 : 0, borderColor: holding ? color.primary : color.outline,
          }}
        >
          {open ? (
            <>
              <Text style={{ color: color.onPrimary, fontSize: 22, fontWeight: '900', textAlign: 'center' }}>TAKE{'\n'}SHORTCUT</Text>
              <Text style={{ color: color.onPrimary, fontSize: 13, fontWeight: '700', textAlign: 'center' }}>+10% for {Math.round(open.duration)} s</Text>
              <Text style={{ color: color.onPrimary, fontSize: 13, textAlign: 'center' }}>closes in {Math.ceil(open.closesAt - s.t)} s · S</Text>
            </>
          ) : riding && s.active ? (
            <>
              <Text style={{ color: color.primary, fontSize: 18, fontWeight: '900', textAlign: 'center' }}>ON SHORTCUT</Text>
              <Text style={{ color: color.text, fontSize: 28, fontWeight: '800' }}>{Math.ceil(s.active.until - s.t)}s</Text>
              <Text style={{ color: holding ? color.connected : color.warning, fontSize: 13, fontWeight: '700', textAlign: 'center' }}>
                {holding ? `Holding ${target} W ✓` : `Hold ${target} W to gain`}
              </Text>
              <Text style={{ color: color.secondary, fontSize: 13 }}>+{s.shortcutGain.toFixed(1)} ground</Text>
            </>
          ) : (
            <>
              <Text style={{ color: color.secondary, fontSize: 16, fontWeight: '800', textAlign: 'center' }}>Watch for a Shortcut</Text>
              <Text style={{ color: color.secondary, fontSize: 13, textAlign: 'center' }}>
                {s.shortcutGain > 0 ? `Gained +${s.shortcutGain.toFixed(1)}` : ahead > 0 ? `${ahead} left · at the hazard corners` : 'None left this Challenge'}
              </Text>
            </>
          )}
        </Pressable>
      </View>
      <Button kind="secondary" label="Quit Ride (Forfeit)" onPress={() => finish(true)} />
    </View>
  )
}

function Readout({ label, value, unit, tint }: { label: string; value: string; unit: string; tint: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={{ color: color.secondary, fontSize: 13, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: tint, fontSize: 36, fontWeight: '800', letterSpacing: -1 }}>{value}<Text style={{ fontSize: 14, color: color.secondary }}> {unit}</Text></Text>
    </View>
  )
}
