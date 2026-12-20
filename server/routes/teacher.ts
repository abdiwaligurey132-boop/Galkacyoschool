import { Router } from 'express';
import { z } from 'zod';
import { db, calculateGrade, safeUrl } from '../db.ts';
import { requireAuth, requireRole, teacherHasClass, teacherHasClassSubject } from '../auth.ts';

export const teacherRouter = Router();
teacherRouter.use(requireAuth, requireRole('TEACHER'));

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

teacherRouter.get('/overview', (req, res) => {
  const teacherId = req.user!.teacher_id;
  if (!teacherId) return res.status(403).json({ error: 'Teacher profile not found.' });

  try {
    const profile = db.prepare(`
      SELECT t.*, u.username, u.full_name, u.email, u.phone, u.photo_url
      FROM teachers t
      JOIN users u ON u.id = t.user_id
      WHERE t.id = ?
    `).get(teacherId);

    const assignments = db.prepare(`
      SELECT ta.id, ta.class_id, ta.section_id, ta.subject_id,
        c.name AS class_name, c.grade_level, c.room_number,
        sub.name AS subject_name, sub.code AS subject_code,
        (SELECT COUNT(*) FROM students s WHERE s.class_id = ta.class_id) AS student_count
      FROM teacher_assignments ta
      JOIN classes c ON c.id = ta.class_id
      JOIN subjects sub ON sub.id = ta.subject_id
      WHERE ta.teacher_id = ?
      ORDER BY c.name, sub.name
    `).all(teacherId);

    const classes = db.prepare(`
      SELECT DISTINCT c.id, c.name, c.grade_level, c.room_number,
        (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count
      FROM teacher_assignments ta
      JOIN classes c ON c.id = ta.class_id
      WHERE ta.teacher_id = ?
      ORDER BY c.name
    `).all(teacherId) as Array<{ id: number; name: string; student_count: number }>;

    const subjects = db.prepare(`
      SELECT DISTINCT sub.id, sub.name, sub.code
      FROM teacher_assignments ta
      JOIN subjects sub ON sub.id = ta.subject_id
      WHERE ta.teacher_id = ?
      ORDER BY sub.name
    `).all(teacherId);

    const totalStudents = classes.reduce((acc, c) => acc + Number(c.student_count || 0), 0);

    const timetable = db.prepare(`
      SELECT tt.*, c.name AS class_name, sub.name AS subject_name
      FROM timetable tt
      JOIN classes c ON c.id = tt.class_id
      JOIN subjects sub ON sub.id = tt.subject_id
      WHERE tt.teacher_id = ?
      ORDER BY tt.day_of_week, tt.start_time
    `).all(teacherId);

    const classIds = classes.map(c => c.id);
    let announcements: unknown[] = [];
    if (classIds.length > 0) {
      const ph = classIds.map(() => '?').join(',');
      announcements = db.prepare(`
        SELECT a.*, u.full_name AS author_name, c.name AS class_name
        FROM announcements a
        LEFT JOIN users u ON u.id = a.author_id
        LEFT JOIN classes c ON c.id = a.class_id
        WHERE a.audience IN ('all', 'teachers') OR (a.audience = 'class' AND a.class_id IN (${ph}))
        ORDER BY a.created_at DESC
        LIMIT 10
      `).all(...classIds);
    } else {
      announcements = db.prepare(`
        SELECT a.*, u.full_name AS author_name, c.name AS class_name
        FROM announcements a
        LEFT JOIN users u ON u.id = a.author_id
        LEFT JOIN classes c ON c.id = a.class_id
        WHERE a.audience IN ('all', 'teachers')
        ORDER BY a.created_at DESC
        LIMIT 10
      `).all();
    }

    const homeworkCount = Number(
      (db.prepare('SELECT COUNT(*) AS c FROM assignments WHERE teacher_id = ?').get(teacherId) as { c: number }).c
    );

    const classPerformance = db.prepare(`
      SELECT c.name AS class_name, sub.name AS subject_name,
        ROUND(AVG((m.marks_obtained / m.max_marks) * 100), 1) AS avg_percentage
      FROM marks m
      JOIN students s ON s.id = m.student_id
      JOIN classes c ON c.id = s.class_id
      JOIN subjects sub ON sub.id = m.subject_id
      JOIN teacher_assignments ta ON ta.class_id = s.class_id AND ta.subject_id = m.subject_id
      WHERE ta.teacher_id = ?
      GROUP BY c.id, sub.id
    `).all(teacherId);

    const exams = db.prepare('SELECT * FROM examinations ORDER BY start_date DESC').all();

    return res.json({
      profile,
      assignments,
      classes,
      subjects,
      totalStudents,
      homeworkCount,
      timetable,
      announcements,
      classPerformance,
      exams,
    });
  } catch (err) {
    console.error('Teacher overview error:', err);
    return res.status(500).json({ error: 'Unable to load teacher dashboard.' });
  }
});

