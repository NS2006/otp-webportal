import { cx } from './cx';
import type { BlueIconButtonProps } from './types';

/**
 * BlueIconButton
 *
 * Tombol bulat berisi ikon saja (mis. tutup modal, aksi baris tabel).
 * aria-label wajib diisi agar dapat dibaca screen reader.
 */
export function BlueIconButton({
  icon,
  tone = 'neutral',
  size = 'sm',
  className,
  type = 'button',
  ...rest
}: BlueIconButtonProps) {
  return (
    <button
      type={type}
      className={cx('blue-icon-button', `blue-icon-button--${tone}`, `blue-icon-button--${size}`, className)}
      {...rest}
    >
      {icon}
    </button>
  );
}
