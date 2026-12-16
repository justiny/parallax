import * as T from 'three'
import { addSky, clamp, map, quadVert, shader, V, UP, range } from './common'
import frag from './hole.glsl?raw'

const el = (id: string) => document.getElementById(id)!
const keys = new Set<string>()
export const hole = {
  active: false,
  alpha: 0,
  r: 65,
  az: 0,
  lat: 0,
  yaw: 0,
  pitch: 0,
  fall: 0,
  plunging: false,
  auto: true,
  look: false,
  velocity: 0,
  time: 0,
  get inside() {
    return this.r <= 1
  },
  get ended() {
    return this.r <= 0.055
  },
  reset() {
    Object.assign(this, {
      r: 65,
      az: 0,
      lat: Math.atan(0.065),
      yaw: 0,
      pitch: 0,
      fall: 0,
      plunging: false,
      auto: true,
      look: false,
      velocity: 0,
    })
    keys.clear()
    el('look').setAttribute('aria-pressed', 'false')
  },
  enter() {
    if (el('audio').getAttribute('aria-pressed') === 'true') el('audio').click()
    this.reset()
    this.active = true
    document.body.classList.remove('clean')
    document.body.classList.add('at-hole')
    el('encounter').hidden = false
    this.update(0)
    el('leave').focus({ preventScroll: true })
  },
  leave() {
    if (this.inside && !this.ended) return
    this.active = false
    keys.clear()
    document.body.classList.remove('at-hole', 'clean')
    el('encounter').hidden = true
    el('black-hole').focus({ preventScroll: true })
  },
  stop() {
    if (this.inside) return
    this.plunging = this.auto = false
    this.velocity = 0
  },
  wheel(delta: number) {
    if (this.inside) return
    if (this.auto || this.plunging) this.stop()
    this.velocity = clamp(this.velocity + delta * 0.004, -2.5, 2.5)
  },
  drag(x: number, y: number, shift = false) {
    if (this.look || shift || this.inside) {
      this.yaw -= x * 0.005
      this.pitch = clamp(this.pitch + y * 0.005, -1.55, 1.55)
    } else {
      this.az -= x * 0.005
      this.lat = clamp(this.lat + y * 0.004, -1.55, 1.55)
    }
  },
  update(dt: number) {
    this.alpha = clamp(this.alpha + (this.active ? 1 : -1) * dt * 1.35, 0, 1)
    if (!this.active) return
    this.time += dt
    const down = (code: string) => Number(keys.has(code))
    const drive = down('KeyW') - down('KeyS')
    this.drag((down('KeyD') - down('KeyA')) * dt * 150, (down('KeyR') - down('KeyF')) * dt * 140)
    this.yaw += dt * (down('ArrowRight') - down('ArrowLeft'))
    this.pitch = clamp(this.pitch + dt * (down('ArrowUp') - down('ArrowDown')), -1.55, 1.55)
    if (this.ended) document.body.classList.remove('clean')
    if (this.inside || this.plunging) {
      // Ease into the freely falling frame before crossing. Integrate
      // d(r^1.5)/d proper time = -1.5 in units of Rs/c.
      this.fall = Math.min(1, this.fall + dt * 0.67)
      if (this.fall === 1) {
        const pace = 1 + Math.max(0, this.r - 1) ** 1.6 * 9
        this.r = Math.max(0.055, Math.pow(Math.max(0, this.r ** 1.5 - (1.5 * dt * pace) / 42.35), 2 / 3))
      }
    } else {
      this.fall = Math.max(0, this.fall - dt * 0.8)
      if (this.auto) {
        this.r = 14 + (this.r - 14) * Math.exp(-dt * 0.74)
        if (Math.abs(this.r - 14) < 0.015) {
          this.auto = false
          this.r = 14
        }
      } else {
        this.velocity += (drive * 1.2 - this.velocity) * (1 - Math.exp(-dt * 5))
        this.r = clamp(1 + (this.r - 1) * Math.exp(-dt * this.velocity), 1.001, 350)
        if (this.r <= 1.001 && drive > 0) this.plunging = true
      }
    }
    const set = (id: string, text: string) => {
      if (el(id).textContent !== text) el(id).textContent = text
    }
    set('distance', this.r.toFixed(this.r < 2 ? 3 : 2))
    set(
      'phase',
      this.ended
        ? 'End of flight'
        : this.inside
          ? 'Inside the horizon'
          : this.plunging
            ? 'Free fall'
            : this.auto
              ? 'Approach'
              : this.r < 1.5
                ? 'Inside photon sphere'
                : this.r < 3
                  ? 'Inside stable orbit'
                  : 'From center'
    )
    set('fall', this.plunging || this.auto ? 'Hover' : 'Free fall')
    set('leave', this.ended ? 'Exit flight' : 'Journey')
    set(
      'tips',
      this.look
        ? 'Drag to look · Scroll to fly · Horizon at 1 Rₛ'
        : 'Drag to orbit · Scroll to fly · Horizon at 1 Rₛ'
    )
    el('leave').hidden = this.inside && !this.ended
    el('thrust').hidden = this.inside
    el('identity').hidden = this.ended
    el('radius').hidden = this.ended
    el('again').hidden = !this.ended
    el('optics').hidden = this.ended
    el('look').hidden = this.inside
    el('tips').hidden = this.inside
    el('finish').hidden = !this.ended
  },
}
export function bindHole() {
  el('black-hole').onclick = () => hole.enter()
  el('shortcut').onclick = () => {
    ;(el('intro') as HTMLDialogElement).close()
    hole.enter()
  }
  el('leave').onclick = () => hole.leave()
  el('again').onclick = () => hole.reset()
  el('look').onclick = () => {
    hole.look = !hole.look
    if (!hole.look) hole.yaw = hole.pitch = 0
    el('look').setAttribute('aria-pressed', String(hole.look))
  }
  el('fall').onclick = () => {
    if (hole.inside) return
    if (hole.auto || hole.plunging) hole.stop()
    else {
      hole.velocity = 0
      hole.plunging = true
    }
  }
  for (const [id, key] of [
    ['near', 'KeyW'],
    ['far', 'KeyS'],
  ]) {
    const b = el(id)
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      hole.stop()
      hole.wheel(key === 'KeyW' ? 160 : -160)
      keys.add(key)
    }
    b.onlostpointercapture = () => keys.delete(key)
    b.onclick = (e) => {
      if (!e.detail) hole.wheel(key === 'KeyW' ? 260 : -260)
    }
  }
  window.addEventListener('blur', () => keys.clear())
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('keydown', (e) => {
    if (!hole.active || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.target instanceof HTMLInputElement && e.code.startsWith('Arrow')) return
    if (e.code === 'Escape') return hole.leave()
    if (e.code === 'KeyH' && !e.repeat) document.body.classList.toggle('clean')
    if (e.code === 'Space') {
      e.preventDefault()
      if (!e.repeat) hole.stop()
    }
    if (!e.repeat && (e.code === 'KeyW' || e.code === 'KeyS')) hole.stop()
    keys.add(e.code)
  })
}

