import { stage } from './stage.js'
import { interactions } from './input.js'

const $ = (s) => document.querySelector(s)
const canvas = $('canvas')

function start() {
  const view = stage(canvas, false)
  const { motion, flight, dot, renderer, camera, scene } = view
  const moods = ['1', '2', '3', '4', 'A'].map((key) =>
    document.querySelector('.moods [aria-keyshortcuts="' + key + '"]')
  )
  const help = $('dialog'),
    download = $('#download'),
    pin = $('#pin')
  let lastMood = -1,
    notification
  const toggleControls = () => document.body.classList.toggle('clean')
  const input = interactions(
    dot,
    flight,
    motion,
    () => {
      if (document.fullscreenElement) toggleControls()
      else show(help)
    },
    (shift, sticky, pressed) => {
      document.body.classList.toggle('stretching', shift || sticky)
      document.body.classList.toggle('dragging', pressed > 0)
      pin.setAttribute('aria-pressed', String(sticky))
      pin.querySelector('span').textContent = sticky ? 'Release' : 'Pin'
      $('#hint').dataset.mode = sticky ? 'pin' : shift ? 'shift' : 'idle'
    }
  )

  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const compact = h <= 530
    const r = Math.min(0.37 * w, 0.288 * h, Math.max(0.21 * h, h * 0.5 - (compact ? 86 : 133)))
    const offset = Math.min(h * 0.036, compact ? 17 : 34)
    const minY = Math.min(0.1 * h, compact ? 12 : 54)
    const bounds = document.fullscreenElement ? [0, 0, w, h] : [4, minY, w - 4, h - 2 * offset - minY]
    if (flight.areas && !input.active) {
      const [l, t, right, bottom] = flight.areas[0]
      flight.x = bounds[0] + ((flight.x - l) / (right - l)) * (bounds[2] - bounds[0])
      flight.y = bounds[1] + ((flight.y - t) / (bottom - t)) * (bounds[3] - bounds[1])
    }
    flight.layout([bounds], r)
    view.resize()
  }
  resize()
  new ResizeObserver(resize).observe(canvas)
  function present() {
    if (motion.mode !== lastMood) {
      lastMood = motion.mode
      moods.forEach((button, i) => button.setAttribute('aria-pressed', String(i === lastMood)))
    }
  }
  view.render(0)
  view.loop(present, () => help.open || download.open)
  const pointer = (e) => ({
    x: e.clientX,
    y: e.clientY,
    button: e.button,
    id: e.pointerId,
    t: e.timeStamp,
    shiftKey: e.shiftKey,
    touch: e.pointerType === 'touch',
    cancel: e.type !== 'pointerup',
  })
  // On Windows, contextmenu can arrive after pointer capture ends, targeting
  // the newly opened dialog or a control under the end of a stretch.
  let rightPress = false
  const clearPress = () => {
    rightPress = false
  }
  window.addEventListener('pointerdown', clearPress, true)
  window.addEventListener('pointercancel', clearPress)
  window.addEventListener('blur', clearPress)
  window.addEventListener(
    'contextmenu',
    (e) => {
      if (e.target === canvas || (rightPress && e.button === 2)) e.preventDefault()
      clearPress()
    },
    true
  )
  canvas.onpointerdown = (e) => {
    if (input.down(pointer(e))) {
      rightPress = e.button === 2
      e.preventDefault()
      canvas.setPointerCapture(e.pointerId)
    } else if (document.fullscreenElement && !input.active) {
      toggleControls()
    }
  }
  canvas.onpointermove = (e) => input.move(pointer(e))
  canvas.onpointerleave = () => {
    motion.attention = 4
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, (e) => input.up(pointer(e)))
  }
  pin.onclick = () => input.pin()
  const arrows = { ArrowUp: [0, 1], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowLeft: [-1, 0] }
  window.onkeydown = (e) => {
    if (help.open || download.open || e.metaKey || e.altKey || e.ctrlKey) return
    if (e.key === 'Shift') input.hold(true)
    if (e.key === 'Escape') input.reset()
    if (e.code === 'KeyF' && !e.repeat) fullscreen.click()
    if (e.code === 'KeyA' && !e.repeat) input.select(4)
    if (e.code === 'KeyM' && !e.repeat) $('#sound').click()
    if (e.code === 'KeyR') {
      input.reset()
      flight.center()
    }
    if (e.code === 'KeyS' && !e.repeat) input.spin()
    if (/^Digit[1-4]$/.test(e.code) && !e.repeat) input.select(Number(e.code[5]) - 1)
    if (e.code === 'Space' && !e.repeat && !e.target.closest('button')) {
      e.preventDefault()
      input.poke()
    }
    if (e.shiftKey && Object.hasOwn(arrows, e.key)) {
      e.preventDefault()
      input.nudge(...arrows[e.key], e.repeat ? 0.037 : 0.26)
    }
  }
  window.onkeyup = (e) => {
    if (e.key === 'Shift' && !e.shiftKey) input.hold(false)
  }
  window.onblur = input.reset
  document.onvisibilitychange = () => {
    if (document.hidden) input.reset()
  }
  canvas.addEventListener('webglcontextlost', () => {
    input.reset()
    announce('Restoring graphics…')
  })
  canvas.addEventListener('webglcontextrestored', () => {
    resize()
    announce('')
  })

  function announce(text) {
    clearTimeout(notification)
    $('#status').textContent = text
    notification = setTimeout(() => {
      $('#status').textContent = ''
    }, 1800)
  }

  moods.forEach((b, i) => {
    b.onclick = () => input.select(i)
  })
  function show(dialog) {
    input.reset()
    dialog.showModal()
  }
  $('#help').onclick = () => show(help)
  $('#desktop').onclick = () => show(download)
  for (const dialog of [help, download]) {
    dialog.querySelector('button').onclick = () => dialog.close()
    dialog.onclick = (e) => {
      const r = dialog.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        dialog.close()
    }
  }
  const speaker = $('#sound')
  function setMute(muted) {
    view.sound.mute(muted)
    speaker.ariaPressed = String(!muted)
    speaker.ariaLabel = speaker.dataset.tip = muted ? 'Turn sound on' : 'Mute sound'
    try {
      localStorage.setItem('dot.mute', String(muted))
    } catch {}
  }
  try {
    if (localStorage.getItem('dot.mute') === 'true') setMute(true)
  } catch {}
  speaker.onclick = () => {
    setMute(view.sound.enabled)
    if (view.sound.enabled) view.sound.poke(true)
  }
  const fullscreen = $('#expand')
  fullscreen.hidden = !document.fullscreenEnabled
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    } catch {
      announce('Full screen is unavailable')
    }
  }
  document.onfullscreenchange = () => {
    const active = document.fullscreenElement
    document.body.classList.toggle('clean', !!active)
    resize()
    if (active) {
      canvas.focus({ preventScroll: true })
      announce('Click the background for controls · Esc to exit')
    }
    fullscreen.ariaLabel = fullscreen.dataset.tip = active ? 'Exit full screen' : 'Full screen'
    fullscreen.querySelector('svg').style.transform = active ? 'rotate(180deg) scale(.82)' : ''
  }
  $('#camera').onclick = () => {
    const size = renderer.getPixelRatio()
    const aspect = canvas.clientWidth / canvas.clientHeight
    const width = Math.max(
      2048,
      Math.min(3840, Math.round(Math.max(canvas.clientWidth, canvas.clientHeight) * size))
    )
    const height = Math.round(width / Math.max(aspect, 1))
    renderer.setPixelRatio(1)
    renderer.setSize(Math.round(height * aspect), height, false)
    renderer.render(scene, camera)
    canvas.toBlob((blob) => {
      if (!blob) return announce('Couldn’t save snapshot')
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'Dot-' + new Date().toISOString().replace(/[:.]/g, '-') + '.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10000)
      announce('Snapshot saved')
    })
    resize()
    renderer.render(scene, camera)
  }

  if (__TEST__) window.stage = { ...view, input }
}

try {
  start()
} catch (e) {
  $('#error').hidden = false
  $('footer').hidden = true
  $('nav').hidden = true
  console.error(e)
}
