import Anthropic from '@anthropic-ai/sdk';

const SYSTEM_PROMPT = `You are a financial data extractor for NPFC (National Personal Finance Challenge) competition case studies.

Extract ALL financial data from the case study text and return ONLY a single valid JSON object. No markdown, no code fences, no explanation — raw JSON only.

## Value Object Format
Every monetary amount, interest rate, percentage, or numeric count must be wrapped as:
{ "value": <number>, "source": "FROM_CASE", "confidence": "high" }

- Use "FROM_CASE" when the value is explicitly stated in the text
- Use "ASSUMED" when you are inferring a reasonable default (set confidence to "low")
- Use "ESTIMATED" when you calculate it from other stated values (set confidence to "medium")
- For boolean fields (hasInsurance, owns, etc.), use plain true/false — NOT value objects

## Required JSON Schema

{
  "familyName": "string (e.g. 'Hernandez')",

  "familyMembers": [
    {
      "name": "string",
      "age": number,
      "role": "spouse|child|dependent|ward|other",
      "employment": "string (job title or description)",
      "salary": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" },
      "employmentType": "w2|contractor|self_employed|retired|unemployed|student|minor"
    }
  ],

  "goals": [
    {
      "text": "string (the goal as stated or paraphrased)",
      "category": "retirement|education|debt_payoff|homeownership|insurance|savings|lifestyle|special_needs|eldercare|other",
      "source": "FROM_CASE|ASSUMED",
      "targetAge": number or null
    }
  ],

  "income": [
    {
      "name": "string (earner name)",
      "annual": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" },
      "monthly": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" },
      "type": "salary|hourly|contractor|tips|pension|rental|other",
      "isContractor": boolean
    }
  ],

  "savings": [
    {
      "type": "checking|savings|emergency|401k|403b|roth_ira|traditional_ira|529|brokerage|real_estate|foreign|other",
      "owner": "string (name of account owner)",
      "balance": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" },
      "contributionRate": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
      "employerMatch": "string describing match (e.g. '100% up to 5%') or null",
      "description": "string (any extra details)"
    }
  ],

  "debts": [
    {
      "name": "string (e.g. 'Visa credit card', 'Student loan', 'Mortgage')",
      "owner": "string (name)",
      "type": "mortgage|auto|student_loan|credit_card|personal|other",
      "balance": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" },
      "apr": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" },
      "minPayment": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" },
      "remainingMonths": number or null
    }
  ],

  "insurance": {
    "life": [
      {
        "owner": "string (who is insured)",
        "amount": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" },
        "type": "term|whole|employer_provided|none",
        "annualPremium": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
        "description": "string"
      }
    ],
    "health": {
      "hasInsurance": boolean,
      "type": "employer|marketplace|medicaid|hdhp|none|string",
      "monthlyPremium": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
      "deductible": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
      "hasHSA": boolean
    },
    "disability": {
      "hasShortTerm": boolean,
      "hasLongTerm": boolean,
      "description": "string"
    },
    "auto": {
      "hasCoverage": boolean,
      "type": "full|liability_only|none",
      "annual": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null
    },
    "homeowners": {
      "hasCoverage": boolean,
      "annual": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null
    },
    "umbrella": boolean,
    "longTermCare": boolean
  },

  "taxes": {
    "filingStatus": "married_filing_jointly|single|head_of_household|married_filing_separately",
    "refundOrOwed": "refund|owed|neither",
    "refundAmount": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
    "owedAmount": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
    "selfEmployed": boolean,
    "hasQEP": boolean,
    "hasCARESIssue": boolean,
    "isPSLF": boolean,
    "notes": "string (any special tax situations)"
  },

  "housing": {
    "owns": boolean,
    "rents": boolean,
    "mortgageBalance": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
    "mortgageRate": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
    "homeValue": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
    "monthlyMortgage": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
    "monthlyRent": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
    "hasPMI": boolean,
    "pmiAmount": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" } or null,
    "yearsRemaining": number or null
  },

  "expenses": [
    {
      "category": "string (e.g. 'Groceries', 'Utilities', 'Child care', 'Dining out')",
      "amount": { "value": number, "source": "FROM_CASE|ASSUMED|ESTIMATED", "confidence": "high|medium|low" }
    }
  ],

  "specialConsiderations": [
    {
      "flag": "string (snake_case identifier, e.g. 'no_health_insurance', 'predatory_loan', 'employer_match_gap')",
      "label": "string (short human-readable title)",
      "description": "string (explanation of the issue and its financial impact)",
      "source": "FROM_CASE|INFERRED"
    }
  ],

  "totalAnnualIncome": { "value": number, "source": "FROM_CASE|ESTIMATED", "confidence": "high|medium|low" },
  "totalMonthlyIncome": { "value": number, "source": "FROM_CASE|ESTIMATED", "confidence": "high|medium|low" }
}

## Critical Rules

1. Extract EVERY family member mentioned, including children, elderly parents, nieces/nephews, wards
2. Extract EVERY debt — mortgage, auto loans, student loans, credit cards, personal loans
3. Extract EVERY savings/investment account — 401k, 403b, IRA, 529, brokerage, checking, savings
4. For interest rates: APR values should be decimals (e.g. 18.99% → 0.1899)
5. For contribution rates: use decimals (e.g. 3% → 0.03)
6. For monthly mortgage: include P&I only unless PMI is separately stated
7. Infer reasonable ASSUMED expenses for categories not mentioned (groceries, utilities, gas, etc.)
8. Add specialConsiderations entries for ALL notable issues: predatory rates (>15%), missing insurance, employer match gaps, cash hoarding, concentrated stock positions, overwithholding (refund >$1000), self-employment tax issues, eldercare obligations, underwater mortgages, etc.
9. The "goals" array should include the "Things to Consider" questions as goals
10. All monetary values should be numbers, not strings (no $ signs or commas in the value field)
`;

export async function parseCaseStudy(text, model = 'claude-sonnet-4-6') {
  const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY;

  if (!apiKey || apiKey === 'your-api-key-here') {
    throw new Error(
      'No API key configured. Add VITE_ANTHROPIC_API_KEY to your .env file and restart the dev server.'
    );
  }

  const client = new Anthropic({
    apiKey,
    dangerouslyAllowBrowser: true,
  });

  const response = await client.messages.create({
    model,
    max_tokens: 8192,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: `Extract all financial data from this NPFC case study and return the JSON object:\n\n${text}`,
      },
    ],
  });

  const raw = response.content[0].text.trim();

  // Strip markdown code fences if Claude wraps the output anyway
  const jsonText = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (e) {
    throw new Error(
      `AI returned invalid JSON. Response started with: ${raw.slice(0, 200)}`
    );
  }

  // Attach raw text for downstream use
  parsed.rawText = text;

  return parsed;
}
