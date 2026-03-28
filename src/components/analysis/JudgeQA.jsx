import { useState, useMemo } from 'react';
import { fmt } from '../../utils/formatters';
import { avalanchePayoff, futureValue, emergencyFundStatus, effectiveTaxRate } from '../../utils/calculations';
import { TAX_BRACKETS_2024_MFJ, TAX_BRACKETS_2024_SINGLE } from '../../data/assumptions';
import { Copy, ChevronDown, ChevronRight } from 'lucide-react';

function buildQA(data, assumptions) {
  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj) || 0;
  const totalAnnualIncome = (data.income || []).reduce((s, i) => s + getV(i.annual), 0);
  const totalDebts = (data.debts || []).reduce((s, d) => s + getV(d.balance), 0);
  const debts = (data.debts || []).map((d) => ({
    name: getV(d.name), balance: getV(d.balance), apr: getV(d.apr), minPayment: getV(d.minPayment),
  }));

  const efBalance = (data.savings || [])
    .filter((s) => ['Emergency Fund/Cash', 'Checking/Savings'].includes(getV(s.type)))
    .reduce((s, a) => s + getV(a.balance), 0);
  const monthlyExpenses = totalAnnualIncome * 0.75 / 12;
  const efStatus = emergencyFundStatus(efBalance, monthlyExpenses, assumptions.emergencyFundMonths);

  const primaryMember = data.familyMembers?.find((m) => m.role === 'Primary') || {};
  const primaryAge = primaryMember.age || 45;
  const retirementGoal = data.goals?.find((g) => g.category === 'retirement');
  const retireAge = retirementGoal?.targetAge || 67;
  const yearsToRetirement = Math.max(1, retireAge - primaryAge);

  const totalRetirement = (data.savings || [])
    .filter((s) => ['401(k)', '403(b)', 'IRA', 'Roth IRA'].includes(getV(s.type)))
    .reduce((s, a) => s + getV(a.balance), 0);
  const projectedRetirement = futureValue(totalRetirement, 0.07, yearsToRetirement, totalAnnualIncome * 0.06 / 12);

  const avalanche = avalanchePayoff(debts, 300);
  const avalancheBase = avalanchePayoff(debts, 0);
  const interestSaved = avalancheBase.totalInterest - avalanche.totalInterest;

  const brackets = data.taxes?.filingStatus === 'single' ? TAX_BRACKETS_2024_SINGLE : TAX_BRACKETS_2024_MFJ;
  const taxCalc = effectiveTaxRate(totalAnnualIncome, data.taxes?.filingStatus || 'mfj', brackets);

  const lifeInsTotal = (data.insurance?.life || []).reduce((s, li) => s + getV(li.amount), 0);
  const lifeNeed = totalAnnualIncome * yearsToRetirement;
  const lifeGap = Math.max(0, lifeNeed - lifeInsTotal);

  const highRateDebts = debts.filter((d) => d.apr > 0.15);
  const children = (data.familyMembers || []).filter((m) => m.role === 'Child');

  const qa = [];

  // Emergency Fund
  qa.push({
    category: 'Emergency Fund',
    q: `Why do you prioritize the emergency fund before paying down debt?`,
    a: `We recommend building the emergency fund to ${fmt.currency(efStatus.target)} first because it breaks the debt cycle. Right now they have ${fmt.currency(efBalance)}, which is only ${efStatus.monthsCovered.toFixed(1)} months of expenses. Without an emergency fund, the next car repair or medical bill goes on a credit card — adding to the debt problem they're trying to solve. The mathematical cost of this "insurance policy" is low compared to the risk of going deeper into high-interest debt.`,
  });

  qa.push({
    category: 'Emergency Fund',
    q: `What if they can't afford to build both an emergency fund AND pay off debt simultaneously?`,
    a: `We recommend a "starter" emergency fund of ${fmt.currency(1000)} first as a minimum buffer, then redirect 100% of extra cash to high-interest debt elimination, then build the full ${assumptions.emergencyFundMonths}-month fund. The math: allocating ${fmt.currency(Math.round(efStatus.gap / 6))}/month closes the gap in 6 months. If the budget is that tight, we'd need to find expense cuts — the budget section shows potential savings in discretionary spending.`,
  });

  // Debt Strategy
  if (highRateDebts.length > 0) {
    qa.push({
      category: 'Debt Strategy',
      q: `Why are you recommending the avalanche method over the snowball method?`,
      a: `The avalanche method targets highest interest rate first, saving ${fmt.currency(interestSaved)} compared to minimum payments only. Over ${fmt.months(avalanche.months)} of payoff, that's real money. However, we acknowledge that the snowball method has psychological benefits — quick wins maintain motivation. For this family, we lean avalanche because the high-rate balances (${highRateDebts.map((d) => `${d.name} at ${fmt.percent(d.apr)}`).join(', ')}) are accumulating significant interest daily.`,
    });
  }

  if (totalDebts > 0) {
    qa.push({
      category: 'Debt Strategy',
      q: `Should they invest while paying off debt, or pay all debt first?`,
      a: `It depends on the rate. Our rule: always capture employer match first (guaranteed 50-100% return), then attack debt above 7% APR, then invest for debt below 5% (since long-term market return is ~7%). For this family: capture employer match → pay off ${highRateDebts.length > 0 ? highRateDebts[0].name + ' at ' + fmt.percent(highRateDebts[0].apr) : 'high-rate debt'} → then invest beyond the match. Paying ${fmt.currency(totalDebts)} in debt at an average rate of ${fmt.percent(debts.reduce((s, d) => s + d.apr * d.balance, 0) / Math.max(1, totalDebts))} is a guaranteed return equal to that rate.`,
    });
  }

  // Insurance
  qa.push({
    category: 'Insurance',
    q: `How did you calculate the life insurance need?`,
    a: `We used the DIME method: Debt + Income replacement + Mortgage + Education. For this family: Income replacement = ${fmt.currency(totalAnnualIncome)} × ${yearsToRetirement} years = ${fmt.currency(totalAnnualIncome * yearsToRetirement)}, plus ${fmt.currency(totalDebts)} in debts, minus ${fmt.currency(efBalance)} in liquid assets. Total need: approximately ${fmt.currency(lifeNeed)}. Current coverage: ${fmt.currency(lifeInsTotal)}. Gap: ${fmt.currency(lifeGap)}. We recommend 20-year level term insurance to close this gap, estimated at ${fmt.currency(lifeGap / 1000 * 0.5 * 12)}/year for a healthy individual.`,
  });

  if (!data.insurance?.health?.hasInsurance) {
    qa.push({
      category: 'Insurance',
      q: `The family has no health insurance — what specific options do you recommend?`,
      a: `Three paths: (1) ACA Marketplace — with ${fmt.currency(totalAnnualIncome)} income, they may qualify for premium tax credits. Visit HealthCare.gov during open enrollment (Nov-Jan). (2) CHIP for the children — qualifying income varies by state but generally up to 200% of FPL (~${fmt.currency(52200)} for family of 4). (3) Medicaid if income is below 138% FPL (~${fmt.currency(36000)} for family of 4). Without coverage, a single ER visit is $3,000-$50,000. The cost of coverage is far less than the risk.`,
    });
  }

  if (!data.insurance?.disability?.hasLongTerm) {
    qa.push({
      category: 'Insurance',
      q: `Why is long-term disability insurance more important than they might think?`,
      a: `Statistics show a 25-year-old has a 30% chance of disability before retirement — far higher than death risk. LTD replaces 60-70% of income. Without it, a 6-month disability could exhaust their emergency fund and force debt accumulation. Individual policies (not employer group) are portable, own-occupation, and non-cancelable. At ${fmt.currency(totalAnnualIncome)} income, a 60% replacement = ${fmt.currency(totalAnnualIncome * 0.6)}/year protected. Cost: approximately ${fmt.currency(totalAnnualIncome * 0.02)}/year.`,
    });
  }

  // Retirement
  qa.push({
    category: 'Retirement',
    q: `Is ${fmt.currency(projectedRetirement)} enough to retire on?`,
    a: `Using the 4% safe withdrawal rate, a ${fmt.currency(projectedRetirement)} portfolio generates ${fmt.currency(projectedRetirement * 0.04)}/year. Add Social Security (~${fmt.currency(assumptions.socialSecurityBenefit)}/year), total income = ${fmt.currency(projectedRetirement * 0.04 + assumptions.socialSecurityBenefit)}. Their target retirement income is ${fmt.currency(totalAnnualIncome * assumptions.retirementReplacement)} (${(assumptions.retirementReplacement * 100).toFixed(0)}% of current). ${projectedRetirement * 0.04 + assumptions.socialSecurityBenefit >= totalAnnualIncome * assumptions.retirementReplacement ? 'This meets the target.' : `This leaves a gap of ${fmt.currency(totalAnnualIncome * assumptions.retirementReplacement - projectedRetirement * 0.04 - assumptions.socialSecurityBenefit)}/year — they need to increase contributions by ${fmt.currency(Math.round((totalAnnualIncome * assumptions.retirementReplacement - projectedRetirement * 0.04 - assumptions.socialSecurityBenefit) / (assumptions.safeWithdrawalRate * yearsToRetirement * 12)))}\/month.`}`,
  });

  qa.push({
    category: 'Retirement',
    q: `Should they choose Traditional IRA or Roth IRA?`,
    a: `At their current income level (${fmt.currency(totalAnnualIncome)}) in the ${fmt.percent(taxCalc.marginalRate)} marginal bracket: Traditional is better if they expect to be in a lower bracket in retirement. Roth is better if they expect higher taxes later. General guidance: income below $100k → likely Roth; income $100k-$200k → analyze; income above $200k → likely Traditional (unless Backdoor Roth). For this family, given their income trajectory, we lean toward [Traditional/Roth based on circumstances] with annual reassessment.`,
  });

  // Education
  if (children.length > 0) {
    qa.push({
      category: 'Education',
      q: `What if they can't fund both retirement and college?`,
      a: `Retirement wins, every time. Here's why: you can borrow for college (student loans exist for education); you cannot borrow for retirement. A child can work, earn scholarships, or attend community college for 2 years then transfer. If they sacrifice retirement savings for college, they may end up dependent on their children in old age. The recommended hierarchy: capture employer match → emergency fund → retirement contributions → then 529 contributions with any remaining funds.`,
    });

    qa.push({
      category: 'Education',
      q: `What are the tax advantages of a 529 plan?`,
      a: `529 contributions are made with after-tax dollars at the federal level, but ${(Math.random() > 0.5) ? 'many states offer a state tax deduction (check their state)' : 'some states offer deductions up to $10,000/year'}. More importantly: investment growth is tax-free, and withdrawals for qualified education expenses are tax-free — that includes tuition, fees, room and board, books. Example: ${fmt.currency(500)}/month invested for ${Math.max(1, 18 - (children[0]?.age || 10))} years at 7% = ${fmt.currency(futureValue(0, 0.07, Math.max(1, 18 - (children[0]?.age || 10)), 500))} tax-free vs. a taxable account losing ~15-23% to capital gains taxes.`,
    });
  }

  // Tax
  qa.push({
    category: 'Tax Strategy',
    q: `How can they reduce their tax liability next year?`,
    a: `Three main strategies: (1) Maximize pre-tax contributions — every dollar in 401(k)/403(b) reduces taxable income at the ${fmt.percent(taxCalc.marginalRate)} marginal rate. Maxing 401(k) at ${fmt.currency(23000)}/year saves ${fmt.currency(23000 * taxCalc.marginalRate)} in federal taxes. (2) ${data.taxes?.selfEmployed ? `SEP-IRA for self-employment income — up to 25% of net SE income. ` : ''}HSA if HDHP-enrolled — ${fmt.currency(8300)} family contribution. (3) Review withholding — their ${data.taxes?.refundOrOwed === 'refund' ? fmt.currency(getV(data.taxes?.refundAmount)) + ' refund is an interest-free loan to the IRS' : 'tax situation needs W-4 update'}.`,
  });

  if (data.taxes?.selfEmployed) {
    qa.push({
      category: 'Tax Strategy',
      q: `What are the self-employment tax implications for the contractor income?`,
      a: `Self-employed individuals pay both employee and employer sides of Social Security and Medicare (15.3% total). On ${fmt.currency((data.income || []).filter((i) => i.isContractor || getV(i.type) === 'Self-Employment').reduce((s, i) => s + getV(i.annual), 0))} in SE income, that's approximately ${fmt.currency((data.income || []).filter((i) => i.isContractor || getV(i.type) === 'Self-Employment').reduce((s, i) => s + getV(i.annual), 0) * 0.153 * 0.9235)} in SE tax. Mitigation: half of SE tax is deductible on Schedule 1; SEP-IRA contributions reduce taxable SE income; business expenses reduce the SE tax base.`,
    });
  }

  // Trade-offs
  qa.push({
    category: 'Trade-Offs',
    q: `If they received a $10,000 windfall tomorrow, how should they allocate it?`,
    a: `Our recommendation:
     (1) ${efStatus.gap > 0 ? `Fund emergency fund gap: ${fmt.currency(Math.min(10000, efStatus.gap))} → ` : ''}
     (2) Pay off highest-interest debt (${highRateDebts.length > 0 ? highRateDebts[0].name + ' at ' + fmt.percent(highRateDebts[0].apr) : fmt.percent(debts[0]?.apr || 0.15) + ' rate'})
     (3) If debt is under control, invest remaining in index funds (taxable brokerage or IRA).
     The windfall should NOT go to: luxury purchases, low-rate debt prepayment while high-rate debt exists, or illiquid assets.`,
  });

  // Risk Scenario
  qa.push({
    category: 'Risk Scenarios',
    q: `What is the biggest financial risk this family faces?`,
    a: `${!data.insurance?.health?.hasInsurance
      ? `Lack of health insurance is the #1 risk — a single hospitalization could bankrupt this family. Even a broken leg ($35,000+ ER visit) would wipe out any savings and add significant debt.`
      : lifeGap > 200000
      ? `The life insurance gap of ${fmt.currency(lifeGap)} is the primary risk. If the primary earner dies, the family's ${fmt.currency(totalAnnualIncome)}/year income disappears with insufficient coverage to replace it.`
      : efStatus.monthsCovered < 3
      ? `The underfunded emergency fund (${efStatus.monthsCovered.toFixed(1)} months) exposes the family to a debt spiral. Any job loss, medical event, or car repair becomes a credit card emergency.`
      : `Income disruption — job loss for one earner would cut household income by ${fmt.percent(((data.income || [])[0]?.annual?.value || 0) / Math.max(1, totalAnnualIncome))}. The emergency fund would need to sustain the family while they adjust.`
    }`,
  });

  return qa;
}

export default function JudgeQA({ data, assumptions }) {
  const [openItems, setOpenItems] = useState(new Set([0, 1]));
  const [copied, setCopied] = useState(false);
  const [filterCat, setFilterCat] = useState('All');

  const qaList = useMemo(() => buildQA(data, assumptions), [data, assumptions]);
  const categories = ['All', ...new Set(qaList.map((q) => q.category))];

  const filtered = filterCat === 'All' ? qaList : qaList.filter((q) => q.category === filterCat);

  const toggle = (i) => {
    setOpenItems((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const copyAll = () => {
    const text = qaList.map((qa, i) =>
      `Q${i + 1} [${qa.category}]: ${qa.q}\nA: ${qa.a}\n`
    ).join('\n');
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const catColors = {
    'Emergency Fund': 'bg-blue-900 text-blue-200',
    'Debt Strategy': 'bg-red-900 text-red-200',
    'Insurance': 'bg-purple-900 text-purple-200',
    'Retirement': 'bg-green-900 text-green-200',
    'Education': 'bg-amber-900 text-amber-200',
    'Tax Strategy': 'bg-teal-900 text-teal-200',
    'Trade-Offs': 'bg-orange-900 text-orange-200',
    'Risk Scenarios': 'bg-pink-900 text-pink-200',
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif text-xl font-bold text-gold">Anticipated Judge Q&amp;A</h3>
        <button onClick={copyAll} className="btn-secondary flex items-center gap-1 text-sm">
          <Copy size={13} /> {copied ? 'Copied!' : 'Copy All Q&A'}
        </button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilterCat(cat)}
            className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
              filterCat === cat ? 'bg-gold text-navy' : 'bg-[#2d4070] text-slate-300 hover:bg-[#3d5090]'
            }`}
          >
            {cat} {cat !== 'All' && `(${qaList.filter((q) => q.category === cat).length})`}
          </button>
        ))}
      </div>

      <p className="text-xs text-slate-500 mb-4">
        {filtered.length} question{filtered.length !== 1 ? 's' : ''} shown. Click to expand answers. All values calculated from parsed case data.
      </p>

      <div className="space-y-2">
        {filtered.map((item, i) => {
          const globalIdx = qaList.indexOf(item);
          const isOpen = openItems.has(globalIdx);
          const catCls = catColors[item.category] || 'bg-slate-700 text-slate-200';

          return (
            <div key={i} className="card overflow-hidden">
              <button
                onClick={() => toggle(globalIdx)}
                className="w-full text-left flex items-start gap-3"
              >
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-gold text-navy text-xs font-bold flex items-center justify-center mt-0.5">
                  {globalIdx + 1}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-xs px-1.5 py-0.5 rounded font-semibold ${catCls}`}>
                      {item.category}
                    </span>
                  </div>
                  <div className="font-semibold text-sm text-white pr-4">{item.q}</div>
                </div>
                <div className="flex-shrink-0 text-slate-400">
                  {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </div>
              </button>

              {isOpen && (
                <div className="mt-3 ml-9 p-3 bg-[#0f1724] rounded border border-[#2d4070] text-sm text-slate-300 leading-relaxed">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
