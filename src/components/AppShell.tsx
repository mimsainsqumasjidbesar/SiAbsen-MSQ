import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BookOpenText,
  CalendarDays,
  ClipboardCheck,
  FileBarChart2,
  FileCheck2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppView, UserRole } from '../types';
import { DEFAULT_LOGO_PATH } from '../lib/utils';
import { AvatarInitials } from './AvatarInitials';

interface NavItem {
  id: AppView;
  label: string;
  roles: UserRole[];
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Beranda', roles: ['admin', 'teacher', 'parent'], icon: LayoutDashboard },
  { id: 'attendance', label: 'Absensi Harian', roles: ['admin', 'teacher'], icon: ClipboardCheck },
  { id: 'leaves', label: 'Pengajuan Izin', roles: ['admin', 'teacher', 'parent'], icon: FileCheck2 },
  { id: 'early-warning', label: 'Peringatan Dini', roles: ['admin', 'teacher'], icon: AlertTriangle },
  { id: 'qr', label: 'Kartu & Scan QR', roles: ['admin', 'teacher'], icon: QrCode },
  { id: 'notes', label: 'Adab & Hafalan', roles: ['admin', 'teacher', 'parent'], icon: BookOpenText },
  { id: 'reports', label: 'Rekap & Cetak', roles: ['admin', 'teacher', 'parent'], icon: FileBarChart2 },
  { id: 'master', label: 'Siswa & Guru', roles: ['admin', 'teacher'], icon: Users },
  { id: 'excel', label: 'Import & Export', roles: ['admin'], icon: FileSpreadsheet },
  { id: 'accounts', label: 'Kelola Akun Login', roles: ['admin'], icon: ShieldCheck },
  { id: 'calendar', label: 'Kalender Akademik', roles: ['admin', 'teacher', 'parent'], icon: CalendarDays },
  { id: 'spreadsheet', label: 'Sinkron Spreadsheet', roles: ['teacher'], icon: FileSpreadsheet },
  { id: 'settings', label: 'Pengaturan', roles: ['admin'], icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const {
    currentUser,
    dataset,
    activeView,
    setActiveView,
    logout,
    mode,
    refreshFirestoreData,
    dataLoading,
    toasts,
    dismissToast,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!currentUser) return null;

  const allowedItems = NAV_ITEMS.filter((item) => item.roles.includes(currentUser.role));
  const pendingLeavesCount = dataset.leaveRequests.filter((r) => {
    if (r.status !== 'pending') return false;
    if (currentUser.role === 'teacher') return r.classId === currentUser.assignedClassId;
    if (currentUser.role === 'parent') return r.parentUid === currentUser.uid;
    return true;
  }).length;

  const getItemLabel = (item: NavItem) =>
    item.id === 'master' && currentUser.role === 'teacher' ? 'Data Siswa' : item.label;

  const activeItem = allowedItems.find((i) => i.id === activeView) || allowedItems[0];

  const roleLabel =
    currentUser.role === 'admin'
      ? 'Admin Madrasah'
      : currentUser.role === 'teacher'
        ? `Wali Kelas ${currentUser.assignedClassId || ''}`
        : 'Wali Murid';

  const handleNavClick = (id: AppView) => {
    setActiveView(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F6F9FC]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-200 shrink-0">
          <img
            src={dataset.schoolProfile.logoUrl || DEFAULT_LOGO_PATH}
            alt={dataset.schoolProfile.name}
            referrerPolicy="no-referrer"
            className="w-9 h-9 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#004aad] truncate">SiAbsen MSQ</div>
            <div className="text-[11px] text-slate-500 truncate">{dataset.schoolProfile.name}</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {allowedItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E1F5FE] text-[#004aad]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{getItemLabel(item)}</span>
                </span>
                {item.id === 'leaves' && pendingLeavesCount > 0 && (
                  <span className="text-xs font-semibold text-[#FF8C00] tabular-nums shrink-0">
                    {pendingLeavesCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5 px-2 py-2">
            <AvatarInitials name={currentUser.displayName} size="sm" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {currentUser.displayName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {roleLabel} · {mode === 'demo' ? 'Demo' : 'Cloud'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-1 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[82vw] bg-white flex flex-col border-r border-slate-200 shadow-xl">
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={dataset.schoolProfile.logoUrl || DEFAULT_LOGO_PATH}
                  alt={dataset.schoolProfile.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain shrink-0"
                />
                <span className="text-sm font-bold text-[#004aad] truncate">SiAbsen MSQ</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {allowedItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#E1F5FE] text-[#004aad]'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{getItemLabel(item)}</span>
                    </span>
                    {item.id === 'leaves' && pendingLeavesCount > 0 && (
                      <span className="text-xs font-semibold text-[#FF8C00] tabular-nums">
                        {pendingLeavesCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200">
              <div className="flex items-center gap-2.5 px-2 py-1.5 mb-1">
                <AvatarInitials name={currentUser.displayName} size="sm" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {currentUser.displayName}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{roleLabel}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-10 h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base lg:text-lg font-semibold text-slate-900 truncate">
              {getItemLabel(activeItem)}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap tabular-nums">
              TA {dataset.schoolProfile.academicYear} · {dataset.schoolProfile.semester}
            </span>
            {mode === 'firebase' && (
              <button
                type="button"
                onClick={() => void refreshFirestoreData()}
                disabled={dataLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                title="Muat ulang data dari Cloud Firestore"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sinkron</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto print-full">
          {children}
        </main>
      </div>

      {/* Toast notifications */}
      {toasts.length > 0 && (
        <div className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-start justify-between gap-3 px-4 py-3 rounded-lg border text-xs font-medium shadow-md ${
                t.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : t.type === 'info'
                    ? 'bg-[#E1F5FE] border-sky-200 text-[#004aad]'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <span>{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-current opacity-70 hover:opacity-100 shrink-0"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
