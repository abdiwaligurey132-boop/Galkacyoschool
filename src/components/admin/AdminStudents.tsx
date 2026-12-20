import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Upload, FileText } from 'lucide-react';
import { apiRequest, uploadFile } from '../../api';
import type { ReportCardData, SchoolSettings } from '../../types';
import { Avatar } from '../ui/Media';
import { Modal } from '../ui/Modal';
import { ReportCardPrint } from '../ui/ReportCardPrint';

interface StudentRow {
  id: number;
  student_code: string;
  username: string;
  full_name: string;
  email: string;
  photo_url: string;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  class_id: number | null;
  section_id: number | null;
  class_name: string;
  section_name: string;
  parent_name: string;
  parent_phone: string;
  parent_email: string;
  address: string;
  is_active: number;
}

interface RefClass { id: number; name: string }
interface RefSection { id: number; class_id: number; name: string }
interface ExamRef { id: number; name: string }

const EMPTY_FORM = {
  full_name: '',
  student_code: '',
  photo_url: '',
  gender: 'Female' as 'Male' | 'Female' | 'Other',
  dob: '',
  class_id: '',
  section_id: '',
  parent_name: '',
  parent_phone: '',
  parent_email: '',
  email: '',
  address: '',
  username: '',
  password: '',
  is_active: true,
};

interface AdminStudentsProps {
  settings: SchoolSettings;
}

