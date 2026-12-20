import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { db, UPLOAD_DIR, DEFAULT_SIDEBAR_MENU, getRoleId } from '../db.ts';
import {
  hashPassword,
  verifyPassword,
  constantTimeCompareStrings,
  createSession,
  deleteSession,
  requireAuth,
} from '../auth.ts';
import { seedSampleSchoolData } from '../seed.ts';

export const publicAndAuthRouter = Router();

function getSettingsRow() {
  const row = db.prepare('SELECT * FROM school_settings WHERE id = 1').get() as Record<string, unknown> | undefined;
  if (!row) return null;
  let sidebarMenu = DEFAULT_SIDEBAR_MENU;
  try {
    const parsed = JSON.parse(String(row.sidebar_menu_json || '[]'));
    if (Array.isArray(parsed) && parsed.length > 0) sidebarMenu = parsed;
  } catch {
    sidebarMenu = DEFAULT_SIDEBAR_MENU;
  }
  return {
    school_name: String(row.school_name || 'Northbridge Academy'),
    tagline: String(row.tagline || ''),
    logo_url: String(row.logo_url || ''),
    favicon_url: String(row.favicon_url || ''),
    dashboard_bg_url: String(row.dashboard_bg_url || ''),
    hero_image_url: String(row.hero_image_url || ''),
    library_image_url: String(row.library_image_url || ''),
    science_image_url: String(row.science_image_url || ''),
    primary_color: String(row.primary_color || '#1d4ed8'),
    accent_color: String(row.accent_color || '#0f2942'),
    sidebar_theme: String(row.sidebar_theme || 'navy'),
    address: String(row.address || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    website: String(row.website || ''),
    sidebar_menu: sidebarMenu,
    updated_at: String(row.updated_at || ''),
  };
}

// Public school settings & homepage snapshot
publicAndAuthRouter.get('/public/settings', (_req, res) => {
  try {
    const settings = getSettingsRow();
    const counts = {
      students: Number((db.prepare('SELECT COUNT(*) AS c FROM students').get() as { c: number }).c),
      teachers: Number((db.prepare('SELECT COUNT(*) AS c FROM teachers').get() as { c: number }).c),
      classes: Number((db.prepare('SELECT COUNT(*) AS c FROM classes').get() as { c: number }).c),
      departments: Number((db.prepare('SELECT COUNT(*) AS c FROM departments').get() as { c: number }).c),
      subjects: Number((db.prepare('SELECT COUNT(*) AS c FROM subjects').get() as { c: number }).c),
    };
    const announcements = db.prepare(`
      SELECT a.id, a.title, a.content, a.audience, a.created_at, u.full_name AS author_name
      FROM announcements a
      LEFT JOIN users u ON u.id = a.author_id
      WHERE a.audience = 'all'
      ORDER BY a.created_at DESC
      LIMIT 4
    `).all();
    res.json({ settings, counts, announcements });
  } catch (err) {
    console.error('Failed to load public settings:', err);
    res.status(500).json({ error: 'Unable to load school information.' });
  }
});

// Check whether initial Admin setup is required
publicAndAuthRouter.get('/auth/status', (_req, res) => {
  try {
    const adminRoleId = getRoleId('ADMIN');
    const adminExists = Boolean(db.prepare('SELECT id FROM users WHERE role_id = ? LIMIT 1').get(adminRoleId));
    const envPassConfigured = Boolean((process.env.ADMIN_PASSWORD || '').trim());
    res.json({
      adminSetupRequired: !adminExists && !envPassConfigured,
      envAdminPasswordConfigured: envPassConfigured,
      hasAdminAccount: adminExists,
    });
  } catch (err) {
    console.error('Auth status error:', err);
    res.status(500).json({ error: 'Unable to check portal status.' });
  }
});

const setupSchema = z.object({
  schoolName: z.string().trim().min(2).max(120),
  fullName: z.string().trim().min(2).max(120),
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/, 'Username may contain letters, numbers, dots, underscores, or hyphens.'),
  email: z.string().trim().email().or(z.literal('')).default(''),
  password: z.string().min(8).max(128),
  seedSampleData: z.boolean().default(true),
  samplePassword: z.string().max(128).optional().default(''),
});

