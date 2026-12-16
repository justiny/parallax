import * as T from 'three'
import { AU, LY, LIMIT, R, V, UP, clamp, logRange, mix, range } from './common'
import { type Body, earth, planets, sol, sun, stars, stops, START, level } from './atlas'

const X = V(1, 0, 0),
  Z = V(0, 0, 1)
const BASE = 2.42
const MIN = Math.log(START - BASE),
  MAX = Math.log(LIMIT - BASE)
const quat = () => new T.Quaternion()
function turn(axis: T.Vector3, angle: number) {
  return quat().setFromAxisAngle(axis, angle)
}
function heading(h: number) {
  const tilt = logRange(h, 310, 15200)
  const pitch = mix(Math.acos(R / (R + h)) + 0.016, Math.PI / 2, tilt)
  const yaw =
    -0.228 +
    1.46 * logRange(h, 125, 1.4e4) -
    0.84 * logRange(h, 4e4, 7e5) +
    0.94 * logRange(h, 4e8, 2.7e9) -
    1.25 * logRange(h, 60 * AU, 1e4 * AU)
  const moon = logRange(h, 1.6e5, 7.8e5) * (1 - logRange(h, 1e6, 3e6))
  const solar = logRange(h, 5e7, 2e8) * (1 - logRange(h, 4e8, 2e9))
  const galaxy = logRange(h, 2e4 * LY, 1.1e5 * LY) * (1 - logRange(h, 2e5 * LY, 1e6 * LY))
  return turn(UP, yaw)
    .multiply(turn(X, -pitch + 0.064 * moon + 0.3 * solar + 0.1 * galaxy))
    .multiply(turn(UP, -0.21 * moon - 0.15 * galaxy))
}
const ease = (x: number) => x * x * (3 - 2 * x)
const approach = (v: number, target: number, k: number, dt: number) =>
  mix(v, target, 1 - Math.exp(-k * dt))
const keys = [
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'KeyQ',
  'KeyE',
  'KeyR',
  'KeyF',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]
const nearby = [...planets, ...stars]

