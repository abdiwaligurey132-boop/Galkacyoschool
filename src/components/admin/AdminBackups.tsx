import React, { useEffect, useState } from 'react';
import { Download, Database, ShieldCheck, Check } from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile } from '../../api';

interface SecuritySummary {
  roleCounts: Array<{ role: string; total: number; active: number }>;
  activeSessions: number;
  tableStats: Array<{ table: string; rows: number }>;
}

export const AdminBackups: React.FC = () => {
  const [summary, setSummary] = useState<SecuritySummary | null>(null);
  const [samplePass, setSamplePass] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    apiRequest<SecuritySummary>('/api/admin/security-summary')
      .then(setSummary)
      .catch(err => setError(err instanceof Error ? err.message : 'Unable to load summary.'));
  };

  useEffect(() => { load(); }, []);

  const handleBackup = async (kind: 'sqlite' | 'json') => {
    setError('');
    setMessage('');
    try {
      const url = kind === 'sqlite' ? '/api/admin/backup/sqlite' : '/api/admin/backup/json';
      await downloadAuthenticatedFile(url, `school-backup.${kind}`);
      setMessage(`Database ${kind.toUpperCase()} backup downloaded successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup failed.');
    }
  };

  const handleSeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const res = await apiRequest<{ message: string; seeded: boolean }>('/api/admin/seed-sample', {
        method: 'POST',
        body: JSON.stringify({ samplePassword: samplePass }),
      });
      setMessage(res.message);
      setSamplePass('');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not seed sample records.');
    }
  };

  return (
    <div className="space-y-6">
      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 school-primary-text" />
            <h2 className="font-display font-semibold text-lg text-slate-900">Database Backups</h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Generate an instant snapshot of all school records, accounts, attendance history, examination marks, and financial transactions.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleBackup('sqlite')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white rounded-lg school-primary-bg"
            >
              <Download className="w-4 h-4" />
              Download SQLite Backup
            </button>
            <button
              type="button"
              onClick={() => handleBackup('json')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <Download className="w-4 h-4" />
              Export JSON Archive
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-slate-800" />
            <h2 className="font-display font-semibold text-lg text-slate-900">Role Accounts Overview</h2>
          </div>
          <div className="grid grid-cols-3 gap-4 pt-1">
            {summary?.roleCounts.map(r => (
              <div key={r.role} className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">{r.role}</p>
                <p className="font-display font-bold text-2xl text-slate-900 tabular-nums mt-0.5">{r.total}</p>
                <p className="text-[11px] text-slate-500 tabular-nums">{r.active} active</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Active authenticated sessions: <span className="font-mono-num font-medium text-slate-800">{summary?.activeSessions ?? 0}</span>
          </p>
        </div>
      </div>

      {/* Table Records Summary */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 font-display font-semibold text-base text-slate-900">
          Database Table Records
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
          {summary?.tableStats.map(t => (
            <div key={t.table} className="p-4 border-b border-slate-100">
              <p className="text-xs text-slate-500 font-mono-num">{t.table}</p>
              <p className="font-display font-semibold text-xl text-slate-900 tabular-nums mt-1">{t.rows}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Optional Sample Data Seeder (only runs if DB has no classes yet) */}
      <form onSubmit={handleSeed} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h3 className="font-display font-semibold text-base text-slate-900">Initialize Sample School Records</h3>
        <p className="text-xs text-slate-600">
          If your database is empty, populate sample classes, sections, subjects, exams, and fee structures. Optionally enter an initial password (min 6 chars) to also generate sample Teacher and Student portal accounts.
        </p>
        <div className="flex flex-wrap gap-3 items-center">
          <input
            type="password"
            value={samplePass}
            onChange={e => setSamplePass(e.target.value)}
            placeholder="Optional sample account password"
            className="w-72 px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg">
            Populate Sample Data
          </button>
        </div>
      </form>
    </div>
  );
};
