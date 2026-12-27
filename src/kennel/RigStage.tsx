import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
  type ReactNode,
} from 'react'
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native'
import { itemArt } from '../design/itemArt'
import { currentNotice, subscribeNotice } from '../app/noticeStore'
import { item, type Slot } from '../progression/catalog'
import type { Rig } from '../progression/rig'
import { useRaceHost } from '../race/RaceHost'
import { stageMessage } from '../race/protocol'
import { NeonBike } from './NeonBike'
import { useReducedMotion } from './useReducedMotion'

// Shared by every stage, so walking from Home to the Kennel doesn't replay the move. Starts at 1: the Dog greets the rider.
let moves = 1

const degreesPerPoint = 0.6
const tapSlop = 6

/**
 * The Rig, live in 3D on the garage rollers. Drag to turn it, tap for the signature move.
 * A neon bike covers it while Unity loads; without Unity it shows the item pictures instead. `children` are drawn on top.
 */
export function RigStage({
  rig,
  focus,
  covered = { top: 0, bottom: 0 },
  style,
  children,
}: {
  rig: Rig
  focus: Slot
  /** Points at the top and bottom that `children` cover, so the Rig is framed between them. */
  covered?: { top: number; bottom: number }
  style?: ViewStyle
  children?: ReactNode
}) {
  const host = useRaceHost()
  // A message above the screen moves the stage too, so it has to render again when one appears or closes.
  useSyncExternalStore(subscribeNotice, currentNotice)
  const reducedMotion = useReducedMotion()
  const box = useRef<ComponentRef<typeof View>>(null)
  const [height, setHeight] = useState(0)
  const [yaw, setYaw] = useState(0)
  const [move, setMove] = useState(moves)
  const turnedFrom = useRef(0)
  // Up while the scene loads, and until it has faded out after that. A scene already running has none.
  const loading = host.renderer === 'loading'
  const [curtain, setCurtain] = useState(loading)
  if (loading && !curtain) setCurtain(true)
  const yawNow = useRef(0)
  yawNow.current = yaw

  const report = () =>
    box.current?.measureInWindow((x: number, y: number, width: number, height: number) => {
      if (width > 0 && height > 0) host.setRect({ x, y, width, height })
    })
  // After every render: a notice above the screen can move the stage without resizing it, which onLayout does not say.
  useEffect(() => {
    report()
  })
  useEffect(() => () => host.setRect(null), [])
  // Looking at another part starts from its best side.
  useEffect(() => setYaw(0), [focus])
  const top = height ? covered.top / height : 0
  const bottom = height ? covered.bottom / height : 0
  useEffect(() => {
    if (height)
      host.send(
        stageMessage(rig, {
          focus: focus === 'move' ? 'dog' : focus,
          yaw,
          top,
          bottom,
          move,
          reducedMotion,
        }),
      )
  }, [rig, focus, yaw, top, bottom, move, reducedMotion, height])

  const perform = () => setMove(++moves)
  // A newly picked move shows itself off.
  const shownMove = useRef(rig.move)
  useEffect(() => {
    if (shownMove.current === rig.move) return
    shownMove.current = rig.move
    perform()
  }, [rig.move])
  const gestures = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > tapSlop && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        turnedFrom.current = yawNow.current
      },
      onPanResponderMove: (_, g) => setYaw(Math.round(turnedFrom.current - g.dx * degreesPerPoint)),
      onPanResponderRelease: (_, g) => {
        if (Math.hypot(g.dx, g.dy) < tapSlop) perform()
      },
    }),
  ).current

  return (
    <View
      ref={box}
      onLayout={(e) => {
        setHeight(e.nativeEvent.layout.height)
        report()
      }}
      style={[
        {
          overflow: 'hidden',
          backgroundColor: host.renderer === 'unity' ? 'transparent' : '#231733',
        },
        style,
      ]}
    >
      {host.renderer === 'fallback' && (
        <PictureStage rig={rig} focus={focus} move={move} still={reducedMotion} />
      )}
      {(loading || (host.renderer === 'unity' && curtain)) && (
        <NeonBike loading={host.loading} leaving={!loading} onGone={() => setCurtain(false)} />
      )}
      <View
        {...gestures.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${item(rig.dog).name} on the ${item(rig.bike).name}`}
        accessibilityHint={`Plays ${item(rig.move).name}`}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={perform}
        style={[
          StyleSheet.absoluteFill,
          Platform.OS === 'web' &&
            ({ cursor: 'grab', touchAction: 'pan-y', userSelect: 'none' } as object),
        ]}
      />
      {children}
    </View>
  )
}

/** The stand-in for the 3D stage: item pictures that pop when they change and tumble for the signature move. */
function PictureStage({
  rig,
  focus,
  move,
  still,
}: {
  rig: Rig
  focus: Slot
  move: number
  still: boolean
}) {
  const pop = useRef(new Animated.Value(1)).current
  const flip = useRef(new Animated.Value(0)).current
  const shown = JSON.stringify(rig)
  const spring = () => {
    if (still) return
    pop.setValue(0.8)
    Animated.spring(pop, {
      toValue: 1,
      friction: 4,
      useNativeDriver: Platform.OS !== 'web',
    }).start()
  }
  useEffect(spring, [shown])
  useEffect(() => {
    if (still) return
    flip.setValue(0)
    Animated.timing(flip, {
      toValue: 1,
      duration: 900,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start()
  }, [move, rig.dog])

  const part = focus !== 'dog' && focus !== 'move' ? rig[focus] : null
  const rotate = flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] })
  return (
    <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <Animated.View style={{ width: 250, height: 250, transform: [{ scale: pop }, { rotate }] }}>
        <Animated.Image
          source={itemArt[rig.dog]}
          style={{ position: 'absolute', left: 35, top: 0, width: 180, height: 180 }}
        />
        <Animated.Image
          source={itemArt[rig.bike]}
          style={{ position: 'absolute', left: 25, top: 70, width: 200, height: 200 }}
        />
      </Animated.View>
      {part && (
        <Animated.Image
          source={itemArt[part]}
          style={{
            position: 'absolute',
            right: 24,
            top: 56,
            width: 110,
            height: 110,
            transform: [{ scale: pop }],
          }}
        />
      )}
    </View>
  )
}
