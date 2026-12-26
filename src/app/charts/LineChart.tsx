// Lines over time or distance, drawn with rotated Views as the course map is.
import { memo, useMemo, useState } from 'react'
import { PanResponder, Platform, Text, View, type TextStyle } from 'react-native'
import { chart, color } from '../../design/theme'
import { dashes, labelHeight, placeLabels, thin, type Point } from './geometry'

type Series = { points: Point[]; tint: string; dashed?: boolean }
export type Mark = { x: number; y: number; label: string; tint?: string; cross?: boolean }
type Props = {
  series: Series[]
  /** Of the plot. The x labels sit below it. */
  height: number
  /** The y range covers these and the data. */
  yTicks: number[]
  /** Called for the start, middle and end of the x range, unless `xLabels` says where to put words. */
  formatX?: (x: number) => string
  xLabels?: { x: number; label: string }[]
  formatY: (y: number) => string
  bands?: { from: number; to: number }[]
  /** A mark is a dot in the rider's color unless it says otherwise. An empty label shows the dot alone. */
  marks?: Mark[]
  /** A backdrop on its own scale, such as road elevation. */
  area?: Point[]
  /** Draws `area` on the y scale instead, to fill in under a line. */
  areaOnScale?: boolean
  /** What to show for the moment under the finger or mouse. */
  readout?: (x: number) => string
  /** The screen reader's summary of the chart. */
  label: string
}

const mostPoints = 150
const thickness = 2
/** Room around the plot so a line or dot at its edge isn't cut off. */
const pad = 6
const axisHeight = 18
/** Less than this sideways is a slightly crooked vertical swipe. */
const leastDrag = 8
export const axisText: TextStyle = { color: color.secondary, fontSize: 11, fontWeight: '500' }

type ScaleIgnores = 'height' | 'formatX' | 'xLabels' | 'readout' | 'label'
type Scale = ReturnType<typeof scaleFor>

/** The least and greatest of `values`, or 0 to 1 when there are none. */
function extent(values: number[]): [number, number] {
  if (!values.length) return [0, 1]
  return values.reduce<[number, number]>(
    ([low, high], v) => [Math.min(low, v), Math.max(high, v)],
    [Infinity, -Infinity],
  )
}

function scaleFor(
  width: number,
  height: number,
  { series, yTicks, formatY, bands = [], marks = [], area = [] }: Omit<Props, ScaleIgnores>,
) {
  const [minX, maxX] = extent([
    ...[...series.flatMap((s) => s.points), ...area, ...marks].map((point) => point.x),
    ...bands.flatMap((band) => [band.from, band.to]),
  ])
  const [low, high] = extent([
    ...yTicks,
    ...marks.map((mark) => mark.y),
    ...series.flatMap((s) => s.points.flatMap((point) => (point.y === null ? [] : [point.y]))),
  ])
  // A flat range would divide by zero, so it's drawn across the middle.
  const [minY, maxY] = low === high ? [low - 1, high + 1] : [low, high]
  const gutter = Math.max(0, ...yTicks.map((y) => formatY(y).length)) * 7 + 9
  const plotWidth = Math.max(0, width - gutter - pad)
  const spanX = maxX - minX
  return {
    width,
    gutter,
    plotWidth,
    minX,
    maxX,
    minY,
    maxY,
    x: (value: number) => gutter + (spanX ? ((value - minX) / spanX) * plotWidth : plotWidth / 2),
    y: (value: number) => pad + ((maxY - value) / (maxY - minY)) * (height - 2 * pad),
    /** The value under a horizontal position, held inside the range. */
    at: (px: number) =>
      minX + (plotWidth ? Math.max(0, Math.min(1, (px - gutter) / plotWidth)) : 0) * spanX,
  }
}

