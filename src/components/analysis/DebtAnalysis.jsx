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

      {/* Debt Classification */}
      <div className="card mt-4">
        <div className="card-header">Debt Classification: Good vs. Bad Debt</div>
        <p className="text-xs text-slate-400 mb-3">
          Not all debt is equal. "Good" debt builds wealth or earns returns; "bad" debt drains wealth through high interest. This framing helps judges understand your prioritization logic.
        </p>
        <div className="space-y-2">
          {debts.map((d, i) => {
            const nameLower = d.name.toLowerCase();
            let category, categoryColor, categoryBg, rationale;
            if (nameLower.includes('mortgage')) {
              category = 'Good';
              categoryColor = 'text-green-400';
              categoryBg = 'bg-green-900';
              rationale = 'Builds equity in an appreciating asset; interest may be tax-deductible; historically low rates.';
            } else if (nameLower.includes('student') || nameLower.includes('education')) {
              category = d.apr > 0.07 ? 'Neutral' : 'Good';
              categoryColor = d.apr > 0.07 ? 'text-yellow-400' : 'text-green-400';
              categoryBg = d.apr > 0.07 ? 'bg-yellow-900' : 'bg-green-900';
              rationale = d.apr > 0.07
                ? 'Investment in future earning potential, but rate is elevated. Evaluate income-driven repayment or refinancing.'
                : 'Investment in future earning potential at a reasonable rate. Evaluate PSLF/IBR eligibility before prepaying.';
            } else if (nameLower.includes('auto') || nameLower.includes('car') || nameLower.includes('vehicle')) {
              category = d.apr > 0.07 ? 'Bad' : 'Neutral';
              categoryColor = d.apr > 0.07 ? 'text-red-400' : 'text-yellow-400';
              categoryBg = d.apr > 0.07 ? 'bg-red-900' : 'bg-yellow-900';
              rationale = d.apr > 0.07
                ? `Depreciating asset at ${fmt.percent(d.apr)} APR — consider refinancing through credit union.`
                : 'Depreciating asset but rate is acceptable. Maintain minimum payments; redirect surplus elsewhere.';
            } else if (nameLower.includes('credit') || nameLower.includes('card') || d.apr > 0.15) {
              category = 'Bad';
              categoryColor = 'text-red-400';
              categoryBg = 'bg-red-900';
              rationale = `${fmt.percent(d.apr)} APR compounds daily — every dollar here earns a guaranteed ${fmt.percent(d.apr)} return when paid off. Highest priority.`;
            } else if (d.apr > 0.10) {
              category = 'Bad';
              categoryColor = 'text-red-400';
              categoryBg = 'bg-red-900';
              rationale = `Elevated rate of ${fmt.percent(d.apr)}. Prioritize payoff or explore balance transfer to 0% promotional offer.`;
            } else {
              category = 'Neutral';
              categoryColor = 'text-yellow-400';
              categoryBg = 'bg-yellow-900';
              rationale = `Low rate (${fmt.percent(d.apr)}) — maintain minimums; invest surplus for higher expected return.`;
            }

            return (
              <div key={i} className="flex items-start gap-3 p-2 bg-[#0f1724] rounded border border-[#2d4070]">
                <span className={`text-xs font-bold px-2 py-1 rounded whitespace-nowrap ${categoryBg} ${categoryColor}`}>{category}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-white">{d.name}</span>
                    <span className="text-sm text-slate-400">{fmt.currency(d.balance)} @ {fmt.percent(d.apr)}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{rationale}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* DTI Improvement Pathway */}
      <div className="card mt-4">
        <div className="card-header">DTI Improvement Pathway</div>
        <p className="text-xs text-slate-400 mb-3">
          Debt-to-income ratio (DTI) measures total monthly debt payments ÷ gross monthly income. Lenders want &lt;36%; &gt;43% is overleveraged. Paying off debts directly improves this ratio.
        </p>
        <div className="space-y-2">
          {(() => {
            const totalAnnualIncome = (data.income || []).reduce((s, i) => {
              const v = i.annual;
              return s + (v && typeof v === 'object' && 'value' in v ? v.value : v || 0);
            }, 0);
            const grossMonthly = totalAnnualIncome / 12;
            const totalMinPayments = debts.reduce((s, d) => s + d.minPayment, 0);
            const currentDTI = grossMonthly > 0 ? totalMinPayments / grossMonthly : 0;

            const nonMortgageDebts = [...debts]
              .filter((d) => !d.name.toLowerCase().includes('mortgage'))
              .sort((a, b) => b.apr - a.apr);

            let runningPayments = totalMinPayments;
            const steps = nonMortgageDebts.map((d) => {
              runningPayments -= d.minPayment;
              const newDTI = grossMonthly > 0 ? runningPayments / grossMonthly : 0;
              return { debtName: d.name, newPayments: runningPayments, newDTI, balance: d.balance, apr: d.apr };
            });

            const dtiColor = (dti) => dti < 0.36 ? 'text-green-400' : dti < 0.43 ? 'text-yellow-400' : 'text-red-400';

            return (
              <>
                <div className="flex items-center justify-between p-2 bg-[#0f1724] rounded border border-[#2d4070] mb-1">
                  <span className="text-sm font-semibold text-slate-300">Current DTI (all debts)</span>
                  <div className="text-right">
                    <span className={`font-bold text-sm ${dtiColor(currentDTI)}`}>{(currentDTI * 100).toFixed(1)}%</span>
                    <span className="text-xs text-slate-500 ml-2">{fmt.currency(totalMinPayments)}/mo payments</span>
                  </div>
                </div>
                {steps.map((step, i) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-[#0f1724] rounded border border-[#2d4070]">
                    <div>
                      <span className="text-xs text-slate-400">After paying off </span>
                      <span className="text-sm font-semibold text-white">{step.debtName}</span>
                      <span className="text-xs text-slate-500 ml-1">({fmt.currency(step.balance)})</span>
                    </div>
                    <div className="text-right">
                      <span className={`font-bold text-sm ${dtiColor(step.newDTI)}`}>{(step.newDTI * 100).toFixed(1)}%</span>
                      <span className="text-xs text-slate-500 ml-2">{fmt.currency(step.newPayments)}/mo</span>
                    </div>
                  </div>
                ))}
                {currentDTI > 0.36 && (
                  <div className="mt-2 p-2 bg-blue-950 border border-blue-800 rounded text-xs text-blue-300">
                    Target: Reduce DTI below 36% to qualify for better loan rates and improve credit profile.
                    {steps.find((s) => s.newDTI < 0.36) && ` Achievable after paying off ${steps.find((s) => s.newDTI < 0.36)?.debtName}.`}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </div>

      {/* Refinancing Opportunities */}
      {debts.filter((d) => d.apr > 0.07 && !d.name.toLowerCase().includes('mortgage')).length > 0 && (
        <div className="card mt-4">
          <div className="card-header">Refinancing &amp; Consolidation Opportunities</div>
          <p className="text-xs text-slate-400 mb-3">
            High-rate debts may be refinanced at lower rates, reducing interest costs and accelerating payoff.
          </p>
          <div className="space-y-2">
            {debts
              .filter((d) => d.apr > 0.07 && !d.name.toLowerCase().includes('mortgage'))
              .map((d, i) => {
                const nameLower = d.name.toLowerCase();
                let options = [];
                if (nameLower.includes('credit') || d.apr > 0.15) {
                  const annualInterest = d.balance * d.apr;
                  options = [
                    `Balance transfer to 0% promo card (12-21 months) — saves ${fmt.currency(annualInterest)} in year one (watch transfer fee: 3-5%)`,
                    `Personal loan from credit union: estimated 8-12% APR vs current ${fmt.percent(d.apr)} — saves ${fmt.currency(d.balance * (d.apr - 0.10))}/yr`,
                    `Debt consolidation loan if multiple cards: simplifies payments and typically lowers rate`,
                  ];
                } else if (nameLower.includes('auto') || nameLower.includes('car')) {
                  options = [
                    `Auto loan refinance through credit union: rates often 2-4% lower than dealer financing`,
                    `Refinancing ${fmt.currency(d.balance)} from ${fmt.percent(d.apr)} to 6%: saves ~${fmt.currency(d.balance * (d.apr - 0.06))}/yr`,
                    `Shop: Navy Federal, PenFed, or local credit union for best rates`,
                  ];
                } else if (nameLower.includes('student')) {
                  options = [
                    `Private refinance if not pursuing PSLF — rates as low as 4-6% for strong credit profiles`,
                    `WARNING: Refinancing federal loans forfeits PSLF eligibility and income-driven repayment`,
                    `Compare: interest saved from refinancing vs. forgiveness value under PSLF/IBR`,
                  ];
                } else {
                  options = [
                    `Explore refinancing at a lower rate through a credit union or online lender`,
                    `Consolidate into a personal loan if multiple high-rate debts exist`,
                  ];
                }

                return (
                  <div key={i} className="p-3 bg-[#0f1724] rounded border border-amber-800">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-amber-300">{d.name}</span>
                      <span className="text-xs text-slate-400">{fmt.currency(d.balance)} @ {fmt.percent(d.apr)} APR</span>
                    </div>
                    <ul className="space-y-1">
                      {options.map((opt, j) => (
                        <li key={j} className="flex items-start gap-2 text-xs text-slate-300">
                          <span className="text-amber-400 flex-shrink-0 mt-0.5">→</span>
                          {opt}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
