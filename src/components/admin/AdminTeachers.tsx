import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Upload } from 'lucide-react';
import { apiRequest, uploadFile } from '../../api';
import { Avatar } from '../ui/Media';
import { Modal } from '../ui/Modal';

interface TeacherRow {
  id: number;
  employee_code: string;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  gender: 'Male' | 'Female' | 'Other';
  address: string;
  qualification: string;
  photo_url: string;
  is_active: number;
  assignments: Array<{ class_id: number; subject_id: number; class_name: string; subject_name: string }>;
}

interface RefOption { id: number; name: string }

const EMPTY_FORM = {
  full_name: '',
  email: '',
  phone: '',
  gender: 'Female' as 'Male' | 'Female' | 'Other',
  address: '',
  qualification: '',
  photo_url: '',
  username: '',
  password: '',
  is_active: true,
  class_ids: [] as number[],
  subject_ids: [] as number[],
};

export const AdminTeachers: React.FC = () => {
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [classes, setClasses] = useState<RefOption[]>([]);
  const [subjects, setSubjects] = useState<RefOption[]>([]);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'code'>('name');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TeacherRow | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [tRes, aRes] = await Promise.all([
        apiRequest<{ teachers: TeacherRow[] }>('/api/admin/teachers'),
        apiRequest<{ classes: RefOption[]; subjects: RefOption[] }>('/api/admin/academics'),
      ]);
      setTeachers(tRes.teachers);
      setClasses(aRes.classes);
      setSubjects(aRes.subjects);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load teachers.');
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...teachers]
      .filter(t => !q || t.full_name.toLowerCase().includes(q) || t.email.toLowerCase().includes(q) || t.username.toLowerCase().includes(q) || t.employee_code.toLowerCase().includes(q))
      .sort((a, b) => sortBy === 'name' ? a.full_name.localeCompare(b.full_name) : a.employee_code.localeCompare(b.employee_code));
  }, [teachers, query, sortBy]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (t: TeacherRow) => {
    setEditing(t);
    setForm({
      full_name: t.full_name,
      email: t.email,
      phone: t.phone,
      gender: t.gender,
      address: t.address,
      qualification: t.qualification,
      photo_url: t.photo_url,
      username: t.username,
      password: '',
      is_active: Boolean(t.is_active),
      class_ids: Array.from(new Set(t.assignments.map(a => a.class_id))),
      subject_ids: Array.from(new Set(t.assignments.map(a => a.subject_id))),
    });
    setError('');
    setModalOpen(true);
  };

  const toggleId = (list: number[], id: number) =>
    list.includes(id) ? list.filter(x => x !== id) : [...list, id];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiRequest(`/api/admin/teachers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiRequest('/api/admin/teachers', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save teacher.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 max-w-xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search teachers by name, username, or ID…"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as 'name' | 'code')}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          >
            <option value="name">Sort: Name</option>
            <option value="code">Sort: ID</option>
          </select>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Register Teacher
        </button>
      </div>

      {error && !modalOpen && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="text-left font-medium px-4 py-3">Teacher</th>
              <th className="text-left font-medium px-4 py-3">Contact</th>
              <th className="text-left font-medium px-4 py-3">Assigned Classes</th>
              <th className="text-left font-medium px-4 py-3">Assigned Subjects</th>
              <th className="text-left font-medium px-4 py-3">Username</th>
              <th className="text-left font-medium px-4 py-3">Status</th>
              <th className="text-right font-medium px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No teachers registered yet. Click “Register Teacher” to create a faculty account.
                </td>
              </tr>
            ) : filtered.map(t => {
              const clsNames = Array.from(new Set(t.assignments.map(a => a.class_name)));
              const subNames = Array.from(new Set(t.assignments.map(a => a.subject_name)));
              return (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar src={t.photo_url} name={t.full_name} size="sm" />
                      <div>
                        <p className="font-medium text-slate-900">{t.full_name}</p>
                        <p className="text-xs text-slate-500 font-mono-num">{t.employee_code} · {t.gender}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{t.email || '—'}</div>
                    <div className="tabular-nums text-slate-500">{t.phone || '—'}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{clsNames.length ? clsNames.join(', ') : 'Unassigned'}</td>
                  <td className="px-4 py-3 text-xs text-slate-700">{subNames.length ? subNames.join(', ') : 'Unassigned'}</td>
                  <td className="px-4 py-3 font-mono-num text-xs text-slate-700">{t.username}</td>
                  <td className="px-4 py-3 text-xs font-medium">
                    <span className={t.is_active ? 'text-emerald-700' : 'text-red-600'}>
                      {t.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button type="button" onClick={() => openEdit(t)} className="p-1.5 text-slate-500 hover:text-slate-900" aria-label="Edit teacher"><Pencil className="w-4 h-4" /></button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/teachers/${t.id}`, { method: 'DELETE' });
                        load();
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      aria-label="Delete teacher"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Teacher Account' : 'Register New Teacher'}
        subtitle="Account credentials become immediately active on the Teacher Portal."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

          <div className="flex items-center gap-4">
            <Avatar src={form.photo_url} name={form.full_name || 'Teacher'} size="lg" />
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input required value={form.full_name} onChange={e => setForm(p => ({ ...p, full_name: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Qualification</label>
              <input value={form.qualification} onChange={e => setForm(p => ({ ...p, qualification: e.target.value }))} placeholder="e.g. M.Sc. Physics" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
              <input value={form.address} onChange={e => setForm(p => ({ ...p, address: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Login Username</label>
              <input required disabled={Boolean(editing)} value={form.username} onChange={e => setForm(p => ({ ...p, username: e.target.value }))} placeholder="e.g. jsmith" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {editing ? 'Reset Password (optional)' : 'Initial Password (min 6 chars)'}
              </label>
              <input type="password" required={!editing} minLength={6} value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Assigned Classes</p>
              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1">
                {classes.length === 0 ? <p className="text-xs text-slate-400 p-1">Add classes in Academics first.</p> : classes.map(c => (
                  <label key={c.id} className="flex items-center gap-2 text-sm text-slate-700 px-1 py-0.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.class_ids.includes(c.id)}
                      onChange={() => setForm(p => ({ ...p, class_ids: toggleId(p.class_ids, c.id) }))}
                    />
                    <span>{c.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Assigned Subjects</p>
              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1">
                {subjects.length === 0 ? <p className="text-xs text-slate-400 p-1">Add subjects in Academics first.</p> : subjects.map(s => (
                  <label key={s.id} className="flex items-center gap-2 text-sm text-slate-700 px-1 py-0.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.subject_ids.includes(s.id)}
                      onChange={() => setForm(p => ({ ...p, subject_ids: toggleId(p.subject_ids, s.id) }))}
                    />
                    <span>{s.name}</span>
                  </label>
                ))}
              </div>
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
              {editing ? 'Save Changes' : 'Create Teacher Account'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
