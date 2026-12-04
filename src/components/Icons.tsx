const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const IconHome = () => (
  <svg viewBox="0 0 24 24" {...p}><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" /></svg>
)
export const IconCal = () => (
  <svg viewBox="0 0 24 24" {...p}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
)
export const IconStats = () => (
  <svg viewBox="0 0 24 24" {...p}><path d="M5 20V11M12 20V5M19 20v-6" /></svg>
)
export const IconList = () => (
  <svg viewBox="0 0 24 24" {...p}><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></svg>
)
export const IconGear = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
)
export const IconBack = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" {...p}><path d="m15 18-6-6 6-6" /></svg>
)
export const IconChev = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" {...p} className="chev"><path d="m9 18 6-6-6-6" /></svg>
)
export const IconCheck = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" {...p} strokeWidth={2.4}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
)
export const IconX = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>
)
