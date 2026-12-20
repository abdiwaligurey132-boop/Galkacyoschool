import type { SchoolSettings } from './types';

// Keep auth token strictly in JS memory (never localStorage or sessionStorage)
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export async function apiRequest<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error) message = errJson.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function downloadAuthenticatedFile(url: string, fallbackName: string): Promise<void> {
  const headers = new Headers();
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error('Failed to download file.');
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  const cd = res.headers.get('Content-Disposition') || '';
  const match = cd.match(/filename="([^"]+)"/);
  a.download = match?.[1] || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

export async function uploadFile(file: File, purpose: 'image' | 'material' = 'image'): Promise<{ url: string; originalName: string }> {
  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });

  return apiRequest<{ url: string; originalName: string }>('/api/upload', {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      mimeType: file.type || (purpose === 'image' ? 'image/png' : 'application/pdf'),
      dataBase64,
      purpose,
    }),
  });
}

function darkenHex(hex: string, amount = 0.16): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.floor(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.floor(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.floor((num & 255) * (1 - amount)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function applySchoolTheme(settings: SchoolSettings | null): void {
  if (!settings) return;
  const root = document.documentElement;
  root.style.setProperty('--school-primary', settings.primary_color || '#1d4ed8');
  root.style.setProperty('--school-primary-hover', darkenHex(settings.primary_color || '#1d4ed8', 0.15));
  root.style.setProperty('--school-accent', settings.accent_color || '#0f2942');

  const theme = settings.sidebar_theme || 'navy';
  if (theme === 'light') {
    root.style.setProperty('--school-sidebar-bg', '#ffffff');
    root.style.setProperty('--school-sidebar-text', '#0f172a');
    root.style.setProperty('--school-sidebar-muted', '#64748b');
  } else if (theme === 'slate') {
    root.style.setProperty('--school-sidebar-bg', '#1e293b');
    root.style.setProperty('--school-sidebar-text', '#f1f5f9');
    root.style.setProperty('--school-sidebar-muted', '#94a3b8');
  } else if (theme === 'midnight') {
    root.style.setProperty('--school-sidebar-bg', '#090f1d');
    root.style.setProperty('--school-sidebar-text', '#e2e8f0');
    root.style.setProperty('--school-sidebar-muted', '#94a3b8');
  } else {
    root.style.setProperty('--school-sidebar-bg', '#0f1e3d');
    root.style.setProperty('--school-sidebar-text', '#f1f5f9');
    root.style.setProperty('--school-sidebar-muted', '#94a3b8');
  }

  document.title = settings.school_name || 'School Management System';

  // Live favicon update
  let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
  if (settings.favicon_url) {
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = settings.favicon_url;
  } else if (link && link.getAttribute('data-dynamic') === 'true') {
    link.remove();
  }
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(Number(amount || 0));
}

export function formatDate(value?: string): string {
  if (!value) return '—';
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function exportCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
