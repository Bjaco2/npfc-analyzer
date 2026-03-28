// Future value with periodic contributions (monthly compounding by default)
export function futureValue(pv, annualRate, years, pmt = 0, n = 12) {
  if (annualRate === 0) return pv + pmt * n * years;
  const r = annualRate / n;
  const periods = n * years;
  const fvPV = pv * Math.pow(1 + r, periods);
  const fvPMT = pmt * ((Math.pow(1 + r, periods) - 1) / r);
  return fvPV + fvPMT;
}

// Monthly loan payment
export function monthlyPayment(pv, annualRate, months) {
  if (annualRate === 0) return pv / months;
  const r = annualRate / 12;
  return (pv * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}

// Full amortization schedule
export function amortizationSchedule(balance, annualRate, monthlyPmt) {
  const schedule = [];
  let remaining = balance;
  const r = annualRate / 12;
  let month = 0;
  let totalInterest = 0;

  while (remaining > 0.01 && month < 600) {
    const interest = remaining * r;
    const principal = Math.min(monthlyPmt - interest, remaining);
    if (principal <= 0) break;
    remaining -= principal;
    totalInterest += interest;
    month++;
    schedule.push({
      month,
      payment: monthlyPmt,
      principal,
      interest,
      balance: Math.max(0, remaining),
    });
  }

  return { schedule, totalInterest, totalMonths: month };
}

// Avalanche debt payoff (highest APR first)
export function avalanchePayoff(debts, extraPayment = 0) {
  if (!debts || debts.length === 0) return { months: 0, totalInterest: 0, schedule: [] };

  const sorted = [...debts].sort((a, b) => b.apr - a.apr);
  return _debtPayoff(sorted, extraPayment);
}

// Snowball debt payoff (lowest balance first)
export function snowballPayoff(debts, extraPayment = 0) {
  if (!debts || debts.length === 0) return { months: 0, totalInterest: 0, schedule: [] };

  const sorted = [...debts].sort((a, b) => a.balance - b.balance);
  return _debtPayoff(sorted, extraPayment);
}

function _debtPayoff(sortedDebts, extraPayment) {
  let balances = sortedDebts.map((d) => ({ ...d, balance: d.balance }));
  let month = 0;
  let totalInterest = 0;
  const maxMonths = 600;

  while (balances.some((d) => d.balance > 0.01) && month < maxMonths) {
    month++;
    let availableExtra = extraPayment;

    // Apply minimums first and accrue interest
    let freedCash = 0;
    for (let d of balances) {
      if (d.balance <= 0.01) {
        freedCash += d.minPayment || 0;
        continue;
      }
      const interest = d.balance * (d.apr / 12);
      totalInterest += interest;
      d.balance += interest;

      const pmt = Math.min(d.minPayment || monthlyPayment(d.balance, d.apr, 36), d.balance);
      d.balance -= pmt;
      if (d.balance < 0.01) {
        freedCash += pmt + d.balance; // overpayment and min freed
        d.balance = 0;
      }
    }

    availableExtra += freedCash;

    // Apply extra to first non-zero balance
    for (let d of balances) {
      if (d.balance <= 0.01) continue;
      const extra = Math.min(availableExtra, d.balance);
      d.balance -= extra;
      availableExtra -= extra;
      if (d.balance < 0.01) d.balance = 0;
      break;
    }
  }

  return { months: month, totalInterest, debtFreeMonth: month };
}

// Life insurance need (DIME method)
export function lifeInsuranceNeed(
  annualIncome,
  yearsToReplace,
  debts,
  educationCosts,
  existingCoverage,
  liquidAssets
) {
  const incomeReplacement = annualIncome * yearsToReplace;
  const total = incomeReplacement + debts + educationCosts - liquidAssets;
  const gap = Math.max(0, total - existingCoverage);
  return { total, gap, incomeReplacement };
}

// Retirement income gap analysis
export function retirementIncomeGap(
  preRetirementIncome,
  projectedPortfolio,
  pension,
  socialSecurity,
  yearsToRetirement,
  inflation,
  safeWithdrawalRate = 0.04,
  replacementRate = 0.80
) {
  const targetAnnualIncome = preRetirementIncome * replacementRate;
  const inflationAdjustedTarget = targetAnnualIncome * Math.pow(1 + inflation, yearsToRetirement);
  const portfolioIncome = projectedPortfolio * safeWithdrawalRate;
  const pensionInflAdj = pension * Math.pow(1 + 0.01, yearsToRetirement); // assume 1% pension COLA
  const totalProjectedIncome = portfolioIncome + pensionInflAdj + socialSecurity;
  const gap = Math.max(0, inflationAdjustedTarget - totalProjectedIncome);
  return {
    targetAnnualIncome,
    inflationAdjustedTarget,
    portfolioIncome,
    totalProjectedIncome,
    gap,
    surplusOrDeficit: totalProjectedIncome - inflationAdjustedTarget,
  };
}

// Effective and marginal tax rate
export function effectiveTaxRate(grossIncome, filingStatus, brackets) {
  const standardDeduction = filingStatus === 'mfj' ? 29200 : 14600;
  const taxableIncome = Math.max(0, grossIncome - standardDeduction);
  let tax = 0;
  let marginalRate = 0;

  for (const bracket of brackets) {
    if (taxableIncome <= bracket.min) break;
    const taxableInBracket = Math.min(taxableIncome, bracket.max) - bracket.min;
    tax += taxableInBracket * bracket.rate;
    marginalRate = bracket.rate;
  }

  const effectiveRate = grossIncome > 0 ? tax / grossIncome : 0;
  return { tax, effectiveRate, marginalRate, taxableIncome, standardDeduction };
}

// Emergency fund status
export function emergencyFundStatus(currentFund, monthlyExpenses, targetMonths = 6) {
  const target = monthlyExpenses * targetMonths;
  const monthsCovered = currentFund / monthlyExpenses;
  const gap = Math.max(0, target - currentFund);
  const status =
    monthsCovered >= targetMonths
      ? 'adequate'
      : monthsCovered >= 3
      ? 'partial'
      : 'critical';
  return { target, monthsCovered, gap, status };
}

// Net worth
export function calculateNetWorth(assets, liabilities) {
  const totalAssets = assets.reduce((sum, a) => sum + (a.value || 0), 0);
  const totalLiabilities = liabilities.reduce((sum, l) => sum + (l.balance || 0), 0);
  return { totalAssets, totalLiabilities, netWorth: totalAssets - totalLiabilities };
}

// Debt-to-income ratio
export function debtToIncomeRatio(monthlyDebtPayments, grossMonthlyIncome) {
  if (grossMonthlyIncome <= 0) return 0;
  return monthlyDebtPayments / grossMonthlyIncome;
}

// PMI removal analysis
export function pmiRemovalAnalysis(currentBalance, propertyValue, pmiMonthly) {
  const currentLTV = currentBalance / propertyValue;
  const targetBalance = propertyValue * 0.80;
  const amountNeededToRemovePMI = Math.max(0, currentBalance - targetBalance);
  const monthsToAutoCancel =
    currentLTV <= 0.80
      ? 0
      : Math.ceil(amountNeededToRemovePMI / (currentBalance * 0.005)); // rough estimate

  return {
    currentLTV,
    targetBalance,
    amountNeededToRemovePMI,
    annualPMISavings: pmiMonthly * 12,
    eligible: currentLTV <= 0.80,
  };
}

// Education funding projection
export function educationFundingProjection(
  currentAge,
  enrollmentAge,
  annualCost,
  currentSavings,
  inflationRate = 0.05,
  returnRate = 0.07
) {
  const yearsToEnrollment = enrollmentAge - currentAge;
  if (yearsToEnrollment <= 0)
    return { totalCost: annualCost * 4, projectedSavings: currentSavings, gap: 0 };

  const inflatedAnnualCost = annualCost * Math.pow(1 + inflationRate, yearsToEnrollment);
  const totalCost = inflatedAnnualCost * 4;
  const projectedSavings = futureValue(currentSavings, returnRate, yearsToEnrollment, 0);
  const gap = Math.max(0, totalCost - projectedSavings);
  const monthlyNeeded =
    yearsToEnrollment > 0
      ? gap / (((Math.pow(1 + returnRate / 12, yearsToEnrollment * 12) - 1) / (returnRate / 12)) || 1)
      : 0;

  return {
    totalCost,
    inflatedAnnualCost,
    projectedSavings,
    gap,
    monthlyNeeded,
    yearsToEnrollment,
  };
}

// Employer match gap
export function employerMatchGap(salary, currentContributionPct, matchUpToPct, matchRate = 1.0) {
  const currentContrib = salary * currentContributionPct;
  const maxMatchableContrib = salary * matchUpToPct;
  const currentMatch = Math.min(currentContrib, maxMatchableContrib) * matchRate;
  const maxMatch = maxMatchableContrib * matchRate;
  const missedMatch = maxMatch - currentMatch;
  const additionalContribNeeded = Math.max(0, maxMatchableContrib - currentContrib);
  return { currentMatch, maxMatch, missedMatch, additionalContribNeeded };
}

// Self-employment tax calculation
export function selfEmploymentTax(netSEIncome) {
  const seCap = 168600; // 2024 SS wage base
  const seRate = 0.153;
  const halfSETax = netSEIncome * seRate * 0.5;
  // SE tax is on 92.35% of net earnings
  const taxableSeIncome = netSEIncome * 0.9235;
  const seTax = taxableSeIncome * seRate;
  return { seTax, halfSETax, taxableSeIncome };
}

// Roth vs Traditional IRA comparison
export function rothVsTraditional(annualContrib, years, currentTaxRate, retirementTaxRate, returnRate = 0.07) {
  const rothFV = futureValue(0, returnRate, years, annualContrib);
  const rothAfterTax = rothFV; // already after tax

  const traditionalFV = futureValue(0, returnRate, years, annualContrib);
  const taxSavingNow = annualContrib * currentTaxRate * years;
  const traditionalAfterTax = traditionalFV * (1 - retirementTaxRate);

  return {
    rothFV,
    rothAfterTax,
    traditionalFV,
    traditionalAfterTax,
    rothBetter: rothAfterTax > traditionalAfterTax,
    difference: Math.abs(rothAfterTax - traditionalAfterTax),
  };
}
