// Utility: create a sourced value object
function val(value, source = 'FROM_CASE', confidence = 'high') {
  return { value, source, confidence };
}

function assumed(value, confidence = 'medium') {
  return val(value, 'ASSUMED', confidence);
}

function estimated(value, confidence = 'low') {
  return val(value, 'ESTIMATED', confidence);
}

// Extract dollar amounts near a keyword
function extractDollar(text, keywords, fallback = null) {
  for (const kw of keywords) {
    const regex = new RegExp(
      `(?:${kw})[^.]*?\\$([\\d,]+(?:\\.\\d{1,2})?)`,
      'i'
    );
    const match = text.match(regex);
    if (match) {
      return parseFloat(match[1].replace(/,/g, ''));
    }
    // Try reverse: dollar before keyword
    const regex2 = new RegExp(
      `\\$([\\d,]+(?:\\.\\d{1,2})?)[^.]*?(?:${kw})`,
      'i'
    );
    const match2 = text.match(regex2);
    if (match2) {
      return parseFloat(match2[1].replace(/,/g, ''));
    }
  }
  return fallback;
}

// Extract percent near keyword
function extractPercent(text, keywords, fallback = null) {
  for (const kw of keywords) {
    const regex = new RegExp(
      `(?:${kw})[^.]*?([\\d]+(?:\\.\\d+)?)\\s*%`,
      'i'
    );
    const match = text.match(regex);
    if (match) return parseFloat(match[1]) / 100;

    const regex2 = new RegExp(
      `([\\d]+(?:\\.\\d+)?)\\s*%[^.]*?(?:${kw})`,
      'i'
    );
    const match2 = text.match(regex2);
    if (match2) return parseFloat(match2[1]) / 100;
  }
  return fallback;
}

// Extract all dollar amounts from text
function allDollars(text) {
  const matches = [...text.matchAll(/\$\s*([\d,]+(?:\.\d{1,2})?)/g)];
  return matches.map((m) => parseFloat(m[1].replace(/,/g, '')));
}

function extractFamilyName(text) {
  // Try "The X Family" or "X Family"
  const m1 = text.match(/The\s+(\w+)\s+Family/i);
  if (m1) return m1[1];
  const m2 = text.match(/(\w+)\s+Family/i);
  if (m2) return m2[1];
  return 'Unknown';
}

function extractFamilyMembers(text) {
  const members = [];
  // Pattern: Name (age) or Name, age XX
  const nameAgePattern = /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s*\((\d+)\)/g;
  const matches = [...text.matchAll(nameAgePattern)];

  // Track found names to avoid dupes
  const seen = new Set();

  for (const m of matches) {
    const name = m[1].trim();
    const age = parseInt(m[2]);
    if (seen.has(name)) continue;
    seen.add(name);

    // Determine role
    let role = 'Other';
    let employment = '';
    let salary = null;
    let employmentType = 'W-2';

    const surroundingText = text.substring(
      Math.max(0, m.index - 200),
      Math.min(text.length, m.index + 400)
    );

    // Determine relationship
    if (
      surroundingText.match(/husband|wife|spouse|married|partner/i) ||
      age > 25
    ) {
      const isSpouse = members.length === 0 ? 'Primary' : 'Spouse';
      role = isSpouse;
    }
    if (surroundingText.match(/son|daughter|child|children|boy|girl|kid/i) && age < 25) {
      role = 'Child';
    }
    if (
      surroundingText.match(/father|mother|parent|grandfather|grandmother|grandparent/i) &&
      age > 60
    ) {
      role = 'Dependent Adult';
    }

    // Override based on context
    if (members.length === 0 && age > 25) role = 'Primary';
    if (members.length === 1 && age > 25) role = 'Spouse';

    // Extract employment for adults
    if (age > 18) {
      const empMatch = surroundingText.match(
        /(?:works?\s+as|is\s+a[n]?\s+|employed\s+as|serves?\s+as)\s+([^,.]+)/i
      );
      if (empMatch) employment = empMatch[1].trim().substring(0, 50);

      // Salary extraction near name
      const salaryPatterns = [
        /earning\s+\$([0-9,]+)/i,
        /salary\s+(?:of\s+)?\$([0-9,]+)/i,
        /\$([0-9,]+)\s*(?:per year|\/year|annually|a year)/i,
        /income[^$]*\$([0-9,]+)/i,
        /earns?\s+\$([0-9,]+)/i,
      ];

      for (const pat of salaryPatterns) {
        const sm = surroundingText.match(pat);
        if (sm) {
          salary = parseFloat(sm[1].replace(/,/g, ''));
          break;
        }
      }

      // Self-employment detection
      if (
        surroundingText.match(
          /independent contractor|self.employ|freelance|own business|sole proprietor/i
        )
      ) {
        employmentType = 'Self-Employed';
      }
    }

    members.push({
      name,
      age,
      role,
      employment,
      salary: salary ? val(salary) : null,
      employmentType,
    });
  }

  return members;
}

