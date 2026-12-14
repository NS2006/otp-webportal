import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import { cx } from './cx';
import type {
  BlueAvatarProps,
  BlueBadgeProps,
  BlueBannerProps,
  BlueCardProps,
  BlueEmptyStateProps,
  BlueSpinnerProps,
} from './types';

/**
 * BlueBadge
 *
 * Label status kecil. primary = isi solid, secondary = tint lembut, tertiary = garis tepi.
 */
export function BlueBadge({
  color = 'blue',
  prominence = 'secondary',
  size = 'md',
  dot = false,
  icon,
  children,
  className,
}: BlueBadgeProps) {
  return (
    <span
      className={cx(
        'blue-badge',
        `blue-badge--${prominence}`,
        `blue-badge--${color}`,
        `blue-badge--${size}`,
        className,
      )}
    >
      {dot ? <span className="blue-badge__dot" aria-hidden="true" /> : icon}
      {children}
    </span>
  );
}

/**
 * BlueCard
 *
 * Kontainer konten putih (radius 16px) dengan header judul, aksi, dan footer opsional.
 */
export function BlueCard({
  title,
  subtitle,
  actions,
  footer,
  elevated = false,
  compact = false,
  flush = false,
  id,
  className,
  children,
}: BlueCardProps) {
  const hasHeader = Boolean(title || subtitle || actions);

  return (
    <section
      id={id}
      className={cx('blue-card', elevated && 'blue-card--elevated', compact && 'blue-card--compact', className)}
    >
      {hasHeader ? (
        <header className="blue-card__header">
          <div className="min-w-0">
            {title ? <h2 className="blue-card__title">{title}</h2> : null}
            {subtitle ? <p className="blue-card__subtitle">{subtitle}</p> : null}
          </div>
          {actions ? <div className="blue-card__actions">{actions}</div> : null}
        </header>
      ) : null}
      <div className={flush ? undefined : 'blue-card__body'}>{children}</div>
      {footer ? <footer className="blue-card__footer">{footer}</footer> : null}
    </section>
  );
}

const bannerIcons = {
  neutral: Info,
  info: Info,
  success: CheckCircle2,
  alert: AlertTriangle,
  danger: XCircle,
};

/**
 * BlueBanner
 *
 * Pesan inline (info / success / alert / danger) di dalam halaman atau form.
 */
export function BlueBanner({ variant = 'neutral', title, icon, onDismiss, className, children }: BlueBannerProps) {
  const Icon = bannerIcons[variant];

  return (
    <div
      className={cx('blue-banner', `blue-banner--${variant}`, className)}
      role={variant === 'danger' || variant === 'alert' ? 'alert' : 'status'}
    >
      <span className="blue-banner__icon">{icon ?? <Icon size={18} />}</span>
      <div className="blue-banner__content">
        {title ? <p className="blue-banner__title">{title}</p> : null}
        {children}
      </div>
      {onDismiss ? (
        <button
          type="button"
          className="blue-icon-button blue-icon-button--neutral blue-icon-button--xs blue-banner__dismiss"
          onClick={onDismiss}
          aria-label="Dismiss"
        >
          <X size={16} />
        </button>
      ) : null}
    </div>
  );
}

/**
 * BlueSpinner
 *
 * Indikator loading melingkar berwarna Blibli blue.
 */
export function BlueSpinner({ size = 'md', inverted = false, className, label }: BlueSpinnerProps) {
  return (
    <span
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cx('blue-spinner', `blue-spinner--${size}`, inverted && 'blue-spinner--inverted', className)}
    />
  );
}

/**
 * BlueEmptyState
 *
 * Placeholder saat data kosong: ikon, judul, deskripsi, dan aksi opsional.
 */
export function BlueEmptyState({ icon, title, description, action, className }: BlueEmptyStateProps) {
  return (
    <div className={cx('blue-empty-state', className)}>
      {icon ? <div className="blue-empty-state__icon">{icon}</div> : null}
      <p className="blue-empty-state__title">{title}</p>
      {description ? <p className="blue-empty-state__description">{description}</p> : null}
      {action ? <div className="blue-empty-state__action">{action}</div> : null}
    </div>
  );
}

/**
 * BlueAvatar
 *
 * Avatar bulat berisi inisial nama.
 */
export function BlueAvatar({ name, size = 'md', className }: BlueAvatarProps) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('');

  return (
    <span className={cx('blue-avatar', `blue-avatar--${size}`, className)} aria-hidden="true">
      {initials || '?'}
    </span>
  );
}
