import { useEffect, useRef, type ReactNode } from 'react'
import type { Translate } from '../i18n'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { createStage, type Scene, type Stage } from '../studio/stage'
import type { Action } from '../studio/presenter'

type Props = {
  scene: Scene
  /** Played whenever `cue` changes, so the same action can run twice in a row. */
  action: Action
  cue: unknown
  t: Translate
  children: ReactNode
}

export default function Studio({ scene, action, cue, t, children }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<Stage | null>(null)
  // On small screens the panel moves below the studio, so the canvas shows the headline itself.
  const compact = useMediaQuery('(max-width: 767px)')
  const { sky, night, dark, screen } = scene
  const headline = compact ? scene.headline : null
  const latest = useRef<Scene>({ sky, night, dark, screen, headline })

  useEffect(() => {
    stage.current = createStage(canvas.current!, latest.current)
    return () => { stage.current?.destroy(); stage.current = null }
  }, [])
  useEffect(() => {
    latest.current = { sky, night, dark, screen, headline }
    stage.current?.update(latest.current)
  }, [sky, night, dark, screen, headline])
  useEffect(() => { stage.current?.act(action) }, [action, cue])

  return (
    <div className="studio relative mx-auto w-full border-4 border-frame bg-panel">
      {/* Phones get a close-up: the 360x240 studio pixels from (164, 72), about one CSS pixel each. */}
      <div className="relative overflow-clip max-md:aspect-3/2">
        <canvas ref={canvas} width="544" height="312" className="block w-full [image-rendering:pixelated] max-md:absolute max-md:bottom-0 max-md:left-[calc(-164/360*100%)] max-md:w-[calc(544/360*100%)] max-md:max-w-none"
          role="img" aria-label={t('Weather studio with a presenter. The windows show the weather.')} />
        <button type="button" className="absolute top-[24%] left-[57%] h-[65%] w-[32%] cursor-pointer md:top-[38%] md:left-[70%] md:h-[50%] md:w-[16%]"
          aria-label={t('Say hello to the presenter')} onClick={() => stage.current?.act('jump')}
          onPointerEnter={event => { if (event.pointerType !== 'touch') stage.current?.hover() }} />
      </div>
      {children}
    </div>
  )
}
