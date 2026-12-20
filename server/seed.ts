import { db, getRoleId } from './db.ts';
import { hashPassword } from './auth.ts';

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function seedSampleSchoolData(adminUserId: number, sampleAccountPassword?: string): {
  seeded: boolean;
  message: string;
  sampleAccountsCreated: Array<{ role: string; username: string; name: string }>;
} {
  const existingClass = db.prepare('SELECT id FROM classes LIMIT 1').get();
  if (existingClass) {
    return { seeded: false, message: 'Sample academic data already exists.', sampleAccountsCreated: [] };
  }

  const sampleAccountsCreated: Array<{ role: string; username: string; name: string }> = [];
  const samplePass = (sampleAccountPassword || '').trim();
  const hasSamplePass = samplePass.length >= 6;
  const teacherRoleId = getRoleId('TEACHER');
  const studentRoleId = getRoleId('STUDENT');

  db.exec('BEGIN TRANSACTION;');
  try {
    // Academic Years
    const yrRes = db.prepare(
      'INSERT INTO academic_years (name, semester, start_date, end_date, is_current) VALUES (?, ?, ?, ?, 1)'
    ).run('2026–2027', 'Semester 1', '2026-09-01', '2027-01-31');
    const yearId = Number(yrRes.lastInsertRowid);
    db.prepare(
      'INSERT INTO academic_years (name, semester, start_date, end_date, is_current) VALUES (?, ?, ?, ?, 0)'
    ).run('2026–2027', 'Semester 2', '2027-02-05', '2027-06-25');

    // Departments
    const deptIds: Record<string, number> = {};
    const depts = [
      ['Sciences', 'SCI', 'Dr. Eleanor Vance', 'Physics, Chemistry, Biology, and Laboratory Studies'],
      ['Mathematics', 'MAT', 'Prof. David Kim', 'Pure Mathematics, Statistics, and Calculus'],
      ['Humanities', 'HUM', 'Ms. Clara Morales', 'English Literature, World History, and Civics'],
      ['Computing', 'CSC', 'Mr. Samuel Osei', 'Computer Science, Algorithms, and Digital Design'],
    ];
    for (const [name, code, head, desc] of depts) {
      const r = db.prepare('INSERT INTO departments (name, code, head_name, description) VALUES (?, ?, ?, ?)').run(name, code, head, desc);
      deptIds[code] = Number(r.lastInsertRowid);
    }

    // Classes & Sections
    const classDefs = [
      ['Grade 9', '9', 'SCI', 'Room 101', 32],
      ['Grade 10', '10', 'SCI', 'Room 201', 34],
      ['Grade 11', '11', 'MAT', 'Room 301', 30],
    ];
    const classIds: number[] = [];
    const sectionIds: Record<string, number> = {};
    for (const [name, grade, deptCode, room, cap] of classDefs) {
      const r = db.prepare('INSERT INTO classes (name, grade_level, department_id, room_number, capacity) VALUES (?, ?, ?, ?, ?)')
        .run(name, grade, deptIds[deptCode], room, cap);
      const cid = Number(r.lastInsertRowid);
      classIds.push(cid);
      for (const secName of ['A', 'B']) {
        const sr = db.prepare('INSERT INTO sections (class_id, name, room_number) VALUES (?, ?, ?)')
          .run(cid, secName, `${room}${secName}`);
        sectionIds[`${cid}-${secName}`] = Number(sr.lastInsertRowid);
      }
    }

    // Subjects
    const subjDefs = [
      ['Mathematics', 'MATH-101', 'MAT', 4, 'Algebra, Geometry, and Problem Solving'],
      ['Physics', 'PHY-101', 'SCI', 4, 'Mechanics, Optics, and Electricity'],
      ['English Literature', 'ENG-101', 'HUM', 3, 'Composition, Rhetoric, and World Fiction'],
      ['Computer Science', 'CS-101', 'CSC', 3, 'Programming Foundations and Data Structures'],
      ['Biology', 'BIO-101', 'SCI', 3, 'Cellular Biology and Genetics'],
      ['World History', 'HIS-101', 'HUM', 3, 'Modern Global History and Governance'],
    ];
    const subjIds: number[] = [];
    for (const [name, code, deptCode, credits, desc] of subjDefs) {
      const r = db.prepare('INSERT INTO subjects (name, code, department_id, credits, description) VALUES (?, ?, ?, ?, ?)')
        .run(name, code, deptIds[deptCode], credits, desc);
      subjIds.push(Number(r.lastInsertRowid));
    }

    // Examinations
    const exam1Res = db.prepare(
      'INSERT INTO examinations (name, academic_year_id, term, start_date, end_date, max_marks, status) VALUES (?, ?, ?, ?, ?, 100, ?)'
    ).run('Midterm Examination 2026', yearId, 'Term 1', isoDaysAgo(25), isoDaysAgo(20), 'Published');
    const exam1Id = Number(exam1Res.lastInsertRowid);
    db.prepare(
      'INSERT INTO examinations (name, academic_year_id, term, start_date, end_date, max_marks, status) VALUES (?, ?, ?, ?, ?, 100, ?)'
    ).run('Final Term Examination 2026', yearId, 'Term 1', '2027-01-12', '2027-01-22', 'Scheduled');

    // Fees
    const feeDefs: Array<[string, number, number, string, string]> = [
      ['Tuition Fee – Term 1', classIds[0], 1850, '2026-10-15', 'Tuition'],
      ['Science Lab Fee', classIds[0], 220, '2026-11-01', 'Laboratory'],
      ['Tuition Fee – Term 1', classIds[1], 1950, '2026-10-15', 'Tuition'],
      ['Library & Digital Access', classIds[1], 150, '2026-11-05', 'Library'],
      ['Tuition Fee – Term 1', classIds[2], 2100, '2026-10-15', 'Tuition'],
    ];
    const feeIds: Array<{ id: number; classId: number; amount: number }> = [];
    for (const [title, cid, amount, due, cat] of feeDefs) {
      const r = db.prepare('INSERT INTO fees (title, class_id, academic_year_id, amount, due_date, category) VALUES (?, ?, ?, ?, ?, ?)')
        .run(title, cid, yearId, amount, due, cat);
      feeIds.push({ id: Number(r.lastInsertRowid), classId: cid, amount });
    }

    // Announcements
    db.prepare('INSERT INTO announcements (title, content, audience, author_id) VALUES (?, ?, ?, ?)').run(
      'Autumn Parent-Teacher Conferences',
      'Conferences will be held next Thursday and Friday from 3:30 PM to 7:00 PM in the Main Auditorium. Please review your student progress reports prior to booking a slot.',
      'all',
      adminUserId
    );
    db.prepare('INSERT INTO announcements (title, content, audience, author_id) VALUES (?, ?, ?, ?)').run(
      'Midterm Grades Publication Complete',
      'All Term 1 midterm examination marks have been audited and published. Students and families may print official report cards directly from the portal.',
      'students',
      adminUserId
    );
    db.prepare('INSERT INTO announcements (title, content, audience, author_id) VALUES (?, ?, ?, ?)').run(
      'Faculty Curriculum Workshop',
      'Department heads will host a grading rubric alignment session on Wednesday at 2:00 PM in Conference Room B.',
      'teachers',
      adminUserId
    );

    // Optional sample teacher and student accounts only if Admin supplied an initial sample password
    if (hasSamplePass) {
      const hashedSample = hashPassword(samplePass);
      const teacherDefs = [
        ['evance', 'Dr. Eleanor Vance', 'e.vance@northbridgeacademy.edu', '+1 (617) 555-0211', 'Female', '78 Oak St, Boston', 'Ph.D. Physics', 'TCH-101', '/src/assets/images/avatar_teacher_1797747439141.jpg', [[0, 1], [1, 1], [1, 4]]],
        ['dkim', 'Prof. David Kim', 'd.kim@northbridgeacademy.edu', '+1 (617) 555-0214', 'Male', '19 River Rd, Cambridge', 'M.Sc. Mathematics', 'TCH-102', '', [[0, 0], [1, 0], [2, 0]]],
        ['cmorales', 'Ms. Clara Morales', 'c.morales@northbridgeacademy.edu', '+1 (617) 555-0219', 'Female', '312 Elm Ave, Brookline', 'M.A. English Literature', 'TCH-103', '', [[0, 2], [1, 2], [2, 5]]],
        ['sosei', 'Mr. Samuel Osei', 's.osei@northbridgeacademy.edu', '+1 (617) 555-0226', 'Male', '45 Harbor Way, Boston', 'M.Eng. Computer Science', 'TCH-104', '', [[0, 3], [2, 3]]],
      ] as const;

      const teacherIds: number[] = [];
      for (const [uname, name, email, phone, gender, addr, qual, code, photo, assignments] of teacherDefs) {
        const uRes = db.prepare(
          'INSERT INTO users (username, password_hash, role_id, full_name, email, phone, photo_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(uname, hashedSample, teacherRoleId, name, email, phone, photo);
        const tRes = db.prepare(
          'INSERT INTO teachers (user_id, employee_code, gender, address, qualification) VALUES (?, ?, ?, ?, ?)'
        ).run(Number(uRes.lastInsertRowid), code, gender, addr, qual);
        const tid = Number(tRes.lastInsertRowid);
        teacherIds.push(tid);
        sampleAccountsCreated.push({ role: 'TEACHER', username: uname, name });
        for (const [cIdx, sIdx] of assignments) {
          db.prepare('INSERT OR IGNORE INTO teacher_assignments (teacher_id, class_id, section_id, subject_id) VALUES (?, ?, ?, ?)')
            .run(tid, classIds[cIdx], sectionIds[`${classIds[cIdx]}-A`], subjIds[sIdx]);
        }
      }

      // Timetable
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
      const slotTimes = [
        ['08:30', '09:30'],
        ['09:45', '10:45'],
        ['11:00', '12:00'],
        ['13:30', '14:30'],
      ];
      const ttEntries: Array<[number, number, number, string, string, string, string]> = [
        [classIds[0], subjIds[0], teacherIds[1], days[0], slotTimes[0][0], slotTimes[0][1], 'Room 101A'],
        [classIds[0], subjIds[1], teacherIds[0], days[0], slotTimes[1][0], slotTimes[1][1], 'Science Lab 1'],
        [classIds[0], subjIds[2], teacherIds[2], days[1], slotTimes[0][0], slotTimes[0][1], 'Room 101A'],
        [classIds[0], subjIds[3], teacherIds[3], days[1], slotTimes[2][0], slotTimes[2][1], 'Computer Lab'],
        [classIds[0], subjIds[1], teacherIds[0], days[2], slotTimes[0][0], slotTimes[0][1], 'Science Lab 1'],
        [classIds[0], subjIds[0], teacherIds[1], days[3], slotTimes[1][0], slotTimes[1][1], 'Room 101A'],
        [classIds[0], subjIds[2], teacherIds[2], days[4], slotTimes[0][0], slotTimes[0][1], 'Room 101A'],
        [classIds[1], subjIds[1], teacherIds[0], days[0], slotTimes[2][0], slotTimes[2][1], 'Science Lab 2'],
        [classIds[1], subjIds[0], teacherIds[1], days[1], slotTimes[1][0], slotTimes[1][1], 'Room 201A'],
        [classIds[1], subjIds[4], teacherIds[0], days[2], slotTimes[2][0], slotTimes[2][1], 'Bio Lab'],
        [classIds[1], subjIds[2], teacherIds[2], days[3], slotTimes[0][0], slotTimes[0][1], 'Room 201A'],
        [classIds[2], subjIds[0], teacherIds[1], days[0], slotTimes[3][0], slotTimes[3][1], 'Room 301A'],
        [classIds[2], subjIds[3], teacherIds[3], days[2], slotTimes[1][0], slotTimes[1][1], 'Computer Lab'],
        [classIds[2], subjIds[5], teacherIds[2], days[4], slotTimes[1][0], slotTimes[1][1], 'Room 301A'],
      ];
      for (const [cid, sid, tid, day, st, et, room] of ttEntries) {
        db.prepare('INSERT INTO timetable (class_id, section_id, subject_id, teacher_id, day_of_week, start_time, end_time, room) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .run(cid, sectionIds[`${cid}-A`], sid, tid, day, st, et, room);
      }

      // Assignments / Homework
      db.prepare(`
        INSERT INTO assignments (title, description, class_id, subject_id, teacher_id, due_date, type)
        VALUES (?, ?, ?, ?, ?, ?, 'homework')
      `).run(
        'Kinematics Problem Set 4',
        'Complete questions 1–12 covering uniform acceleration and velocity-time graphs. Show full derivations.',
        classIds[0], subjIds[1], teacherIds[0], isoDaysAgo(-4)
      );
      db.prepare(`
        INSERT INTO assignments (title, description, class_id, subject_id, teacher_id, due_date, type)
        VALUES (?, ?, ?, ?, ?, ?, 'material')
      `).run(
        'Lab Safety & Measurement Guide',
        'Reference sheet covering SI units, uncertainty calculations, and microscope calibration before Friday lab.',
        classIds[0], subjIds[1], teacherIds[0], isoDaysAgo(-10)
      );
      db.prepare(`
        INSERT INTO assignments (title, description, class_id, subject_id, teacher_id, due_date, type)
        VALUES (?, ?, ?, ?, ?, ?, 'homework')
      `).run(
        'Quadratic Equations Worksheet',
        'Solve sections A and B using factoring and the quadratic formula.',
        classIds[0], subjIds[0], teacherIds[1], isoDaysAgo(-2)
      );
      db.prepare(`
        INSERT INTO assignments (title, description, class_id, subject_id, teacher_id, due_date, type)
        VALUES (?, ?, ?, ?, ?, ?, 'homework')
      `).run(
        'Literary Analysis Essay Draft',
        'Submit a 1,000-word draft examining symbolism in Chapters 1–4.',
        classIds[1], subjIds[2], teacherIds[2], isoDaysAgo(-6)
      );

      // Students + Parents
      const studentDefs = [
        ['amara.b', 'Amara Brooks', 'STU-2026-001', 'Female', '2011-04-12', 0, 'A', 'amara@student.edu', 'Marcus Brooks', '+1 (617) 555-0301', '/src/assets/images/avatar_student_1797747439606.jpg'],
        ['liam.c', 'Liam Carter', 'STU-2026-002', 'Male', '2011-08-23', 0, 'A', 'liam@student.edu', 'Hannah Carter', '+1 (617) 555-0302', ''],
        ['noah.p', 'Noah Patel', 'STU-2026-003', 'Male', '2011-01-30', 0, 'B', 'noah@student.edu', 'Priya Patel', '+1 (617) 555-0303', ''],
        ['maya.l', 'Maya Lin', 'STU-2026-004', 'Female', '2010-11-14', 1, 'A', 'maya@student.edu', 'Wei Lin', '+1 (617) 555-0304', ''],
        ['ethan.h', 'Ethan Hassan', 'STU-2026-005', 'Male', '2010-06-05', 1, 'A', 'ethan@student.edu', 'Omar Hassan', '+1 (617) 555-0305', ''],
        ['sofia.r', 'Sofia Reyes', 'STU-2026-006', 'Female', '2010-03-18', 1, 'B', 'sofia@student.edu', 'Elena Reyes', '+1 (617) 555-0306', ''],
        ['daniel.w', 'Daniel Wright', 'STU-2026-007', 'Male', '2009-09-09', 2, 'A', 'daniel@student.edu', 'Sarah Wright', '+1 (617) 555-0307', ''],
        ['zoe.m', 'Zoe Mensah', 'STU-2026-008', 'Female', '2009-07-21', 2, 'A', 'zoe@student.edu', 'Kwame Mensah', '+1 (617) 555-0308', ''],
      ] as const;

      const today = isoDaysAgo(0);
      studentDefs.forEach(([uname, fullName, code, gender, dob, cIdx, sec, email, parentName, parentPhone, photo], idx) => {
        const cid = classIds[cIdx];
        const sid = sectionIds[`${cid}-${sec}`];
        const pRes = db.prepare('INSERT INTO parents (full_name, phone, email, relation) VALUES (?, ?, ?, ?)')
          .run(parentName, parentPhone, '', 'Parent');
        const uRes = db.prepare(
          'INSERT INTO users (username, password_hash, role_id, full_name, email, phone, photo_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(uname, hashedSample, studentRoleId, fullName, email, parentPhone, photo);
        const sRes = db.prepare(`
          INSERT INTO students (user_id, student_code, gender, dob, class_id, section_id, parent_id, academic_year_id, address)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(Number(uRes.lastInsertRowid), code, gender, dob, cid, sid, Number(pRes.lastInsertRowid), yearId, `${100 + idx * 14} Maple Terrace, Boston`);
        const studentId = Number(sRes.lastInsertRowid);
        sampleAccountsCreated.push({ role: 'STUDENT', username: uname, name: fullName });

        // Attendance last 7 days
        for (let d = 0; d < 7; d++) {
          const dayDate = isoDaysAgo(d);
          let status: 'Present' | 'Absent' | 'Late' = 'Present';
          if (d === 0 && (idx === 2 || idx === 5)) status = 'Absent';
          else if (d === 0 && idx === 4) status = 'Late';
          else if ((idx + d) % 9 === 0) status = 'Late';
          else if ((idx + d) % 13 === 0) status = 'Absent';
          db.prepare(
            'INSERT INTO attendance (student_id, class_id, section_id, date, status, remarks, marked_by) VALUES (?, ?, ?, ?, ?, ?, ?)'
          ).run(studentId, cid, sid, dayDate, status, status === 'Absent' ? 'Parent notified' : status === 'Late' ? 'Arrived 10 mins late' : '', adminUserId);
        }
        // Keep reference to today cleanly
        void today;

        // Marks for published Midterm exam
        const studentSubjs = cIdx === 0 ? [0, 1, 2, 3] : cIdx === 1 ? [0, 1, 2, 4] : [0, 3, 5];
        studentSubjs.forEach((sIdx, k) => {
          const score = Math.min(98, Math.max(58, 76 + ((idx * 5 + k * 7) % 23) - (idx % 3 === 2 ? 9 : 0)));
          db.prepare(
            'INSERT INTO marks (exam_id, student_id, subject_id, marks_obtained, max_marks, remarks, entered_by) VALUES (?, ?, ?, ?, 100, ?, ?)'
          ).run(exam1Id, studentId, subjIds[sIdx], score, score >= 85 ? 'Strong mastery' : 'Steady progress', adminUserId);
        });

        // Payments
        const classFees = feeIds.filter(f => f.classId === cid);
        classFees.forEach((fee, fIdx) => {
          if (idx % 3 === 0 || (fIdx === 0 && idx % 3 === 1)) {
            const paid = idx % 3 === 1 && fIdx === 0 ? Math.round(fee.amount * 0.6) : fee.amount;
            const receipt = `RCP-2026-${String(idx + 1).padStart(3, '0')}-${fee.id}`;
            db.prepare(
              'INSERT INTO payments (fee_id, student_id, amount_paid, payment_date, method, receipt_number, notes, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            ).run(fee.id, studentId, paid, isoDaysAgo(12 - idx), idx % 2 === 0 ? 'Bank Transfer' : 'Card Payment', receipt, paid < fee.amount ? 'Partial installment' : 'Paid in full', adminUserId);
          }
        });
      });
    }

    db.exec('COMMIT;');
    return {
      seeded: true,
      message: hasSamplePass
        ? 'Sample school structure, teachers, students, attendance, marks, and fee records created.'
        : 'Sample academic structure, classes, subjects, exams, fees, and announcements created.',
      sampleAccountsCreated,
    };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