export function lens(noise: T.Texture) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(56, 1, 0.01, 100)
  const u = {
    gas: { value: noise },
    panorama: { value: map('2k_stars_milky_way') },
    clockTime: { value: 0 },
    boost: { value: 1 },
    radius: { value: 0 },
    fall: { value: 0 },
    opacity: { value: 0 },
    pixel: { value: 0 },
    radial: { value: V() },
    rightAxis: { value: V() },
    vertical: { value: V() },
    gaze: { value: V() },
  }
  addSky(scene, shader(u, quadVert, frag), 0)
  const slider = el('beaming') as HTMLInputElement
  slider.oninput = () => {
    el('strength').textContent = Number(slider.value).toFixed(2) + '×'
  }
  return (renderer: T.WebGLRenderer) => {
    const { az, lat, yaw, pitch } = hole
    camera.aspect = innerWidth / innerHeight
    // Pan along the critical cone as it expands beyond the viewport.
    const r = hole.r,
      speed = range(hole.fall, 0, 1) / Math.sqrt(r)
    const mu = ((1.5 - r) * Math.sqrt(r + 3)) / r ** 1.5
    const m = 6.75 / (r * r)
    const apparent =
      hole.fall === 1 && r < 1.5
        ? ((1 - m) * (1 + speed * mu)) / ((mu + speed) * (1 + m * speed * speed))
        : (mu - speed) / (1 - speed * mu)
    const angle = Math.acos(clamp(-apparent, -1, 1))
    const pan = (1 - range(r, 4, 10)) * Math.max(0, angle - 0.13 + 0.13 * range(angle, 2.3, 3))
    camera.fov = Math.max(
      42 + 48 * (1 - range(r, 1.5, 8)),
      (Math.atan(0.32 / camera.aspect) * 360) / Math.PI
    )
    camera.updateProjectionMatrix()
    u.pixel.value = 2 / (renderer.domElement.height * camera.projectionMatrix.elements[5])
    const radial = u.radial.value.set(
      Math.sin(az) * Math.cos(lat),
      Math.sin(lat),
      Math.cos(az) * Math.cos(lat)
    )
    const right = u.rightAxis.value.crossVectors(UP, radial).normalize().applyAxisAngle(radial, -0.085)
    const up = u.vertical.value.crossVectors(radial, right)
    right.applyAxisAngle(up, -yaw - pan)
    const forward = u.gaze.value.crossVectors(up, right).applyAxisAngle(right, pitch)
    up.crossVectors(right, forward)
    u.clockTime.value = hole.time * 0.58
    u.radius.value = hole.r
    u.fall.value = range(hole.fall, 0, 1)
    u.boost.value = Number(slider.value)
    u.opacity.value = range(hole.alpha, 0, 1)
    renderer.autoClear = hole.alpha === 1
    renderer.render(scene, camera)
    renderer.autoClear = true
  }
}
