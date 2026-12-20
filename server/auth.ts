import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  full_name: string;
  email: string;
  phone: string;
  photo_url: string;
  teacher_id: number | null;
  student_id: number | null;
  student_class_id: number | null;
  student_section_id: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionToken?: string;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function constantTimeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
  return token;
}

export function deleteSession(token: string): void {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getAuthUserByToken(token: string): AuthUser | null {
  const row = db.prepare(`
    SELECT
      u.id, u.username, r.name AS role, u.full_name, u.email, u.phone, u.photo_url,
      u.is_active, s.expires_at,
      t.id AS teacher_id,
      st.id AS student_id,
      st.class_id AS student_class_id,
      st.section_id AS student_section_id
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN teachers t ON t.user_id = u.id
    LEFT JOIN students st ON st.user_id = u.id
    WHERE s.token = ?
  `).get(token) as (AuthUser & { is_active: number; expires_at: string }) | undefined;

  if (!row) return null;
  if (!row.is_active) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    deleteSession(token);
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    role: row.role,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    photo_url: row.photo_url,
    teacher_id: row.teacher_id ?? null,
    student_id: row.student_id ?? null,
    student_class_id: row.student_class_id ?? null,
    student_section_id: row.student_section_id ?? null,
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = match[1].trim();
  const user = getAuthUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Access denied for your role.' });
      return;
    }
    next();
  };
}

export function teacherHasClass(teacherId: number, classId: number): boolean {
  const row = db.prepare(
    'SELECT 1 FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? LIMIT 1'
  ).get(teacherId, classId);
  return Boolean(row);
}

export function teacherHasClassSubject(teacherId: number, classId: number, subjectId: number): boolean {
  const row = db.prepare(
    'SELECT 1 FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? AND subject_id = ? LIMIT 1'
  ).get(teacherId, classId, subjectId);
  return Boolean(row);
}