// View students strictly in assigned class
teacherRouter.get('/classes/:classId/students', (req, res) => {
  const teacherId = req.user!.teacher_id!;
  const classId = Number(req.params.classId);
  if (!teacherHasClass(teacherId, classId)) {
    return res.status(403).json({ error: 'You are not assigned to this class.' });
  }
  const students = db.prepare(`
    SELECT s.id, s.student_code, s.gender, s.dob, s.class_id, s.section_id,
      u.full_name, u.email, u.photo_url, sec.name AS section_name,
      p.full_name AS parent_name, p.phone AS parent_phone
    FROM students s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN sections sec ON sec.id = s.section_id
    LEFT JOIN parents p ON p.id = s.parent_id
    WHERE s.class_id = ?
    ORDER BY u.full_name
  `).all(classId);
  return res.json({ students });
});

// Get & mark attendance for assigned class only
teacherRouter.get('/attendance', (req, res) => {
  const teacherId = req.user!.teacher_id!;
  const classId = Number(req.query.class_id);
  const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : todayIso();
  if (!classId || !teacherHasClass(teacherId, classId)) {
    return res.status(403).json({ error: 'You are not assigned to this class.' });
  }
  const records = db.prepare(`
    SELECT s.id AS student_id, s.student_code, u.full_name, u.photo_url, sec.name AS section_name,
      COALESCE(a.status, 'Unmarked') AS status, COALESCE(a.remarks, '') AS remarks, a.updated_at
    FROM students s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN sections sec ON sec.id = s.section_id
    LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
    WHERE s.class_id = ?
    ORDER BY u.full_name
  `).all(date, classId);
  return res.json({ date, classId, records });
});

