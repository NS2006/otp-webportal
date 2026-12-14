import type { TFunction } from "i18next";
import type { Alignment, Borders, Cell, CellValue, Fill, Font, Workbook, Worksheet } from "exceljs";
import type { OtpNotification, OtpRevealInfo } from "../types/Model";
import type { OtpExportResponse, OtpHistoryExportResponse } from "./OTPService";
import { APP_TIME_ZONE_LABEL, toWibParts } from "../utils/dateTime";

/** Filter dan identitas yang dicatat di baris judul file */
export interface OtpExportContext {
  /** Kata kunci pencarian yang sedang aktif */
  search: string;
  /** Status konten yang sedang dipilih di toolbar */
  contentStatus: "active" | "archived" | "all";
  /** Filter lanjutan dari modal filter (receivedVia, type, startDate, endDate) */
  filters: Record<string, string>;
  /** Urutan waktu yang sedang aktif */
  sortOrder: "desc" | "asc";
  /** User yang melakukan ekspor */
  exportedBy: { name: string; email: string } | null;
}

/** Filter dan identitas ekspor OTP History (admin) yang dicatat di baris judul file */
export interface OtpHistoryExportContext {
  search: string;
  contentStatus: "active" | "archived" | "all";
  /** Filter dari modal filter (receivedVia, receivedStartDate/EndDate, revealStartDate/EndDate) */
  filters: Record<string, string>;
  /** Kolom urutan yang sedang aktif di tabel */
  sortBy: "receivedDate" | "store" | "revealedAt";
  sortOrder: "desc" | "asc";
  /** Admin yang melakukan ekspor */
  exportedBy: { name: string; email: string } | null;
}

// ============================================================
// GAYA (warna BLUE3, sama dengan portal)
// ============================================================

const COLOR = {
  brand: "FF0072FF",
  blue20: "FF0050BD",
  blue30: "FF005ED4",
  blue40: "FF006DEA",
  blue95: "FFE1F1FF",
  green40: "FF1C832A",
  green95: "FFD6F7DA",
  red40: "FFD33534",
  red95: "FFFFE6E6",
  yellow40: "FFA76005",
  yellow95: "FFFEEDB1",
  yellow99: "FFFFF8E0",
  orange40: "FFC54A00",
  orange95: "FFFFE6CE",
  tosca40: "FF00807C",
  tosca95: "FFD2F6F5",
  gray10: "FF19222A",
  gray30: "FF3B444C",
  gray60: "FF797F85",
  gray90: "FFE1E3E4",
  gray95: "FFF1F2F2",
  gray99: "FFF9F9FA",
  white: "FFFFFFFF",
} as const;

const FONT_NAME = "Calibri";
const MONO_FONT_NAME = "Consolas";

// Format tanggal & jam (sel tetap berupa tanggal asli sehingga bisa diurutkan/difilter di Excel)
const DATE_FORMAT = "dd/mm/yyyy hh:mm:ss";

// Batas aman isi satu sel (batas Excel 32.767 karakter)
const MAX_CELL_LENGTH = 32_000;

// Baris tetap di atas tabel: 1 judul, 2 subjudul, 3 jarak, 4 grup kolom, 5 judul kolom
const GROUP_ROW = 4;
const HEADER_ROW = 5;
const FIRST_DATA_ROW = 6;

const solid = (argb: string): Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const font = (options: Partial<Font> = {}): Partial<Font> => ({ name: FONT_NAME, size: 10, color: { argb: COLOR.gray10 }, ...options });

/** Garis bawah tipis abu-abu di setiap sel data */
const ROW_BORDER: Partial<Borders> = { bottom: { style: "thin", color: { argb: COLOR.gray90 } } };

/** Tampilan "badge" untuk sel status: latar lembut, teks tebal berwarna, rata tengah */
const BADGE = {
  green: { fill: solid(COLOR.green95), font: font({ bold: true, color: { argb: COLOR.green40 } }) },
  blue: { fill: solid(COLOR.blue95), font: font({ bold: true, color: { argb: COLOR.blue40 } }) },
  gray: { fill: solid(COLOR.gray95), font: font({ bold: true, color: { argb: COLOR.gray60 } }) },
  amber: { fill: solid(COLOR.yellow95), font: font({ bold: true, color: { argb: COLOR.yellow40 } }) },
  red: { fill: solid(COLOR.red95), font: font({ bold: true, color: { argb: COLOR.red40 } }) },
};

