import { useEffect, useRef, useState } from 'react'
import { Image, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { art } from '../design/art'
import { color, grades, regions, space } from '../design/theme'
import { compliance, createChallenge, finishChallenge, onShortcut, openShortcut, scheduleShortcuts, sim, stepChallenge, takeShortcut, targetWatts, type ChallengeState } from '../game/challengeSim'
import { newLedger, resolveChallenge, type Ledger } from '../game/ledger'
import { item } from '../progression/catalog'
import { streakMultiplier } from '../progression/rep'
import { rigEffects, rigStats } from '../progression/rig'
import type { Profile, RideResult } from './profile'
import { demo, planChallenges, type RideLength } from './ridePlan'
import { Bar, Button, GradeBadge, H, P, Panel } from './ui'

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
  const [trackWidth, setTrackWidth] = useState(300)

  const setPedal = (on: boolean) => { pedaling.current = on; setPedalShown(on) }

  const startChallenge = (index: number): Phase => {
    const c = plan[index]!
    return {
      kind: 'challenge',
      index,
      sim: createChallenge({
        planWatts: Math.round(profile.ftp * c.pctFtp),
        ftp: profile.ftp,
        durationS: demo.challengeSeconds,
        shortcuts: scheduleShortcuts(
          effects.shortcutsPerChallenge + (c.isBoss && perk === 'bossExtraShortcut' ? 1 : 0),
          demo.challengeSeconds,
          Math.random,
        ),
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
    return { ...p, sim: next }
  })

  useEffect(() => {
    const id = setInterval(() => {
      setPhase((p) => {
        switch (p.kind) {
          case 'warmup': {
            minutes.current += (tick / demo.warmupSeconds) * demo.minutes.warmup
            return p.t + tick >= demo.warmupSeconds ? startChallenge(0) : { ...p, t: p.t + tick }
          }
          case 'challenge': {
            minutes.current += (tick / demo.challengeSeconds) * demo.minutes.challenge
            const s = stepChallenge(p.sim, tick, { pedaling: pedaling.current })
            if (s.t < s.durationS) return { ...p, sim: s }
            const result = finishChallenge(s)
            const c = plan[p.index]!
            ledger.current = resolveChallenge(ledger.current, { ...result, isBoss: c.isBoss }, { roll: Math.random(), chance: effects.noseChance })
            return p.index === plan.length - 1 ? { kind: 'cooldown', t: 0 } : { kind: 'recovery', index: p.index, t: 0 }
          }
          case 'recovery': {
            minutes.current += (tick / demo.recoverySeconds) * demo.minutes.recovery
            return p.t + tick >= demo.recoverySeconds ? startChallenge(p.index + 1) : { ...p, t: p.t + tick }
          }
          case 'cooldown': {
            minutes.current += (tick / demo.cooldownSeconds) * demo.minutes.cooldown
            if (p.t + tick >= demo.cooldownSeconds) { setTimeout(() => finish(false), 0); return p }
            return { ...p, t: p.t + tick }
          }
        }
      })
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
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }}>
        {header(warm ? 'Warm-up' : 'Cool-down', (warm ? demo.warmupSeconds : demo.cooldownSeconds) - phase.t)}
        <Panel>
          <H size="sub">{warm ? 'Tonight’s Map' : 'Ride complete'}</H>
          {plan.map((c, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <P style={{ color: c.isBoss ? color.warning : color.text, fontWeight: c.isBoss ? '800' : '500' }}>{i + 1}. {c.isBoss ? '👑 ' : ''}{c.name} · {Math.round(c.pctFtp * 100)}% FTP</P>
              {records[i] ? <GradeBadge grade={records[i]!.grade} /> : <P dim style={{ fontSize: 13 }}>{c.quirkText}</P>}
            </View>
          ))}
        </Panel>
        {warm && <P dim>Hold PEDAL (or Space) to stay on target. When a Shortcut appears, tap it (or press S): ride +10% watts for 20–30 s to gain ground.</P>}
      </ScrollView>
    )
  }

  if (phase.kind === 'recovery') {
    const next = plan[phase.index + 1]!
    return (
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }}>
        {header('Recovery', demo.recoverySeconds - phase.t)}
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
  const ahead = s.shortcuts.filter((spot, i) => !s.taken.includes(i) && spot.opensAt > s.t).length
  const scale = (d: number) => Math.min(trackWidth - 70, (d / (s.durationS * 1.25)) * (trackWidth - 70))
  const gap = s.dogDist - s.rivalDist

  return (
    <View style={{ flex: 1, padding: space.lg, gap: space.md }}>
      {header(`${c.isBoss ? '👑 ' : ''}vs ${c.name}`, s.durationS - s.t, c.isBoss ? color.warning : undefined)}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Readout label="Target" value={`${target}`} unit="W" tint={riding ? color.primary : color.text} />
        <Readout label="Power" value={`${Math.round(s.power)}`} unit="W" tint={Math.abs(s.power - target) <= target * sim.tolerance ? color.connected : color.warning} />
        <Readout label="Cadence" value={`${Math.round(s.cadence)}`} unit="rpm" tint={s.cadence >= sim.cadenceFloor ? color.text : color.error} />
      </View>

      <Pressable accessibilityLabel="Race lane" onPress={doShortcut} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)} style={{ height: 150, backgroundColor: '#120A1C', borderRadius: 16, overflow: 'hidden', justifyContent: 'center', borderWidth: open ? 2 : 0, borderColor: color.primary }}>
        <Image source={art.blueHour} style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.5 }} resizeMode="cover" />
        <View style={{ position: 'absolute', right: 8, top: 0, bottom: 0, width: 3, backgroundColor: color.warning, opacity: 0.7 }} />
        <Image source={art.rider} style={{ position: 'absolute', left: scale(s.rivalDist), top: 8, width: 62, height: 62, tintColor: c.isBoss ? '#FFA45E' : '#AC8AFF', opacity: 0.85 }} />
        <Image source={art.rider} style={{ position: 'absolute', left: scale(s.dogDist), top: 74, width: 66, height: 66 }} />
        {riding && <View style={{ position: 'absolute', left: 0, right: 0, top: 138, height: 3, backgroundColor: holding ? color.primary : color.outline, opacity: 0.9 }} />}
        {riding && holding && <Text style={{ position: 'absolute', left: Math.max(0, scale(s.dogDist) - 26), top: 92, color: color.primary, fontWeight: '900', fontSize: 20 }}>≫</Text>}
        {open && (
          <View style={{ position: 'absolute', right: 16, bottom: 10, backgroundColor: color.primary, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ color: color.onPrimary, fontWeight: '900' }}>⤴ SHORTCUT</Text>
          </View>
        )}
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
                {s.shortcutGain > 0 ? `Gained +${s.shortcutGain.toFixed(1)}` : ahead > 0 ? `${ahead} more coming` : 'None left this Challenge'}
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
