import { createControlPointProcedure } from './ftms-procedure'

function setup() {
  let indicate: (bytes: Uint8Array) => void = () => {
    throw new Error('Control Point is not subscribed')
  }
  const unsubscribe = jest.fn()
  const cancelTimeout = jest.fn()
  const armTimeout = jest.fn<() => void, [() => void, number]>(() => cancelTimeout)
  const write = jest.fn<Promise<void>, [Uint8Array]>(async () => {})
  const procedure = createControlPointProcedure({
    subscribe(listener) {
      indicate = listener
      return unsubscribe
    },
    write,
    armTimeout,
  })
  return {
    ...procedure,
    write,
    unsubscribe,
    cancelTimeout,
    armTimeout,
    indicate: (...bytes: number[]) => indicate(Uint8Array.of(...bytes)),
    expire: () => armTimeout.mock.lastCall?.[0](),
  }
}

test('arms the timeout before writing and completes only on a matching indication', async () => {
  const control = setup()
  control.write.mockImplementation(async () => {
    expect(control.armTimeout).toHaveBeenCalledWith(expect.any(Function), 800)
    control.indicate(0x80, 0x00, 0x01)
    control.indicate(0x80, 0x05)
  })
  const result = control.run({ type: 'setTargetPower', watts: 150 })
  expect(control.write).toHaveBeenCalledWith(Uint8Array.of(0x05, 150, 0))
  await Promise.resolve()
  await expect(control.run({ type: 'reset' })).rejects.toMatchObject({ reason: 'busy' })
  expect(control.write).toHaveBeenCalledTimes(1)
  control.indicate(0x80, 0x05, 0x04)
  await expect(result).resolves.toEqual({ requestOpCode: 5, resultCode: 4, success: false })
  expect(control.cancelTimeout).toHaveBeenCalledTimes(1)
})

test('times out a stalled write and drains its late indication before accepting any command', async () => {
  const control = setup()
  let rejectWrite: (error: Error) => void = () => {}
  control.write.mockImplementationOnce(
    () =>
      new Promise<void>((_resolve, reject) => {
        rejectWrite = reject
      }),
  )

  const expired = control.run({ type: 'setTargetPower', watts: 150 })
  control.expire()
  await expect(expired).rejects.toMatchObject({ reason: 'timeout' })
  await expect(control.run({ type: 'setTargetPower', watts: 200 })).rejects.toMatchObject({
    reason: 'awaitingLateIndication',
  })
  expect(control.write).toHaveBeenCalledTimes(1)

  control.indicate(0x80, 0x01, 0x01)
  const blocked = control.run({ type: 'reset' }).catch((error: unknown) => error)
  expect(control.write).toHaveBeenCalledTimes(1)
  await expect(blocked).resolves.toMatchObject({ reason: 'awaitingLateIndication' })

  control.indicate(0x80, 0x05, 0x01)
  const next = control.run({ type: 'setTargetPower', watts: 200 })
  rejectWrite(new Error('Old write failed'))
  await Promise.resolve()
  control.indicate(0x80, 0x05, 0x01)
  await expect(next).resolves.toMatchObject({ success: true })
})

test('a rejected write promise blocks further commands until its matching indication', async () => {
  const control = setup()
  const failure = new Error('Write failed')
  control.write.mockRejectedValueOnce(failure)
  await expect(control.run({ type: 'requestControl' })).rejects.toBe(failure)
  expect(control.cancelTimeout).toHaveBeenCalledTimes(1)

  const blocked = control.run({ type: 'reset' }).catch((error: unknown) => error)
  expect(control.write).toHaveBeenCalledTimes(1)
  await expect(blocked).resolves.toMatchObject({ reason: 'awaitingLateIndication' })

  control.indicate(0x80, 0x00, 0x01)
  const next = control.run({ type: 'reset' })
  control.indicate(0x80, 0x01, 0x01)
  await expect(next).resolves.toMatchObject({ requestOpCode: 1, success: true })
})

test('a synchronous pre-dispatch throw allows immediate retry of the same command', async () => {
  const control = setup()
  const failure = new Error('Write could not start')
  control.write.mockImplementationOnce(() => {
    throw failure
  })
  await expect(control.run({ type: 'requestControl' })).rejects.toBe(failure)
  expect(control.cancelTimeout).toHaveBeenCalledTimes(1)

  const retry = control.run({ type: 'requestControl' })
  control.indicate(0x80, 0x00, 0x01)
  await expect(retry).resolves.toMatchObject({ requestOpCode: 0, success: true })
  expect(control.write).toHaveBeenCalledTimes(2)
})

test('disconnect rejects pending and future work and removes the subscription once', async () => {
  const control = setup()
  const pending = control.run({ type: 'requestControl' })
  control.disconnect()
  control.disconnect()
  control.indicate(0x80, 0x00, 0x01)
  control.expire()

  await expect(pending).rejects.toMatchObject({ reason: 'disconnected' })
  await expect(control.run({ type: 'requestControl' })).rejects.toMatchObject({
    reason: 'disconnected',
  })
  expect(control.unsubscribe).toHaveBeenCalledTimes(1)
  expect(control.cancelTimeout).toHaveBeenCalledTimes(1)
  expect(control.write).toHaveBeenCalledTimes(1)
})

test('accepts a matching indication before the transport write returns', async () => {
  const control = setup()
  control.write.mockImplementationOnce(async () => {
    control.indicate(0x80, 0x00, 0x01)
  })
  const result = control.run({ type: 'requestControl' })
  control.expire()
  await expect(result).resolves.toEqual({ requestOpCode: 0, resultCode: 1, success: true })
})