/** Kelompok kolom: judul grup berwarna gelap, judul kolom berwarna muda dengan garis bawah senada */
interface ColumnGroup {
  label: string;
  /** Jumlah kolom dalam grup */
  span: number;
  dark: string;
  tint: string;
}

interface ColumnDef {
  header: string;
  width: number;
}

// ============================================================
// UTILITAS
// ============================================================

/**
 * Mengubah waktu menjadi nomor seri tanggal Excel menurut jam WIB, sama dengan jam yang tampil
 * di portal (tidak bergantung pada zona waktu komputer yang mengekspor).
 */
const toExcelDate = (value: string | null | undefined): number | null => {
  if (!value) return null;
  const p = toWibParts(value);
  const wibAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hours, p.minutes, p.seconds);
  return (wibAsUtc - Date.UTC(1899, 11, 30)) / 86_400_000;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Tanggal & jam WIB, contoh "14/12/2026 14:56 WIB" */
const formatDateTime = (d: Date) => {
  const p = toWibParts(d);
  return `${pad(p.day)}/${pad(p.month)}/${p.year} ${pad(p.hours)}:${pad(p.minutes)} ${APP_TIME_ZONE_LABEL}`;
};

const clip = (text: string) => (text.length > MAX_CELL_LENGTH ? `${text.slice(0, MAX_CELL_LENGTH)}…` : text);

/** Nama sheet Excel: maksimal 31 karakter dan tanpa karakter terlarang */
const sheetName = (name: string) => name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31);

const channelLabel = (via: string) => {
  const upperVia = via?.toUpperCase();
  if (upperVia === "WA4B") return "WhatsApp Business";
  if (upperVia === "WA") return "WhatsApp";
  return "SMS";
};

/** Warna teks saluran, sama dengan badge di portal (WhatsApp hijau, WhatsApp Business tosca, SMS biru) */
const channelColor = (via: string) => {
  const upperVia = via?.toUpperCase();
  if (upperVia === "WA4B") return COLOR.tosca40;
  if (upperVia === "WA") return COLOR.green40;
  return COLOR.blue40;
};

const applyStyle = (cell: Cell, style: { font?: Partial<Font>; fill?: Fill; alignment?: Partial<Alignment> }) => {
  if (style.font) cell.font = style.font;
  if (style.fill) cell.fill = style.fill;
  if (style.alignment) cell.alignment = { ...cell.alignment, ...style.alignment };
};

/**
 * Menyiapkan kerangka sheet: lebar kolom, judul (banner), subjudul, baris grup kolom,
 * baris judul kolom, filter otomatis, freeze pane, dan pengaturan cetak.
 */
const setupSheet = (
  worksheet: Worksheet,
  options: { title: string; subtitle: string; groups: ColumnGroup[]; columns: ColumnDef[]; frozenColumns: number }
) => {
  const { title, subtitle, groups, columns, frozenColumns } = options;
  const lastColumn = columns.length;

  worksheet.columns = columns.map((c) => ({ width: c.width }));

  // Baris 1: judul di atas latar biru brand
  worksheet.mergeCells(1, 1, 1, lastColumn);
  const titleCell = worksheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = font({ size: 16, bold: true, color: { argb: COLOR.white } });
  titleCell.fill = solid(COLOR.brand);
  titleCell.alignment = { vertical: "middle", indent: 1 };
  worksheet.getRow(1).height = 34;

  // Baris 2: subjudul (siapa, kapan, jumlah, filter)
  worksheet.mergeCells(2, 1, 2, lastColumn);
  const subtitleCell = worksheet.getCell(2, 1);
  subtitleCell.value = subtitle;
  subtitleCell.font = font({ size: 10, color: { argb: COLOR.blue20 } });
  subtitleCell.fill = solid(COLOR.blue95);
  subtitleCell.alignment = { vertical: "middle", indent: 1 };
  worksheet.getRow(2).height = 22;

  // Baris 3: jarak
  worksheet.getRow(3).height = 8;

  // Baris 4: grup kolom (berwarna gelap) dan baris 5: judul kolom (berwarna muda)
  let column = 1;
  for (const group of groups) {
    const from = column;
    const to = column + group.span - 1;
    if (to > from) worksheet.mergeCells(GROUP_ROW, from, GROUP_ROW, to);
    const groupCell = worksheet.getCell(GROUP_ROW, from);
    groupCell.value = group.label;
    groupCell.font = font({ size: 10, bold: true, color: { argb: COLOR.white } });
    groupCell.fill = solid(group.dark);
    groupCell.alignment = { vertical: "middle", horizontal: "center" };
    groupCell.border = { left: { style: "thin", color: { argb: COLOR.white } }, right: { style: "thin", color: { argb: COLOR.white } } };

    for (let c = from; c <= to; c++) {
      const headerCell = worksheet.getCell(HEADER_ROW, c);
      headerCell.value = columns[c - 1].header;
      headerCell.font = font({ bold: true });
      headerCell.fill = solid(group.tint);
      headerCell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      headerCell.border = {
        bottom: { style: "medium", color: { argb: group.dark } },
        right: { style: "thin", color: { argb: COLOR.white } },
      };
    }
    column = to + 1;
  }
  worksheet.getRow(GROUP_ROW).height = 20;
  worksheet.getRow(HEADER_ROW).height = 32;

  worksheet.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: HEADER_ROW, column: lastColumn } };
  worksheet.views = [{ state: "frozen", xSplit: frozenColumns, ySplit: HEADER_ROW, activeCell: `A${FIRST_DATA_ROW}` }];
  worksheet.pageSetup = {
    orientation: "landscape",
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: `${GROUP_ROW}:${HEADER_ROW}`,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
  };
};

