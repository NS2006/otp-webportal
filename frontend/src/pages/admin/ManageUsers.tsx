import { useState, useEffect } from "react";
import { Trash2, Eye, ChevronDown } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { UserService } from "../../services/UserService";
import { BlueBadge, BlueButton } from "../../components/blue";
import ManageEntityTable from "../../components/ManageEntityTable";
import AssignButton from "../../components/AssignButton";
import ViewResponsibilitiesModal from "../../components/ViewResponsibilitiesModal";
import ConfirmationModal from "../../components/ConfirmationModal";
import type { LayoutContextType } from "../../layouts/MainLayout";
import type { ManageContextType } from "../../layouts/ManageLayout";
import type { User } from "../../types/Model";

type CombinedContextType = ManageContextType & LayoutContextType;

/**
 * ManageUsers Page
 * 
 * Halaman untuk mengelola data pengguna (User),
 * mencakup fitur CRUD data user
 */
export default function ManageUsers() {
  const { t } = useTranslation();
  
  // State lokal untuk manajemen daftar user, status loading, modal view, dan modal delete
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [selectedUserForView, setSelectedUserForView] = useState<any | null>(null);

  const [userToDelete, setUserToDelete] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Mengambil modal feedback global dari parent layout
  const { showFeedbackModal } = useOutletContext<CombinedContextType>();

  // Mengambil informasi ID user yang sedang login saat ini dari localStorage
  const currentUserStr = localStorage.getItem("currentUser");
  const currentUserId = currentUserStr ? JSON.parse(currentUserStr).id : null;

  /**
   * Fetch seluruh data daftar user.
   */
  const fetchUsers = async () => {
    try {
      setIsLoading(true);
      const data = await UserService.getAll();
      setUsers(data);
    } catch (error) {
      console.error("Gagal mengambil data user:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Mengambil data user saat komponen pertama kali dimuat
  useEffect(() => {
    fetchUsers();
  }, []);

  /**
   * Menangani perubahan status aktif / non-aktif akun user.
   */
  const handleStatusChange = async (user: any, newStatus: boolean) => {
    if (user.isActive === newStatus) return;

    try {
      await UserService.toggleStatus(user.id, newStatus);
      fetchUsers();
      showFeedbackModal(
        "success",
        t("manageUsers.feedback.successTitle", "Berhasil!"),
        t("manageUsers.feedback.statusChanged", { name: user.name, status: newStatus ? t("manageUsers.active", "Active") : t("manageUsers.inactive", "Inactive") })
      );
    } catch (error: any) {
      showFeedbackModal("error", t("manageUsers.feedback.errorTitle", "Gagal!"), error.message || t("manageUsers.feedback.statusError", "Gagal mengubah status user."));
    }
  };

  /**
   * Menangani perubahan hak akses role (Admin / User) pada user.
   */
  const handleRoleChange = async (user: any, newIsAdmin: boolean) => {
    if (user.isAdmin === newIsAdmin) return;

    try {
      await UserService.toggleAdminStatus(user.id, newIsAdmin);
      fetchUsers();
      showFeedbackModal(
        "success",
        t("manageUsers.feedback.successTitle", "Berhasil!"),
        t("manageUsers.feedback.roleChanged", { name: user.name, role: newIsAdmin ? "Admin" : "User" })
      );
    } catch (error: any) {
      console.error("Error changing admin status:", error);
      showFeedbackModal("error", t("manageUsers.feedback.errorTitle", "Gagal!"), error.message || t("manageUsers.feedback.roleError", "Gagal mengubah role user."));
    }
  };

  /**
   * Menangani proses konfirmasi penghapusan user berdasarkan ID yang dipilih.
   */
  const handleConfirmDelete = async () => {
    if (!userToDelete) return;

    setIsDeleting(true);
    try {
      await UserService.delete(userToDelete.id);
      fetchUsers();
      setUserToDelete(null);
      showFeedbackModal("success", t("manageUsers.feedback.successTitle", "Berhasil!"), t("manageUsers.feedback.deleted", { name: userToDelete.name }));
    } catch (error: any) {
      console.error("Error deleting user:", error);
      showFeedbackModal("error", t("manageUsers.feedback.errorTitle", "Gagal!"), error.message || t("manageUsers.feedback.deleteError", "Gagal menghapus user."));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      {/* Komponen Tabel Generik untuk Manajemen Entitas User */}
      <ManageEntityTable
        entityTitle={t("manageUsers.entityTitle", "User")}
        items={users}
        isLoading={isLoading}
        onFetch={fetchUsers}
        onCreate={(data) => UserService.create(data.name, data.email, data.phoneNumber)}
        filterFn={(user: any, query) =>
          user.name.toLowerCase().includes(query.toLowerCase()) ||
          user.email.toLowerCase().includes(query.toLowerCase())
        }
        targetType="user"
        formFields={[
          { name: "name", label: t("manageUsers.form.name", "Name"), type: "text", placeholder: "e.g. John Doe" },
          { name: "email", label: t("manageUsers.form.email", "Email"), type: "email", placeholder: "e.g. john@example.com" },
          { name: "phoneNumber", label: t("manageUsers.form.phoneNumber", "Phone Number"), type: "tel", placeholder: "e.g. 081234567890" },
        ]}
        columns={[
          { header: t("manageUsers.columns.name", "NAME"), sortKey: "name", accessor: (u: any) => <span className="text-subtitle-2 text-ink">{u.name}</span> },
          { header: t("manageUsers.columns.email", "EMAIL"), accessor: (u: any) => <span className="text-ink-medium">{u.email}</span> },
          {
            header: t("manageUsers.columns.role", "ROLE"),
            sortKey: "isAdmin",
            accessor: (u: any) => {
              const isSelf = u.id === currentUserId;
              return (
                // Badge role dengan select native transparan di atasnya agar role tetap bisa diubah langsung dari tabel
                <span className="relative inline-flex rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-info-border">
                  <BlueBadge color={u.isAdmin ? "blue" : "gray"}>
                    {u.isAdmin ? "Admin" : "User"}
                    {!isSelf && <ChevronDown size={12} />}
                  </BlueBadge>
                  <select
                    value={u.isAdmin ? "admin" : "user"}
                    onChange={(e) => handleRoleChange(u, e.target.value === "admin")}
                    disabled={isSelf}
                    className={`absolute inset-0 w-full h-full opacity-0 ${isSelf ? "cursor-not-allowed" : "cursor-pointer"}`}
                    title={isSelf ? t("manageUsers.selfRoleWarning", "Anda tidak dapat merubah role akun sendiri") : t("manageUsers.changeRole", "Ubah Role")}
                  >
                    <option value="admin">Admin</option>
                    <option value="user">User</option>
                  </select>
                </span>
              );
            }
          },
          {
            header: t("manageUsers.columns.status", "STATUS"),
            sortKey: "isActive",
            accessor: (u: any) => {
              const isSelf = u.id === currentUserId;
              return (
                // Badge status (dengan titik) dan select native transparan untuk mengubah status aktif / non-aktif
                <span className="relative inline-flex rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-info-border">
                  <BlueBadge color={u.isActive ? "green" : "gray"} dot>
                    {u.isActive ? t("manageUsers.active", "Active") : t("manageUsers.inactive", "Inactive")}
                    {!isSelf && <ChevronDown size={12} />}
                  </BlueBadge>
                  <select
                    value={u.isActive ? "active" : "inactive"}
                    onChange={(e) => handleStatusChange(u, e.target.value === "active")}
                    disabled={isSelf}
                    className={`absolute inset-0 w-full h-full opacity-0 ${isSelf ? "cursor-not-allowed" : "cursor-pointer"}`}
                    title={isSelf ? t("manageUsers.selfStatusWarning", "Anda tidak dapat menonaktifkan akun sendiri") : t("manageUsers.changeStatus", "Ubah Status")}
                  >
                    <option value="active">{t("manageUsers.active", "Active")}</option>
                    <option value="inactive">{t("manageUsers.inactive", "Inactive")}</option>
                  </select>
                </span>
              );
            }
          },
        ]}
        renderActions={(user: any) => {
          const isSelf = user.id === currentUserId;

          return (
            <div className="flex items-center justify-end gap-2">

              {/* Tombol Modal Lihat Detail Store yang Ditugaskan */}
              <BlueButton
                prominence="tertiary"
                size="xs"
                icon={<Eye size={14} />}
                onClick={() => setSelectedUserForView(user)}
                title={t("manageUsers.actions.viewDetail", "View Assigned Stores")}
              >
                <span className="hidden xl:inline">{t("manageUsers.actions.detail", "Detail")}</span>
              </BlueButton>

              {/* Tombol Assign Store ke User Terkait */}
              <AssignButton
                targetId={user.id}
                targetName={user.name}
                targetType="user"
                onAssigned={fetchUsers}
              />

              {/* Tombol Modal Hapus User (Dinonaktifkan Jika Akun Sendiri) */}
              <BlueButton
                prominence="tertiary"
                color="danger"
                size="xs"
                icon={<Trash2 size={14} />}
                onClick={() => setUserToDelete(user)}
                disabled={isSelf}
                title={isSelf ? t("manageUsers.selfDeleteWarning", "Tidak dapat menghapus akun sendiri") : t("manageUsers.actions.delete", "Delete User")}
              >
                <span className="hidden xl:inline">{t("manageUsers.actions.deleteLabel", "Hapus")}</span>
              </BlueButton>
            </div>
          );
        }}
      />

      {/* Modal Dialog Konfirmasi Penghapusan User */}
      {userToDelete && (
        <ConfirmationModal
          isOpen={Boolean(userToDelete)}
          onClose={() => setUserToDelete(null)}
          onConfirm={handleConfirmDelete}
          title={t("manageUsers.modal.deleteTitle", "Hapus User")}
          message={t("manageUsers.modal.deleteMessage", { name: userToDelete.name })}
          confirmText={t("manageUsers.modal.confirmDelete", "Ya, Hapus")}
          cancelText={t("manageUsers.modal.cancel", "Batal")}
          type="danger"
          isLoading={isDeleting}
        />
      )}

      {/* Modal Dialog Tampilan Daftar Store yang Terhubung */}
      {selectedUserForView && (
        <ViewResponsibilitiesModal
          isOpen={Boolean(selectedUserForView)}
          onClose={() => setSelectedUserForView(null)}
          targetName={selectedUserForView.name}
          targetType="user"
          items={selectedUserForView.userResponsibilities || []}
        />
      )}
    </>
  );
}