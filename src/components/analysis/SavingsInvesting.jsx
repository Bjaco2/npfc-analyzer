import { useMemo, useState } from 'react';
import { fmt } from '../../utils/formatters';
import { futureValue, educationFundingProjection, employerMatchGap } from '../../utils/calculations';
import { CONTRIBUTION_LIMITS_2024 } from '../../data/assumptions';
import Tooltip from '../ui/Tooltip';

export default function SavingsInvesting({ data, assumptions }) {
  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj) || 0;

  const [stockReturn, setStockReturn] = useState(assumptions.stockReturn);
  const [bondReturn, setBondReturn] = useState(assumptions.bondReturn);

  const totalAnnualIncome = (data.income || []).reduce((s, i) => s + getV(i.annual), 0);

  const retirementAccounts = useMemo(() => {
    const retTypes = ['401(k)', '403(b)', 'IRA', 'Roth IRA', 'SEP-IRA', 'SIMPLE IRA'];
    return (data.savings || []).filter((s) => retTypes.includes(getV(s.type)));
  }, [data]);

  // Find retirement age from goals
  const retirementGoal = data.goals?.find((g) => g.category === 'retirement');
  const retireAge = retirementGoal?.targetAge || assumptions.defaultRetirementAge;
  const primaryMember = data.familyMembers?.find((m) => m.role === 'Primary');
  const primaryAge = primaryMember?.age || 45;
  const yearsToRetirement = Math.max(1, retireAge - primaryAge);

  // Retirement projections
  const retirementProjections = useMemo(() => {
    return retirementAccounts.map((acc) => {
      const balance = getV(acc.balance);
      const type = getV(acc.type);

      // Estimate annual contribution (rough: 5-15% of income)
      const annualContrib = totalAnnualIncome * 0.06;
      const monthlyContrib = annualContrib / 12;

      const projectedBalance = futureValue(balance, stockReturn, yearsToRetirement, monthlyContrib);
      const portfolioIncome = projectedBalance * assumptions.safeWithdrawalRate;

      return {
        type,
        currentBalance: balance,
        annualContrib,
        projectedBalance,
        portfolioIncome,
        yearsToGrow: yearsToRetirement,
      };
    });
  }, [retirementAccounts, stockReturn, yearsToRetirement, totalAnnualIncome, assumptions]);

  const totalCurrentRetirement = retirementAccounts.reduce((s, a) => s + getV(a.balance), 0);
  const totalProjectedRetirement = retirementProjections.reduce((s, p) => s + p.projectedBalance, 0);
  const totalPortfolioIncome = totalProjectedRetirement * assumptions.safeWithdrawalRate;
  const targetRetirementIncome = totalAnnualIncome * assumptions.retirementReplacement;
  const retirementGap = Math.max(0, targetRetirementIncome - totalPortfolioIncome - assumptions.socialSecurityBenefit);

  // Education projections
  const children = (data.familyMembers || []).filter((m) => m.role === 'Child');
  const educationSavings = (data.savings || []).find((s) => getV(s.type) === '529 Plan');
  const eduSavingsBalance = getV(educationSavings?.balance) || 0;

  const educationProjections = useMemo(() => {
    return children.map((child) => {
      const age = child.age || 10;
      const enrollmentAge = 18;
      const universityType = 'public'; // default
      const annualCost = universityType === 'public' ? assumptions.publicUniversityCost : assumptions.privateUniversityCost;
      const childShare = children.length > 0 ? eduSavingsBalance / children.length : eduSavingsBalance;

      return educationFundingProjection(
        age,
        enrollmentAge,
        annualCost,
        childShare,
        assumptions.collegeInflation,
        stockReturn
      );
    });
  }, [children, eduSavingsBalance, assumptions, stockReturn]);

  // Employer match gaps
  const matchGaps = useMemo(() => {
    const gaps = [];
    const text = data.rawText || '';

    // Look for match language
    const matchPatterns = [
      /matches?\s+(?:up\s+to\s+)?(\d+)%[^.]*?(?:up to\s+)?(\d+)%/gi,
      /employer\s+match[^.]*?(\d+)%/gi,
    ];

    (data.income || []).forEach((inc, i) => {
      const income = getV(inc.annual);
      // Default: assume 50% match up to 6% for 401k
      gaps.push({
        name: getV(inc.name),
        income,
        gap: employerMatchGap(income, 0.05, 0.06, 0.5),
      });
    });

    return gaps;
  }, [data]);

  // Special vehicles
  const specialVehicles = [];
  if (data.taxes?.selfEmployed) {
    const seIncome = (data.income || [])
      .filter((i) => getV(i.type) === 'Self-Employment' || i.isContractor)
      .reduce((s, i) => s + getV(i.annual), 0);
    const sepMax = Math.min(seIncome * 0.25, 69000);
    specialVehicles.push({
      vehicle: 'SEP-IRA',
      eligible: true,
      maxContribution: sepMax,
      benefit: `Up to ${fmt.currency(sepMax)}/year. Deductible from self-employment income. Far exceeds traditional IRA limit.`,
    });
  }

  const hasHDHP = data.insurance?.health?.type === 'HDHP';
  if (hasHDHP) {
    specialVehicles.push({
      vehicle: 'HSA (Health Savings Account)',
      eligible: true,
      maxContribution: CONTRIBUTION_LIMITS_2024.hsa_family,
      benefit: `Triple tax advantage: contributions pre-tax, growth tax-free, withdrawals tax-free for medical. "Stealth IRA" at 65+.`,
    });
  }

  const hasRetirementAccs = retirementAccounts.length > 0;
  if (primaryAge >= 50) {
    specialVehicles.push({
      vehicle: 'Catch-Up Contributions',
      eligible: true,
      maxContribution: CONTRIBUTION_LIMITS_2024.k401CatchUp - CONTRIBUTION_LIMITS_2024.k401,
      benefit: `Age 50+ allows extra $7,500/year in 401(k)/403(b) catch-up contributions. Accelerates retirement savings.`,
    });
  }

  return (
    <div>
      <h3 className="font-serif text-xl font-bold text-gold mb-4">Savings &amp; Investing</h3>

      {/* Assumptions Controls */}
      <div className="card mb-4">
        <div className="card-header">Projection Assumptions (Editable)</div>
        <div className="flex flex-wrap gap-4 text-sm">
          <div>
            <label className="text-slate-400 text-xs block mb-1">Stock Return <Tooltip text="Long-term equity expected return. Historical S&P 500 avg ~10%, real return ~7% after inflation." /></label>
            <div className="flex items-center gap-1">
              <input type="number" step="0.01" value={(stockReturn * 100).toFixed(1)} onChange={(e) => setStockReturn(parseFloat(e.target.value) / 100)} className="w-20" />
              <span className="text-slate-400">%</span>
            </div>
          </div>
          <div>
            <label className="text-slate-400 text-xs block mb-1">Years to Retirement</label>
            <div className="font-semibold">{yearsToRetirement} years (retire at {retireAge})</div>
          </div>
          <div>
            <label className="text-slate-400 text-xs block mb-1">Current Retirement Savings</label>
            <div className="font-semibold text-gold">{fmt.currency(totalCurrentRetirement)}</div>
          </div>
        </div>
      </div>

      {/* Retirement Projections */}
      <div className="card mb-4">
        <div className="card-header">Retirement Projections</div>
        {retirementProjections.length === 0 ? (
          <p className="text-slate-400 text-sm">No retirement accounts found. Add accounts in the Review step.</p>
        ) : (
          <table className="data-table mb-3">
            <thead>
              <tr>
                <th>Account</th>
                <th className="text-right">Current Balance</th>
                <th className="text-right">Projected at Retirement</th>
                <th className="text-right">Annual Withdrawal (4%)</th>
              </tr>
            </thead>
            <tbody>
              {retirementProjections.map((p, i) => (
                <tr key={i}>
                  <td className="font-semibold">{p.type}</td>
                  <td className="text-right">{fmt.currency(p.currentBalance)}</td>
                  <td className="text-right text-green-400">{fmt.currency(p.projectedBalance)}</td>
                  <td className="text-right">{fmt.currency(p.portfolioIncome)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-[#2d4070] font-bold">
                <td className="text-gold">TOTAL</td>
                <td className="text-right text-gold">{fmt.currency(totalCurrentRetirement)}</td>
                <td className="text-right text-green-400">{fmt.currency(totalProjectedRetirement)}</td>
                <td className="text-right">{fmt.currency(totalPortfolioIncome)}</td>
              </tr>
            </tbody>
          </table>
        )}

        {/* Retirement Income Summary */}
        <div className={`p-3 rounded border ${retirementGap > 0 ? 'border-red-700 bg-red-950' : 'border-green-700 bg-green-950'}`}>
          <div className="font-semibold mb-2 text-sm">Retirement Income Analysis</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
            <div>
              <div className="text-xs text-slate-400">Target Income/yr</div>
              <div className="font-bold">{fmt.currency(targetRetirementIncome)}</div>
              <div className="text-xs text-slate-500">({(assumptions.retirementReplacement * 100).toFixed(0)}% of current)</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Portfolio Income/yr</div>
              <div className="font-bold text-green-400">{fmt.currency(totalPortfolioIncome)}</div>
              <div className="text-xs text-slate-500">4% SWR</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Social Security (est.)</div>
              <div className="font-bold text-blue-400">{fmt.currency(assumptions.socialSecurityBenefit)}</div>
              <div className="text-xs text-slate-500">annual assumed</div>
            </div>
            <div>
              <div className={`text-xs ${retirementGap > 0 ? 'text-red-400' : 'text-green-400'}`}>
                {retirementGap > 0 ? 'Annual Gap' : 'Annual Surplus'}
              </div>
              <div className={`font-bold text-lg ${retirementGap > 0 ? 'text-red-400' : 'text-green-400'}`}>
                {fmt.currency(retirementGap > 0 ? retirementGap : totalPortfolioIncome + assumptions.socialSecurityBenefit - targetRetirementIncome)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Education Funding */}
      {children.length > 0 && (
        <div className="card mb-4">
          <div className="card-header">Education Funding Projections</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {children.map((child, i) => {
              const proj = educationProjections[i];
              if (!proj) return null;
              return (
                <div key={i} className={`p-3 rounded border ${proj.gap > 0 ? 'border-yellow-700' : 'border-green-700'}`}>
                  <div className="font-semibold text-sm mb-2">
                    {child.name} (age {child.age}) — {proj.yearsToEnrollment} years to enrollment
                  </div>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Projected 4-yr cost (with inflation):</span>
                      <span className="font-bold">{fmt.currency(proj.totalCost)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Annual inflated cost:</span>
                      <span>{fmt.currency(proj.inflatedAnnualCost)}/yr</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Projected 529 savings:</span>
                      <span className="text-green-400">{fmt.currency(proj.projectedSavings)}</span>
                    </div>
                    <div className="flex justify-between font-bold border-t border-[#2d4070] pt-1">
                      <span className={proj.gap > 0 ? 'text-red-400' : 'text-green-400'}>
                        {proj.gap > 0 ? 'Funding Gap:' : 'Overfunded:'}
                      </span>
                      <span className={proj.gap > 0 ? 'text-red-400' : 'text-green-400'}>
                        {fmt.currency(proj.gap)}
                      </span>
                    </div>
                    {proj.gap > 0 && (
                      <div className="text-xs text-amber-400">
                        To close gap: save {fmt.currency(proj.monthlyNeeded)}/mo starting now
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {eduSavingsBalance === 0 && (
            <div className="mt-3 p-2 bg-yellow-950 border border-yellow-700 rounded text-xs text-yellow-300">
              No 529 savings found. Starting contributions now, even small amounts, dramatically reduces the funding gap through compounding.
            </div>
          )}
        </div>
      )}

      {/* Employer Match Gaps */}
      <div className="card mb-4">
        <div className="card-header">Employer Match Analysis</div>
        <p className="text-xs text-slate-400 mb-3">
          Employer match = guaranteed 50-100% return on investment. Always capture the full match before paying extra debt.
        </p>
        {(data.income || []).filter((i) => !i.isContractor).length === 0 ? (
          <p className="text-sm text-slate-400">No W-2 income identified for employer match analysis.</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Earner</th>
                <th className="text-right">Annual Income</th>
                <th>Contribution Limits</th>
                <th className="text-right">Match Opportunity</th>
              </tr>
            </thead>
            <tbody>
              {(data.income || []).filter((i) => !i.isContractor).map((inc, i) => {
                const income = getV(inc.annual);
                const limit = primaryAge >= 50 ? CONTRIBUTION_LIMITS_2024.k401CatchUp : CONTRIBUTION_LIMITS_2024.k401;
                return (
                  <tr key={i}>
                    <td className="font-semibold">{getV(inc.name)}</td>
                    <td className="text-right">{fmt.currency(income)}</td>
                    <td>
                      <div className="text-xs">Max 401(k): {fmt.currency(limit)}/yr</div>
                      <div className="text-xs">IRA: {fmt.currency(primaryAge >= 50 ? CONTRIBUTION_LIMITS_2024.iraCatchUp : CONTRIBUTION_LIMITS_2024.ira)}/yr</div>
                    </td>
                    <td className="text-right">
                      <div className="text-green-400 font-semibold">Up to {fmt.currency(income * 0.06 * 0.5)}/yr</div>
                      <div className="text-xs text-slate-400">assuming 50% match up to 6%</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Special Vehicles */}
      {specialVehicles.length > 0 && (
        <div className="card">
          <div className="card-header">Special Account Opportunities</div>
          <div className="space-y-2">
            {specialVehicles.map((v, i) => (
              <div key={i} className="p-3 bg-[#0f1724] rounded border border-[#2d4070]">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-gold">{v.vehicle}</span>
                  <span className="text-green-400 font-semibold">{fmt.currency(v.maxContribution)}/yr limit</span>
                </div>
                <p className="text-xs text-slate-300">{v.benefit}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
