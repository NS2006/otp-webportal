import { Globe, KeyRound, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import i18n from '../locales/i18next';
import { BlueAvatar, BlueBadge, BlueButton, BlueChip } from './blue';
import type { TopBarProps } from '../types/Props';

/**
 * TopBar Component
 *
 * Header aplikasi bergaya Blibli: logo portal dan mode akses di kiri,
 * language switcher, info user yang sedang login, serta tombol logout di kanan.
 */
export default function TopBar({ user, isAdmin, onLogout }: TopBarProps) {
  const { t } = useTranslation();

  /**
   * Mengubah bahasa aktif pada aplikasi menggunakan i18next serta menyimpannya ke dalam localStorage.
   */
  const changeLanguage = (lang: string) => {
    i18n.changeLanguage(lang);
    localStorage.setItem("preferred_lang", lang);
  };

  return (
    <header className="h-16 shrink-0 flex items-center justify-between gap-4 px-6 bg-surface border-b border-line-medium">

      {/* Logo Aplikasi & Status Mode Pengguna */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-brand text-ink-inverted flex items-center justify-center shrink-0">
          <KeyRound size={18} />
        </div>
        <span className="text-title-2 text-ink whitespace-nowrap">OTP Portal</span>
        <BlueBadge color={isAdmin ? "blue" : "gray"} size="md">
          {isAdmin ? t("sidebar.adminMode") : t("sidebar.userMode")}
        </BlueBadge>
      </div>

      <div className="flex items-center gap-5">

        {/* Language Switcher */}
        <div className="flex items-center gap-2" aria-label={t("sidebar.language")}>
          <Globe size={16} className="text-icon" />
          <BlueChip size="sm" selected={i18n.language === 'id'} onClick={() => changeLanguage('id')}>
            ID
          </BlueChip>
          <BlueChip size="sm" selected={i18n.language === 'en'} onClick={() => changeLanguage('en')}>
            EN
          </BlueChip>
        </div>

        {/* Info User yang Sedang Login */}
        {user && (
          <div className="flex items-center gap-3 pl-5 border-l border-line-medium">
            <BlueAvatar name={user.name} size="sm" />
            <div className="hidden md:block min-w-0 max-w-48">
              <p className="text-subtitle-2 text-ink truncate">{user.name}</p>
              <p className="text-caption-1 text-ink-medium truncate">{user.email}</p>
            </div>
          </div>
        )}

        {/* Tombol Logout */}
        <BlueButton prominence="tertiary" size="sm" icon={<LogOut size={16} />} onClick={onLogout}>
          {t("sidebar.logout")}
        </BlueButton>

      </div>
    </header>
  );
}
