import { Router } from 'express';
import { db, calculateGrade } from '../db.ts';
import { requireAuth, requireRole } from '../auth.ts';

export const studentRouter = Router();
studentRouter.use(requireAuth, requireRole('STUDENT'));

studentRouter.get('/dashboard', (req, res) => {
  const studentId = req.user!.student_id;
  if (!studentId) return res.status(403).json({ error: 'Student profile not found.' });

  try {
    const profile = db.prepare(`
      SELECT
        s.id, s.student_code, s.gender, s.dob, s.class_id, s.section_id, s.enrollment_date, s.address,
        u.username, u.full_name, u.email, u.phone, u.photo_url,
        c.name AS class_name, c.grade_level, c.room_number AS class_room,
        sec.name AS section_name,
        p.full_name AS parent_name, p.phone AS parent_phone, p.email AS parent_email,
        ay.name AS academic_year_name, ay.semester
      FROM students s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN classes c ON c.id = s.class_id
      LEFT JOIN sections sec ON sec.id = s.section_id
      LEFT JOIN parents p ON p.id = s.parent_id
      LEFT JOIN academic_years ay ON ay.id = s.academic_year_id
      WHERE s.id = ?
    `).get(studentId) as Record<string, unknown> | undefined;

    if (!profile) return res.status(404).json({ error: 'Student record missing.' });
    const classId = profile.class_id ? Number(profile.class_id) : null;

    // Subjects for student's enrolled class (from timetable + teacher_assignments + marks)
    const subjects = classId ? db.prepare(`
      SELECT DISTINCT sub.id, sub.name, sub.code, sub.credits, u.full_name AS teacher_name
      FROM subjects sub
      LEFT JOIN teacher_assignments ta ON ta.subject_id = sub.id AND ta.class_id = ?
      LEFT JOIN teachers t ON t.id = ta.teacher_id
      LEFT JOIN users u ON u.id = t.user_id
      WHERE ta.class_id = ?
         OR EXISTS (SELECT 1 FROM marks m WHERE m.subject_id = sub.id AND m.student_id = ?)
         OR EXISTS (SELECT 1 FROM timetable tt WHERE tt.subject_id = sub.id AND tt.class_id = ?)
      ORDER BY sub.name
    `).all(classId, classId, studentId, classId) : [];

    // Daily attendance for THIS student only
    const attendance = db.prepare(`
      SELECT date, status, remarks, updated_at
      FROM attendance
      WHERE student_id = ?
      ORDER BY date DESC
      LIMIT 60
    `).all(studentId) as Array<{ date: string; status: string; remarks: string }>;

    const attCounts = { Present: 0, Absent: 0, Late: 0 };
    for (const a of attendance) {
      if (a.status === 'Present') attCounts.Present++;
      else if (a.status === 'Absent') attCounts.Absent++;
      else if (a.status === 'Late') attCounts.Late++;
    }
    const totalDays = attendance.length;
    const attendanceRate = totalDays > 0 ? Math.round(((attCounts.Present + attCounts.Late) / totalDays) * 100) : 0;

    // Marks & exams for THIS student only
    const rawMarks = db.prepare(`
      SELECT m.exam_id, e.name AS exam_name, e.term, e.start_date, e.status AS exam_status,
        sub.name AS subject_name, sub.code AS subject_code,
        m.marks_obtained, m.max_marks, m.remarks
      FROM marks m
      JOIN examinations e ON e.id = m.exam_id
      JOIN subjects sub ON sub.id = m.subject_id
      WHERE m.student_id = ?
      ORDER BY e.start_date DESC, sub.name
    `).all(studentId) as Array<{
      exam_id: number; exam_name: string; term: string; start_date: string; exam_status: string;
      subject_name: string; subject_code: string; marks_obtained: number; max_marks: number; remarks: string;
    }>;

    const marks = rawMarks.map(m => {
      const pct = m.max_marks > 0 ? Math.round((m.marks_obtained / m.max_marks) * 1000) / 10 : 0;
      return { ...m, percentage: pct, ...calculateGrade(pct) };
    });

    // Group into exam report cards
    const examMap = new Map<number, {
      exam_id: number; exam_name: string; term: string; start_date: string; status: string;
      subjects: typeof marks; totalObtained: number; totalMax: number; percentage: number; grade: string; remark: string;
    }>();
    for (const m of marks) {
      if (!examMap.has(m.exam_id)) {
        examMap.set(m.exam_id, {
          exam_id: m.exam_id,
          exam_name: m.exam_name,
          term: m.term,
          start_date: m.start_date,
          status: m.exam_status,
          subjects: [],
          totalObtained: 0,
          totalMax: 0,
          percentage: 0,
          grade: '—',
          remark: '',
        });
      }
      const entry = examMap.get(m.exam_id)!;
      entry.subjects.push(m);
      entry.totalObtained += Number(m.marks_obtained);
      entry.totalMax += Number(m.max_marks);
    }
    const reportCards = Array.from(examMap.values()).map(ec => {
      const pct = ec.totalMax > 0 ? Math.round((ec.totalObtained / ec.totalMax) * 1000) / 10 : 0;
      return { ...ec, percentage: pct, ...calculateGrade(pct) };
    });

    const overallAvg = marks.length > 0
      ? Math.round((marks.reduce((acc, m) => acc + m.percentage, 0) / marks.length) * 10) / 10
      : 0;

    // Homework & learning materials for student's class only
    const assignments = classId ? db.prepare(`
      SELECT a.*, sub.name AS subject_name, u.full_name AS teacher_name
      FROM assignments a
      JOIN subjects sub ON sub.id = a.subject_id
      JOIN teachers t ON t.id = a.teacher_id
      JOIN users u ON u.id = t.user_id
      WHERE a.class_id = ?
      ORDER BY a.created_at DESC
    `).all(classId) : [];

    // Timetable for student's class
    const timetable = classId ? db.prepare(`
      SELECT tt.*, sub.name AS subject_name, sub.code AS subject_code, u.full_name AS teacher_name
      FROM timetable tt
      JOIN subjects sub ON sub.id = tt.subject_id
      LEFT JOIN teachers t ON t.id = tt.teacher_id
      LEFT JOIN users u ON u.id = t.user_id
      WHERE tt.class_id = ?
      ORDER BY tt.day_of_week, tt.start_time
    `).all(classId) : [];

    // Fees & payments for THIS student only
    const fees = classId ? db.prepare(`
      SELECT f.*,
        COALESCE((SELECT SUM(p.amount_paid) FROM payments p WHERE p.fee_id = f.id AND p.student_id = ?), 0) AS paid_amount
      FROM fees f
      WHERE f.class_id = ?
      ORDER BY f.due_date DESC
    `).all(studentId, classId) as Array<{ amount: number; paid_amount: number } & Record<string, unknown>> : [];

    const payments = db.prepare(`
      SELECT p.*, f.title AS fee_title, f.category
      FROM payments p
      JOIN fees f ON f.id = p.fee_id
      WHERE p.student_id = ?
      ORDER BY p.payment_date DESC
    `).all(studentId);

    const totalFees = fees.reduce((acc, f) => acc + Number(f.amount), 0);
    const totalPaid = fees.reduce((acc, f) => acc + Number(f.paid_amount), 0);
    const outstandingBalance = Math.max(0, totalFees - totalPaid);

    // Announcements for all, students, or student's class
    const announcements = classId ? db.prepare(`
      SELECT a.*, u.full_name AS author_name, c.name AS class_name
      FROM announcements a
      LEFT JOIN users u ON u.id = a.author_id
      LEFT JOIN classes c ON c.id = a.class_id
      WHERE a.audience IN ('all', 'students') OR (a.audience = 'class' AND a.class_id = ?)
      ORDER BY a.created_at DESC
    `).all(classId) : db.prepare(`
      SELECT a.*, u.full_name AS author_name, c.name AS class_name
      FROM announcements a
      LEFT JOIN users u ON u.id = a.author_id
      LEFT JOIN classes c ON c.id = a.class_id
      WHERE a.audience IN ('all', 'students')
      ORDER BY a.created_at DESC
    `).all();

    return res.json({
      profile,
      subjects,
      attendance,
      attendanceSummary: { ...attCounts, totalDays, rate: attendanceRate },
      marks,
      reportCards,
      overallAverage: overallAvg,
      overallGrade: marks.length > 0 ? calculateGrade(overallAvg).grade : '—',
      assignments,
      timetable,
      fees: fees.map(f => ({
        ...f,
        balance: Math.max(0, Number(f.amount) - Number(f.paid_amount)),
        status: Number(f.paid_amount) >= Number(f.amount) ? 'Paid' : Number(f.paid_amount) > 0 ? 'Partial' : 'Unpaid',
      })),
      payments,
      feeSummary: { totalFees, totalPaid, outstandingBalance },
      announcements,
    });
  } catch (err) {
    console.error('Student dashboard error:', err);
    return res.status(500).json({ error: 'Unable to load student portal.' });
  }
});
