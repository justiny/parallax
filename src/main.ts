import { startScene } from './scene'
import './style.css'
import { controls } from './controls'
import { Flight } from './flight'

const canvas = document.querySelector('canvas')!
const flight = new Flight()
const input = controls(flight, canvas)
input(0)

// Show control changes even while the renderer starts.
let waiting = true
function updateControls() {
  if (!waiting) return
  input(0)
  requestAnimationFrame(updateControls)
}
requestAnimationFrame(updateControls)
function start() {
  try {
    startScene(canvas, flight, input)
    waiting = false
  } catch (error) {
    console.error(error)
    const issue = document.createElement('p')
    issue.id = 'startup-error'
    issue.textContent = 'The 3D view couldn’t start. Check your connection and WebGL 2 support, then '
    const reload = document.createElement('a')
    reload.href = location.href
    reload.textContent = 'try again'
    issue.appendChild(reload)
    document.body.appendChild(issue)
  }
}
requestAnimationFrame(() => setTimeout(start, 0))
