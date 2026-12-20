import React, { useState } from 'react';
import { Upload, Trash2, ArrowUp, ArrowDown, Check, Save } from 'lucide-react';
import type { SchoolSettings, SidebarMenuItem } from '../../types';
import { apiRequest, applySchoolTheme, uploadFile } from '../../api';
import { SafeImage } from '../ui/Media';

interface AdminSettingsProps {
  settings: SchoolSettings;
  onSettingsUpdated: (next: SchoolSettings) => void;
}

const IMAGE_SLOTS: Array<{ key: keyof SchoolSettings; label: string; help: string }> = [
  { key: 'logo_url', label: 'School Logo', help: 'Shown in navigation, login portals, report cards, and payment receipts.' },
  { key: 'favicon_url', label: 'Browser Favicon', help: 'Updates the browser tab icon immediately across the system.' },
  { key: 'dashboard_bg_url', label: 'Dashboard & Admin Login Image', help: 'Displayed on the Administrator portal login backdrop.' },
  { key: 'hero_image_url', label: 'Homepage Hero Image', help: 'Featured prominently on the public school homepage.' },
  { key: 'library_image_url', label: 'Library / Student Portal Image', help: 'Used on the Facilities section and Student login page.' },
  { key: 'science_image_url', label: 'Science Lab / Teacher Portal Image', help: 'Used on the Facilities section and Teacher login page.' },
];

const COLOR_PRESETS = [
  { name: 'Royal Blue', primary: '#1d4ed8', accent: '#0f2942' },
  { name: 'Deep Navy', primary: '#0f2942', accent: '#1e3a5f' },
  { name: 'Emerald', primary: '#047857', accent: '#064e3b' },
  { name: 'Slate Indigo', primary: '#4338ca', accent: '#1e1b4b' },
  { name: 'Burgundy', primary: '#9f1239', accent: '#4c0519' },
];