export function LineChart(props: Props) {
  const { height, readout, label } = props
  const [width, setWidth] = useState(0)
  const [pointer, setPointer] = useState<number | null>(null)
  const { series, yTicks, formatY, bands, marks, area } = props
  const scale = useMemo(
    () => scaleFor(width, height, { series, yTicks, formatY, bands, marks, area }),
    [width, height, series, yTicks, formatY, bands, marks, area],
  )
  const drag = useMemo(
    () =>
      PanResponder.create({
        // Only a clear sideways drag is taken, so an up or down one still scrolls the page.
        onMoveShouldSetPanResponder: (_, { dx, dy }) =>
          Math.abs(dx) > leastDrag && Math.abs(dx) > Math.abs(dy),
        onPanResponderGrant: (e) => setPointer(e.nativeEvent.locationX),
        onPanResponderMove: (e) => setPointer(e.nativeEvent.locationX),
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: () => setPointer(null),
        onPanResponderTerminate: () => setPointer(null),
      }),
    [],
  )
  const cursor = pointer === null ? null : scale.x(scale.at(pointer))

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: height + axisHeight }}
    >
      {width > 0 && <Plot scale={scale} {...props} />}
      {width > 0 && readout && (
        <>
          {/* One empty layer takes every event, so positions are measured from its left edge. */}
          <View
            {...drag.panHandlers}
            onPointerMove={(e) => {
              if (e.nativeEvent.pointerType === 'mouse') setPointer(e.nativeEvent.offsetX)
            }}
            onPointerLeave={() => setPointer(null)}
            style={[
              { position: 'absolute', left: 0, top: 0, width, height, userSelect: 'none' },
              // Web only: leaves vertical panning to the browser.
              Platform.OS === 'web' && ({ touchAction: 'pan-y' } as object),
            ]}
          />
          {cursor !== null && (
            <View pointerEvents="none">
              <View
                style={{
                  position: 'absolute',
                  left: cursor,
                  top: pad,
                  width: 1,
                  height: height - 2 * pad,
                  backgroundColor: color.text,
                  opacity: 0.6,
                }}
              />
              <Text
                style={{
                  position: 'absolute',
                  top: 0,
                  // On whichever side of the line has more room.
                  ...(cursor < width / 2
                    ? { left: cursor + 8, maxWidth: width - cursor - 8 }
                    : { right: width - cursor + 8, maxWidth: cursor - 8 }),
                  color: color.text,
                  backgroundColor: color.raised,
                  borderRadius: 8,
                  paddingHorizontal: 8,
                  paddingVertical: 5,
                  fontSize: 12,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {readout(scale.at(pointer!))}
              </Text>
            </View>
          )}
        </>
      )}
    </View>
  )
}

/** Everything but the readout, so that moving it redraws nothing here. */
const Plot = memo(function Plot({
  scale,
  series,
  height,
  yTicks,
  formatX = () => '',
  xLabels,
  formatY,
  bands = [],
  marks = [],
  area,
  areaOnScale,
}: Props & { scale: Scale }) {
  const { width, gutter, plotWidth, minX, maxX, minY, maxY, x, y } = scale
  const hasData = series.some((s) => s.points.length) || !!area?.length || marks.length > 0
  const pixels = marks.map((mark) => ({ ...mark, x: x(mark.x), y: y(mark.y) }))
  // Placed within the plot, so no label covers the y labels.
  const boxes = placeLabels(
    pixels.map((mark) => ({ ...mark, x: mark.x - gutter })),
    width - gutter,
    height,
  )
  const xValues =
    !hasData || xLabels ? [] : minX === maxX ? [minX] : [minX, (minX + maxX) / 2, maxX]
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width, height }}>
      {bands.map(({ from, to }, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: x(from),
            width: Math.max(0, x(to) - x(from)),
            top: pad,
            height: height - 2 * pad,
            backgroundColor: color.text,
            opacity: 0.07,
          }}
        />
      ))}
      {area && <Area points={area} scale={scale} height={height} onScale={areaOnScale} />}
      {yTicks.map((tick) => (
        <View key={tick}>
          <Rule top={y(tick)} left={gutter} width={plotWidth} tint={chart.grid} />
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1}
            style={[
              axisText,
              {
                position: 'absolute',
                left: 0,
                width: gutter - 5,
                top: y(tick) - labelHeight / 2,
                textAlign: 'right',
              },
            ]}
          >
            {formatY(tick)}
          </Text>
        </View>
      ))}
      {/* With values either side of zero, zero is the line that matters. */}
      {minY < 0 && maxY > 0 && (
        <Rule top={y(0)} left={gutter} width={plotWidth} tint={color.outline} />
      )}
      {series.map((s, i) => (
        <Line key={i} {...s} scale={scale} />
      ))}
      {pixels.map((mark, i) => (
        <View key={i}>
          {mark.cross ? (
            <Cross x={mark.x} y={mark.y} tint={mark.tint ?? color.text} />
          ) : (
            <Dot x={mark.x} y={mark.y} size={10} tint={mark.tint ?? chart.rider} ring />
          )}
          {mark.label !== '' && (
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1}
              style={{
                position: 'absolute',
                ...boxes[i]!,
                left: boxes[i]!.left + gutter,
                color: color.text,
                fontSize: 11,
                lineHeight: labelHeight,
                fontWeight: '700',
                textAlign: 'center',
                // Keeps the words readable where they cross a line.
                textShadowColor: color.panel,
                textShadowRadius: 3,
              }}
            >
              {mark.label}
            </Text>
          )}
        </View>
      ))}
      {hasData &&
        xLabels?.map(({ x: value, label }) => {
          const boxWidth = Math.min(plotWidth, label.length * 7 + 4)
          const left = Math.max(gutter, Math.min(x(value) - boxWidth / 2, width + pad - boxWidth))
          return (
            <Text
              key={label}
              numberOfLines={1}
              maxFontSizeMultiplier={1}
              style={[
                axisText,
                {
                  position: 'absolute',
                  left,
                  width: boxWidth,
                  top: height + 2,
                  textAlign: 'center',
                },
              ]}
            >
              {label}
            </Text>
          )
        })}
      {xValues.map((value, i) => {
        const align = xValues.length === 1 ? 'center' : (['left', 'center', 'right'] as const)[i]!
        const boxWidth = plotWidth / 3
        const left =
          align === 'left'
            ? x(value)
            : align === 'right'
              ? x(value) - boxWidth
              : x(value) - boxWidth / 2
        return (
          <Text
            key={i}
            numberOfLines={1}
            maxFontSizeMultiplier={1}
            style={[
              axisText,
              { position: 'absolute', left, width: boxWidth, top: height + 2, textAlign: align },
            ]}
          >
            {formatX(value)}
          </Text>
        )
      })}
    </View>
  )
})

