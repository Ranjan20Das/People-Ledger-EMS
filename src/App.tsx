import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Coins,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  UserCheck,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { apiRequest, getInitials, setCsrfToken } from './api';
import { auth } from './firebase';
import { ApprovalsPage } from './components/ApprovalsPage';
import { AuthScreen } from './components/AuthScreen';
import { CompensationPage } from './components/CompensationPage';
import { DashboardPage } from './components/DashboardPage';
import { DepartmentsPage } from './components/DepartmentsPage';
import { EmployeesPage } from './components/EmployeesPage';
import { PayrollPage } from './components/PayrollPage';
import { PendingApprovalView } from './components/PendingApprovalView';
import { ProfilePage } from './components/ProfilePage';
import { Toast, type ToastMessage } from './components/Toast';
import type { AppPage, UserDto } from './types';

const PAGE_TITLES: Record<AppPage, string> = {
  dashboard: 'Dashboard',
  employees: 'Employees',
  departments: 'Departments',
  approvals: 'Approvals',
  compensation: 'Compensation',
  payroll: 'Payroll',
  profile: 'My Profile',
};

export default function App() {
  const [user, setUser] = useState<UserDto | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [page, setPage] = useState<AppPage>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showSuccess = useCallback((text: string) => {
    setToast({ id: Date.now(), type: 'success', text });
  }, []);

  const showError = useCallback((text: string) => {
    setToast({ id: Date.now(), type: 'error', text });
  }, []);

  const fetchSession = useCallback(async () => {
    try {
      const res = await apiRequest<{
        authenticated: boolean;
        user: UserDto | null;
        csrfToken: string | null;
      }>('/api/auth/me');
      if (res.authenticated && res.user) {
        setCsrfToken(res.csrfToken);
        setUser(res.user);
      } else {
        setCsrfToken(null);
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  const handleAuthenticated = useCallback((nextUser: UserDto, csrfToken: string) => {
    setCsrfToken(csrfToken);
    setUser(nextUser);
    setPage('dashboard');
  }, []);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear local state regardless
    }
    await signOut(auth).catch(() => {});
    setCsrfToken(null);
    setUser(null);
    setPage('dashboard');
    setSidebarOpen(false);
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9]">
        <div className="text-sm font-medium text-slate-500">Loading PeopleLedger...</div>
      </div>
    );
  }

  // Signed-out users can ONLY see Sign Up / Login
  if (!user) {
    return (
      <>
        <AuthScreen onAuthenticated={handleAuthenticated} />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // New Employee accounts wait for Admin approval and record linking
  const isAdmin = user.role === 'ADMIN';
  const isPendingEmployee = !isAdmin && (user.approvalStatus !== 'APPROVED' || !user.employee);

  if (isPendingEmployee) {
    return (
      <>
        <PendingApprovalView user={user} onRefresh={fetchSession} onLogout={handleLogout} />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const navItems: Array<{ id: AppPage; label: string; icon: React.ReactNode }> = isAdmin
    ? [
        { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
        { id: 'employees', label: 'Employees', icon: <Users className="h-4 w-4" /> },
        { id: 'departments', label: 'Departments', icon: <Building2 className="h-4 w-4" /> },
        { id: 'approvals', label: 'Approvals', icon: <UserCheck className="h-4 w-4" /> },
        { id: 'compensation', label: 'Compensation', icon: <Coins className="h-4 w-4" /> },
        { id: 'payroll', label: 'Payroll', icon: <ReceiptText className="h-4 w-4" /> },
        { id: 'profile', label: 'My Profile', icon: <UserCircle2 className="h-4 w-4" /> },
      ]
    : [
        { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
        { id: 'profile', label: 'My Profile', icon: <UserCircle2 className="h-4 w-4" /> },
      ];

  const activePage: AppPage = navItems.some((n) => n.id === page) ? page : 'dashboard';

  const navigate = (next: AppPage) => {
    setPage(next);
    setSidebarOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#F6F7F9] text-slate-900">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-6">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            PeopleLedger
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-[#1D4ED8]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center gap-3">
            {user.employee?.avatarUrl ? (
              <img
                src={user.employee.avatarUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                {getInitials(user.fullName)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">{user.fullName}</p>
              <p className="truncate text-xs text-slate-500">
                {isAdmin ? 'Admin / HR' : 'Employee'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">
              {PAGE_TITLES[activePage]}
            </h1>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 shrink-0">
            <span className="hidden sm:inline">{user.email}</span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activePage === 'dashboard' && (
            <DashboardPage onNavigate={navigate} onError={showError} />
          )}
          {activePage === 'employees' && isAdmin && (
            <EmployeesPage onSuccess={showSuccess} onError={showError} />
          )}
          {activePage === 'departments' && isAdmin && (
            <DepartmentsPage onSuccess={showSuccess} onError={showError} />
          )}
          {activePage === 'approvals' && isAdmin && (
            <ApprovalsPage onSuccess={showSuccess} onError={showError} />
          )}
          {activePage === 'compensation' && isAdmin && (
            <CompensationPage onSuccess={showSuccess} onError={showError} />
          )}
          {activePage === 'payroll' && isAdmin && (
            <PayrollPage onSuccess={showSuccess} onError={showError} />
          )}
          {activePage === 'profile' && <ProfilePage onError={showError} />}
        </main>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
