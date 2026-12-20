import React from 'react';
import { Printer, X } from 'lucide-react';
import type { ReportCardData, SchoolSettings } from '../../types';
import { formatDate } from '../../api';
import { Avatar, SchoolBrandMark } from './Media';

interface ReportCardPrintProps {
  data: ReportCardData | null;
  settings: SchoolSettings;
  onClose: () => void;
}

export const ReportCardPrint: React.FC<ReportCardPrintProps> = ({ data, settings, onClose }) => {
  if (!data) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-start justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="w-full max-w-3xl bg-white rounded-xl border border-slate-200 shadow-2xl my-6 print-area print:border-0 print:shadow-none print:my-0">
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-200 no-print">
          <span className="text-sm font-medium text-slate-700">Official Student Report Card</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg"
              aria-label="Close report card"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-8 space-y-6">
          {/* School Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b-2 border-slate-900">
            <div>
              <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} size="lg" />
              <p className="text-xs text-slate-600 mt-2">{settings.address}</p>
              <p className="text-xs text-slate-600">
                {[settings.phone, settings.email].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-display font-bold text-lg text-slate-900">Academic Report Card</p>
              <p className="text-sm text-slate-600">{data.exam.name}</p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {data.exam.term} · {formatDate(data.exam.start_date)}
              </p>
            </div>
          </div>

          {/* Student Info */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 rounded-lg p-4 border border-slate-200">
            <div className="flex items-center gap-4">
              <Avatar src={data.student.photo_url} name={data.student.full_name} size="lg" />
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900">{data.student.full_name}</h3>
                <p className="text-xs text-slate-600 font-mono-num mt-0.5">
                  Student ID: {data.student.student_code}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {data.student.class_name || 'Unassigned'}
                  {data.student.section_name ? ` · Section ${data.student.section_name}` : ''}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
              <span className="text-slate-500">Guardian</span>
              <span className="text-slate-800 font-medium">{data.student.parent_name || '—'}</span>
              <span className="text-slate-500">Contact</span>
              <span className="text-slate-800 tabular-nums">{data.student.parent_phone || '—'}</span>
              <span className="text-slate-500">Overall Grade</span>
              <span className="text-slate-900 font-semibold">{data.summary.grade} ({data.summary.percentage}%)</span>
            </div>
          </div>

          {/* Marks Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Subject</th>
                  <th className="text-left font-medium px-4 py-2.5">Code</th>
                  <th className="text-right font-medium px-4 py-2.5">Marks</th>
                  <th className="text-right font-medium px-4 py-2.5">Max</th>
                  <th className="text-right font-medium px-4 py-2.5">Percent</th>
                  <th className="text-center font-medium px-4 py-2.5">Grade</th>
                  <th className="text-left font-medium px-4 py-2.5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.subjects.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No subject marks recorded for this examination yet.
                    </td>
                  </tr>
                ) : (
                  data.subjects.map((sub, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{sub.subject_name}</td>
                      <td className="px-4 py-2.5 text-slate-500 font-mono-num text-xs">{sub.subject_code}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-900">{sub.marks_obtained}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-500">{sub.max_marks}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-900">{sub.percentage}%</td>
                      <td className="px-4 py-2.5 text-center font-semibold text-slate-900">{sub.grade}</td>
                      <td className="px-4 py-2.5 text-slate-600 text-xs">{sub.remarks || sub.remark}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {data.subjects.length > 0 && (
                <tfoot className="bg-slate-50 border-t border-slate-300 font-semibold text-slate-900">
                  <tr>
                    <td colSpan={2} className="px-4 py-3">Total / Overall Result</td>
                    <td className="px-4 py-3 text-right font-mono-num">{data.summary.totalObtained}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{data.summary.totalMax}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{data.summary.percentage}%</td>
                    <td className="px-4 py-3 text-center">{data.summary.grade}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">{data.summary.remark}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-3 gap-8 pt-10 text-center text-xs text-slate-600">
            <div className="border-t border-slate-400 pt-2">Class Teacher</div>
            <div className="border-t border-slate-400 pt-2">Principal / Headmaster</div>
            <div className="border-t border-slate-400 pt-2">Parent / Guardian</div>
          </div>
          <p className="text-[11px] text-slate-400 text-center pt-2">
            Issued by {settings.school_name} · Grading scale: A+ (90–100), A (80–89), B+ (70–79), B (60–69), C (50–59), D (40–49), F (&lt;40)
          </p>
        </div>
      </div>
    </div>
  );
};
