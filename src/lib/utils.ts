import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const fmt = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })
export const formatDate = (iso: string) => {
  try {
    return fmt.format(new Date(iso))
  } catch {
    return iso.slice(0, 10)
  }
}

export const pct = (n: number) => `${Math.round(n * 100)}%`
