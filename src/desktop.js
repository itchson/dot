import { stage } from './stage.js'
import { interactions } from './input.js'

const host = window.chrome.webview
const post = (msg) => host.postMessage(msg)
window.onerror = (message) => post('error ' + message)

const view = stage(document.querySelector('canvas'), true)
const { flight, motion, dot } = view
const input = interactions(dot, flight, motion, () => post('menu'))
let lastX,
  lastY,
  ready = false
function present() {
  if (!ready) return
  const x = Math.round(flight.x),
    y = Math.round(flight.y)
  if (x !== lastX || y !== lastY) {
    post('at ' + x + ' ' + y)
    lastX = x
    lastY = y
  }
}
host.addEventListener('message', ({ data: e }) => {
  switch (e.op) {
    case 'layout':
      lastX = lastY = null
      flight.layout(e.areas, e.radius, e.primary)
      if (e.center) flight.center(e.primary)
      view.resize()
      ready = true
      break
    case 'down':
      input.down(e)
      break
    case 'move':
      input.move(e)
      break
    case 'up':
      input.up(e)
      break
    case 'cancel':
      input.reset()
      break
    case 'shift':
      input.hold(e.value)
      break
    case 'mood':
      input.select(e.value)
      break
    case 'center':
      input.reset()
      flight.center()
      break
    case 'poke':
      input.poke()
      break
    case 'spin':
      input.spin()
      break
    case 'mute':
      view.sound.mute(e.value)
      break
    case 'near':
      if (
        !input.active &&
        !dot.body.handles.length &&
        !motion.reduced &&
        Math.hypot(flight.vx, flight.vy) < flight.radius * 0.25
      )
        motion.look(Math.tanh(e.x / flight.radius), -Math.tanh(e.y / flight.radius))
      break
    case 'leave':
      if (motion.mode !== 4) motion.attention = 3
      break
  }
})
new ResizeObserver(view.resize).observe(document.body)
if (__TEST__) {
  window.stage = { ...view, input }
  // Observe Web Audio before a test script can itself activate the WebView.
  const connect = view.sound.connect.bind(view.sound)
  view.sound.connect = (ctx) => {
    connect(ctx, ctx.createGain())
    setTimeout(() => post('native audio ' + ctx.state + ' ' + ctx.currentTime), 380)
  }
}
view.loop(present, () => !ready)
post('ready')
