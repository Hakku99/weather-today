import { useRef, useState } from 'react'
import Favorites from './components/Favorites'
import PixelIcon from './components/PixelIcon'
import SearchForm from './components/SearchForm'
import SearchHistory from './components/SearchHistory'
import Studio from './components/Studio'
import WeatherBoard from './components/WeatherBoard'
import { nightAmount, ordinaryDay } from './helpers/daylight'
import { formatTemperature } from './helpers/weatherData'
import { useFavorites } from './hooks/useFavorites'
import { useHistory } from './hooks/useHistory'
import { useMinute } from './hooks/useMinute'
import { useLanguage } from './hooks/useLanguage'
import { useSound } from './hooks/useSound'
import { useTheme } from './hooks/useTheme'
import { useWeatherSearch } from './hooks/useWeatherSearch'
import { placeName } from './i18n'
import { weatherService, type WeatherService } from './services/weather'
import { adviceFor } from './studio/lines'
import type { Action } from './studio/presenter'
import { ambienceOf } from './studio/sound'
import type { Screen } from './studio/stage'
import type { Weather } from './types/weather'
import './styles/app.css'

const REACTIONS = { idle: 'idle', loading: 'idle', choosing: 'talk', success: 'show', error: 'dizzy' } satisfies Record<string, Action>
const LINES = {
  idle: 'Welcome! Which city shall we look at?', loading: 'One moment, finding the channel.',
  choosing: 'Several places share that name. Which one?', error: 'Hmm, I could not get a picture.',
}

