import React, { useEffect, useState } from 'react';
import { Plus, FileText, Trash2, Save, Check } from 'lucide-react';
import { apiRequest, formatDate } from '../../api';
import type { ReportCardData, SchoolSettings } from '../../types';
import { ReportCardPrint } from '../ui/ReportCardPrint';

interface ExamRow {
  id: number;
  name: string;
  term: string;
  start_date: string;
  end_date: string;
  max_marks: number;
  status: 'Scheduled' | 'Active' | 'Published';
}

interface StudentRef { id: number; full_name: string; student_code: string; class_id: number | null; class_name: string }
interface MarkRow {
  id: number;
  student_id: number;
  subject_id: number;
  student_name: string;
  student_code: string;
  class_name: string;
  subject_name: string;
  marks_obtained: number;
  max_marks: number;
  percentage: number;
  grade: string;
  remarks: string;
}

interface AdminExamsProps {
  settings: SchoolSettings;
}

export const AdminExams: React.FC<AdminExamsProps> = ({ settings }) => {
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [classes, setClasses] = useState<Array<{ id: number; name: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: number; name: string }>>([]);
  const [students, setStudents] = useState<StudentRef[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [marksRows, setMarksRows] = useState<MarkRow[]>([]);
  const [entryScores, setEntryScores] = useState<Record<number, string>>({});
  const [examForm, setExamForm] = useState({ name: '', term: 'Term 1', start_date: '', end_date: '', max_marks: '100', status: 'Active' });
  const [reportCard, setReportCard] = useState<ReportCardData | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadBase = async () => {
    try {
      const [e, a, s] = await Promise.all([
        apiRequest<{ exams: ExamRow[] }>('/api/admin/exams'),
        apiRequest<{ classes: Array<{ id: number; name: string }>; subjects: Array<{ id: number; name: string }> }>('/api/admin/academics'),
        apiRequest<{ students: StudentRef[] }>('/api/admin/students'),
      ]);
      setExams(e.exams);
      setClasses(a.classes);
      setSubjects(a.subjects);
      setStudents(s.students);
      if (!selectedExamId && e.exams[0]) setSelectedExamId(String(e.exams[0].id));
      if (!selectedClassId && a.classes[0]) setSelectedClassId(String(a.classes[0].id));
      if (!selectedSubjectId && a.subjects[0]) setSelectedSubjectId(String(a.subjects[0].id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load exams.');
    }
  };

  useEffect(() => { loadBase(); }, []);

  const loadMarks = async () => {
    if (!selectedExamId) return;
    const params = new URLSearchParams({ exam_id: selectedExamId });
    if (selectedClassId) params.set('class_id', selectedClassId);
    try {
      const res = await apiRequest<{ marks: MarkRow[] }>(`/api/admin/marks?${params.toString()}`);
      setMarksRows(res.marks);
      const map: Record<number, string> = {};
      for (const m of res.marks) {
        if (String(m.subject_id) === selectedSubjectId) {
          map[m.student_id] = String(m.marks_obtained);
        }
      }
      setEntryScores(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load marks.');
    }
  };

  useEffect(() => { loadMarks(); }, [selectedExamId, selectedClassId, selectedSubjectId]);

  const classStudents = students.filter(s => !selectedClassId || String(s.class_id) === selectedClassId);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ id: number }>('/api/admin/exams', {
        method: 'POST',
        body: JSON.stringify({ ...examForm, max_marks: Number(examForm.max_marks || 100) }),
      });
      setExamForm({ name: '', term: 'Term 1', start_date: '', end_date: '', max_marks: '100', status: 'Active' });
      setSelectedExamId(String(res.id));
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create exam.');
    }
  };

  const handleSaveMarks = async () => {
    if (!selectedExamId || !selectedSubjectId) return;
    setError('');
    setMessage('');
    const maxMarks = exams.find(ex => String(ex.id) === selectedExamId)?.max_marks || 100;
    const entries = classStudents
      .filter(s => entryScores[s.id] !== undefined && entryScores[s.id] !== '')
      .map(s => ({
        student_id: s.id,
        marks_obtained: Number(entryScores[s.id]),
        max_marks: maxMarks,
        remarks: '',
      }));
    if (entries.length === 0) return;
    try {
      await apiRequest('/api/admin/marks', {
        method: 'POST',
        body: JSON.stringify({
          exam_id: Number(selectedExamId),
          subject_id: Number(selectedSubjectId),
          entries,
        }),
      });
      setMessage('Marks saved and percentages / grades recalculated automatically.');
      await loadMarks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save marks.');
    }
  };

  const openReport = async (studentId: number) => {
    if (!selectedExamId) return;
    try {
      const data = await apiRequest<ReportCardData>(`/api/admin/report-card/${studentId}/${selectedExamId}`);
      setReportCard(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report card.');
    }
  };

  return (
    <div className="space-y-6">
      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" /> <span>{message}</span>
        </div>
      )}
      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create Exam */}
        <form onSubmit={handleCreateExam} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit">
          <h2 className="font-display font-semibold text-base text-slate-900">Create Examination</h2>
          <input required placeholder="Exam name (e.g. Final Exam 2027)" value={examForm.name} onChange={e => setExamForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Term" value={examForm.term} onChange={e => setExamForm(p => ({ ...p, term: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input type="number" required min={10} placeholder="Max marks" value={examForm.max_marks} onChange={e => setExamForm(p => ({ ...p, max_marks: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-slate-500">Start</label><input required type="date" value={examForm.start_date} onChange={e => setExamForm(p => ({ ...p, start_date: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg" /></div>
            <div><label className="text-xs text-slate-500">End</label><input required type="date" value={examForm.end_date} onChange={e => setExamForm(p => ({ ...p, end_date: e.target.value }))} className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg" /></div>
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg">
            <Plus className="w-4 h-4" /> Create Exam
          </button>
        </form>

        {/* Exams list */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-display font-semibold text-base text-slate-900">
            Scheduled & Published Examinations
          </div>
          <div className="divide-y divide-slate-100">
            {exams.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No examinations created yet.</div>
            ) : exams.map(ex => (
              <div key={ex.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-slate-900">{ex.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums">{ex.term} · {formatDate(ex.start_date)} – {formatDate(ex.end_date)} · Max {ex.max_marks}</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={ex.status}
                    onChange={async e => {
                      await apiRequest(`/api/admin/exams/${ex.id}/status`, { method: 'PUT', body: JSON.stringify({ status: e.target.value }) });
                      loadBase();
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Active">Active</option>
                    <option value="Published">Published</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/exams/${ex.id}`, { method: 'DELETE' });
                      loadBase();
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                    aria-label="Delete exam"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Marks Entry & Auto Grading */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-semibold text-base text-slate-900">Marks Entry & Report Cards</h2>
          <div className="flex flex-wrap items-center gap-2">
            <select value={selectedExamId} onChange={e => setSelectedExamId(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="">Exam</option>
              {exams.map(ex => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
            </select>
            <select value={selectedClassId} onChange={e => setSelectedClassId(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="">All Classes</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={selectedSubjectId} onChange={e => setSelectedSubjectId(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="">Subject</option>
              {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button type="button" onClick={handleSaveMarks} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg whitespace-nowrap">
              <Save className="w-4 h-4" /> Save Marks
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Student</th>
                <th className="text-left font-medium px-4 py-2.5">ID</th>
                <th className="text-left font-medium px-4 py-2.5">Class</th>
                <th className="text-left font-medium px-4 py-2.5">Marks Obtained</th>
                <th className="text-right font-medium px-4 py-2.5">Report Card</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classStudents.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No students in selected class.</td></tr>
              ) : classStudents.map(st => (
                <tr key={st.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900">{st.full_name}</td>
                  <td className="px-4 py-2.5 font-mono-num text-xs text-slate-600">{st.student_code}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{st.class_name}</td>
                  <td className="px-4 py-2.5">
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      step="0.5"
                      value={entryScores[st.id] ?? ''}
                      onChange={e => setEntryScores(p => ({ ...p, [st.id]: e.target.value }))}
                      placeholder="Score"
                      className="w-28 px-3 py-1.5 text-sm font-mono-num border border-slate-300 rounded-lg"
                    />
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => openReport(st.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      <FileText className="w-3.5 h-3.5" /> View / Print
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recorded Results Ledger */}
      {marksRows.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-slate-200 font-display font-semibold text-base text-slate-900">
            Calculated Results Summary
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Student</th>
                <th className="text-left font-medium px-4 py-2.5">Subject</th>
                <th className="text-right font-medium px-4 py-2.5">Score</th>
                <th className="text-right font-medium px-4 py-2.5">Percentage</th>
                <th className="text-center font-medium px-4 py-2.5">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {marksRows.map(m => (
                <tr key={m.id}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{m.student_name}</td>
                  <td className="px-4 py-2.5 text-slate-600">{m.subject_name}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num">{m.marks_obtained} / {m.max_marks}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num">{m.percentage}%</td>
                  <td className="px-4 py-2.5 text-center font-semibold text-slate-900">{m.grade}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ReportCardPrint data={reportCard} settings={settings} onClose={() => setReportCard(null)} />
    </div>
  );
};
