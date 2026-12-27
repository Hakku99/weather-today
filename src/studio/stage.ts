import type { Sky } from '../types/weather'
import cameraDay from './art/camera-day.png'
import cameraNight from './art/camera-night.png'
import glass from './art/glass.png'
import hairClips from './art/hair-clips.png'
import presenter from './art/presenter.png'
import skylineDay from './art/skyline-day.png'
import skylineNight from './art/skyline-night.png'
import studioDay from './art/studio-day.png'
import studioNight from './art/studio-night.png'
import { CLIP, CLIPS, FRAME, frameIndex, headOffset, isOver, isPastime, onSpiral, pastimeDelay, pickPastime, poseAt, SPIRAL, weatherPastime, type Action, type Frame, type Pastime } from './presenter'
import { boltAt, drawGlass, drawSky, HEIGHT, WIDTH } from './sky'

export type Screen = 'data' | 'static' | 'bars'
export type Scene = {
  sky: Sky
  /** 0 is day, 1 is night. Follows the time at the location, not the theme. */
  night: number
  /** The theme of the page, which the screen shares. */
  dark: boolean
  screen: Screen
  /** Shown on the canvas screen when the data panel sits below the studio. */
  headline: string | null
}
export type Stage = { update: (scene: Scene) => void; act: (action: Action) => void; hover: () => void; destroy: () => void }

const ART = {
  cameraDay, cameraNight, glass, hairClips, presenter, skylineDay, skylineNight, studioDay, studioNight,
}
type Art = Record<keyof typeof ART, HTMLImageElement>

const SCREEN = { x: 128, y: 34, width: 302, height: 176 }
const PRESENTER = { x: 428, y: 277 }
const CAMERAS = [{ x: 78, y: 196, flip: 1 }, { x: 492, y: 200, flip: -1 }] as const
const NAP_AFTER = 45
/** How often a strike of lightning makes her cover her ears. */
const FLINCH_CHANCE = .4
const FALLING: ReadonlySet<Sky> = new Set(['rain', 'thunder', 'snow'])
const DIM: Partial<Record<Sky, number>> = { rain: .07, thunder: .13, mist: .03, snow: .02 }
/** Grey snow for the loading screen, as RGB. */
const STATIC = [[42, 49, 88], [86, 96, 142], [139, 149, 189], [201, 209, 234]] as const
/** Clouds, stars and static change this many times a second, so the backdrop is only redrawn that often. */
const BACKDROP_RATE = 14
/** Milliseconds between frames. Screens up to 90 Hz draw every frame, faster ones every second or third. */
const FRAME_GAP = 10.5
const BARS = ['#d8dce8', '#e8d04a', '#4fc3d8', '#58b868', '#c860b8', '#d8505a', '#4a62c8']

async function loadArt(): Promise<Art> {
  const entries = await Promise.all(Object.entries(ART).map(async ([name, source]) => {
    const image = new Image()
    image.src = source
    await image.decode()
    return [name, image] as const
  }))
  return Object.fromEntries(entries) as Art
}

