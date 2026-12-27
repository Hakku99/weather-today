# Today's Weather

[![CI](https://github.com/Hakku99/weather-today/actions/workflows/ci.yml/badge.svg)](https://github.com/Hakku99/weather-today/actions/workflows/ci.yml)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20me-ff5e5b?logo=ko-fi&logoColor=white)](https://ko-fi.com/hakku99)

A late-night TV weather studio in pixel art. Search a city, and the big screen shows its weather, 5-day forecast and every hour of it while the windows, the presenter and even her hair clip change with it.

**[Live demo](https://weather-today-pi.vercel.app/)** · React 19 · TypeScript · Tailwind CSS · Canvas · Vite · Vercel Functions · Vitest · Playwright

![The studio at night during a thunderstorm in Kuala Lumpur](docs/night.png)

| Hour by hour, at noon | On a phone |
| --- | --- |
| ![The hourly forecast on a sunny day](docs/day.png) | <img src="docs/phone.png" alt="The phone layout, with the data below the studio" width="240"> |

## Highlights

- **Weather you can see.** Rain, snow, fog, lightning, sun and moon are drawn live on a canvas, behind and in front of the window glass. The sky follows the real sunrise and sunset at the searched city, with a half-hour twilight.
- **Weather you can hear, if you like.** One button turns on soft rain, thunder in step with the lightning, wind, a breeze, birds or crickets. It is off by default and falls silent in a hidden tab.
- **Real HTML on the screen.** The canvas is only the scenery. Every number and button is accessible HTML, laid over the studio on wide screens and below it on phones, where the studio moves in for a close-up.
- **One click to your own weather.** "Use my location" asks the browser, then falls back to the approximate position of the IP address. Favorites are one click away on the next visit.
- **English and Chinese.** Both the interface and the city search, such as `吉隆坡, 马来西亚`.
- **Respects the visitor.** Follows the system theme and reduced-motion setting, meets WCAG AA text contrast, and keeps lightning under three flashes per second. The theme changes only the interface, never the time of day.
- **Private API key.** The browser calls a small Vercel Function, which validates input, adds the OpenWeather key, combines its current weather with Open-Meteo's forecast, and caches responses at the CDN.
- **No stale results.** Every search can be cancelled, times out, and can never overwrite a newer one.
- **Validated data.** Provider responses are checked at runtime. Missing optional fields degrade to `N/A`, and a failed forecast still leaves the current weather.
- **History that survives multiple tabs.** Changes are serialized with Web Locks, so tabs do not overwrite each other's additions or deletions.
- **Tested in real browsers.** Playwright covers Chromium, Firefox and WebKit, plus mobile Chromium and WebKit emulation.

## Run locally

Requires Node.js 24.15+ (major 24) and an [OpenWeather API key](https://openweathermap.org/api).

```sh
npm ci
cp .env.example .env.local   # then set OPENWEATHER_API_KEY
npm run dev
```

The dev and preview servers run the same `api/` handler as production, so the Vercel CLI is not needed.

| Command | Purpose |
| --- | --- |
| `npm run check` | Lint, type-check, unit/component tests and build |
| `npm run test:e2e:install` | Download the Playwright browsers (once) |
| `npm run test:e2e` | Browser tests; no API key needed. Stop `npm run dev` first and keep port 4173 free |

## Deploy to Vercel

Import the repository with the default Vite preset and set `OPENWEATHER_API_KEY` in the project's environment variables. Do not add a `VITE_` prefix: Vite would allow that value into the browser bundle.

If you use another domain, update `site.url` in [config/seo.ts](config/seo.ts).

## How it works

```text
Browser ── /api/openweather?q=…        ──▶ Vercel Function ──▶ OpenWeather geocoding
        ── /api/openweather?place…     ──▶ Vercel Function ──▶ OpenWeather reverse geocoding
        ── /api/openweather?lat=…&lon=… ──▶ Vercel Function ──▶ OpenWeather current weather + Open-Meteo forecast
```

```text
api/             Server-side proxy for OpenWeather and Open-Meteo
src/studio/      Canvas studio: presenter animation, sky, lightning, sound, art
src/hooks/       Search lifecycle, history persistence, theme, language, sound
src/services/    API client and user-facing errors
src/helpers/     Query parsing, response validation, forecast days, history storage
src/components/  UI
src/i18n.ts      Chinese translations, keyed by the English text
tests/           Proxy tests and Playwright end-to-end tests
```

## Design decisions

- **A proxy instead of a frontend key.** Anything in a Vite bundle is public. One function fixes that without adding a separate backend.
- **Two providers.** OpenWeather's free forecast has only 3-hour steps, so the hourly forecast comes from Open-Meteo, which needs no key. OpenWeather still provides the current weather and the city search, which understands Chinese names.
- **The ICON model, chosen by measurement.** Over 61 days (27 October to 26 December 2026), one-day-ahead ICON temperatures were off by 1.2° at Senai and 1.1° at Singapore Changi on average. Open-Meteo's default model was off by 1.2° and 1.6°. Other regions were not compared.
- **Geocode first, then query by coordinates.** City names are ambiguous, so the user picks a match, and history can repeat the exact location. Each place keeps one record, with its latest visit.
- **Local storage instead of accounts.** History is personal and small; a database would add cost without helping the user. It does not sync between devices.
- **One sprite, many poses.** Every presenter frame is assembled from the same master sprite, so her face never changes between poses. Hair clips are a separate layer that follows her head.
- **Sound without audio files.** Everything is synthesised with the Web Audio API, so there is nothing to download or license.
- **No state, UI, animation or translation library.** One page with a few hooks does not need them.
- **Location stays private.** Coordinates are rounded to about one kilometre before they leave the browser, and only the city is saved. Refusing the browser's question is respected: the IP address is then not used either.

## Limitations

- The studio always overlooks Kuala Lumpur; only the weather outside follows the searched city.
- Rain is shown as a chance, because the hour of a tropical shower is rarely predictable.
- Open-Meteo's free API is for non-commercial use, up to 10,000 calls a day.
- Some Chinese city names are missing from OpenWeather or returned in traditional characters.
- The IP fallback for "Use my location" works only on Vercel, which provides the position.
- The proxy has no per-visitor rate limit. CDN caching absorbs repeated searches only.

## Credits

Weather data © [OpenWeather](https://openweathermap.org/) and [Open-Meteo](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The pixel font is [Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font), under the [OFL-1.1 license](public/fonts/fusion-pixel-OFL.txt). The studio and presenter art was generated with a local image model, then cleaned up, recoloured and animated with scripts. See [how the art was made](docs/art.md).

## License

The code and the studio and presenter art are under the [PolyForm Noncommercial License 1.0.0](LICENSE.md): you may use, change and share them for noncommercial purposes only. For commercial use, ask first. The pixel font, the weather data and the npm packages keep their own licenses.
