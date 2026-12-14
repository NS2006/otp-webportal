import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserService } from '../services/UserService';
import { ShieldCheck, ArrowRight, KeyRound, Users } from 'lucide-react';
import { BlueAvatar, BlueBadge, BlueCard, BlueEmptyState, BlueSpinner } from '../components/blue';
import type { User } from '../types/Model';

/**
 * Login Page
 * 
 * Halaman autentikasi mock login aplikasi, yang menampilkan daftar akun
 * pengguna aktif yang tersedia untuk dipilih dan masuk ke dalam portal.
 */
export default function Login() {
  const navigate = useNavigate();
  
  // State lokal untuk daftar user aktif dan status loading pengambilan data
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  /**
   * Mengambil daftar user dari UserService saat halaman login dimuat
   */
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const data = await UserService.getAll();

        // Hanya tampilkan user yang statusnya aktif 
        const activeUsers = data.filter((user: any) => user.isActive !== false);
        setUsers(activeUsers);
      } catch (error) {
        console.error("Gagal memuat daftar user untuk mock login:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchUsers();
  }, []);

  /**
   * Handle proses pemilihan akun untuk masuk (login), menyimpan sesi ke localStorage,
   * serta mengalihkan rute menuju halaman utama root portal.
   */
  const handleUserLogin = (user: User) => {
    // Simpan data user
    localStorage.setItem("currentUser", JSON.stringify(user));
    
    // Bersihkan sesi data lama jika ada
    localStorage.removeItem("adminUser"); 
    
    // Arahkan ke rute utama
    navigate('/');
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-surface-medium p-4">
      <div className="w-full max-w-md space-y-6">

        {/* Logo Portal */}
        <div className="flex items-center justify-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-brand text-ink-inverted flex items-center justify-center">
            <KeyRound size={20} />
          </div>
          <span className="text-title-1 text-ink">OTP Portal</span>
        </div>

        <BlueCard elevated>
          <div className="space-y-5">

            {/* Header Judul & Keterangan Halaman Login */}
            <div className="text-center">
              <h1 className="text-headline-3 text-ink mb-1">
                Mock Login
              </h1>
              <p className="text-body-2 text-ink-medium">
                Select an account to sign in to the portal
              </p>
            </div>

            {/* Daftar Pilihan Akun Mock Login */}
            <div className="space-y-2">
              <p className="text-label text-ink-medium">
                Available Accounts:
              </p>

              {/* Kondisi Tampilan: Loading, Kosong, atau Daftar Tombol User */}
              {isLoading ? (
                <div className="flex items-center justify-center py-8 gap-3 text-body-2 text-ink-medium">
                  <BlueSpinner size="sm" />
                  <span>Memuat daftar user...</span>
                </div>
              ) : users.length === 0 ? (
                <BlueEmptyState
                  icon={<Users size={28} />}
                  title="Tidak ada user aktif yang tersedia."
                  className="rounded-lg bg-surface-low"
                />
              ) : (
                <div className="max-h-80 overflow-y-auto rounded-lg border border-line-medium divide-y divide-line-medium custom-scrollbar">
                  {users.map((user: any) => {
                    const isAdmin = user.isAdmin === true;

                    return (
                      <button
                        key={user.id}
                        onClick={() => handleUserLogin(user)}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-surface hover:bg-info-lowest transition-colors group text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">

                          {/* Avatar Inisial */}
                          <BlueAvatar name={user.name} />

                          {/* Informasi Nama & Email Akun */}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-subtitle-2 text-ink truncate group-hover:text-info">
                                {user.name}
                              </p>

                              {/* Badge Label Status Admin */}
                              {isAdmin && (
                                <BlueBadge color="blue" size="sm" icon={<ShieldCheck size={10} />}>
                                  Admin
                                </BlueBadge>
                              )}
                            </div>
                            <p className="text-caption-1 text-ink-medium truncate mt-0.5">
                              {user.email}
                            </p>
                          </div>
                        </div>

                        {/* Navigasi Icon */}
                        <ArrowRight
                          size={16}
                          className="shrink-0 text-icon transition-transform group-hover:translate-x-0.5 group-hover:text-info"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

          </div>
        </BlueCard>

      </div>
    </div>
  );
}
