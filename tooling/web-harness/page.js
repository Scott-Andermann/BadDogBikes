/* eslint-env browser */
/* global seedStorage */
// The harness's part of a test page: sample Rides, a clock that can run fast, a pretend FTMS trainer and heart rate
// strap, and helpers for driving the app. harness.js serves it in front of the app; it is never part of an export.
void (() => {
  const realNow = performance.now.bind(performance)
  const RealDate = Date
  const realInterval = setInterval.bind(window)
  const realTimeout = setTimeout.bind(window)

  // The clock. A frozen clock has speed 0; timers carry on at the last pace, but no time passes for them to see.
  let speed = 1
  let pace = 1
  let baseReal = realNow()
  let baseFake = baseReal
  const now = () => baseFake + (realNow() - baseReal) * speed
  const epoch = RealDate.now() - realNow()
  const dateNow = () => Math.round(epoch + now())
  performance.now = now
  RealDate.now = dateNow
  window.Date = new Proxy(RealDate, {
    construct: (target, args, newTarget) =>
      Reflect.construct(target, args.length ? args : [dateNow()], newTarget),
    apply: () => new RealDate(dateNow()).toString(),
  })
  // Live intervals by the id the app holds, so a change of speed reaches the ones already running.
  const realClear = clearInterval.bind(window)
  const intervals = new Map()
  window.setInterval = (run, ms = 0, ...args) => {
    const arm = () => realInterval(run, ms / pace, ...args)
    const id = arm()
    intervals.set(id, { real: id, arm })
    return id
  }
  window.clearInterval = (id) => {
    realClear(intervals.get(id)?.real ?? id)
    intervals.delete(id)
  }
  window.setTimeout = (run, ms = 0, ...args) => realTimeout(run, ms / pace, ...args)
  function setClock(next) {
    baseFake = now()
    baseReal = realNow()
    speed = next
    if (next === 0 || next === pace) return
    pace = next
    for (const interval of intervals.values()) {
      realClear(interval.real)
      interval.real = interval.arm()
    }
  }

  // The sensors.
  const uuid = (id) => `0000${id}-0000-1000-8000-00805f9b34fb`
  const characteristic = (id, properties, extra = {}) => {
    const c = new EventTarget()
    return Object.assign(c, {
      uuid: uuid(id),
      properties: { notify: false, indicate: false, write: false, read: false, ...properties },
      startNotifications: async () => c,
      stopNotifications: async () => c,
      send(bytes) {
        c.value = new DataView(Uint8Array.from(bytes).buffer)
        c.dispatchEvent(new Event('characteristicvaluechanged'))
      },
      ...extra,
    })
  }

  /** A device, and the controls a test has over it. */
  function sensor(id, name, service, characteristics) {
    let away = false
    const device = new EventTarget()
    const server = {
      connected: false,
      async connect() {
        if (away) throw new DOMException('Out of range.', 'NetworkError')
        server.connected = true
        return server
      },
      disconnect() {
        server.connected = false
      },
      async getPrimaryService(asked) {
        if (asked !== uuid(service)) throw new DOMException('No such service.', 'NotFoundError')
        return { getCharacteristics: async () => characteristics }
      },
    }
    Object.assign(device, { id, name, gatt: server })
    const controls = {
      /** Stays connected but sends nothing. */
      muted: false,
      /** Drops the link. The app's tries to reconnect fail until `reconnect`. */
      disconnect() {
        away = true
        if (!server.connected) return
        server.connected = false
        device.dispatchEvent(new Event('gattserverdisconnected'))
      },
      reconnect() {
        away = false
      },
    }
    return { device, controls, live: () => server.connected && !controls.muted }
  }

  const data = characteristic('2ad2', { notify: true })
  // FTMS Feature: target power and indoor bike simulation.
  const settings = new Uint8Array(8)
  new DataView(settings.buffer).setUint32(4, (1 << 3) | (1 << 13), true)
  const features = characteristic(
    '2acc',
    { read: true },
    { readValue: async () => new DataView(settings.buffer) },
  )
  const control = characteristic(
    '2ad9',
    { indicate: true, write: true },
    {
      async writeValueWithResponse(bytes) {
        trainer.controls.writes++
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        if (bytes[0] === 5) {
          trainer.controls.target = view.getInt16(1, true)
          trainer.controls.slope = 0
        }
        if (bytes[0] === 0x11) {
          trainer.controls.slope = view.getInt16(3, true) / 100
          trainer.controls.target = 170 + trainer.controls.slope * 12
        }
        realTimeout(() => control.send([0x80, bytes[0], 1]), 2)
      },
    },
  )
  const pulse = characteristic('2a37', { notify: true })
  const trainer = sensor('fake-trainer', 'Test Trainer', '1826', [data, features, control])
  const strap = sensor('fake-strap', 'Test Strap', '180d', [pulse])
  Object.assign(trainer.controls, {
    /** Watts to send. Null follows the app: its ERG target, or a steady effort that rises with the slope. */
    watts: null,
    /** Scales the followed target. */
    effort: 1,
    /** The rider's limit: a followed target above it is given up on, which ends a Ramp Test. */
    maxWatts: Infinity,
    target: 150,
    slope: 0,
    writes: 0,
  })
  strap.controls.bpm = 120

  Object.defineProperty(navigator, 'bluetooth', {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      getAvailability: async () => true,
      requestDevice: async (options) =>
        JSON.stringify(options.filters ?? '').includes(uuid('180d'))
          ? strap.device
          : trainer.device,
      getDevices: async () => [trainer.device, strap.device],
    }),
  })

  function power(tick) {
    const { watts, target, effort, maxWatts } = trainer.controls
    if (watts !== null) return watts
    const followed = target * effort
    return followed > maxWatts ? 80 : followed + 8 * Math.sin(tick / 5)
  }

  // Four readings a second of the app's time, or as many as the browser's timers allow.
  let sent = now()
  let ticks = 0
  realInterval(() => {
    if (now() - sent < 250) return
    sent = now()
    ticks++
    const watts = Math.max(0, Math.round(power(ticks)))
    if (trainer.live()) {
      const bytes = new Uint8Array(8)
      const view = new DataView(bytes.buffer)
      view.setUint16(0, (1 << 2) | (1 << 6), true) // cadence and power
      view.setUint16(2, 3000, true) // 30 km/h
      view.setUint16(4, watts ? 176 + (ticks % 5) : 0, true) // half revolutions a minute
      view.setInt16(6, watts, true)
      data.send(bytes)
    }
    strap.controls.bpm += (95 + watts * 0.3 - strap.controls.bpm) / 120
    if (strap.live()) pulse.send([0, Math.round(strap.controls.bpm)])
  }, 10)

  // The helpers.
  const text = () => document.getElementById('root').innerText
  const wait = (ms) => new Promise((done) => realTimeout(done, ms))
  const matches = (pattern, value) => new RegExp(pattern).test(value)

  /** Calls `then` once the page's text matches. Gives up after `timeout` real ms. */
  async function waitFor(pattern, { timeout = 10000, then } = {}) {
    const end = realNow() + timeout
    while (!matches(pattern, text())) {
      if (realNow() > end) throw new Error(`Never showed: ${pattern}`)
      await wait(10)
    }
    then?.()
  }

  const stored = (prefix) => Object.keys(localStorage).filter((key) => key.startsWith(prefix))

  const openFiles = () =>
    new Promise((done, fail) => {
      const open = indexedDB.open('badDogBikes.rideFiles', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('files')
      open.onsuccess = () => done(open.result)
      open.onerror = () => fail(open.error)
    })

  const harness = (window.harness = {
    trainer: trainer.controls,
    strap: strap.controls,
    text,
    wait,
    waitFor,
    /** How many times as fast the app's time goes. Timeouts already waiting keep the old pace. */
    setSpeed(next) {
      if (!(next > 0)) throw new Error('Speed must be above 0; freeze() stops the clock.')
      setClock(next)
    },
    freeze: () => setClock(0),
    resume: () => setClock(pace),
    /** Returns at once; the clock stops when the text appears, and `frozen` turns true. */
    freezeAt(pattern, timeout = 600000) {
      harness.frozen = false
      void waitFor(pattern, {
        timeout,
        then: () => {
          setClock(0)
          harness.frozen = true
        },
      })
    },
    frozen: false,
    /** Clicks the last enabled button, radio or tab whose label or text matches, and returns that text. */
    tap(pattern) {
      const found = [
        ...document.querySelectorAll('button,[role=button],[role=radio],[role=tab],[role=switch]'),
      ].filter(
        (e) =>
          e.getAttribute('aria-disabled') !== 'true' &&
          matches(pattern, `${e.getAttribute('aria-label') ?? ''}|${e.innerText}`),
      )
      if (!found.length) return null
      found.at(-1).click()
      return found.at(-1).innerText
    },
    key(code, down = true) {
      document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }))
    },
    profile: () => JSON.parse(localStorage.getItem('badDogBikes.profile.v1')),
    /** Saved Rides, newest first. */
    rides: () =>
      stored('badDogBikes.ride.v1.')
        .map((key) => JSON.parse(localStorage.getItem(key)))
        .sort((a, b) => b.finishedAtMs - a.finishedAtMs),
    /** Saved FIT and chart files as [name, bytes]. */
    async files() {
      const db = await openFiles()
      const store = db.transaction('files').objectStore('files')
      const names = store.getAllKeys()
      const contents = store.getAll()
      return new Promise((done, fail) => {
        contents.onsuccess = () => {
          db.close()
          done(names.result.map((name, i) => [name, contents.result[i]]))
        }
        contents.onerror = () => fail(contents.error)
      })
    },
    /** Throws away what was ridden and loads the sample Rides again. */
    reseed() {
      if (localStorage.getItem(seedStorage.marker) === null)
        throw new Error('This data is not the harness’s own.')
      localStorage.setItem(seedStorage.marker, '')
      location.reload()
    },
  })

  // Before the app starts, so it never sees the browser without the sample Rides.
  const seed = window.__harnessSeed
  const ours = localStorage.getItem(seedStorage.marker) !== null
  harness.seeded = seed ? seedStorage(localStorage, seed) : 'off'
  if (harness.seeded === 'refused')
    console.error('Harness: this site already has data of its own, so no sample Rides were loaded.')
  if (harness.seeded === 'seeded')
    void openFiles().then((db) => {
      // Opened before the app's own request, so these writes come before any read of its.
      const files = db.transaction('files', 'readwrite').objectStore('files')
      // Files from Rides on the harness's earlier samples.
      if (ours) files.clear()
      for (const [name, base64] of seed.files)
        files.put(
          Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
          name,
        )
      db.close()
    })
})()
