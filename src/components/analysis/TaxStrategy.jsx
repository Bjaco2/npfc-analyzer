import { useMemo } from 'react';
import { fmt } from '../../utils/formatters';
import { effectiveTaxRate, selfEmploymentTax } from '../../utils/calculations';
import { TAX_BRACKETS_2024_MFJ, TAX_BRACKETS_2024_SINGLE, CONTRIBUTION_LIMITS_2024 } from '../../data/assumptions';
import Tooltip from '../ui/Tooltip';

export default function TaxStrategy({ data, assumptions }) {
  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj) || 0;

  const filingStatus = data.taxes?.filingStatus || 'mfj';
  const brackets = filingStatus === 'mfj' ? TAX_BRACKETS_2024_MFJ : TAX_BRACKETS_2024_SINGLE;
  const standardDeduction = filingStatus === 'mfj' ? 29200 : 14600;

  const totalGross = (data.income || []).reduce((s, i) => s + getV(i.annual), 0);

  const taxCalc = useMemo(() => {
    return effectiveTaxRate(totalGross, filingStatus, brackets);
  }, [totalGross, filingStatus, brackets]);

  const seIncome = useMemo(() => {
    return (data.income || [])
      .filter((i) => getV(i.type) === 'Self-Employment' || i.isContractor)
      .reduce((s, i) => s + getV(i.annual), 0);
  }, [data]);

  const seTaxCalc = useMemo(() => {
    if (seIncome === 0) return null;
    return selfEmploymentTax(seIncome);
  }, [seIncome]);

  const refundAmount = getV(data.taxes?.refundAmount);
  const owedAmount = getV(data.taxes?.owedAmount);

  // Tax-advantaged accounts
  const primaryMember = data.familyMembers?.find((m) => m.role === 'Primary');
  const primaryAge = primaryMember?.age || 45;
  const is50Plus = primaryAge >= 50;

  const taxAdvantaged = [];
  if (seIncome > 0) {
    const sepMax = Math.min(seIncome * 0.25, 69000);
    taxAdvantaged.push({
      account: 'SEP-IRA',
      limit: sepMax,
      taxBenefit: `${fmt.currency(sepMax * taxCalc.marginalRate)} federal tax savings`,
      note: 'For self-employed: 25% of net self-employment income up to $69,000',
      priority: 'HIGH',
    });
  }
  taxAdvantaged.push({
    account: `401(k) / 403(b)${is50Plus ? ' (catch-up)' : ''}`,
    limit: is50Plus ? CONTRIBUTION_LIMITS_2024.k401CatchUp : CONTRIBUTION_LIMITS_2024.k401,
    taxBenefit: `${fmt.currency((is50Plus ? CONTRIBUTION_LIMITS_2024.k401CatchUp : CONTRIBUTION_LIMITS_2024.k401) * taxCalc.marginalRate)} federal tax savings`,
    note: is50Plus ? 'Age 50+ allows extra $7,500 catch-up contribution' : '',
    priority: 'HIGH',
  });
  taxAdvantaged.push({
    account: `Traditional IRA${is50Plus ? ' (catch-up)' : ''}`,
    limit: is50Plus ? CONTRIBUTION_LIMITS_2024.iraCatchUp : CONTRIBUTION_LIMITS_2024.ira,
    taxBenefit: `${fmt.currency((is50Plus ? CONTRIBUTION_LIMITS_2024.iraCatchUp : CONTRIBUTION_LIMITS_2024.ira) * taxCalc.marginalRate)} tax savings`,
    note: 'Deductibility phases out at higher incomes. Consider Roth IRA or Backdoor Roth.',
    priority: 'MEDIUM',
  });
  if (data.insurance?.health?.type === 'HDHP') {
    taxAdvantaged.push({
      account: 'HSA (Health Savings Account)',
      limit: filingStatus === 'mfj' ? CONTRIBUTION_LIMITS_2024.hsa_family : CONTRIBUTION_LIMITS_2024.hsa_individual,
      taxBenefit: 'Triple tax advantage — contributions, growth, and qualified withdrawals all tax-free',
      note: 'HDHP enrollment required. Best used as "stealth IRA" — invest and let grow.',
      priority: 'HIGH',
    });
  }

  // Itemized deduction estimate
  const mortgageInterest = (data.debts || [])
    .filter((d) => getV(d.name)?.toLowerCase().includes('mortgage'))
    .reduce((s, d) => {
      const balance = getV(d.balance);
      const rate = getV(d.apr);
      return s + (balance * rate);
    }, 0);

  const stateIncomeTax = totalGross * 0.05;
  const stateSalesTax = 5000; // rough estimate
  const saltDeduction = Math.min(10000, stateIncomeTax + stateSalesTax);

  const charitableText = data.rawText || '';
  const charitableMatch = charitableText.match(/\$([0-9,]+)\s*(?:\/year|per year|annually)?[^.]*?(?:donat|charit|church|alma mater)/i);
  const charitable = charitableMatch ? parseFloat(charitableMatch[1].replace(/,/g, '')) : 0;

  const itemizedTotal = mortgageInterest + saltDeduction + charitable;
  const itemizingBeneficial = itemizedTotal > standardDeduction;
  const deductionDiff = Math.abs(itemizedTotal - standardDeduction);

  // Withholding analysis
  const expectedTax = taxCalc.tax + (seTaxCalc?.seTax || 0);
  const withholdingAnalysis = () => {
    if (data.taxes?.refundOrOwed === 'refund' && refundAmount) {
      return {
        status: 'over',
        amount: refundAmount,
        message: `Over-withheld by ${fmt.currency(refundAmount)}. This is an interest-free loan to the IRS. Adjust W-4 to decrease withholding by ${fmt.currency(refundAmount / 12)}/month.`,
      };
    }
    if (data.taxes?.refundOrOwed === 'owed' && owedAmount) {
      return {
        status: 'under',
        amount: owedAmount,
        message: `Under-withheld by ${fmt.currency(owedAmount)}. Risk of underpayment penalty. Increase withholding ${fmt.currency(owedAmount / 12)}/month or make Q4 estimated payment.`,
      };
    }
    return { status: 'unknown', amount: 0, message: 'No withholding data available. Review last year\'s return.' };
  };

  const withholding = withholdingAnalysis();

  return (
    <div>
      <h3 className="font-serif text-xl font-bold text-gold mb-4">Tax Strategy</h3>

      {/* Tax Rate Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <div className="card text-center">
          <div className="text-xs text-slate-400 mb-1">Gross Income</div>
          <div className="text-xl font-bold">{fmt.currency(totalGross)}</div>
          <div className="text-xs text-slate-500">{filingStatus === 'mfj' ? 'Married Filing Jointly' : 'Single'}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-slate-400 mb-1">Estimated Federal Tax</div>
          <div className="text-xl font-bold text-red-400">{fmt.currency(taxCalc.tax)}</div>
          <div className="text-xs text-slate-500">effective: {fmt.percent(taxCalc.effectiveRate)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-slate-400 mb-1">Marginal Tax Bracket</div>
          <div className="text-xl font-bold text-yellow-400">{fmt.percent(taxCalc.marginalRate)}</div>
          <div className="text-xs text-slate-500">marginal rate</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-slate-400 mb-1">Taxable Income</div>
          <div className="text-xl font-bold">{fmt.currency(taxCalc.taxableIncome)}</div>
          <div className="text-xs text-slate-500">after std. deduction {fmt.currency(standardDeduction)}</div>
        </div>
      </div>

      {/* Withholding Analysis */}
      <div className={`card mb-4 border-l-4 ${withholding.status === 'over' ? 'border-yellow-500' : withholding.status === 'under' ? 'border-red-500' : 'border-navy-light'}`}>
        <div className="card-header">Withholding Analysis</div>
        <div className="flex items-start gap-3">
          <div className={`text-2xl font-bold ${withholding.status === 'over' ? 'text-yellow-400' : withholding.status === 'under' ? 'text-red-400' : 'text-slate-400'}`}>
            {withholding.status === 'over' ? 'OVER' : withholding.status === 'under' ? 'UNDER' : '?'}
          </div>
          <div>
            <div className="text-sm text-slate-300">{withholding.message}</div>
            {withholding.status !== 'unknown' && (
              <div className="mt-1 text-xs text-slate-500">
                Action: Update W-4 Form with employer. Use IRS Tax Withholding Estimator at irs.gov/W4App
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Self-Employment Tax */}
      {seTaxCalc && (
        <div className="card mb-4">
          <div className="card-header">Self-Employment Tax Analysis</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm mb-3">
            <div>
              <div className="text-xs text-slate-400">SE Net Income</div>
              <div className="font-bold">{fmt.currency(seIncome)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">SE Tax (15.3%)</div>
              <div className="font-bold text-red-400">{fmt.currency(seTaxCalc.seTax)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Deductible Half</div>
              <div className="font-bold text-green-400">-{fmt.currency(seTaxCalc.halfSETax)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Net SE Tax Burden</div>
              <div className="font-bold">{fmt.currency(seTaxCalc.seTax - seTaxCalc.halfSETax)}</div>
            </div>
          </div>
          <div className="p-2 bg-[#0f1724] rounded text-xs text-slate-300 space-y-1">
            <div>• Quarterly estimated payments due: Apr 15, Jun 17, Sep 16, Jan 15</div>
            <div>• Safe harbor: pay 100% of prior year tax (or 110% if prior AGI &gt; $150k)</div>
            <div>• SEP-IRA contribution reduces taxable income AND SE tax base</div>
            <div>• Annual SE tax bill (approx): {fmt.currency(seTaxCalc.seTax)}</div>
          </div>
        </div>
      )}

      {/* Standard vs. Itemized */}
      <div className="card mb-4">
        <div className="card-header">Standard vs. Itemized Deductions</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="text-sm font-semibold mb-2">Standard Deduction</div>
            <div className="text-2xl font-bold text-white">{fmt.currency(standardDeduction)}</div>
            <div className="text-xs text-slate-400">({filingStatus === 'mfj' ? 'Married Filing Jointly' : 'Single'}, 2024)</div>
          </div>
          <div>
            <div className="text-sm font-semibold mb-2">Estimated Itemized Deductions</div>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">Mortgage interest (est.):</span>
                <span>{fmt.currency(mortgageInterest)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">SALT (capped at $10k):</span>
                <span>{fmt.currency(saltDeduction)}</span>
              </div>
              {charitable > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Charitable contributions:</span>
                  <span>{fmt.currency(charitable)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold border-t border-[#2d4070] pt-1">
                <span>Total Itemized:</span>
                <span className={itemizingBeneficial ? 'text-green-400' : 'text-slate-300'}>{fmt.currency(itemizedTotal)}</span>
              </div>
            </div>
          </div>
        </div>
        <div className={`mt-3 p-2 rounded border text-sm ${itemizingBeneficial ? 'border-green-700 bg-green-950 text-green-300' : 'border-[#2d4070] text-slate-400'}`}>
          {itemizingBeneficial
            ? `ITEMIZE: Saves ${fmt.currency(deductionDiff * taxCalc.marginalRate)} in taxes vs. taking standard deduction.`
            : `STANDARD DEDUCTION wins by ${fmt.currency(deductionDiff)}. No itemizing benefit at current deduction levels.`
          }
        </div>
      </div>

      {/* Tax-Advantaged Contributions */}
      <div className="card mb-4">
        <div className="card-header">Tax-Advantaged Account Opportunities</div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Account</th>
              <th className="text-right">2024 Limit</th>
              <th>Tax Benefit</th>
              <th>Priority</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {taxAdvantaged.map((a, i) => (
              <tr key={i}>
                <td className="font-semibold">{a.account}</td>
                <td className="text-right">{fmt.currency(a.limit)}</td>
                <td className="text-green-400 text-sm">{a.taxBenefit}</td>
                <td>
                  <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                    a.priority === 'HIGH' ? 'bg-red-900 text-red-200' : 'bg-amber-900 text-amber-200'
                  }`}>{a.priority}</span>
                </td>
                <td className="text-xs text-slate-400">{a.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Special Tax Flags */}
      {(data.taxes?.hasCARESIssue || data.taxes?.isPSLF) && (
        <div className="card">
          <div className="card-header">Special Tax Considerations</div>
          <div className="space-y-2">
            {data.taxes?.hasCARESIssue && (
              <div className="p-3 bg-red-950 border border-red-700 rounded text-sm">
                <div className="font-bold text-red-400 mb-1">CARES Act Withdrawal Issue</div>
                <div className="text-slate-300">
                  CARES Act allowed penalty-free retirement distributions in 2020, taxable over 3 years. If the repayment was not completed by the deadline or taxes were not properly reported on 2020-2022 returns, amended returns (Form 1040-X) may be required. Consult a CPA to review prior returns and correct any errors before IRS notices are received.
                </div>
              </div>
            )}
            {data.taxes?.isPSLF && (
              <div className="p-3 bg-blue-950 border border-blue-700 rounded text-sm">
                <div className="font-bold text-blue-400 mb-1">Public Service Loan Forgiveness (PSLF)</div>
                <div className="text-slate-300">
                  PSLF forgiveness is tax-free under current law. Maximize this benefit: do NOT pay extra on student loans if PSLF-eligible. Stay on income-driven repayment (IBR, PAYE, SAVE) to minimize payments. Forgiven amount will not be included in taxable income. Submit PSLF Employment Certification Form annually to track progress.
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
