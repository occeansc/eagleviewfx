'use client'

import { useEffect, useRef, type MouseEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useModalScrollLock } from '@/lib/modalScroll'
import { CloseIcon, FlameIcon, TrendingDownIcon, TrendingUpIcon } from './Icons'

type SignalTerm = { key: string; Icon: typeof FlameIcon; iconClass: string; label: string; def: string }
interface BadgeLegendProps {
  showHot: boolean; showRising: boolean; showFalling: boolean
  open: boolean; onClose: () => void
  onOpen: (event: MouseEvent<HTMLButtonElement>) => void
  guideId: string
  returnFocus: RefObject<HTMLButtonElement | null>
}

export function SignalGuideTrigger({ open, onOpen, guideId, footer = false }: {
  open: boolean; onOpen: (event: MouseEvent<HTMLButtonElement>) => void; guideId: string; footer?: boolean
}) {
  return <button type="button" onClick={onOpen} aria-label="Open Signal Guide" title="Signal guide"
    aria-haspopup="dialog" aria-expanded={open} aria-controls={guideId}
    className="signal-guide-trigger inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full text-slate-500 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 dark:text-slate-400 dark:hover:text-slate-100">
    <span aria-hidden="true" className="flex h-[19px] w-[19px] items-center justify-center rounded-full border border-current font-serif text-[12px] font-semibold leading-none">i</span>
    {footer && <span className="pr-2 text-xs">Signal guide</span>}
  </button>
}

function GuideDialog({ terms, guideId, onClose, returnFocus }: {
  terms: SignalTerm[]; guideId: string; onClose: () => void; returnFocus: RefObject<HTMLButtonElement | null>
}) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  useModalScrollLock()
  useEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return
    const previous = returnFocus.current
    // The portal is a body child: never inert an ancestor of the dialog.
    const saved = new Map<HTMLElement, boolean>()
    const isolate = () => Array.from(document.body.children).forEach(node => {
      if (node instanceof HTMLElement && node !== overlay && !saved.has(node)) {
        saved.set(node, node.inert)
        node.inert = true
      }
    })
    isolate()
    const observer = new MutationObserver(isolate)
    observer.observe(document.body, { childList: true })
    closeRef.current?.focus({ preventScroll: true })
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose() }
      if (event.key === 'Tab') { event.preventDefault(); closeRef.current?.focus({ preventScroll: true }) }
    }
    const focus = (event: FocusEvent) => {
      if (!overlay.contains(event.target as Node)) closeRef.current?.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', keydown, true)
    document.addEventListener('focusin', focus)
    return () => {
      observer.disconnect()
      document.removeEventListener('keydown', keydown, true)
      document.removeEventListener('focusin', focus)
      saved.forEach((inert, node) => { node.inert = inert })
      requestAnimationFrame(() => {
        if (previous?.isConnected && !previous.closest('[inert]')) previous.focus({ preventScroll: true })
      })
    }
  }, [onClose, returnFocus])
  return createPortal(
    <div ref={overlayRef} className="signal-guide-overlay" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <section id={guideId} role="dialog" aria-modal="true" aria-labelledby={`${guideId}-title`} className="signal-guide-panel border border-slate-200 bg-white text-slate-600 shadow-2xl dark:border-white/10 dark:bg-[#101827] dark:text-slate-400">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200/70 px-5 py-3 dark:border-white/10">
          <h2 id={`${guideId}-title`} className="text-base font-semibold tracking-tight text-slate-800 dark:text-slate-100">Signal guide</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close Signal Guide" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 dark:hover:bg-white/5"><CloseIcon size={18} /></button>
        </header>
        <div className="signal-guide-body space-y-5 px-5 py-5 text-xs leading-relaxed">
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Reading the market</h3>
            <p><span className="font-semibold text-slate-800 dark:text-slate-200">Risk regime.</span> Risk-ON when the average of AUD and CAD beats JPY over both 1M and 3M; Risk-OFF when JPY beats them over both. Otherwise, Mixed.</p>
            <p><span className="font-semibold text-slate-800 dark:text-slate-200">Currency strength.</span> Each currency is the equal-weighted average of its moves against the other five, over the selected timeframe.</p>
          </section>
          {terms.length > 0 && <section className="border-t border-slate-200/70 pt-4 dark:border-white/10">
            <h3 className="mb-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Visible badges</h3>
            <dl className="space-y-4">{terms.map(({ key, Icon, iconClass, label, def }) => <div key={key} className="flex gap-3">
              <span className={`mt-0.5 shrink-0 ${iconClass}`}><Icon size={16} /></span>
              <div><dt className="font-semibold text-slate-800 dark:text-slate-200">{label}</dt><dd className="mt-0.5">{def}</dd></div>
            </div>)}</dl>
          </section>}
        </div>
      </section>
    </div>, document.body)
}

export default function BadgeLegend({ showHot, showRising, showFalling, open, onOpen, onClose, guideId, returnFocus }: BadgeLegendProps) {
  const terms: SignalTerm[] = [
    showHot ? {
      key: 'hot', Icon: FlameIcon, iconClass: 'text-orange-500',
      label: 'Hot', def: 'Top two currencies in the selected timeframe.',
    } : null,
    showRising ? {
      key: 'rising', Icon: TrendingUpIcon, iconClass: 'text-sky-500',
      label: 'Rising', def: 'Climbed five or more ranks since the previous session.',
    } : null,
    showFalling ? {
      key: 'falling', Icon: TrendingDownIcon, iconClass: 'text-rose-500 dark:text-rose-400',
      label: 'Falling', def: 'Dropped five or more ranks since the previous session.',
    } : null,
  ].filter((term): term is SignalTerm => term !== null)

  return <>
    <div className="mt-7 flex justify-end border-t border-slate-200/60 pt-3 dark:border-white/10">
      <SignalGuideTrigger open={open} onOpen={onOpen} guideId={guideId} footer />
    </div>
    {open && <GuideDialog terms={terms} guideId={guideId} onClose={onClose} returnFocus={returnFocus} />}
  </>
}
