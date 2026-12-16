import * as T from 'three'
import { AU, R, LY, LIMIT, V, addSky, logRange, map, quadVert, range, seed, shader } from './common'
import { galaxies } from './atlas'

const skyShader = `
varying vec3 ray;
uniform sampler2D panorama;
uniform float opacity;
void main(){
  vec3 dir=normalize(ray);
  vec3 n=normalize(vec3(dir.x*.85+dir.z*.52,dir.z*.85-dir.x*.52,-dir.y));
  vec2 uv=vec2(.53+atan(n.x,n.z)/6.2831853,.5+asin(n.y)/3.14159);
  vec3 c=texture2D(panorama,uv).rgb;
  gl_FragColor=vec4(vec3(.005,.009,.021)+c*vec3(.41,.46,.57)*opacity,1.);
}`
const dotVert = `
uniform vec3 origin;
uniform float pixels;
uniform float fade;
uniform float lowAir;
uniform float fixedSize;
attribute vec3 tint;
attribute float size;
varying vec3 hue;
void main(){
  vec3 rel=position-origin;
  float d=max(.00000001,length(rel));
  vec3 dir=rel/d;
  float apparent=size*pixels/d;
  if(fixedSize>0.)apparent=size*fixedSize;
  float visibility=fade*(lowAir>0.?smoothstep(.16,.48,dir.y):1.);
  hue=tint*visibility*min(1.,apparent*apparent)* (1.-smoothstep(180.,550.,apparent));
  gl_PointSize=clamp(apparent,1.,192.);
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*dir,1.);
}`
const dotFrag = `
varying vec3 hue;
uniform float softness;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=dot(p,p);
  float kernel=exp(-r*5.)*.52;
  if(softness<.5)kernel=exp(-r*7.)*.21+exp(-r*55.)*1.9;
  gl_FragColor=vec4(hue*kernel,1.);
}`

// Each population uses its own unit of distance. Only local offsets enter GPU arithmetic.
class Dust {
  xyz: number[] = []
  rgb: number[] = []
  sizes: number[] = []
  add(p: T.Vector3, size: number, r: number, g: number, b: number) {
    this.xyz.push(p.x, p.y, p.z)
    this.rgb.push(r, g, b)
    this.sizes.push(size)
  }
  draw(scene: T.Scene, order: number, unit: number, soft: boolean, center = V(), screen = false) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('tint', new T.Float32BufferAttribute(this.rgb, 3))
    geo.setAttribute('size', new T.Float32BufferAttribute(this.sizes, 1))
    const uniforms = {
      origin: { value: V() },
      pixels: { value: 1 },
      fade: { value: 1 },
      lowAir: { value: 0 },
      fixedSize: { value: 0 },
      softness: { value: Number(soft) },
    }
    const mat = shader(uniforms, dotVert, dotFrag, { blending: T.AdditiveBlending })
    const field = new T.Points(geo, mat)
    field.frustumCulled = false
    field.renderOrder = order
    scene.add(field)
    return (eye: T.Vector3, pixels: number, fade: number, low = false) => {
      field.visible = fade > 0.001
      if (!field.visible) return
      if (!screen) uniforms.origin.value.copy(eye).sub(center).divideScalar(unit)
      uniforms.pixels.value = pixels
      uniforms.fixedSize.value = screen ? Math.max(0.75, pixels / 820) : 0
      uniforms.fade.value = fade
      uniforms.lowAir.value = low ? 1 : 0
    }
  }
}
function spawner(n: number) {
  const rand = seed(n)
  const normal = () => rand() + rand() + rand() + rand() + rand() + rand() - 3
  function sphere() {
    const a = rand() * Math.PI * 2,
      y = rand() * 2 - 1,
      k = Math.sqrt(1 - y * y)
    return V(Math.cos(a) * k, y, Math.sin(a) * k)
  }
  return { rand, normal, sphere }
}
function nearby(scene: T.Scene) {
  const { rand, sphere } = spawner(194)
  const sky = new Dust(),
    stars = new Dust(),
    dawn = new Dust()
  for (let i = 0; i < 19000; i++) {
    const v = rand() ** 4
    const magnitude = 0.16 + 0.65 * v
    const p = sphere()
    sky.add(p, 1.4 + v * 4, magnitude * 0.87, magnitude * 0.94, magnitude)
    if (p.y > 0) dawn.add(p, 1.4 + v * 4, magnitude * 0.79, magnitude * 0.91, magnitude)
  }
  for (let i = 0; i < 16000; i++) {
    const d = 4 + Math.exp(rand() * 9)
    const scale = 0.003 + rand() ** 7 * 0.058
    const amp = 0.12 + rand() ** 3 * 0.77
    const warm = rand() > 0.68
    stars.add(
      sphere().multiplyScalar(d),
      scale * d,
      amp * (warm ? 1 : 0.65),
      amp * (warm ? 0.77 : 0.8),
      amp * (warm ? 0.52 : 1.1)
    )
  }
  const halo = new Dust()
  for (let i = 0; i < 6400; i++) {
    const d = Math.exp(rand() * 5) * 190
    const power = rand() * 0.23
    halo.add(sphere().multiplyScalar(d), d * (0.005 + rand() * 0.007), power * 0.63, power * 0.82, power)
  }
  const outer = halo.draw(scene, 6, AU, false)
  const far = sky.draw(scene, 1, 1, false, V(), true)
  const local = stars.draw(scene, 5, LY, false)
  const high = dawn.draw(scene, 24, 1, false, V(), true)
  return (eye: T.Vector3, pixels: number, h: number) => {
    far(
      eye,
      pixels,
      range(h, 4, 7) *
        (1 - 0.78 * logRange(h, 40 * LY, 4e4 * LY)) *
        (1 - logRange(h, 1e7 * LY, 3e9 * LY))
    )
    outer(eye, pixels, logRange(h, 56 * AU, 420 * AU) * (1 - logRange(h, 7000 * AU, 55000 * AU)))
    local(eye, pixels, logRange(h, 0.004 * LY, 4 * LY) * (1 - logRange(h, 1e4 * LY, 7e4 * LY)))
    high(eye, pixels, 0.58 * (1 - range(h, 5, 28)), true)
  }
}

