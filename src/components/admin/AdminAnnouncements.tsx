import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest, formatDate } from '../../api';
import type { AnnouncementItem } from '../../types';

export const AdminAnnouncements: React.FC = () => {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [classes, setClasses] = useState<Array<{ id: number; name: string }>>([]);
  const [form, setForm] = useState({ title: '', content: '', audience: 'all', class_id: '' });
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [a, c] = await Promise.all([
        apiRequest<{ announcements: AnnouncementItem[] }>('/api/admin/announcements'),
        apiRequest<{ classes: Array<{ id: number; name: string }> }>('/api/admin/academics'),
      ]);
      setItems(a.announcements);
      setClasses(c.classes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load announcements.');
    }
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          content: form.content,
          audience: form.audience,
          class_id: form.audience === 'class' && form.class_id ? Number(form.class_id) : null,
        }),
      });
      setForm({ title: '', content: '', audience: 'all', class_id: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish announcement.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={handleSubmit} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit">
        <h2 className="font-display font-semibold text-lg text-slate-900">Publish Announcement</h2>
        {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
          <input required value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Term 2 Registration Opens" className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Audience</label>
            <select value={form.audience} onChange={e => setForm(p => ({ ...p, audience: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="all">Everyone (Public + Portals)</option>
              <option value="teachers">Teachers Only</option>
              <option value="students">Students Only</option>
              <option value="class">Specific Class</option>
            </select>
          </div>
          {form.audience === 'class' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
              <select required value={form.class_id} onChange={e => setForm(p => ({ ...p, class_id: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Select Class</option>
                {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
          <textarea required rows={5} value={form.content} onChange={e => setForm(p => ({ ...p, content: e.target.value }))} placeholder="Write the full announcement details…" className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg" />
        </div>
        <button type="submit" className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white rounded-lg school-primary-bg">
          <Plus className="w-4 h-4" /> Publish Notice
        </button>
      </form>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 font-display font-semibold text-base text-slate-900">
          Published Announcements
        </div>
        {items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No announcements published yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map(a => (
              <div key={a.id} className="p-5 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 capitalize">
                    {a.audience}{a.class_name ? ` · ${a.class_name}` : ''} · {formatDate(a.created_at)}
                    {a.author_name ? ` · ${a.author_name}` : ''}
                  </p>
                  <h3 className="font-display font-semibold text-base text-slate-900 mt-1">{a.title}</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{a.content}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                    load();
                  }}
                  className="p-2 text-slate-400 hover:text-red-600 shrink-0"
                  aria-label="Delete announcement"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