function extractGoals(text) {
  const goals = [];
  const goalPatterns = [
    /(?:goals?|want|wants?|wish|objective|plan|planning)[^.]*:\s*([^.]+\.)/gi,
    /(?:retire|retirement)[^.]*at\s+(?:age\s+)?(\d+)/gi,
    /(?:save|fund|pay\s+for)\s+(?:college|university|education)[^.]*/gi,
    /(?:pay\s+off|eliminate|clear)\s+(?:debt|loan|credit)[^.]*/gi,
    /(?:build|establish|create)\s+(?:emergency\s+fund|savings)[^.]*/gi,
    /(?:buy|purchase)\s+(?:a\s+)?home[^.]*/gi,
  ];

  const lines = text.split(/\n/);
  let inGoalsSection = false;

  for (const line of lines) {
    if (line.match(/goals?:/i)) {
      inGoalsSection = true;
      continue;
    }
    if (inGoalsSection && line.match(/^\s*-\s+.+/)) {
      const goalText = line.replace(/^\s*-\s+/, '').trim();
      if (goalText.length > 5) {
        let category = categorizeGoal(goalText);
        goals.push({ text: goalText, category, source: 'FROM_CASE' });
      }
    }
    if (inGoalsSection && line.trim() === '') {
      inGoalsSection = false;
    }
  }

  // Also extract from text
  const retireMatch = text.match(/(?:retire|retirement)[^.]*?(?:at\s+(?:age\s+)?)(\d+)/i);
  if (retireMatch && !goals.some((g) => g.category === 'retirement')) {
    goals.push({
      text: `Retire at age ${retireMatch[1]}`,
      category: 'retirement',
      source: 'FROM_CASE',
      targetAge: parseInt(retireMatch[1]),
    });
  }

  return goals;
}

function categorizeGoal(text) {
  if (text.match(/retir/i)) return 'retirement';
  if (text.match(/college|university|education|school/i)) return 'education';
  if (text.match(/debt|loan|credit card/i)) return 'debt';
  if (text.match(/emergency|fund|savings/i)) return 'savings';
  if (text.match(/home|house|buy|purchase/i)) return 'housing';
  if (text.match(/insur/i)) return 'insurance';
  if (text.match(/tax/i)) return 'tax';
  return 'general';
}

