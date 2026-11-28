import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { CheckCircle2, AlertCircle, Loader2, X } from 'lucide-react'

export const cx = (...a) => a.filter(Boolean).join(' ')

export function Spinner({ className = 'h-4 w-4' }) {
  return <Loader2 className={cx('animate-spin', className)} aria-hidden="true" />
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={cx('animate-pulse rounded-md bg-slate-200', className)} />
}

const BTN = {
  primary: 'bg-blue-600 text-white shadow-sm hover:bg-blue-700 disabled:bg-blue-300',
  green: 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 disabled:bg-emerald-300',
  danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700 disabled:bg-red-300',
  default: 'bg-white text-slate-700 border border-slate-200 shadow-sm hover:bg-slate-50 disabled:opacity-50',
  ghost: 'text-slate-600 hover:bg-slate-100 disabled:opacity-50',
}

export function Button({ variant = 'default', size = 'md', loading, disabled, className, children, ...p }) {
  const sz = size === 'lg' ? 'px-5 py-3 text-[15px]' : size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'
  return (
    <button
      disabled={disabled || loading}
      className={cx('inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:cursor-not-allowed', sz, BTN[variant], className)}
      {...p}
    >
      {loading && <Spinner />}
      {children}
    </button>
  )
}

export function IconButton({ label, className, children, ...p }) {
  return (
    <button aria-label={label} title={label}
      className={cx('rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800', className)} {...p}>
      {children}
    </button>
  )
}

export function Card({ className, children, ...p }) {
  return <div className={cx('rounded-2xl border border-slate-200 bg-white p-5 shadow-sm', className)} {...p}>{children}</div>
}

const TONES = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  red: 'bg-red-50 text-red-700 ring-red-600/20',
  blue: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  purple: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  gray: 'bg-slate-100 text-slate-600 ring-slate-500/10',
}
export function Badge({ tone = 'gray', className, children }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TONES[tone], className)}>{children}</span>
}

export function PillTabs({ tabs, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map(t => {
        const active = value === t.key
        return (
          <button key={t.key} onClick={() => onChange(t.key)}
            className={cx('inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors',
              active ? 'border-blue-600 bg-blue-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}>
            {t.label}
            {t.count != null && (
              <span className={cx('rounded-full px-2 py-0.5 text-xs', active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600')}>{t.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export const TH = 'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500'

export function ErrorBox({ title, message, onRetry }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">
        <div className="font-medium">{title}</div>
        {message && <div className="mt-0.5 text-red-600">{message}</div>}
      </div>
      {onRetry && <Button size="sm" onClick={onRetry}>Retry</Button>}
    </div>
  )
}

export function Empty({ icon: Icon, title, hint, children }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
      {Icon && <Icon className="h-8 w-8 text-slate-400" />}
      <div className="font-medium text-slate-700">{title}</div>
      {hint && <div className="text-sm text-slate-500">{hint}</div>}
      {children}
    </div>
  )
}

export function Gauge({ label, pct, color = '#2563eb', text }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <div className="w-36 shrink-0 text-sm text-slate-600">{label}</div>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
      </div>
      <div className="w-24 text-right text-xs text-slate-500">{text ?? `${pct}%`}</div>
    </div>
  )
}

export function Modal({ title, onClose, children, footer, width = 'max-w-md' }) {
  useEffect(() => {
    const h = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className={cx('w-full rounded-2xl bg-white shadow-2xl', width)} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-semibold">{title}</h3>
          <button onClick={onClose} aria-label="Close"><X className="h-5 w-5 text-slate-400 hover:text-slate-700" /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', danger, busy, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <p className="text-sm text-slate-600">{message}</p>
    </Modal>
  )
}

// ---- toasts ----
const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const push = useCallback((message, tone = 'ok') => {
    const id = Math.random().toString(36).slice(2)
    setToasts(t => [...t, { id, message, tone }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 5000)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 flex-col gap-2">
        {toasts.map(t => (
          <div key={t.id} className={cx('flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm text-white shadow-lg', t.tone === 'error' ? 'bg-red-600' : 'bg-slate-900')}>
            {t.tone === 'error' ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
            {t.message}
            <button onClick={() => setToasts(x => x.filter(y => y.id !== t.id))} aria-label="Dismiss"><X className="h-3.5 w-3.5 opacity-70" /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
