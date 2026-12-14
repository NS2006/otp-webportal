import { useEffect, useState } from 'react';
import { Outlet, useLocation, useOutletContext } from 'react-router-dom';
import { Search, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BlueButton, BlueTextField } from '../components/blue';
import type { LayoutContextType } from './MainLayout';

/**
 * Tipe data untuk context yang dibagikan oleh ManageLayout ke komponen halaman manajemen turunan.
 */
export type ManageContextType = {
  /** Status visibilitas modal */
  isAddModalOpen: boolean;
  /** Fungsi untuk mengubah status visibilitas modal tambah data */
  setIsAddModalOpen: (isOpen: boolean) => void;
  /** Nilai teks query pencarian yang sedang diketikkan pengguna */
  searchQuery: string;
  /** Fungsi untuk memperbarui nilai teks query pencarian */
  setSearchQuery: (query: string) => void;
};

/**
 * ManageLayout Component
 * 
 * Komponen layout pembungkus untuk halaman administrasi pengelolaan entitas.
 * Menyediakan toolbar header global yang mencakup kotak pencarian interaktif (search bar) dan tombol aksi 
 */
export default function ManageLayout() {
  const { t } = useTranslation();
  const location = useLocation();
  
  // State Lokal untuk Mengontrol Modal Tambah Data & Query Pencarian
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Mengambil context dari MainLayout untuk mengakses fungsi feedback modal
  const parentContext = useOutletContext<LayoutContextType>();
  
  // Mengecek halaman aktif saat ini
  const isUsersPage = location.pathname.includes("users");
  const isDevicesPage = location.pathname.includes("devices");

  const entityKey = isUsersPage
    ? "user"
    : isDevicesPage
    ? "device"
    : "store";

  // Judul halaman mengikuti label menu sidebar untuk entitas yang aktif
  const pageTitleKey = isUsersPage
    ? "sidebar.manageUsers"
    : isDevicesPage
    ? "sidebar.manageDevices"
    : "sidebar.manageStores";

  /**
   * Mereset query pencarian menjadi kosong setiap kali rute URL berubah.
   */
  useEffect(() => {
    setSearchQuery('');
  }, [location.pathname]);

  return (
    <div className="space-y-4">

      {/* Judul Halaman */}
      <h1 className="text-headline-3 text-ink">{t(pageTitleKey)}</h1>

      <div className="blue-card min-h-125">

        {/* Search & Action Bar Header Section */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-line-medium">

          {/* Kotak Search Bar */}
          <BlueTextField
            type="text"
            variant="outline"
            fieldSize="sm"
            className="flex-1 max-w-lg"
            leadingIcon={<Search size={18} />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(`manageLayout.search_${entityKey}`, { defaultValue: `Search ${entityKey}s...` })}
          />

          {/* Tombol Modal Tambah Entitas Baru */}
          <BlueButton size="sm" icon={<Plus size={18} />} onClick={() => setIsAddModalOpen(true)}>
            {t(`manageLayout.add_${entityKey}`, { defaultValue: `Add ${entityKey}` })}
          </BlueButton>

        </div>

        {/* Konten Utama (Komponen ManageUsers, ManageStores, atau ManageDevices via Outlet) */}
        <div className="p-6">
        <Outlet context={{ 
          isAddModalOpen, 
          setIsAddModalOpen, 
          searchQuery, 
          showFeedbackModal: parentContext?.showFeedbackModal
        }} />
        </div>

      </div>

    </div>
  );
}