// One-time Admin bootstrap setup (locks automatically once claimed or when ADMIN_PASSWORD env var is set)
publicAndAuthRouter.post('/auth/setup-admin', (req, res) => {
  try {
    const envPass = (process.env.ADMIN_PASSWORD || '').trim();
    const adminRoleId = getRoleId('ADMIN');
    const existingAdmin = db.prepare('SELECT id FROM users WHERE role_id = ? LIMIT 1').get(adminRoleId);
    if (existingAdmin || envPass) {
      res.status(409).json({ error: 'Administrator account is already configured.' });
      return;
    }

    const parsed = setupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup fields.' });
      return;
    }

    const { schoolName, fullName, username, email, password, seedSampleData, samplePassword } = parsed.data;
    const passwordHash = hashPassword(password);

    const insertRes = db.prepare(`
      INSERT INTO users (username, password_hash, role_id, full_name, email, photo_url, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(username, passwordHash, adminRoleId, fullName, email, '/src/assets/images/avatar_admin_1797747439266.jpg');
    const adminId = Number(insertRes.lastInsertRowid);

    db.prepare("UPDATE school_settings SET school_name = ?, email = COALESCE(NULLIF(?, ''), email), updated_at = datetime('now') WHERE id = 1")
      .run(schoolName, email);

    let seedResult = null;
    if (seedSampleData) {
      seedResult = seedSampleSchoolData(adminId, samplePassword);
    }

    const token = createSession(adminId);
    res.status(201).json({
      token,
      user: {
        id: adminId,
        username,
        role: 'ADMIN',
        full_name: fullName,
        email,
        phone: '',
        photo_url: '/src/assets/images/avatar_admin_1797747439266.jpg',
      },
      seedResult,
    });
  } catch (err) {
    console.error('Setup admin failed:', err);
    res.status(500).json({ error: 'Unable to complete administrator setup.' });
  }
});

const loginSchema = z.object({
  username: z.string().trim().min(1).max(80),
  password: z.string().min(1).max(128),
  expectedRole: z.enum(['ADMIN', 'TEACHER', 'STUDENT']).optional(),
});

// Role-aware secure login
publicAndAuthRouter.post('/auth/login', (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter both username and password.' });
      return;
    }

    const { username, password, expectedRole } = parsed.data;
    const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();

    // Lookup user by username or student_code (so students can log in with either Student ID or Username!)
    let userRow = db.prepare(`
      SELECT
        u.id, u.username, u.password_hash, r.name AS role,
        u.full_name, u.email, u.phone, u.photo_url, u.is_active,
        t.id AS teacher_id, st.id AS student_id, st.class_id AS student_class_id, st.section_id AS student_section_id
      FROM users u
      JOIN roles r ON r.id = u.role_id
      LEFT JOIN teachers t ON t.user_id = u.id
      LEFT JOIN students st ON st.user_id = u.id
      WHERE lower(u.username) = lower(?)
      LIMIT 1
    `).get(username) as {
      id: number; username: string; password_hash: string; role: 'ADMIN' | 'TEACHER' | 'STUDENT';
      full_name: string; email: string; phone: string; photo_url: string; is_active: number;
      teacher_id: number | null; student_id: number | null;
      student_class_id: number | null; student_section_id: number | null;
    } | undefined;

    if (!userRow && (!expectedRole || expectedRole === 'STUDENT')) {
      userRow = db.prepare(`
        SELECT
          u.id, u.username, u.password_hash, r.name AS role,
          u.full_name, u.email, u.phone, u.photo_url, u.is_active,
          NULL AS teacher_id, st.id AS student_id, st.class_id AS student_class_id, st.section_id AS student_section_id
        FROM students st
        JOIN users u ON u.id = st.user_id
        JOIN roles r ON r.id = u.role_id
        WHERE lower(st.student_code) = lower(?)
        LIMIT 1
      `).get(username) as typeof userRow;
    }

    // If ADMIN_PASSWORD env var is set and logging in as admin when no admin row exists yet, bootstrap admin row
    if (!userRow && envAdminPass && expectedRole === 'ADMIN' && username.toLowerCase() === 'admin' && constantTimeCompareStrings(password, envAdminPass)) {
      const adminRoleId = getRoleId('ADMIN');
      const ins = db.prepare(`
        INSERT INTO users (username, password_hash, role_id, full_name, email, photo_url, is_active)
        VALUES ('admin', ?, ?, 'School Administrator', '', '/src/assets/images/avatar_admin_1797747439266.jpg', 1)
      `).run(hashPassword(envAdminPass), adminRoleId);
      const token = createSession(Number(ins.lastInsertRowid));
      res.json({
        token,
        user: {
          id: Number(ins.lastInsertRowid),
          username: 'admin',
          role: 'ADMIN',
          full_name: 'School Administrator',
          email: '',
          phone: '',
          photo_url: '/src/assets/images/avatar_admin_1797747439266.jpg',
          teacher_id: null,
          student_id: null,
          student_class_id: null,
          student_section_id: null,
        },
      });
      return;
    }

    if (!userRow) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (!userRow.is_active) {
      res.status(403).json({ error: 'This account has been deactivated. Contact the administrator.' });
      return;
    }

    let passwordValid = false;
    if (userRow.role === 'ADMIN' && envAdminPass) {
      passwordValid = constantTimeCompareStrings(password, envAdminPass);
    } else {
      passwordValid = verifyPassword(password, userRow.password_hash);
    }

    if (!passwordValid) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (expectedRole && userRow.role !== expectedRole) {
      res.status(403).json({
        error: `This account belongs to the ${userRow.role} portal. Please sign in through the correct portal.`,
      });
      return;
    }

    const token = createSession(userRow.id);
    res.json({
      token,
      user: {
        id: userRow.id,
        username: userRow.username,
        role: userRow.role,
        full_name: userRow.full_name,
        email: userRow.email,
        phone: userRow.phone,
        photo_url: userRow.photo_url,
        teacher_id: userRow.teacher_id ?? null,
        student_id: userRow.student_id ?? null,
        student_class_id: userRow.student_class_id ?? null,
        student_section_id: userRow.student_section_id ?? null,
      },
    });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

publicAndAuthRouter.post('/auth/logout', requireAuth, (req, res) => {
  if (req.sessionToken) {
    deleteSession(req.sessionToken);
  }
  res.json({ ok: true });
});

publicAndAuthRouter.get('/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user, settings: getSettingsRow() });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

publicAndAuthRouter.post('/auth/change-password', requireAuth, (req, res) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'New password must be at least 8 characters.' });
      return;
    }
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string } | undefined;
    if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const newHash = hashPassword(parsed.data.newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.user!.id);
    res.json({ ok: true, message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Change password failed:', err);
    res.status(500).json({ error: 'Unable to update password.' });
  }
});

const updateSelfProfileSchema = z.object({
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email().or(z.literal('')).optional(),
  photo_url: z.string().trim().max(400).optional(),
  address: z.string().trim().max(300).optional(),
});

publicAndAuthRouter.put('/auth/profile', requireAuth, (req, res) => {
  try {
    const parsed = updateSelfProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile details.' });
      return;
    }
    const { phone, email, photo_url, address } = parsed.data;
    const safePhoto = photo_url !== undefined ? (photo_url.startsWith('/uploads/') || photo_url.startsWith('/src/assets/images/') || photo_url === '' ? photo_url : req.user!.photo_url) : req.user!.photo_url;
    db.prepare('UPDATE users SET phone = COALESCE(?, phone), email = COALESCE(?, email), photo_url = ? WHERE id = ?')
      .run(phone ?? null, email ?? null, safePhoto, req.user!.id);
    if (req.user!.role === 'TEACHER' && req.user!.teacher_id && address !== undefined) {
      db.prepare('UPDATE teachers SET address = ? WHERE id = ?').run(address, req.user!.teacher_id);
    }
    if (req.user!.role === 'STUDENT' && req.user!.student_id && address !== undefined) {
      db.prepare('UPDATE students SET address = ? WHERE id = ?').run(address, req.user!.student_id);
    }
    res.json({ ok: true, photo_url: safePhoto });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

// Secure Upload Endpoint (images & learning materials via validated base64 payload)
const ALLOWED_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

const uploadSchema = z.object({
  filename: z.string().trim().min(1).max(160),
  mimeType: z.string().trim(),
  dataBase64: z.string().min(1),
  purpose: z.enum(['image', 'material']).default('image'),
});

publicAndAuthRouter.post('/upload', requireAuth, (req, res) => {
  try {
    const parsed = uploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid upload request.' });
      return;
    }

    const { filename, mimeType, dataBase64, purpose } = parsed.data;
    if (purpose === 'image' && !mimeType.startsWith('image/')) {
      res.status(400).json({ error: 'Only PNG, JPG, WebP, GIF, or ICO images are allowed.' });
      return;
    }
    if (purpose === 'material' && req.user!.role === 'STUDENT') {
      res.status(403).json({ error: 'Students cannot upload learning materials.' });
      return;
    }
    const ext = ALLOWED_MIME[mimeType];
    if (!ext) {
      res.status(400).json({ error: 'Unsupported file type.' });
      return;
    }

    // Strip optional data URL prefix
    const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const buffer = Buffer.from(cleanB64, 'base64');
    const maxBytes = purpose === 'image' ? 5 * 1024 * 1024 : 8 * 1024 * 1024;
    if (buffer.length === 0 || buffer.length > maxBytes) {
      res.status(400).json({ error: `File size must be under ${purpose === 'image' ? '5 MB' : '8 MB'}.` });
      return;
    }

    const storedName = `${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(UPLOAD_DIR, storedName);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid file destination.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({
      url: `/uploads/${storedName}`,
      originalName: filename.replace(/[^\w.\- ()]/g, '_'),
      size: buffer.length,
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to store uploaded file.' });
  }
});
