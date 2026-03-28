import { useState, useMemo } from 'react';
import { fmt } from '../../utils/formatters';
import { avalanchePayoff, snowballPayoff, amortizationSchedule, monthlyPayment } from '../../utils/calculations';
import Tooltip from '../ui/Tooltip';

export default function DebtAnalysis({ data, assumptions }) {
  const [extraPayment, setExtraPayment] = useState(200);
  const [method, setMethod] = useState('avalanche');

  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj) || 0;

  const debts = useMemo(() => {
    return (data.debts || []).map((d) => {
      const balance = getV(d.balance);
      const apr = getV(d.apr);
      const minPmt = getV(d.minPayment) || Math.max(25, Math.round(monthlyPayment(balance, apr, 60)));
      const monthsRemaining = apr > 0 ? Math.ceil(
        -Math.log(1 - (balance * apr / 12) / minPmt) / Math.log(1 + apr / 12)
      ) : balance / minPmt;
      const totalInterest = Math.max(0, minPmt * monthsRemaining - balance);

      return {
        name: getV(d.name) || 'Unknown',
        balance,
        apr,
        minPayment: minPmt,
        monthsRemaining: isFinite(monthsRemaining) ? Math.ceil(monthsRemaining) : 999,
        totalInterest: isFinite(totalInterest) ? totalInterest : 0,
        type: d.type || 'Other',
      };
    });
  }, [data]);

  const totalDebt = debts.reduce((s, d) => s + d.balance, 0);
  const totalMinPayments = debts.reduce((s, d) => s + d.minPayment, 0);

  const avalanche = useMemo(() => avalanchePayoff(debts, extraPayment), [debts, extraPayment]);
  const snowball = useMemo(() => snowballPayoff(debts, extraPayment), [debts, extraPayment]);
  const baseline = useMemo(() => avalanchePayoff(debts, 0), [debts]);

  const selectedMethod = method === 'avalanche' ? avalanche : snowball;
  const interestSaved = baseline.totalInterest - selectedMethod.totalInterest;

  const getRecommendation = (debt) => {
    const recs = [];
    if (debt.apr > 0.20) recs.push({ type: 'critical', text: `PREDATORY RATE: ${fmt.percent(debt.apr)} APR — refinance immediately at credit union or bank` });
    else if (debt.apr > 0.15) recs.push({ type: 'high', text: `HIGH RATE: ${fmt.percent(debt.apr)} APR — priority payoff target` });
    else if (debt.apr > 0.10) recs.push({ type: 'medium', text: `ELEVATED RATE: Consider balance transfer to 0% promotional card` });

    if (debt.name.toLowerCase().includes('student')) {
      recs.push({ type: 'info', text: 'Evaluate PSLF, IBR, or PAYE options before aggressive payoff' });
    }
    if (debt.name.toLowerCase().includes('mortgage')) {
      recs.push({ type: 'info', text: 'Mortgage interest may be tax-deductible; low priority if rate < 4%' });
    }
    if (debt.apr < 0.05 && !debt.name.toLowerCase().includes('credit')) {
      recs.push({ type: 'low', text: 'Low rate — consider investing surplus rather than prepaying' });
    }
    return recs;
  };

  const aprColor = (apr) => {
    if (apr > 0.20) return 'text-red-400 font-bold';
    if (apr > 0.15) return 'text-red-400';
    if (apr > 0.10) return 'text-yellow-400';
    return 'text-green-400';
  };

  return (
    <div>
      <h3 className="font-serif text-xl font-bold text-gold mb-4">Debt Analysis</h3>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <div className="card text-center">
          <div className="text-xs text-slate-400 mb-1">Total Debt</div>
          <div className="text-2xl font-bold text-red-400">{fmt.currency(totalDebt)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-slate-400 mb-1">Min. Monthly Payments</div>
          <div className="text-2xl font-bold text-white">{fmt.currency(totalMinPayments)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-slate-400 mb-1">Months to Debt-Free</div>
          <div className="text-2xl font-bold text-yellow-400">{fmt.months(selectedMethod.months)}</div>
          <div className="text-xs text-slate-500">{method} + {fmt.currency(extraPayment)}/mo extra</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-slate-400 mb-1">Interest Saved vs. Min Only</div>
          <div className="text-2xl font-bold text-green-400">{fmt.currency(interestSaved)}</div>
        </div>
      </div>

      {/* Debt Inventory */}
      <div className="card mb-4">
        <div className="card-header">Debt Inventory</div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Debt</th>
                <th className="text-right">Balance</th>
                <th className="text-right">
                  APR <Tooltip text="Higher APR = more interest accruing daily" />
                </th>
                <th className="text-right">Min. Payment</th>
                <th className="text-right">Months Left</th>
                <th className="text-right">Total Interest</th>
                <th>Recommendation</th>
              </tr>
            </thead>
            <tbody>
              {debts.map((d, i) => {
                const recs = getRecommendation(d);
                return (
                  <tr key={i}>
                    <td className="font-semibold">{d.name}</td>
                    <td className="text-right">{fmt.currency(d.balance)}</td>
                    <td className={`text-right ${aprColor(d.apr)}`}>{fmt.percent(d.apr)}</td>
                    <td className="text-right">{fmt.currency(d.minPayment)}</td>
                    <td className="text-right">{d.monthsRemaining < 999 ? fmt.months(d.monthsRemaining) : '∞'}</td>
                    <td className="text-right text-red-400">{fmt.currency(d.totalInterest)}</td>
                    <td>
                      {recs.map((r, j) => (
                        <div key={j} className={`text-xs mb-0.5 ${
                          r.type === 'critical' ? 'text-red-400' :
                          r.type === 'high' ? 'text-orange-400' :
                          r.type === 'medium' ? 'text-yellow-400' :
                          'text-slate-400'
                        }`}>{r.text}</div>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payoff Strategy Comparison */}
      <div className="card mb-4">
        <div className="card-header">Payoff Strategy Comparison</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Extra Monthly Payment</label>
            <div className="flex items-center gap-1">
              <span className="text-slate-400">$</span>
              <input
                type="number"
                value={extraPayment}
                onChange={(e) => setExtraPayment(parseFloat(e.target.value) || 0)}
                className="w-32"
                min={0}
                step={50}
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Active Strategy</label>
            <div className="flex gap-2">
              <button
                onClick={() => setMethod('avalanche')}
                className={`px-3 py-1 rounded text-sm font-semibold ${method === 'avalanche' ? 'bg-gold text-navy' : 'btn-secondary'}`}
              >
                Avalanche
              </button>
              <button
                onClick={() => setMethod('snowball')}
                className={`px-3 py-1 rounded text-sm font-semibold ${method === 'snowball' ? 'bg-gold text-navy' : 'btn-secondary'}`}
              >
                Snowball
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { label: 'Minimum Payments Only', data: baseline, note: 'No extra payment' },
            { label: 'Avalanche (Highest APR First)', data: avalanche, note: 'Mathematically optimal — saves most interest' },
            { label: 'Snowball (Lowest Balance First)', data: snowball, note: 'Psychologically motivating — quick wins' },
          ].map((s, i) => (
            <div key={i} className={`p-3 rounded border ${i === 0 ? 'border-[#2d4070]' : i === 1 && method === 'avalanche' ? 'border-gold bg-[#1e3360]' : i === 2 && method === 'snowball' ? 'border-gold bg-[#1e3360]' : 'border-[#2d4070]'}`}>
              <div className="font-semibold text-sm mb-2">{s.label}</div>
              <div className="text-xs text-slate-500 mb-2">{s.note}</div>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Months to free:</span>
                  <span className="font-semibold">{fmt.months(s.data.months)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total interest:</span>
                  <span className="text-red-400 font-semibold">{fmt.currency(s.data.totalInterest)}</span>
                </div>
                {i > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Interest saved:</span>
                    <span className="text-green-400 font-semibold">
                      {fmt.currency(baseline.totalInterest - s.data.totalInterest)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Freed Cash Flow */}
      <div className="card">
        <div className="card-header">Post-Payoff Cash Flow Opportunity</div>
        <p className="text-sm text-slate-300 mb-2">
          When all non-mortgage debts are paid off, the freed monthly cash flow can be redirected:
        </p>
        <div className="space-y-1 text-sm">
          {debts.filter((d) => !d.name.toLowerCase().includes('mortgage')).map((d, i) => (
            <div key={i} className="flex justify-between p-1.5 bg-[#0f1724] rounded">
              <span className="text-slate-300">When {d.name} is paid off:</span>
              <span className="text-green-400 font-semibold">+{fmt.currency(d.minPayment)}/mo freed</span>
            </div>
          ))}
          <div className="flex justify-between p-1.5 bg-green-950 rounded border border-green-800 font-bold">
            <span>Total non-mortgage payments freed:</span>
            <span className="text-green-400">
              +{fmt.currency(debts.filter((d) => !d.name.toLowerCase().includes('mortgage')).reduce((s, d) => s + d.minPayment, 0))}/mo
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
