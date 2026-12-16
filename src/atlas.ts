import { AU, LIMIT, LY, R, SUN, V, logRange } from './common'

export const START = 2.675
export const stops = [
  { name: 'Earth surface', at: START, from: 0 },
  { name: 'Low Earth orbit', at: 420, from: 100 },
  { name: 'Earth', at: 14800, from: 3600 },
  { name: 'Moon', at: 830000, from: 175000 },
  { name: 'Solar system', at: 24 * AU, from: 8e6 },
  { name: 'Nearby stars', at: 16 * LY, from: 0.18 * LY },
  { name: 'Milky Way', at: 145000 * LY, from: 4800 * LY },
  { name: 'Local Group', at: 5.4e6 * LY, from: 720000 * LY },
  { name: 'Cosmic web', at: 1.5e9 * LY, from: 48e6 * LY },
  { name: 'Observable universe', at: LIMIT, from: 20e9 * LY },
]
export function level(h: number) {
  let i = 0
  while (i < stops.length - 1 && h >= stops[i + 1].from) i++
  return i
}

export const sol = SUN.clone().multiplyScalar(AU)
const ecliptic = SUN.clone().negate()
const side = V(0.52, 0.85, 0.0952).normalize()
export const orbitalPosition = (angle: number, d: number) =>
  sol
    .clone()
    .addScaledVector(ecliptic, d * Math.cos(angle))
    .addScaledVector(side, d * Math.sin(angle))
const planet = (
  name: string,
  r: number,
  axis: number,
  angle: number,
  tint: string,
  texture = name.toLowerCase()
) => ({
  name,
  r,
  orbit: axis * AU,
  pos: orbitalPosition(angle, axis * AU),
  tint,
  texture: '2k_' + texture,
})
export const earth = { name: 'Earth', r: R, pos: V(), tint: '#82c6ff', orbit: AU, texture: '' }
export const moon = {
  name: 'Moon',
  r: 1737,
  pos: V(0.64, 0.321, -0.7).normalize().multiplyScalar(384400),
  tint: '#ddd7cd',
  orbit: 0,
  texture: 'moon_1024',
}
export const sun = { name: 'Sun', r: 696340, pos: sol, tint: '#ffba78', orbit: 0, texture: '2k_sun' }
export const planets = [
  earth,
  moon,
  sun,
  planet('Mercury', 2440, 0.387, 2.1, '#e0cdbe'),
  planet('Venus', 6052, 0.723, -1.3, '#ffe8b3', 'venus_atmosphere'),
  planet('Mars', 3390, 1.52, 1.12, '#ff9063'),
  planet('Jupiter', 69911, 5.203, 4.3, '#fad1a4'),
  planet('Saturn', 58232, 9.54, 1.13, '#f2d49d'),
  planet('Uranus', 25362, 19.2, 2.45, '#a4eafa'),
  planet('Neptune', 24622, 30.07, 5.72, '#87baff'),
]

function star(name: string, x: number, y: number, z: number, tint: string) {
  return { name, pos: V(x, y, z).multiplyScalar(LY), r: 6e5, tint }
}
export const stars = [
  star('Proxima Centauri', -3.6, 1.1, 1.96, '#ff9663'),
  star('Sirius', 5.2, 3.6, -5.83, '#90bcff'),
  star('Barnard’s Star', 1.57, -3.95, -4.11, '#ffc081'),
  star('Vega', -13, 7, -20, '#c6ddff'),
  star('Altair', 10, -5, 12.4, '#d0e7ff'),
  star('Arcturus', -18, -11, 30, '#ffcaa1'),
]
export const galaxies = [
  { name: 'Milky Way', pos: V(21600, -4300, -14200).multiplyScalar(LY), r: 53000 * LY },
  { name: 'Andromeda', pos: V(-1.95, 0.24, 1.58).multiplyScalar(1e6 * LY), r: 104000 * LY },
  { name: 'Triangulum', pos: V(1.37, -0.67, -2.28).multiplyScalar(1e6 * LY), r: 30000 * LY },
  { name: 'Large Magellanic Cloud', pos: V(99000, 38000, 121000).multiplyScalar(LY), r: 10000 * LY },
  { name: 'Small Magellanic Cloud', pos: V(159000, 14000, 126000).multiplyScalar(LY), r: 6100 * LY },
]
export type Body = Pick<typeof earth, 'name' | 'pos' | 'r'>

// Maintain legibility as the Earth-Moon separation comes into view.
export function earthAngle(distance: number) {
  const apparent = 0.049 * (1 - logRange(distance, 8e5, 6e6))
  return Math.max(R / distance, apparent)
}