export default function App({ service = weatherService }: { service?: WeatherService }) {
  const history = useHistory()
  const { favorites, isFavorite, toggle, warning: favoritesWarning } = useFavorites()
  const { theme, warning, choose } = useTheme()
  const { language, t, choose: chooseLanguage } = useLanguage()
  const search = useWeatherSearch(service, history.append)
  const clearButton = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const { phase, weather, place, values, message, announcement } = search.state

  // A picked day belongs to one result; a new result starts at today again.
  const [picked, setPicked] = useState<{ weather: Weather | null; index: number }>({ weather: null, index: 0 })
  const selected = picked.weather === weather ? picked.index : 0
  const day = weather?.days[selected]

  const screen: Screen = phase === 'loading' ? 'static' : phase === 'error' ? 'bars' : 'data'
  const cue = day ?? phase
  // The sky follows the clock: at the shown city, or where the visitor is until there is one.
  const now = useMinute()
  const utcOffset = weather ? weather.utcOffset ?? 0 : -60 * new Date(now * 1000).getTimezoneOffset()
  const night = nightAmount(now, weather?.sun ?? ordinaryDay(utcOffset))
  const sound = useSound(ambienceOf(screen, day?.sky, night), cue)
  const dark = theme === 'dark'
  const nextTheme = dark ? 'light' : 'dark'
  const words = place ? { ...values, place: placeName(place, language) } : values

  return (
    <main data-favorites={favorites.length > 0} className="min-h-svh bg-page px-3 py-4 text-page-ink transition-colors duration-700 sm:px-6" data-theme={theme}>
      <div className="mx-auto max-w-[var(--studio-width)]">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
          <h1 className="flex min-h-12 items-center text-2xl max-md:order-1">{t("Today's Weather")}</h1>
          <SearchForm value={search.input} feedback={t(message, words)} announcement={t(announcement, words)}
            warnings={[history.warning, favoritesWarning, warning, sound.warning].filter(Boolean).map(text => t(text))}
            invalid={search.state.invalid} loading={search.loading} searching={search.loading && search.state.replayId === null && !search.state.locating}
            locating={search.state.locating}
            input={input} clearButton={clearButton} t={t}
            onChange={search.change} onSearch={() => { void search.search() }} onLocate={() => { void search.locate() }} onClear={search.clear} />
          <div className="flex gap-2 max-md:order-2 max-md:ml-auto">
            {/* The system font avoids downloading the large Chinese font for one label. */}
            <button type="button" className="key font-system" lang={language === 'zh' ? 'en' : 'zh-CN'}
              onClick={() => chooseLanguage(language === 'zh' ? 'en' : 'zh')}>{language === 'zh' ? 'English' : '中文'}</button>
            <button type="button" className="key" aria-label={t('Toggle dark mode')} aria-pressed={dark}
              title={t(`Switch to ${nextTheme} theme`)} onClick={() => choose(nextTheme)}><PixelIcon name={dark ? 'moon' : 'sun'} /></button>
          </div>
        </div>
        <Favorites favorites={favorites} loading={search.loading} onShow={location => search.show(location)} onRemove={toggle} language={language} t={t} />
        <Studio t={t} action={REACTIONS[phase]} cue={cue}
          scene={{
            sky: day?.sky ?? 'clear', night, dark, headline: day ? formatTemperature(day.temperature) : null,
            screen,
          }}>
          <WeatherBoard phase={phase} weather={weather} selected={selected} candidates={search.state.candidates} language={language} t={t}
            favorite={weather !== null && isFavorite(weather.location)} onFavorite={() => { if (weather) toggle(weather.location) }}
            onSelect={(index) => setPicked({ weather, index })}
            onChoose={(location) => { if (search.select(location)) clearButton.current?.focus() }} />
          <p className="border-frame bg-caption px-4 py-2 text-lg text-caption-ink max-md:flex max-md:min-h-17 max-md:items-center max-md:border-t-4 max-md:pr-18 md:absolute md:bottom-[3%] md:left-[21%] md:max-w-[46%] md:border-3">
            {t(day ? adviceFor(day) : phase === 'success' ? LINES.idle : LINES[phase])}
          </p>
          <button type="button" className="key absolute right-2 bottom-2 px-0" aria-label={t('Weather sounds')} aria-pressed={sound.on}
            title={t(sound.on ? 'Turn weather sounds off' : 'Turn weather sounds on')} onClick={sound.toggle}><PixelIcon name={sound.on ? 'sound' : 'muted'} /></button>
        </Studio>
        <SearchHistory records={history.records} loading={search.loading} replayId={search.state.replayId} language={language} t={t}
          input={input} onReplay={(event) => search.show(event.location, event.id)} onDelete={history.remove} isFavorite={isFavorite} onFavorite={toggle} />
        <footer className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-2 text-sm">
          <p>{t('Weather data ©')} <a className="underline" href="https://openweathermap.org/">OpenWeather</a>, <a className="underline" href="https://open-meteo.com/">Open-Meteo</a> (<a className="underline" href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0</a>)</p>
          <p className="flex gap-4">
            <a className="underline" href="https://github.com/Hakku99/weather-today" target="_blank" rel="noopener noreferrer">GitHub</a>
            <a className="underline" href="https://ko-fi.com/hakku99" target="_blank" rel="noopener noreferrer">{t('Buy me a coffee')}</a>
            <button type="button" className="-m-3 cursor-pointer p-3 underline" popoverTarget="privacy">{t('Privacy')}</button>
          </p>
          {/* A popover, because a taller page would push the favorites out of view after a reload. */}
          <div id="privacy" popover="auto" role="dialog" aria-labelledby="privacy-title" className="m-auto max-h-[90svh] w-[min(36rem,calc(100%-1.5rem))] overflow-y-auto border-3 border-frame bg-panel p-5 text-base text-ink">
            <div className="space-y-3">
              <h2 id="privacy-title" className="text-xl">{t('Privacy')}</h2>
              <p>{t('Searches go through our server, hosted on Vercel, to OpenWeather. The coordinates of the place you view also go to Open-Meteo.')}</p>
              <p>{t('Your location is used only when you press "Use my location". It is rounded to about one kilometre and sent to OpenWeather to find your city. If your device cannot provide it, the approximate location of your IP address is used instead.')}</p>
              <p>{t('Search history, favorites and settings are stored only in this browser. This site has no accounts, ads or tracking.')}</p>
              <button type="button" className="key" popoverTarget="privacy" popoverTargetAction="hide">{t('Close')}</button>
            </div>
          </div>
        </footer>
      </div>
    </main>
  )
}
