import { encodeControlPointCommand, parseControlPointIndication } from './ftms'
import type { ControlPointCommand, ControlPointIndication } from './ftms'

export interface ControlPointTransport {
  // Return only once indications are enabled for this connection.
  subscribe(listener: (bytes: Uint8Array) => void): () => void
  write(bytes: Uint8Array): Promise<void>
  // Schedule a callback and return a cancellation function.
  armTimeout(callback: () => void, delayMs: number): () => void
}

type ProcedureFailure = 'busy' | 'disconnected' | 'timeout' | 'awaitingLateIndication'

export class ControlPointProcedureError extends Error {
  constructor(readonly reason: ProcedureFailure) {
    super(`Control Point procedure: ${reason}`)
    this.name = 'ControlPointProcedureError'
  }
}

interface PendingProcedure {
  opCode: number
  resolve: (indication: ControlPointIndication) => void
  reject: (reason: unknown) => void
  cancelTimeout?: () => void
}

export function createControlPointProcedure(transport: ControlPointTransport) {
  let disconnected = false
  let pending: PendingProcedure | undefined
  const uncertainOpCodes = new Set<number>()

  function clear(procedure: PendingProcedure) {
    pending = undefined
    procedure.cancelTimeout?.()
  }

  const unsubscribe = transport.subscribe((bytes) => {
    if (disconnected) return
    const indication = parseControlPointIndication(bytes)
    if (!indication || uncertainOpCodes.delete(indication.requestOpCode)) return
    if (pending?.opCode !== indication.requestOpCode) return
    const procedure = pending
    clear(procedure)
    procedure.resolve(indication)
  })

  return {
    async run(command: ControlPointCommand): Promise<ControlPointIndication> {
      if (disconnected) throw new ControlPointProcedureError('disconnected')
      if (pending) throw new ControlPointProcedureError('busy')

      const bytes = encodeControlPointCommand(command)
      const opCode = bytes[0]
      if (opCode === undefined) throw new Error('Control Point command has no opcode')
      // FTMS echoes only the opcode. Drain a possible late result before reusing it.
      if (uncertainOpCodes.has(opCode)) {
        throw new ControlPointProcedureError('awaitingLateIndication')
      }

      return new Promise((resolve, reject) => {
        const procedure: PendingProcedure = { opCode, resolve, reject }
        pending = procedure

        function fail(reason: unknown, mayHaveWritten: boolean) {
          if (pending !== procedure) return
          if (mayHaveWritten) uncertainOpCodes.add(procedure.opCode)
          clear(procedure)
          reject(reason)
        }

        try {
          procedure.cancelTimeout = transport.armTimeout(
            () => fail(new ControlPointProcedureError('timeout'), true),
            800,
          )
        } catch (error) {
          fail(error, false)
          return
        }

        try {
          void transport.write(bytes).catch((error: unknown) => fail(error, true))
        } catch (error) {
          fail(error, true)
        }
      })
    },

    disconnect(): void {
      if (disconnected) return
      disconnected = true
      if (pending) {
        const procedure = pending
        clear(procedure)
        procedure.reject(new ControlPointProcedureError('disconnected'))
      }
      unsubscribe()
    },
  }
}
