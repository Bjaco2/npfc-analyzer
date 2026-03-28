import { useState, useMemo } from 'react';
import { fmt } from '../../utils/formatters';
import { avalanchePayoff, futureValue, lifeInsuranceNeed, emergencyFundStatus } from '../../utils/calculations';
import { Copy, Printer } from 'lucide-react';

function buildSlides(data, assumptions, timeFormat) {
  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj) || 0;
  const totalAnnualIncome = (data.income || []).reduce((s, i) => s + getV(i.annual), 0);
  const totalDebts = (data.debts || []).reduce((s, d) => s + getV(d.balance), 0);
  const totalAssets = (data.savings || []).reduce((s, a) => s + getV(a.balance), 0) +
    (data.housing?.owns ? getV(data.housing.homeValue) : 0);
  const netWorth = totalAssets - totalDebts;

  const efBalance = (data.savings || [])
    .filter((s) => ['Emergency Fund/Cash', 'Checking/Savings'].includes(getV(s.type)))
    .reduce((s, a) => s + getV(a.balance), 0);
  const monthlyExpenses = totalAnnualIncome * 0.75 / 12;
  const efStatus = emergencyFundStatus(efBalance, monthlyExpenses, assumptions.emergencyFundMonths);

  const debts = (data.debts || []).map((d) => ({
    name: getV(d.name),
    balance: getV(d.balance),
    apr: getV(d.apr),
    minPayment: getV(d.minPayment),
  }));
  const avalanche = avalanchePayoff(debts, 300);
  const avalancheBase = avalanchePayoff(debts, 0);
  const interestSaved = avalancheBase.totalInterest - avalanche.totalInterest;

  const primaryMember = data.familyMembers?.find((m) => m.role === 'Primary') || {};
  const primaryAge = primaryMember.age || 45;
  const retirementGoal = data.goals?.find((g) => g.category === 'retirement');
  const retireAge = retirementGoal?.targetAge || 67;
  const yearsToRetirement = Math.max(1, retireAge - primaryAge);

  const totalRetirementSavings = (data.savings || [])
    .filter((s) => ['401(k)', '403(b)', 'IRA', 'Roth IRA'].includes(getV(s.type)))
    .reduce((s, a) => s + getV(a.balance), 0);
  const projectedRetirement = futureValue(totalRetirementSavings, assumptions.stockReturn, yearsToRetirement, totalAnnualIncome * 0.06 / 12);

  const lifeNeeded = lifeInsuranceNeed(
    totalAnnualIncome, yearsToRetirement, totalDebts, 0,
    (data.insurance?.life || []).reduce((s, li) => s + getV(li.amount), 0), 0
  );

  const highRateDebts = debts.filter((d) => d.apr > 0.15);
  const children = (data.familyMembers || []).filter((m) => m.role === 'Child');

  const times8 = [1.5, 1.5, 1, 1, 1, 0.5, 0.5, 0.5];
  const times9 = [2, 1.5, 1, 1, 1, 1, 1, 0.5];
  const times15 = [2, 2, 2, 2, 2, 2, 2, 1];
  const timeTargets = timeFormat === '8min' ? times8 : timeFormat === '9min' ? times9 : times15;

  return [
    {
      number: 1,
      title: 'Family Overview & Financial Snapshot',
      time: timeTargets[0],
      bullets: [
        `${data.familyName} Family: ${(data.familyMembers || []).map((m) => `${m.name} (${m.age})`).join(', ')}`,
        `Combined gross income: ${fmt.currency(totalAnnualIncome)}/year`,
        `Net worth: ${fmt.currency(netWorth)} (Assets: ${fmt.currency(totalAssets)} | Liabilities: ${fmt.currency(totalDebts)})`,
        `Emergency fund: ${efStatus.monthsCovered.toFixed(1)} months covered (target: ${assumptions.emergencyFundMonths} months = ${fmt.currency(efStatus.target)})`,
        `Key goals: ${(data.goals || []).slice(0, 3).map((g) => g.text).join('; ')}`,
      ],
      notes: `Briefly introduce the family. Establish financial urgency. Note the most critical issue upfront.`,
    },
    {
      number: 2,
      title: 'Emergency Fund & Cash Flow',
      time: timeTargets[1],
      bullets: [
        `Current liquid savings: ${fmt.currency(efBalance)} — ${efStatus.monthsCovered.toFixed(1)} months of expenses`,
        `Target: ${fmt.currency(efStatus.target)} (${assumptions.emergencyFundMonths}-month buffer)`,
        `Gap to close: ${fmt.currency(efStatus.gap)} — fund ${fmt.currency(Math.round(efStatus.gap / 12))}/month`,
        `Monthly surplus available after expenses: ~${fmt.currency(Math.max(0, totalAnnualIncome * 0.2 / 12))}`,
        `Priority: Build emergency fund FIRST before accelerating debt payoff or investing`,
      ],
      notes: `Explain why emergency fund is the foundation. Without it, any emergency adds debt. Three-fund priority: emergency fund → match capture → high-rate debt.`,
    },
    {
      number: 3,
      title: 'Debt Strategy',
      time: timeTargets[2],
      bullets: [
        `Total debt: ${fmt.currency(totalDebts)} across ${debts.length} obligations`,
        highRateDebts.length > 0
          ? `HIGH PRIORITY: ${highRateDebts.map((d) => `${d.name} at ${fmt.percent(d.apr)}`).join(', ')} — pay off immediately`
          : `No predatory-rate debts; use avalanche method on remaining balances`,
        `Avalanche strategy with ${fmt.currency(300)}/mo extra: debt-free in ${fmt.months(avalanche.months)}`,
        `Interest saved with extra payment: ${fmt.currency(interestSaved)} vs. minimum-only`,
        `Freed cash flow after payoff: ${fmt.currency(debts.filter((d) => !d.name.toLowerCase().includes('mortgage')).reduce((s, d) => s + d.minPayment, 0))}/month`,
      ],
      notes: `Show the avalanche vs. snowball math. Emphasize total interest saved. For predatory rates (>20%), argue immediate refinancing.`,
    },
    {
      number: 4,
      title: 'Retirement Planning',
      time: timeTargets[3],
      bullets: [
        `Current retirement savings: ${fmt.currency(totalRetirementSavings)} across ${(data.savings || []).filter((s) => ['401(k)', '403(b)', 'IRA'].includes(getV(s.type))).length} accounts`,
        `Projected value at retirement (${yearsToRetirement} years at 7%): ${fmt.currency(projectedRetirement)}`,
        `Annual portfolio income at retirement (4% SWR): ${fmt.currency(projectedRetirement * 0.04)}`,
        `Target retirement income: ${fmt.currency(totalAnnualIncome * assumptions.retirementReplacement)} (${(assumptions.retirementReplacement * 100).toFixed(0)}% of current)`,
        `Action: Capture full employer match first — guaranteed 50-100% return on investment`,
      ],
      notes: `Show the FV calculation visually. Emphasize employer match as free money. If 403(b)/STRS pension exists, discuss coordination.`,
    },
    {
      number: 5,
      title: 'Education Funding',
      time: timeTargets[4],
      bullets: children.length > 0 ? [
        `${children.length} child(ren) approaching college: ${children.map((c) => `${c.name} (age ${c.age})`).join(', ')}`,
        `Projected 4-year public university cost: ${fmt.currency(assumptions.publicUniversityCost * 4 * Math.pow(1.05, Math.max(1, 18 - (children[0]?.age || 10))))}`,
        `Current 529 savings: ${fmt.currency((data.savings || []).filter((s) => getV(s.type) === '529 Plan').reduce((s, a) => s + getV(a.balance), 0))}`,
        `Recommended monthly 529 contribution per child: ${fmt.currency(Math.round(assumptions.publicUniversityCost * 0.05 * 4 / 12 / children.length))}`,
        `529 advantage: contributions grow tax-free; qualified withdrawals tax-free`,
      ] : [
        'No dependent children identified in this case.',
        'Confirm with client whether education planning is needed.',
      ],
      notes: `Use the college cost projector. Emphasize tax-free growth in 529. For older children, note that any savings helps — even partial funding.`,
    },
    {
      number: 6,
      title: 'Insurance Audit',
      time: timeTargets[5],
      bullets: [
        `Life insurance need (DIME): ${fmt.currency(lifeNeeded.total)} | Current coverage: ${fmt.currency((data.insurance?.life || []).reduce((s, li) => s + getV(li.amount), 0))} | Gap: ${fmt.currency(lifeNeeded.gap)}`,
        data.insurance?.health?.hasInsurance
          ? `Health: ${data.insurance.health.type || 'PPO'} — ${data.insurance.health.type === 'HDHP' ? 'Maximize HSA: ' + fmt.currency(8300) + '/year' : 'Evaluate HDHP/HSA for tax savings'}`
          : 'CRITICAL: No health insurance — obtain immediately (ACA marketplace, employer)',
        data.insurance?.disability?.hasLongTerm
          ? 'Disability: LTD in place — verify 60-70% income replacement and own-occupation definition'
          : 'CRITICAL: No long-term disability insurance — purchase individual LTD policy',
        data.insurance?.umbrella
          ? 'Umbrella: In place — review limits annually'
          : `No umbrella policy — $1M umbrella costs ~$200-300/year; essential for ${fmt.currency(totalAnnualIncome)}+ income`,
      ],
      notes: `Cover each insurance type quickly. Lead with gaps. For life insurance, walk through DIME calculation.`,
    },
    {
      number: 7,
      title: 'Tax Strategy',
      time: timeTargets[6],
      bullets: [
        `Effective tax rate: ${fmt.percent(0.22)} marginal bracket on ${fmt.currency(totalAnnualIncome)} income`,
        data.taxes?.refundOrOwed === 'refund'
          ? `Over-withheld: ${fmt.currency(getV(data.taxes?.refundAmount))} tax refund = interest-free IRS loan. Adjust W-4.`
          : data.taxes?.refundOrOwed === 'owed'
          ? `Under-withheld: owed ${fmt.currency(getV(data.taxes?.owedAmount))}. Increase withholding to avoid penalties.`
          : 'Review withholding annually — target small refund or breakeven',
        data.taxes?.selfEmployed
          ? `Self-employment tax: ${fmt.currency(totalAnnualIncome * 0.153 * 0.9235 * 0.5)} annually — make quarterly estimated payments`
          : `Maximize tax-deferred contributions: 401(k) saves ${fmt.currency(23000 * 0.22)} in federal taxes`,
        `Itemized vs. standard deduction: analyze annually, especially with mortgage interest and charitable giving`,
      ],
      notes: `Explain marginal vs. effective tax rate. Show the benefit of tax-advantaged contributions. Address refund/owed situation specifically.`,
    },
    {
      number: 8,
      title: 'Priority Action Plan & Trade-Offs',
      time: timeTargets[7],
      bullets: [
        `#1 IMMEDIATE: ${efStatus.monthsCovered < 3 ? `Build emergency fund to ${fmt.currency(efStatus.target)} — contribute ${fmt.currency(Math.round(efStatus.gap / 6))}/month` : 'Capture full employer 401(k)/403(b) match — guaranteed return'}`,
        `#2 HIGH: ${highRateDebts.length > 0 ? `Eliminate ${highRateDebts[0].name} (${fmt.percent(highRateDebts[0].apr)}) — pay ${fmt.currency(highRateDebts[0].balance)} balance aggressively` : 'Maximize retirement contributions beyond employer match'}`,
        `#3 MEDIUM: Review life insurance gap (${fmt.currency(lifeNeeded.gap)}) and obtain individual term policy`,
        `Key trade-off: debt payoff vs. investing — pay debts above 6-7% APR; invest for debts below`,
        `30/30/30/10 framework: 30% housing, 30% savings, 30% other expenses, 10% discretionary`,
      ],
      notes: `This is your closing slide. Be specific with dollar amounts. Prioritize clearly. Address any major trade-off the judges might question.`,
    },
  ];
}

