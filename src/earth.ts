import * as T from 'three'
import { R, SUN, addSky, map, quadVert, shader, range, V } from './common'
import type { Flight } from './flight'
import { earthAngle } from './atlas'
import air from './air.glsl?raw'
import terrestrial from './earth.glsl?raw'
import peaks from './terrain.glsl?raw'

const terrainVert = `
uniform vec3 eye;
uniform sampler2D field, noiseMap;
varying vec3 place;
varying vec2 coords;
varying float border;
void main(){
  vec2 xy=position.xy;
  // Concentrate vertices near the observer, keeping the whole mesh connected.
  vec2 xz=xy*(4.+xy*xy*34.);
  coords=vec2(536.5,591.5)/1536.+vec2(-xz.y,xz.x)/40.8526;
  border=min(min(coords.x,coords.y),1.-max(coords.x,coords.y));
  vec4 h=texture2D(field,coords);
  float altitude=dot(h.rg,vec2(65.28,.255));
  altitude+=.058*(texture2D(noiseMap,xz*.32).g-.5)+.024*(texture2D(noiseMap,xz*1.1).r-.5);
  place=vec3(xz.x,altitude,xz.y);
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(place-(eye-vec3(0.,6371.,0.))),1.);
}`
export function makeEarth(scene: T.Scene, noiseMap: T.Texture, software: boolean, flight: Flight) {
  const uniforms = {
    noiseMap: { value: noiseMap },
    time: { value: 0 },
    eye: { value: V() },
    sun: { value: SUN },
    globeOpacity: { value: 1 },
    dayMap: { value: map('earth_day_4096') },
    nightMap: { value: map('earth_night_4096') },
    earthData: { value: map('earth_bump_roughness_clouds_4096') },
  }
  const globe = addSky(scene, shader(uniforms, quadVert, air + terrestrial), 20)
  const field = new T.TextureLoader().load('/maps/alps.png')
  new T.FileLoader().setResponseType('arraybuffer').load('/maps/clearance.bin', (data) => {
    const heights = new Uint8Array(data as ArrayBuffer)
    // The same map origin and tangent-plane orientation as terrainVert.
    flight.terrainHeight = (x, z) => {
      const i = 536 / 3 - (z * 512) / 40.8526
      const j = 591 / 3 + (x * 512) / 40.8526
      if (i < 0 || i >= 511 || j < 0 || j >= 511) return 0
      const index = Math.floor(i) + 512 * Math.floor(j)
      const u = i % 1,
        v = j % 1
      return (
        0.02 *
        ((1 - v) * ((1 - u) * heights[index] + u * heights[index + 1]) +
          v * ((1 - u) * heights[index + 512] + u * heights[index + 513]))
      )
    }
  })
  field.flipY = false
  field.minFilter = T.LinearFilter
  field.generateMipmaps = false
  const segments = software ? 224 : 324
  const terrain = new T.Mesh(
    new T.PlaneGeometry(2, 2, segments, segments),
    shader({ ...uniforms, field: { value: field } }, terrainVert, air + peaks, {
      depthTest: true,
      depthWrite: true,
      side: T.BackSide,
      forceSinglePass: true,
    })
  )
  terrain.frustumCulled = false
  terrain.renderOrder = 21
  scene.add(terrain)
  return (pos: T.Vector3, time: number) => {
    const height = pos.length() - R
    globe.visible = height < 6e6
    terrain.visible = height < 38 && pos.y > R - 1 && Math.hypot(pos.x, pos.z) < 65
    uniforms.eye.value.copy(pos).setLength(R / earthAngle(height + R))
    uniforms.globeOpacity.value = 1 - range(height, 3e6, 6e6)
    uniforms.time.value = time
  }
}
