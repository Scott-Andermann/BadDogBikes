import { useState } from 'react'
import { ScrollView, Text, TextInput, View } from 'react-native'
import { color, radius, space } from '../design/theme'
import { estimateFtp, ftpLimits, ramp, validFtp } from '../game/rampTest'
import type { FtpSource } from './profile'
import { Button, H, P, Panel } from './ui'

const number = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(',', '.')))

/** Asks for FTP on first launch, and changes it later. */
export function FtpScreen({
  current,
  onSave,
  onCancel,
}: {
  /** Null on first launch. */
  current: number | null
  /** `test` asks to go straight to the Ramp Test. */
  onSave: (ftp: number, source: FtpSource, test: boolean, riderKg?: number) => void
  onCancel?: () => void
}) {
  const [mode, setMode] = useState<'watts' | 'weight'>('watts')
  const [watts, setWatts] = useState(current === null ? '' : String(current))
  const [weight, setWeight] = useState('')
  const value = mode === 'watts' ? Math.round(number(watts)) : estimateFtp(number(weight))
  const ok = validFtp(value)
  const typed = (mode === 'watts' ? watts : weight).trim() !== ''
  const save = (test: boolean) =>
    onSave(value, source, test, mode === 'weight' ? Math.round(number(weight)) : undefined)
  const source = mode === 'watts' ? 'entered' : 'estimated'

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 64 }}
    >
      <H size="title">{current === null ? 'How strong are you?' : 'Change your FTP'}</H>
      <P dim>FTP is the power you can hold for about an hour. It sets the watts for every Ride.</P>

      <Panel>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: space.sm }}>
          <Button
            style={{ flex: 1, paddingHorizontal: space.sm }}
            kind={mode === 'watts' ? 'primary' : 'secondary'}
            label="I know my FTP"
            onPress={() => setMode('watts')}
          />
          <Button
            style={{ flex: 1, paddingHorizontal: space.sm }}
            kind={mode === 'weight' ? 'primary' : 'secondary'}
            label="Use my weight"
            onPress={() => setMode('weight')}
          />
        </View>
        {mode === 'watts' ? (
          <Field key="watts" label="FTP" unit="W" value={watts} onChange={setWatts} />
        ) : (
          <Field key="weight" label="Weight" unit="kg" value={weight} onChange={setWeight} />
        )}
        {mode === 'weight' && ok && (
          <P>
            About {value} W, at {ramp.wattsPerKg} W per kg.
          </P>
        )}
        {typed && !ok && (
          <P style={{ color: color.error }}>
            {mode === 'watts'
              ? `Enter an FTP from ${ftpLimits.min} to ${ftpLimits.max} W.`
              : `Enter a weight from ${Math.ceil(ftpLimits.min / ramp.wattsPerKg)} to ${Math.floor(ftpLimits.max / ramp.wattsPerKg)} kg.`}
          </P>
        )}
      </Panel>

      <Panel>
        <H size="sub">Best first Ride: the Ramp Test</H>
        <P dim>
          Race the Pacer and get your real FTP in about 25 minutes. Every Region is open either way.
        </P>
        <Button label="Save and take the Ramp Test" disabled={!ok} onPress={() => save(true)} />
        <Button
          label={current === null ? 'Save and look around' : 'Save'}
          kind="secondary"
          disabled={!ok}
          onPress={() => save(false)}
        />
        {onCancel && <Button label="Cancel" kind="secondary" onPress={onCancel} />}
      </Panel>
    </ScrollView>
  )
}

function Field({
  label,
  unit,
  value,
  onChange,
}: {
  label: string
  unit: string
  value: string
  onChange: (text: string) => void
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <TextInput
        accessibilityLabel={`${label} in ${unit}`}
        value={value}
        onChangeText={onChange}
        inputMode="decimal"
        maxLength={5}
        placeholder={label}
        placeholderTextColor={color.secondary}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 64,
          borderRadius: radius.control,
          borderWidth: 1.5,
          borderColor: color.outline,
          backgroundColor: color.raised,
          color: color.text,
          fontSize: 28,
          fontWeight: '800',
          paddingHorizontal: space.lg,
        }}
      />
      <Text style={{ color: color.secondary, fontSize: 20, fontWeight: '700' }}>{unit}</Text>
    </View>
  )
}
