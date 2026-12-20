import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Printer, Download } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiRequest, exportCsv, formatCurrency, formatDate } from '../../api';
import type { ReceiptData, SchoolSettings } from '../../types';
import { ReceiptPrint } from '../ui/ReceiptPrint';

interface FeeRow {
  id: number;
  title: string;
  class_id: number;
  class_name: string;
  amount: number;
  due_date: string;
  category: string;
  collected_amount: number;
  student_count: number;
}

interface PaymentRow extends ReceiptData {
  id: number;
  fee_id: number;
  student_id: number;
}

interface BalanceRow {
  student_id: number;
  student_code: string;
  student_name: string;
  class_name: string;
  total_billed: number;
  total_paid: number;
  balance: number;
  status: string;
}

interface AdminFeesProps {
  settings: SchoolSettings;
}

export const AdminFees: React.FC<AdminFeesProps> = ({ settings }) => {
  const [tab, setTab] = useState<'balances' | 'payments' | 'structures'>('balances');
  const [fees, setFees] = useState<FeeRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [classes, setClasses] = useState<Array<{ id: number; name: string }>>([]);
  const [students, setStudents] = useState<Array<{ id: number; full_name: string; student_code: string }>>([]);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [error, setError] = useState('');

  const [feeForm, setFeeForm] = useState({ title: '', class_id: '', amount: '', due_date: '', category: 'Tuition' });
  const [payForm, setPayForm] = useState({ fee_id: '', student_id: '', amount_paid: '', method: 'Bank Transfer', payment_date: new Date().toISOString().slice(0, 10), notes: '' });

  const load = async () => {
    try {
      const [f, a, s] = await Promise.all([
        apiRequest<{ fees: FeeRow[]; payments: PaymentRow[]; balances: BalanceRow[] }>('/api/admin/fees'),
        apiRequest<{ classes: Array<{ id: number; name: string }> }>('/api/admin/academics'),
        apiRequest<{ students: Array<{ id: number; full_name: string; student_code: string }> }>('/api/admin/students'),
      ]);
      setFees(f.fees);
      setPayments(f.payments);
      setBalances(f.balances);
      setClasses(a.classes);
      setStudents(s.students);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fees.');
    }
  };

  useEffect(() => { load(); }, []);

  const totalBilled = balances.reduce((acc, b) => acc + Number(b.total_billed), 0);
  const totalPaid = balances.reduce((acc, b) => acc + Number(b.total_paid), 0);
  const totalBalance = Math.max(0, totalBilled - totalPaid);

  const chartData = fees.map(f => ({
    name: f.title.length > 18 ? `${f.title.slice(0, 18)}…` : f.title,
    collected: Number(f.collected_amount),
    expected: Number(f.amount) * Number(f.student_count || 1),
  }));

  const handleAddFee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/admin/fees', {
        method: 'POST',
        body: JSON.stringify({
          ...feeForm,
          class_id: Number(feeForm.class_id),
          amount: Number(feeForm.amount),
        }),
      });
      setFeeForm({ title: '', class_id: '', amount: '', due_date: '', category: 'Tuition' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add fee.');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ receipt_number: string }>('/api/admin/payments', {
        method: 'POST',
        body: JSON.stringify({
          fee_id: Number(payForm.fee_id),
          student_id: Number(payForm.student_id),
          amount_paid: Number(payForm.amount_paid),
          payment_date: payForm.payment_date,
          method: payForm.method,
          notes: payForm.notes,
        }),
      });
      const st = students.find(s => String(s.id) === payForm.student_id);
      const fee = fees.find(f => String(f.id) === payForm.fee_id);
      setReceipt({
        receipt_number: res.receipt_number,
        payment_date: payForm.payment_date,
        amount_paid: Number(payForm.amount_paid),
        method: payForm.method,
        notes: payForm.notes,
        fee_title: fee?.title || 'School Fee',
        category: fee?.category,
        student_name: st?.full_name || 'Student',
        student_code: st?.student_code,
      });
      setPayForm(p => ({ ...p, amount_paid: '', notes: '' }));
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record payment.');
    }
  };

  return (
    <div className="space-y-6">
      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Billed Fees</p>
          <p className="font-display font-bold text-2xl text-slate-900 font-mono-num mt-1">{formatCurrency(totalBilled)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Collected</p>
          <p className="font-display font-bold text-2xl text-emerald-700 font-mono-num mt-1">{formatCurrency(totalPaid)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Outstanding Balance</p>
          <p className="font-display font-bold text-2xl text-red-700 font-mono-num mt-1">{formatCurrency(totalBalance)}</p>
        </div>
      </div>

      {/* Record Payment + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleRecordPayment} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display font-semibold text-base text-slate-900">Register Fee Payment</h2>
          <select required value={payForm.student_id} onChange={e => setPayForm(p => ({ ...p, student_id: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
            <option value="">Select Student</option>
            {students.map(s => <option key={s.id} value={s.id}>{s.full_name} ({s.student_code})</option>)}
          </select>
          <select required value={payForm.fee_id} onChange={e => {
            const fee = fees.find(f => String(f.id) === e.target.value);
            setPayForm(p => ({ ...p, fee_id: e.target.value, amount_paid: fee ? String(fee.amount) : p.amount_paid }));
          }} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
            <option value="">Select Fee Item</option>
            {fees.map(f => <option key={f.id} value={f.id}>{f.title} — {f.class_name} ({formatCurrency(f.amount)})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input required type="number" step="0.01" min={0.01} placeholder="Amount" value={payForm.amount_paid} onChange={e => setPayForm(p => ({ ...p, amount_paid: e.target.value }))} className="px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg" />
            <input required type="date" value={payForm.payment_date} onChange={e => setPayForm(p => ({ ...p, payment_date: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={payForm.method} onChange={e => setPayForm(p => ({ ...p, method: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option>Bank Transfer</option>
              <option>Cash</option>
              <option>Card Payment</option>
              <option>Mobile Money</option>
              <option>Check</option>
            </select>
            <input placeholder="Notes" value={payForm.notes} onChange={e => setPayForm(p => ({ ...p, notes: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <button type="submit" className="w-full py-2.5 text-sm font-medium text-white rounded-lg school-primary-bg">
            Record Payment & Issue Receipt
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display font-semibold text-base text-slate-900 mb-3">Financial Report: Expected vs Collected</h2>
          {chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">Add fee structures to view report chart.</div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip formatter={(val) => formatCurrency(Number(val))} />
                  <Bar dataKey="expected" name="Expected" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="collected" name="Collected" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          {([
            ['balances', 'Student Balances'],
            ['payments', 'Payment Receipts'],
            ['structures', 'Fee Structures'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => exportCsv(
            'financial-report.csv',
            ['Student ID', 'Student', 'Class', 'Billed', 'Paid', 'Balance', 'Status'],
            balances.map(b => [b.student_code, b.student_name, b.class_name, b.total_billed, b.total_paid, b.balance, b.status])
          )}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
        >
          <Download className="w-3.5 h-3.5" /> Export Financial CSV
        </button>
      </div>

      {tab === 'balances' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Student</th>
                <th className="text-left font-medium px-4 py-2.5">Class</th>
                <th className="text-right font-medium px-4 py-2.5">Billed</th>
                <th className="text-right font-medium px-4 py-2.5">Paid</th>
                <th className="text-right font-medium px-4 py-2.5">Balance</th>
                <th className="text-left font-medium px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {balances.map(b => (
                <tr key={b.student_id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900">{b.student_name} <span className="text-xs font-mono-num text-slate-400">· {b.student_code}</span></td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{b.class_name}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num">{formatCurrency(b.total_billed)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-emerald-700">{formatCurrency(b.total_paid)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">{formatCurrency(b.balance)}</td>
                  <td className="px-4 py-2.5 text-xs font-medium">
                    <span className={b.status === 'Paid' ? 'text-emerald-700' : b.status === 'Partial' ? 'text-amber-700' : 'text-red-700'}>
                      {b.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Receipt</th>
                <th className="text-left font-medium px-4 py-2.5">Date</th>
                <th className="text-left font-medium px-4 py-2.5">Student</th>
                <th className="text-left font-medium px-4 py-2.5">Fee Item</th>
                <th className="text-right font-medium px-4 py-2.5">Amount</th>
                <th className="text-right font-medium px-4 py-2.5">Print</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map(p => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono-num text-xs text-slate-700">{p.receipt_number}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600 tabular-nums">{formatDate(p.payment_date)}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{p.student_name}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{p.fee_title} · {p.method}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-emerald-700">{formatCurrency(p.amount_paid)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button type="button" onClick={() => setReceipt(p)} className="inline-flex items-center gap-1 text-xs font-medium school-primary-text hover:underline">
                      <Printer className="w-3.5 h-3.5" /> Receipt
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'structures' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleAddFee} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit">
            <h3 className="font-display font-semibold text-base text-slate-900">Create Fee Structure</h3>
            <input required placeholder="Title (e.g. Tuition Fee – Term 2)" value={feeForm.title} onChange={e => setFeeForm(p => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <select required value={feeForm.class_id} onChange={e => setFeeForm(p => ({ ...p, class_id: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="">Select Class</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input required type="number" step="0.01" min={1} placeholder="Amount" value={feeForm.amount} onChange={e => setFeeForm(p => ({ ...p, amount: e.target.value }))} className="px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg" />
              <input required type="date" value={feeForm.due_date} onChange={e => setFeeForm(p => ({ ...p, due_date: e.target.value }))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <input placeholder="Category (Tuition, Lab, Transport)" value={feeForm.category} onChange={e => setFeeForm(p => ({ ...p, category: e.target.value }))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white rounded-lg school-primary-bg">
              <Plus className="w-4 h-4" /> Add Fee Structure
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {fees.map(f => (
              <div key={f.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-900">{f.title}</p>
                  <p className="text-xs text-slate-500">{f.class_name} · {f.category} · Due {formatDate(f.due_date)}</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-mono-num font-semibold text-slate-900">{formatCurrency(f.amount)}</p>
                    <p className="text-xs text-slate-500 font-mono-num">Collected: {formatCurrency(f.collected_amount)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/fees/${f.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                    aria-label="Delete fee"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ReceiptPrint data={receipt} settings={settings} onClose={() => setReceipt(null)} />
    </div>
  );
};
