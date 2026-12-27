import { useEffect, useState } from 'react'
import { translator, type Language } from '../i18n'

export const LANGUAGE_KEY = 'weather-today.language.v1'

function readLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY)
    if (saved === 'en' || saved === 'zh') return saved
  } catch { /* Fall back to the browser language. */ }
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

export function useLanguage() {
  const [language, setLanguage] = useState(readLanguage)

  useEffect(() => { document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en' }, [language])

  function choose(next: Language) {
    // Losing this preference is harmless: the browser language is used next time.
    try { localStorage.setItem(LANGUAGE_KEY, next) } catch { /* Session only. */ }
    setLanguage(next)
  }

  return { language, t: translator(language), choose }
}