export const AdminSettings: React.FC<AdminSettingsProps> = ({ settings, onSettingsUpdated }) => {
  const [form, setForm] = useState<SchoolSettings>({
    ...settings,
    sidebar_menu: [...(settings.sidebar_menu || [])].sort((a, b) => a.order - b.order),
  });
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleImageUpload = async (field: keyof SchoolSettings, file: File) => {
    setError('');
    setUploadingKey(String(field));
    try {
      const res = await uploadFile(file, 'image');
      setForm(prev => {
        const next = { ...prev, [field]: res.url };
        applySchoolTheme(next);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingKey(null);
    }
  };

  const updateMenuItem = (idx: number, patch: Partial<SidebarMenuItem>) => {
    setForm(prev => {
      const menu = prev.sidebar_menu.map((item, i) => (i === idx ? { ...item, ...patch } : item));
      return { ...prev, sidebar_menu: menu };
    });
  };

  const moveMenuItem = (idx: number, dir: -1 | 1) => {
    setForm(prev => {
      const menu = [...prev.sidebar_menu];
      const target = idx + dir;
      if (target < 0 || target >= menu.length) return prev;
      [menu[idx], menu[target]] = [menu[target], menu[idx]];
      return {
        ...prev,
        sidebar_menu: menu.map((item, i) => ({ ...item, order: i })),
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const payload = {
        ...form,
        sidebar_menu: form.sidebar_menu.map((m, i) => ({ ...m, order: i })),
      };
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      applySchoolTheme(payload);
      onSettingsUpdated(payload);
      setMessage('All school settings, branding, and menu changes are now live across the system.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* General & Contact Info */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display font-semibold text-lg text-slate-900">School Identity & Contact</h2>
            <p className="text-xs text-slate-500 mt-0.5">Changes update the homepage, login pages, sidebar, report cards, and receipts instantly.</p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white rounded-lg school-primary-bg disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving…' : 'Save All Changes'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">School Name</label>
            <input
              type="text"
              required
              value={form.school_name}
              onChange={e => setForm(p => ({ ...p, school_name: e.target.value }))}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tagline / Motto</label>
            <input
              type="text"
              value={form.tagline}
              onChange={e => setForm(p => ({ ...p, tagline: e.target.value }))}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              value={form.email}
              onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
            <input
              type="text"
              value={form.phone}
              onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Campus Address</label>
            <input
              type="text"
              value={form.address}
              onChange={e => setForm(p => ({ ...p, address: e.target.value }))}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </section>

      {/* Brand Colors & Theme */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display font-semibold text-lg text-slate-900">Colors & Theme</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Primary Action Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.primary_color}
                onChange={e => {
                  const next = { ...form, primary_color: e.target.value };
                  setForm(next);
                  applySchoolTheme(next);
                }}
                className="w-10 h-10 rounded border border-slate-300 cursor-pointer"
              />
              <input
                type="text"
                value={form.primary_color}
                onChange={e => setForm(p => ({ ...p, primary_color: e.target.value }))}
                className="flex-1 px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Secondary Navy / Accent</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.accent_color}
                onChange={e => {
                  const next = { ...form, accent_color: e.target.value };
                  setForm(next);
                  applySchoolTheme(next);
                }}
                className="w-10 h-10 rounded border border-slate-300 cursor-pointer"
              />
              <input
                type="text"
                value={form.accent_color}
                onChange={e => setForm(p => ({ ...p, accent_color: e.target.value }))}
                className="flex-1 px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Sidebar Surface Theme</label>
            <select
              value={form.sidebar_theme}
              onChange={e => {
                const next = { ...form, sidebar_theme: e.target.value as SchoolSettings['sidebar_theme'] };
                setForm(next);
                applySchoolTheme(next);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="navy">Classic Navy</option>
              <option value="midnight">Midnight Ink</option>
              <option value="slate">Executive Slate</option>
              <option value="light">Clean White</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <span className="text-xs text-slate-500 mr-1">Presets:</span>
          {COLOR_PRESETS.map(pr => (
            <button
              key={pr.name}
              type="button"
              onClick={() => {
                const next = { ...form, primary_color: pr.primary, accent_color: pr.accent };
                setForm(next);
                applySchoolTheme(next);
              }}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: pr.primary }} />
              {pr.name}
            </button>
          ))}
        </div>
      </section>

      {/* Logos, Favicon & Images */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display font-semibold text-lg text-slate-900">Logo, Favicon & Campus Images</h2>
          <p className="text-xs text-slate-500 mt-0.5">Upload PNG, JPG, WebP, GIF, or ICO files (max 5 MB). Saved securely to server storage.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {IMAGE_SLOTS.map(slot => {
            const val = String(form[slot.key] || '');
            return (
              <div key={String(slot.key)} className="border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                <div className="h-32 bg-slate-100 relative overflow-hidden">
                  {val ? (
                    <SafeImage
                      src={val}
                      alt={slot.label}
                      className={`w-full h-full ${slot.key === 'logo_url' || slot.key === 'favicon_url' ? 'object-contain p-4 bg-white' : 'object-cover'}`}
                      fallbackLabel={slot.label}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                      No image uploaded
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{slot.label}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{slot.help}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingKey === slot.key ? 'Uploading…' : val ? 'Replace' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon"
                        className="hidden"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (file) handleImageUpload(slot.key, file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {val && (
                      <button
                        type="button"
                        onClick={() => setForm(p => ({ ...p, [slot.key]: '' }))}
                        className="p-2 text-red-600 hover:bg-red-50 border border-slate-200 rounded-lg transition-colors"
                        aria-label={`Remove ${slot.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Customize Sidebar Menu */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display font-semibold text-lg text-slate-900">Customize Sidebar Menu</h2>
          <p className="text-xs text-slate-500 mt-0.5">Rename navigation labels, reorder sections, or hide unused items. School Settings stays accessible.</p>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {form.sidebar_menu.map((item, idx) => (
            <div key={item.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white">
              <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                <input
                  type="checkbox"
                  checked={item.key === 'settings' ? true : item.visible}
                  disabled={item.key === 'settings'}
                  onChange={e => updateMenuItem(idx, { visible: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <input
                  type="text"
                  value={item.label}
                  onChange={e => updateMenuItem(idx, { label: e.target.value })}
                  className="flex-1 max-w-xs px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <span className="text-xs text-slate-400 font-mono-num hidden sm:inline">{item.key}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveMenuItem(idx, -1)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  aria-label="Move up"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === form.sidebar_menu.length - 1}
                  onClick={() => moveMenuItem(idx, 1)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  aria-label="Move down"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white rounded-lg school-primary-bg disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving…' : 'Save & Apply Across System'}</span>
          </button>
        </div>
      </section>
    </form>
  );
};
