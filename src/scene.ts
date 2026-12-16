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
  const gl = renderer.getContext() as WebGL2RenderingContext
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const software = !!info && /swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(56, 1, 0.008, 1e5)
  const noise = turbulence()
  const drawHole = lens(noise)
  const terrain = makeEarth(scene, noise, software, flight)
  const cosmos = deepSpace(scene)
  const planets = solar(scene, flight)
  const graphics = document.querySelector<HTMLSelectElement>('#graphics')!
  // Don't carry a costly lens frame's resolution penalty into the rest of the journey.
  const scales = { flight: 1, lens: 1 }
  let mode: keyof typeof scales = 'flight'
  let high = false
  const core = galaxies[0].pos
  const eye = new T.Vector3(),
    up = new T.Vector3(),
    turn = new T.Quaternion(),
    view = new T.Matrix4()

  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = Math.min(98, Math.max(56, (2 * Math.atan(0.415 / camera.aspect) * 180) / Math.PI))
    camera.updateProjectionMatrix()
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
  function updateSize(dt: number, now: number) {
    const nextMode = hole.alpha > 0 ? 'lens' : 'flight'
    const detail = graphics.value === 'high'
    if (mode !== nextMode || high !== detail) {
      mode = nextMode
      high = detail
      samples = 0
      average = 0.02
    }
    const area = innerWidth * innerHeight
    const ratio = (budget: number) => Math.min(devicePixelRatio, 2, Math.sqrt(budget / area))
    let target: number
    if (software) {
      // Keep the input loop responsive on CPU renderers. Apply the pixel
      // budget once, even when the viewport already exceeds the budget.
      const direct = now - lastInput < 800
      if (mode === 'lens') {
        const moving = direct || hole.guided || hole.auto || hole.plunging
        const budget = high ? (moving ? 145_000 : 380_000) : moving ? 58_000 : 180_000
        target = ratio(budget)
      } else {
        const moving = direct || flight.destination !== null || flight.accelerating
        target = high
          ? ratio(1_600_000)
          : ratio(1_600_000) * (moving ? 0.52 : !flight.moving ? 1 : flight.height < 45 ? 0.94 : 0.84)
      }
    } else if (high) {
      target = ratio(5_760_000)
    } else {
      // Reduce resolution only after sustained slow frames. Recover it as
      // soon as the device has headroom, preserving fine lines on fast GPUs.
      average = average * 0.9 + dt * 0.1
      if (++samples >= 24) {
        if (average > 0.042) scales[mode] = Math.max(0.55, scales[mode] - 0.1)
        if (average < 0.026) scales[mode] = Math.min(1, scales[mode] + 0.08)
        samples = 0
      }
      target = ratio(mode === 'lens' ? 3_200_000 : 4_000_000) * scales[mode]
    }
    if (
      target !== renderer.getPixelRatio() ||
      canvas.width !== Math.floor(innerWidth * target) ||
      canvas.height !== Math.floor(innerHeight * target)
    ) {
      renderer.setDrawingBufferSize(innerWidth, innerHeight, target)
    }
  }
  let pending: WebGLSync | null = null
  function frame(now: number) {
    const elapsed = (now - last) / 1000
    const dt = last ? Math.min(software ? 0.35 : 0.16, elapsed) : 0
    time += dt
    last = now
    input(dt)
    // Avoid queuing expensive software ray traces ahead of input and UI work.
    if (pending) {
      if (gl.clientWaitSync(pending, 0, 0) === gl.TIMEOUT_EXPIRED) {
        requestAnimationFrame(frame)
        return
      }
      gl.deleteSync(pending)
      pending = null
    }
    updateSize(dt, now)
    camera.quaternion.copy(flight.rotation)
    const pixels = 0.5 * innerHeight * camera.projectionMatrix.elements[5]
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
    if (hole.alpha > 0) {
      drawHole(renderer)
      if (software) pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