function spiral(scene: T.Scene, index: number) {
  const { rand, normal } = spawner(81 + index)
  const stars = new Dust(),
    mist = new Dust()
  const count = index === 0 ? 63500 : index === 1 ? 26500 : 12500
  const arms = index === 1 ? 2 : 4
  const tilt = [0.95, -0.96, 0.92, -0.2, 1][index]
  const node = [-0.35, 0.84, 1.1, 0.22, 1.27][index]
  const x = V(1, 0, 0),
    y = V(0, 1, 0)
  for (let i = 0; i < count; i++) {
    const r = rand() ** 1.65
    const disk = rand() > 0.21
    const phase = ((i % arms) * Math.PI * 2) / arms + Math.log(r + 0.11) * 2.73
    const a = disk ? phase + normal() * (0.24 + 0.038 / (r + 0.02)) : rand() * Math.PI * 2
    const jitter = 0.012 + r * 0.043
    const p = V(
      r * Math.cos(a) + normal() * jitter,
      normal() * (0.022 + Math.exp(-8 * r) * 0.12 + (disk ? 0 : 0.035)),
      r * Math.sin(a) + normal() * jitter
    )
      .applyAxisAngle(x, tilt)
      .applyAxisAngle(y, node)
    const core = Math.exp(-6.3 * r)
    const warm = rand() < 0.1 + core
    const red = warm ? 1.4 : 0.52,
      green = warm ? 1 : 0.72,
      blue = warm ? 0.62 : 1.25
    const power = (0.14 + rand() ** 5 * 1.23) * (1 - 0.53 * r) * (0.03 + 0.97 * range(r, 0, 0.26))
    const size = 0.004 + 0.015 * rand() ** 4
    stars.add(p, size, power * red, power * green, power * blue)
    if (i % 7 === 0) {
      const intensity = 0.036 * (1.1 - 0.76 * r) * (0.1 + 0.9 * range(r, 0, 0.23))
      mist.add(
        p,
        0.062 + rand() * 0.126,
        intensity * (0.52 + core * 0.98),
        intensity * (0.58 + core * 0.48),
        intensity * (1 - core * 0.21)
      )
    }
  }
  const gal = galaxies[index]
  const dots = stars.draw(scene, 4, gal.r, false, gal.pos)
  const fog = mist.draw(scene, 3, gal.r, true, gal.pos)
  return (eye: T.Vector3, pixels: number, h: number) => {
    const fade = logRange(h, 610 * LY, 30000 * LY)
    const d = eye.distanceTo(gal.pos) / gal.r
    const visibility = fade * (1 - logRange(d, 140, 820))
    const offset = eye
      .clone()
      .sub(gal.pos)
      .multiplyScalar(1 / (1 + 2.0 * logRange(d, 12, 44)))
      .add(gal.pos)
    dots(offset, pixels, visibility * Math.min(4, 1 + d * 0.4))
    fog(offset, pixels, visibility * Math.min(2.3, 0.68 + d * 0.36))
  }
}

