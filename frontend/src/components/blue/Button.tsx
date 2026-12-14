import { cx } from './cx';
import { BlueSpinner } from './Display';
import type { BlueButtonProps, BlueLinkButtonProps } from './types';

/**
 * BlueButton
 *
 * Tombol BLUE3 berbentuk pill. prominence menentukan tingkat penekanan
 * (primary / secondary / tertiary), color menentukan tema (common / danger / inverted).
 */
export function BlueButton({
  prominence = 'primary',
  color = 'common',
  size = 'md',
  loading = false,
  fullWidth = false,
  icon,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: BlueButtonProps) {
  const iconOnly = !children && Boolean(icon);

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'blue-button',
        `blue-button--${prominence}`,
        `blue-button--${color}`,
        `blue-button--${size}`,
        fullWidth && 'blue-button--block',
        iconOnly && 'blue-button--icon-only',
        loading && 'blue-button--loading',
        className,
      )}
      {...rest}
    >
      {loading ? <BlueSpinner size="sm" /> : icon}
      {children}
    </button>
  );
}

/**
 * BlueLinkButton
 *
 * Elemen <a> dengan tampilan BlueButton. Dipakai untuk tautan atau unduhan file
 * (atribut href / download / target) agar perilaku tautan asli tetap terjaga.
 */
export function BlueLinkButton({
  prominence = 'primary',
  color = 'common',
  size = 'md',
  fullWidth = false,
  icon,
  className,
  children,
  ...rest
}: BlueLinkButtonProps) {
  const iconOnly = !children && Boolean(icon);

  return (
    <a
      className={cx(
        'blue-button',
        `blue-button--${prominence}`,
        `blue-button--${color}`,
        `blue-button--${size}`,
        fullWidth && 'blue-button--block',
        iconOnly && 'blue-button--icon-only',
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </a>
  );
}