export default function SlideOutline({ data, assumptions }) {
  const [timeFormat, setTimeFormat] = useState('9min');
  const [copied, setCopied] = useState(false);

  const slides = useMemo(() => buildSlides(data, assumptions, timeFormat), [data, assumptions, timeFormat]);

  const totalTime = slides.reduce((s, sl) => s + sl.time, 0);

  const copyToClipboard = () => {
    const text = slides.map((s) =>
      `SLIDE ${s.number}: ${s.title} (${s.time} min)\n` +
      s.bullets.map((b) => `  • ${b}`).join('\n') +
      `\n  [Notes: ${s.notes}]\n`
    ).join('\n');

    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const printSlides = () => window.print();

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif text-xl font-bold text-gold">Competition Slide Outline</h3>
        <div className="flex gap-2 items-center">
          <span className="text-xs text-slate-400">Time Format:</span>
          {['8min', '9min', '15min'].map((t) => (
            <button
              key={t}
              onClick={() => setTimeFormat(t)}
              className={`px-3 py-1 rounded text-sm font-semibold ${timeFormat === t ? 'bg-gold text-navy' : 'btn-secondary'}`}
            >
              {t}
            </button>
          ))}
          <button onClick={copyToClipboard} className="btn-secondary flex items-center gap-1 text-sm">
            <Copy size={13} /> {copied ? 'Copied!' : 'Copy All'}
          </button>
          <button onClick={printSlides} className="btn-secondary flex items-center gap-1 text-sm no-print">
            <Printer size={13} /> Print
          </button>
        </div>
      </div>

      <div className="mb-3 text-sm text-slate-400">
        Total presentation time: <span className="text-gold font-bold">{totalTime} minutes</span> | 8 slides
      </div>

      <div className="space-y-3">
        {slides.map((slide) => (
          <div key={slide.number} className="card">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-gold flex items-center justify-center text-navy font-bold text-sm flex-shrink-0">
                {slide.number}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <h4 className="font-serif font-bold text-white">{slide.title}</h4>
                  <span className="text-xs bg-[#2d4070] px-2 py-0.5 rounded text-slate-300">
                    {slide.time} min
                  </span>
                </div>
                <ul className="space-y-1 mb-3">
                  {slide.bullets.map((bullet, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                      <span className="text-gold flex-shrink-0 mt-0.5">•</span>
                      {bullet}
                    </li>
                  ))}
                </ul>
                <div className="text-xs text-slate-500 italic border-t border-[#2d4070] pt-2">
                  <span className="text-slate-400 font-semibold">Talking Points: </span>
                  {slide.notes}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
