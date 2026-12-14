import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cx } from './cx';
import { BlueIconButton } from './IconButton';
import type { BlueModalProps } from './types';

/** Urutan modal yang sedang terbuka (paling akhir = paling atas), untuk penanganan tombol Escape */
const openModalStack: symbol[] = [];

/**
 * BlueModal
 *
 * Dialog BLUE3 (radius 16px) yang dirender lewat portal ke document.body.
 * Menutup saat tombol Escape ditekan atau latar belakang diklik.
 */
export function BlueModal({
  open,
  onClose,
  title,
  size = 'md',
  className,
  footer,
  closeOnBackdrop = true,
  hideCloseButton = false,
  children,
}: BlueModalProps) {
  // onClose terbaru disimpan di ref agar efek Escape tidak dipasang ulang setiap render
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Tutup modal dengan tombol Escape selama modal terbuka. Jika beberapa modal bertumpuk
  // (misalnya konfirmasi di atas modal detail), hanya modal paling atas yang ditutup.
  useEffect(() => {
    if (!open) return;
    const modalId = Symbol('blue-modal');
    openModalStack.push(modalId);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openModalStack[openModalStack.length - 1] === modalId) {
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      openModalStack.splice(openModalStack.indexOf(modalId), 1);
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="blue-modal-overlay"
      onClick={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={cx('blue-modal', `blue-modal--${size}`, className)}
      >
        {title || !hideCloseButton ? (
          <div className="blue-modal__header">
            {title ? <h3 className="blue-modal__title">{title}</h3> : <span className="flex-1" />}
            {hideCloseButton ? null : (
              <BlueIconButton icon={<X size={20} />} aria-label="Close" size="xs" onClick={onClose} />
            )}
          </div>
        ) : null}
        <div className="blue-modal__body">{children}</div>
        {footer ? <div className="blue-modal__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
