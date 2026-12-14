import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from './cx';
import type { BluePaginationProps, BlueTabsProps } from './types';

/**
 * BlueTabs
 *
 * Tab bergaris bawah: tab aktif berwarna biru dengan garis sorot 2px.
 */
export function BlueTabs({ items, activeKey, onChange, className }: BlueTabsProps) {
  return (
    <div role="tablist" className={cx('blue-tabs', className)}>
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            className={cx('blue-tabs__item', active && 'blue-tabs__item--active')}
            onClick={() => onChange(item.key)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Menyusun daftar nomor halaman yang ditampilkan:
 * halaman pertama, terakhir, serta halaman di sekitar halaman aktif ("..." untuk celah).
 */
function getPageItems(current: number, totalPages: number): Array<number | 'gap'> {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);

  const pages = new Set([1, totalPages, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  const items: Array<number | 'gap'> = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) items.push('gap');
    items.push(page);
  });
  return items;
}

/**
 * BluePagination
 *
 * Navigasi halaman dengan tombol bulat; halaman aktif berisi biru.
 */
export function BluePagination({ current, totalPages, onChange, className }: BluePaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Pagination" className={cx('blue-pagination', className)}>
      <button
        type="button"
        className="blue-pagination__button"
        onClick={() => onChange(current - 1)}
        disabled={current <= 1}
        aria-label="Previous page"
      >
        <ChevronLeft size={18} />
      </button>

      {getPageItems(current, totalPages).map((item, index) =>
        item === 'gap' ? (
          <span key={`gap-${index}`} className="blue-pagination__ellipsis">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            className={cx('blue-pagination__button', item === current && 'blue-pagination__button--active')}
            onClick={() => onChange(item)}
            aria-current={item === current ? 'page' : undefined}
          >
            {item}
          </button>
        ),
      )}

      <button
        type="button"
        className="blue-pagination__button"
        onClick={() => onChange(current + 1)}
        disabled={current >= totalPages}
        aria-label="Next page"
      >
        <ChevronRight size={18} />
      </button>
    </nav>
  );
}
