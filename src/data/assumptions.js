export const DEFAULT_ASSUMPTIONS = {
  stockReturn: 0.07,
  bondReturn: 0.04,
  cashReturn: 0.00,
  inflation: 0.03,
  collegeInflation: 0.05,
  publicUniversityCost: 25000,
  privateUniversityCost: 55000,
  safeWithdrawalRate: 0.04,
  retirementReplacement: 0.80,
  lifeInsuranceMultipleMin: 10,
  lifeInsuranceMultipleMax: 12,
  emergencyFundMonths: 6,
  defaultTaxRate: 0.22,
  selfEmploymentTax: 0.153,
  socialSecurityBenefit: 18000,
  defaultRetirementAge: 67,
  marketRateMortgage: 0.065,
};

export const TAX_BRACKETS_2024_MFJ = [
  { min: 0, max: 23200, rate: 0.10 },
  { min: 23200, max: 94300, rate: 0.12 },
  { min: 94300, max: 201050, rate: 0.22 },
  { min: 201050, max: 383900, rate: 0.24 },
  { min: 383900, max: 487450, rate: 0.32 },
  { min: 487450, max: 731200, rate: 0.35 },
  { min: 731200, max: Infinity, rate: 0.37 },
];

export const TAX_BRACKETS_2024_SINGLE = [
  { min: 0, max: 11600, rate: 0.10 },
  { min: 11600, max: 47150, rate: 0.12 },
  { min: 47150, max: 100525, rate: 0.22 },
  { min: 100525, max: 191950, rate: 0.24 },
  { min: 191950, max: 243725, rate: 0.32 },
  { min: 243725, max: 609350, rate: 0.35 },
  { min: 609350, max: Infinity, rate: 0.37 },
];

export const CONTRIBUTION_LIMITS_2024 = {
  k401: 23000,
  k401CatchUp: 30500,
  ira: 7000,
  iraCatchUp: 8000,
  hsa_individual: 4150,
  hsa_family: 8300,
  section529_annual_gift: 18000,
};
