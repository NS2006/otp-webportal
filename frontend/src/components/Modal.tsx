import { BlueModal } from './blue';

interface ModalProps {
  /** Status visibilitas modal */
  isOpen: boolean;
  /** Dijalankan saat modal ditutup */
  onClose: () => void;
  /** Judul teks di bagian header modal */
  title: string;
  /** Komponen children yang akan dirender di dalam modal */
  children: React.ReactNode;
  /** Lebar maksimum kontainer modal (kelas Tailwind max-w-*) */
  maxWidth?: string;
}

/**
 * Modal Component
 *
 * Pembungkus dialog modal universal berbasis BlueModal (BLUE3): latar gelap,
 * penutupan saat klik di luar kotak atau tombol Escape, serta header dengan tombol close.
 */
export default function Modal({ isOpen, onClose, title, children, maxWidth = "max-w-md" }: ModalProps) {
  return (
    <BlueModal open={isOpen} onClose={onClose} title={title} className={maxWidth}>
      {children}
    </BlueModal>
  );
}
