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
export const IconTransfer = () => (
  <svg viewBox="0 0 24 24" {...p}><path d="M7 4v13M3.5 13.5 7 17l3.5-3.5M17 20V7M13.5 10.5 17 7l3.5 3.5" /></svg>
)
export const IconUser = () => (
  <svg viewBox="0 0 24 24" {...p}><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></svg>
)
export const IconUsers = () => (
  <svg viewBox="0 0 24 24" {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.5a6.5 6.5 0 0 1 3 5.5" /></svg>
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
export const IconLogo = () => (
  <svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#171B20" /><path d="M12 36h9l5-12 8 22 6-14 3 4h9" fill="none" stroke="#85CED1" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
const s = { ...p, strokeWidth: 2 }
export const IconSport = ({ sport }: { sport: 'workout' | 'run' | 'tennis' | 'ski' }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" {...s}>
    {sport === 'workout' && <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />}
    {sport === 'run' && <><circle cx="14" cy="4.5" r="1.8" /><path d="M7 21l3-6 3 2v4M10 15l1.5-6 3.5 3h3M11.5 9L8 10l-2 3" /></>}
    {sport === 'tennis' && <><circle cx="12" cy="12" r="8.5" /><path d="M5 6.5c3 2.5 3 8.5 0 11M19 6.5c-3 2.5-3 8.5 0 11" /></>}
    {sport === 'ski' && <><path d="M3 20l18-8M3 8l9 4M5 3.5l2 4" /><circle cx="16" cy="5" r="1.8" /></>}
  </svg>
)
export const IconNutrition = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" {...s}><path d="M12 7.5C10.5 6 5 5.8 5 12c0 4.5 3 8.5 5 8.5 1 0 1.3-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8.5 0-6.2-5.5-6-7-4.5zM12 7.5c0-2.5 1.2-4 3.5-4.5" /></svg>
)
export const IconBarcode = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" {...p}><path d="M3.5 8V5.5A2 2 0 0 1 5.5 3.5H8M16 3.5h2.5a2 2 0 0 1 2 2V8M20.5 16v2.5a2 2 0 0 1-2 2H16M8 20.5H5.5a2 2 0 0 1-2-2V16M7.5 8v8M10.5 8v8M13.5 8v8M16.5 8v8" /></svg>
)
export const IconPause = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" {...p} strokeWidth={2.4}><path d="M9 6v12M15 6v12" /></svg>
)
export const IconPlay = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" {...p} strokeWidth={2.4}><path d="M8 5.5v13l10-6.5z" /></svg>
)
