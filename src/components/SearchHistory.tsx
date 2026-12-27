import { useRef, type RefObject } from 'react'
import { formatHistoryTime, type HistoryEvent } from '../helpers/historyStorage'
import { placeName, type Language, type Translate } from '../i18n'
import type { Location } from '../types/weather'
import PixelIcon from './PixelIcon'

type Props = {
  records: HistoryEvent[]
  loading: boolean
  replayId: string | null
  input: RefObject<HTMLInputElement | null>
  onReplay: (event: HistoryEvent) => void
  onDelete: (id: string) => void
  isFavorite: (location: Location) => boolean
  onFavorite: (location: Location) => void
  language: Language
  t: Translate
}

export default function SearchHistory({ records, loading, replayId, input, onReplay, onDelete, isFavorite, onFavorite, language, t }: Props) {
  const list = useRef<HTMLUListElement>(null)

  function remove(event: HistoryEvent, index: number) {
    const rows = list.current?.children
    const row = rows?.[index]
    if (row?.contains(document.activeElement)) {
      const action = (document.activeElement as HTMLElement).dataset.action ?? 'delete'
      const neighbor = rows?.[index + 1] ?? rows?.[index - 1]
      const next = neighbor?.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`)
      if (next && !next.disabled) next.focus()
      else input.current?.focus()
    }
    onDelete(event.id)
  }

  return (
    <section aria-labelledby="history-heading" className="mt-6">
      <h2 id="history-heading" className="mb-2 text-xl">{t('Search History')}</h2>
      {records.length === 0 ? <p>{t('No searches yet')}</p> : (
        <ul ref={list} className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-2">
          {records.map((event, index) => {
            const place = placeName(event.location, language)
            const favorite = isFavorite(event.location)
            const replaying = loading && replayId === event.id
            return (
              // Keyed by place: searching again replaces the record but keeps the row, and the focus in it.
              <li key={`${event.location.city}:${event.location.latitude}:${event.location.longitude}`} data-history-id={event.id} className="flex border-3 border-frame bg-field text-field-ink">
                <button type="button" data-action="replay" disabled={loading} onClick={() => onReplay(event)}
                  aria-label={t('Search again for {place}', { place })} title={t('Search again for {place}', { place })}
                  className="grid min-h-14 min-w-0 flex-1 cursor-pointer px-3 py-1 text-left hover:bg-highlight disabled:cursor-default disabled:hover:bg-transparent">
                  <span className="truncate">{place}</span>
                  <span className="truncate text-sm text-field-soft">
                    {replaying ? t('Searching...') : <time dateTime={event.completedAt}>{formatHistoryTime(event.completedAt, language)}</time>}
                  </span>
                </button>
                <button type="button" data-action="favorite" aria-pressed={favorite} onClick={() => onFavorite(event.location)}
                  aria-label={t('Favorite {place}', { place })} title={t(favorite ? 'Remove {place} from favorites' : 'Add {place} to favorites', { place })}
                  className="grid w-12 shrink-0 cursor-pointer place-items-center border-l-3 border-frame hover:bg-highlight aria-pressed:text-field-star">
                  <PixelIcon name={favorite ? 'starred' : 'star'} />
                </button>
                <button type="button" data-action="delete" onClick={() => remove(event, index)}
                  aria-label={t('Delete record for {place}', { place })} title={t('Delete record for {place}', { place })}
                  className="grid w-12 shrink-0 cursor-pointer place-items-center border-l-3 border-frame hover:bg-highlight">
                  <PixelIcon name="remove" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
