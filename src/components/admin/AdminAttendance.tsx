import React, { useEffect, useState } from 'react';
import { Check, Save, Download } from 'lucide-react';
import { apiRequest, exportCsv, formatDate } from '../../api';
import { Avatar } from '../ui/Media';

interface AttendanceRecord {
  student_id: number;
  student_code: string;
  full_name: string;
  photo_url: string;
  class_name: string;
  section_name: string;
  status: 'Present' | 'Absent' | 'Late' | 'Unmarked';
  remarks: string;
  marked_by_name?: string;
}

interface MonthlyRow {
  student_id: number;
  student_code: string;
  full_name: string;
  class_name: string;
  present_days: number;
  absent_days: number;
  late_days: number;
  total_marked: number;
}

interface HistoryRow {
  id: number;
  date: string;
  student_name: string;
  previous_status: string;
  new_status: string;
  remarks: string;
  changed_by_name: string;
  changed_at: string;
}

export const AdminAttendance: React.FC = () => {
  const [view, setView] = useState<'daily' | 'monthly' | 'history'>('daily');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [classId, setClassId] = useState('');
  const [classes, setClasses] = useState<Array<{ id: number; name: string }>>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [monthly, setMonthly] = useState<MonthlyRow[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [draft, setDraft] = useState<Record<number, { status: 'Present' | 'Absent' | 'Late'; remarks: string }>>({});
  const [onlyAbsent, setOnlyAbsent] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const params = new URLSearchParams({ date, month });
      if (classId) params.set('class_id', classId);
      const [att, acad] = await Promise.all([
        apiRequest<{ records: AttendanceRecord[]; monthlyReport: MonthlyRow[]; history: HistoryRow[] }>(`/api/admin/attendance?${params.toString()}`),
        apiRequest<{ classes: Array<{ id: number; name: string }> }>('/api/admin/academics'),
      ]);
      setClasses(acad.classes);
      setRecords(att.records);
      setMonthly(att.monthlyReport);
      setHistory(att.history);
      const nextDraft: Record<number, { status: 'Present' | 'Absent' | 'Late'; remarks: string }> = {};
      for (const r of att.records) {
        nextDraft[r.student_id] = {
          status: r.status === 'Unmarked' ? 'Present' : r.status,
          remarks: r.remarks || '',
        };
      }
      setDraft(nextDraft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load attendance.');
    }
  };

  useEffect(() => { load(); }, [date, month, classId]);

  const handleSave = async () => {
    setError('');
    setMessage('');
    const entries = records.map(r => ({
      student_id: r.student_id,
      status: draft[r.student_id]?.status || 'Present',
      remarks: draft[r.student_id]?.remarks || '',
    }));
    if (entries.length === 0) return;
    try {
      await apiRequest('/api/admin/attendance', {
        method: 'POST',
        body: JSON.stringify({ date, entries }),
      });
      setMessage(`Attendance saved for ${formatDate(date)}. Any status changes were logged to audit history.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save attendance.');
    }
  };

  const visibleRecords = onlyAbsent
    ? records.filter(r => (draft[r.student_id]?.status || r.status) === 'Absent')
    : records;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          {([
            ['daily', 'Daily Attendance & Corrections'],
            ['monthly', 'Monthly Report'],
            ['history', 'Correction History'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setView(k)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                view === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={classId} onChange={e => setClassId(e.target.value)} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg">
            <option value="">All Classes</option>
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {view === 'monthly' ? (
            <input type="month" value={month} onChange={e => setMonth(e.target.value)} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg" />
          ) : (
            <input type="date" value={date} onChange={e => setDate(e.target.value)} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg" />
          )}
        </div>
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" /> <span>{message}</span>
        </div>
      )}
      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      {view === 'daily' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input type="checkbox" checked={onlyAbsent} onChange={e => setOnlyAbsent(e.target.checked)} />
              Show Absent Students Only
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => exportCsv(
                  `attendance-${date}.csv`,
                  ['Student ID', 'Name', 'Class', 'Status', 'Remarks'],
                  records.map(r => [r.student_code, r.full_name, r.class_name, draft[r.student_id]?.status || r.status, draft[r.student_id]?.remarks || ''])
                )}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg school-primary-bg"
              >
                <Save className="w-3.5 h-3.5" /> Save Attendance
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Student</th>
                  <th className="text-left font-medium px-4 py-2.5">Class</th>
                  <th className="text-left font-medium px-4 py-2.5">Status</th>
                  <th className="text-left font-medium px-4 py-2.5">Remarks</th>
                  <th className="text-left font-medium px-4 py-2.5">Updated By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRecords.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No students to display.</td></tr>
                ) : visibleRecords.map(r => {
                  const cur = draft[r.student_id] || { status: 'Present', remarks: '' };
                  return (
                    <tr key={r.student_id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar src={r.photo_url} name={r.full_name} size="sm" />
                          <div>
                            <p className="font-medium text-slate-900">{r.full_name}</p>
                            <p className="text-xs font-mono-num text-slate-500">{r.student_code}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{r.class_name}{r.section_name ? ` ${r.section_name}` : ''}</td>
                      <td className="px-4 py-2.5">
                        <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                          {(['Present', 'Absent', 'Late'] as const).map(st => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setDraft(p => ({ ...p, [r.student_id]: { ...cur, status: st } }))}
                              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                                cur.status === st
                                  ? st === 'Present'
                                    ? 'bg-emerald-600 text-white'
                                    : st === 'Absent'
                                    ? 'bg-red-600 text-white'
                                    : 'bg-amber-500 text-white'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          value={cur.remarks}
                          onChange={e => setDraft(p => ({ ...p, [r.student_id]: { ...cur, remarks: e.target.value } }))}
                          placeholder="Optional note"
                          className="w-full min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{r.marked_by_name || 'Not marked'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'monthly' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-slate-900">Monthly Summary ({month})</h3>
            <button
              type="button"
              onClick={() => exportCsv(
                `monthly-attendance-${month}.csv`,
                ['Student ID', 'Name', 'Class', 'Present', 'Absent', 'Late', 'Total Marked', 'Attendance %'],
                monthly.map(m => {
                  const pct = m.total_marked > 0 ? Math.round(((m.present_days + m.late_days) / m.total_marked) * 100) : 0;
                  return [m.student_code, m.full_name, m.class_name, m.present_days, m.absent_days, m.late_days, m.total_marked, `${pct}%`];
                })
              )}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Student</th>
                  <th className="text-left font-medium px-4 py-2.5">Class</th>
                  <th className="text-right font-medium px-4 py-2.5">Present</th>
                  <th className="text-right font-medium px-4 py-2.5">Late</th>
                  <th className="text-right font-medium px-4 py-2.5">Absent</th>
                  <th className="text-right font-medium px-4 py-2.5">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthly.map(m => {
                  const pct = m.total_marked > 0 ? Math.round(((m.present_days + m.late_days) / m.total_marked) * 100) : 0;
                  return (
                    <tr key={m.student_id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-900">{m.full_name} <span className="text-xs font-mono-num text-slate-400">· {m.student_code}</span></td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{m.class_name}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-emerald-700">{m.present_days}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-amber-600">{m.late_days}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-red-600">{m.absent_days}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">{m.total_marked > 0 ? `${pct}%` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'history' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Attendance Date</th>
                <th className="text-left font-medium px-4 py-2.5">Student</th>
                <th className="text-left font-medium px-4 py-2.5">Change</th>
                <th className="text-left font-medium px-4 py-2.5">Corrected By</th>
                <th className="text-left font-medium px-4 py-2.5">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No attendance corrections recorded yet.</td></tr>
              ) : history.map(h => (
                <tr key={h.id}>
                  <td className="px-4 py-2.5 font-mono-num text-xs text-slate-600">{formatDate(h.date)}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{h.student_name}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-700">{h.previous_status} → <strong>{h.new_status}</strong></td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{h.changed_by_name || 'Admin'}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">{h.remarks || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
