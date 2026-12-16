import { hole, bindHole } from './hole'
import { AU, LIMIT, LY, clamp } from './common'
import { Flight } from './flight'
import { level, stops } from './atlas'

const $ = (id: string) => document.getElementById(id)!
const title = (element: HTMLElement, s: string) => {
  element.title = s
  element.setAttribute('aria-label', s)
}
const speedPresets = [0.25, 0.5, 1, 2, 4]
const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
function measure(distance: number) {
  distance = Math.max(0.001, distance)
  const units: [number, string][] = [
    [1e9 * LY, 'Gly'],
    [1e6 * LY, 'Mly'],
    [1e3 * LY, 'kly'],
    [LY, 'ly'],
    [AU, 'AU'],
    [1e6, 'M km'],
    [1, 'km'],
    [0.001, 'm'],
  ]
  const [size, unit] = units.find(([s]) => distance >= s && (s !== 1 || distance >= 10))!
  const n = distance / size
  return [n >= 100 || unit === 'm' ? num.format(n) : n.toFixed(n >= 10 ? 1 : 2), unit]
}

// Optional soft, slowly beating chords. Audio is created only after an explicit click.
function audio() {
  let ctx: AudioContext, volume: GainNode
  let enabled = false
  $('audio').onclick = () => {
    if (!ctx) {
      ctx = new AudioContext()
      volume = ctx.createGain()
      volume.gain.value = 0
      volume.connect(ctx.destination)
      ;[73.42, 110, 146.83, 147.12, 220.1, 277.18, 329.63, 440.5].forEach((freq, i) => {
        const tone = ctx.createOscillator(),
          gain = ctx.createGain()
        tone.frequency.value = freq
        gain.gain.value = 0.063 / (1 + i * 0.48)
        const slow = ctx.createOscillator(),
          depth = ctx.createGain()
        slow.frequency.value = 0.022 + i * 0.0037
        depth.gain.value = gain.gain.value * 0.87
        slow.connect(depth).connect(gain.gain)
        slow.start()
        tone.connect(gain).connect(volume)
        tone.start()
      })
    }
    void ctx.resume()
    enabled = !enabled
    volume.gain.setTargetAtTime(enabled ? 0.74 : 0, ctx.currentTime, enabled ? 0.9 : 0.19)
    $('audio').setAttribute('aria-pressed', String(enabled))
    title($('audio'), enabled ? 'Mute sound' : 'Enable sound')
  }
}
export function controls(f: Flight, canvas: HTMLCanvasElement) {
  bindHole()
  const buttons = stops.map(({ name }, i) => {
    const button = document.createElement('button')
    const label = document.createElement('span')
    label.textContent = name
    button.append(label)
    button.setAttribute('aria-label', 'Fly to ' + name)
    button.onclick = () => f.visit(i)
    $('scale').append(button)
    return button
  })
  const guide = $('guide') as HTMLDialogElement
  const intro = $('intro') as HTMLDialogElement
  intro.showModal()
  $('enter').onclick = () => intro.close()
  $('about').onclick = () => {
    guide.close()
    $('enter').firstChild!.textContent = 'Back to flight '
    intro.showModal()
    intro.scrollTop = 0
    intro.querySelector('.intro-copy')!.scrollTop = 0
    intro.querySelector('blockquote')!.scrollTop = 0
  }
  function help() {
    f.blur()
    guide.showModal()
  }
  $('play').onclick = () => f.toggle()
  $('prev').onclick = () => f.step(-1)
  $('next').onclick = () => f.step(1)
  $('help').onclick = help
  $('close').onclick = () => guide.close()
  $('home').onclick = () => {
    guide.close()
    f.visit(0)
  }
  guide.onclick = (e) => {
    const r = guide.getBoundingClientRect()
    if (
      e.target === guide &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    )
      guide.close()
  }
  const speeds = $('speeds')
  function speedMenu(show: boolean) {
    speeds.hidden = !show
    $('rate').setAttribute('aria-expanded', String(show))
  }
  $('rate').onclick = () => speedMenu(!!speeds.hidden)
  for (const rate of speedPresets) {
    const button = document.createElement('button')
    button.textContent = rate + '×'
    button.setAttribute('aria-pressed', String(rate === f.rate))
    button.onclick = () => {
      f.rate = rate
      $('rateText').textContent = rate + '×'
      for (const b of speeds.children) b.setAttribute('aria-pressed', String(b === button))
      speedMenu(false)
    }
    speeds.append(button)
  }
  document.addEventListener('pointerdown', (e) => {
    if (!(e.target as Element).closest('#rate,#speeds')) speedMenu(false)
  })
  audio()
  $('full').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (document.fullscreenEnabled)
      await document.documentElement
        .requestFullscreen()
        .catch(() => document.body.classList.add('clean'))
    else document.body.classList.toggle('clean')
  }
  if (!document.fullscreenEnabled) title($('full'), 'Hide controls')
  document.addEventListener('fullscreenchange', () => {
    title($('full'), document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen')
    $('full')
      .querySelector('path')!
      .setAttribute(
        'd',
        document.fullscreenElement
          ? 'M4 9H9V4M15 4v5h5M20 15h-5v5M9 20v-5H4'
          : 'M4 9V4H9M15 4h5v5M20 15v5h-5M9 20H4v-5'
      )
  })
  const pointers = new Map<number, [number, number]>()
  function span() {
    if (pointers.size !== 2) return 0
    const [a, b] = pointers.values()
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  let moved = 0
  canvas.onpointerdown = (e) => {
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    canvas.setPointerCapture(e.pointerId)
    moved = 0
  }
  canvas.onpointermove = (e) => {
    const old = pointers.get(e.pointerId)
    if (!old) return
    const oldSpan = span()
    const dx = e.clientX - old[0],
      dy = e.clientY - old[1]
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    moved += Math.abs(dx) + Math.abs(dy)
    if (hole.active) {
      if (oldSpan) hole.wheel((oldSpan - span()) * 4)
      else hole.drag(dx, dy, e.shiftKey)
      return
    }
    if (oldSpan) f.wheel((oldSpan - span()) * 4)
    else if (moved > 2) f.drag(dx, dy)
  }
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId)
    if (moved < 4) document.body.classList.remove('clean')
  }
  canvas.onlostpointercapture = (e) => pointers.delete(e.pointerId)
  canvas.onwheel = (e) => {
    e.preventDefault()
    if (hole.active) return hole.wheel(e.deltaY * (e.deltaMode === 1 ? 22 : 1))
    f.wheel(clamp(e.deltaY * (e.deltaMode === 1 ? 22 : e.deltaMode === 2 ? 300 : 1), -420, 420))
  }
  window.addEventListener('keydown', (e) => {
    if (hole.active || e.altKey || e.metaKey || e.ctrlKey || guide.open || intro.open) return
    if (
      e.code === 'Space' &&
      e.target instanceof HTMLButtonElement &&
      e.target.matches(':focus-visible') &&
      e.target.closest('#speeds')
    )
      return
    if (['Space', 'Home', 'End', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code))
      e.preventDefault()
    if (e.repeat) return
    switch (e.code) {
      case 'Home':
        f.visit(0)
        break
      case 'End':
        f.visit(stops.length - 1)
        break
      case 'Space':
        f.toggle()
        break
      case 'KeyH':
        document.body.classList.toggle('clean')
        break
      case 'Escape':
        speedMenu(false)
        document.body.classList.remove('clean')
        break
      case 'Slash':
        help()
        break
      default:
        f.key(e.code, true)
    }
  })
  window.onkeyup = (e) => f.key(e.code, false)
  window.onblur = () => f.blur()
  let wasPlaying: boolean | undefined,
    last = -1,
    lastTarget: number | null = null
  return (dt: number) => {
    hole.update(dt)
    if (hole.active) {
      f.blur()
      return
    }
    if (!guide.open && !intro.open) f.update(dt)
    if (f.moving !== wasPlaying) {
      title($('play'), f.moving ? 'Pause flight' : 'Play ascent')
      $('playIcon').setAttribute(
        'd',
        f.moving
          ? 'M6 5h4v14H6zM14 5h4v14h-4z'
          : 'M6.5 3.8Q6.5 2.5 7.7 3.2L21 11.2Q22 12 21 12.8L7.7 20.8Q6.5 21.5 6.5 20.2Z'
      )
      wasPlaying = f.moving
    }
    const h = f.height
    const current = level(h)
    if (current !== last || f.destination !== lastTarget) {
      last = current
      lastTarget = f.destination
      buttons.forEach((button, i) => {
        if (i === current) button.setAttribute('aria-current', 'step')
        else button.removeAttribute('aria-current')
        button.toggleAttribute('data-to', f.destination === i)
      })
    }
    const surface = buttons[0].firstElementChild!
    const scale = h >= 10 && h < 100 ? 'Atmosphere' : stops[0].name
    if (surface.textContent !== scale) surface.textContent = scale
    const body = f.focus
    const [value, unit] = measure(body ? f.position.distanceTo(body.pos) - body.r : h)
    const caption = body ? body.name : h < 1e5 ? 'Altitude' : 'From Earth'
    if ($('amount').textContent !== value) $('amount').textContent = value
    if ($('unit').textContent !== unit) $('unit').textContent = unit
    if ($('measure').textContent !== caption) $('measure').textContent = caption
    ;($('next') as HTMLButtonElement).disabled = h >= 0.99999 * LIMIT
  }
}