function extractIncome(text) {
  const incomes = [];

  // Find all income patterns
  const patterns = [
    // "Name earns/earning $X/year"
    /([A-Z][a-z]+)\s+(?:earns?|earning|makes?|earning)\s+\$([0-9,]+)/gi,
    // "$X per year / annually"
    /\$([0-9,]+)\s*(?:per year|\/year|annually|a year|in\s+(?:annual|gross)\s+income)/gi,
    // "salary of $X"
    /salary\s+(?:of\s+)?\$([0-9,]+)/gi,
    // "income of $X"
    /income\s+(?:of\s+)?\$([0-9,]+)/gi,
  ];

  // Also try to find mentions near names
  const nameMatches = [...text.matchAll(/([A-Z][a-z]+)\s*\(\d+\)/g)];
  for (const nm of nameMatches) {
    const name = nm[1];
    const context = text.substring(nm.index, Math.min(text.length, nm.index + 600));

    const salaryMatch = context.match(
      /\$([0-9,]+)(?:\/year|per year|annually|a year|,000\b)/i
    );
    if (salaryMatch) {
      let amount = parseFloat(salaryMatch[1].replace(/,/g, ''));
      // Handle "k" notation
      if (context.match(/\$\d+k\b/i)) {
        const kMatch = context.match(/\$(\d+)k\b/i);
        if (kMatch) amount = parseInt(kMatch[1]) * 1000;
      }

      const isContractor = context.match(
        /independent contractor|self.employ|freelance|own business/i
      );
      const isSE = !!isContractor;

      if (amount > 10000 && amount < 2000000) {
        incomes.push({
          name: val(name),
          annual: val(amount),
          monthly: val(Math.round(amount / 12)),
          type: isSE ? val('Self-Employment') : val('W-2 Employment'),
          isContractor: isSE,
        });
      }
    }
  }

  // Dedup by name
  const seen = new Set();
  return incomes.filter((inc) => {
    const key = inc.name?.value;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function extractSavings(text) {
  const savings = [];

  const accountPatterns = [
    {
      regex: /(?:IRA|Individual Retirement Account)[^.]*?\$([0-9,]+)/gi,
      type: 'IRA',
    },
    {
      regex: /401\(k\)[^.]*?\$([0-9,]+)/gi,
      type: '401(k)',
    },
    {
      regex: /403\(b\)[^.]*?\$([0-9,]+)/gi,
      type: '403(b)',
    },
    {
      regex: /(?:checking|savings)[^.]*?\$([0-9,]+)/gi,
      type: 'Checking/Savings',
    },
    {
      regex: /529[^.]*?\$([0-9,]+)/gi,
      type: '529 Plan',
    },
    {
      regex: /brokerage[^.]*?\$([0-9,]+)/gi,
      type: 'Taxable Brokerage',
    },
    {
      regex: /(?:trust fund|trust)[^.]*?\$([0-9,]+)/gi,
      type: 'Trust Fund',
    },
    {
      regex: /(?:emergency fund|cash)[^.]*?\$([0-9,]+)/gi,
      type: 'Emergency Fund/Cash',
    },
  ];

  for (const pat of accountPatterns) {
    const matches = [...text.matchAll(pat.regex)];
    for (const m of matches) {
      const amount = parseFloat(m[1].replace(/,/g, ''));
      if (amount > 100) {
        savings.push({
          type: val(pat.type),
          balance: val(amount),
          description: val(m[0].substring(0, 60)),
        });
      }
    }
  }

  return savings;
}

function extractDebts(text) {
  const debts = [];

  // Credit cards
  const ccMatches = [
    ...text.matchAll(
      /credit card[^.]*?\$([0-9,]+)[^.]*?(?:at\s+)?([0-9]+\.?[0-9]*)\s*%/gi
    ),
  ];
  for (const m of ccMatches) {
    const balance = parseFloat(m[1].replace(/,/g, ''));
    const apr = parseFloat(m[2]) / 100;
    if (balance > 0) {
      debts.push({
        name: val('Credit Card'),
        balance: val(balance),
        apr: val(apr),
        minPayment: assumed(Math.max(25, Math.round(balance * 0.02))),
        type: 'Credit Card',
      });
    }
  }

  // Mortgage
  const mortgageMatch = text.match(
    /mortgage[^.]*?\$([0-9,]+)[^.]*?(?:at\s+)?([0-9]+\.?[0-9]*)\s*%/i
  );
  if (mortgageMatch) {
    const balance = parseFloat(mortgageMatch[1].replace(/,/g, ''));
    const rate = parseFloat(mortgageMatch[2]) / 100;
    const pmtMatch = text.match(/(?:mortgage|monthly)[^.]*?\$([0-9,]+)(?:\s*(?:PITI|payment|per month))/i);
    debts.push({
      name: val('Mortgage'),
      balance: val(balance),
      apr: val(rate),
      minPayment: pmtMatch
        ? val(parseFloat(pmtMatch[1].replace(/,/g, '')))
        : assumed(Math.round((balance * (rate / 12)) / (1 - Math.pow(1 + rate / 12, -360)))),
      type: 'Mortgage',
    });
  }

  // Car/auto loans
  const carMatches = [
    ...text.matchAll(
      /(?:car|auto|vehicle|truck)\s+loan[^.]*?\$([0-9,]+)[^.]*?(?:at\s+)?([0-9]+\.?[0-9]*)\s*%/gi
    ),
  ];
  for (const m of carMatches) {
    const balance = parseFloat(m[1].replace(/,/g, ''));
    const rate = parseFloat(m[2]) / 100;
    debts.push({
      name: val('Auto Loan'),
      balance: val(balance),
      apr: val(rate),
      minPayment: assumed(Math.round(monthlyPmt(balance, rate, 60))),
      type: 'Auto Loan',
    });
  }

  // Generic loans (boat, personal, student)
  const loanTypes = [
    { keyword: 'boat', name: 'Boat Loan' },
    { keyword: 'student loan', name: 'Student Loan' },
    { keyword: 'personal loan', name: 'Personal Loan' },
  ];

  for (const lt of loanTypes) {
    const regex = new RegExp(
      `${lt.keyword}[^.]*?\\$([0-9,]+)[^.]*?(?:at\\s+)?([0-9]+\\.?[0-9]*)\\s*%`,
      'i'
    );
    const m = text.match(regex);
    if (m) {
      const balance = parseFloat(m[1].replace(/,/g, ''));
      const rate = parseFloat(m[2]) / 100;
      debts.push({
        name: val(lt.name),
        balance: val(balance),
        apr: val(rate),
        minPayment: assumed(Math.round(monthlyPmt(balance, rate, 60))),
        type: lt.name,
      });
    }
  }

  return debts;
}

// Helper to avoid circular import
function monthlyPmt(pv, annualRate, months) {
  if (annualRate === 0) return pv / months;
  const r = annualRate / 12;
  return (pv * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}

function extractInsurance(text) {
  const coverage = {
    life: [],
    health: { hasInsurance: false, type: null, monthlyPremium: null },
    disability: { hasShortTerm: false, hasLongTerm: false },
    auto: { hasCoverage: false, annual: null },
    homeowners: { hasCoverage: false, annual: null },
    umbrella: false,
    longTermCare: false,
  };

  // Life insurance
  const lifeMatches = [
    ...text.matchAll(
      /(?:term|whole|life)\s+(?:life\s+)?insurance[^.]*?\$([0-9,]+)/gi
    ),
  ];
  for (const m of lifeMatches) {
    const amount = parseFloat(m[1].replace(/,/g, ''));
    if (amount >= 50000) {
      coverage.life.push({
        amount: val(amount),
        description: val(m[0].substring(0, 80)),
      });
    }
  }

  // Health insurance
  if (text.match(/health insurance|medical insurance|health plan|HDHP|HMO|PPO/i)) {
    coverage.health.hasInsurance = true;
    if (text.match(/HDHP|high.deductible/i)) coverage.health.type = 'HDHP';
    else if (text.match(/HMO/i)) coverage.health.type = 'HMO';
    else coverage.health.type = 'PPO/Other';

    const premMatch = text.match(
      /health[^.]*?\$([0-9,]+)\s*\/month|health[^.]*?premium[^.]*?\$([0-9,]+)/i
    );
    if (premMatch) {
      coverage.health.monthlyPremium = val(
        parseFloat((premMatch[1] || premMatch[2]).replace(/,/g, ''))
      );
    }
  }

  // No health insurance
  if (text.match(/no health insurance/i)) {
    coverage.health.hasInsurance = false;
  }

  // Disability
  if (text.match(/short.term disability|STD/i)) coverage.disability.hasShortTerm = true;
  if (text.match(/long.term disability|LTD/i)) coverage.disability.hasLongTerm = true;

  // Auto
  const autoInsMatch = text.match(
    /(?:auto|car|vehicle)\s+insurance[^.]*?\$([0-9,]+)/i
  );
  if (autoInsMatch) {
    coverage.auto.hasCoverage = true;
    coverage.auto.annual = val(parseFloat(autoInsMatch[1].replace(/,/g, '')));
  }

  // Homeowners/Renters
  const homeInsMatch = text.match(
    /(?:homeowners?|renters?)\s+insurance[^.]*?\$([0-9,]+)/i
  );
  if (homeInsMatch) {
    coverage.homeowners.hasCoverage = true;
    coverage.homeowners.annual = val(
      parseFloat(homeInsMatch[1].replace(/,/g, ''))
    );
  }

  // Umbrella
  if (text.match(/umbrella\s+(?:policy|insurance|coverage)/i)) {
    coverage.umbrella = true;
  }

  // Long-term care
  if (text.match(/long.term care/i)) {
    coverage.longTermCare = text.match(/no long.term care/i) ? false : true;
  }

  return coverage;
}

function extractTaxes(text) {
  const taxes = {
    filingStatus: 'mfj',
    refundOrOwed: null,
    refundAmount: null,
    owedAmount: null,
    selfEmployed: false,
    hasQEP: false,
    hasCARESIssue: false,
    isPSLF: false,
    notes: [],
  };

  // Refund
  const refundMatch = text.match(/\$([0-9,]+)\s*(?:federal\s+)?tax\s+refund/i);
  if (refundMatch) {
    taxes.refundOrOwed = 'refund';
    taxes.refundAmount = val(parseFloat(refundMatch[1].replace(/,/g, '')));
  }

  // Owed
  const owedMatch = text.match(/owe[sd]?\s+\$([0-9,]+)(?:\s+federal)?/i);
  if (owedMatch) {
    taxes.refundOrOwed = 'owed';
    taxes.owedAmount = val(parseFloat(owedMatch[1].replace(/,/g, '')));
  }

  // Self employment
  if (text.match(/self.employ|independent contractor|Schedule C/i)) {
    taxes.selfEmployed = true;
  }

  // CARES Act
  if (text.match(/CARES Act/i)) {
    taxes.hasCARESIssue = true;
    taxes.notes.push('CARES Act withdrawal may require amended returns');
  }

  // PSLF
  if (text.match(/PSLF|Public Service Loan Forgiveness/i)) {
    taxes.isPSLF = true;
    taxes.notes.push('PSLF eligibility should be verified with student loan servicer');
  }

  // QEP (quarterly estimated payments)
  if (text.match(/quarterly|estimated tax|1099/i)) {
    taxes.hasQEP = true;
  }

  // Determine filing status
  if (text.match(/single|unmarried/i) && !text.match(/married/i)) {
    taxes.filingStatus = 'single';
  }

  return taxes;
}

function extractHousing(text) {
  const housing = {
    owns: false,
    rents: false,
    mortgageBalance: null,
    mortgageRate: null,
    homeValue: null,
    monthlyMortgage: null,
    monthlyRent: null,
    hasPMI: false,
    pmiAmount: null,
    yearsRemaining: null,
  };

  // Ownership
  if (text.match(/mortgage|homeowner|own(?:s)?\s+their\s+home|own\s+a\s+home/i)) {
    housing.owns = true;
  }
  if (text.match(/rent(?:s)?\s+(?:a\s+)?(?:an?\s+)?apartment|rent(?:s)?\s+their|tenant/i)) {
    housing.rents = true;
    housing.owns = false;
  }

  // Mortgage balance
  const mortgBalMatch = text.match(
    /mortgage\s+balance[^$]*?\$([0-9,]+)|current\s+mortgage[^$]*?\$([0-9,]+)/i
  );
  if (mortgBalMatch) {
    housing.mortgageBalance = val(
      parseFloat((mortgBalMatch[1] || mortgBalMatch[2]).replace(/,/g, ''))
    );
  }

  // Mortgage rate
  const mortgRateMatch = text.match(/mortgage[^.%]*?([0-9]+\.?[0-9]*)\s*%/i);
  if (mortgRateMatch) {
    housing.mortgageRate = val(parseFloat(mortgRateMatch[1]) / 100);
  }

  // Home value
  const valueMatch = text.match(
    /(?:home|house|property)[^.]*?(?:valued?|appraised|worth)[^$]*?\$([0-9,]+)/i
  );
  if (valueMatch) {
    housing.homeValue = val(parseFloat(valueMatch[1].replace(/,/g, '')));
  }

  // Rent
  const rentMatch = text.match(/rent[^.]*?\$([0-9,]+)\s*(?:\/month|per month|a month)/i);
  if (rentMatch) {
    housing.monthlyRent = val(parseFloat(rentMatch[1].replace(/,/g, '')));
  }

  // PMI
  if (text.match(/PMI|private mortgage insurance/i)) {
    housing.hasPMI = true;
    const pmiMatch = text.match(/PMI[^$]*?\$([0-9,]+)|private mortgage insurance[^$]*?\$([0-9,]+)/i);
    if (pmiMatch) {
      housing.pmiAmount = val(
        parseFloat((pmiMatch[1] || pmiMatch[2]).replace(/,/g, ''))
      );
    }
  }

  // Years remaining on mortgage
  const yearsMatch = text.match(/(\d+)\s+years?\s+remaining/i);
  if (yearsMatch) {
    housing.yearsRemaining = val(parseInt(yearsMatch[1]));
  }

  return housing;
}

function extractSpecialConsiderations(text) {
  const flags = [];

  const keywords = [
    {
      pattern: /independent contractor|self.employ|1099/i,
      flag: 'self_employment',
      label: 'Self-Employment',
      description: 'Self-employment tax, quarterly estimated payments, SEP-IRA eligibility',
    },
    {
      pattern: /CARES Act/i,
      flag: 'cares_act',
      label: 'CARES Act Withdrawal',
      description: 'Potential tax liability from 403(b)/401(k) CARES Act withdrawal',
    },
    {
      pattern: /PSLF|Public Service Loan Forgiveness/i,
      flag: 'pslf',
      label: 'PSLF Eligibility',
      description: 'Public Service Loan Forgiveness may apply — verify qualifying employment and payments',
    },
    {
      pattern: /PMI|private mortgage insurance/i,
      flag: 'pmi',
      label: 'PMI Removal Opportunity',
      description: 'Private Mortgage Insurance may be removable when LTV reaches 80%',
    },
    {
      pattern: /inherited|inheritance|estate/i,
      flag: 'inheritance',
      label: 'Inherited Assets',
      description: 'Inherited assets may have stepped-up cost basis — tax implications vary',
    },
    {
      pattern: /work visa|visa|immigration|ITIN/i,
      flag: 'immigration',
      label: 'Immigration/Visa Status',
      description: 'Immigration status may affect available financial products and tax obligations',
    },
    {
      pattern: /no health insurance|uninsured/i,
      flag: 'no_health_ins',
      label: 'No Health Insurance',
      description: 'Family lacks health insurance — catastrophic financial risk',
    },
    {
      pattern: /guardian|ward|custody/i,
      flag: 'guardianship',
      label: 'Legal Guardianship',
      description: 'Legal guardian of minor — additional financial planning considerations',
    },
    {
      pattern: /eldercare|aging parent|nursing home|memory care/i,
      flag: 'eldercare',
      label: 'Eldercare Responsibilities',
      description: 'Eldercare costs and potential long-term care needs for family member',
    },
    {
      pattern: /pension/i,
      flag: 'pension',
      label: 'Defined Benefit Pension',
      description: 'Pension income in retirement — coordinate with other retirement assets',
    },
    {
      pattern: /concentrated|single stock|inherited.*stock/i,
      flag: 'concentrated_position',
      label: 'Concentrated Stock Position',
      description: 'Concentrated stock creates unsystematic risk and potential capital gains',
    },
    {
      pattern: /HSA|health savings account/i,
      flag: 'hsa',
      label: 'HSA Opportunity',
      description: 'HDHP enrollment enables HSA contributions with triple tax advantage',
    },
    {
      pattern: /20%|predatory|family friend|loan shark/i,
      flag: 'predatory_loan',
      label: 'High-Rate / Predatory Loan',
      description: 'Loan with rate above 15% should be refinanced immediately',
    },
    {
      pattern: /teacher|403\(b\)|STRS|TRS/i,
      flag: 'teacher_retirement',
      label: 'Teacher Retirement System',
      description: 'State teacher retirement system may affect Social Security benefits (WEP/GPO)',
    },
    {
      pattern: /100%\s+cash|money market|not invested|sitting in cash/i,
      flag: 'uninvested_cash',
      label: 'Uninvested Retirement Assets',
      description: 'Retirement account assets in cash/money market — significant opportunity cost',
    },
    {
      pattern: /CHIP|Medicaid/i,
      flag: 'chip',
      label: 'CHIP/Medicaid Eligibility',
      description: 'Children may qualify for CHIP based on household income',
    },
  ];

  for (const kw of keywords) {
    if (text.match(kw.pattern)) {
      flags.push({
        flag: kw.flag,
        label: kw.label,
        description: kw.description,
        source: 'FROM_CASE',
      });
    }
  }

  return flags;
}

function extractExpenses(text) {
  const expenses = [];
  const lines = text.split('\n');
  let inExpenseSection = false;

  for (const line of lines) {
    if (line.match(/monthly.*(expense|living|budget)/i)) {
      inExpenseSection = true;
      continue;
    }
    if (inExpenseSection) {
      const m = line.match(/[-•]\s*(.+?):\s*\$([0-9,]+)/);
      if (m) {
        expenses.push({
          category: val(m[1].trim()),
          amount: val(parseFloat(m[2].replace(/,/g, ''))),
        });
      }
      if (line.trim() === '' && expenses.length > 2) {
        inExpenseSection = false;
      }
    }
  }

  return expenses;
}

export function parseCaseStudy(text) {
  const result = {
    familyName: extractFamilyName(text),
    familyMembers: extractFamilyMembers(text),
    goals: extractGoals(text),
    income: extractIncome(text),
    savings: extractSavings(text),
    debts: extractDebts(text),
    insurance: extractInsurance(text),
    taxes: extractTaxes(text),
    housing: extractHousing(text),
    expenses: extractExpenses(text),
    specialConsiderations: extractSpecialConsiderations(text),
    rawText: text,
  };

  // Calculate derived fields
  const totalAnnualIncome = result.income.reduce(
    (sum, inc) => sum + (inc.annual?.value || 0),
    0
  );
  result.totalAnnualIncome = val(totalAnnualIncome);
  result.totalMonthlyIncome = val(Math.round(totalAnnualIncome / 12));

  return result;
}