teacherRouter.post('/attendance', (req, res) => {
  const teacherId = req.user!.teacher_id!;
  const p = z.object({
    class_id: z.number().int(),
    date: z.string().min(8).max(12),
    entries: z.array(z.object({
      student_id: z.number().int(),
      status: z.enum(['Present', 'Absent', 'Late']),
      remarks: z.string().max(200).default(''),
    })).min(1),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid attendance records.' });
  if (!teacherHasClass(teacherId, p.data.class_id)) {
    return res.status(403).json({ error: 'You are not assigned to this class.' });
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const entry of p.data.entries) {
      const st = db.prepare('SELECT id, section_id FROM students WHERE id = ? AND class_id = ?').get(entry.student_id, p.data.class_id) as { id: number; section_id: number | null } | undefined;
      if (!st) continue;
      const existing = db.prepare('SELECT id, status FROM attendance WHERE student_id = ? AND date = ?').get(st.id, p.data.date) as { id: number; status: string } | undefined;
      if (existing) {
        if (existing.status !== entry.status) {
          db.prepare('INSERT INTO attendance_history (attendance_id, previous_status, new_status, remarks, changed_by) VALUES (?, ?, ?, ?, ?)')
            .run(existing.id, existing.status, entry.status, entry.remarks, req.user!.id);
        }
        db.prepare("UPDATE attendance SET status = ?, remarks = ?, marked_by = ?, updated_at = datetime('now') WHERE id = ?")
          .run(entry.status, entry.remarks, req.user!.id, existing.id);
      } else {
        db.prepare('INSERT INTO attendance (student_id, class_id, section_id, date, status, remarks, marked_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(st.id, p.data.class_id, st.section_id, p.data.date, entry.status, entry.remarks, req.user!.id);
      }
    }
    db.exec('COMMIT;');
    return res.json({ ok: true });
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error('Teacher attendance save error:', err);
    return res.status(500).json({ error: 'Unable to save attendance.' });
  }
});

// Marks entry scoped strictly to assigned class + subject
teacherRouter.get('/marks', (req, res) => {
  const teacherId = req.user!.teacher_id!;
  const examId = Number(req.query.exam_id);
  const classId = Number(req.query.class_id);
  const subjectId = Number(req.query.subject_id);
  if (!examId || !classId || !subjectId) {
    return res.status(400).json({ error: 'Exam, class, and subject are required.' });
  }
  if (!teacherHasClassSubject(teacherId, classId, subjectId)) {
    return res.status(403).json({ error: 'You are not assigned to teach this subject in the selected class.' });
  }
  const rows = db.prepare(`
    SELECT s.id AS student_id, s.student_code, u.full_name,
      m.marks_obtained, COALESCE(m.max_marks, e.max_marks, 100) AS max_marks, COALESCE(m.remarks, '') AS remarks
    FROM students s
    JOIN users u ON u.id = s.user_id
    CROSS JOIN examinations e ON e.id = ?
    LEFT JOIN marks m ON m.student_id = s.id AND m.exam_id = ? AND m.subject_id = ?
    WHERE s.class_id = ?
    ORDER BY u.full_name
  `).all(examId, examId, subjectId, classId) as Array<{ marks_obtained: number | null; max_marks: number } & Record<string, unknown>>;

  const enriched = rows.map(r => {
    if (r.marks_obtained === null || r.marks_obtained === undefined) {
      return { ...r, percentage: null, grade: '—', remark: 'Not graded' };
    }
    const pct = r.max_marks > 0 ? Math.round((Number(r.marks_obtained) / Number(r.max_marks)) * 1000) / 10 : 0;
    return { ...r, percentage: pct, ...calculateGrade(pct) };
  });
  return res.json({ students: enriched });
});

teacherRouter.post('/marks', (req, res) => {
  const teacherId = req.user!.teacher_id!;
  const p = z.object({
    exam_id: z.number().int(),
    class_id: z.number().int(),
    subject_id: z.number().int(),
    entries: z.array(z.object({
      student_id: z.number().int(),
      marks_obtained: z.number().min(0).max(1000),
      max_marks: z.number().min(1).max(1000).default(100),
      remarks: z.string().max(200).default(''),
    })).min(1),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid marks entries.' });
  if (!teacherHasClassSubject(teacherId, p.data.class_id, p.data.subject_id)) {
    return res.status(403).json({ error: 'You are not assigned to this class and subject.' });
  }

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
      const belongs = db.prepare('SELECT id FROM students WHERE id = ? AND class_id = ?').get(e.student_id, p.data.class_id);
      if (!belongs) continue;
      upsert.run(p.data.exam_id, e.student_id, p.data.subject_id, e.marks_obtained, e.max_marks, e.remarks, req.user!.id);
    }
    db.exec('COMMIT;');
    return res.json({ ok: true });
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error('Teacher marks save error:', err);
    return res.status(500).json({ error: 'Unable to save marks.' });
  }
});

// Homework & learning materials
teacherRouter.get('/assignments', (req, res) => {
  const teacherId = req.user!.teacher_id!;
  const rows = db.prepare(`
    SELECT a.*, c.name AS class_name, sub.name AS subject_name
    FROM assignments a
    JOIN classes c ON c.id = a.class_id
    JOIN subjects sub ON sub.id = a.subject_id
    WHERE a.teacher_id = ?
    ORDER BY a.created_at DESC
  `).all(teacherId);
  return res.json({ assignments: rows });
});

teacherRouter.post('/assignments', (req, res) => {
  const teacherId = req.user!.teacher_id!;
  const p = z.object({
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(2000).default(''),
    class_id: z.number().int(),
    subject_id: z.number().int(),
    due_date: z.string().max(20).default(''),
    type: z.enum(['homework', 'material']).default('homework'),
    attachment_name: z.string().max(200).default(''),
    attachment_url: z.string().max(400).default(''),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid assignment details.' });
  if (!teacherHasClassSubject(teacherId, p.data.class_id, p.data.subject_id)) {
    return res.status(403).json({ error: 'You are not assigned to this class and subject.' });
  }
  const r = db.prepare(`
    INSERT INTO assignments (title, description, class_id, subject_id, teacher_id, due_date, type, attachment_name, attachment_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(p.data.title, p.data.description, p.data.class_id, p.data.subject_id, teacherId, p.data.due_date, p.data.type, p.data.attachment_name, safeUrl(p.data.attachment_url));
  return res.status(201).json({ id: Number(r.lastInsertRowid) });
});

teacherRouter.delete('/assignments/:id', (req, res) => {
  const teacherId = req.user!.teacher_id!;
  db.prepare('DELETE FROM assignments WHERE id = ? AND teacher_id = ?').run(Number(req.params.id), teacherId);
  return res.json({ ok: true });
});

// Class announcements scoped to assigned classes
teacherRouter.post('/announcements', (req, res) => {
  const teacherId = req.user!.teacher_id!;
  const p = z.object({
    title: z.string().trim().min(2).max(160),
    content: z.string().trim().min(2).max(2000),
    class_id: z.number().int(),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid announcement.' });
  if (!teacherHasClass(teacherId, p.data.class_id)) {
    return res.status(403).json({ error: 'You can only send announcements to your assigned classes.' });
  }
  const r = db.prepare('INSERT INTO announcements (title, content, audience, class_id, author_id) VALUES (?, ?, ?, ?, ?)')
    .run(p.data.title, p.data.content, 'class', p.data.class_id, req.user!.id);
  return res.status(201).json({ id: Number(r.lastInsertRowid) });
});
