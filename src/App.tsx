import { useEffect, useState } from 'react';
import type { AnnouncementItem, AuthUser, PublicCounts, SchoolSettings, UserRole } from './types';
import { apiRequest, applySchoolTheme, setAuthToken } from './api';
import { PublicHome } from './components/PublicHome';
import { PortalLogin } from './components/PortalLogin';
import { AdminDashboard } from './components/AdminDashboard';
import { TeacherPortal } from './components/TeacherPortal';
import { StudentPortal } from './components/StudentPortal';

const FALLBACK_SETTINGS: SchoolSettings = {
  school_name: 'Northbridge Academy',
  tagline: 'Scholarship, Character, and Purposeful Inquiry',
  logo_url: '',
  favicon_url: '',
  dashboard_bg_url: '/src/assets/images/campus_hero_1797747438374.jpg',
  hero_image_url: '/src/assets/images/campus_hero_1797747438374.jpg',
  library_image_url: '/src/assets/images/library_interior_1797747437690.jpg',
  science_image_url: '/src/assets/images/science_lab_1797747438030.jpg',
  primary_color: '#1d4ed8',
  accent_color: '#0f2942',
  sidebar_theme: 'navy',
  address: '',
  email: '',
  phone: '',
  website: '',
  sidebar_menu: [],
};

type ViewState =
  | { kind: 'home' }
  | { kind: 'login'; role: UserRole }
  | { kind: 'portal' };

export default function App() {
  const [settings, setSettings] = useState<SchoolSettings>(FALLBACK_SETTINGS);
  const [counts, setCounts] = useState<PublicCounts>({ students: 0, teachers: 0, classes: 0, departments: 0, subjects: 0 });
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [view, setView] = useState<ViewState>({ kind: 'home' });
  const [bootLoading, setBootLoading] = useState(true);

  const loadPublic = async () => {
    try {
      const res = await apiRequest<{
        settings: SchoolSettings;
        counts: PublicCounts;
        announcements: AnnouncementItem[];
      }>('/api/public/settings');
      if (res.settings) {
        setSettings(res.settings);
        applySchoolTheme(res.settings);
      }
      setCounts(res.counts);
      setAnnouncements(res.announcements);
    } catch {
      applySchoolTheme(FALLBACK_SETTINGS);
    } finally {
      setBootLoading(false);
    }
  };

  useEffect(() => {
    loadPublic();
  }, []);

  const handleAuthenticated = async (authUser: AuthUser) => {
    setUser(authUser);
    setView({ kind: 'portal' });
    await loadPublic();
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network errors
    }
    setAuthToken(null);
    setUser(null);
    setView({ kind: 'home' });
    await loadPublic();
  };

  const handleSettingsUpdated = (next: SchoolSettings) => {
    setSettings(next);
    applySchoolTheme(next);
  };

  if (bootLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading School Management System…
      </div>
    );
  }

  if (view.kind === 'portal' && user) {
    if (user.role === 'ADMIN') {
      return (
        <AdminDashboard
          user={user}
          settings={settings}
          onSettingsUpdated={handleSettingsUpdated}
          onLogout={handleLogout}
        />
      );
    }
    if (user.role === 'TEACHER') {
      return (
        <TeacherPortal
          user={user}
          settings={settings}
          onUserUpdated={setUser}
          onLogout={handleLogout}
        />
      );
    }
    return <StudentPortal user={user} settings={settings} onLogout={handleLogout} />;
  }

  if (view.kind === 'login') {
    return (
      <PortalLogin
        role={view.role}
        settings={settings}
        onBack={() => { setView({ kind: 'home' }); loadPublic(); }}
        onSwitchRole={role => setView({ kind: 'login', role })}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <PublicHome
      settings={settings}
      counts={counts}
      announcements={announcements}
      onNavigateLogin={role => setView({ kind: 'login', role })}
    />
  );
}
