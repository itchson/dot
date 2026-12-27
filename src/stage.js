import { NeutralToneMapping, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { makeDot } from './dot.js'
import { studio } from './materials.js'
import { Motion } from './motion.js'
import { Flight } from './flight.js'
import { Sound } from './sound.js'

export function stage(canvas, desktop) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: desktop })
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 1.09
  renderer.setClearColor(0, desktop ? 0 : 1)
  const scene = new Scene(),
    motion = new Motion(),
    flight = new Flight()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  camera.position.z = 5
  studio(scene)
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  motion.reduced = reduced.matches
  reduced.onchange = () => {
    motion.reduced = reduced.matches
  }
  const gl = renderer.getContext()
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const software =
    ext && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
  const small = matchMedia('(pointer:coarse)').matches
  const quality = software
    ? { detail: 24, fibers: 16000 }
    : small
      ? { detail: 32, fibers: 96000 }
      : desktop
        ? { detail: 36, fibers: 176000 }
        : { detail: 48, fibers: 310000 }
  const dot = makeDot(quality)
  const sound = (dot.sound = new Sound())
  scene.add(dot.root)
  flight.hit = (x, y, strength) => {
    dot.impact(x, y, strength)
    motion.mind.impact(x, y, strength)
    sound.hit(strength, motion.mind.wallVoice(strength, motion.mode))
    if (strength > 0.21) motion.release()
  }

  let slow = 0,
    tier = 0
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const density = Math.min(
      software ? 0.93 : 2,
      Math.max(devicePixelRatio, 1.2),
      Math.sqrt((software ? 900000 : 5400000) / (w * h))
    )
    renderer.setPixelRatio(density * (1 - tier * 0.17))
    renderer.setSize(w, h, false)
    dot.pile.mesh.geometry.setDrawRange(0, 3 * Math.floor(quality.fibers / 3 ** tier))
  }

  function render(dt) {
    if (!flight.radius) return
    const pose = motion.pose(dt, dot.body.handles.length > 0, flight)
    dot.update(dt, pose, flight)
    flight.advance(dt, dot.measure())
    sound.update(dt, flight, dot.body, motion.mind)
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      r = flight.radius
    const x = desktop ? w * 0.5 : flight.x,
      y = desktop ? h * 0.5 : flight.y
    camera.left = -x / r
    camera.right = (w - x) / r
    camera.top = y / r
    camera.bottom = (y - h) / r
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }

  function loop(present, paused = () => false) {
    let previous
    renderer.setAnimationLoop((now) => {
      if (document.hidden || paused() || gl.isContextLost()) {
        previous = null
        return
      }
      const dt = previous ? (now - previous) * 0.001 : 0
      const active = flight.grip || flight.vx || flight.vy || dot.body.handles.length || motion.turning
      // After the sleep blend, draw slow breathing at 20–25 fps. Contact
      // clears quiet immediately, before the next pose has been evaluated.
      const asleep = !active && motion.mood === 3 && motion.weights[3] > 0.998 && motion.mind.quiet > 1
      if (previous && dt < (active ? 0.0059 : asleep ? 0.04 : 0.0136)) return
      previous = now
      // Deliberate sleep intervals must never lower resolution or pile density.
      slow = !asleep && dt > 0.033 ? slow + Math.min(0.05, dt) : Math.max(0, slow - dt * 2)
      if (slow > 1.3 && tier < 2) {
        tier++
        slow = 0
        resize()
      }
      render(Math.min(0.1, dt))
      present()
    })
  }
  resize()
  return { renderer, motion, camera, scene, dot, sound, flight, render, loop, resize }
}
