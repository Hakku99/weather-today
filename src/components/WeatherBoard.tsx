import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { placeName, type Language, type Translate } from '../i18n'
import { nightAmount, ordinaryDay } from '../helpers/daylight'
import { formatClock } from '../helpers/weatherData'
import PixelIcon from './PixelIcon'
import { CLIPS } from '../studio/presenter'
import clips from '../studio/art/hair-clips.png'
import type { Day, Hour, Location, Sky, Weather } from '../types/weather'

const clipStyle = (sky: Sky | 'moon'): CSSProperties => ({
  backgroundImage: `url(${clips})`, backgroundPosition: `${CLIPS.indexOf(sky) / (CLIPS.length - 1) * 100}% 0`,
})
const degrees = (value: number | null) => value === null ? '--' : `${Math.round(value)}°`

function weekday(date: string, language: Language) {
  // The date is already local to the city, so format it without shifting the time zone.
  return new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-GB', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

type DataProps = { weather: Weather; selected: number; onSelect: (index: number) => void; favorite: boolean; onFavorite: () => void; language: Language; t: Translate }

function WeatherData({ weather, selected, onSelect, favorite, onFavorite, language, t }: DataProps) {
  const observationId = useId()
  // A new search unmounts the data, so every result starts with the overview.
  const [hourly, setHourly] = useState(false)
  const viewButton = useRef<HTMLButtonElement>(null)
  // Escape leads back to the overview from anywhere on the page.
  useEffect(() => {
    if (!hourly) return
    const back = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return
      // The hours disappear, so a focus inside them moves to the button that opens them.
      if (document.activeElement?.closest('.hours')) viewButton.current?.focus()
      setHourly(false)
    }
    window.addEventListener('keydown', back)
    return () => window.removeEventListener('keydown', back)
  }, [hourly])
  const day = weather.days[selected] ?? weather.days[0]
  const isToday = day === weather.days[0]
  const { observation, sun, utcOffset } = weather
  const place = placeName(weather.location, language)
  const showSun = sun !== null && utcOffset !== null
  const orMissing = (value: number | null, unit: string) => value === null ? t('N/A') : `${Math.round(value)}${unit}`

  return (
    <>
      <header className="flex items-center justify-between gap-x-[1em] max-md:flex-wrap border-b-2 border-line pb-[.3em]">
        <h2 className="min-w-0 flex-1 truncate text-[1.33em]" title={place}>{place}</h2>
        <p className="ml-auto shrink-0 text-soft max-md:order-last max-md:ml-0 max-md:w-full">
          {isToday ? (
            <span title={observation ?? undefined} aria-describedby={observation ? observationId : undefined}>
              {weather.observationDisplay ?? t('Observation time unavailable')}
            </span>
          ) : `${weekday(day.date, language)} ${day.date}`}
          {observation && <span id={observationId} className="sr-only">{observation}</span>}
        </p>
        <button type="button" aria-pressed={favorite} onClick={onFavorite} title={t(favorite ? 'Remove {place} from favorites' : 'Add {place} to favorites', { place })}
          aria-label={t('Favorite {place}', { place })}
          className="flex shrink-0 cursor-pointer items-center gap-[.3em] border-2 border-line bg-chosen px-[.4em] hover:border-ink max-md:min-h-11 [&>svg]:text-star md:[&>svg]:size-[1.2em]">
          <PixelIcon name={favorite ? 'starred' : 'star'} />{t('Favorite')}
        </button>
      </header>
      <div className="beside-presenter flex flex-col gap-y-[.6em] py-[.5em] md:flex-1">
        {/* Both views share one cell, so switching never moves the row below. */}
        <div className="grid grow grid-cols-[minmax(0,1fr)] items-center *:[grid-area:1/1] max-md:min-h-[7.2em]">
          <div style={{ visibility: hourly ? 'hidden' : undefined }} className="grid grid-cols-[1fr_auto] items-center gap-x-[1.2em] gap-y-[.6em] max-[22rem]:grid-cols-1">
            <div className="flex min-w-0 items-center gap-x-[.8em] max-md:flex-wrap">
              <p className="text-[3.4em] leading-none max-[22rem]:text-[2.4em]">{Math.round(day.temperature)}°<span className="align-top text-[.45em]">C</span></p>
              <div>
                <p className="text-[1.33em]">{t(day.category)}</p>
                <p className="text-soft">
                  <span className="whitespace-nowrap">{t('High')} <span>{orMissing(day.maximum, '°')}</span></span>{' '}
                  <span className="whitespace-nowrap">{t('Low')} <span>{orMissing(day.minimum, '°')}</span></span>
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-[1fr_auto] gap-x-[.8em] gap-y-[.15em]">
              {([['Feels like', orMissing(day.feelsLike, '°')], ['Humidity', orMissing(day.humidity, '%')],
                ['Wind', orMissing(day.wind, ' m/s')], ['Rain chance', orMissing(day.rainChance, '%')]] as const).map(([label, value]) => (
                <div key={label} className="contents"><dt className="text-soft">{t(label)}</dt><dd className="text-right">{value}</dd></div>
              ))}
            </dl>
          </div>
          {hourly && <HourList hours={day.hours} weather={weather} t={t}
            onNext={selected < weather.days.length - 1 ? () => onSelect(selected + 1) : undefined} />}
        </div>
        {(showSun || day.hours.length > 0) && (
          <div className="flex flex-wrap items-center gap-x-[1.2em] gap-y-[.6em] border-t-2 border-line pt-[.6em]">
            {showSun && (
              <dl className="flex flex-wrap gap-x-[1.2em] max-md:grow max-md:justify-between">
                {([['Sunrise', sun.sunrise], ['Sunset', sun.sunset]] as const).map(([label, time]) => (
                  <div key={label} className="flex gap-x-[.6em]">
                    <dt className="text-soft">{t(label)}</dt><dd className="whitespace-nowrap">{formatClock(time, utcOffset)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {day.hours.length > 0 && (
              <button ref={viewButton} type="button" onClick={() => setHourly(!hourly)}
                className="ml-auto cursor-pointer border-2 border-line bg-chosen px-[.6em] hover:border-ink max-md:min-h-11 max-md:w-full">
                {hourly ? <><span aria-hidden="true">&lt; </span>{t('Back')}</> : <>{t('Hourly')}<span aria-hidden="true"> &gt;</span></>}
              </button>
            )}
          </div>
        )}
      </div>
      <ul aria-label={t('Forecast')} className="beside-presenter grid grid-cols-5 gap-[.3em] max-[22rem]:gap-0 max-[22rem]:text-sm">
        {weather.days.map((item, index) => (
          <DayButton key={item.date} day={item} pressed={index === selected} onSelect={() => onSelect(index)}
            name={index === 0 ? t('Today') : weekday(item.date, language)} t={t} />
        ))}
      </ul>
    </>
  )
}

/** One column per hour. It scrolls sideways, also with the arrow keys. */
function HourList({ hours, weather, onNext, t }: { hours: Hour[]; weather: Weather; onNext: (() => void) | undefined; t: Translate }) {
  const scroller = useRef<HTMLDivElement>(null)
  // A newly picked day starts at its first hour.
  useLayoutEffect(() => { scroller.current!.scrollLeft = 0 }, [hours])
  const offset = weather.utcOffset ?? 0
  const sun = weather.sun ?? ordinaryDay(offset)
  return (
    <div ref={scroller} role="group" aria-label={t('Hourly forecast')} tabIndex={0} className="hours relative overflow-x-auto overflow-y-hidden">
      <div className="flex w-max items-center pb-[.15em]">
        <ol className="flex">
          {hours.map(({ time, sky, category, temperature, rainChance }) => (
            <li key={time} className="grid w-[3.4em] justify-items-center">
              <span className="text-soft">{new Date((time + offset) * 1000).toISOString().slice(11, 16)}</span>
              <span role="img" aria-label={t(category)} className="aspect-[32/28] w-[2em] md:w-[1.6em] bg-[length:700%_auto] [image-rendering:pixelated]"
                style={clipStyle(sky === 'clear' && nightAmount(time, sun) > .5 ? 'moon' : sky)} />
              <span>{degrees(temperature)}</span>
              <span className="text-soft"><span className="sr-only">{t('Rain chance')} </span>{rainChance === null ? '--' : `${rainChance}%`}</span>
            </li>
          ))}
        </ol>
        {/* The new day starts out of sight of this button, so the focus moves to its hours. */}
        {onNext && (
          <button type="button" onClick={() => { scroller.current?.focus(); onNext() }}
            className="mx-[.6em] cursor-pointer border-2 border-line bg-chosen px-[.6em] whitespace-nowrap hover:border-ink max-md:min-h-11">
            {t('Next day')}<span aria-hidden="true"> &gt;</span>
          </button>
        )}
      </div>
    </div>
  )
}

function DayButton({ day, name, pressed, onSelect, t }: { day: Day; name: string; pressed: boolean; onSelect: () => void; t: Translate }) {
  return (
    <li>
      <button type="button" aria-pressed={pressed} onClick={onSelect}
        aria-label={`${name}, ${t(day.category)}, ${t('High')} ${degrees(day.maximum)}, ${t('Low')} ${degrees(day.minimum)}`}
        className="grid w-full cursor-pointer justify-items-center border-2 border-transparent py-[.2em] hover:border-line aria-pressed:border-line aria-pressed:bg-chosen">
        <span>{name}</span>
        <span className="aspect-[32/28] w-full max-w-[3.5em] bg-[length:700%_auto] [image-rendering:pixelated]" style={clipStyle(day.sky)} />
        <span className="flex justify-center gap-x-[.5em] text-soft max-md:flex-col max-md:items-center"><span>{degrees(day.maximum)}</span><span>{degrees(day.minimum)}</span></span>
      </button>
    </li>
  )
}

const Notice = ({ children }: { children: ReactNode }) => (
  <p className="m-auto border-2 border-line bg-panel px-[1em] py-[.5em] text-[1.6em]">{children}</p>
)

type Props = Omit<DataProps, 'weather'> & {
  phase: 'idle' | 'loading' | 'choosing' | 'success' | 'error'
  weather: Weather | null
  candidates: Location[]
  onChoose: (location: Location) => void
}

/** The studio's big screen. It overlays the canvas, and moves below it on small screens. */
export default function WeatherBoard({ phase, weather, candidates, onChoose, ...data }: Props) {
  const { t, language } = data
  return (
    <section aria-label={t('Current weather')} data-phase={phase}
      className="board flex flex-col justify-between bg-panel p-4 text-ink md:absolute md:bg-transparent md:p-0">
      {weather ? <WeatherData weather={weather} {...data} /> : phase === 'choosing' ? (
        <>
          <h2 className="border-b-2 border-line pb-[.3em] text-[1.33em]">{t('Choose a location')}</h2>
          <ul className="beside-presenter my-auto grid gap-[.4em]">
            {candidates.map((location) => (
              <li key={`${location.countryCode}:${location.latitude}:${location.longitude}`}>
                <button type="button" onClick={() => onChoose(location)}
                  className="w-full cursor-pointer border-2 border-line bg-chosen px-[.6em] py-[.3em] text-left hover:border-ink max-md:min-h-11">
                  {placeName(location, language)}{location.state ? ` · ${location.state}` : ''}{' '}
                  <span className="text-soft">{location.latitude.toFixed(2)}, {location.longitude.toFixed(2)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : <Notice>{t(phase === 'loading' ? 'Tuning in...' : phase === 'error' ? 'No signal' : 'Search a city')}</Notice>}
    </section>
  )
}
