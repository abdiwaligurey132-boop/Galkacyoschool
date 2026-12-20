import React from 'react';
import { Printer, X } from 'lucide-react';
import type { ReceiptData, SchoolSettings } from '../../types';
import { formatCurrency, formatDate } from '../../api';
import { SchoolBrandMark } from './Media';

interface ReceiptPrintProps {
  data: ReceiptData | null;
  settings: SchoolSettings;
  onClose: () => void;
}

export const ReceiptPrint: React.FC<ReceiptPrintProps> = ({ data, settings, onClose }) => {
  if (!data) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-start justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-2xl my-8 print-area print:border-0 print:shadow-none print:my-0">
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-200 no-print">
          <span className="text-sm font-medium text-slate-700">Payment Receipt</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg"
              aria-label="Close receipt"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-8 space-y-6">
          <div className="flex items-start justify-between pb-4 border-b border-slate-200">
            <div>
              <SchoolBrandMark logoUrl={settings.logo_url} name={settings.school_name} size="md" />
              <p className="text-xs text-slate-500 mt-1.5">{settings.address}</p>
              <p className="text-xs text-slate-500">{[settings.phone, settings.email].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Official Receipt</p>
              <p className="font-mono-num text-sm font-semibold text-slate-900 mt-0.5">{data.receipt_number}</p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{formatDate(data.payment_date)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">Received From</p>
              <p className="font-semibold text-slate-900 mt-0.5">{data.student_name}</p>
              <p className="text-xs text-slate-600 font-mono-num">
                {[data.student_code, data.class_name].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Payment Method</p>
              <p className="font-medium text-slate-900 mt-0.5">{data.method}</p>
              {data.recorded_by_name && (
                <p className="text-xs text-slate-500 mt-0.5">Recorded by {data.recorded_by_name}</p>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Description</th>
                  <th className="text-right font-medium px-4 py-2.5">Amount Paid</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-4 py-3 text-slate-900">
                    <div className="font-medium">{data.fee_title}</div>
                    <div className="text-xs text-slate-500">
                      {[data.category, data.notes].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900">
                    {formatCurrency(data.amount_paid)}
                  </td>
                </tr>
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200">
                <tr>
                  <td className="px-4 py-3 font-semibold text-slate-900">Total Received</td>
                  <td className="px-4 py-3 text-right font-mono-num text-base font-bold text-slate-900">
                    {formatCurrency(data.amount_paid)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="pt-4 flex items-center justify-between text-xs text-slate-500">
            <span>Status: Confirmed Payment</span>
            <span className="border-t border-slate-300 pt-1 px-6">Authorized Signature</span>
          </div>
        </div>
      </div>
    </div>
  );
};
