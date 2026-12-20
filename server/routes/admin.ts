import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import {
  db,
  DATA_DIR,
  DEFAULT_SIDEBAR_MENU,
  calculateGrade,
  createDatabaseBackupFile,
  getRoleId,
  safeUrl,
} from '../db.ts';
import { hashPassword, requireAuth, requireRole } from '../auth.ts';
import { seedSampleSchoolData } from '../seed.ts';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN'));

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

// ─── DASHBOARD OVERVIEW ─────────────────────────────────────────────────────
adminRouter.get('/overview', (_req, res) => {
  try {
    const today = todayIso();
    const totalStudents = Number((db.prepare('SELECT COUNT(*) AS c FROM students').get() as { c: number }).c);
    const totalTeachers = Number((db.prepare('SELECT COUNT(*) AS c FROM teachers').get() as { c: number }).c);
    const totalClasses = Number((db.prepare('SELECT COUNT(*) AS c FROM classes').get() as { c: number }).c);
    const totalSubjects = Number((db.prepare('SELECT COUNT(*) AS c FROM subjects').get() as { c: number }).c);

    const todayAtt = db.prepare(`
      SELECT status, COUNT(*) AS cnt FROM attendance WHERE date = ? GROUP BY status
    `).all(today) as Array<{ status: string; cnt: number }>;
    const attMap: Record<string, number> = { Present: 0, Absent: 0, Late: 0 };
    for (const r of todayAtt) attMap[r.status] = Number(r.cnt);
    const markedToday = attMap.Present + attMap.Absent + attMap.Late;
    const attendanceRate = markedToday > 0 ? Math.round(((attMap.Present + attMap.Late) / markedToday) * 100) : 0;

    // Absent students today
    const absentToday = db.prepare(`
      SELECT
        a.id, a.student_id, a.date, a.status, a.remarks,
        u.full_name, u.photo_url, st.student_code,
        c.name AS class_name, sec.name AS section_name,
        p.full_name AS parent_name, p.phone AS parent_phone
      FROM attendance a
      JOIN students st ON st.id = a.student_id
      JOIN users u ON u.id = st.user_id
      LEFT JOIN classes c ON c.id = a.class_id
      LEFT JOIN sections sec ON sec.id = a.section_id
      LEFT JOIN parents p ON p.id = st.parent_id
      WHERE a.date = ? AND a.status = 'Absent'
      ORDER BY c.name, u.full_name
    `).all(today);

    // 7-day attendance trend
    const attendanceTrend = db.prepare(`
      SELECT
        date,
        SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late,
        SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent
      FROM attendance
      GROUP BY date
      ORDER BY date DESC
      LIMIT 7
    `).all().reverse();

    // Financial totals
    const expectedRow = db.prepare(`
      SELECT COALESCE(SUM(f.amount), 0) AS total_expected
      FROM fees f
      JOIN students s ON s.class_id = f.class_id
    `).get() as { total_expected: number };
    const collectedRow = db.prepare(`
      SELECT COALESCE(SUM(amount_paid), 0) AS total_collected FROM payments
    `).get() as { total_collected: number };
    const totalExpected = Number(expectedRow.total_expected || 0);
    const totalCollected = Number(collectedRow.total_collected || 0);
    const outstandingBalance = Math.max(0, totalExpected - totalCollected);

    // Fees by category chart
    const feeByCategory = db.prepare(`
      SELECT f.category, COALESCE(SUM(p.amount_paid), 0) AS collected
      FROM fees f
      LEFT JOIN payments p ON p.fee_id = f.id
      GROUP BY f.category
    `).all();

    // Recent announcements
    const announcements = db.prepare(`
      SELECT a.*, u.full_name AS author_name, c.name AS class_name
      FROM announcements a
      LEFT JOIN users u ON u.id = a.author_id
      LEFT JOIN classes c ON c.id = a.class_id
      ORDER BY a.created_at DESC
      LIMIT 5
    `).all();

    // Class enrollment distribution
    const classDistribution = db.prepare(`
      SELECT c.name, COUNT(s.id) AS students
      FROM classes c
      LEFT JOIN students s ON s.class_id = c.id
      GROUP BY c.id
      ORDER BY c.grade_level, c.name
    `).all();

    res.json({
      stats: {
        totalStudents,
        totalTeachers,
        totalClasses,
        totalSubjects,
        attendanceRate,
        presentToday: attMap.Present,
        absentCountToday: attMap.Absent,
        lateToday: attMap.Late,
        totalExpected,
        totalCollected,
        outstandingBalance,
      },
      absentToday,
      attendanceTrend,
      feeByCategory,
      classDistribution,
      announcements,
      today,
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Unable to load dashboard overview.' });
  }
});

// ─── SCHOOL SETTINGS & BRANDING ─────────────────────────────────────────────
const sidebarItemSchema = z.object({
  key: z.string().min(1).max(40),
  label: z.string().trim().min(1).max(40),
  visible: z.boolean(),
  order: z.number().int().min(0).max(50),
});

const settingsSchema = z.object({
  school_name: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(200).default(''),
  logo_url: z.string().trim().max(400).default(''),
  favicon_url: z.string().trim().max(400).default(''),
  dashboard_bg_url: z.string().trim().max(400).default(''),
  hero_image_url: z.string().trim().max(400).default(''),
  library_image_url: z.string().trim().max(400).default(''),
  science_image_url: z.string().trim().max(400).default(''),
  primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1d4ed8'),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#0f2942'),
  sidebar_theme: z.enum(['navy', 'slate', 'midnight', 'light']).default('navy'),
  address: z.string().trim().max(300).default(''),
  email: z.string().trim().max(120).default(''),
  phone: z.string().trim().max(60).default(''),
  website: z.string().trim().max(200).default(''),
  sidebar_menu: z.array(sidebarItemSchema).optional(),
});

adminRouter.put('/settings', (req, res) => {
  try {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid school settings.' });
      return;
    }
    const d = parsed.data;
    const menuJson = JSON.stringify(d.sidebar_menu && d.sidebar_menu.length > 0 ? d.sidebar_menu : DEFAULT_SIDEBAR_MENU);
    db.prepare(`
      UPDATE school_settings SET
        school_name = ?, tagline = ?, logo_url = ?, favicon_url = ?,
        dashboard_bg_url = ?, hero_image_url = ?, library_image_url = ?, science_image_url = ?,
        primary_color = ?, accent_color = ?, sidebar_theme = ?,
        address = ?, email = ?, phone = ?, website = ?, sidebar_menu_json = ?,
        updated_at = datetime('now')
      WHERE id = 1
    `).run(
      d.school_name, d.tagline, safeUrl(d.logo_url), safeUrl(d.favicon_url),
      safeUrl(d.dashboard_bg_url), safeUrl(d.hero_image_url), safeUrl(d.library_image_url), safeUrl(d.science_image_url),
      d.primary_color, d.accent_color, d.sidebar_theme,
      d.address, d.email, d.phone, safeUrl(d.website), menuJson
    );
    res.json({ ok: true, settings: { ...d, sidebar_menu: d.sidebar_menu || DEFAULT_SIDEBAR_MENU } });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Unable to save school settings.' });
  }
});

