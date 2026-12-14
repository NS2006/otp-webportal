import { useEffect, useState } from "react";
import { User as UserIcon, Mail, Phone } from "lucide-react";
import { useTranslation } from "react-i18next";

import StoreListSection from "../../components/StoreListSection";
import OtpListSection from "../../components/OTPListSection";
import { BlueAvatar, BlueCard, BlueSpinner } from "../../components/blue";

/**
 * DashboardUser Page
 *
 * Halaman utama bagi user dashboard,
 * yang menampilkan informasi personal, daftar OTP masuk dan assigned stores
 */
export default function DashboardUser() {
  const { t } = useTranslation();

  // State lokal untuk menyimpan data informasi pengguna yang sedang login dan status loading
  const [user, setUser] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  /**
   * Memuat data user  dari localStorage saat komponen dimuat.
   */
  useEffect(() => {
    const storedUser = localStorage.getItem("currentUser");

    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }

    setIsLoading(false);
  }, []);

  // Tampilan loading UI
  if (isLoading || !user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-100 gap-3">
        <BlueSpinner size="lg" />
        <span className="text-body-2 text-ink-medium">{t("common.loading", "Memuat data dashboard...")}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto p-6">

      {/* Header Banner */}
      <BlueCard>
        <div className="flex items-center gap-4">

          {/* Avatar Inisial Nama Pengguna */}
          <BlueAvatar size="lg" name={user.name ? user.name.charAt(0).toUpperCase() : "G"} />

          <div className="min-w-0">
            <h1 className="text-headline-3 text-ink">
              {t("dashboard.welcome", { name: user.name || "Guest" })}
            </h1>
            <p className="text-body-2 text-ink-medium mt-1">
              {t("dashboard.subtitle")}
            </p>
          </div>
        </div>
      </BlueCard>

      {/* Informasi Profil User */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        {/* Informasi Nama Lengkap */}
        <BlueCard compact>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-info-low text-info flex items-center justify-center shrink-0">
              <UserIcon size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-caption-1 text-ink-medium">{t("dashboard.fullName", "Full Name")}</p>
              <p className="text-subtitle-2 text-ink truncate">{user.name}</p>
            </div>
          </div>
        </BlueCard>

        {/* Informasi Email */}
        <BlueCard compact>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-info-low text-info flex items-center justify-center shrink-0">
              <Mail size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-caption-1 text-ink-medium">{t("dashboard.emailAddress", "Email Address")}</p>
              <p className="text-subtitle-2 text-ink truncate">{user.email || "-"}</p>
            </div>
          </div>
        </BlueCard>

        {/* Informasi Nomor Telepon */}
        <BlueCard compact>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-info-low text-info flex items-center justify-center shrink-0">
              <Phone size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-caption-1 text-ink-medium">{t("dashboard.phoneNumber", "Phone Number")}</p>
              <p className="text-subtitle-2 text-ink truncate">{user.phoneNumber || "-"}</p>
            </div>
          </div>
        </BlueCard>

      </div>

      {/* Section Daftar OTP Masuk */}
      <OtpListSection userId={user.id} />

      {/* Section Daftar Assigned Stores */}
      <StoreListSection userId={user.id} />

    </div>
  );
}
