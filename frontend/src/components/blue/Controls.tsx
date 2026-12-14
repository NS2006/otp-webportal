import { cx } from './cx';
import type { BlueCheckboxProps, BlueChipProps, BlueSwitchProps } from './types';

/**
 * BlueCheckbox
 *
 * Checkbox BLUE3 18px dengan label opsional di sebelah kanan.
 */
export function BlueCheckbox({ label, className, ...rest }: BlueCheckboxProps) {
  return (
    <label className={cx('blue-checkbox', className)}>
      <input type="checkbox" className="blue-checkbox__input" {...rest} />
      {label ? <span>{label}</span> : null}
    </label>
  );
}

/**
 * BlueSwitch
 *
 * Toggle on/off BLUE3. Gunakan untuk status yang langsung tersimpan (mis. aktif / nonaktif).
 */
export function BlueSwitch({ label, className, ...rest }: BlueSwitchProps) {
  return (
    <label className={cx('blue-switch', className)}>
      <input type="checkbox" role="switch" className="blue-switch__input" {...rest} />
      <span className="blue-switch__track" aria-hidden="true" />
      {label ? <span>{label}</span> : null}
    </label>
  );
}

/**
 * BlueChip
 *
 * Chip yang bisa dipilih, cocok untuk filter cepat atau toggle pilihan (mis. bahasa ID / EN).
 */
export function BlueChip({
  selected = false,
  size = 'md',
  icon,
  className,
  children,
  type = 'button',
  ...rest
}: BlueChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cx('blue-chip', `blue-chip--${size}`, selected && 'blue-chip--selected', className)}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