// ─── ACADEMICS (Years, Departments, Classes, Sections, Subjects, Timetable) ──
adminRouter.get('/academics', (_req, res) => {
  try {
    const academic_years = db.prepare('SELECT * FROM academic_years ORDER BY is_current DESC, start_date DESC').all();
    const departments = db.prepare('SELECT * FROM departments ORDER BY name').all();
    const classes = db.prepare(`
      SELECT c.*, d.name AS department_name,
        (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count
      FROM classes c
      LEFT JOIN departments d ON d.id = c.department_id
      ORDER BY c.grade_level, c.name
    `).all();
    const sections = db.prepare(`
      SELECT sec.*, c.name AS class_name
      FROM sections sec
      JOIN classes c ON c.id = sec.class_id
      ORDER BY c.name, sec.name
    `).all();
    const subjects = db.prepare(`
      SELECT sub.*, d.name AS department_name
      FROM subjects sub
      LEFT JOIN departments d ON d.id = sub.department_id
      ORDER BY sub.name
    `).all();
    const timetable = db.prepare(`
      SELECT tt.*, c.name AS class_name, sec.name AS section_name,
        sub.name AS subject_name, sub.code AS subject_code,
        u.full_name AS teacher_name
      FROM timetable tt
      JOIN classes c ON c.id = tt.class_id
      LEFT JOIN sections sec ON sec.id = tt.section_id
      JOIN subjects sub ON sub.id = tt.subject_id
      LEFT JOIN teachers t ON t.id = tt.teacher_id
      LEFT JOIN users u ON u.id = t.user_id
      ORDER BY c.name, tt.day_of_week, tt.start_time
    `).all();
    res.json({ academic_years, departments, classes, sections, subjects, timetable });
  } catch (err) {
    console.error('Get academics error:', err);
    res.status(500).json({ error: 'Unable to load academic structure.' });
  }
});

adminRouter.post('/academic-years', (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(40),
    semester: z.string().trim().min(1).max(40),
    start_date: z.string().min(4),
    end_date: z.string().min(4),
    is_current: z.boolean().default(false),
  });
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message || 'Invalid academic year.' });
  try {
    if (p.data.is_current) db.prepare('UPDATE academic_years SET is_current = 0').run();
    const r = db.prepare('INSERT INTO academic_years (name, semester, start_date, end_date, is_current) VALUES (?, ?, ?, ?, ?)')
      .run(p.data.name, p.data.semester, p.data.start_date, p.data.end_date, p.data.is_current ? 1 : 0);
    return res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Unable to add academic year.' });
  }
});

adminRouter.put('/academic-years/:id/current', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE academic_years SET is_current = 0').run();
  db.prepare('UPDATE academic_years SET is_current = 1 WHERE id = ?').run(id);
  res.json({ ok: true });
});

