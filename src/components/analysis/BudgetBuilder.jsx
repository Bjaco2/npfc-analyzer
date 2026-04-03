import { useState, useMemo } from 'react';
import { fmt } from '../../utils/formatters';
import { effectiveTaxRate, selfEmploymentTax } from '../../utils/calculations';
import { TAX_BRACKETS_2024_MFJ, TAX_BRACKETS_2024_SINGLE } from '../../data/assumptions';
import EditableValue from '../ui/EditableValue';
import Badge from '../ui/Badge';

const DEFAULT_EXPENSE_CATEGORIES = [
  { category: 'Housing (Mortgage/Rent)', amount: 0, source: 'FROM_CASE' },
  { category: 'Groceries', amount: 800, source: 'ASSUMED' },
  { category: 'Dining Out / Entertainment', amount: 400, source: 'ASSUMED' },
  { category: 'Utilities', amount: 200, source: 'ASSUMED' },
  { category: 'Transportation', amount: 300, source: 'ASSUMED' },
  { category: 'Cell Phones', amount: 150, source: 'ASSUMED' },
  { category: 'Insurance Premiums', amount: 300, source: 'ASSUMED' },
  { category: 'Children\'s Activities', amount: 200, source: 'ASSUMED' },
  { category: 'Clothing / Personal', amount: 250, source: 'ASSUMED' },
  { category: 'Miscellaneous', amount: 300, source: 'ASSUMED' },
];

