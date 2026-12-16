import { hole } from './hole'
import * as T from 'three'
import { AU, LY, R, V, logRange, map, range, shader } from './common'
import {
  type Body,
  earthAngle,
  galaxies,
  moon,
  orbitalPosition,
  planets,
  sol,
  stars,
  sun,
  earth,
} from './atlas'
import { Flight } from './flight'

const globeVert = `
varying vec3 n;
varying vec2 st;
void main(){
  n=normal;
  st=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const bodyFrag = `
varying vec3 n;
varying vec2 st;
uniform sampler2D albedo;
uniform vec3 light;
uniform float self,opacity;
uniform vec3 emission;
void main(){
  float d=dot(light,normalize(n));
  vec3 c=texture2D(albedo,st).rgb;
  vec3 color=c*(vec3(.22,.23,.295)+vec3(1.31,1.23,1.14)*pow(max(0.,d),.68));
  color=mix(color,(.33+c*.91)*emission*1.35,self);
  gl_FragColor=vec4(color,opacity);
}`
const flareVert = `
varying vec2 v;
void main(){
  v=uv*2.-1.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const flareFrag = `
varying vec2 v;
uniform vec3 tint;
uniform float alpha;
uniform float core;
void main(){
  float d=length(v);
  float intensity=.45*exp(-d*7.)+.084*exp(-d*3.)+core*(2.4*exp(-d*36.)+1.-smoothstep(.015,.045,d));
  gl_FragColor=vec4(tint*intensity*alpha,1.);
}`
const orbitVert = `
uniform vec3 eye;
void main(){
  vec3 dir=normalize(position-eye);
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*dir,1.);
}`
export function solar(scene: T.Scene, flight: Flight) {
  const sphere = new T.SphereGeometry(1, 60, 40)
  const square = new T.PlaneGeometry(2, 2)
  const hitTargets = new Map<Body, HTMLButtonElement>()
  function mark(body: Body) {
    const label = document.createElement('button')
    label.className = 'marker'
    label.textContent = body.name
    label.setAttribute('aria-label', 'Approach ' + body.name)
    label.onclick = () => flight.target(body)
    document.getElementById('labels')!.appendChild(label)
    hitTargets.set(body, label)
  }
  const moonAxis = V(1, 0, 0).cross(moon.pos).normalize().multiplyScalar(384400)
  const circles = planets
    .filter((p) => p.orbit !== 0 || p === moon)
    .map((p) => {
      const path = new T.BufferGeometry().setFromPoints(
        Array.from({ length: 320 }, (_, i) =>
          (p === moon
            ? moon.pos
                .clone()
                .multiplyScalar(Math.cos((i * Math.PI) / 160))
                .addScaledVector(moonAxis, Math.sin((i * Math.PI) / 160))
            : orbitalPosition((i * Math.PI) / 160, p.orbit)
          ).divideScalar(AU)
        )
      )
      const mat = shader(
        { eye: { value: V() }, opacity: { value: 0.1 } },
        orbitVert,
        'uniform float opacity; void main(){gl_FragColor=vec4(.60,.76,1.,opacity);}'
      )
      const circle = new T.LineLoop(path, mat)
      circle.frustumCulled = false
      circle.renderOrder = 7
      scene.add(circle)
      return { circle, d: p.orbit }
    })
  const bodies = [...planets, ...stars].map((p) => {
    mark(p)
    const isStar = p === sun || !('texture' in p)
    const flareMaterial = shader(
      {
        tint: { value: new T.Color(p.tint).convertLinearToSRGB() },
        alpha: { value: 0 },
        core: { value: 1 },
      },
      flareVert,
      flareFrag,
      { blending: T.AdditiveBlending }
    )
    const flare = new T.Mesh(square, flareMaterial)
    flare.renderOrder = 9
    scene.add(flare)
    const globe = new T.Mesh(
      sphere,
      shader(
        {
          albedo: {
            value: map(p === earth ? 'earth_day_4096' : 'texture' in p ? String(p.texture) : '2k_sun'),
          },
          self: { value: isStar ? 1 : 0 },
          light: { value: sol.clone().sub(p.pos).normalize() },
          opacity: { value: 1 },
          emission: { value: new T.Color(p.tint).convertLinearToSRGB() },
        },
        globeVert,
        bodyFrag
      )
    )
    scene.add(globe)
    let rings: T.Mesh<T.RingGeometry, T.ShaderMaterial> | undefined
    if (p.name === 'Saturn') {
      rings = new T.Mesh(
        new T.RingGeometry(1.2, 2.27, 160),
        shader(
          { opacity: { value: 0 } },
          `varying float radial; void main(){
          radial=length(position.xy);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
          `varying float radial;uniform float opacity;void main(){
          float band=.68+.17*sin(radial*36.)+.1*sin(radial*78.);
          float split=smoothstep(.015,.05,abs(radial-1.96));
          gl_FragColor=vec4(.86,.79,.66,opacity*band*split);
        }`,
          { side: T.DoubleSide, forceSinglePass: true }
        )
      )
      rings.rotation.x = -Math.PI / 2
      globe.material.depthWrite = true
      globe.material.depthTest = true
      rings.material.depthTest = true
      rings.renderOrder = 9
      scene.add(rings)
    }
    return { p, isStar, globe, flare, rings }
  })
  galaxies.forEach(mark)
  const center = { name: 'Sagittarius A*', pos: galaxies[0].pos, r: 0 }
  mark(center)
  hitTargets.get(center)!.onclick = () => hole.enter()
  const used: number[][] = []
  const targets: { x: number; y: number; r: number; p: Body }[] = []
  let down: PointerEvent | null = null
  const canvas = document.querySelector('canvas')!
  canvas.addEventListener('pointerdown', (e) => {
    down = e
  })
  canvas.addEventListener('pointerup', (e) => {
    if (
      hole.active ||
      !down ||
      e.pointerId !== down.pointerId ||
      Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 4
    )
      return
    const hit = targets.find((b) => Math.hypot(b.x - e.clientX, b.y - e.clientY) < b.r)
    if (hit?.p === center) hole.enter()
    else if (hit) flight.target(hit.p)
    down = null
  })
  const labels = (p: Body, dir: T.Vector3, camera: T.PerspectiveCamera, px: number, alpha: number) => {
    const label = hitTargets.get(p)!
    const v = dir.clone().applyQuaternion(camera.quaternion.clone().invert())
    if (v.z >= 0 || alpha < 0.04) {
      label.style.display = 'none'
      return
    }
    v.applyMatrix4(camera.projectionMatrix)
    const x = (v.x * 0.5 + 0.5) * innerWidth,
      y = (0.5 - v.y * 0.5) * innerHeight
    if (alpha > 0.25) targets.push({ x, y, r: Math.max(14, px), p })
    const gap = Math.max(7, px + 6),
      width = p.name.length * 7 + 18
    const flip = x + gap + width > innerWidth - 68
    const left = flip ? x - gap - width : x + gap
    const right = left + width
    if (
      left < 6 ||
      x > innerWidth - 20 ||
      right > innerWidth - 53 ||
      y < 85 ||
      y > innerHeight - 105 ||
      used.some(([a, b, c]) => Math.abs(y - c) < 25 && a < right && b > left)
    ) {
      label.style.display = 'none'
      return
    }
    used.push([left, right, y])
    label.style.display = 'flex'
    label.style.flexDirection = flip ? 'row-reverse' : 'row'
    label.style.opacity = String(alpha)
    label.style.transform = 'translate(' + left + 'px,' + (y - 16) + 'px)'
  }
  return (camera: T.PerspectiveCamera, pixels: number) => {
    const eye = flight.position
    const h = flight.height
    const sunDist = eye.distanceTo(sol)
    used.length = 0
    targets.length = 0
    for (const { circle, d } of circles) {
      const u = circle.material.uniforms
      u.eye.value.copy(eye).divideScalar(AU)
      u.opacity.value =
        d === 0
          ? 0.21 * logRange(h, 2e5, 6e5) * (1 - logRange(h, 1.5e6, 7e6))
          : 0.29 *
            logRange(h, 0.13 * AU, 1.34 * AU) *
            logRange(sunDist, 0.33 * d, 1.32 * d) *
            (1 - logRange(sunDist, d * 6, d * 100))
      circle.visible = u.opacity.value > 0.003
    }
    for (const { p, isStar, globe, flare, rings } of bodies) {
      const dir = p.pos.clone().sub(eye)
      const distance = dir.length()
      dir.normalize()
      const angle = p.r / distance
      const radius = angle * pixels
      const star = p !== sun && isStar
      let visibility = star
        ? logRange(h, 0.008 * LY, 0.13 * LY) * (1 - logRange(distance, 40 * LY, 360 * LY))
        : p === moon
          ? 1 - logRange(distance, 2e6, 10e6)
          : p === sun
            ? logRange(h, 28, 84) * (1 - logRange(distance, 6 * LY, 40 * LY))
            : p === earth
              ? logRange(distance, 3e6, 6e6) * (1 - logRange(distance, 7 * AU, 135 * AU))
              : logRange(h, 1.1e6, 3e7) * (1 - logRange(distance, 45 * AU, 380 * AU))
      if (p === moon && h < 400) visibility *= 0.31 + 0.69 * range(h, 20, 390)
      if ('orbit' in p && typeof p.orbit === 'number' && p.orbit > 0 && p.orbit < AU && p !== earth)
        visibility *= 1 - logRange(distance, 6 * AU, 19 * AU)
      const show = visibility > 0.001
      const throughEarth =
        h < 2e6 && dir.dot(eye) < 0 && dir.clone().cross(eye).length() < R && distance > eye.length()
      const prominence = p === moon ? logRange(h, 8e4, 4e5) : logRange(h, 0.1 * AU, 2.4 * AU)
      const magnify =
        p === sun
          ? 0.017 * prominence * (1 - logRange(h, 26 * AU, 220 * AU))
          : p === earth
            ? Math.max(earthAngle(distance), 0.006 * (1 - logRange(h, 11 * AU, 44 * AU)))
            : star
              ? 0
              : Math.min(1, angle * 1e6) *
                prominence *
                (p === moon ? 0.014 : p.name === 'Jupiter' || p.name === 'Saturn' ? 0.019 : 0.007)
      const size = Math.max(angle, magnify)
      if (globe) {
        globe.visible = show && size * pixels > 0.6 && !throughEarth
        globe.position.copy(dir)
        globe.scale.setScalar(size)
        globe.material.uniforms.opacity.value = visibility
        globe.renderOrder = distance < eye.length() ? 22 : 10
        if (rings) {
          rings.material.uniforms.opacity.value = visibility
          rings.renderOrder = globe.renderOrder + 1
          rings.visible = globe.visible
          rings.position.copy(dir)
          rings.scale.setScalar(size)
        }
      }
      flare.visible = show && !throughEarth && (isStar || radius < 3)
      if (flare.visible) {
        flare.position.copy(dir)
        flare.quaternion.copy(camera.quaternion)
        flare.scale.setScalar(
          isStar ? Math.min(4, Math.max(size * 12, (p === sun ? 112 : 64) / pixels)) : 18 / pixels
        )
        flare.material.uniforms.alpha.value =
          visibility * (isStar ? 1.32 : 0.9 * (1 - range(size * pixels, 1.5, 8)))
        flare.material.uniforms.core.value = 1 - range(size * pixels, 1.8, 5)
      }
      let labelOpacity = visibility
      if (star) labelOpacity *= logRange(h, 0.9 * LY, 4 * LY)
      else if (p === moon) labelOpacity *= logRange(h, 1.5e5, 4.4e5)
      else if (p === earth) labelOpacity = logRange(h, 3e4, 1.1e5) * (1 - logRange(h, 4 * AU, 35 * AU))
      else if (p === sun)
        labelOpacity *= logRange(h, 0.36 * AU, AU) * (1 - logRange(h, 150 * AU, 2000 * AU))
      else labelOpacity *= logRange(h, 0.22 * AU, 1.1 * AU) * (1 - logRange(h, 28 * AU, 131 * AU))
      labels(
        p,
        dir,
        camera,
        size * pixels * (rings ? 2 : 1),
        throughEarth || flight.focus?.name === p.name ? 0 : labelOpacity
      )
    }
    const coreAlpha = logRange(h, 38000 * LY, 75000 * LY) * (1 - logRange(h, 280000 * LY, 600000 * LY))
    labels(center, center.pos.clone().sub(eye).normalize(), camera, 5, coreAlpha)
    for (const g of galaxies) {
      const v = g.pos.clone().sub(eye)
      const r = g.r / v.length()
      const a = logRange(h, 3e5 * LY, 1.1e6 * LY) * (1 - logRange(h, 7e6 * LY, 25e6 * LY))
      labels(g, v.normalize(), camera, r * pixels, r < 0.11 ? a : 0)
    }
  }
}