adminRouter.delete('/academic-years/:id', (req, res) => {
  db.prepare('DELETE FROM academic_years WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/departments', (req, res) => {
  const p = z.object({
    name: z.string().trim().min(2).max(80),
    code: z.string().trim().min(1).max(16),
    head_name: z.string().trim().max(100).default(''),
    description: z.string().trim().max(300).default(''),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid department details.' });
  try {
    const r = db.prepare('INSERT INTO departments (name, code, head_name, description) VALUES (?, ?, ?, ?)')
      .run(p.data.name, p.data.code.toUpperCase(), p.data.head_name, p.data.description);
    return res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    return res.status(409).json({ error: 'A department with that name already exists.' });
  }
});

adminRouter.delete('/departments/:id', (req, res) => {
  db.prepare('DELETE FROM departments WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/classes', (req, res) => {
  const p = z.object({
    name: z.string().trim().min(2).max(80),
    grade_level: z.string().trim().min(1).max(20),
    department_id: z.number().int().nullable().optional(),
    room_number: z.string().trim().max(40).default(''),
    capacity: z.number().int().min(1).max(500).default(35),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid class details.' });
  try {
    const r = db.prepare('INSERT INTO classes (name, grade_level, department_id, room_number, capacity) VALUES (?, ?, ?, ?, ?)')
      .run(p.data.name, p.data.grade_level, p.data.department_id ?? null, p.data.room_number, p.data.capacity);
    return res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    return res.status(409).json({ error: 'A class with that name already exists.' });
  }
});

adminRouter.delete('/classes/:id', (req, res) => {
  db.prepare('DELETE FROM classes WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/sections', (req, res) => {
  const p = z.object({
    class_id: z.number().int(),
    name: z.string().trim().min(1).max(30),
    room_number: z.string().trim().max(40).default(''),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid section details.' });
  try {
    const r = db.prepare('INSERT INTO sections (class_id, name, room_number) VALUES (?, ?, ?)')
      .run(p.data.class_id, p.data.name, p.data.room_number);
    return res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    return res.status(409).json({ error: 'Section already exists for this class.' });
  }
});

adminRouter.delete('/sections/:id', (req, res) => {
  db.prepare('DELETE FROM sections WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/subjects', (req, res) => {
  const p = z.object({
    name: z.string().trim().min(2).max(80),
    code: z.string().trim().min(1).max(20),
    department_id: z.number().int().nullable().optional(),
    credits: z.number().int().min(1).max(12).default(3),
    description: z.string().trim().max(300).default(''),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid subject details.' });
  try {
    const r = db.prepare('INSERT INTO subjects (name, code, department_id, credits, description) VALUES (?, ?, ?, ?, ?)')
      .run(p.data.name, p.data.code.toUpperCase(), p.data.department_id ?? null, p.data.credits, p.data.description);
    return res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    return res.status(409).json({ error: 'A subject with that code already exists.' });
  }
});

adminRouter.delete('/subjects/:id', (req, res) => {
  db.prepare('DELETE FROM subjects WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/timetable', (req, res) => {
  const p = z.object({
    class_id: z.number().int(),
    section_id: z.number().int().nullable().optional(),
    subject_id: z.number().int(),
    teacher_id: z.number().int().nullable().optional(),
    day_of_week: z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
    start_time: z.string().min(4).max(10),
    end_time: z.string().min(4).max(10),
    room: z.string().trim().max(40).default(''),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid timetable entry.' });
  const r = db.prepare(
    'INSERT INTO timetable (class_id, section_id, subject_id, teacher_id, day_of_week, start_time, end_time, room) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(p.data.class_id, p.data.section_id ?? null, p.data.subject_id, p.data.teacher_id ?? null, p.data.day_of_week, p.data.start_time, p.data.end_time, p.data.room);
  return res.status(201).json({ id: Number(r.lastInsertRowid) });
});

adminRouter.delete('/timetable/:id', (req, res) => {
  db.prepare('DELETE FROM timetable WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ─── TEACHERS CRUD ──────────────────────────────────────────────────────────
adminRouter.get('/teachers', (_req, res) => {
  try {
    const teachers = db.prepare(`
      SELECT
        t.id, t.user_id, t.employee_code, t.gender, t.address, t.qualification, t.hire_date,
        u.username, u.full_name, u.email, u.phone, u.photo_url, u.is_active, u.created_at
      FROM teachers t
      JOIN users u ON u.id = t.user_id
      ORDER BY u.full_name
    `).all() as Array<Record<string, unknown>>;

    const assignStmt = db.prepare(`
      SELECT ta.class_id, ta.subject_id, c.name AS class_name, sub.name AS subject_name
      FROM teacher_assignments ta
      JOIN classes c ON c.id = ta.class_id
      JOIN subjects sub ON sub.id = ta.subject_id
      WHERE ta.teacher_id = ?
    `);

    const enriched = teachers.map(t => ({
      ...t,
      assignments: assignStmt.all(Number(t.id)),
    }));
    res.json({ teachers: enriched });
  } catch (err) {
    console.error('Get teachers error:', err);
    res.status(500).json({ error: 'Unable to load teachers.' });
  }
});

const teacherCreateSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().or(z.literal('')).default(''),
  phone: z.string().trim().max(40).default(''),
  gender: z.enum(['Male', 'Female', 'Other']).default('Other'),
  address: z.string().trim().max(300).default(''),
  qualification: z.string().trim().max(120).default(''),
  photo_url: z.string().trim().max(400).default(''),
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(6).max(128),
  class_ids: z.array(z.number().int()).default([]),
  subject_ids: z.array(z.number().int()).default([]),
});

adminRouter.post('/teachers', (req, res) => {
  const p = teacherCreateSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message || 'Invalid teacher fields.' });
  const d = p.data;
  const teacherRoleId = getRoleId('TEACHER');
  const empCode = `TCH-${Math.floor(100 + Math.random() * 900)}-${Date.now().toString().slice(-3)}`;

  db.exec('BEGIN TRANSACTION;');
  try {
    const uRes = db.prepare(`
      INSERT INTO users (username, password_hash, role_id, full_name, email, phone, photo_url, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run(d.username, hashPassword(d.password), teacherRoleId, d.full_name, d.email, d.phone, safeUrl(d.photo_url));
    const userId = Number(uRes.lastInsertRowid);

    const tRes = db.prepare(`
      INSERT INTO teachers (user_id, employee_code, gender, address, qualification)
      VALUES (?, ?, ?, ?, ?)
    `).run(userId, empCode, d.gender, d.address, d.qualification);
    const teacherId = Number(tRes.lastInsertRowid);

    const insAssign = db.prepare('INSERT OR IGNORE INTO teacher_assignments (teacher_id, class_id, subject_id) VALUES (?, ?, ?)');
    for (const cid of d.class_ids) {
      for (const sid of d.subject_ids) {
        insAssign.run(teacherId, cid, sid);
      }
    }
    db.exec('COMMIT;');
    return res.status(201).json({ id: teacherId, employee_code: empCode, username: d.username });
  } catch (err: unknown) {
    db.exec('ROLLBACK;');
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Username already exists. Please choose another.' });
    }
    console.error('Create teacher error:', err);
    return res.status(500).json({ error: 'Unable to register teacher.' });
  }
});

adminRouter.put('/teachers/:id', (req, res) => {
  const teacherId = Number(req.params.id);
  const p = z.object({
    full_name: z.string().trim().min(2).max(120),
    email: z.string().trim().max(120).default(''),
    phone: z.string().trim().max(40).default(''),
    gender: z.enum(['Male', 'Female', 'Other']).default('Other'),
    address: z.string().trim().max(300).default(''),
    qualification: z.string().trim().max(120).default(''),
    photo_url: z.string().trim().max(400).default(''),
    is_active: z.boolean().default(true),
    password: z.string().min(6).max(128).optional().or(z.literal('')),
    class_ids: z.array(z.number().int()).default([]),
    subject_ids: z.array(z.number().int()).default([]),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message || 'Invalid teacher fields.' });

  const teacher = db.prepare('SELECT user_id FROM teachers WHERE id = ?').get(teacherId) as { user_id: number } | undefined;
  if (!teacher) return res.status(404).json({ error: 'Teacher not found.' });

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE users SET full_name = ?, email = ?, phone = ?, photo_url = ?, is_active = ? WHERE id = ?')
      .run(p.data.full_name, p.data.email, p.data.phone, safeUrl(p.data.photo_url), p.data.is_active ? 1 : 0, teacher.user_id);
    if (p.data.password) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(p.data.password), teacher.user_id);
    }
    db.prepare('UPDATE teachers SET gender = ?, address = ?, qualification = ? WHERE id = ?')
      .run(p.data.gender, p.data.address, p.data.qualification, teacherId);

    db.prepare('DELETE FROM teacher_assignments WHERE teacher_id = ?').run(teacherId);
    const insAssign = db.prepare('INSERT OR IGNORE INTO teacher_assignments (teacher_id, class_id, subject_id) VALUES (?, ?, ?)');
    for (const cid of p.data.class_ids) {
      for (const sid of p.data.subject_ids) {
        insAssign.run(teacherId, cid, sid);
      }
    }
    db.exec('COMMIT;');
    return res.json({ ok: true });
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error('Update teacher error:', err);
    return res.status(500).json({ error: 'Unable to update teacher.' });
  }
});

adminRouter.delete('/teachers/:id', (req, res) => {
  const t = db.prepare('SELECT user_id FROM teachers WHERE id = ?').get(Number(req.params.id)) as { user_id: number } | undefined;
  if (!t) return res.status(404).json({ error: 'Teacher not found.' });
  db.prepare('DELETE FROM users WHERE id = ?').run(t.user_id);
  return res.json({ ok: true });
});

// ─── STUDENTS CRUD ──────────────────────────────────────────────────────────
adminRouter.get('/students', (_req, res) => {
  try {
    const students = db.prepare(`
      SELECT
        s.id, s.user_id, s.student_code, s.gender, s.dob, s.class_id, s.section_id,
        s.parent_id, s.academic_year_id, s.enrollment_date, s.address,
        u.username, u.full_name, u.email, u.phone, u.photo_url, u.is_active,
        c.name AS class_name, sec.name AS section_name,
        p.full_name AS parent_name, p.phone AS parent_phone, p.email AS parent_email
      FROM students s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN classes c ON c.id = s.class_id
      LEFT JOIN sections sec ON sec.id = s.section_id
      LEFT JOIN parents p ON p.id = s.parent_id
      ORDER BY u.full_name
    `).all();
    res.json({ students });
  } catch (err) {
    console.error('Get students error:', err);
    res.status(500).json({ error: 'Unable to load students.' });
  }
});

const studentCreateSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  student_code: z.string().trim().min(2).max(40),
  photo_url: z.string().trim().max(400).default(''),
  gender: z.enum(['Male', 'Female', 'Other']).default('Other'),
  dob: z.string().trim().max(20).default(''),
  class_id: z.number().int().nullable(),
  section_id: z.number().int().nullable().optional(),
  parent_name: z.string().trim().min(1).max(120),
  parent_phone: z.string().trim().max(40).default(''),
  parent_email: z.string().trim().max(120).default(''),
  email: z.string().trim().max(120).default(''),
  address: z.string().trim().max(300).default(''),
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(6).max(128),
});

adminRouter.post('/students', (req, res) => {
  const p = studentCreateSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message || 'Invalid student fields.' });
  const d = p.data;
  const studentRoleId = getRoleId('STUDENT');
  const currentYear = db.prepare('SELECT id FROM academic_years WHERE is_current = 1 LIMIT 1').get() as { id: number } | undefined;

  db.exec('BEGIN TRANSACTION;');
  try {
    const pRes = db.prepare('INSERT INTO parents (full_name, phone, email, relation) VALUES (?, ?, ?, ?)')
      .run(d.parent_name, d.parent_phone, d.parent_email, 'Parent');
    const uRes = db.prepare(`
      INSERT INTO users (username, password_hash, role_id, full_name, email, phone, photo_url, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run(d.username, hashPassword(d.password), studentRoleId, d.full_name, d.email, d.parent_phone, safeUrl(d.photo_url));
    const sRes = db.prepare(`
      INSERT INTO students (user_id, student_code, gender, dob, class_id, section_id, parent_id, academic_year_id, address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      Number(uRes.lastInsertRowid), d.student_code.toUpperCase(), d.gender, d.dob,
      d.class_id, d.section_id ?? null, Number(pRes.lastInsertRowid), currentYear?.id ?? null, d.address
    );
    db.exec('COMMIT;');
    return res.status(201).json({ id: Number(sRes.lastInsertRowid), student_code: d.student_code.toUpperCase(), username: d.username });
  } catch (err: unknown) {
    db.exec('ROLLBACK;');
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Username or Student ID already exists.' });
    }
    console.error('Create student error:', err);
    return res.status(500).json({ error: 'Unable to register student.' });
  }
});

adminRouter.put('/students/:id', (req, res) => {
  const studentId = Number(req.params.id);
  const p = z.object({
    full_name: z.string().trim().min(2).max(120),
    student_code: z.string().trim().min(2).max(40),
    photo_url: z.string().trim().max(400).default(''),
    gender: z.enum(['Male', 'Female', 'Other']).default('Other'),
    dob: z.string().trim().max(20).default(''),
    class_id: z.number().int().nullable(),
    section_id: z.number().int().nullable().optional(),
    parent_name: z.string().trim().min(1).max(120),
    parent_phone: z.string().trim().max(40).default(''),
    parent_email: z.string().trim().max(120).default(''),
    email: z.string().trim().max(120).default(''),
    address: z.string().trim().max(300).default(''),
    is_active: z.boolean().default(true),
    password: z.string().min(6).max(128).optional().or(z.literal('')),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message || 'Invalid student fields.' });

  const st = db.prepare('SELECT user_id, parent_id FROM students WHERE id = ?').get(studentId) as { user_id: number; parent_id: number | null } | undefined;
  if (!st) return res.status(404).json({ error: 'Student not found.' });

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE users SET full_name = ?, email = ?, phone = ?, photo_url = ?, is_active = ? WHERE id = ?')
      .run(p.data.full_name, p.data.email, p.data.parent_phone, safeUrl(p.data.photo_url), p.data.is_active ? 1 : 0, st.user_id);
    if (p.data.password) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(p.data.password), st.user_id);
    }
    db.prepare('UPDATE students SET student_code = ?, gender = ?, dob = ?, class_id = ?, section_id = ?, address = ? WHERE id = ?')
      .run(p.data.student_code.toUpperCase(), p.data.gender, p.data.dob, p.data.class_id, p.data.section_id ?? null, p.data.address, studentId);
    if (st.parent_id) {
      db.prepare('UPDATE parents SET full_name = ?, phone = ?, email = ? WHERE id = ?')
        .run(p.data.parent_name, p.data.parent_phone, p.data.parent_email, st.parent_id);
    }
    db.exec('COMMIT;');
    return res.json({ ok: true });
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error(err);
    return res.status(500).json({ error: 'Unable to update student.' });
  }
});

adminRouter.delete('/students/:id', (req, res) => {
  const st = db.prepare('SELECT user_id FROM students WHERE id = ?').get(Number(req.params.id)) as { user_id: number } | undefined;
  if (!st) return res.status(404).json({ error: 'Student not found.' });
  db.prepare('DELETE FROM users WHERE id = ?').run(st.user_id);
  return res.json({ ok: true });
});

// ─── ATTENDANCE (ALL CLASSES, DAILY, MONTHLY, CORRECTION + HISTORY) ─────────
adminRouter.get('/attendance', (req, res) => {
  const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : todayIso();
  const classId = req.query.class_id ? Number(req.query.class_id) : null;
  const month = typeof req.query.month === 'string' ? req.query.month : todayIso().slice(0, 7);

  try {
    const params: Array<string | number> = [date];
    let sql = `
      SELECT
        s.id AS student_id, s.student_code, s.class_id, s.section_id,
        u.full_name, u.photo_url,
        c.name AS class_name, sec.name AS section_name,
        a.id AS attendance_id, COALESCE(a.status, 'Unmarked') AS status,
        COALESCE(a.remarks, '') AS remarks, a.updated_at,
        mu.full_name AS marked_by_name
      FROM students s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN classes c ON c.id = s.class_id
      LEFT JOIN sections sec ON sec.id = s.section_id
      LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
      LEFT JOIN users mu ON mu.id = a.marked_by
    `;
    if (classId) {
      sql += ' WHERE s.class_id = ?';
      params.push(classId);
    }
    sql += ' ORDER BY c.name, u.full_name';
    const records = db.prepare(sql).all(...params);

    // Monthly summary per student
    const monthlyParams: Array<string | number> = [`${month}%`];
    let monthlySql = `
      SELECT
        s.id AS student_id, s.student_code, u.full_name, c.name AS class_name,
        SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) AS present_days,
        SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) AS absent_days,
        SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END) AS late_days,
        COUNT(a.id) AS total_marked
      FROM students s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN classes c ON c.id = s.class_id
      LEFT JOIN attendance a ON a.student_id = s.id AND a.date LIKE ?
    `;
    if (classId) {
      monthlySql += ' WHERE s.class_id = ?';
      monthlyParams.push(classId);
    }
    monthlySql += ' GROUP BY s.id ORDER BY c.name, u.full_name';
    const monthlyReport = db.prepare(monthlySql).all(...monthlyParams);

    const history = db.prepare(`
      SELECT h.*, a.date, u.full_name AS student_name, cu.full_name AS changed_by_name
      FROM attendance_history h
      JOIN attendance a ON a.id = h.attendance_id
      JOIN students s ON s.id = a.student_id
      JOIN users u ON u.id = s.user_id
      LEFT JOIN users cu ON cu.id = h.changed_by
      ORDER BY h.changed_at DESC
      LIMIT 40
    `).all();

    res.json({ date, month, records, monthlyReport, history });
  } catch (err) {
    console.error('Get attendance error:', err);
    res.status(500).json({ error: 'Unable to load attendance.' });
  }
});

adminRouter.post('/attendance', (req, res) => {
  const p = z.object({
    date: z.string().min(8).max(12),
    entries: z.array(z.object({
      student_id: z.number().int(),
      status: z.enum(['Present', 'Absent', 'Late']),
      remarks: z.string().max(200).default(''),
    })).min(1),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid attendance entries.' });

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const entry of p.data.entries) {
      const st = db.prepare('SELECT class_id, section_id FROM students WHERE id = ?').get(entry.student_id) as { class_id: number; section_id: number | null } | undefined;
      if (!st || !st.class_id) continue;
      const existing = db.prepare('SELECT id, status FROM attendance WHERE student_id = ? AND date = ?').get(entry.student_id, p.data.date) as { id: number; status: string } | undefined;
      if (existing) {
        if (existing.status !== entry.status) {
          db.prepare('INSERT INTO attendance_history (attendance_id, previous_status, new_status, remarks, changed_by) VALUES (?, ?, ?, ?, ?)')
            .run(existing.id, existing.status, entry.status, entry.remarks, req.user!.id);
        }
        db.prepare("UPDATE attendance SET status = ?, remarks = ?, marked_by = ?, updated_at = datetime('now') WHERE id = ?")
          .run(entry.status, entry.remarks, req.user!.id, existing.id);
      } else {
        db.prepare('INSERT INTO attendance (student_id, class_id, section_id, date, status, remarks, marked_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(entry.student_id, st.class_id, st.section_id, p.data.date, entry.status, entry.remarks, req.user!.id);
      }
    }
    db.exec('COMMIT;');
    return res.json({ ok: true });
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error('Save attendance error:', err);
    return res.status(500).json({ error: 'Unable to save attendance records.' });
  }
});

// ─── EXAMS, MARKS & REPORT CARDS ────────────────────────────────────────────
adminRouter.get('/exams', (_req, res) => {
  const exams = db.prepare(`
    SELECT e.*, ay.name AS academic_year_name, ay.semester
    FROM examinations e
    LEFT JOIN academic_years ay ON ay.id = e.academic_year_id
    ORDER BY e.start_date DESC
  `).all();
  res.json({ exams });
});

adminRouter.post('/exams', (req, res) => {
  const p = z.object({
    name: z.string().trim().min(2).max(120),
    academic_year_id: z.number().int().nullable().optional(),
    term: z.string().trim().min(1).max(40).default('Term 1'),
    start_date: z.string().min(4),
    end_date: z.string().min(4),
    max_marks: z.number().int().min(10).max(1000).default(100),
    status: z.enum(['Scheduled', 'Active', 'Published']).default('Scheduled'),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid exam details.' });
  const r = db.prepare(
    'INSERT INTO examinations (name, academic_year_id, term, start_date, end_date, max_marks, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(p.data.name, p.data.academic_year_id ?? null, p.data.term, p.data.start_date, p.data.end_date, p.data.max_marks, p.data.status);
  return res.status(201).json({ id: Number(r.lastInsertRowid) });
});

adminRouter.put('/exams/:id/status', (req, res) => {
  const p = z.object({ status: z.enum(['Scheduled', 'Active', 'Published']) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid status.' });
  db.prepare('UPDATE examinations SET status = ? WHERE id = ?').run(p.data.status, Number(req.params.id));
  return res.json({ ok: true });
});

adminRouter.delete('/exams/:id', (req, res) => {
  db.prepare('DELETE FROM examinations WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.get('/marks', (req, res) => {
  const examId = Number(req.query.exam_id);
  const classId = req.query.class_id ? Number(req.query.class_id) : null;
  const subjectId = req.query.subject_id ? Number(req.query.subject_id) : null;
  if (!examId) return res.status(400).json({ error: 'exam_id is required.' });

  const params: Array<number> = [examId];
  let sql = `
    SELECT
      m.id, m.exam_id, m.student_id, m.subject_id, m.marks_obtained, m.max_marks, m.remarks,
      u.full_name AS student_name, s.student_code, c.name AS class_name, sub.name AS subject_name
    FROM marks m
    JOIN students s ON s.id = m.student_id
    JOIN users u ON u.id = s.user_id
    LEFT JOIN classes c ON c.id = s.class_id
    JOIN subjects sub ON sub.id = m.subject_id
    WHERE m.exam_id = ?
  `;
  if (classId) {
    sql += ' AND s.class_id = ?';
    params.push(classId);
  }
  if (subjectId) {
    sql += ' AND m.subject_id = ?';
    params.push(subjectId);
  }
  sql += ' ORDER BY u.full_name, sub.name';
  const rows = db.prepare(sql).all(...params) as Array<{ marks_obtained: number; max_marks: number } & Record<string, unknown>>;
  const enriched = rows.map(r => {
    const pct = r.max_marks > 0 ? Math.round((r.marks_obtained / r.max_marks) * 1000) / 10 : 0;
    return { ...r, percentage: pct, ...calculateGrade(pct) };
  });
  return res.json({ marks: enriched });
});

adminRouter.post('/marks', (req, res) => {
  const p = z.object({
    exam_id: z.number().int(),
    subject_id: z.number().int(),
    entries: z.array(z.object({
      student_id: z.number().int(),
      marks_obtained: z.number().min(0).max(1000),
      max_marks: z.number().min(1).max(1000).default(100),
      remarks: z.string().max(200).default(''),
    })).min(1),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid marks entries.' });

  db.exec('BEGIN TRANSACTION;');
  try {
    const upsert = db.prepare(`
      INSERT INTO marks (exam_id, student_id, subject_id, marks_obtained, max_marks, remarks, entered_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(exam_id, student_id, subject_id) DO UPDATE SET
        marks_obtained = excluded.marks_obtained,
        max_marks = excluded.max_marks,
        remarks = excluded.remarks,
        entered_by = excluded.entered_by,
        updated_at = datetime('now')
    `);
    for (const e of p.data.entries) {
      upsert.run(p.data.exam_id, e.student_id, p.data.subject_id, e.marks_obtained, e.max_marks, e.remarks, req.user!.id);
    }
    db.exec('COMMIT;');
    return res.json({ ok: true });
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error(err);
    return res.status(500).json({ error: 'Unable to save marks.' });
  }
});

// Printable report card for a student & exam
adminRouter.get('/report-card/:studentId/:examId', (req, res) => {
  const studentId = Number(req.params.studentId);
  const examId = Number(req.params.examId);
  const student = db.prepare(`
    SELECT s.*, u.full_name, u.photo_url, u.email, c.name AS class_name, sec.name AS section_name,
      p.full_name AS parent_name, p.phone AS parent_phone
    FROM students s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN sections sec ON sec.id = s.section_id
    LEFT JOIN parents p ON p.id = s.parent_id
    WHERE s.id = ?
  `).get(studentId);
  const exam = db.prepare('SELECT * FROM examinations WHERE id = ?').get(examId);
  if (!student || !exam) return res.status(404).json({ error: 'Student or exam not found.' });

  const subjects = db.prepare(`
    SELECT m.marks_obtained, m.max_marks, m.remarks, sub.name AS subject_name, sub.code AS subject_code
    FROM marks m
    JOIN subjects sub ON sub.id = m.subject_id
    WHERE m.student_id = ? AND m.exam_id = ?
    ORDER BY sub.name
  `).all(studentId, examId) as Array<{ marks_obtained: number; max_marks: number; remarks: string; subject_name: string; subject_code: string }>;

  let totalObtained = 0;
  let totalMax = 0;
  const rows = subjects.map(s => {
    totalObtained += Number(s.marks_obtained);
    totalMax += Number(s.max_marks);
    const pct = s.max_marks > 0 ? Math.round((s.marks_obtained / s.max_marks) * 1000) / 10 : 0;
    return { ...s, percentage: pct, ...calculateGrade(pct) };
  });
  const overallPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
  return res.json({
    student,
    exam,
    subjects: rows,
    summary: { totalObtained, totalMax, percentage: overallPct, ...calculateGrade(overallPct) },
  });
});

// ─── FEES & FINANCIAL MANAGEMENT ────────────────────────────────────────────
adminRouter.get('/fees', (_req, res) => {
  try {
    const fees = db.prepare(`
      SELECT f.*, c.name AS class_name, ay.name AS academic_year_name,
        COALESCE((SELECT SUM(p.amount_paid) FROM payments p WHERE p.fee_id = f.id), 0) AS collected_amount,
        (SELECT COUNT(*) FROM students s WHERE s.class_id = f.class_id) AS student_count
      FROM fees f
      LEFT JOIN classes c ON c.id = f.class_id
      LEFT JOIN academic_years ay ON ay.id = f.academic_year_id
      ORDER BY f.due_date DESC
    `).all();

    const payments = db.prepare(`
      SELECT p.*, f.title AS fee_title, f.category, f.amount AS fee_amount,
        u.full_name AS student_name, s.student_code, c.name AS class_name,
        ru.full_name AS recorded_by_name
      FROM payments p
      JOIN fees f ON f.id = p.fee_id
      JOIN students s ON s.id = p.student_id
      JOIN users u ON u.id = s.user_id
      LEFT JOIN classes c ON c.id = s.class_id
      LEFT JOIN users ru ON ru.id = p.recorded_by
      ORDER BY p.payment_date DESC, p.id DESC
    `).all();

    const studentBalances = db.prepare(`
      SELECT
        s.id AS student_id, s.student_code, u.full_name AS student_name, c.name AS class_name,
        COALESCE((SELECT SUM(f.amount) FROM fees f WHERE f.class_id = s.class_id), 0) AS total_billed,
        COALESCE((SELECT SUM(p.amount_paid) FROM payments p WHERE p.student_id = s.id), 0) AS total_paid
      FROM students s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN classes c ON c.id = s.class_id
      ORDER BY c.name, u.full_name
    `).all() as Array<{ total_billed: number; total_paid: number } & Record<string, unknown>>;

    const balances = studentBalances.map(b => {
      const bal = Math.max(0, Number(b.total_billed) - Number(b.total_paid));
      const status = Number(b.total_billed) === 0 ? 'No Fees' : bal === 0 ? 'Paid' : Number(b.total_paid) > 0 ? 'Partial' : 'Unpaid';
      return { ...b, balance: bal, status };
    });

    res.json({ fees, payments, balances });
  } catch (err) {
    console.error('Get fees error:', err);
    res.status(500).json({ error: 'Unable to load financial data.' });
  }
});

adminRouter.post('/fees', (req, res) => {
  const p = z.object({
    title: z.string().trim().min(2).max(120),
    class_id: z.number().int(),
    amount: z.number().positive().max(100000),
    due_date: z.string().min(4),
    category: z.string().trim().min(2).max(40).default('Tuition'),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid fee structure.' });
  const yr = db.prepare('SELECT id FROM academic_years WHERE is_current = 1 LIMIT 1').get() as { id: number } | undefined;
  const r = db.prepare('INSERT INTO fees (title, class_id, academic_year_id, amount, due_date, category) VALUES (?, ?, ?, ?, ?, ?)')
    .run(p.data.title, p.data.class_id, yr?.id ?? null, p.data.amount, p.data.due_date, p.data.category);
  return res.status(201).json({ id: Number(r.lastInsertRowid) });
});

adminRouter.delete('/fees/:id', (req, res) => {
  db.prepare('DELETE FROM fees WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/payments', (req, res) => {
  const p = z.object({
    fee_id: z.number().int(),
    student_id: z.number().int(),
    amount_paid: z.number().positive().max(100000),
    payment_date: z.string().min(4).default(todayIso()),
    method: z.enum(['Cash', 'Bank Transfer', 'Card Payment', 'Mobile Money', 'Check']).default('Bank Transfer'),
    notes: z.string().trim().max(200).default(''),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid payment details.' });
  const receiptNumber = `RCP-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const r = db.prepare(`
    INSERT INTO payments (fee_id, student_id, amount_paid, payment_date, method, receipt_number, notes, recorded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(p.data.fee_id, p.data.student_id, p.data.amount_paid, p.data.payment_date, p.data.method, receiptNumber, p.data.notes, req.user!.id);
  return res.status(201).json({ id: Number(r.lastInsertRowid), receipt_number: receiptNumber });
});

// ─── ANNOUNCEMENTS ──────────────────────────────────────────────────────────
adminRouter.get('/announcements', (_req, res) => {
  const rows = db.prepare(`
    SELECT a.*, u.full_name AS author_name, c.name AS class_name
    FROM announcements a
    LEFT JOIN users u ON u.id = a.author_id
    LEFT JOIN classes c ON c.id = a.class_id
    ORDER BY a.created_at DESC
  `).all();
  res.json({ announcements: rows });
});

adminRouter.post('/announcements', (req, res) => {
  const p = z.object({
    title: z.string().trim().min(2).max(160),
    content: z.string().trim().min(2).max(2000),
    audience: z.enum(['all', 'teachers', 'students', 'class']).default('all'),
    class_id: z.number().int().nullable().optional(),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid announcement details.' });
  const r = db.prepare('INSERT INTO announcements (title, content, audience, class_id, author_id) VALUES (?, ?, ?, ?, ?)')
    .run(p.data.title, p.data.content, p.data.audience, p.data.audience === 'class' ? (p.data.class_id ?? null) : null, req.user!.id);
  return res.status(201).json({ id: Number(r.lastInsertRowid) });
});

adminRouter.delete('/announcements/:id', (req, res) => {
  db.prepare('DELETE FROM announcements WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ─── BACKUPS, SEED & SECURITY OVERVIEW ──────────────────────────────────────
adminRouter.get('/security-summary', (_req, res) => {
  const roleCounts = db.prepare(`
    SELECT r.name AS role, COUNT(u.id) AS total,
      SUM(CASE WHEN u.is_active = 1 THEN 1 ELSE 0 END) AS active
    FROM roles r
    LEFT JOIN users u ON u.role_id = r.id
    GROUP BY r.id
  `).all();
  const activeSessions = Number((db.prepare("SELECT COUNT(*) AS c FROM sessions WHERE expires_at > datetime('now')").get() as { c: number }).c);
  const tableStats = ['users', 'students', 'teachers', 'classes', 'subjects', 'attendance', 'examinations', 'marks', 'fees', 'payments', 'announcements', 'timetable'].map(tbl => ({
    table: tbl,
    rows: Number((db.prepare(`SELECT COUNT(*) AS c FROM ${tbl}`).get() as { c: number }).c),
  }));
  res.json({ roleCounts, activeSessions, tableStats });
});

adminRouter.post('/seed-sample', (req, res) => {
  try {
    const samplePassword = typeof req.body?.samplePassword === 'string' ? req.body.samplePassword : '';
    const result = seedSampleSchoolData(req.user!.id, samplePassword);
    res.json(result);
  } catch (err) {
    console.error('Seed error:', err);
    res.status(500).json({ error: 'Unable to seed sample data.' });
  }
});

adminRouter.get('/backup/sqlite', async (_req, res) => {
  const tempPath = path.resolve(DATA_DIR, `backup-${Date.now()}.sqlite`);
  try {
    await createDatabaseBackupFile(tempPath);
    const filename = `school-backup-${todayIso()}.sqlite`;
    res.download(tempPath, filename, () => {
      fs.unlink(tempPath, () => undefined);
    });
  } catch (err) {
    console.error('SQLite backup failed:', err);
    res.status(500).json({ error: 'Unable to generate database backup.' });
  }
});

adminRouter.get('/backup/json', (_req, res) => {
  try {
    const payload = {
      exported_at: new Date().toISOString(),
      school_settings: db.prepare('SELECT * FROM school_settings').all(),
      academic_years: db.prepare('SELECT * FROM academic_years').all(),
      departments: db.prepare('SELECT * FROM departments').all(),
      classes: db.prepare('SELECT * FROM classes').all(),
      sections: db.prepare('SELECT * FROM sections').all(),
      subjects: db.prepare('SELECT * FROM subjects').all(),
      teachers: db.prepare('SELECT * FROM teachers').all(),
      teacher_assignments: db.prepare('SELECT * FROM teacher_assignments').all(),
      parents: db.prepare('SELECT * FROM parents').all(),
      students: db.prepare('SELECT * FROM students').all(),
      attendance: db.prepare('SELECT * FROM attendance').all(),
      examinations: db.prepare('SELECT * FROM examinations').all(),
      marks: db.prepare('SELECT * FROM marks').all(),
      assignments: db.prepare('SELECT * FROM assignments').all(),
      fees: db.prepare('SELECT * FROM fees').all(),
      payments: db.prepare('SELECT * FROM payments').all(),
      announcements: db.prepare('SELECT * FROM announcements').all(),
      timetable: db.prepare('SELECT * FROM timetable').all(),
    };
    res.setHeader('Content-Disposition', `attachment; filename="school-backup-${todayIso()}.json"`);
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    console.error('JSON backup failed:', err);
    res.status(500).json({ error: 'Unable to export JSON backup.' });
  }
});
