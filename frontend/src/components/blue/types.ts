import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

/** Ukuran komponen BLUE: md = 48px, sm = 36px (tombol) / 40px (field), xs = 24px */
export type BlueSize = 'md' | 'sm' | 'xs';
export type BlueFieldSize = 'md' | 'sm';
export type BlueProminence = 'primary' | 'secondary' | 'tertiary';
export type BlueButtonColor = 'common' | 'danger' | 'inverted';
export type BlueBadgeColor = 'blue' | 'green' | 'red' | 'yellow' | 'tosca' | 'light-blue' | 'gray';
export type BlueBannerVariant = 'neutral' | 'info' | 'success' | 'alert' | 'danger';

export interface BlueButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  prominence?: BlueProminence;
  color?: BlueButtonColor;
  size?: BlueSize;
  loading?: boolean;
  fullWidth?: boolean;
  /** Ikon sebelum label (atau satu-satunya isi jika tidak ada children) */
  icon?: ReactNode;
  children?: ReactNode;
}

/** Tautan (<a>) dengan tampilan BlueButton, untuk navigasi atau unduhan file */
export interface BlueLinkButtonProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  prominence?: BlueProminence;
  color?: BlueButtonColor;
  size?: BlueSize;
  fullWidth?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
}

export interface BlueIconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode;
  /** Wajib untuk aksesibilitas karena tombol tidak memiliki label teks */
  'aria-label': string;
  tone?: 'neutral' | 'brand' | 'danger';
  size?: BlueSize;
}

interface BlueFieldShared {
  label?: ReactNode;
  helperText?: ReactNode;
  error?: ReactNode;
  fieldSize?: BlueFieldSize;
  /** filled = latar abu (default BLUE), outline = latar putih bergaris (search bar) */
  variant?: 'filled' | 'outline';
  className?: string;
}

export interface BlueTextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'>, BlueFieldShared {
  leadingIcon?: ReactNode;
  trailing?: ReactNode;
}

export interface BlueSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'>, BlueFieldShared {
  leadingIcon?: ReactNode;
  children: ReactNode;
}

export interface BlueTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, BlueFieldShared {}

export interface BlueCheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode;
}

export interface BlueSwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode;
}

export interface BlueChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  size?: 'md' | 'sm';
  icon?: ReactNode;
  children: ReactNode;
}

export interface BlueBadgeProps {
  color?: BlueBadgeColor;
  prominence?: BlueProminence;
  size?: 'sm' | 'md';
  /** Titik kecil sebelum label, cocok untuk status (Aktif / Nonaktif) */
  dot?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

export interface BlueCardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Aksi di sisi kanan header (tombol, filter, dll.) */
  actions?: ReactNode;
  footer?: ReactNode;
  elevated?: boolean;
  compact?: boolean;
  /** Hilangkan padding body, misalnya untuk tabel yang menempel ke tepi kartu */
  flush?: boolean;
  id?: string;
  className?: string;
  children: ReactNode;
}

export interface BlueBannerProps {
  variant?: BlueBannerVariant;
  title?: ReactNode;
  icon?: ReactNode;
  onDismiss?: () => void;
  className?: string;
  children?: ReactNode;
}

export interface BlueModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Kelas tambahan untuk kotak dialog, misalnya lebar kustom (max-w-*) */
  className?: string;
  footer?: ReactNode;
  /** Tutup modal saat latar belakang diklik (default: true) */
  closeOnBackdrop?: boolean;
  hideCloseButton?: boolean;
  children: ReactNode;
}

export interface BlueTabItem {
  key: string;
  label: ReactNode;
}

export interface BlueTabsProps {
  items: BlueTabItem[];
  activeKey: string;
  onChange: (key: string) => void;
  className?: string;
}

export interface BluePaginationProps {
  current: number;
  totalPages: number;
  onChange: (page: number) => void;
  className?: string;
}

export interface BlueSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
  className?: string;
  label?: string;
}

export interface BlueEmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export interface BlueAvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}
