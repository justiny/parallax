import { range } from './common'
import { hole } from './hole'

const el = (id: string) => document.getElementById(id)!
const modes = ['Drift + suit', 'Glass + suit', 'Suit only', 'Drift only', 'Glass only', 'Silence']
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// Schedule ahead on the audio clock so a slow WebGL frame cannot detune the score.
function synth(ctx: AudioContext) {
  const gain = (output: AudioNode, level = 0) => {
    const g = ctx.createGain()
    g.gain.value = level
    g.connect(output)
    return g
  }
  const master = gain(ctx.destination)
  const drift = gain(master),
    glass = gain(master),
    suit = gain(master)
  function note(
    bus: AudioNode,
    start: number,
    freq: number,
    amp: number,
    attack: number,
    tail: number,
    pan = 0,
    end = freq
  ) {
    const o = ctx.createOscillator(),
      p = ctx.createStereoPanner(),
      env = gain(p)
    p.pan.value = pan
    p.connect(bus)
    o.connect(env)
    o.frequency.setValueAtTime(freq, start)
    o.frequency.exponentialRampToValueAtTime(end, start + attack + tail)
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(amp, start + attack)
    env.gain.exponentialRampToValueAtTime(0.00001, start + attack + tail)
    o.start(start)
    o.stop(start + attack + tail + 0.02)
  }
  function hum(bus: AudioNode, f: number, level: number) {
    const o = ctx.createOscillator()
    o.frequency.value = f
    o.connect(gain(bus, level))
    o.start()
    return o
  }
  // Recirculating air, with a second resonant band for the inhale and exhale.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const air = ctx.createBufferSource()
  air.buffer = noise
  air.loop = true
  function band(f: number, q: number, level: number) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = f
    filter.Q.value = q
    air.connect(filter)
    if (level) filter.connect(gain(suit, level))
    return filter
  }
  band(290, 0.75, 0.065)
  const breath = band(820, 1.4, 0)
  const lungs = gain(suit)
  breath.connect(lungs)
  air.start()
  hum(suit, 106, 0.012)
  hum(suit, 107.1, 0.008)
  const direction = ctx.createStereoPanner()
  direction.connect(suit)
  const telemetry = gain(direction)
  const carrier = hum(telemetry, 85, 0.065)
  const harmonic = hum(telemetry, 170, 0.023)
  let proximity = 0,
    mode = 5,
    volume = 0.6,
    silent = false
  const ease = (param: AudioParam, value: number, t = 0.35) =>
    param.setTargetAtTime(value, ctx.currentTime, t)
  function mix(next: number, level: number) {
    mode = next
    volume = level
    ease(drift.gain, mode === 0 || mode === 3 ? 1 : 0)
    ease(glass.gain, mode === 1 || mode === 4 ? 1 : 0)
    ease(suit.gain, mode <= 2 ? 1 : 0)
    ease(master.gain, mode === 5 || silent ? 0 : volume, 0.065)
  }
  let chord = 0,
    step = 0
  let beat = ctx.currentTime + 0.05,
    inhale = beat,
    pad = beat,
    bell = beat
  const progression = [
    [38, 45, 52, 57, 60],
    [34, 41, 48, 53, 57],
    [41, 48, 55, 57, 60],
    [36, 43, 50, 52, 55],
  ]
  function schedule() {
    const now = ctx.currentTime
    if (ctx.state === 'suspended') return
    if (beat < now) beat = now + 0.01
    if (inhale < now) inhale = now + 0.01
    if (pad < now) pad = now + 0.01
    if (bell < now) bell = now + 0.01
    const ahead = now + 0.6
    if (beat < ahead) {
      note(suit, beat, 92, 0.078 + proximity * 0.044, 0.024, 0.24, 0, 46)
      note(suit, beat + 0.18, 110, 0.05, 0.017, 0.16, 0, 64)
      beat += 60 / (59 + proximity * 28)
    }
    if (inhale < ahead) {
      const cycle = 5.6 - proximity * 1.9
      const a = lungs.gain
      a.setValueAtTime(0, inhale)
      for (const [x, y] of [
        [0.21, 0.1],
        [0.38, 0.005],
        [0.56, 0.135],
        [0.92, 0],
      ])
        a.linearRampToValueAtTime(y, inhale + x * cycle)
      breath.frequency.setValueAtTime(1060, inhale)
      breath.frequency.linearRampToValueAtTime(490, inhale + cycle * 0.7)
      inhale += cycle
    }
    if (pad < ahead) {
      const notes = progression[chord++ % 4]
      notes.forEach((n, i) => {
        const f = hz(n)
        const start = pad + i * 0.29
        note(drift, start, f, 0.093 / (1 + i * 0.35), 1.9, 13, i % 2 ? 0.52 : -0.4)
        note(drift, start, f * 1.003, 0.05 / (1 + i * 0.35), 2.6, 11, i % 2 ? -0.65 : 0.57)
      })
      note(glass, pad, hz(notes[0]), 0.087, 1.3, 12)
      pad += 8
    }
    if (bell < ahead) {
      const n = step++ % 8
      const f = hz(progression[(chord - 1) % 4][[1, 3, 4, 2, 3, 4, 2, 1][n]] + 12)
      const side = 0.64 * Math.sin(step * 2.4)
      note(glass, bell, f, 0.072, 0.019, 4.8, side)
      note(glass, bell, f * 2.013, 0.017, 0.012, 2, -side)
      note(glass, bell + 0.48, f, 0.022, 0.07, 3, -side)
      if (n === 2 || n === 6) note(drift, bell, f, 0.035, 0.32, 7, side)
      bell += 1
    }
  }
  schedule()
  window.setInterval(schedule, 125)
  return {
    mix,
    update() {
      const fade = hole.alpha
      proximity = fade * (1 - range(Math.log(hole.r), 0, Math.log(68)))
      const quiet = hole.active && hole.ended
      if (quiet !== silent) {
        silent = quiet
        mix(mode, volume)
      }
      // Track a feature at the inner edge using the shader's accelerated Keplerian phase.
      const phase = hole.az - (hole.time * 0.58) / Math.sqrt(2 * 3 ** 3)
      const shift = Math.sqrt(1 - 0.5) / (1 - 0.5 * Math.cos(hole.lat) * Math.sin(phase))
      const pitch = 80 + proximity * 88 * shift
      ease(carrier.frequency, pitch)
      ease(harmonic.frequency, pitch * (2.008 + 0.03 * proximity))
      ease(direction.pan, 0.8 * Math.sin(phase + hole.yaw))
      ease(telemetry.gain, proximity * range(hole.r, 0.06, 0.5))
    },
  }
}

