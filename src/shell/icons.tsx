// Icons copied from the design boards (docs/design). 24px grid, stroke = currentColor.
const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

export const IconToday = () => (<svg {...base}><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></svg>)
export const IconWeek = () => (<svg {...base}><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>)
export const IconLife = () => (<svg {...base}><path d="M12 4 3 8.5l9 4.5 9-4.5z" /><path d="m3 12.5 9 4.5 9-4.5M3 16.5l9 4.5 9-4.5" /></svg>)
export const IconMind = () => (<svg {...base}><path d="M12 6c-2-1.5-5-2-8-1.5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-14C17 4 14 4.5 12 6z" /><path d="M12 6v14" /></svg>)
export const IconYou = () => (<svg {...base}><circle cx="12" cy="9" r="3.5" /><path d="M5 20c1.5-3.5 4-5 7-5s5.5 1.5 7 5" /></svg>)
export const IconMic = ({ size = 22 }: { size?: number }) => (<svg {...base} width={size} height={size} strokeWidth={1.8}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>)
export const IconSearch = () => (<svg {...base}><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>)
export const IconPause = () => (<svg {...base} width={26} height={26} strokeWidth={2.2}><path d="M9 6v12M15 6v12" /></svg>)
export const IconPlay = () => (<svg {...base} width={26} height={26} strokeWidth={1.6}><path d="M8.5 5.5v13l10.5-6.5z" fill="currentColor" /></svg>)
export const IconRedo = () => (<svg {...base} width={20} height={20}><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4.5h4.5" /></svg>)
export const IconBack = () => (<svg {...base} width={16} height={16} strokeWidth={2}><path d="M15 5l-7 7 7 7" /></svg>)
export const IconChats = () => (<svg {...base} width={20} height={20} strokeWidth={1.8}><path d="M4 7h16M4 12h10M4 17h16" /></svg>)
export const IconSend = () => (<svg {...base} width={18} height={18} strokeWidth={2.2}><path d="M12 19V5M5 12l7-7 7 7" /></svg>)
