import { useMemo } from 'react';
import { fmt } from '../../utils/formatters';
import { futureValue, pmiRemovalAnalysis } from '../../utils/calculations';
import { AlertTriangle, TrendingUp, DollarSign, Shield, BookOpen, Heart } from 'lucide-react';

const ICONS = {
  self_employment: DollarSign,
  cares_act: AlertTriangle,
  pslf: BookOpen,
  pmi: TrendingUp,
  inheritance: DollarSign,
  immigration: Shield,
  no_health_ins: Heart,
  guardianship: Heart,
  eldercare: Heart,
  pension: TrendingUp,
  concentrated_position: AlertTriangle,
  hsa: DollarSign,
  predatory_loan: AlertTriangle,
  teacher_retirement: BookOpen,
  uninvested_cash: TrendingUp,
  chip: Heart,
};

export default function SpecialConsiderations({ data, assumptions }) {
  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj) || 0;

  const totalAnnualIncome = (data.income || []).reduce((s, i) => s + getV(i.annual), 0);
  const primaryMember = data.familyMembers?.find((m) => m.role === 'Primary');
  const primaryAge = primaryMember?.age || 45;

  const considerations = useMemo(() => {
    const items = [];
    const flags = data.specialConsiderations || [];
    const text = data.rawText || '';

    flags.forEach((flag) => {
      const item = { ...flag };

      switch (flag.flag) {
        case 'self_employment': {
          const seIncome = (data.income || [])
            .filter((i) => getV(i.type) === 'Self-Employment' || i.isContractor)
            .reduce((s, i) => s + getV(i.annual), 0);
          const seTax = seIncome * 0.153 * 0.9235;
          const sepMax = Math.min(seIncome * 0.25, 69000);
          item.details = [
            `Self-employment tax: ${fmt.currency(seTax)}/year (15.3% on 92.35% of net earnings)`,
            `Quarterly estimated payments required: ~${fmt.currency(seTax / 4)}/quarter`,
            `SEP-IRA opportunity: up to ${fmt.currency(sepMax)}/year fully deductible`,
            `Deductible business expenses reduce both income tax AND self-employment tax`,
            `Consider S-Corp election if SE income exceeds $80,000 (can save FICA taxes)`,
          ];
          item.severity = 'medium';
          break;
        }

        case 'cares_act': {
          item.details = [
            'CARES Act 2020 allowed penalty-free retirement distributions, taxable over 3 years',
            'If repayment was incomplete, IRS may issue notices for underpaid taxes from 2020-2022',
            'Recommended action: Hire CPA to review all three prior-year returns',
            'File Form 1040-X (amended return) for any year with incorrect treatment',
            'Do not wait for IRS notice — proactively correct before penalties and interest compound',
          ];
          item.severity = 'critical';
          break;
        }

        case 'pslf': {
          const studentLoan = (data.debts || []).find((d) => getV(d.name)?.toLowerCase().includes('student'));
          const loanBalance = getV(studentLoan?.balance) || 0;
          item.details = [
            `Student loan balance (${fmt.currency(loanBalance)}) may be forgiven tax-free via PSLF after 10 years`,
            'Requirements: 501(c)(3) employer, 10 years (120 qualifying payments), income-driven repayment plan',
            'DO NOT make extra payments on student loans if PSLF-eligible — forgiveness is tax-free',
            'Submit PSLF Employment Certification Form (ECF) annually to FedLoan Servicing',
            'Enroll in SAVE/PAYE plan to minimize monthly payments and maximize forgiveness amount',
          ];
          item.severity = 'high';
          break;
        }

        case 'pmi': {
          const mortgageBalance = getV(data.housing?.mortgageBalance);
          const homeValue = getV(data.housing?.homeValue);
          const pmiAmount = getV(data.housing?.pmiAmount) || 150;
          if (mortgageBalance && homeValue) {
            const analysis = pmiRemovalAnalysis(mortgageBalance, homeValue, pmiAmount);
            item.details = [
              `Current LTV: ${(analysis.currentLTV * 100).toFixed(1)}% (need 80% to remove PMI)`,
              `Amount needed to reach 80% LTV: ${fmt.currency(analysis.amountNeededToRemovePMI)}`,
              `PMI savings when removed: ${fmt.currency(analysis.annualPMISavings)}/year`,
              `Request PMI cancellation when balance reaches ${fmt.currency(homeValue * 0.80)} (write to lender)`,
              `PMI auto-cancels at 78% LTV under Homeowners Protection Act`,
            ];
          } else {
            item.details = ['Review mortgage statement to determine LTV and PMI removal timeline'];
          }
          item.severity = 'medium';
          break;
        }

        case 'concentrated_position': {
          const stockMatch = text.match(/([0-9,]+)\s+shares?[^$]*?\$([0-9,]+)/i);
          const stockValue = stockMatch ? parseFloat(stockMatch[2].replace(/,/g, '')) : 70000;
          const costBasis = stockValue * 0.12; // rough low basis assumption
          const ltcgRate = totalAnnualIncome > 553850 ? 0.20 : totalAnnualIncome > 94050 ? 0.15 : 0;
          const taxLiability = (stockValue - costBasis) * ltcgRate;
          item.details = [
            `Concentrated stock creates unsystematic (company-specific) risk`,
            `Long-term capital gains tax liability (${(ltcgRate * 100).toFixed(0)}% rate): ${fmt.currency(taxLiability)}`,
            `Strategy options: (1) Diversify gradually over 3-5 years to spread tax liability`,
            `(2) Charitable donation of appreciated shares — deduct FMV, avoid capital gains`,
            `(3) Donor-Advised Fund (DAF) — contribute shares, get deduction now, grant over time`,
            `(4) Qualified Opportunity Zone investment to defer/reduce gains`,
          ];
          item.severity = 'medium';
          break;
        }

        case 'uninvested_cash': {
          const cashAccounts = (data.savings || [])
            .filter((s) => ['IRA', '401(k)', '403(b)'].includes(getV(s.type)))
            .reduce((s, a) => s + getV(a.balance), 0);
          const yearsToRetirement = Math.max(1, (assumptions.defaultRetirementAge || 67) - primaryAge);
          const projectedIfInvested = futureValue(cashAccounts, assumptions.stockReturn, yearsToRetirement, 0);
          const projectedIfCash = futureValue(cashAccounts, 0.001, yearsToRetirement, 0);
          const opportunityCost = projectedIfInvested - projectedIfCash;
          item.details = [
            `Retirement funds in cash/money market earn ~0.1% while inflation runs ~3%`,
            `Opportunity cost over ${yearsToRetirement} years: ${fmt.currency(opportunityCost)}`,
            `Immediate action: Transfer to age-appropriate target-date fund or diversified portfolio`,
            `Rule of thumb: subtract age from 110 for stock allocation (age ${primaryAge} → ${110 - primaryAge}% stocks)`,
            `Target-date funds (e.g., "2045 Fund") automatically rebalance as retirement approaches`,
          ];
          item.severity = 'critical';
          break;
        }

        case 'eldercare': {
          item.details = [
            'Eldercare costs: in-home care $4,000-$8,000/mo; assisted living $4,500-$7,000/mo; nursing home $8,000-$12,000/mo',
            'Dependent parent may qualify for dependent deduction if income < $5,050 and family provides >50% support',
            'Medical expenses for elderly dependent may be deductible if itemizing (7.5% AGI floor)',
            'Long-term care insurance should be evaluated NOW — premiums increase dramatically with age',
            'Caregiver credit (Form 2441) available for eldercare expenses in some situations',
          ];
          item.severity = 'high';
          break;
        }

        case 'no_health_ins': {
          const familySize = (data.familyMembers || []).length;
          item.details = [
            'CRITICAL: Uninsured family faces potential catastrophic financial loss from medical event',
            'ACA marketplace plans: use HealthCare.gov to check premiums and subsidy eligibility',
            'CHIP: children in families earning up to 200-300% FPL ($52,200-$78,300 for family of 4) may qualify',
            'Community health centers offer sliding-scale fees as interim solution',
            `Estimated annual premium (marketplace, family of ${familySize}): $6,000-$14,400/year`,
            'Open enrollment: Nov 1 - Jan 15; special enrollment if qualifying life event',
          ];
          item.severity = 'critical';
          break;
        }

        case 'guardianship': {
          const ward = (data.familyMembers || []).find((m) => m.role === 'Other' || (m.age < 18 && m.name !== primaryMember?.name));
          item.details = [
            'Legal guardianship creates financial obligations including education, healthcare, and support',
            'Estate planning is critical: update will, designate successor guardian, update beneficiaries',
            'Ward may qualify for child tax credit ($2,000/child under 17) if household income qualifies',
            'ABLE account if ward has disability (before age 26): tax-advantaged savings for disability expenses',
            'Trust funds for wards should be professionally managed and invested per prudent investor standard',
            'Consider life insurance on guardian to ensure continued support if guardian passes',
          ];
          item.severity = 'medium';
          break;
        }

        case 'teacher_retirement': {
          item.details = [
            'State teacher retirement system (TRS/STRS/PERS) may affect Social Security via WEP/GPO',
            'Windfall Elimination Provision (WEP): reduces SS benefit for workers with pension not covered by SS',
            'Government Pension Offset (GPO): reduces SS spousal/survivor benefit',
            'Pension vesting: ensure fully vested before early retirement — partial vesting forfeits benefits',
            'Pension vs. 403(b): model both scenarios at retirement age before deciding to leave teaching',
            'Social Security statement: request estimate at ssa.gov to see projected benefit with WEP adjustment',
          ];
          item.severity = 'medium';
          break;
        }

        default:
          item.details = [flag.description];
          item.severity = 'low';
      }

      items.push(item);
    });

    return items.sort((a, b) => {
      const order = { critical: 0, high: 1, medium: 2, low: 3 };
      return (order[a.severity] || 3) - (order[b.severity] || 3);
    });
  }, [data, assumptions]);

  const severityConfig = {
    critical: { bg: 'bg-red-950', border: 'border-red-700', badge: 'bg-red-700 text-white', dot: 'bg-red-500' },
    high: { bg: 'bg-orange-950', border: 'border-orange-700', badge: 'bg-orange-700 text-white', dot: 'bg-orange-500' },
    medium: { bg: 'bg-yellow-950', border: 'border-yellow-800', badge: 'bg-yellow-700 text-white', dot: 'bg-yellow-500' },
    low: { bg: 'bg-[#1B2A4A]', border: 'border-[#2d4070]', badge: 'bg-[#2d4070] text-white', dot: 'bg-blue-500' },
  };

  return (
    <div>
      <h3 className="font-serif text-xl font-bold text-gold mb-4">Special Considerations</h3>

      {considerations.length === 0 ? (
        <div className="card">
          <p className="text-slate-400 text-sm">
            No special considerations flagged. Review the parsed case text for any unique issues.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {considerations.map((item, i) => {
            const cfg = severityConfig[item.severity] || severityConfig.low;
            const Icon = ICONS[item.flag] || AlertTriangle;

            return (
              <div key={i} className={`p-4 rounded-lg border ${cfg.bg} ${cfg.border}`}>
                <div className="flex items-start gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${cfg.badge}`}>
                    <Icon size={16} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="font-serif font-bold text-white">{item.label}</h4>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase ${cfg.badge}`}>
                        {item.severity}
                      </span>
                    </div>
                    <p className="text-sm text-slate-400 mb-2">{item.description}</p>
                    <ul className="space-y-1">
                      {(item.details || []).map((detail, j) => (
                        <li key={j} className="flex items-start gap-2 text-sm text-slate-300">
                          <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${cfg.dot}`} />
                          {detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