export const AdminStudents: React.FC<AdminStudentsProps> = ({ settings }) => {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [classes, setClasses] = useState<RefClass[]>([]);
  const [sections, setSections] = useState<RefSection[]>([]);
  const [exams, setExams] = useState<ExamRef[]>([]);
  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRow | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [reportCard, setReportCard] = useState<ReportCardData | null>(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [sRes, aRes, eRes] = await Promise.all([
        apiRequest<{ students: StudentRow[] }>('/api/admin/students'),
        apiRequest<{ classes: RefClass[]; sections: RefSection[] }>('/api/admin/academics'),
        apiRequest<{ exams: ExamRef[] }>('/api/admin/exams'),
      ]);
      setStudents(sRes.students);
      setClasses(aRes.classes);
      setSections(aRes.sections);
      setExams(eRes.exams);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load students.');
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter(s => {
      if (classFilter && String(s.class_id) !== classFilter) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.student_code.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        (s.parent_name || '').toLowerCase().includes(q)
      );
    });
  }, [students, query, classFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      student_code: `STU-${new Date().getFullYear()}-${String(students.length + 1).padStart(3, '0')}`,
      class_id: classes[0] ? String(classes[0].id) : '',
    });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (s: StudentRow) => {
    setEditing(s);
    setForm({
      full_name: s.full_name,
      student_code: s.student_code,
      photo_url: s.photo_url,
      gender: s.gender,
      dob: s.dob,
      class_id: s.class_id ? String(s.class_id) : '',
      section_id: s.section_id ? String(s.section_id) : '',
      parent_name: s.parent_name || '',
      parent_phone: s.parent_phone || '',
      parent_email: s.parent_email || '',
      email: s.email || '',
      address: s.address || '',
      username: s.username,
      password: '',
      is_active: Boolean(s.is_active),
    });
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const payload = {
      ...form,
      class_id: form.class_id ? Number(form.class_id) : null,
      section_id: form.section_id ? Number(form.section_id) : null,
    };
    try {
      if (editing) {
        await apiRequest(`/api/admin/students/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/admin/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save student.');
    }
  };

  const openReport = async (studentId: number) => {
    if (!exams[0]) {
      setError('Create an examination first to view a report card.');
      return;
    }
    try {
      const data = await apiRequest<ReportCardData>(`/api/admin/report-card/${studentId}/${exams[0].id}`);
      setReportCard(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report card.');
    }
  };

  const classSections = sections.filter(sec => String(sec.class_id) === form.class_id);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by name, Student ID, or parent…"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            value={classFilter}
            onChange={e => setClassFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          >
            <option value="">All Classes</option>
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Register Student
        </button>
      </div>

      {error && !modalOpen && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="text-left font-medium px-4 py-3">Student</th>
              <th className="text-left font-medium px-4 py-3">Student ID</th>
              <th className="text-left font-medium px-4 py-3">Class</th>
              <th className="text-left font-medium px-4 py-3">Parent / Guardian</th>
              <th className="text-left font-medium px-4 py-3">Username</th>
              <th className="text-left font-medium px-4 py-3">Status</th>
              <th className="text-right font-medium px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No students match your filter. Click “Register Student” to add a student account.
                </td>
              </tr>
            ) : filtered.map(s => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar src={s.photo_url} name={s.full_name} size="sm" />
                    <div>
                      <p className="font-medium text-slate-900">{s.full_name}</p>
                      <p className="text-xs text-slate-500">{s.gender}{s.dob ? ` · ${s.dob}` : ''}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono-num text-xs text-slate-800">{s.student_code}</td>
                <td className="px-4 py-3 text-xs text-slate-700">
                  {s.class_name || 'Unassigned'}{s.section_name ? ` · ${s.section_name}` : ''}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <div className="text-slate-800">{s.parent_name || '—'}</div>
                  <div className="tabular-nums text-slate-500">{s.parent_phone || '—'}</div>
                </td>
                <td className="px-4 py-3 font-mono-num text-xs text-slate-700">{s.username}</td>
                <td className="px-4 py-3 text-xs font-medium">
                  <span className={s.is_active ? 'text-emerald-700' : 'text-red-600'}>
                    {s.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button type="button" onClick={() => openReport(s.id)} className="p-1.5 text-slate-500 hover:text-blue-700" title="View Report Card"><FileText className="w-4 h-4" /></button>
                  <button type="button" onClick={() => openEdit(s)} className="p-1.5 text-slate-500 hover:text-slate-900" aria-label="Edit student"><Pencil className="w-4 h-4" /></button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/students/${s.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                    aria-label="Delete student"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Student Record' : 'Register New Student'}
        subtitle="Login credentials become active immediately on the Student Portal."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

          <div className="flex items-center gap-4">
            <Avatar src={form.photo_url} name={form.full_name || 'Student'} size="lg" />
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Uploading…' : 'Upload Profile Photo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={async e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploading(true);
                  try {
                    const res = await uploadFile(file, 'image');
                    setForm(p => ({ ...p, photo_url: res.url }));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Upload failed.');
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Student Full Name</label>
              <input required value={form.full_name} onChange={e => setForm(p => ({ ...p, full_name: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Student ID</label>
              <input required value={form.student_code} onChange={e => setForm(p => ({ ...p, student_code: e.target.value }))} className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
              <select value={form.gender} onChange={e => setForm(p => ({ ...p, gender: e.target.value as 'Male' | 'Female' | 'Other' }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth</label>
              <input type="date" value={form.dob} onChange={e => setForm(p => ({ ...p, dob: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
              <select required value={form.class_id} onChange={e => setForm(p => ({ ...p, class_id: e.target.value, section_id: '' }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Select Class</option>
                {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Section</label>
              <select value={form.section_id} onChange={e => setForm(p => ({ ...p, section_id: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Optional</option>
                {classSections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Parent / Guardian Name</label>
              <input required value={form.parent_name} onChange={e => setForm(p => ({ ...p, parent_name: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Parent Phone</label>
              <input value={form.parent_phone} onChange={e => setForm(p => ({ ...p, parent_phone: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Student Email</label>
              <input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Portal Username</label>
              <input required disabled={Boolean(editing)} value={form.username} onChange={e => setForm(p => ({ ...p, username: e.target.value }))} placeholder="e.g. amara.b" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {editing ? 'Reset Password (optional)' : 'Initial Password (min 6 chars)'}
              </label>
              <input type="password" required={!editing} minLength={6} value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          {editing && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.is_active} onChange={e => setForm(p => ({ ...p, is_active: e.target.checked }))} />
              Account Active (allow login)
            </label>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-medium text-white rounded-lg school-primary-bg">
              {editing ? 'Save Changes' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>

      <ReportCardPrint data={reportCard} settings={settings} onClose={() => setReportCard(null)} />
    </div>
  );
};
