import { galaxies } from './atlas'
import { hole, lens } from './hole'
import * as T from 'three'
import { turbulence } from './common'
import type { Flight } from './flight'
import { makeEarth } from './earth'
import { deepSpace } from './deepspace'
import { solar } from './solar'

export function startScene(canvas: HTMLCanvasElement, flight: Flight, input: (dt: number) => void) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const software = !!info && /swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(56, 1, 0.008, 1e5)
  const noise = turbulence()
  const drawHole = lens(noise)
  const terrain = makeEarth(scene, noise, software, flight)
  const cosmos = deepSpace(scene)
  const planets = solar(scene, flight)
  let resolution = software ? 0.84 : 1
  const core = galaxies[0].pos
  const eye = new T.Vector3(),
    up = new T.Vector3(),
    turn = new T.Quaternion(),
    view = new T.Matrix4()
  let lensMode = false
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = Math.min(98, Math.max(56, (2 * Math.atan(0.415 / camera.aspect) * 180) / Math.PI))
    camera.updateProjectionMatrix()
    const budget = Math.sqrt(
      (software ? 1380000 : lensMode ? 1250000 : 2700000) / (innerWidth * innerHeight)
    )
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, budget) * resolution)
    renderer.setSize(innerWidth, innerHeight, false)
  }
  window.addEventListener('resize', resize)
  resize()
  let lastInput = -Infinity
  for (const event of ['pointerdown', 'keydown', 'wheel', 'pointermove']) {
    window.addEventListener(
      event,
      (e) => {
        if (e instanceof PointerEvent && !e.buttons) return
        lastInput = performance.now()
      },
      { passive: true }
    )
  }
  let last = 0,
    time = 0,
    average = 0.02,
    samples = 0
  function frame(now: number) {
    const elapsed = (now - last) / 1000
    const dt = last ? Math.min(software ? 0.35 : 0.16, elapsed) : 0
    time += dt
    last = now
    input(dt)
    if (lensMode !== hole.alpha > 0) {
      lensMode = hole.alpha > 0
      resize()
    }
    camera.quaternion.copy(flight.rotation)
    const pixels = 0.5 * innerHeight * camera.projectionMatrix.elements[5]
    average = average * 0.9 + dt * 0.1
    if (software && hole.alpha === 0) {
      const direct =
        performance.now() - lastInput < 850 || flight.destination !== null || flight.accelerating
      const target = direct ? 0.43 : !flight.moving ? 1 : flight.height < 45 ? 0.9 : 0.8
      if (resolution !== target) {
        resolution = target
        resize()
      }
    } else if (!software && ++samples >= 36) {
      const before = resolution
      if (average > 0.043) resolution = Math.max(lensMode ? 0.38 : 0.6, resolution - 0.13)
      if (average < 0.021) resolution = Math.min(1, resolution + 0.08)
      if (before !== resolution) resize()
      samples = 0
    }
    if (hole.alpha > 0 && software) {
      const target = Math.min(
        0.7,
        Math.sqrt(
          (hole.guided || hole.auto || hole.plunging || performance.now() - lastInput < 700
            ? 36000
            : 150000) /
            (innerWidth * innerHeight)
        )
      )
      if (resolution !== target) {
        resolution = target
        resize()
      }
    }
    if (hole.alpha < 1) {
      terrain(flight.position, time)
      eye.copy(flight.position)
      if (hole.zoom > 0) {
        up.set(0, 1, 0).applyQuaternion(flight.rotation)
        turn.setFromRotationMatrix(view.lookAt(eye, core, up))
        camera.quaternion.slerp(turn, Math.min(1, hole.zoom * 2))
        eye.lerp(core, 1 - Math.exp(-5 * hole.zoom))
      }
      cosmos(eye, pixels * renderer.getPixelRatio())
      planets(camera, pixels)
      renderer.render(scene, camera)
    }
    if (hole.alpha > 0) drawHole(renderer)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