// Connect nearby density peaks with curved filaments. Overlapping volumes
// preserve fine structure as the traveller moves between clusters and voids.
function filaments(scene: T.Scene, layer: number, unit: number) {
  const { rand, normal, sphere } = spawner(2241 + layer)
  const nodes = [V()]
  const gas = new Dust(),
    points = new Dust()
  const count = layer === 2 ? 530 : 270
  for (let i = 1; i < count; i++) {
    const center = sphere().multiplyScalar(Math.pow(rand(), 0.47))
    center.y *= 0.63
    nodes.push(center)
  }
  for (const start of nodes) {
    const neighbors = nodes
      .slice()
      .sort((a, b) => start.distanceToSquared(a) - start.distanceToSquared(b))
    const nearest = neighbors.slice(1, 5)
    for (const end of nearest) {
      if (end.x < start.x) continue
      const curve = sphere().multiplyScalar(0.026 + rand() * 0.048)
      const length = start.distanceTo(end)
      const density = 0.31 + rand() * 0.98
      const pink = rand() < 0.43
      for (let i = 0; i < 120; i++) {
        const t = rand() ** 1.5
        const p = start
          .clone()
          .lerp(end, t)
          .addScaledVector(curve, Math.sin(t * Math.PI))
        const width = 0.0007 + rand() ** 4 * 0.013
        p.addScaledVector(V(normal(), normal(), normal()), width + length * 0.005)
        const b = (0.038 + rand() ** 6 * 0.78) * density
        points.add(
          p,
          0.0022 + 0.005 * rand() ** 4,
          b * (pink ? 1.21 : 0.65),
          b * 0.77,
          b * (pink ? 0.81 : 1.35)
        )
        if (i % 4 === 0) {
          const power = 0.14 * density
          gas.add(
            p,
            0.008 + rand() * 0.018,
            power * (pink ? 1 : 0.4),
            power * (pink ? 0.36 : 0.5),
            power * (pink ? 0.46 : 1.14)
          )
        }
      }
    }
    points.add(start, 0.012, 0.81, 0.75, 0.9)
    gas.add(start, 0.043, 0.09, 0.07, 0.12)
  }
  const stars = points.draw(scene, 2, unit, false)
  const nebula = gas.draw(scene, 2, unit, true)
  return (eye: T.Vector3, pixels: number, h: number) => {
    const v = logRange(h, unit * 0.023, unit * 0.23) * (1 - logRange(h, unit * 1.4, unit * 6))
    stars(eye, pixels, v * 1.24)
    nebula(eye, pixels, v * 1.55)
  }
}
export function deepSpace(scene: T.Scene) {
  const uniforms = { panorama: { value: map('2k_stars_milky_way') }, opacity: { value: 1 } }
  const background = addSky(scene, shader(uniforms, quadVert, skyShader), 0)
  const stars = nearby(scene)
  const galaxies3D = galaxies.map((_, i) => spiral(scene, i))
  const web = [90e6 * LY, 2.6e9 * LY, LIMIT].map((u, i) => filaments(scene, i, u))
  return (eye: T.Vector3, pixels: number) => {
    const h = eye.length() - R
    background.visible = h > 4
    uniforms.opacity.value = 1.21 * (1 - logRange(h, 550 * LY, 6e4 * LY))
    stars(eye, pixels, h)
    for (const update of galaxies3D) update(eye, pixels, h)
    for (const update of web) update(eye, pixels, h)
  }
}
