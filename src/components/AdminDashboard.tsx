import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  Users,
  GraduationCap,
  CalendarCheck,
  Award,
  DollarSign,
  Megaphone,
  Settings,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import type { AuthUser, SchoolSettings } from '../types';
import { Avatar, SchoolBrandMark } from './ui/Media';
import { AdminOverview } from './admin/AdminOverview';
import { AdminAcademics } from './admin/AdminAcademics';
import { AdminTeachers } from './admin/AdminTeachers';
import { AdminStudents } from './admin/AdminStudents';
import { AdminAttendance } from './admin/AdminAttendance';
import { AdminExams } from './admin/AdminExams';
import { AdminFees } from './admin/AdminFees';
import { AdminAnnouncements } from './admin/AdminAnnouncements';
import { AdminSettings } from './admin/AdminSettings';
import { AdminBackups } from './admin/AdminBackups';

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  overview: LayoutDashboard,
  academics: BookOpen,
  teachers: Users,
  students: GraduationCap,
  attendance: CalendarCheck,
  exams: Award,
  fees: DollarSign,
  announcements: Megaphone,
  settings: Settings,
  backups: ShieldCheck,
};

interface AdminDashboardProps {
  user: AuthUser;
  settings: SchoolSettings;
  onSettingsUpdated: (next: SchoolSettings) => void;
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  settings,
  onSettingsUpdated,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLightSidebar = settings.sidebar_theme === 'light';

  const navItems = useMemo(() => {
    const raw = [...(settings.sidebar_menu || [])].sort((a, b) => a.order - b.order);
    return raw.filter(item => item.visible || item.key === 'settings');
  }, [settings.sidebar_menu]);

  const currentLabel = navItems.find(n => n.key === activeTab)?.label || 'Overview';

  const renderContent = () => {
    switch (activeTab) {
      case 'overview': return <AdminOverview onNavigate={setActiveTab} />;
      case 'academics': return <AdminAcademics />;
      case 'teachers': return <AdminTeachers />;
      case 'students': return <AdminStudents settings={settings} />;
      case 'attendance': return <AdminAttendance />;
      case 'exams': return <AdminExams settings={settings} />;
      case 'fees': return <AdminFees settings={settings} />;
      case 'announcements': return <AdminAnnouncements />;
      case 'settings': return <AdminSettings settings={settings} onSettingsUpdated={onSettingsUpdated} />;
      case 'backups': return <AdminBackups />;
      default: return <AdminOverview onNavigate={setActiveTab} />;
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:flex lg:flex-col w-64 shrink-0 school-sidebar no-print ${isLightSidebar ? 'border-r border-slate-200' : ''}`}>
        <div className={`h-16 px-5 flex items-center border-b ${isLightSidebar ? 'border-slate-200' : 'border-white/10'}`}>
          <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} light={!isLightSidebar} size="sm" />
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map(item => {
            const Icon = ICON_MAP[item.key] || LayoutDashboard;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? isLightSidebar
                      ? 'bg-blue-50 school-primary-text'
                      : 'bg-white/15 text-white'
                    : isLightSidebar
                    ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className={`p-4 border-t ${isLightSidebar ? 'border-slate-200' : 'border-white/10'}`}>
          <button
            type="button"
            onClick={onLogout}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
              isLightSidebar ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <aside className={`relative z-10 w-64 max-w-[80vw] school-sidebar flex flex-col ${isLightSidebar ? 'border-r border-slate-200' : ''}`}>
            <div className={`h-16 px-4 flex items-center justify-between border-b ${isLightSidebar ? 'border-slate-200' : 'border-white/10'}`}>
              <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} light={!isLightSidebar} size="sm" />
              <button type="button" onClick={() => setMobileOpen(false)} className={isLightSidebar ? 'text-slate-600 p-1' : 'text-white p-1'}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map(item => {
                const Icon = ICON_MAP[item.key] || LayoutDashboard;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active
                        ? isLightSidebar ? 'bg-blue-50 school-primary-text' : 'bg-white/15 text-white'
                        : isLightSidebar ? 'text-slate-600' : 'text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className={`p-4 border-t ${isLightSidebar ? 'border-slate-200' : 'border-white/10'}`}>
              <button type="button" onClick={onLogout} className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg ${isLightSidebar ? 'text-slate-700' : 'text-slate-200'}`}>
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm truncate">
              <span className="text-slate-400">Admin / </span>
              <span className="font-display font-semibold text-slate-900">{currentLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-medium text-slate-900 leading-tight">{user.full_name}</p>
              <p className="text-xs text-slate-500">Administrator</p>
            </div>
            <Avatar src={user.photo_url} name={user.full_name} size="sm" />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {renderContent()}
        </main>
      </div>
    </div>
  );
};
