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
    </div>
  );
}
