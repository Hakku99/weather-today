import { useId, type CSSProperties, type ReactNode } from 'react'
import { placeName, type Language, type Translate } from '../i18n'
import { formatClock } from '../helpers/weatherData'
import PixelIcon from './PixelIcon'
import { CLIPS } from '../studio/presenter'
import clips from '../studio/art/hair-clips.png'
import type { Day, Location, Sky, Weather } from '../types/weather'

const clipStyle = (sky: Sky): CSSProperties => ({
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
  const day = weather.days[selected] ?? weather.days[0]
  const isToday = day === weather.days[0]
  const { observation, sun, utcOffset } = weather
  const place = placeName(weather.location, language)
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
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-[1.2em] gap-y-[.6em] py-[.5em] max-[22rem]:grid-cols-1 md:flex-1 md:grid-cols-[1fr_auto_4.9em] md:py-[.35em]">
        <div className="flex min-w-0 items-center gap-x-[.8em]">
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
        {/* Above the presenter's head on the studio screen, so it has to stay short and at the top. */}
        {sun && utcOffset !== null && (
          <dl className="flex flex-wrap justify-between gap-x-[1em] max-md:col-span-full max-md:border-t-2 max-md:border-line max-md:pt-[.6em] md:flex-col md:self-start md:leading-[1.1]">
            {([['Sunrise', sun.sunrise], ['Sunset', sun.sunset]] as const).map(([label, time]) => (
              <div key={label} className="flex gap-x-[.6em] md:flex-col">
                <dt className="text-soft">{t(label)}</dt><dd className="whitespace-nowrap">{formatClock(time, utcOffset)}</dd>
              </div>
            ))}
          </dl>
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
