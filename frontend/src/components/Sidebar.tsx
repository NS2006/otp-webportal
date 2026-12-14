import { NavLink } from 'react-router-dom';

import {
  LayoutDashboard,
  Users,
  Store,
  KeyRound,
  Settings,
  FileSpreadsheet,
  History,
  Smartphone,
} from 'lucide-react';

import { useTranslation } from 'react-i18next';
import type { SidebarProps } from '../types/Props';

/**
 * Kelas dasar & aktif item menu sidebar (gaya navigasi BLUE3:
 * item aktif berlatar biru muda dengan teks biru).
 */
const baseItemClasses =
  "w-full flex items-center gap-3 h-10 px-3 rounded-lg text-body-2 text-left transition-colors";
const activeItemClasses = "bg-info-low text-info font-semibold";
const idleItemClasses = "text-ink-medium hover:bg-surface-medium hover:text-ink";

/**
 * Sidebar Component
 *
 * Komponen sidebar navigasi utama yang menampilkan menu berdasarkan hak akses (Admin / User)
 * beserta menu scroll section di halaman dashboard.
 */
export default function Sidebar({
  isAdmin,
  activeSection,
  onScrollToTop,
  onScrollToSection,
}: SidebarProps) {

  const { t } = useTranslation();

  /**
   * Untuk tombol menu yang menggunakan sistem scroll internal,
   * dengan menyesuaikan status aktif.
   */
  const getScrollMenuClasses = (isActive: boolean) =>
    `${baseItemClasses} ${isActive ? activeItemClasses : idleItemClasses}`;

  /**
   * Untuk tombol menu NavLink berbasis rute (router),
   * dengan mendeteksi status aktif.
   */
  const getNavMenuClasses = ({ isActive }: { isActive: boolean }) =>
    `${baseItemClasses} ${isActive ? activeItemClasses : idleItemClasses}`;

  return (
    <aside className="w-64 shrink-0 bg-surface border-r border-line-medium flex flex-col overflow-y-auto custom-scrollbar">

      {/* Konten Utama Navigasi (Menu User & Menu Admin Panel) */}
      <nav className="flex-1 p-4 space-y-6">

        {/* Bagian User Section */}
        <div className="space-y-1">

          <button
            onClick={onScrollToTop}
            className={getScrollMenuClasses(activeSection === 'dashboard')}
          >
            <LayoutDashboard size={18} />
            <span>{t("sidebar.dashboard")}</span>
          </button>

          <button
            onClick={() => onScrollToSection('otps-section', 'otps')}
            className={getScrollMenuClasses(activeSection === 'otps')}
          >
            <KeyRound size={18} />
            <span>{t("sidebar.otpLogs")}</span>
          </button>

          <button
            onClick={() => onScrollToSection('stores-section', 'stores')}
            className={getScrollMenuClasses(activeSection === 'stores')}
          >
            <Store size={18} />
            <span>{t("sidebar.assignedStores")}</span>
          </button>

        </div>

        {isAdmin && (
          <div className="space-y-1 pt-4 border-t border-line-medium">

            <p className="px-3 pb-2 text-label text-ink-low">
              {t("sidebar.adminPanel")}
            </p>

            <NavLink
              to="/admin/otp-reveals"
              className={getNavMenuClasses}
            >
              <History size={18} />
              <span>{t("sidebar.otpHistory")}</span>
            </NavLink>

            <NavLink
              to="/admin/users"
              className={getNavMenuClasses}
            >
              <Users size={18} />
              <span>{t("sidebar.manageUsers")}</span>
            </NavLink>

            <NavLink
              to="/admin/stores"
              className={getNavMenuClasses}
            >
              <Store size={18} />
              <span>{t("sidebar.manageStores")}</span>
            </NavLink>

            {/* Device Management */}
            <NavLink
              to="/admin/devices"
              className={getNavMenuClasses}
            >
              <Smartphone size={18} />
              <span>{t("sidebar.manageDevices")}</span>
            </NavLink>

            <NavLink
              to="/admin/import-excel"
              className={getNavMenuClasses}
            >
              <FileSpreadsheet size={18} />
              <span>{t("sidebar.importExcel")}</span>
            </NavLink>

            <NavLink
              to="/admin/settings"
              className={getNavMenuClasses}
            >
              <Settings size={18} />
              <span>{t("sidebar.systemSettings")}</span>
            </NavLink>

          </div>
        )}

      </nav>

    </aside>
  );
}