export class Flight {
  position = V(0, R + START, 0)
  rotation = heading(START)
  private look = quat()
  private free = false
  private keys = new Set<string>()
  private velocity = V()
  terrainHeight: (x: number, z: number) => number = () => 0
  private scroll = 0
  private spin = V()
  private age = 0
  private speed = 0
  private intro = true
  get accelerating() {
    return this.keys.size > 0 || Math.abs(this.scroll) > 0.07 || this.spin.lengthSq() > 0.00004
  }
  rate = 1
  playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
  destination: number | null = null
  focus: Body | null = null
  private journey: ((dt: number) => boolean) | null = null
  get height() {
    return Math.max(START, this.position.length() - R)
  }
  get moving() {
    return this.playing || !!this.journey
  }
  get nearest() {
    let distance = this.height - BASE
    if (this.height < 32 && this.position.y > R)
      distance = this.position.y - R - this.terrainHeight(this.position.x, this.position.z)
    for (const b of nearby) distance = Math.min(distance, this.position.distanceTo(b.pos) - b.r)
    return Math.max(0.01, distance)
  }
  private cancel() {
    if (this.journey && !this.free) this.rejoin()
    this.playing = false
    this.journey = null
    this.intro = false
    this.destination = null
    this.focus = null
  }
  private resetMotion() {
    this.cancel()
    this.scroll = this.speed = 0
    this.velocity.setScalar(0)
    this.spin.setScalar(0)
    this.keys.clear()
    this.look.identity()
  }
  toggle() {
    if (this.moving) {
      this.cancel()
    } else if (this.height > LIMIT * 0.999) {
      this.visit(0)
    } else {
      if (this.free) this.rejoin()
      this.playing = true
      this.intro = false
    }
  }
  // Ease a free camera back onto the radial ascent without a position or orientation cut.
  private rejoin() {
    this.free = false
    this.look.copy(heading(this.height).invert().multiply(this.rotation))
    this.velocity.setScalar(0)
  }
  private align(dt: number) {
    const up = this.position.clone().normalize()
    const step = quat().slerp(quat().setFromUnitVectors(up, UP), 1 - Math.exp(-dt * 2.6))
    this.position.applyQuaternion(step)
    this.look.slerp(quat(), 1 - Math.exp(-dt * 2.6))
  }
  step(dir: number) {
    const i = this.destination ?? level(this.height)
    const current = stops[i].at
    const next = dir < 0 && this.destination === null && this.height > 1.2 * current ? i : i + dir
    this.visit(clamp(next, 0, stops.length - 1))
  }
  visit(i: number) {
    this.resetMotion()
    this.destination = i
    this.free = false
    const from = Math.log(this.height - BASE),
      to = Math.log(stops[i].at - BASE)
    const start = quat().copy(this.rotation)
    const path = quat().setFromUnitVectors(UP, this.position.clone().normalize())
    const duration = Math.min(14, 1.9 + Math.abs(from - to) * 0.34)
    let elapsed = 0
    this.journey = (dt) => {
      elapsed += dt * this.rate
      const t = ease(Math.min(elapsed / duration, 1))
      const h = BASE + Math.exp(mix(from, to, t))
      const steer = ease(Math.min(1, elapsed / Math.min(duration, 1.8)))
      this.position
        .copy(UP)
        .multiplyScalar(R + h)
        .applyQuaternion(quat().slerp(path, 1 - steer))
      this.rotation.copy(start).slerp(heading(h), steer)
      return t >= 1
    }
  }
  target(body: Body) {
    if (body === earth) return this.visit(2)
    this.resetMotion()
    this.free = true
    this.focus = body
    const delta = this.position.clone().sub(body.pos),
      d = delta.length()
    const distance = body.r * (body.r > LY ? 2.9 : body.name === 'Saturn' ? 6.5 : 4.1)
    const start = this.rotation.clone()
    // Sweep to the lit hemisphere while continuing to close the distance.
    const startDir = delta.clone().normalize()
    let endDir = V(0.33, 0.28, 1).normalize()
    let pole = UP
    if (body.r > LY) {
      endDir = V(0.13, 1, 0.08).normalize()
      pole = V(0, 0, -1)
    } else if (body.name !== sun.name && planets.some((p) => p.name === body.name)) {
      const light = sol.clone().sub(body.pos).normalize()
      endDir = V(light.x, 0, light.z).normalize().applyAxisAngle(UP, 0.86)
      endDir.y = body.name === 'Saturn' ? 0.34 : 0.18
      endDir.normalize()
    }
    const bend = quat().setFromUnitVectors(startDir, endDir)
    const startUp = UP.clone().applyQuaternion(start)
    const finishView = quat().setFromRotationMatrix(new T.Matrix4().lookAt(endDir, V(), pole))
    const startView = quat().setFromRotationMatrix(new T.Matrix4().lookAt(startDir, V(), startUp))
    const roll = finishView
      .clone()
      .premultiply(bend.clone().invert())
      .premultiply(startView.clone().invert())
    let elapsed = 0
    const duration = clamp(2.3 + Math.abs(Math.log(d / distance)) * 0.33, 2.5, 7.5)
    this.journey = (dt) => {
      elapsed += dt * this.rate
      const t = ease(Math.min(1, elapsed / duration))
      const turn = quat().slerp(bend, t)
      const offset = delta
        .clone()
        .setLength(d * Math.pow(distance / d, t))
        .applyQuaternion(turn)
      this.position.copy(body.pos).add(offset)
      const view = turn.multiply(startView).multiply(quat().slerp(roll, t))
      this.rotation.copy(start).slerp(view, ease(Math.min(1, elapsed / Math.min(duration, 1.7))))
      return t >= 1
    }
  }
  private steer() {
    this.cancel()
    this.free = true
    this.speed = 0
  }
  drag(x: number, y: number) {
    this.steer()
    this.spin.x += y * 0.0034
    this.spin.y += x * 0.0034
  }
  wheel(pixels: number) {
    this.cancel()
    this.speed = 0
    if (Math.sign(pixels) !== Math.sign(this.scroll)) this.scroll = 0
    this.scroll = clamp(this.scroll + pixels * 0.006, -4, 4)
  }
  key(code: string, down: boolean) {
    if (!keys.includes(code)) return
    if (down) {
      if (code === 'KeyW' || code === 'KeyS') this.cancel()
      else this.steer()
      this.keys.add(code)
    } else this.keys.delete(code)
  }
  blur() {
    this.keys.clear()
  }
  private axis(a: string, b: string) {
    return Number(this.keys.has(a)) - Number(this.keys.has(b))
  }
  update(dt: number) {
    if (this.journey) {
      if (this.journey(dt)) {
        this.journey = null
        this.destination = null
      }
      return
    }
    this.age += dt
    const fraction = 1 - Math.exp(-dt * 8)
    const wheel = this.scroll * fraction
    this.scroll -= wheel
    const thrust = this.axis('KeyW', 'KeyS')
    if (!this.free) {
      const cruise = this.intro ? mix(0.024, 0.47, range(this.age, 11, 22)) : 0.52
      const nearestFactor = Math.min(1, this.nearest / (this.height - BASE))
      this.speed = approach(this.speed, (this.playing ? cruise : thrust * 1.95) * nearestFactor, 5.4, dt)
      const u = Math.log(this.height - BASE)
      const s = clamp(u + (this.speed * dt + wheel * nearestFactor) * this.rate, MIN, MAX)
      if (s === MAX) {
        this.playing = false
        this.speed = 0
      }
      const h = BASE + Math.exp(s)
      this.position.setLength(R + h)
      this.align(dt)
      this.rotation.copy(heading(h)).multiply(this.look)
    } else {
      const a = 1 - Math.exp(-dt * 16)
      this.rotation
        .multiply(turn(UP, this.spin.y * a + this.axis('ArrowLeft', 'ArrowRight') * dt))
        .multiply(turn(X, this.spin.x * a + this.axis('ArrowUp', 'ArrowDown') * dt))
        .multiply(turn(Z, this.axis('KeyQ', 'KeyE') * dt))
        .normalize()
      this.spin.multiplyScalar(1 - a)
      const direction = V(this.axis('KeyD', 'KeyA'), this.axis('KeyR', 'KeyF'), -thrust)
      this.velocity.lerp(direction, 1 - Math.exp(-dt * 5.4))
      const travel = this.velocity
        .clone()
        .multiplyScalar(1.6 * dt)
        .addScaledVector(Z, -wheel)
        .multiplyScalar(this.rate)
        .applyQuaternion(this.rotation)
      // Subdivide thrust so a single input cannot tunnel through a close body.
      const steps = Math.max(1, Math.ceil(travel.length() / 0.08))
      for (let i = 0; i < steps; i++) {
        this.position.addScaledVector(travel, this.nearest / steps)
        const p = this.position
        if (p.y > R - 1 && p.y < R + 5.2) p.y = Math.max(p.y, R + 0.082 + this.terrainHeight(p.x, p.z))
      }
      this.position.clampLength(R + START, R + LIMIT)
    }
  }
}
