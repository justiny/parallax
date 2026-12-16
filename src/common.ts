import * as T from 'three'
export const R = 6371,
  AU = 149597870.7,
  LY = 9.46073e12,
  LIMIT = 46.5e9 * LY
export const UP = new T.Vector3(0, 1, 0),
  EAST = new T.Vector3(0, 0, -1)
export const SUN = new T.Vector3(0, 0.112, -1).normalize()
export const clamp = T.MathUtils.clamp,
  mix = T.MathUtils.lerp
export const range = (n: number, a: number, b: number) => T.MathUtils.smoothstep(n, a, b)
export const logRange = (n: number, a: number, b: number) => range(Math.log(n), Math.log(a), Math.log(b))
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const seed = (n: number) => () => {
  n = (Math.imul(1664525, n) + 1013904223) | 0
  return (n >>> 0) / 4294967296
}
export const shader = (
  uniforms: Record<string, T.IUniform>,
  vertexShader: string,
  fragmentShader: string,
  options: T.ShaderMaterialParameters = {}
) =>
  new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    ...options,
  })
export const quadVert = `
varying vec3 ray;
void main(){
  ray = vec3(position.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]), -1.)*mat3(viewMatrix);
  gl_Position = vec4(position.xy,1.,1.);
}`
export function addSky(scene: T.Scene, mat: T.ShaderMaterial, order: number) {
  const surface = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
  surface.frustumCulled = false
  surface.renderOrder = order
  scene.add(surface)
  return surface
}
const textures = new Map<string, T.Texture>()
export function map(name: string) {
  const loaded = textures.get(name)
  if (loaded) return loaded
  const texture = new T.Texture()
  const load = () =>
    new T.ImageLoader().load('/maps/' + name + '.jpg', (image) => {
      texture.image = image
      texture.needsUpdate = true
    })
  if (name.startsWith('2k_') && name !== '2k_stars_milky_way') {
    // Leave the first network slots for the Alps, atmosphere and controls.
    setTimeout(load, 1400)
  } else load()
  texture.wrapS = T.RepeatWrapping
  // Keep oblique surface detail at the limb of a planet.
  if (name !== '2k_stars_milky_way') texture.anisotropy = 4
  textures.set(name, texture)
  return texture
}

// Seamless multiscale noise. Channels hold fBm, ridges, and independent noise samples.
export function turbulence() {
  const N = 1024,
    values = new Float32Array(N * N),
    ridges = values.slice()
  const data = new Uint8Array(N * N * 4),
    random = seed(19791)
  for (let size = 4, amp = 0.47; size <= N; size *= 2, amp *= 0.58) {
    const grid = Float32Array.from({ length: size * size }, () => random() - 0.5)
    for (let y = 0; y < N; y++) {
      const row = (y * size) / N,
        j = Math.floor(row),
        fy = range(row - j, 0, 1)
      for (let x = 0; x < N; x++) {
        const col = (x * size) / N,
          i = Math.floor(col),
          fx = range(col - i, 0, 1)
        const a = i,
          b = (i + 1) % size,
          c = j * size,
          d = ((j + 1) % size) * size
        const v = mix(mix(grid[a + c], grid[b + c], fx), mix(grid[a + d], grid[b + d], fx), fy)
        values[x + y * N] += amp * v
        ridges[x + y * N] += amp * Math.abs(v)
      }
    }
  }
  for (let i = 0; i < values.length; i++) {
    data[i * 4] = clamp(132 + values[i] * 320, 0, 255)
    data[i * 4 + 1] = clamp(255 - ridges[i] * 580, 0, 255)
    data[i * 4 + 2] = random() * 256
    data[i * 4 + 3] = random() * 256
  }
  const t = new T.DataTexture(data, N, N)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
