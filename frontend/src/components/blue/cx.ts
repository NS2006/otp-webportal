/** Menggabungkan nama kelas CSS dan mengabaikan nilai kosong */
export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
