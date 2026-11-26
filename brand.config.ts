/**
 * Valores de marca por defecto (white-label).
 *
 * Esta es la única fuente de verdad del código para la identidad de la óptica.
 * Cada despliegue puede sobrescribirlos con variables de entorno (NEXT_PUBLIC_BRAND_*)
 * y, en tiempo de ejecución, desde /configuracion (colección Settings en MongoDB).
 * Ningún componente debe tener nombres, datos ni colores escritos a mano.
 */

export const WORDMARK_FONTS = {
  'great-vibes': 'Great Vibes',
  'dancing-script': 'Dancing Script',
  allura: 'Allura',
  pacifico: 'Pacifico',
  satisfy: 'Satisfy'
} as const

export type WordmarkFont = keyof typeof WORDMARK_FONTS

export type BrandColors = {
  primary: string
  primaryForeground: string
  accent: string
  background: string
  surface: string
  text: string
  border: string
  danger: string
  success: string
}

export type BrandProfessional = {
  name: string
  title: string
  cedula?: string
  address: string
  phone: string
  city: string
}

export type PrintMode = 'color' | 'mono'

export type BrandConfig = {
  name: string
  tagline?: string
  /** Logo estático opcional (ruta en /public o URL). El logo subido en /configuracion tiene prioridad. */
  logoUrl?: string
  wordmarkFont: WordmarkFont
  colors: BrandColors
  professional: BrandProfessional
  micasOptions: string[]
  printFooter?: string
  printMode: PrintMode
}

export const DEFAULT_MICAS = [
  'MONOF BLANCO',
  'MONOF PHOTOGREY',
  'BIF FT BLANCO',
  'BIF FT PHOTOGREY',
  'BIF PROGRESIVO BCO',
  'BIF PROGRESIVO PHOTOGREY'
]

const env = (key: string) => {
  const value = process.env[key]?.trim()
  return value ? value : undefined
}

export const brandConfig: BrandConfig = {
  name: env('NEXT_PUBLIC_BRAND_NAME') ?? 'Ópticas Generica',
  tagline: env('NEXT_PUBLIC_BRAND_TAGLINE'),
  logoUrl: env('NEXT_PUBLIC_BRAND_LOGO_URL'),
  wordmarkFont:
    (env('NEXT_PUBLIC_BRAND_WORDMARK_FONT') as WordmarkFont | undefined) ??
    'great-vibes',
  colors: {
    primary: env('NEXT_PUBLIC_BRAND_PRIMARY') ?? '#1E3270',
    primaryForeground: '#FFFFFF',
    accent: env('NEXT_PUBLIC_BRAND_ACCENT') ?? '#2C7DA0',
    background: '#EEF2F8',
    surface: '#FBFCFE',
    text: '#18213A',
    border: '#C3CDE0',
    danger: '#B3261E',
    success: '#1E7A4C'
  },
  professional: {
    name: env('NEXT_PUBLIC_BRAND_PROFESSIONAL') ?? 'Juan Perez Huerta',
    title: env('NEXT_PUBLIC_BRAND_PROFESSIONAL_TITLE') ?? 'Lic. Opt.',
    cedula: env('NEXT_PUBLIC_BRAND_CEDULA'),
    address: env('NEXT_PUBLIC_BRAND_ADDRESS') ?? 'Calle No. 108',
    phone: env('NEXT_PUBLIC_BRAND_PHONE') ?? '155-555-5555',
    city: env('NEXT_PUBLIC_BRAND_CITY') ?? 'Durango, Dgo.'
  },
  micasOptions: DEFAULT_MICAS,
  printFooter: env('NEXT_PUBLIC_BRAND_PRINT_FOOTER'),
  printMode: env('NEXT_PUBLIC_BRAND_PRINT_MODE') === 'mono' ? 'mono' : 'color'
}

/** Temas de ejemplo usados para probar que el diseño funciona con cualquier paleta. */
export const SAMPLE_THEMES: Record<
  string,
  { label: string; colors: BrandColors }
> = {
  marino: { label: 'Azul marino', colors: brandConfig.colors },
  bosque: {
    label: 'Verde bosque',
    colors: {
      primary: '#1F4D3A',
      primaryForeground: '#FFFFFF',
      accent: '#8A6D1F',
      background: '#EEF1EA',
      surface: '#FCFCF8',
      text: '#1C2620',
      border: '#C6CFC2',
      danger: '#A8321F',
      success: '#2E7D46'
    }
  },
  tabaco: {
    label: 'Tabaco (oscuro)',
    colors: {
      primary: '#E2A65B',
      primaryForeground: '#2A1F18',
      accent: '#7FB7A4',
      background: '#211A16',
      surface: '#2D2420',
      text: '#F2E7D9',
      border: '#5B4A3F',
      danger: '#F08A7A',
      success: '#8FD19E'
    }
  }
}
