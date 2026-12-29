/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { AttendanceView } from './components/AttendanceView';
import { LeaveRequestsView } from './components/LeaveRequestsView';
import { EarlyWarningView } from './components/EarlyWarningView';
import { QrAttendanceView } from './components/QrAttendanceView';
import { BehaviorNotesView } from './components/BehaviorNotesView';
import { ReportsView } from './components/ReportsView';
import { DataMasterView } from './components/DataMasterView';
import { ExcelTransferView } from './components/ExcelTransferView';
import { AccountsView } from './components/AccountsView';
import { CalendarView } from './components/CalendarView';
import { TeacherSpreadsheetView } from './components/TeacherSpreadsheetView';
import { SettingsView } from './components/SettingsView';

function MainRouter() {
  const { currentUser, authLoading, activeView } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F6F9FC] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#004aad] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-600">Memuat SiAbsen MSQ...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardView />;
      case 'attendance':
        return currentUser.role === 'parent' ? <DashboardView /> : <AttendanceView />;
      case 'leaves':
        return <LeaveRequestsView />;
      case 'early-warning':
        return currentUser.role === 'parent' ? <DashboardView /> : <EarlyWarningView />;
      case 'qr':
        return currentUser.role === 'parent' ? <DashboardView /> : <QrAttendanceView />;
      case 'notes':
        return <BehaviorNotesView />;
      case 'reports':
        return <ReportsView />;
      case 'master':
        return currentUser.role === 'parent' ? <DashboardView /> : <DataMasterView />;
      case 'excel':
        return currentUser.role === 'admin' ? <ExcelTransferView /> : <DashboardView />;
      case 'accounts':
        return currentUser.role === 'admin' ? <AccountsView /> : <DashboardView />;
      case 'calendar':
        return <CalendarView />;
      case 'spreadsheet':
        return currentUser.role === 'teacher' ? <TeacherSpreadsheetView /> : <DashboardView />;
      case 'settings':
        return currentUser.role === 'admin' ? <SettingsView /> : <DashboardView />;
      default:
        return <DashboardView />;
    }
  };

  return <AppShell>{renderView()}</AppShell>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
