import { useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  AppState,
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { useKeepAwake } from 'expo-keep-awake'
import { complianceRules } from '../core/compliance'
import type { Peaks } from '../core/ride-metrics'
import { createSimulatedClock } from '../core/simulated-clock'
import { createSimulatedTrainer, type SimulatedTrainerProfile } from '../core/trainer-simulator'
import { color, space } from '../design/theme'
import { bossPortraits } from '../design/bossPortraits'
import { icons } from '../design/art'
import { upgradeArt } from '../design/upgradeArt'
import { holdingShortcut, onAutopilot, onShortcut, openShortcut } from '../game/challengeSim'
import { activeBonuses } from '../game/ledger'
import { createPadTrainer } from '../game/padTrainer'
import { createRideSession, type RideSession, type RideView } from '../game/rideSession'
import { item } from '../progression/catalog'
import { calculateRep, challengeRep, streakMultiplier } from '../progression/rep'
import { ridingMultiplier, type Profile, type RideResult } from './profile'
import { rideTypes, type BuiltRide } from './ridePlan'
import type { PairedTrainer } from '../ble/sensors'
import { driveRideClock } from './rideClock'
import { CourseMinimap } from './CourseMinimap'
import { createNotices } from './lapTimeBanner'
import { calloutText, createLiveWatts, type PeakCallout } from './peakWatch'
import {
  Banner,
  Chip,
  chipText,
  DataRow,
  glass,
  Notice,
  NoticeVoice,
  Pad,
  Sheet,
  type Cell,
  webKey,
} from './RideHud'
import { useRideRecords } from './useRideRecords'
import { UpgradeHand } from './UpgradeCard'
import { Bar, Button, GradeBadge, H, Icon, IconRow, P } from './ui'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { besideRival, rigMessage, rivalRig, type FrameMsg, type RacePhase } from '../race/protocol'
import { lapOf, rivalMeters, shortcutView, slopeAt } from '../race/trackProgress'

export type Rider = 'pads' | SimulatedTrainerProfile

const phaseNames = {
  warmUp: 'Warm-up',
  challenge: 'Challenge',
  recovery: 'Recovery',
  coolDown: 'Cool-down',
} as const
const racePhases: Record<keyof typeof phaseNames, RacePhase> = {
  warmUp: 'warmup',
  challenge: 'challenge',
  recovery: 'recovery',
  coolDown: 'cooldown',
}

const finishRemaining = ({ phase, race }: RideView) =>
  phase?.kind === 'challenge' && race
    ? Math.max(0, Math.min(1, phase.remainingMs / (race.durationS * 1000)))
    : undefined

/** "45s", or "8:30" from a minute and a half up. */
const clockText = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return seconds < 90
    ? `${seconds}s`
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

type Props = {
  profile: Profile
  ride: BuiltRide
  rider: Rider | PairedTrainer
  pendingRideSaves: Promise<void>
  onFinish: (r: RideResult) => void
}

export function RideScreen({ profile, ride, rider, pendingRideSaves, onFinish }: Props) {
  useKeepAwake()
  const [clock] = useState(createSimulatedClock)
  const [pads] = useState(() => (rider === 'pads' ? createPadTrainer(clock, profile.ftp) : null))
  const sessionRef = useRef<RideSession | null>(null)
  const [, render] = useState(0)
  const redrawScreen = () => render((n) => n + 1)
  // Which pads or keys are held down. On a real trainer the rider's legs replace these.
  const held = useRef({ pedaling: false, push: false })
  const [ending, setEnding] = useState(false)
  const reducedMotion = useRef(false)
  const narrow = useWindowDimensions().width < 600
  const [notices] = useState(createNotices)
  const [peakBests] = useState<Peaks>({})
  const [liveWatts] = useState(() => createLiveWatts(peakBests))
  /** A power best that waits for the work to be over. */
  const heldBest = useRef<PeakCallout | null>(null)
  Object.assign(peakBests, useRideRecords(pendingRideSaves)?.peaks)
  const host = useRaceHost()
  const { layout, region, track: trackId, hint } = rideTypes[ride.type]
  const perk = item(profile.rig.move).perk

  const hold = (input: 'pedaling' | 'push', on: boolean) => {
    held.current = { ...held.current, [input]: on }
    pads?.setPads(held.current)
    redrawScreen()
  }
  const followPause = ({ status }: RideView) =>
    status === 'riding' ? liveWatts.resume() : liveWatts.pause()
  /** Passes a tap on to the session and shows the result at once. */
  const act = (action: (session: RideSession) => void) => {
    if (!sessionRef.current) return
    action(sessionRef.current)
    followPause(sessionRef.current.view())
    redrawScreen()
  }
  const askToEnd = () => {
    act((s) => s.pause())
    setEnding(true)
  }
  const resume = () => {
    setEnding(false)
    act((s) => s.resume())
  }
  const togglePause = () => {
    if (sessionRef.current?.view().status === 'paused') resume()
    else act((s) => s.pause())
  }

  const frameFor = (rideView: RideView): FrameMsg => {
    const { phase, race, track, telemetry, targetWatts, status, finish } = rideView
    const view = shortcutView(race, track)
    const moving = status === 'riding'
    return {
      v: 2,
      type: 'frame',
      phase: phase ? racePhases[phase.kind] : 'cooldown',
      dogMeters: track.dogMeters,
      ...besideRival(race ? rivalMeters(track, race) : null),
      ...(finish && {
        hasFinish: true,
        finishMeters: finish.meters,
        finishShortcutIndex: finish.shortcutIndex,
      }),
      cadence: moving ? (telemetry?.cadenceRpm ?? 0) : 0,
      effort:
        moving && telemetry && targetWatts
          ? telemetry.powerWatts / (race?.planWatts ?? targetWatts)
          : 0,
      shortcut: view.shortcut,
      shortcutIndex: view.index,
      reducedMotion: reducedMotion.current,
    }
  }

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(
      (on) => {
        reducedMotion.current = on
      },
      () => {},
    )
    host.send(rigMessage(trackId, profile.rig, []))
    const hardware = typeof rider === 'object' ? rider : null
    const trainer =
      typeof rider === 'object'
        ? rider.link
        : (pads ?? createSimulatedTrainer(clock, rider === 'pads' ? 'perfect' : rider))
    let gone = false
    let finished = false
    let racing = -1
    let stopClock = () => {}
    let stopHearing: (() => void) | undefined
    const onTick = (at: number) => {
      const view = sessionRef.current!.view()
      followPause(view)
      if (
        heldBest.current &&
        view.status === 'riding' &&
        (view.phase?.kind === 'recovery' || view.phase?.kind === 'coolDown')
      ) {
        notices.offer('best', calloutText(heldBest.current), performance.now())
        heldBest.current = null
      }
      const rival = view.race ? view.challengeIndex : -1
      if (rival !== racing) {
        racing = rival
        host.send(
          rigMessage(trackId, profile.rig, rival < 0 ? [] : [rivalRig(ride.rivals[rival]!)]),
        )
      }
      host.send({ ...frameFor(view), at })
      if (view.result && !finished) {
        finished = true
        stopClock()
        onFinish(view.result)
      } else redrawScreen()
    }
    void (async () => {
      if (hardware) hardware.link.useClock(clock.nowMs)
      else {
        const [device] = await trainer.scan()
        await trainer.connect(device!.id)
      }
      if (gone) return
      // The session reads the time as it starts and after each pause, to put its recording in real time. The same seconds are heard here.
      let toRealMs = -Infinity
      const now = () => {
        const atMs = Date.now()
        toRealMs = Math.max(toRealMs, atMs - clock.nowMs())
        return atMs
      }
      sessionRef.current = createRideSession({
        ride,
        rig: profile.rig,
        ftp: profile.ftp,
        trainer,
        clock,
        random: Math.random,
        now,
      })
      stopHearing = hardware?.link.subscribeTelemetry(({ powerWatts, timestampMs }) => {
        const best = liveWatts.hear(powerWatts, timestampMs + toRealMs)
        if (best && best.seconds >= (heldBest.current?.seconds ?? 0)) heldBest.current = best
      })
      stopClock = driveRideClock(clock, 1, onTick)
      redrawScreen()
    })()
    // A locked phone or another app in front: the Ride waits for the rider.
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') act((s) => s.pause())
    })
    return () => {
      gone = true
      stopClock()
      stopHearing?.()
      sessionRef.current?.forfeit()
      appState.remove()
      if (hardware) hardware.release()
      else void trainer.disconnect()
    }
  }, [])

  // Keyboard on web: hold Space to pedal, hold P to push, S or Enter for a Shortcut, A for Autopilot, 1–4 to pick an Upgrade, R to redraw, Esc to pause.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault()
        if (!held.current.pedaling) hold('pedaling', true)
      }
      if (e.code === 'KeyP' && !held.current.push) hold('push', true)
      if (e.code === 'KeyA') act((s) => s.startAutopilot())
      const digit = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code)
      if (digit >= 0) act((s) => s.chooseUpgrade(digit))
      if (e.code === 'KeyR') act((s) => s.redraw())
      if (e.code === 'KeyS' || e.code === 'Enter') act((s) => s.takeShortcut())
      if (e.code === 'Escape' && !e.repeat) togglePause()
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') hold('pedaling', false)
      if (e.code === 'KeyP') hold('push', false)
    }
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('keyup', up)
    }
  }, [])

  const view = sessionRef.current?.view()
  if (!view)
    return (
      <View style={{ flex: 1 }}>
        <RaceView style={{ flex: 1 }} strip={{ dog: 0, rivals: [], boosted: false }} />
      </View>
    )

  const { race: s, phase, ledger, recovery, telemetry, track } = view
  const { streak, streakCap, shieldsLeft, redrawsLeft, records, upgrades: owned } = ledger
  const last = records[records.length - 1]
  const c = s ? ride.rivals[view.challengeIndex]! : null
  const next = ride.rivals[view.challengeIndex]
  const gap = s ? s.dogDist - s.rivalDist : 0
  const target = Math.round(view.targetWatts ?? 0)
  const dogMeters = track.dogMeters
  const paused = view.status === 'paused'
  const { tolerance, cadenceFloorRpm, passShare } = complianceRules
  const watts = telemetry?.powerWatts ?? 0
  const cadence = telemetry?.cadenceRpm ?? 0
  const offTarget = s !== null && watts < target * (1 - tolerance)
  const remaining = finishRemaining(view)

  const cells: Cell[] = [
    s && c
      ? {
          label: c.isBoss ? c.name : `vs ${c.name}`,
          icon: c.isBoss ? bossPortraits[c.bossType] : undefined,
          value: `${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)}`,
          tint: gap >= 0 ? color.connected : color.warning,
        }
      : { label: region, value: phase ? phaseNames[phase.kind] : 'Done', tint: color.text },
    {
      label: `Power / ${target} W`,
      value: telemetry ? `${Math.round(watts)}` : '—',
      tint: offTarget ? color.warning : color.connected,
    },
    {
      label: 'Cadence',
      value: telemetry ? `${Math.round(cadence)}` : '—',
      tint: !s || cadence >= cadenceFloorRpm || onAutopilot(s) ? color.text : color.error,
    },
    remaining === undefined
      ? {
          label: `${Math.round(view.minutes)} min in`,
          value: clockText(phase?.remainingMs ?? 0),
          tint: color.text,
        }
      : { label: 'To finish', value: `${Math.ceil(remaining * 100)}%`, tint: color.text },
  ]
  const notice = notices.view(performance.now(), paused || s !== null)
  const heartRateBpm = typeof rider === 'object' ? rider.link.getHeartRate() : undefined
  // Nothing judged yet reads as full, not as failing.
  const comp = view.compliance?.compliance ?? 1
  const openIndex = s ? openShortcut(s) : null
  const open = s && openIndex !== null ? s.shortcuts[openIndex]! : null
  const holding = !!s && holdingShortcut(s)
  const slope = Math.round(slopeAt(track, layout) * 100)
  const hill = slope === 0 ? '' : ` · ${slope > 0 ? '▲' : '▼'} ${Math.abs(slope)}%`
  // The same sums as the summary, without the Boss and Chain Rep that are only settled at the end.
  const repSoFar = calculateRep({
    challenges: records,
    repScale: ride.repScale,
    minutesRidden: Math.round(view.minutes),
    ridingMultiplier: ridingMultiplier(perk),
    bossDepth: null,
    chainLength: 0,
    chainBonusEligible: false,
  }).total
  const bonuses = activeBonuses(ledger)
  const challengeWatts = ride.plan.phases
    .filter((p) => p.kind === 'challenge')
    .map((p) => p.targetWatts)

  return (
    <View style={{ flex: 1 }}>
      <RaceView
        style={{ flex: 1 }}
        strip={{
          dog: s?.dogDist ?? 0,
          rivals: s ? [{ at: s.rivalDist, tint: c?.tint ?? '#AC8AFF' }] : [],
          boosted: holding,
          finishLeadMeters: view.finish ? view.finish.meters - dogMeters : undefined,
        }}
      />

      <DataRow
        cells={cells}
        onQuit={askToEnd}
        onPause={paused ? undefined : togglePause}
        pauseKey="Esc"
      >
        {/* Share of the Challenge on target: green once it is enough for a Pass. */}
        {s && (
          <Bar
            value={comp}
            max={1}
            height={4}
            tint={comp >= passShare ? color.connected : color.warning}
          />
        )}
      </DataRow>

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 68,
          left: space.sm,
          right: space.sm,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <Chip>
          Lap {lapOf(dogMeters, layout)} · {((dogMeters % layout.lapMeters) / 1000).toFixed(1)} km
          {heartRateBpm === undefined ? '' : ` · ${heartRateBpm} bpm`}
        </Chip>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: glass,
            borderRadius: 8,
            paddingHorizontal: 8,
            paddingVertical: 3,
          }}
        >
          <Icon source={icons.streak} />
          <Text style={chipText}>
            {streak} ×{streakMultiplier(streak, streakCap).toFixed(1)}
          </Text>
          {shieldsLeft > 0 && (
            <>
              <Icon source={upgradeArt['streak-keeper']} />
              <Text style={chipText}>{shieldsLeft}</Text>
            </>
          )}
          {owned
            .filter((id) => id !== 'streak-keeper')
            .map((id, i) => (
              <Icon key={i} source={upgradeArt[id]} />
            ))}
        </View>
      </View>

      {/* On a narrow screen a callout takes the map's place: Recovery's panel leaves no other. */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: 94,
          left: space.sm,
          display: notice.shown && narrow ? 'none' : 'flex',
        }}
      >
        <CourseMinimap courseId={trackId} meters={track.dogMeters} lane={track.lane} />
      </View>
      <NoticeVoice said={notice.said} />
      {notice.shown && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: narrow ? 102 : 68, left: space.sm, right: space.sm }}
        >
          <Notice notice={notice.shown} small={!narrow} />
        </View>
      )}

      {paused ? (
        <Sheet>
          <H>{ending ? 'End this Ride?' : view.connected ? 'Paused' : 'Trainer disconnected'}</H>
          <P dim>
            {ending
              ? 'You keep the Rep you earned, but the Ride ends here and adds no Depth.'
              : view.connected
                ? 'The clock and the race wait for you.'
                : (typeof rider === 'object' && rider.link.getError()) ||
                  'Your Ride is safe. Resume when the trainer is back.'}
          </P>
          <Button
            label={`${ending ? 'Keep riding' : 'Resume'}${webKey('Esc')}`}
            disabled={!view.connected}
            onPress={resume}
          />
          <Button
            kind="secondary"
            label="End Ride"
            onPress={() => (ending ? act((x) => x.forfeit()) : setEnding(true))}
          />
        </Sheet>
      ) : s ? (
        <View
          style={{
            position: 'absolute',
            left: space.sm,
            right: space.sm,
            bottom: space.sm,
            gap: space.sm,
          }}
        >
          {open ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take the Shortcut"
              onPress={() => act((x) => x.takeShortcut())}
              style={{
                backgroundColor: color.primary,
                borderRadius: 16,
                minHeight: 76,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: color.onPrimary, fontSize: 24, fontWeight: '900' }}>
                {'⤴\uFE0E'} TAKE SHORTCUT
              </Text>
              <Text style={{ color: color.onPrimary, fontSize: 14, fontWeight: '700' }}>
                +10% watts for {Math.round(open.duration)} s · {Math.ceil(open.closesAt - s.t)} s to
                decide{webKey('S or Enter')}
              </Text>
            </Pressable>
          ) : onShortcut(s) ? (
            <Banner tint={holding ? color.connected : color.warning}>
              {holding
                ? `Shortcut: holding ${target} W, gaining`
                : `Shortcut: hold ${target} W to gain`}
              {hill} · {Math.ceil(s.active!.until - s.t)}s
            </Banner>
          ) : onAutopilot(s) ? (
            <Banner tint={color.connected} icon={upgradeArt.autopilot}>
              Autopilot: pedal easy · {Math.ceil(s.autopilot!.until - s.t)}s
            </Banner>
          ) : null}
          {view.trainerSilent && (
            <Banner tint={color.warning}>No data from your trainer. Your Dog has stopped.</Banner>
          )}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {pads && (
              <Pad
                label="PEDAL"
                hint="ride the target · Space"
                on={held.current.pedaling}
                tint={color.connected}
                onHold={(on) => hold('pedaling', on)}
              />
            )}
            {pads && (
              <Pad
                label="PUSH"
                hint={`legs ${Math.round(pads.legs() * 100)}% · P`}
                on={held.current.push}
                tint={color.primary}
                onHold={(on) => hold('push', on)}
              />
            )}
            {s.boosts.autopilots > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Autopilot"
                disabled={s.autopilotsLeft === 0 || onShortcut(s)}
                onPress={() => act((x) => x.startAutopilot())}
                style={{
                  width: 76,
                  borderRadius: 16,
                  backgroundColor: glass,
                  borderWidth: 2,
                  borderColor: color.warning,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: s.autopilotsLeft === 0 || onShortcut(s) ? 0.35 : 1,
                }}
              >
                <Icon source={upgradeArt.autopilot} size={32} />
                <Text style={{ color: color.warning, fontSize: 12, fontWeight: '700' }}>
                  ×{s.autopilotsLeft} · A
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      ) : phase?.kind === 'recovery' ? (
        <Sheet tall>
          {view.lastUnscored ? (
            <P style={{ fontWeight: '700' }}>No power data · not scored</P>
          ) : (
            last && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: space.sm,
                }}
              >
                <P style={{ fontWeight: '700', flex: 1 }}>
                  {last.passed
                    ? last.raceWon
                      ? 'Pass · race won'
                      : 'Pass'
                    : last.shieldUsed
                      ? 'Missed · Streak kept'
                      : 'Missed · Streak reset'}
                  {last.bumped ? ' · Grade up' : ''} · +{challengeRep(last, ride.repScale)} Rep
                </P>
                <GradeBadge grade={last.grade} />
              </View>
            )
          )}
          {recovery ? (
            <>
              <UpgradeHand
                offer={recovery.offer}
                owned={owned}
                preview={recovery.preview}
                choice={recovery.choice}
                seconds={Math.ceil(
                  Math.min(recovery.confirmInMs ?? Infinity, recovery.closesInMs) / 1000,
                )}
                onPick={(i) => act((x) => x.chooseUpgrade(i))}
              />
              {redrawsLeft > 0 && (
                <Button
                  kind="secondary"
                  label={`Redraw cards · once a Run${webKey('R')}`}
                  onPress={() => act((x) => x.redraw())}
                />
              )}
              <Button
                label={
                  recovery.choice
                    ? `Ready · ${next!.name} in ${clockText(phase.remainingMs)}`
                    : 'Pick this Upgrade'
                }
                disabled={!recovery.preview || recovery.choice !== null}
                onPress={() => act((x) => x.confirmUpgrade())}
              />
            </>
          ) : (
            <P style={{ fontWeight: '700' }}>
              {next!.name} in {clockText(phase.remainingMs)}. Spin easy.
            </P>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View>
              <Text
                style={{
                  color: color.warning,
                  fontSize: 32,
                  fontWeight: '900',
                  letterSpacing: -0.5,
                }}
              >
                {repSoFar.toLocaleString()}
              </Text>
              <Text style={{ color: color.secondary, fontSize: 13, fontWeight: '700' }}>
                Rep this Ride
              </Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <IconRow source={icons.streak}>
                <Text style={{ flex: 1, color: color.text, fontSize: 14, fontWeight: '700' }}>
                  Streak {streak} · ×{streakMultiplier(streak, streakCap).toFixed(1)} Challenge Rep
                </Text>
              </IconRow>
              {bonuses.map((b) => (
                <IconRow key={b.id} source={upgradeArt[b.id]}>
                  <Text style={{ flex: 1, color: color.text, fontSize: 14 }}>{b.text}</Text>
                </IconRow>
              ))}
            </View>
          </View>
        </Sheet>
      ) : phase?.kind === 'warmUp' ? (
        <Sheet>
          {ride.rivals.map((entry, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <P style={{ color: entry.isBoss ? color.warning : color.text, fontWeight: '700' }}>
                  {i + 1}. {entry.name}
                </P>
                {entry.isBoss && <Icon source={bossPortraits[entry.bossType]} size={28} />}
              </View>
              <P dim>{challengeWatts[i]} W</P>
            </View>
          ))}
          <P dim style={{ fontSize: 14 }}>
            {hint}
            {pads && Platform.OS === 'web'
              ? ' In a Challenge, hold Space to PEDAL and P to PUSH.'
              : ''}
          </P>
        </Sheet>
      ) : null}
    </View>
  )
}