/** Gaya dasar sel data: zebra, garis bawah, rata atas */
const styleDataRow = (worksheet: Worksheet, rowNumber: number, columnCount: number) => {
  const isStriped = (rowNumber - FIRST_DATA_ROW) % 2 === 1;
  for (let c = 1; c <= columnCount; c++) {
    const cell = worksheet.getCell(rowNumber, c);
    cell.font = font();
    cell.border = ROW_BORDER;
    cell.alignment = { vertical: "top" };
    if (isStriped) cell.fill = solid(COLOR.gray99);
  }
};

// ============================================================
// DATA
// ============================================================

/** Satu OTP di file Excel; sama untuk OTP Logs (user) dan OTP History (admin) */
interface ExportOtpRow {
  receivedDate: string;
  storeName: string | null;
  storePhoneNumber: string | null;
  senderName: string | null;
  receivedVia: string;
  type: string;
  isRevealed: boolean;
  contentPurgedAt: string | null;
  reveal: OtpRevealInfo | null;
  notifications: OtpNotification[];
  /** Kode & pesan, hanya untuk OTP Logs. OTP History (admin) tidak pernah memuat konten OTP. */
  content?: { code: string | null; message: string | null; hasMessage: boolean };
}

/** Bagian yang berbeda antara workbook OTP Logs dan OTP History */
interface OtpWorkbookOptions {
  rows: ExportOtpRow[];
  /** Judul sekaligus nama sheet pertama */
  title: string;
  /** Potongan subjudul sheet pertama (yang kosong dilewati) */
  subtitleParts: (string | null | false)[];
  /** Tampilkan grup kolom "Kode & Pesan" (hanya OTP Logs) */
  includeContent: boolean;
  exportedBy: { name: string; email: string } | null;
  exportedAt: Date;
}

type OtpColumnKey =
  | "no" | "receivedAt" | "store" | "receivingNumber" | "sender" | "channel" | "type"
  | "contentStatus" | "contentDeletedAt"
  | "revealStatus" | "revealedBy" | "revealedByEmail" | "revealedAt"
  | "code" | "message"
  | "emailsSent" | "emailsFailed" | "sentTo" | "failedTo";

interface OtpColumn extends ColumnDef {
  key: OtpColumnKey;
}