function Line({ points, tint, dashed, scale }: Series & { scale: Scale }) {
  // Unbroken runs of readings, in pixels.
  const runs: { x: number; y: number }[][] = [[]]
  for (const point of thin(points, mostPoints)) {
    if (point.y === null) runs.push([])
    else runs.at(-1)!.push({ x: scale.x(point.x), y: scale.y(point.y) })
  }
  return runs.map((run, i) => {
    // A lone reading has no line to show it.
    if (run.length === 1) return <Dot key={i} {...run[0]!} size={4} tint={tint} />
    const pieces = dashed ? dashes(run, 6, 4) : run.slice(1).map((to, j) => [run[j]!, to] as const)
    return pieces.map(([from, to], j) => {
      const dx = to.x - from.x
      const dy = to.y - from.y
      // Solid parts overlap by their thickness to close the joints; dashes stop where they're cut.
      const length = Math.hypot(dx, dy) + (dashed ? 0 : thickness)
      return (
        <View
          key={`${i}-${j}`}
          style={{
            position: 'absolute',
            left: (from.x + to.x - length) / 2,
            top: (from.y + to.y - thickness) / 2,
            width: length,
            height: thickness,
            borderRadius: dashed ? 0 : thickness / 2,
            backgroundColor: tint,
            transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
          }}
        />
      )
    })
  })
}

/** A filled outline made of one column a point, by default scaled to the lower part of the plot. */
function Area({
  points,
  scale,
  height,
  onScale,
}: {
  points: Point[]
  scale: Scale
  height: number
  onScale?: boolean
}) {
  const thinned = thin(points, mostPoints)
  const [low, high] = extent(thinned.flatMap((point) => (point.y === null ? [] : [point.y])))
  // Whole pixels, so neighbouring columns meet without a seam.
  const edge = (i: number) => {
    const a = thinned[Math.max(0, i - 1)]!
    const b = thinned[Math.min(i, thinned.length - 1)]!
    return Math.round(scale.x((a.x + b.x) / 2))
  }
  return (
    // Opacity on the group, not each column.
    <View style={{ position: 'absolute', width: scale.width, height, opacity: 0.18 }}>
      {thinned.map((point, i) =>
        point.y === null ? null : (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: edge(i),
              width: edge(i + 1) - edge(i),
              bottom: pad,
              height: onScale
                ? height - pad - scale.y(point.y)
                : 4 + ((point.y - low) / (high - low || 1)) * (height - 2 * pad) * 0.6,
              backgroundColor: color.secondary,
            }}
          />
        ),
      )}
    </View>
  )
}

function Rule({
  top,
  left,
  width,
  tint,
}: {
  top: number
  left: number
  width: number
  tint: string
}) {
  return (
    <View
      style={{
        position: 'absolute',
        top: top - 0.5,
        left,
        width,
        height: 1,
        backgroundColor: tint,
      }}
    />
  )
}

function Dot({
  x,
  y,
  size,
  tint,
  ring,
}: {
  x: number
  y: number
  size: number
  tint: string
  ring?: boolean
}) {
  return (
    <View
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tint,
        borderWidth: ring ? 2 : 0,
        borderColor: color.panel,
      }}
    />
  )
}

export function Cross({ x, y, tint }: { x: number; y: number; tint: string }) {
  return ['45deg', '-45deg'].map((rotate) => (
    <View
      key={rotate}
      style={{
        position: 'absolute',
        left: x - 6,
        top: y - 1.5,
        width: 12,
        height: 3,
        borderRadius: 1.5,
        backgroundColor: tint,
        transform: [{ rotate }],
      }}
    />
  ))
}
