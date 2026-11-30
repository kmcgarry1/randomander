import { getSafeEdhrecUrl, isValidEdhrecIdentifier, type ScryfallCard } from './scryfall'
import type { ThemeEntry } from '../services/edhrecThemes'

// EDHREC related_info routes, verified in fixtures for every colour identity.
const identityRoutes: Record<string, string> = {
  "W": "mono-white",
  "U": "mono-blue",
  "B": "mono-black",
  "R": "mono-red",
  "G": "mono-green",
  "": "colorless",
  "WU": "azorius",
  "UB": "dimir",
  "BR": "rakdos",
  "RG": "gruul",
  "WG": "selesnya",
  "WB": "orzhov",
  "UR": "izzet",
  "BG": "golgari",
  "WR": "boros",
  "UG": "simic",
  "WUB": "esper",
  "UBR": "grixis",
  "BRG": "jund",
  "WRG": "naya",
  "WUG": "bant",
  "WBG": "abzan",
  "WUR": "jeskai",
  "UBG": "sultai",
  "WBR": "mardu",
  "URG": "temur",
  "WUBR": "yore-tiller",
  "UBRG": "glint-eye",
  "WBRG": "dune-brood",
  "WURG": "ink-treader",
  "WUBG": "witch-maw",
  "WUBRG": "five-color"
}

export const themeUrl = (slug: string, cards: ReadonlyArray<Pick<ScryfallCard, 'color_identity'>>): string | null => {
  if (!isValidEdhrecIdentifier(slug) || !cards.length || cards.some(card => !Array.isArray(card.color_identity) || card.color_identity.some(color => !'WUBRG'.split('').includes(color)))) return null
  const colors = new Set(cards.flatMap(card => card.color_identity ?? []))
  const key = [...'WUBRG'].filter(color => colors.has(color)).join('')
  return getSafeEdhrecUrl(`https://edhrec.com/tags/${slug}/${identityRoutes[key]}`)
}

export const sampleTheme = (pool: readonly ThemeEntry[], random: () => number = Math.random): ThemeEntry | null => {
  const entries = [...new Map(pool.map(item => [item.slug, item])).values()]
  return entries.length ? entries[Math.floor(random() * entries.length)] ?? null : null
}
