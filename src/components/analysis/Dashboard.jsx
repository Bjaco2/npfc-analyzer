import { useMemo } from 'react';
import { TrendingUp, TrendingDown, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import { fmt } from '../../utils/formatters';
import { calculateNetWorth, debtToIncomeRatio, emergencyFundStatus } from '../../utils/calculations';
import HealthIndicator from '../ui/HealthIndicator';
import Tooltip from '../ui/Tooltip';

function MetricCard({ label, value, status, sublabel, tooltip }) {
  const statusColor =
    status === 'green' ? 'border-green-600' :
    status === 'red' ? 'border-red-600' :
    status === 'yellow' ? 'border-yellow-600' :
    'border-navy-light';

  const textColor =
    status === 'green' ? 'text-green-400' :
    status === 'red' ? 'text-red-400' :
    status === 'yellow' ? 'text-yellow-400' :
    'text-white';

  return (
    <div className={`card border-l-4 ${statusColor}`}>
      <div className="text-xs text-slate-400 mb-1 flex items-center gap-1">
        {label}
        {tooltip && <Tooltip text={tooltip} />}
      </div>
      <div className={`text-2xl font-bold font-serif ${textColor}`}>{value}</div>
      {sublabel && <div className="text-xs text-slate-500 mt-0.5">{sublabel}</div>}
    </div>
  );
}

export default function Dashboard({ data, assumptions }) {
  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj) || 0;

  const analysis = useMemo(() => {
    const totalAnnualIncome = (data.income || []).reduce((s, i) => s + getV(i.annual), 0);
    const totalMonthlyGross = totalAnnualIncome / 12;

    // Assets
    const assets = (data.savings || []).map((s) => ({
      name: getV(s.type),
      value: getV(s.balance),
    }));
    if (data.housing?.owns && data.housing?.homeValue) {
      assets.push({ name: 'Primary Residence', value: getV(data.housing.homeValue) });
    }

    // Liabilities
    const liabilities = (data.debts || []).map((d) => ({
      name: getV(d.name),
      balance: getV(d.balance),
    }));

    const { totalAssets, totalLiabilities, netWorth } = calculateNetWorth(assets, liabilities);

    // Monthly debt payments
    const monthlyDebtPayments = (data.debts || []).reduce(
      (s, d) => s + (getV(d.minPayment) || 0),
      0
    );

    const dti = debtToIncomeRatio(monthlyDebtPayments, totalMonthlyGross);

    // Emergency fund
    const efBalance = (data.savings || [])
      .filter((s) => getV(s.type)?.toLowerCase().includes('emergency') || getV(s.type)?.toLowerCase().includes('checking'))
      .reduce((s, acc) => s + getV(acc.balance), 0);

    // Monthly expenses estimate
    const monthlyExpenses = (data.expenses || []).reduce((s, e) => s + (getV(e.amount) || 0), 0) ||
      totalMonthlyGross * 0.75;

    const efStatus = emergencyFundStatus(efBalance, monthlyExpenses, assumptions.emergencyFundMonths);

    // Savings rate (retirement contributions / gross income)
    const retirementContributions = (data.savings || [])
      .filter((s) => ['401(k)', '403(b)', 'IRA', 'Roth IRA'].includes(getV(s.type)))
      .reduce((s, acc) => s + getV(acc.balance) * 0.05, 0); // rough proxy: 5% of balance as annual contribution
    const savingsRate = totalAnnualIncome > 0 ? retirementContributions / totalAnnualIncome : 0;

    // Key findings
    const findings = [];

    if (!data.insurance?.health?.hasInsurance) {
      findings.push({
        severity: 'critical',
        title: 'No Health Insurance',
        detail: 'Family lacks health insurance — a single medical event could be financially devastating.',
        icon: 'red',
      });
    }

    const lifeInsuranceTotal = (data.insurance?.life || []).reduce(
      (s, li) => s + (getV(li.amount) || 0),
      0
    );
    const lifeInsNeed = totalAnnualIncome * 10;
    if (lifeInsuranceTotal < lifeInsNeed) {
      findings.push({
        severity: 'high',
        title: 'Life Insurance Gap',
        detail: `Current coverage ${fmt.currency(lifeInsuranceTotal)} vs. recommended ${fmt.currency(lifeInsNeed)} (10x income).`,
        icon: 'red',
      });
    }

    if (efStatus.monthsCovered < 3) {
      findings.push({
        severity: 'high',
        title: 'Critical Emergency Fund Shortage',
        detail: `Only ${efStatus.monthsCovered.toFixed(1)} months covered. Target: ${assumptions.emergencyFundMonths} months (${fmt.currency(efStatus.target)}).`,
        icon: 'red',
      });
    } else if (efStatus.monthsCovered < assumptions.emergencyFundMonths) {
      findings.push({
        severity: 'medium',
        title: 'Emergency Fund Below Target',
        detail: `${efStatus.monthsCovered.toFixed(1)} months covered vs. ${assumptions.emergencyFundMonths}-month target. Gap: ${fmt.currency(efStatus.gap)}.`,
        icon: 'yellow',
      });
    }

    if (dti > 0.43) {
      findings.push({
        severity: 'high',
        title: 'High Debt-to-Income Ratio',
        detail: `DTI of ${fmt.percent(dti)} exceeds 43% — qualifies as overleveraged. Monthly debt: ${fmt.currency(monthlyDebtPayments)}.`,
        icon: 'red',
      });
    }

    const highRateDebts = (data.debts || []).filter((d) => (getV(d.apr) || 0) > 0.15);
    if (highRateDebts.length > 0) {
      const totalHighRate = highRateDebts.reduce((s, d) => s + getV(d.balance), 0);
      findings.push({
        severity: 'high',
        title: 'High-Interest Debt',
        detail: `${fmt.currency(totalHighRate)} in debt at rates above 15%. Immediate payoff priority.`,
        icon: 'red',
      });
    }

    if (data.taxes?.selfEmployed && !data.taxes?.hasQEP) {
      findings.push({
        severity: 'medium',
        title: 'Missing Quarterly Estimated Tax Payments',
        detail: 'Self-employed earner may face IRS underpayment penalties without quarterly payments.',
        icon: 'yellow',
      });
    }

    if (data.specialConsiderations?.some((sc) => sc.flag === 'uninvested_cash')) {
      findings.push({
        severity: 'high',
        title: 'Retirement Funds Sitting in Cash',
        detail: 'IRA/retirement funds in cash/money market lose significant growth to inflation and opportunity cost.',
        icon: 'red',
      });
    }

    // Positive findings
    if (netWorth > 100000) {
      findings.push({
        severity: 'positive',
        title: 'Positive Net Worth',
        detail: `Net worth of ${fmt.currency(netWorth)} provides a solid foundation.`,
        icon: 'green',
      });
    }

    if (efStatus.monthsCovered >= assumptions.emergencyFundMonths) {
      findings.push({
        severity: 'positive',
        title: 'Adequate Emergency Fund',
        detail: `${efStatus.monthsCovered.toFixed(1)} months of expenses covered — meets the ${assumptions.emergencyFundMonths}-month target.`,
        icon: 'green',
      });
    }

    findings.sort((a, b) => {
      const order = { critical: 0, high: 1, medium: 2, positive: 3 };
      return order[a.severity] - order[b.severity];
    });

    return {
      totalAnnualIncome,
      totalMonthlyGross,
      netWorth,
      totalAssets,
      totalLiabilities,
      dti,
      monthlyDebtPayments,
      efStatus,
      efBalance,
      monthlyExpenses,
      findings: findings.slice(0, 8),
    };
  }, [data, assumptions]);

  const dtiStatus = analysis.dti < 0.36 ? 'green' : analysis.dti < 0.43 ? 'yellow' : 'red';
  const efStatusColor =
    analysis.efStatus.status === 'adequate' ? 'green' :
    analysis.efStatus.status === 'partial' ? 'yellow' : 'red';
  const nwStatus = analysis.netWorth > 0 ? 'green' : analysis.netWorth > -50000 ? 'yellow' : 'red';

  return (
    <div>
      <h3 className="font-serif text-xl font-bold text-gold mb-4">Financial Snapshot</h3>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <MetricCard
          label="Net Worth"
          value={fmt.currency(analysis.netWorth)}
          status={nwStatus}
          sublabel={`Assets: ${fmt.currency(analysis.totalAssets)} | Liabilities: ${fmt.currency(analysis.totalLiabilities)}`}
          tooltip="Total assets minus total liabilities. Negative net worth means more owed than owned."
        />
        <MetricCard
          label="Gross Monthly Income"
          value={fmt.currency(analysis.totalMonthlyGross)}
          sublabel={`${fmt.currency(analysis.totalAnnualIncome)}/year combined`}
          tooltip="Combined gross income from all earners before taxes."
        />
        <MetricCard
          label="Debt-to-Income Ratio"
          value={fmt.percent(analysis.dti)}
          status={dtiStatus}
          sublabel={`${fmt.currency(analysis.monthlyDebtPayments)}/mo in payments`}
          tooltip="Monthly debt payments / gross monthly income. Under 36% is ideal; over 43% is concerning."
        />
        <MetricCard
          label="Emergency Fund"
          value={fmt.months(analysis.efStatus.monthsCovered * (30.5))}
          status={efStatusColor}
          sublabel={`${analysis.efStatus.monthsCovered.toFixed(1)} months covered (${fmt.currency(analysis.efBalance)})`}
          tooltip={`Target: ${data.assumptions?.emergencyFundMonths || 6} months = ${fmt.currency(analysis.efStatus.target)}`}
        />
      </div>

      {/* Assets vs Liabilities */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="card">
          <div className="card-header">Assets</div>
          <table className="data-table">
            <tbody>
              {(data.savings || []).map((s, i) => {
                const type = s.type?.value || s.type || 'Account';
                const balance = s.balance?.value || s.balance || 0;
                return (
                  <tr key={i}>
                    <td className="text-slate-300">{type}</td>
                    <td className="text-right font-semibold">{fmt.currency(balance)}</td>
                  </tr>
                );
              })}
              {data.housing?.owns && data.housing?.homeValue && (
                <tr>
                  <td className="text-slate-300">Primary Residence</td>
                  <td className="text-right font-semibold">
                    {fmt.currency(data.housing.homeValue?.value || data.housing.homeValue)}
                  </td>
                </tr>
              )}
              <tr className="border-t-2 border-gold">
                <td className="font-bold text-gold">Total Assets</td>
                <td className="text-right font-bold text-gold">{fmt.currency(analysis.totalAssets)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="card-header">Liabilities</div>
          <table className="data-table">
            <tbody>
              {(data.debts || []).map((d, i) => {
                const name = d.name?.value || d.name || 'Debt';
                const balance = d.balance?.value || d.balance || 0;
                const apr = d.apr?.value || d.apr || 0;
                return (
                  <tr key={i}>
                    <td className="text-slate-300">
                      {name}
                      <span className="text-xs text-slate-500 ml-1">({fmt.percent(apr)})</span>
                    </td>
                    <td className="text-right font-semibold">{fmt.currency(balance)}</td>
                  </tr>
                );
              })}
              <tr className="border-t-2 border-red-600">
                <td className="font-bold text-red-400">Total Liabilities</td>
                <td className="text-right font-bold text-red-400">{fmt.currency(analysis.totalLiabilities)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Key Findings */}
      <div className="card">
        <div className="card-header">Key Findings &amp; Action Items</div>
        <div className="space-y-2">
          {analysis.findings.length === 0 && (
            <p className="text-slate-400 text-sm">No major issues detected. Review each tab for detailed analysis.</p>
          )}
          {analysis.findings.map((f, i) => {
            const Icon = f.icon === 'red' ? XCircle : f.icon === 'yellow' ? AlertTriangle : CheckCircle;
            const iconCls = f.icon === 'red' ? 'text-red-400' : f.icon === 'yellow' ? 'text-yellow-400' : 'text-green-400';
            const bgCls = f.icon === 'red' ? 'bg-red-950 border-red-800' : f.icon === 'yellow' ? 'bg-yellow-950 border-yellow-800' : 'bg-green-950 border-green-800';
            return (
              <div key={i} className={`flex gap-2 p-2 rounded border ${bgCls}`}>
                <Icon size={16} className={`${iconCls} flex-shrink-0 mt-0.5`} />
                <div>
                  <span className="font-semibold text-sm">{f.title}: </span>
                  <span className="text-sm text-slate-300">{f.detail}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Family Profile */}
      {(data.familyMembers || []).length > 0 && (
        <div className="card mt-4">
          <div className="card-header">Family Profile</div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
            {(data.familyMembers || []).map((m, i) => (
              <div key={i} className="p-2 bg-[#0f1724] rounded border border-[#2d4070]">
                <div className="font-semibold text-sm text-white">{m.name}</div>
                <div className="text-xs text-slate-400">Age {m.age} · <span className="capitalize">{m.role}</span></div>
                {m.employment && <div className="text-xs text-slate-500 mt-0.5">{m.employment}</div>}
                {m.salary?.value > 0 && (
                  <div className="text-xs text-gold mt-0.5 font-semibold">{fmt.currency(m.salary.value)}/yr</div>
                )}
                {m.employmentType && (
                  <div className="text-xs mt-0.5">
                    <span className={`px-1 py-0.5 rounded text-xs font-semibold ${
                      m.employmentType === 'self_employed' || m.employmentType === 'contractor'
                        ? 'bg-amber-900 text-amber-200'
                        : m.employmentType === 'retired'
                        ? 'bg-blue-900 text-blue-200'
                        : m.employmentType === 'student' || m.employmentType === 'minor'
                        ? 'bg-slate-700 text-slate-300'
                        : 'bg-green-900 text-green-200'
                    }`}>
                      {m.employmentType?.replace(/_/g, ' ')}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Goals Progress Tracker */}
      {(data.goals || []).length > 0 && (
        <div className="card mt-4">
          <div className="card-header">Goals Progress Tracker</div>
          <div className="space-y-2">
            {(data.goals || []).map((goal, i) => {
              let status = 'yellow';
              let statusText = 'Needs Attention';
              let detail = '';

              const totalDebt = (data.debts || []).reduce((s, d) => s + getV(d.balance), 0);
              const hasRetirement = (data.savings || []).some((s) =>
                ['401(k)', '403(b)', 'IRA', 'Roth IRA', 'SEP-IRA'].includes(getV(s.type))
              );
              const has529 = (data.savings || []).some((s) => getV(s.type) === '529 Plan');

              switch (goal.category) {
                case 'retirement':
                  status = hasRetirement ? 'yellow' : 'red';
                  statusText = hasRetirement ? 'In Progress' : 'Not Started';
                  detail = hasRetirement
                    ? 'Retirement accounts exist — see Savings & Investing tab for gap analysis'
                    : 'No retirement accounts found — immediate action needed';
                  break;
                case 'debt_payoff':
                  status = totalDebt > 50000 ? 'red' : totalDebt > 10000 ? 'yellow' : 'green';
                  statusText = totalDebt > 50000 ? 'High Priority' : totalDebt > 10000 ? 'In Progress' : 'Manageable';
                  detail = `${fmt.currency(totalDebt)} total remaining — see Debt Analysis tab for payoff strategy`;
                  break;
                case 'savings':
                case 'emergency':
                  status = analysis.efStatus.monthsCovered < 3 ? 'red' : analysis.efStatus.monthsCovered < assumptions.emergencyFundMonths ? 'yellow' : 'green';
                  statusText = analysis.efStatus.monthsCovered < 3 ? 'Critical Gap' : analysis.efStatus.monthsCovered < assumptions.emergencyFundMonths ? 'Building' : 'Met';
                  detail = `${analysis.efStatus.monthsCovered.toFixed(1)} of ${assumptions.emergencyFundMonths} months covered (${fmt.currency(analysis.efBalance)} saved)`;
                  break;
                case 'education':
                  status = has529 ? 'yellow' : 'red';
                  statusText = has529 ? 'In Progress' : 'Not Started';
                  detail = has529 ? '529 plan exists — see Savings tab for funding gap analysis' : 'No 529 plan found — start contributions now for compounding benefit';
                  break;
                case 'homeownership':
                  status = data.housing?.owns ? 'green' : 'yellow';
                  statusText = data.housing?.owns ? 'Achieved' : 'Planning';
                  detail = data.housing?.owns ? 'Currently a homeowner — focus on building equity' : 'Currently renting — plan for down payment savings';
                  break;
                case 'insurance':
                  const hasGaps = !data.insurance?.health?.hasInsurance || !data.insurance?.disability?.hasLongTerm;
                  status = hasGaps ? 'red' : 'green';
                  statusText = hasGaps ? 'Coverage Gaps' : 'Covered';
                  detail = hasGaps ? 'Insurance gaps identified — see Insurance tab for details' : 'Core coverage in place';
                  break;
                default:
                  status = 'yellow';
                  statusText = 'Review Needed';
                  detail = 'Evaluate in context of full financial plan';
              }

              const categoryLabels = {
                retirement: 'Retirement', education: 'Education Funding', debt_payoff: 'Debt Elimination',
                homeownership: 'Homeownership', insurance: 'Insurance Coverage', savings: 'Emergency Savings',
                emergency: 'Emergency Fund', lifestyle: 'Lifestyle Goal', special_needs: 'Special Needs',
                eldercare: 'Eldercare Planning', other: 'Other Goal',
              };

              const borderColor = status === 'green' ? 'border-green-700' : status === 'red' ? 'border-red-700' : 'border-yellow-700';
              const bgColor = status === 'green' ? 'bg-green-950' : status === 'red' ? 'bg-red-950' : 'bg-yellow-950';
              const badgeColor = status === 'green' ? 'bg-green-700' : status === 'red' ? 'bg-red-700' : 'bg-yellow-700';
              const Icon = status === 'green' ? CheckCircle : status === 'red' ? XCircle : AlertTriangle;
              const iconCls = status === 'green' ? 'text-green-400' : status === 'red' ? 'text-red-400' : 'text-yellow-400';

              return (
                <div key={i} className={`flex items-start gap-3 p-2 rounded border ${borderColor} ${bgColor}`}>
                  <Icon size={15} className={`${iconCls} flex-shrink-0 mt-0.5`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-white">{categoryLabels[goal.category] || goal.category}</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded font-bold ${badgeColor} text-white`}>{statusText}</span>
                      {goal.source === 'FROM_CASE' && <span className="text-xs text-slate-500">stated in case</span>}
                    </div>
                    {goal.text && <div className="text-xs text-slate-400 mt-0.5 italic">"{goal.text}"</div>}
                    <div className="text-xs text-slate-300 mt-0.5">{detail}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
