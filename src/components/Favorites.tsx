import { placeName, type Language, type Translate } from '../i18n'
import type { Location } from '../types/weather'
import PixelIcon from './PixelIcon'

type Props = {
  favorites: Location[]
  loading: boolean
  onShow: (location: Location) => void
  onRemove: (location: Location) => void
  language: Language
  t: Translate
}

/** One row of saved places, always in view above the studio. */
export default function Favorites({ favorites, loading, onShow, onRemove, language, t }: Props) {
  if (!favorites.length) return null
  return (
    // The padding keeps focus rings from being cut off; the margin lines the row up with the page again.
    <ul aria-label={t('Favorites')} className="-mx-1 mb-3 flex gap-2 overflow-x-auto p-1">
      {favorites.map((location) => {
        const place = placeName(location, language)
        return (
          <li key={`${location.countryCode}:${location.latitude}:${location.longitude}`} className="flex shrink-0 border-3 border-frame bg-field text-field-ink">
            <button type="button" disabled={loading} onClick={() => onShow(location)} aria-label={t('Show weather for {place}', { place })}
              className="flex min-h-11 max-w-60 cursor-pointer items-center gap-2 px-3 hover:bg-highlight disabled:cursor-default disabled:hover:bg-transparent">
              <PixelIcon name="starred" /><span className="truncate">{place}</span>
            </button>
            <button type="button" onClick={() => onRemove(location)} aria-label={t('Remove {place} from favorites', { place })}
              className="grid w-11 cursor-pointer place-items-center border-l-3 border-frame hover:bg-highlight"><PixelIcon name="close" /></button>
          </li>
        )
      })}
    </ul>
  )
}