export default function BudgetBuilder({ data, assumptions }) {
  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj) || 0;

  // Build initial expenses from case data or defaults
  const initExpenses = useMemo(() => {
    if (data.expenses && data.expenses.length > 0) {
      return data.expenses.map((e) => ({
        category: getV(e.category) || 'Expense',
        amount: getV(e.amount) || 0,
        source: e.category?.source || 'FROM_CASE',
      }));
    }
    const expenses = [...DEFAULT_EXPENSE_CATEGORIES];

    // Fill housing from case
    const housing = data.housing;
    if (housing?.owns && housing?.mortgageBalance) {
      const balance = getV(housing.mortgageBalance);
      const rate = getV(housing.mortgageRate) || 0.04;
      const years = getV(housing.yearsRemaining) || 25;
      const r = rate / 12;
      const n = years * 12;
      const payment = Math.round((balance * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
      expenses[0] = { category: 'Mortgage Payment', amount: payment, source: 'ESTIMATED' };
    } else if (housing?.rents && housing?.monthlyRent) {
      expenses[0] = { category: 'Rent', amount: getV(housing.monthlyRent), source: 'FROM_CASE' };
    }

    // Add debt payments
    const debts = (data.debts || []).filter(
      (d) => !getV(d.name)?.toLowerCase().includes('mortgage')
    );
    debts.forEach((d) => {
      expenses.push({
        category: `Debt: ${getV(d.name)}`,
        amount: getV(d.minPayment) || 0,
        source: d.minPayment?.source || 'ASSUMED',
      });
    });

    // Insurance premiums from case
    if (data.insurance?.health?.monthlyPremium) {
      const idx = expenses.findIndex((e) => e.category.includes('Insurance'));
      const hPrem = getV(data.insurance.health.monthlyPremium);
      if (idx >= 0) expenses[idx].amount = hPrem;
    }

    return expenses;
  }, [data]);

  const [expenses, setExpenses] = useState(initExpenses);

  const incomeData = useMemo(() => {
    const brackets = data.taxes?.filingStatus === 'single' ? TAX_BRACKETS_2024_SINGLE : TAX_BRACKETS_2024_MFJ;
    const totalGross = (data.income || []).reduce((s, i) => s + getV(i.annual), 0);

    return (data.income || []).map((inc) => {
      const gross = getV(inc.annual);
      const isSE = getV(inc.type) === 'Self-Employment' || inc.isContractor;

      let seTax = 0, halfSE = 0;
      if (isSE) {
        const se = selfEmploymentTax(gross);
        seTax = se.seTax;
        halfSE = se.halfSETax;
      }

      // Estimate annual income tax (simplified - proportional share)
      const share = totalGross > 0 ? gross / totalGross : 1;
      const taxInfo = effectiveTaxRate(totalGross, data.taxes?.filingStatus || 'mfj', brackets);
      const fedTax = taxInfo.tax * share + seTax;
      const stateTax = gross * 0.05; // 5% assumed state
      const ficaTax = isSE ? 0 : Math.min(gross, 168600) * 0.0765; // employee FICA

      const totalTax = fedTax + stateTax + ficaTax;
      const netAnnual = gross - totalTax;
      const netMonthly = Math.round(netAnnual / 12);

      return {
        name: getV(inc.name),
        gross,
        grossMonthly: Math.round(gross / 12),
        fedTaxMonthly: Math.round(fedTax / 12),
        seTaxMonthly: Math.round(seTax / 12),
        stateTaxMonthly: Math.round(stateTax / 12),
        ficaMonthly: Math.round(ficaTax / 12),
        netMonthly,
        isSE,
      };
    });
  }, [data]);

  const totalNetMonthly = incomeData.reduce((s, i) => s + i.netMonthly, 0);
  const totalExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const surplus = totalNetMonthly - totalExpenses;

  const updateExpense = (i, amount) => {
    setExpenses((prev) => prev.map((e, j) => j === i ? { ...e, amount } : e));
  };

  const addExpense = () => {
    setExpenses((prev) => [...prev, { category: 'New Expense', amount: 0, source: 'ASSUMED' }]);
  };

  return (
    <div>
      <h3 className="font-serif text-xl font-bold text-gold mb-4">Monthly Budget Builder</h3>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Income Section */}
        <div className="card">
          <div className="card-header">Monthly Income After Taxes</div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Earner</th>
                <th className="text-right">Gross/Mo</th>
                <th className="text-right">Taxes/Mo</th>
                <th className="text-right">Net/Mo</th>
              </tr>
            </thead>
            <tbody>
              {incomeData.map((inc, i) => (
                <tr key={i}>
                  <td>
                    <div className="font-semibold">{inc.name}</div>
                    {inc.isSE && <div className="text-xs text-amber-400">Self-Employed</div>}
                  </td>
                  <td className="text-right">{fmt.currency(inc.grossMonthly)}</td>
                  <td className="text-right text-red-400">
                    <div>{fmt.currency(inc.fedTaxMonthly + inc.stateTaxMonthly)}</div>
                    {inc.isSE && <div className="text-xs">{fmt.currency(inc.seTaxMonthly)} SE tax</div>}
                    {!inc.isSE && <div className="text-xs">{fmt.currency(inc.ficaMonthly)} FICA</div>}
                  </td>
                  <td className="text-right font-bold text-green-400">{fmt.currency(inc.netMonthly)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-[#2d4070]">
                <td colSpan={3} className="font-bold text-gold">Combined Net Monthly</td>
                <td className="text-right font-bold text-gold text-lg">{fmt.currency(totalNetMonthly)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Monthly Surplus */}
        <div className={`card border-2 ${surplus >= 0 ? 'border-green-600' : 'border-red-600'}`}>
          <div className="card-header">Monthly Cash Flow</div>
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-slate-400">Total Net Income</span>
              <span className="text-green-400 font-semibold">{fmt.currency(totalNetMonthly)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-400">Total Expenses</span>
              <span className="text-red-400 font-semibold">{fmt.currency(totalExpenses)}</span>
            </div>
            <div className={`flex justify-between font-bold text-xl pt-2 border-t border-[#2d4070] ${surplus >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              <span>{surplus >= 0 ? 'Monthly Surplus' : 'Monthly Deficit'}</span>
              <span>{fmt.currency(Math.abs(surplus))}</span>
            </div>
            <div className="text-xs text-slate-500">
              Annual: {fmt.currency(Math.abs(surplus * 12))} / year
            </div>
            {surplus < 0 && (
              <div className="p-2 bg-red-950 border border-red-800 rounded text-xs text-red-300">
                Monthly expenses exceed income by {fmt.currency(Math.abs(surplus))}. Immediate budget review required.
              </div>
            )}
            {surplus > 0 && surplus < 500 && (
              <div className="p-2 bg-yellow-950 border border-yellow-800 rounded text-xs text-yellow-300">
                Surplus is thin. Build emergency fund and increase retirement contributions.
              </div>
            )}
            {surplus >= 500 && (
              <div className="p-2 bg-green-950 border border-green-800 rounded text-xs text-green-300">
                Positive cash flow! Deploy {fmt.currency(surplus)}/mo toward debt payoff or investment.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Savings Rate Analysis */}
      <div className="card mt-4">
        <div className="card-header">Savings Rate Analysis</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {(() => {
            const grossMonthly = incomeData.reduce((s, i) => s + i.grossMonthly, 0);
            const grossAnnual = grossMonthly * 12;
            // Retirement contributions (estimated from case data)
            const retirementContribAnnual = (data.savings || [])
              .filter((s) => {
                const t = getV(s.type);
                return ['401(k)', '403(b)', 'IRA', 'Roth IRA', 'SEP-IRA', 'SIMPLE IRA'].includes(t);
              })
              .reduce((s, acc) => {
                const rate = getV(acc.contributionRate);
                const owner = (data.income || []).find((i) => getV(i.name) === acc.owner);
                const ownerIncome = owner ? getV(owner.annual) : grossAnnual;
                return s + (rate > 0 ? ownerIncome * rate : 0);
              }, 0);
            const surplusAnnual = Math.max(0, surplus) * 12;
            const totalSavingsAnnual = retirementContribAnnual + surplusAnnual;
            const savingsRate = grossAnnual > 0 ? totalSavingsAnnual / grossAnnual : 0;
            const retirementRate = grossAnnual > 0 ? retirementContribAnnual / grossAnnual : 0;
            const targetRate = 0.15;
            const rateStatus = savingsRate >= targetRate ? 'green' : savingsRate >= 0.10 ? 'yellow' : 'red';
            const rateColor = rateStatus === 'green' ? 'text-green-400' : rateStatus === 'yellow' ? 'text-yellow-400' : 'text-red-400';
            const borderColor = rateStatus === 'green' ? 'border-green-600' : rateStatus === 'yellow' ? 'border-yellow-600' : 'border-red-600';

            return (
              <>
                <div className={`card border-l-4 ${borderColor}`}>
                  <div className="text-xs text-slate-400 mb-1">Current Savings Rate</div>
                  <div className={`text-2xl font-bold font-serif ${rateColor}`}>{(savingsRate * 100).toFixed(1)}%</div>
                  <div className="text-xs text-slate-500">of gross income</div>
                </div>
                <div className="card border-l-4 border-navy-light">
                  <div className="text-xs text-slate-400 mb-1">Retirement Contribution Rate</div>
                  <div className="text-2xl font-bold font-serif text-white">{(retirementRate * 100).toFixed(1)}%</div>
                  <div className="text-xs text-slate-500">{fmt.currency(retirementContribAnnual)}/yr to retirement</div>
                </div>
                <div className="card border-l-4 border-navy-light">
                  <div className="text-xs text-slate-400 mb-1">Target Savings Rate</div>
                  <div className="text-2xl font-bold font-serif text-gold">15–20%</div>
                  <div className="text-xs text-slate-500">financial planning benchmark</div>
                </div>
                <div className={`card border-l-4 ${savingsRate >= targetRate ? 'border-green-600' : 'border-red-600'}`}>
                  <div className="text-xs text-slate-400 mb-1">Rate Gap</div>
                  <div className={`text-2xl font-bold font-serif ${savingsRate >= targetRate ? 'text-green-400' : 'text-red-400'}`}>
                    {savingsRate >= targetRate ? '+' : '-'}{Math.abs((targetRate - savingsRate) * 100).toFixed(1)}%
                  </div>
                  <div className="text-xs text-slate-500">
                    {savingsRate >= targetRate ? 'above target' : `≈ ${fmt.currency(Math.abs(targetRate - savingsRate) * grossAnnual / 12)}/mo needed`}
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      </div>

      {/* 50/30/20 Budget Framework */}
      <div className="card mt-4">
        <div className="card-header">50/30/20 Budget Framework Analysis</div>
        <p className="text-xs text-slate-400 mb-3">
          A healthy budget allocates ~50% to needs, 30% to wants, and 20% to savings &amp; debt payoff. This is a guideline — adjust based on income and goals.
        </p>
        {(() => {
          const grossMonthly = incomeData.reduce((s, i) => s + i.grossMonthly, 0);

          // Categorize expenses
          const NEEDS_KEYWORDS = ['mortgage', 'rent', 'utilities', 'groceries', 'grocery', 'insurance', 'transportation', 'gas', 'electric', 'water', 'phone', 'cell', 'internet', 'childcare', 'child care', 'medical', 'health', 'minimum', 'debt:'];
          const WANTS_KEYWORDS = ['dining', 'restaurant', 'entertainment', 'clothing', 'personal', 'subscription', 'travel', 'vacation', 'hobbies', 'gym', 'recreation', 'misc'];
          const SAVINGS_KEYWORDS = ['savings', 'retirement', '401', 'ira', '529', 'investment', 'emergency'];

          let needsTotal = 0, wantsTotal = 0, savingsTotal = 0, uncategorized = 0;

          expenses.forEach((e) => {
            const cat = e.category.toLowerCase();
            const amt = e.amount || 0;
            if (SAVINGS_KEYWORDS.some((k) => cat.includes(k))) {
              savingsTotal += amt;
            } else if (NEEDS_KEYWORDS.some((k) => cat.includes(k))) {
              needsTotal += amt;
            } else if (WANTS_KEYWORDS.some((k) => cat.includes(k))) {
              wantsTotal += amt;
            } else {
              needsTotal += amt; // default unrecognized to needs
            }
          });

          const total = needsTotal + wantsTotal + savingsTotal || 1;
          const needsPct = needsTotal / grossMonthly;
          const wantsPct = wantsTotal / grossMonthly;
          const savingsPct = savingsTotal / grossMonthly;

          const bar = (pct, color) => (
            <div className="w-full bg-[#0f1724] rounded h-3 overflow-hidden">
              <div className={`h-full rounded ${color}`} style={{ width: `${Math.min(pct * 100, 100)}%` }} />
            </div>
          );

          const statusChip = (actual, target, label) => {
            const over = actual > target + 0.05;
            const under = actual < target - 0.05;
            if (over) return <span className="text-xs text-red-400 font-semibold">↑ over target</span>;
            if (under && label !== 'Savings') return <span className="text-xs text-green-400 font-semibold">✓ under target</span>;
            if (under && label === 'Savings') return <span className="text-xs text-yellow-400 font-semibold">↓ below target</span>;
            return <span className="text-xs text-green-400 font-semibold">✓ on target</span>;
          };

          return (
            <div className="space-y-3">
              {[
                { label: 'Needs', actual: needsPct, target: 0.50, amount: needsTotal, color: 'bg-blue-500', targetColor: 'text-blue-400', examples: 'housing, utilities, groceries, insurance, transportation, minimum debt payments' },
                { label: 'Wants', actual: wantsPct, target: 0.30, amount: wantsTotal, color: 'bg-purple-500', targetColor: 'text-purple-400', examples: 'dining out, entertainment, clothing, subscriptions, recreation' },
                { label: 'Savings', actual: savingsPct, target: 0.20, amount: savingsTotal, color: 'bg-green-500', targetColor: 'text-green-400', examples: 'emergency fund, retirement contributions, extra debt payoff, investments' },
              ].map((row) => (
                <div key={row.label} className="p-3 bg-[#0f1724] rounded border border-[#2d4070]">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-white">{row.label}</span>
                      {statusChip(row.actual, row.target, row.label)}
                    </div>
                    <div className="text-right">
                      <span className={`font-bold text-sm ${row.actual > row.target + 0.05 ? 'text-red-400' : row.actual < row.target - 0.05 && row.label === 'Savings' ? 'text-yellow-400' : 'text-white'}`}>
                        {(row.actual * 100).toFixed(1)}%
                      </span>
                      <span className={`text-xs ml-1 ${row.targetColor}`}>(target: {(row.target * 100).toFixed(0)}%)</span>
                    </div>
                  </div>
                  {bar(row.actual, row.color)}
                  <div className="flex justify-between mt-1">
                    <span className="text-xs text-slate-500">{row.examples}</span>
                    <span className="text-xs text-slate-400 font-semibold">{fmt.currency(row.amount)}/mo</span>
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </div>

      {/* Expense Table */}
      <div className="card mt-4">
        <div className="card-header flex justify-between items-center">
          <span>Monthly Expenses</span>
          <button onClick={addExpense} className="btn-secondary text-xs py-1">+ Add Row</button>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Category</th>
              <th className="text-right">Monthly Amount</th>
              <th className="text-right">Annual</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((e, i) => (
              <tr key={i}>
                <td>
                  <input
                    type="text"
                    value={e.category}
                    onChange={(ev) => setExpenses((prev) => prev.map((ex, j) => j === i ? { ...ex, category: ev.target.value } : ex))}
                    className="w-full"
                  />
                </td>
                <td className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <span className="text-slate-400 text-xs">$</span>
                    <input
                      type="number"
                      value={e.amount}
                      onChange={(ev) => updateExpense(i, parseFloat(ev.target.value) || 0)}
                      className="w-24 text-right"
                    />
                  </div>
                </td>
                <td className="text-right text-slate-400">{fmt.currency(e.amount * 12)}</td>
                <td><Badge source={e.source} /></td>
              </tr>
            ))}
            <tr className="border-t-2 border-[#2d4070]">
              <td className="font-bold text-gold">Total Monthly Expenses</td>
              <td className="text-right font-bold text-gold">{fmt.currency(totalExpenses)}</td>
              <td className="text-right font-bold text-slate-400">{fmt.currency(totalExpenses * 12)}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
