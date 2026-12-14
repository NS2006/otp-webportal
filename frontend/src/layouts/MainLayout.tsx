import { Outlet, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import FeedbackModal from '../components/FeedbackModal';
import Sidebar from '../components/Sidebar';
import TopBar from '../components/TopBar';
import { useScrollSpy } from '../hooks/useScrollSpy';

/**
 * Context yang dibagikan oleh layout utama ke nested routes via Outlet.
 */
export type LayoutContextType = {
  showFeedbackModal: (type: "success" | "error", title: string, message: string) => void;
};

/**
 * MainLayout Component
 * 
 * Komponen layout utama aplikasi yang membungkus struktur halaman dengan TopBar di atas, Sidebar di sisi kiri, area konten utama di kanan, serta menyediakan state global
 */
export default function MainLayout() {
  const navigate = useNavigate();
  
  // Memanggil custom hook
  const { activeSection, scrollToTop, scrollToSection } = useScrollSpy();

  // State Manajemen Data Logged-in User
  const [currentUser, setCurrentUser] = useState<any>(null);
  const isAdmin = currentUser?.isAdmin === true;

  // State Global untuk Mengontrol Tampilan FeedbackModal
  const [feedbackState, setFeedbackState] = useState<{
    isOpen: boolean;
    type: "success" | "error";
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: "success",
    title: "",
    message: "",
  });

  /**
   * Memeriksa data sesi user di localStorage saat komponen dimuat.
   * Jika data tidak ditemukan, arahkan pengguna kembali ke halaman login.
   */
  useEffect(() => {
    const storedUser = localStorage.getItem("currentUser");
    if (storedUser) {
      try {
        setCurrentUser(JSON.parse(storedUser));
      } catch (e) {
        console.error("Gagal parsing data user:", e);
      }
    } else {
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  /**
   * Handler global untuk memicu modal feedback dari komponen children.
   */
  const showFeedbackModal = (type: "success" | "error", title: string, message: string) => {
    setFeedbackState({ isOpen: true, type, title, message });
  };

  /**
   * Menangani logout pengguna, menghapus sesi dari localStorage,
   * serta mengalihkan rute kembali ke halaman login.
   */
  const handleLogout = () => {
    localStorage.removeItem("currentUser");
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex flex-col h-screen bg-surface-medium">

      {/* Komponen Header Aplikasi */}
      <TopBar user={currentUser} isAdmin={isAdmin} onLogout={handleLogout} />

      <div className="flex flex-1 min-h-0">

        {/* Komponen Sidebar */}
        <Sidebar
          isAdmin={isAdmin}
          activeSection={activeSection}
          onScrollToTop={scrollToTop}
          onScrollToSection={scrollToSection}
        />

        {/* Area Konten Utama Halaman (kontainer scroll yang dipantau useScrollSpy) */}
        <main className="flex-1 overflow-auto relative">
          <div className="p-6">
            <Outlet context={{ showFeedbackModal }} />
          </div>
        </main>

      </div>

      {/* Komponen Global Feedback Modal */}
      <FeedbackModal
        isOpen={feedbackState.isOpen}
        onClose={() => setFeedbackState((prev) => ({ ...prev, isOpen: false }))}
        type={feedbackState.type}
        title={feedbackState.title}
        message={feedbackState.message}
      />

    </div>
  );
}