export function audio() {
  let ctx: AudioContext | undefined, engine: ReturnType<typeof synth> | undefined
  const intro = el('intro-sound') as HTMLSelectElement
  const live = el('live-sound') as HTMLSelectElement
  const level = el('volume') as HTMLInputElement
  const panel = el('mix')
  const buttons = [el('audio'), el('helmet')]
  for (const select of [intro, live]) {
    modes.forEach((name, i) => select.add(new Option(name, String(i))))
    select.onchange = () => apply(select.selectedIndex)
  }
  function apply(index: number) {
    intro.selectedIndex = live.selectedIndex = index
    if (index !== 5) {
      ctx ??= new AudioContext()
      void ctx.resume()
      engine ??= synth(ctx)
    }
    engine?.mix(index, Number(level.value))
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(index !== 5 && Number(level.value) > 0))
      b.title = 'Sound and graphics · ' + modes[index]
    }
  }
  level.oninput = () => apply(live.selectedIndex)
  // Browsers require a user gesture for audio, even when the flight starts automatically.
  function startSound() {
    if (!engine) apply(live.selectedIndex)
  }
  for (const id of ['space', 'play', 'black-hole', 'shortcut', 'scale', 'prev', 'next'])
    el(id).addEventListener('click', startSound)
  window.addEventListener('keydown', (event) => {
    if (event.target === document.body && ['Space', 'KeyW', 'KeyS'].includes(event.code)) startSound()
  })
  for (const b of buttons)
    b.onclick = () => {
      panel.hidden = !panel.hidden
      if (!panel.hidden) apply(live.selectedIndex)
    }
  document.addEventListener('pointerdown', (e) => {
    if (!(e.target as Element).closest('#audio,#helmet,#mix')) panel.hidden = true
  })
  panel.onkeydown = (e) => {
    if (e.key === 'Escape') {
      panel.hidden = true
      e.stopPropagation()
    }
  }
  return () => engine?.update()
}