/** Huruf kolom Excel dari nomor kolom (1 = A, 19 = S) */
const columnLetter = (n: number) => {
  let letters = "";
  while (n > 0) {
    const remainder = (n - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
};

/** Pembantu teks terjemahan untuk file ekspor */
const exportText = (t: TFunction) => {
  const col = (key: string) => t(`otpExport.columns.${key}`);
  return {
    v: (key: string) => t(`otpExport.values.${key}`),
    col,
    // Judul kolom tanggal diberi keterangan zona waktu, misalnya "Waktu Diterima (WIB)"
    dateCol: (key: string) => `${col(key)} (${APP_TIME_ZONE_LABEL})`,
    group: (key: string) => t(`otpExport.groups.${key}`),
    sub: (key: string, options?: Record<string, unknown>) => t(`otpExport.subtitle.${key}`, options),
  };
};

/** Awal subjudul yang sama untuk semua ekspor: siapa & kapan mengekspor, dan jumlah OTP */
const exportSummary = (
  t: TFunction,
  result: { totalItems: number; exportedItems: number; truncated: boolean },
  exportedBy: { name: string } | null,
  exportedAt: Date
) => {
  const { sub } = exportText(t);
  return [
    exportedBy ? sub("exportedBy", { name: exportedBy.name }) : null,
    formatDateTime(exportedAt),
    result.truncated
      ? sub("truncated", { count: result.exportedItems, total: result.totalItems })
      : sub("count", { count: result.exportedItems }),
  ];
};

// ============================================================
// WORKBOOK
// ============================================================

/**
 * Membuat workbook Excel OTP (berwarna, mengikuti desain BLUE3) dan mengembalikan isinya.
 *
 * 1. Sheet OTP          — satu baris per OTP: penerimaan, status konten, reveal, (kode/pesan), ringkasan email.
 * 2. Notifikasi Email   — satu baris per penerima email; "No. OTP" adalah tautan ke baris OTP di sheet 1.
 */
async function createOtpWorkbook(options: OtpWorkbookOptions, t: TFunction): Promise<ArrayBuffer> {
  // Library Excel hanya dimuat saat user benar-benar mengekspor
  const ExcelJS = (await import("exceljs")).default;

  const { v, col, dateCol, group, sub } = exportText(t);
  const { rows: otps, includeContent } = options;

  const workbook: Workbook = new ExcelJS.Workbook();
  workbook.creator = options.exportedBy?.name ?? "OTP Web Portal";
  workbook.created = options.exportedAt;
  workbook.title = options.title;

  const otpSheetName = sheetName(options.title);

  // ============================================================
  // SHEET 1: OTP (satu baris per OTP)
  // ============================================================
  const otpSheet = workbook.addWorksheet(otpSheetName, { properties: { tabColor: { argb: COLOR.brand } } });

  const column = (key: OtpColumnKey, width: number, isDate = false): OtpColumn => ({
    key,
    header: isDate ? dateCol(key) : col(key),
    width,
  });

  const columnGroups = [
    {
      key: "receipt", dark: COLOR.blue30, tint: COLOR.blue95,
      columns: [
        column("no", 6), column("receivedAt", 21, true), column("store", 30), column("receivingNumber", 19),
        column("sender", 18), column("channel", 18), column("type", 13),
      ],
    },
    {
      key: "content", dark: COLOR.tosca40, tint: COLOR.tosca95,
      columns: [column("contentStatus", 16), column("contentDeletedAt", 22, true)],
    },
    {
      key: "reveal", dark: COLOR.green40, tint: COLOR.green95,
      columns: [column("revealStatus", 16), column("revealedBy", 20), column("revealedByEmail", 28), column("revealedAt", 21, true)],
    },
    ...(includeContent
      ? [{ key: "codeMessage", dark: COLOR.orange40, tint: COLOR.orange95, columns: [column("code", 30), column("message", 55)] }]
      : []),
    {
      key: "email", dark: COLOR.yellow40, tint: COLOR.yellow95,
      columns: [column("emailsSent", 12), column("emailsFailed", 12), column("sentTo", 45), column("failedTo", 45)],
    },
  ];
  const otpColumns = columnGroups.flatMap((g) => g.columns);
  const columnNumber = new Map(otpColumns.map((c, i) => [c.key, i + 1]));

  setupSheet(otpSheet, {
    title: options.title,
    subtitle: options.subtitleParts.filter(Boolean).join("   •   "),
    groups: columnGroups.map((g) => ({ label: group(g.key), span: g.columns.length, dark: g.dark, tint: g.tint })),
    columns: otpColumns,
    frozenColumns: 3,
  });

  // Nomor baris setiap OTP di sheet 1, untuk tautan dari sheet notifikasi email
  const otpRowNumbers: number[] = [];

  otps.forEach((otp, index) => {
    const rowNumber = FIRST_DATA_ROW + index;
    otpRowNumbers.push(rowNumber);

    const isPurged = otp.contentPurgedAt !== null;
    const notifications = otp.notifications ?? [];
    const sent = notifications.filter((n) => n.status === "SENT");
    const failed = notifications.filter((n) => n.status === "FAILED");

    const values: Partial<Record<OtpColumnKey, CellValue>> = {
      no: index + 1,
      receivedAt: toExcelDate(otp.receivedDate),
      store: otp.storeName ?? "-",
      receivingNumber: otp.storePhoneNumber ?? "-",
      sender: otp.senderName ?? "-",
      channel: channelLabel(otp.receivedVia),
      type: otp.type === "link" ? v("link") : v("numericCode"),
      contentStatus: isPurged ? v("archived") : v("active"),
      contentDeletedAt: toExcelDate(otp.contentPurgedAt),
      revealStatus: otp.isRevealed ? v("revealed") : v("hidden"),
      revealedBy: otp.reveal?.user.name ?? "",
      revealedByEmail: otp.reveal?.user.email ?? "",
      revealedAt: toExcelDate(otp.reveal?.revealedAt),
      emailsSent: sent.length,
      emailsFailed: failed.length,
      sentTo: clip(sent.map((n) => `${n.recipientName} <${n.recipientEmail}>`).join("\n")),
      failedTo: clip(failed.map((n) => `${n.recipientName} <${n.recipientEmail}>${n.errorMessage ? ` - ${n.errorMessage}` : ""}`).join("\n")),
    };

    // Kode & pesan (OTP Logs): hanya untuk OTP yang sudah direveal dan kontennya masih ada
    const { content } = otp;
    if (includeContent && content) {
      values.code = isPurged ? v("contentDeleted") : !otp.isRevealed ? v("codeHidden") : clip(content.code ?? "-");
      values.message = isPurged
        ? v("contentDeleted")
        : !otp.isRevealed
          ? (content.hasMessage ? v("codeHidden") : "-")
          : clip(content.message ?? "-");
    }

    otpSheet.getRow(rowNumber).values = otpColumns.map((c) => values[c.key] ?? null);

    // Gaya dasar diterapkan setelah nilai ditulis, lalu ditimpa gaya khusus per kolom
    styleDataRow(otpSheet, rowNumber, otpColumns.length);
    const cell = (key: OtpColumnKey) => otpSheet.getCell(rowNumber, columnNumber.get(key)!);

    // No. dan kolom tanggal
    applyStyle(cell("no"), { font: font({ color: { argb: COLOR.gray60 } }), alignment: { horizontal: "center" } });
    for (const key of ["receivedAt", "contentDeletedAt", "revealedAt"] as const) cell(key).numFmt = DATE_FORMAT;
    applyStyle(cell("contentDeletedAt"), { font: font({ color: { argb: COLOR.gray60 } }) });

    // Store, nomor penerima, saluran
    applyStyle(cell("store"), { font: font({ bold: true }), alignment: { wrapText: true } });
    applyStyle(cell("receivingNumber"), { font: font({ color: { argb: COLOR.gray60 } }) });
    applyStyle(cell("channel"), { font: font({ bold: true, color: { argb: channelColor(otp.receivedVia) } }) });

    // Status konten & status reveal sebagai "badge"
    applyStyle(cell("contentStatus"), { ...(isPurged ? BADGE.gray : BADGE.blue), alignment: { horizontal: "center" } });
    applyStyle(cell("revealStatus"), { ...(otp.isRevealed ? BADGE.green : BADGE.amber), alignment: { horizontal: "center" } });
    applyStyle(cell("revealedByEmail"), { font: font({ color: { argb: COLOR.gray60 } }) });

    // Kode & pesan: kode yang tampil memakai huruf monospace; keterangan tersembunyi/dihapus dimiringkan
    if (includeContent && content) {
      if (isPurged) {
        applyStyle(cell("code"), { font: font({ italic: true, color: { argb: COLOR.gray60 } }) });
        applyStyle(cell("message"), { font: font({ italic: true, color: { argb: COLOR.gray60 } }) });
      } else if (!otp.isRevealed) {
        applyStyle(cell("code"), { font: font({ italic: true, color: { argb: COLOR.yellow40 } }), fill: solid(COLOR.yellow99) });
        applyStyle(cell("message"), { font: font({ italic: true, color: { argb: content.hasMessage ? COLOR.yellow40 : COLOR.gray60 } }) });
      } else {
        applyStyle(cell("code"), {
          font: { name: MONO_FONT_NAME, size: 11, bold: true, color: { argb: COLOR.blue20 } },
          alignment: { wrapText: otp.type === "link" },
        });
        applyStyle(cell("message"), { font: font({ color: { argb: COLOR.gray30 } }), alignment: { wrapText: true } });
      }
    }

    // Ringkasan email: terkirim hijau, gagal merah
    applyStyle(cell("emailsSent"), {
      font: font({ bold: sent.length > 0, color: { argb: sent.length > 0 ? COLOR.green40 : COLOR.gray60 } }),
      alignment: { horizontal: "center" },
    });
    applyStyle(cell("emailsFailed"), failed.length > 0
      ? { ...BADGE.red, alignment: { horizontal: "center" } }
      : { font: font({ color: { argb: COLOR.gray60 } }), alignment: { horizontal: "center" } });
    applyStyle(cell("sentTo"), { font: font({ size: 9, color: { argb: COLOR.gray30 } }), alignment: { wrapText: true } });
    applyStyle(cell("failedTo"), { font: font({ size: 9, color: { argb: COLOR.red40 } }), alignment: { wrapText: true } });
  });

  // ============================================================
  // SHEET 2: NOTIFIKASI EMAIL (satu baris per penerima)
  // ============================================================
  const emailSheet = workbook.addWorksheet(sheetName(t("otpExport.sheets.emails")), {
    properties: { tabColor: { argb: COLOR.yellow40 } },
  });

  const allNotifications = otps.flatMap((otp) => otp.notifications ?? []);
  const sentCount = allNotifications.filter((n) => n.status === "SENT").length;

  const emailColumns: ColumnDef[] = [
    { header: col("otpNo"), width: 10 },
    { header: dateCol("receivedAt"), width: 21 },
    { header: col("store"), width: 30 },
    { header: col("sender"), width: 18 },
    { header: col("recipientName"), width: 22 },
    { header: col("recipientEmail"), width: 30 },
    { header: col("emailStatus"), width: 14 },
    { header: dateCol("sentAt"), width: 20 },
    { header: col("failureReason"), width: 55 },
  ];

  setupSheet(emailSheet, {
    title: t("otpExport.sheets.emails"),
    subtitle: [
      sub("emails", { total: allNotifications.length, sent: sentCount, failed: allNotifications.length - sentCount }),
      sub("emailsHint", { sheet: otpSheetName }),
    ].join("   •   "),
    groups: [
      { label: group("otp"), span: 4, dark: COLOR.blue30, tint: COLOR.blue95 },
      { label: group("recipient"), span: 5, dark: COLOR.yellow40, tint: COLOR.yellow95 },
    ],
    columns: emailColumns,
    frozenColumns: 1,
  });

  let emailRowNumber = FIRST_DATA_ROW;
  otps.forEach((otp, index) => {
    for (const n of otp.notifications ?? []) {
      const isSent = n.status === "SENT";

      emailSheet.getRow(emailRowNumber).values = [
        // Tautan ke baris OTP di sheet pertama
        { text: String(index + 1), hyperlink: `#'${otpSheetName}'!A${otpRowNumbers[index]}` },
        toExcelDate(otp.receivedDate),
        otp.storeName ?? "-",
        otp.senderName ?? "-",
        n.recipientName,
        n.recipientEmail,
        isSent ? v("sent") : v("failed"),
        toExcelDate(n.sentAt),
        n.errorMessage ?? "",
      ];

      styleDataRow(emailSheet, emailRowNumber, emailColumns.length);
      const cell = (c: number) => emailSheet.getCell(emailRowNumber, c);
      applyStyle(cell(1), { font: font({ bold: true, underline: true, color: { argb: COLOR.blue40 } }), alignment: { horizontal: "center" } });
      for (const c of [2, 8]) cell(c).numFmt = DATE_FORMAT;
      applyStyle(cell(3), { alignment: { wrapText: true } });
      applyStyle(cell(5), { font: font({ bold: true }) });
      applyStyle(cell(6), { font: font({ color: { argb: COLOR.gray60 } }) });
      applyStyle(cell(7), { ...(isSent ? BADGE.green : BADGE.red), alignment: { horizontal: "center" } });
      applyStyle(cell(9), { font: font({ color: { argb: COLOR.red40 } }), alignment: { wrapText: true } });

      emailRowNumber++;
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();

  // Nomor telepon, kode OTP, dan No. OTP sengaja disimpan sebagai teks (angka nol di depan tetap ada)
  return suppressNumberAsTextWarnings(buffer as ArrayBuffer, [
    { file: "xl/worksheets/sheet1.xml", ref: `A1:${columnLetter(otpColumns.length)}${Math.max(FIRST_DATA_ROW + otps.length - 1, HEADER_ROW)}` },
    { file: "xl/worksheets/sheet2.xml", ref: `A1:${columnLetter(emailColumns.length)}${Math.max(emailRowNumber - 1, HEADER_ROW)}` },
  ]);
}

/**
 * Workbook OTP Logs (sisi user).
 *
 * Kode & pesan hanya ditulis untuk OTP yang sudah direveal dan kontennya belum dihapus;
 * selain itu sel diisi keterangan "[Disembunyikan …]" atau "[Dihapus …]".
 */
export async function buildOtpLogsWorkbook(result: OtpExportResponse, context: OtpExportContext, t: TFunction): Promise<ArrayBuffer> {
  const { v, sub } = exportText(t);
  const { filters } = context;
  const exportedAt = new Date();

  return createOtpWorkbook({
    title: t("otpExport.sheets.otps"),
    includeContent: true,
    exportedBy: context.exportedBy,
    exportedAt,
    rows: result.data.map((otp) => ({
      receivedDate: otp.receivedDate,
      storeName: otp.storeName,
      storePhoneNumber: otp.storePhoneNumber,
      senderName: otp.senderName,
      receivedVia: otp.receivedVia,
      type: otp.type,
      isRevealed: otp.isRevealed,
      contentPurgedAt: otp.contentPurgedAt,
      reveal: otp.reveal,
      notifications: otp.notifications,
      content: { code: otp.code, message: otp.message, hasMessage: otp.hasMessage },
    })),
    // Subjudul: siapa & kapan mengekspor, jumlah OTP, dan filter yang dipakai
    subtitleParts: [
      ...exportSummary(t, result, context.exportedBy, exportedAt),
      sub("contentStatus", { value: v(context.contentStatus) }),
      context.search ? sub("search", { value: context.search }) : null,
      filters.receivedVia ? sub("channel", { value: channelLabel(filters.receivedVia) }) : null,
      filters.type ? sub("type", { value: filters.type === "link" ? v("link") : v("numericCode") }) : null,
      filters.startDate || filters.endDate ? sub("dateRange", { from: filters.startDate || "…", to: filters.endDate || "…" }) : null,
      context.sortOrder === "desc" ? v("latestFirst") : v("oldestFirst"),
    ],
  }, t);
}

/**
 * Workbook OTP History (sisi admin) untuk penelusuran: penerimaan, status konten, siapa yang
 * mereveal, dan log email. Tidak ada kolom kode & pesan, karena admin tidak dapat melihat kode OTP
 * (data dari server pun tidak memuatnya).
 */
export async function buildOtpHistoryWorkbook(
  result: OtpHistoryExportResponse,
  context: OtpHistoryExportContext,
  t: TFunction
): Promise<ArrayBuffer> {
  const { v, col, sub } = exportText(t);
  const { filters } = context;
  const exportedAt = new Date();

  // Keterangan urutan, misalnya "Urutan: Toko (A-Z)" atau "Urutan: Waktu Diterima (Terbaru dulu)"
  const sortColumn = context.sortBy === "store" ? col("store") : context.sortBy === "revealedAt" ? col("revealedAt") : col("receivedAt");
  const sortDirection = context.sortBy === "store"
    ? (context.sortOrder === "asc" ? v("aToZ") : v("zToA"))
    : (context.sortOrder === "asc" ? v("oldestFirst") : v("latestFirst"));

  return createOtpWorkbook({
    title: t("otpExport.sheets.history"),
    includeContent: false,
    exportedBy: context.exportedBy,
    exportedAt,
    rows: result.data.map((otp) => ({
      receivedDate: otp.receivedDate,
      storeName: otp.store?.name ?? null,
      storePhoneNumber: otp.store?.phoneNumber ?? null,
      senderName: otp.sender?.name ?? null,
      receivedVia: otp.receivedVia,
      type: otp.type,
      isRevealed: otp.isRevealed,
      contentPurgedAt: otp.contentPurgedAt,
      reveal: otp.reveal,
      notifications: otp.notifications ?? [],
    })),
    subtitleParts: [
      ...exportSummary(t, result, context.exportedBy, exportedAt),
      sub("noContent"),
      sub("contentStatus", { value: v(context.contentStatus) }),
      context.search ? sub("search", { value: context.search }) : null,
      filters.receivedVia ? sub("channel", { value: channelLabel(filters.receivedVia) }) : null,
      filters.receivedStartDate || filters.receivedEndDate
        ? sub("dateRange", { from: filters.receivedStartDate || "…", to: filters.receivedEndDate || "…" })
        : null,
      filters.revealStartDate || filters.revealEndDate
        ? sub("revealRange", { from: filters.revealStartDate || "…", to: filters.revealEndDate || "…" })
        : null,
      sub("sortBy", { column: sortColumn, order: sortDirection }),
    ],
  }, t);
}

/** Bagian API zip milik SheetJS (XLSX.CFB) yang dipakai untuk menyunting file .xlsx */
interface ZipContainer {
  FullPaths: string[];
  FileIndex: { content: Uint8Array | number[]; size: number }[];
}
interface ZipLibrary {
  read: (data: Uint8Array, options: { type: "array" }) => ZipContainer;
  write: (container: ZipContainer, options: { fileType: "zip"; type: "array"; compression: boolean }) => ArrayBuffer | Uint8Array | number[];
}

/**
 * Menambahkan pengaturan <ignoredErrors> ke sheet agar Excel tidak menampilkan segitiga hijau
 * "angka disimpan sebagai teks" (exceljs belum mendukung pengaturan ini). Zip disunting memakai
 * library SheetJS yang sudah ada di proyek.
 */
async function suppressNumberAsTextWarnings(buffer: ArrayBuffer, sheets: { file: string; ref: string }[]): Promise<ArrayBuffer> {
  // Build ESM (browser) mengekspor CFB langsung; build CommonJS (Node) lewat export default
  const sheetjs = await import("xlsx");
  const zip = (sheetjs.CFB ?? (sheetjs as unknown as { default?: { CFB?: unknown } }).default?.CFB) as ZipLibrary;
  const container = zip.read(new Uint8Array(buffer), { type: "array" });

  for (const { file, ref } of sheets) {
    const index = container.FullPaths.findIndex((path) => path.endsWith(`/${file}`));
    if (index < 0) continue;
    const entry = container.FileIndex[index];
    const xml = new TextDecoder().decode(Uint8Array.from(entry.content));
    if (xml.includes("<ignoredErrors")) continue;

    // Menurut skema, <ignoredErrors> berada setelah pengaturan cetak dan sebelum gambar/tabel/ekstensi
    const ignoredErrors = `<ignoredErrors><ignoredError sqref="${ref}" numberStoredAsText="1"/></ignoredErrors>`;
    const insertAt = ["<drawing", "<legacyDrawing", "<tableParts", "<extLst", "</worksheet>"]
      .map((tag) => xml.indexOf(tag))
      .filter((position) => position >= 0)
      .sort((a, b) => a - b)[0];
    const updated = new TextEncoder().encode(xml.slice(0, insertAt) + ignoredErrors + xml.slice(insertAt));
    entry.content = updated;
    entry.size = updated.length;
  }

  const output = zip.write(container, { fileType: "zip", type: "array", compression: true });
  return output instanceof ArrayBuffer ? output : Uint8Array.from(output).buffer;
}

/** Nama file ekspor dengan tanggal & jam WIB, misalnya "Log-OTP_2026-12-14_1430.xlsx" */
const exportFileName = (baseName: string, now: Date) => {
  const p = toWibParts(now);
  return `${baseName}_${p.year}-${pad(p.month)}-${pad(p.day)}_${pad(p.hours)}${pad(p.minutes)}.xlsx`;
};

export const otpLogsFileName = (t: TFunction, now = new Date()) => exportFileName(t("otpExport.fileName"), now);

/** Nama file ekspor OTP History, misalnya "Riwayat-OTP_2026-12-14_1430.xlsx" */
export const otpHistoryFileName = (t: TFunction, now = new Date()) => exportFileName(t("otpExport.historyFileName"), now);

/** Mengunduh isi workbook sebagai file .xlsx di browser */
const downloadWorkbook = (buffer: ArrayBuffer, fileName: string) => {
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
};

/**
 * Membuat file Excel OTP Logs (user) dan langsung mengunduhnya di browser.
 */
export async function downloadOtpLogsExcel(result: OtpExportResponse, context: OtpExportContext, t: TFunction) {
  downloadWorkbook(await buildOtpLogsWorkbook(result, context, t), otpLogsFileName(t));
}

/**
 * Membuat file Excel OTP History (admin, tanpa kode & pesan) dan langsung mengunduhnya di browser.
 */
export async function downloadOtpHistoryExcel(result: OtpHistoryExportResponse, context: OtpHistoryExportContext, t: TFunction) {
  downloadWorkbook(await buildOtpHistoryWorkbook(result, context, t), otpHistoryFileName(t));
}
