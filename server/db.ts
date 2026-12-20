import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
export const DB_PATH = path.resolve(DATA_DIR, 'school.sqlite');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export const DEFAULT_SIDEBAR_MENU = [
  { key: 'overview', label: 'Overview', visible: true, order: 0 },
  { key: 'academics', label: 'Academics', visible: true, order: 1 },
  { key: 'teachers', label: 'Teachers', visible: true, order: 2 },
  { key: 'students', label: 'Students', visible: true, order: 3 },
  { key: 'attendance', label: 'Attendance', visible: true, order: 4 },
  { key: 'exams', label: 'Exams & Results', visible: true, order: 5 },
  { key: 'fees', label: 'Fees & Finance', visible: true, order: 6 },
  { key: 'announcements', label: 'Announcements', visible: true, order: 7 },
  { key: 'settings', label: 'School Settings', visible: true, order: 8 },
  { key: 'backups', label: 'Backups & Security', visible: true, order: 9 },
];

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      photo_url TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academic_years (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      semester TEXT NOT NULL DEFAULT 'Semester 1',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_current INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL,
      head_name TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      grade_level TEXT NOT NULL,
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      room_number TEXT NOT NULL DEFAULT '',
      capacity INTEGER NOT NULL DEFAULT 35
    );

    CREATE TABLE IF NOT EXISTS sections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      room_number TEXT NOT NULL DEFAULT '',
      UNIQUE(class_id, name)
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      credits INTEGER NOT NULL DEFAULT 3,
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      employee_code TEXT NOT NULL UNIQUE,
      gender TEXT NOT NULL DEFAULT 'Other',
      address TEXT NOT NULL DEFAULT '',
      qualification TEXT NOT NULL DEFAULT '',
      hire_date TEXT NOT NULL DEFAULT (date('now'))
    );

    CREATE TABLE IF NOT EXISTS teacher_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      section_id INTEGER REFERENCES sections(id) ON DELETE SET NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      UNIQUE(teacher_id, class_id, subject_id)
    );

    CREATE TABLE IF NOT EXISTS parents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      relation TEXT NOT NULL DEFAULT 'Guardian'
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      student_code TEXT NOT NULL UNIQUE,
      gender TEXT NOT NULL DEFAULT 'Other',
      dob TEXT NOT NULL DEFAULT '',
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      section_id INTEGER REFERENCES sections(id) ON DELETE SET NULL,
      parent_id INTEGER REFERENCES parents(id) ON DELETE SET NULL,
      academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
      enrollment_date TEXT NOT NULL DEFAULT (date('now')),
      address TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      section_id INTEGER REFERENCES sections(id) ON DELETE SET NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Late')),
      remarks TEXT NOT NULL DEFAULT '',
      marked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, date)
    );

    CREATE TABLE IF NOT EXISTS attendance_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attendance_id INTEGER NOT NULL REFERENCES attendance(id) ON DELETE CASCADE,
      previous_status TEXT NOT NULL,
      new_status TEXT NOT NULL,
      remarks TEXT NOT NULL DEFAULT '',
      changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      changed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS examinations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
      term TEXT NOT NULL DEFAULT 'Term 1',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      max_marks INTEGER NOT NULL DEFAULT 100,
      status TEXT NOT NULL DEFAULT 'Scheduled' CHECK(status IN ('Scheduled', 'Active', 'Published'))
    );

    CREATE TABLE IF NOT EXISTS marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_id INTEGER NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      marks_obtained REAL NOT NULL,
      max_marks REAL NOT NULL DEFAULT 100,
      remarks TEXT NOT NULL DEFAULT '',
      entered_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(exam_id, student_id, subject_id)
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      due_date TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'homework' CHECK(type IN ('homework', 'material')),
      attachment_name TEXT NOT NULL DEFAULT '',
      attachment_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
      academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
      amount REAL NOT NULL,
      due_date TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Tuition'
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fee_id INTEGER NOT NULL REFERENCES fees(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      amount_paid REAL NOT NULL,
      payment_date TEXT NOT NULL DEFAULT (date('now')),
      method TEXT NOT NULL DEFAULT 'Bank Transfer',
      receipt_number TEXT NOT NULL UNIQUE,
      notes TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT 'all' CHECK(audience IN ('all', 'teachers', 'students', 'class')),
      class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS timetable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      section_id INTEGER REFERENCES sections(id) ON DELETE SET NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
      day_of_week TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      room TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS school_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      school_name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      logo_url TEXT NOT NULL DEFAULT '',
      favicon_url TEXT NOT NULL DEFAULT '',
      dashboard_bg_url TEXT NOT NULL DEFAULT '',
      hero_image_url TEXT NOT NULL DEFAULT '',
      library_image_url TEXT NOT NULL DEFAULT '',
      science_image_url TEXT NOT NULL DEFAULT '',
      primary_color TEXT NOT NULL DEFAULT '#1d4ed8',
      accent_color TEXT NOT NULL DEFAULT '#0f2942',
      sidebar_theme TEXT NOT NULL DEFAULT 'navy',
      address TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      sidebar_menu_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
    CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
    CREATE INDEX IF NOT EXISTS idx_marks_exam_student ON marks(exam_id, student_id);
    CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_timetable_class ON timetable(class_id);
  `);

  const insertRole = db.prepare('INSERT OR IGNORE INTO roles (name, description) VALUES (?, ?)');
  insertRole.run('ADMIN', 'Full system administration and configuration');
  insertRole.run('TEACHER', 'Assigned classes, attendance, marks, and learning materials');
  insertRole.run('STUDENT', 'Personal academic records, timetable, and fees');

  const existingSettings = db.prepare('SELECT id FROM school_settings WHERE id = 1').get();
  if (!existingSettings) {
    db.prepare(`
      INSERT INTO school_settings (
        id, school_name, tagline, logo_url, favicon_url,
        dashboard_bg_url, hero_image_url, library_image_url, science_image_url,
        primary_color, accent_color, sidebar_theme,
        address, email, phone, website, sidebar_menu_json
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Northbridge Academy',
      'Scholarship, Character, and Purposeful Inquiry',
      '',
      '',
      '/src/assets/images/campus_hero_1797747438374.jpg',
      '/src/assets/images/campus_hero_1797747438374.jpg',
      '/src/assets/images/library_interior_1797747437690.jpg',
      '/src/assets/images/science_lab_1797747438030.jpg',
      '#1d4ed8',
      '#0f2942',
      'navy',
      '420 Beacon Avenue, Academic District, Boston, MA 02115',
      'admissions@northbridgeacademy.edu',
      '+1 (617) 555-0194',
      'https://northbridgeacademy.edu',
      JSON.stringify(DEFAULT_SIDEBAR_MENU)
    );
  }
}

export async function createDatabaseBackupFile(destPath: string): Promise<void> {
  await sqliteBackup(db, destPath);
}

export function getRoleId(roleName: 'ADMIN' | 'TEACHER' | 'STUDENT'): number {
  const row = db.prepare('SELECT id FROM roles WHERE name = ?').get(roleName) as { id: number } | undefined;
  if (!row) {
    throw new Error(`Role ${roleName} not found`);
  }
  return row.id;
}

export function calculateGrade(percentage: number): { grade: string; remark: string } {
  if (percentage >= 90) return { grade: 'A+', remark: 'Outstanding' };
  if (percentage >= 80) return { grade: 'A', remark: 'Excellent' };
  if (percentage >= 70) return { grade: 'B+', remark: 'Very Good' };
  if (percentage >= 60) return { grade: 'B', remark: 'Good' };
  if (percentage >= 50) return { grade: 'C', remark: 'Satisfactory' };
  if (percentage >= 40) return { grade: 'D', remark: 'Pass' };
  return { grade: 'F', remark: 'Needs Support' };
}

export function safeUrl(value: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/images/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}
