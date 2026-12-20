import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck, Users, BookOpen, Eye, EyeOff } from 'lucide-react';
import type { AuthUser, SchoolSettings, UserRole } from '../types';
import { apiRequest, setAuthToken } from '../api';
import { SafeImage, SchoolBrandMark } from './ui/Media';

interface PortalLoginProps {
  role: UserRole;
  settings: SchoolSettings;
  onBack: () => void;
  onSwitchRole: (role: UserRole) => void;
  onAuthenticated: (user: AuthUser) => void;
}

const ROLE_META: Record<UserRole, {
  title: string;
  subtitle: string;
  usernameLabel: string;
  placeholder: string;
  accentBg: string;
  panelTitle: string;
  panelCopy: string;
  icon: React.FC<{ className?: string }>;
}> = {
  ADMIN: {
    title: 'Administrator Portal',
    subtitle: 'Sign in to manage school settings, staff, students, attendance, exams, and finance.',
    usernameLabel: 'Admin Username',
    placeholder: 'e.g. admin',
    accentBg: 'bg-slate-900 hover:bg-slate-800',
    panelTitle: 'Centralized School Control',
    panelCopy: 'Update branding, academic years, classes, user accounts, and security backups from one unified dashboard.',
    icon: ShieldCheck,
  },
  TEACHER: {
    title: 'Teacher Portal Login',
    subtitle: 'Sign in with your faculty credentials to manage assigned classes and grading.',
    usernameLabel: 'Faculty Username',
    placeholder: 'e.g. evance',
    accentBg: 'school-primary-bg',
    panelTitle: 'Classroom & Grading Workspace',
    panelCopy: 'Mark daily attendance, enter exam scores, share learning materials, and communicate with your assigned students.',
    icon: Users,
  },
  STUDENT: {
    title: 'Student Portal Login',
    subtitle: 'Enter your Student ID or username to view your private academic records.',
    usernameLabel: 'Student ID or Username',
    placeholder: 'e.g. STU-2026-001 or amara.b',
    accentBg: 'bg-sky-700 hover:bg-sky-800',
    panelTitle: 'Your Personal Academic Hub',
    panelCopy: 'Track your daily attendance, exam report cards, homework deadlines, weekly timetable, and fee statements privately.',
    icon: BookOpen,
  },
};

export const PortalLogin: React.FC<PortalLoginProps> = ({
  role,
  settings,
  onBack,
  onSwitchRole,
  onAuthenticated,
}) => {
  const meta = ROLE_META[role];
  const Icon = meta.icon;

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // First-run Admin Setup state
  const [setupRequired, setSetupRequired] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(role === 'ADMIN');
  const [schoolName, setSchoolName] = useState(settings.school_name);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [seedSampleData, setSeedSampleData] = useState(true);
  const [samplePassword, setSamplePassword] = useState('');

  useEffect(() => {
    setError('');
    setPassword('');
    if (role !== 'ADMIN') {
      setSetupRequired(false);
      setCheckingStatus(false);
      return;
    }
    setCheckingStatus(true);
    apiRequest<{ adminSetupRequired: boolean }>('/api/auth/status')
      .then(res => setSetupRequired(res.adminSetupRequired))
      .catch(() => setSetupRequired(false))
      .finally(() => setCheckingStatus(false));
  }, [role]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password, expectedRole: role }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({
          schoolName,
          fullName,
          username,
          email,
          password,
          seedSampleData,
          samplePassword,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setLoading(false);
    }
  };

  const sideImage =
    role === 'STUDENT'
      ? settings.library_image_url
      : role === 'TEACHER'
      ? settings.science_image_url
      : settings.dashboard_bg_url || settings.hero_image_url;

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* Left Form Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between bg-white px-6 sm:px-12 py-8 border-r border-slate-200">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>
          <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} size="sm" />
        </div>

        <div className="w-full max-w-md mx-auto py-10">
          <div className="flex items-center gap-3 mb-5">
            <div className={`w-11 h-11 rounded-xl text-white flex items-center justify-center ${meta.accentBg}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-2xl text-slate-900">
                {role === 'ADMIN' && setupRequired ? 'First-Run Admin Setup' : meta.title}
              </h1>
            </div>
          </div>

          <p className="text-sm text-slate-600 mb-6">
            {role === 'ADMIN' && setupRequired
              ? 'Create your primary administrator account to lock and initialize the school management database.'
              : meta.subtitle}
          </p>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700" role="alert">
              {error}
            </div>
          )}

          {checkingStatus ? (
            <div className="py-10 text-center text-sm text-slate-500">Checking portal status…</div>
          ) : role === 'ADMIN' && setupRequired ? (
            <form onSubmit={handleSetupAdmin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">School Name</label>
                <input
                  type="text"
                  required
                  value={schoolName}
                  onChange={e => setSchoolName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Administrator Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Dr. Eleanor Grant"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Admin Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Admin Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="principal@school.edu"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Choose Admin Password (min 8 chars)</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(v => !v)}
                    className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-700"
                    aria-label="Toggle password visibility"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedSampleData}
                    onChange={e => setSeedSampleData(e.target.checked)}
                    className="mt-1 rounded border-slate-300"
                  />
                  <span>
                    <strong className="font-medium text-slate-900">Populate sample academic structure</strong>
                    <span className="block text-xs text-slate-500 mt-0.5">Adds classes, sections, subjects, departments, academic years, exams, and fee structures.</span>
                  </span>
                </label>
                {seedSampleData && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Optional: Initial password for sample Teacher & Student accounts (min 6 chars)
                    </label>
                    <input
                      type="password"
                      value={samplePassword}
                      onChange={e => setSamplePassword(e.target.value)}
                      placeholder="Leave blank to add users manually later"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60"
              >
                {loading ? 'Creating Administrator Account…' : 'Complete Setup & Enter Dashboard'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{meta.usernameLabel}</label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder={meta.placeholder}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(v => !v)}
                    className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-700"
                    aria-label="Toggle password visibility"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className={`w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white rounded-lg transition-colors disabled:opacity-60 ${meta.accentBg}`}
              >
                <Lock className="w-4 h-4" />
                <span>{loading ? 'Signing in…' : `Sign in to ${role === 'ADMIN' ? 'Admin' : role === 'TEACHER' ? 'Teacher' : 'Student'} Portal`}</span>
              </button>
            </form>
          )}

          {/* Switch Portal Links */}
          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Switch login portal:</span>
            <div className="flex items-center gap-4">
              {(['ADMIN', 'TEACHER', 'STUDENT'] as UserRole[]).map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onSwitchRole(r)}
                  className={`font-medium transition-colors ${r === role ? 'text-slate-900 underline underline-offset-4' : 'hover:text-slate-900'}`}
                >
                  {r === 'ADMIN' ? 'Admin' : r === 'TEACHER' ? 'Teacher' : 'Student'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400 text-center">
          Protected with role-based authorization & encrypted password verification
        </p>
      </div>

      {/* Right Visual Panel */}
      <div className="hidden lg:block lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-slate-900">
        <SafeImage
          src={sideImage}
          alt={meta.panelTitle}
          className="absolute inset-0 w-full h-full object-cover"
          fallbackLabel={settings.school_name}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-slate-950/20 flex flex-col justify-end p-12 text-white">
          <div className="max-w-lg space-y-3">
            <h2 className="font-display font-bold text-3xl text-balance">{meta.panelTitle}</h2>
            <p className="text-slate-200 leading-relaxed">{meta.panelCopy}</p>
            <p className="text-xs text-slate-300 pt-2">
              {settings.school_name} · {settings.address}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
