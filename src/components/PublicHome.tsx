import React, { useState } from 'react';
import { ArrowRight, BookOpen, ShieldCheck, Users, Mail, Phone, MapPin, Menu, X } from 'lucide-react';
import type { AnnouncementItem, PublicCounts, SchoolSettings, UserRole } from '../types';
import { formatDate } from '../api';
import { SafeImage, SchoolBrandMark } from './ui/Media';

interface PublicHomeProps {
  settings: SchoolSettings;
  counts: PublicCounts;
  announcements: AnnouncementItem[];
  onNavigateLogin: (role: UserRole) => void;
}

export const PublicHome: React.FC<PublicHomeProps> = ({
  settings,
  counts,
  announcements,
  onNavigateLogin,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="shrink-0">
            <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#portals" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Portals</a>
            <a href="#facilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Facilities</a>
            <a href="#announcements" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Announcements</a>
            <a href="#contact" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Contact</a>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateLogin('STUDENT')}
              className="px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg transition-colors whitespace-nowrap shrink-0"
            >
              Student Portal
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen(v => !v)}
            className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100"
            aria-label="Toggle menu"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {menuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-4 space-y-3 text-sm">
            <a href="#portals" onClick={() => setMenuOpen(false)} className="block py-1 text-slate-700 font-medium">Portals</a>
            <a href="#facilities" onClick={() => setMenuOpen(false)} className="block py-1 text-slate-700 font-medium">Facilities</a>
            <a href="#announcements" onClick={() => setMenuOpen(false)} className="block py-1 text-slate-700 font-medium">Announcements</a>
            <a href="#contact" onClick={() => setMenuOpen(false)} className="block py-1 text-slate-700 font-medium">Contact</a>
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              <button type="button" onClick={() => onNavigateLogin('ADMIN')} className="w-full py-2 text-left font-medium text-slate-800">Admin Portal</button>
              <button type="button" onClick={() => onNavigateLogin('TEACHER')} className="w-full py-2 text-left font-medium text-slate-800">Teacher Portal</button>
              <button type="button" onClick={() => onNavigateLogin('STUDENT')} className="w-full py-2.5 text-center font-medium text-white rounded-lg school-primary-bg">Student Portal</button>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
              <p className="text-sm font-medium school-primary-text">
                {settings.tagline || 'Academic Excellence & Community'}
              </p>
              <h1 className="font-display font-bold text-slate-900 text-balance leading-[1.08]" style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.4rem)' }}>
                {settings.school_name}
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-prose">
                A unified academic platform connecting school administration, faculty, and students with live attendance, examination results, fee management, and classroom schedules.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateLogin('ADMIN')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white rounded-lg school-primary-bg transition-colors whitespace-nowrap shrink-0"
                >
                  Admin Dashboard
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateLogin('TEACHER')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Teacher Portal
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200">
              <SafeImage
                src={settings.hero_image_url}
                alt={`${settings.school_name} campus`}
                className="w-full h-full object-cover"
                fallbackLabel={settings.school_name}
              />
            </div>
          </div>

          {/* Full-width Metric Strip */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-slate-50 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
            <div className="p-5">
              <p className="text-xs text-slate-500">Enrolled Students</p>
              <p className="font-display font-bold text-2xl text-slate-900 mt-1 tabular-nums">{counts.students}</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500">Faculty & Teachers</p>
              <p className="font-display font-bold text-2xl text-slate-900 mt-1 tabular-nums">{counts.teachers}</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500">Academic Classes</p>
              <p className="font-display font-bold text-2xl text-slate-900 mt-1 tabular-nums">{counts.classes}</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500">Subjects Offered</p>
              <p className="font-display font-bold text-2xl text-slate-900 mt-1 tabular-nums">{counts.subjects}</p>
            </div>
          </div>
        </section>

        {/* Three Separate Login Portals */}
        <section id="portals" className="bg-slate-50 border-y border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="font-display font-bold text-2xl lg:text-3xl text-slate-900">
                Dedicated Role-Based Portals
              </h2>
              <p className="text-slate-600 mt-2">
                Each member of our school community signs into a dedicated workspace tailored to their responsibilities and privacy permissions.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center mb-4">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-semibold text-lg text-slate-900">Administrator Portal</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    Full school configuration, branding, academic years, classes, teachers, students, attendance corrections, exams, finances, and database backups.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateLogin('ADMIN')}
                  className="mt-6 inline-flex items-center justify-between w-full px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <span>Sign in as Admin</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <div className="w-10 h-10 rounded-lg school-primary-bg text-white flex items-center justify-center mb-4">
                    <Users className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-semibold text-lg text-slate-900">Teacher Portal</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    Access assigned classes and subjects, record daily attendance, enter examination marks, upload learning materials, and send class notices.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateLogin('TEACHER')}
                  className="mt-6 inline-flex items-center justify-between w-full px-4 py-2.5 text-sm font-medium text-white school-primary-bg rounded-lg transition-colors"
                >
                  <span>Sign in as Teacher</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <div className="w-10 h-10 rounded-lg bg-sky-700 text-white flex items-center justify-center mb-4">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-semibold text-lg text-slate-900">Student Portal</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    Private student workspace to view attendance, report cards, exam grades, homework, weekly timetable, learning materials, and fee status.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateLogin('STUDENT')}
                  className="mt-6 inline-flex items-center justify-between w-full px-4 py-2.5 text-sm font-medium text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors"
                >
                  <span>Sign in as Student</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Campus Facilities */}
        <section id="facilities" className="max-w-7xl mx-auto px-6 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display font-bold text-2xl lg:text-3xl text-slate-900">Campus Facilities</h2>
            <p className="text-slate-600 mt-2">
              Purpose-built learning environments supporting research, laboratory sciences, and collaborative study.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
              <div className="aspect-[16/10] overflow-hidden">
                <SafeImage
                  src={settings.library_image_url}
                  alt="School library"
                  className="w-full h-full object-cover"
                  fallbackLabel="Academic Library"
                />
              </div>
              <div className="p-6">
                <h3 className="font-display font-semibold text-lg text-slate-900">Academic Library & Study Commons</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Sunlit reading halls equipped with research archives, digital coursework portals, and quiet collaborative tables.
                </p>
              </div>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
              <div className="aspect-[16/10] overflow-hidden">
                <SafeImage
                  src={settings.science_image_url}
                  alt="Science laboratories"
                  className="w-full h-full object-cover"
                  fallbackLabel="Science Laboratories"
                />
              </div>
              <div className="p-6">
                <h3 className="font-display font-semibold text-lg text-slate-900">Modern Science & Computing Labs</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Dedicated physics, biology, and computing laboratories guiding practical experimentation and quantitative analysis.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Public Announcements */}
        <section id="announcements" className="bg-slate-50 border-t border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="font-display font-bold text-2xl lg:text-3xl text-slate-900">School Announcements</h2>
                <p className="text-slate-600 mt-1">Official notices published by the administration.</p>
              </div>
            </div>
            {announcements.length === 0 ? (
              <div className="border border-slate-200 rounded-xl bg-white p-8 text-center text-sm text-slate-500">
                No public announcements posted yet. Administrators can publish notices directly from the dashboard.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {announcements.map(a => (
                  <article key={a.id} className="border border-slate-200 rounded-xl bg-white p-6">
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatDate(a.created_at)}
                      {a.author_name ? ` · ${a.author_name}` : ''}
                    </p>
                    <h3 className="font-display font-semibold text-lg text-slate-900 mt-1.5">{a.title}</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{a.content}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer id="contact" className="bg-slate-950 text-slate-300 py-12">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} light />
            <p className="text-sm text-slate-400">{settings.tagline}</p>
          </div>
          <div className="space-y-2.5 text-sm">
            <p className="font-semibold text-white">Contact</p>
            {settings.address && (
              <p className="flex items-start gap-2 text-slate-400">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{settings.address}</span>
              </p>
            )}
            {settings.phone && (
              <p className="flex items-center gap-2 text-slate-400 tabular-nums">
                <Phone className="w-4 h-4 shrink-0" />
                <span>{settings.phone}</span>
              </p>
            )}
            {settings.email && (
              <p className="flex items-center gap-2 text-slate-400">
                <Mail className="w-4 h-4 shrink-0" />
                <span>{settings.email}</span>
              </p>
            )}
          </div>
          <div className="space-y-2.5 text-sm">
            <p className="font-semibold text-white">Quick Access</p>
            <div className="flex flex-col items-start gap-1.5 text-slate-400">
              <button type="button" onClick={() => onNavigateLogin('ADMIN')} className="hover:text-white transition-colors">Administrator Login</button>
              <button type="button" onClick={() => onNavigateLogin('TEACHER')} className="hover:text-white transition-colors">Teacher Portal Login</button>
              <button type="button" onClick={() => onNavigateLogin('STUDENT')} className="hover:text-white transition-colors">Student Portal Login</button>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 mt-10 pt-6 border-t border-slate-800 text-xs text-slate-500 flex flex-col sm:flex-row justify-between gap-2">
          <span>© {new Date().getFullYear()} {settings.school_name}. All rights reserved.</span>
          <span>School Management System</span>
        </div>
      </footer>
    </div>
  );
};
