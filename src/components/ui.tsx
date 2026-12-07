import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { formatAddress } from '@/lib/stellar';

export const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eq-ledger';

type ButtonVariant = 'primary' | 'secondary' | 'quiet';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-eq-ledger text-white hover:bg-eq-ledger-hover disabled:bg-eq-mist disabled:text-eq-muted',
  secondary:
    'border border-eq-line bg-white text-eq-ink hover:border-eq-muted disabled:text-eq-muted disabled:hover:border-eq-line',
  quiet: 'text-eq-muted hover:bg-eq-mist hover:text-eq-ink disabled:text-eq-line',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'px-3 py-1.5 text-sm', md: 'px-4 py-2.5 text-[15px]', lg: 'px-5 py-3.5 text-base' };
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed ${sizes[size]} ${BUTTON_VARIANTS[variant]} ${focusRing} ${className}`}
      {...props}
    />
  );
}

/** A titled section of a dashboard. */
export function Panel({
  title,
  description,
  actions,
  children,
  className = '',
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = `panel-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <section aria-labelledby={id} className={`min-w-0 rounded-2xl border border-eq-line bg-white ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-eq-line px-5 py-4 sm:px-6">
        <div>
          <h2 id={id} className="text-lg font-semibold tracking-tight text-eq-ink">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-sm text-eq-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-eq-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} className="mt-1.5 text-sm text-red-700">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-sm text-eq-muted">{hint}</p>
      )}
    </div>
  );
}

export const inputClass = (invalid?: boolean) =>
  `w-full rounded-lg border bg-white px-3.5 py-2.5 text-[15px] text-eq-ink placeholder:text-eq-muted focus:outline-none focus:ring-2 ${
    invalid
      ? 'border-red-600 focus:border-red-600 focus:ring-red-600/20'
      : 'border-eq-line focus:border-eq-ledger focus:ring-eq-ledger/15'
  }`;

export type Tone = 'neutral' | 'pending' | 'action' | 'good' | 'bad';

const TONES: Record<Tone, string> = {
  neutral: 'bg-eq-mist text-eq-muted',
  pending: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
  action: 'bg-eq-ledger/10 text-eq-ledger ring-1 ring-inset ring-eq-ledger/20',
  good: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200',
  bad: 'bg-red-50 text-red-800 ring-1 ring-inset ring-red-200',
};

export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Notice({
  tone,
  children,
  onDismiss,
}: {
  tone: 'error' | 'success';
  children: ReactNode;
  onDismiss?: () => void;
}) {
  const styles =
    tone === 'error'
      ? 'border-red-200 bg-red-50 text-red-900'
      : 'border-emerald-200 bg-emerald-50 text-emerald-900';
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-4 rounded-xl border px-4 py-3 text-[15px] ${styles}`}
    >
      <div>{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className={`shrink-0 rounded text-sm font-medium underline underline-offset-4 opacity-80 hover:opacity-100 ${focusRing}`}
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-12 text-center sm:px-6">
      <p className="font-medium text-eq-ink">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-[46ch] text-sm leading-relaxed text-eq-muted">{children}</p>}
    </div>
  );
}

/** Shortened Stellar address with the full value available on hover. */
export function Address({ value }: { value: string }) {
  return (
    <span title={value} className="text-eq-ink">
      {formatAddress(value)}
    </span>
  );
}

export function TxLink({ hash }: { hash?: string | null }) {
  if (!hash) return <span className="text-eq-muted">None</span>;
  return (
    <a
      href={`https://stellar.expert/explorer/testnet/tx/${hash}`}
      target="_blank"
      rel="noreferrer"
      title={hash}
      className={`rounded text-eq-ledger underline decoration-eq-line underline-offset-4 hover:decoration-eq-ledger ${focusRing}`}
    >
      {formatAddress(hash)}
    </a>
  );
}

export const tableHead = 'border-b border-eq-line bg-eq-canvas text-left text-[13px] font-medium text-eq-muted';
export const tableCell = 'px-5 py-3.5 sm:px-6';