export function createStage(canvas: HTMLCanvasElement, first: Scene): Stage {
  const ctx = canvas.getContext('2d')
  const createLayer = (width: number, height: number) => {
    const layer = document.createElement('canvas')
    layer.width = width
    layer.height = height
    return layer.getContext('2d')
  }
  const glassCtx = createLayer(WIDTH, HEIGHT)
  const backCtx = createLayer(WIDTH, HEIGHT)
  // One pixel for every 2x2 dot of static.
  const staticCtx = createLayer(SCREEN.width / 2, SCREEN.height / 2)
  // Without a canvas the page still works: every fact is in the HTML panel.
  if (!ctx || !glassCtx || !backCtx || !staticCtx) return { update() {}, act() {}, hover() {}, destroy() {} }

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const seconds = () => performance.now() / 1000
  let scene = first
  let night = first.night
  let art: Art | null = null
  let action: Action = 'idle'
  let actionStart = 0
  let clipStart = -Infinity
  let lastActive = seconds()
  let lastPastime: Pastime | null = null
  let lastStrike = -Infinity
  let nextPastime = lastActive + pastimeDelay(Math.random())
  let request = 0
  let lastFrame = -Infinity
  /** What the backdrop shows now. */
  let drawn: { scene: Scene; night: number; tick: number } | null = null
  let destroyed = false

  function drawScreen(clock: number) {
    const { x, y, width, height } = SCREEN
    if (scene.screen === 'static') {
      const tick = motion.matches ? 0 : Math.floor(clock * BACKDROP_RATE)
      const dots = staticCtx!.createImageData(width / 2, height / 2)
      for (let i = 0, row = 0; row < height; row += 2) {
        for (let column = 0; column < width; column += 2, i += 4) {
          // Cheap integer hash: grey snow that changes every tick.
          const hash = Math.imul((row * 151 + column) ^ (tick * 7919), 0x9e3779b1) >>> 24
          dots.data.set(STATIC[hash & 3]!, i)
          dots.data[i + 3] = 255
        }
      }
      staticCtx!.putImageData(dots, 0, 0)
      backCtx!.drawImage(staticCtx!.canvas, x, y, width, height)
      return
    }
    if (scene.screen === 'bars') {
      BARS.forEach((color, i) => {
        backCtx!.fillStyle = color
        backCtx!.fillRect(x + Math.round(i * width / BARS.length), y, Math.ceil(width / BARS.length), height)
      })
      return
    }
    backCtx!.fillStyle = scene.dark ? '#1c265c' : '#e8f3ff'
    backCtx!.fillRect(x, y, width, height)
    backCtx!.fillStyle = scene.dark ? '#212d68' : '#dbeafc'
    for (let row = 2; row < height; row += 4) backCtx!.fillRect(x, y + row, width, 1)
    if (scene.headline === null || !art) return
    // Between the left edge of the close-up on phones and the presenter.
    backCtx!.drawImage(art.hairClips, clipCell() * CLIP.width, 0, CLIP.width, CLIP.height, x + 52, y + 74, CLIP.width * 2, CLIP.height * 2)
    backCtx!.fillStyle = scene.dark ? '#fff6dc' : '#14234f'
    backCtx!.font = '48px "Fusion Pixel 12px Proportional SC", sans-serif'
    backCtx!.textBaseline = 'middle'
    backCtx!.fillText(scene.headline, x + 124, y + 105, 96)
  }

  const clipOf = ({ sky, night }: Scene) => sky === 'clear' && night > .5 ? 'moon' : sky
  const clipCell = () => CLIPS.indexOf(clipOf(scene))

  /** A light symbol with a dark outline, so it stands out from the window by day and by night. */
  function drawSymbol(color: string, left: number, top: number, parts: readonly (readonly [number, number, number, number])[]) {
    ctx!.fillStyle = '#14183a'
    for (const [x, y, w, h] of parts) ctx!.fillRect(left + x - 1, top + y - 1, w + 2, h + 2)
    ctx!.fillStyle = color
    for (const [x, y, w, h] of parts) ctx!.fillRect(left + x, top + y, w, h)
  }

  function drawSpirals(headX: number, headY: number, clock: number) {
    const { radius, left, right, y } = SPIRAL
    // Twelve steps a turn, like the other hand-made frames.
    const turns = Math.floor(clock * 10) / 12
    ctx!.fillStyle = '#14183a'
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (!onSpiral(dx, dy, turns)) continue
        ctx!.fillRect(PRESENTER.x + left + headX + dx, PRESENTER.y + y + headY + dy, 1, 1)
        ctx!.fillRect(PRESENTER.x + right + headX + dx, PRESENTER.y + y + headY + dy, 1, 1)
      }
    }
  }

  /** Stars and question marks circle her head: one half of the ring passes behind it, the other in front. */
  function drawConfusion(headX: number, headY: number, clock: number, front: boolean) {
    for (let i = 0; i < 4; i++) {
      const angle = (clock / 3.6 + i / 4) * 2 * Math.PI
      if (Math.sin(angle) >= 0 !== front) continue
      const left = Math.round(PRESENTER.x + headX + 50 * Math.cos(angle)) - 4
      const top = Math.round(PRESENTER.y - 151 + headY + 9 * Math.sin(angle)) - 5
      if (i % 2) drawSymbol('#fff3d6', left, top, [[1, 0, 5, 2], [0, 1, 2, 3], [5, 1, 2, 3], [3, 4, 3, 2], [3, 5, 2, 2], [3, 9, 2, 2]])
      else drawSymbol('#ffd65c', left, top, [[4, 0, 1, 2], [3, 2, 3, 1], [0, 3, 9, 2], [1, 5, 7, 1], [2, 6, 5, 1], [1, 7, 3, 1], [5, 7, 3, 1], [1, 8, 1, 1], [7, 8, 1, 1]])
    }
  }

  function drawExtras(frame: Frame, lift: number, now: number) {
    const { x, y } = PRESENTER
    if (frame === 'startled') drawSymbol('#ffd65c', x + 50, y - 154 - lift, [[0, 0, 5, 12], [0, 15, 5, 5]])
    if (frame.startsWith('puzzled')) {
      drawSymbol('#ffd65c', x + 48, y - 160, [[2, 0, 7, 2], [0, 2, 3, 3], [8, 2, 3, 5], [5, 7, 4, 2], [5, 9, 2, 3], [5, 14, 2, 2]])
    }
    if (frame.startsWith('nap')) {
      for (let i = 0; i < 3; i++) {
        const p = (now / 2.4 + i / 3) % 1
        const size = [7, 9, 11][Math.floor(p * 3)]!
        const diagonal = Array.from({ length: size - 2 }, (_, k) => [size - 2 - k, k + 1, 2, 1] as const)
        drawSymbol('#fff3d6', Math.round(x + 44 + p * 18), Math.round(y - 140 - p * 34), [[0, 0, size, 2], [0, size - 2, size, 2], ...diagonal])
      }
    }
  }

  /** She breathes for a while before the next pastime. */
  function rest(from: number) {
    nextPastime = from + pastimeDelay(Math.random())
  }

  /** What the weather pastimes need around her: drops on her palm, glints of sun, or her breath. */
  function drawWeatherProps(elapsed: number) {
    const { x, y } = PRESENTER
    if (action === 'catchRain' && elapsed > .5) {
      for (let i = 0; i < 2; i++) {
        const p = (elapsed / .7 + i / 2) % 1
        const left = x + 41 + i * 6
        if (p < .8) drawSymbol('#7cc4ff', left, Math.round(y - 126 + p * 52), [[2, 0, 1, 2], [1, 2, 3, 1], [0, 3, 5, 3], [1, 6, 3, 1]])
        else drawSymbol('#c4e6ff', left - 1, y - 80, [[0, 0, 2, 2], [5, 0, 2, 2]])
      }
    }
    if (action === 'shadeEyes') {
      for (let i = 0; i < 3; i++) {
        const p = (elapsed / 1.2 + i / 3) % 1
        const arm = p < .25 || p > .75 ? 1 : 2
        drawSymbol('#ffe07a', x + [50, 60, 47][i]!, y - [128, 112, 146][i]!, [[-arm, 0, arm * 2 + 1, 1], [0, -arm, 1, arm * 2 + 1]])
      }
    }
    if (action === 'warmHands') {
      const p = elapsed / 1.5 % 1
      const size = 4 + Math.floor(p * 4)
      ctx!.globalAlpha = 1 - p * p
      ctx!.fillStyle = '#f4fbff'
      // Down on her hands, where it spreads to both sides.
      for (const side of [-1, 0, 1]) {
        const left = Math.round(x + 1 + side * (2 + p * 9) - size / 2)
        const top = Math.round(y - 85 + p * 9 - (side ? 0 : 1))
        ctx!.fillRect(left + 1, top, size - 2, size)
        ctx!.fillRect(left, top + 1, size, size - 2)
      }
      ctx!.globalAlpha = 1
    }
  }

  /** Two notes at a time drift up beside her, in turn a quaver and a pair. */
  function drawNotes(elapsed: number) {
    for (let i = 0; i < 3; i++) {
      const age = elapsed - i * 1.1
      if (age < 0 || age > 1.7) continue
      const left = Math.round(PRESENTER.x + 46 + age * 7 + 2 * Math.sin(age * 5))
      const top = Math.round(PRESENTER.y - 134 - age * 16)
      if (i % 2) drawSymbol('#a9f0ff', left, top, [[3, 0, 8, 2], [3, 2, 1, 7], [10, 2, 1, 6], [0, 8, 4, 3], [7, 7, 4, 3]])
      else drawSymbol('#ffd65c', left, top, [[3, 0, 2, 9], [5, 1, 2, 2], [6, 3, 2, 2], [0, 8, 5, 3]])
    }
  }

  function drawPresenter(images: Art, now: number, clock: number) {
    const { x, y } = PRESENTER
    const { frame, lift } = poseAt(action, now - actionStart, clock, motion.matches)
    ctx!.fillStyle = 'rgb(60 40 90 / 28%)'
    for (let row = -5; row <= 5; row++) {
      const half = Math.round((34 - lift * .3) * Math.sqrt(1 - row * row / 30))
      ctx!.fillRect(x - half, y + row - 1, half * 2, 1)
    }
    const [headX, headY] = headOffset(frame)
    if (action === 'dizzy') drawConfusion(headX, headY, clock, false)
    ctx!.drawImage(images.presenter, frameIndex(frame) * FRAME.width, 0, FRAME.width, FRAME.height,
      x - FRAME.footX, y - FRAME.footY - lift, FRAME.width, FRAME.height)

    if (action === 'dizzy') drawSpirals(headX, headY, clock)
    const age = motion.matches ? Infinity : now - clipStart
    const pop = age < .36 ? Math.round(5 * Math.sin(age / .36 * Math.PI)) : 0
    const left = x + CLIP.x + headX
    const top = y + CLIP.y - lift + headY - pop
    ctx!.drawImage(images.hairClips, clipCell() * CLIP.width, 0, CLIP.width, CLIP.height, left, top, CLIP.width, CLIP.height)
    if (age < .6) {
      ctx!.fillStyle = '#fff6c8'
      for (let k = 0; k < 6; k++) {
        const radius = 12 + age * 26
        const angle = k * Math.PI / 3 + .5
        ctx!.fillRect(Math.round(left + 16 + radius * Math.cos(angle)), Math.round(top + 14 + radius * .8 * Math.sin(angle)), 2, 2)
      }
    }
    if (action === 'dizzy') drawConfusion(headX, headY, clock, true)
    if (action === 'hum' && !motion.matches) drawNotes(now - actionStart)
    if (!motion.matches) drawWeatherProps(now - actionStart)
    drawExtras(frame, lift, now)
  }

  function drawCameras(images: Art, now: number) {
    const live = motion.matches || now % 1.6 < 1
    for (const { x, y, flip } of CAMERAS) {
      ctx!.fillStyle = 'rgb(30 25 70 / 22%)'
      for (let row = -3; row <= 3; row++) {
        const half = Math.round(20 * Math.sqrt(1 - row * row / 12))
        ctx!.fillRect(x - half, y + 100 + row, half * 2, 1)
      }
      ctx!.save()
      ctx!.translate(x, y)
      ctx!.scale(flip, 1)
      blend(ctx!, images.cameraDay, images.cameraNight, -20)
      ctx!.fillStyle = live ? '#ff4a5e' : '#7a2140'
      ctx!.fillRect(-8, -1, 3, 3)
      ctx!.restore()
    }
  }

  function blend(target: CanvasRenderingContext2D, day: HTMLImageElement, dark: HTMLImageElement, x = 0) {
    target.drawImage(day, x, 0)
    if (!night) return
    target.globalAlpha = night
    target.drawImage(dark, x, 0)
    target.globalAlpha = 1
  }

  function drawBackdrop(images: Art, clock: number, still: boolean) {
    backCtx!.imageSmoothingEnabled = false
    drawScreen(clock)
    drawSky(backCtx!, scene.sky, night, clock, still)
    blend(backCtx!, images.skylineDay, images.skylineNight)
    blend(backCtx!, images.studioDay, images.studioNight)
  }

  function drawWindows(images: Art, clock: number, bolt: number | null) {
    drawGlass(glassCtx!, scene.sky, night, clock, bolt)
    glassCtx!.globalCompositeOperation = 'destination-in'
    glassCtx!.drawImage(images.glass, 0, 0)
    glassCtx!.globalCompositeOperation = 'source-over'
  }

  function draw(time: number) {
    request = 0
    if (destroyed || !art) return
    const still = motion.matches
    if (!still && time - lastFrame < FRAME_GAP) return schedule()
    lastFrame = time
    const now = seconds()
    // A fixed clock gives one representative frame when motion is reduced.
    const clock = still ? 1 : now
    night = still || Math.abs(scene.night - night) < .01 ? scene.night : night + (scene.night - night) * .07
    // Without a signal she stays dizzy, also after a jump.
    if (isOver(action, now - actionStart)) {
      // Lightning strikes more often than she rests, so flinching must not put off the other pastimes.
      if (action !== 'flinch') rest(now)
      action = scene.screen === 'bars' ? 'dizzy' : 'idle'
      actionStart = now
    }
    const bolt = scene.sky === 'thunder' && !still ? boltAt(now - clipStart) : null
    // A strike blinks twice within half a second, but she decides only once. It can wake her, but never breaks off an answer to the visitor.
    if (bolt !== null && now - lastStrike > .5) {
      lastStrike = now
      if ((action === 'idle' || action === 'nap' || isPastime(action)) && Math.random() < FLINCH_CHANCE) {
        if (isPastime(action)) rest(now)
        action = 'flinch'
        actionStart = now
      }
    }
    if (action === 'idle' && !still && now - lastActive > NAP_AFTER) { action = 'nap'; actionStart = now }
    if (action === 'idle' && !still && now >= nextPastime) {
      action = lastPastime = pickPastime(lastPastime, now - lastActive, Math.random(), weatherPastime(scene.sky, scene.night))
      actionStart = now
    }

    ctx!.imageSmoothingEnabled = false
    const tick = Math.floor(clock * BACKDROP_RATE)
    // Under reduced motion the few frames there are always draw everything, such as a font that has just loaded.
    const stale = still || drawn?.scene !== scene || drawn.night !== night || drawn.tick !== tick
    if (stale) {
      drawBackdrop(art, clock, still)
      drawn = { scene, night, tick }
    }
    // Only falling rain and snow need the glass in every frame.
    if (stale || FALLING.has(scene.sky)) drawWindows(art, clock, bolt)
    ctx!.drawImage(backCtx!.canvas, 0, 0)
    ctx!.drawImage(glassCtx!.canvas, 0, 0)
    ctx!.fillStyle = `rgb(29 42 92 / ${(DIM[scene.sky] ?? 0) * (1 - night * .5) * 100}%)`
    ctx!.fillRect(0, 0, WIDTH, SCREEN.y)
    ctx!.fillRect(0, SCREEN.y + SCREEN.height, WIDTH, HEIGHT)
    drawPresenter(art, now, clock)
    drawCameras(art, now)
    // Reduced motion needs a new frame only when an action ends.
    if (!still) schedule()
    else if (action !== 'idle' && action !== 'dizzy') window.setTimeout(schedule, 500)
  }

  const schedule = () => { if (!request && !destroyed) request = requestAnimationFrame(draw) }
  function wake() {
    lastActive = seconds()
    if (action === 'nap' || isPastime(action)) {
      action = 'idle'
      rest(lastActive)
      schedule()
    }
  }

  void loadArt().then(images => { art = images; schedule() }, () => { /* The HTML panel does not need the art. */ })
  motion.addEventListener('change', schedule)
  for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, wake)

  function act(next: Action) {
    action = next
    actionStart = seconds()
    lastActive = actionStart
    rest(actionStart)
    // Showing a forecast replays the clip change, and with it the opening lightning.
    if (next === 'show') clipStart = actionStart
    schedule()
  }

  return {
    act,
    /** She wonders what the visitor wants, but never breaks off a jump or a forecast for it. */
    hover() { if (action === 'idle' || action === 'nap' || isPastime(action)) act('puzzled') },
    update(next) {
      if (clipOf(next) !== clipOf(scene)) clipStart = seconds()
      scene = next
      schedule()
    },
    destroy() {
      destroyed = true
      cancelAnimationFrame(request)
      motion.removeEventListener('change', schedule)
      for (const type of ['pointerdown', 'keydown'] as const) window.removeEventListener(type, wake)
    },
  }
}
