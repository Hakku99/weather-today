import { useId, type RefObject } from 'react'
import type { Translate } from '../i18n'
import PixelIcon from './PixelIcon'

type SearchFormProps = {
  value: string
  feedback: string
  announcement: string
  warnings: string[]
  invalid: boolean
  loading: boolean
  searching: boolean
  locating: boolean
  input: RefObject<HTMLInputElement | null>
  clearButton: RefObject<HTMLButtonElement | null>
  onChange: (value: string) => void
  onSearch: () => void
  onLocate: () => void
  onClear: () => void
  t: Translate
}

export default function SearchForm({ value, feedback, announcement, warnings, invalid, loading, searching, locating, input, clearButton, onChange, onSearch, onLocate, onClear, t }: SearchFormProps) {
  const id = useId()
  const spinner = <span className="size-6 animate-spin border-4 border-current border-r-transparent" aria-hidden="true" />
  return (
    <form aria-label={t('Weather search')} noValidate className="min-w-0 flex-1 basis-80 max-md:order-3 max-md:basis-full"
      onSubmit={(event) => {
        event.preventDefault()
        onSearch()
      }}>
      <div className="flex gap-2 max-[22rem]:flex-wrap">
        <input ref={input} id={id} name="location" type="text" required readOnly={loading} value={value}
          placeholder={t('Enter a city, e.g. Johor, MY')} autoComplete="off" spellCheck={false} enterKeyHint="search"
          aria-label={t('City, Country')} aria-invalid={invalid} aria-describedby={`${id}-feedback`}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-12 min-w-0 flex-1 border-3 max-[22rem]:basis-full border-frame bg-field px-3 text-field-ink placeholder:text-field-soft read-only:opacity-80 aria-invalid:border-alert" />
        <button type="submit" className="key" disabled={loading} aria-label={t(searching ? 'Searching...' : 'Search')} title={t('Search')}>
          {searching ? spinner : <PixelIcon name="search" />}
        </button>
        <button type="button" className="key" disabled={loading} aria-label={t(locating ? 'Finding your location...' : 'Use my location')}
          title={t('Use my location')} onClick={onLocate}>{locating ? spinner : <PixelIcon name="pin" />}</button>
        <button ref={clearButton} type="button" className="key" onClick={() => {
          onClear()
          input.current?.focus()
        }}>
          <PixelIcon name="reset" /><span className="max-lg:sr-only">{t('Reset')}</span>
        </button>
      </div>
      <p id={`${id}-feedback`} role="status" aria-atomic="true" className="mt-1 min-h-6 wrap-anywhere">
        {announcement && <span className="sr-only">{announcement}{' '}</span>}
        {feedback}
        {warnings.map(warning => <span key={warning} className="block">{warning}</span>)}
      </p>
    </form>
  )
}
