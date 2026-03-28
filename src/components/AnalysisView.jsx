import { useState } from 'react';
import { ChevronLeft, Download, Settings } from 'lucide-react';
import Dashboard from './analysis/Dashboard';
import BudgetBuilder from './analysis/BudgetBuilder';
import DebtAnalysis from './analysis/DebtAnalysis';
import SavingsInvesting from './analysis/SavingsInvesting';
import InsuranceAudit from './analysis/InsuranceAudit';
import TaxStrategy from './analysis/TaxStrategy';
import SpecialConsiderations from './analysis/SpecialConsiderations';
import SlideOutline from './analysis/SlideOutline';
import JudgeQA from './analysis/JudgeQA';
import { DEFAULT_ASSUMPTIONS } from '../data/assumptions';
import { fmt } from '../utils/formatters';

const TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'budget', label: 'Budget' },
  { id: 'debt', label: 'Debt Analysis' },
  { id: 'savings', label: 'Savings & Investing' },
  { id: 'insurance', label: 'Insurance' },
  { id: 'tax', label: 'Tax Strategy' },
  { id: 'special', label: 'Special Issues' },
  { id: 'slides', label: 'Slide Outline' },
  { id: 'qa', label: 'Judge Q&A' },
];

function AssumptionsPanel({ assumptions, onChange, onClose }) {
  const [local, setLocal] = useState({ ...assumptions });

  const update = (key, val) => setLocal((prev) => ({ ...prev, [key]: parseFloat(val) }));

  const fields = [
    { key: 'stockReturn', label: 'Stock Return', isPercent: true },
    { key: 'bondReturn', label: 'Bond Return', isPercent: true },
    { key: 'inflation', label: 'Inflation Rate', isPercent: true },
    { key: 'collegeInflation', label: 'College Cost Inflation', isPercent: true },
    { key: 'publicUniversityCost', label: 'Public University Annual Cost', isPercent: false },
    { key: 'privateUniversityCost', label: 'Private University Annual Cost', isPercent: false },
    { key: 'safeWithdrawalRate', label: 'Safe Withdrawal Rate', isPercent: true },
    { key: 'retirementReplacement', label: 'Retirement Replacement Rate', isPercent: true },
    { key: 'emergencyFundMonths', label: 'Emergency Fund Target (months)', isPercent: false },
    { key: 'defaultRetirementAge', label: 'Default Retirement Age', isPercent: false },
    { key: 'socialSecurityBenefit', label: 'Social Security Benefit (annual)', isPercent: false },
  ];

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div className="bg-navy border border-navy-light rounded-lg w-full max-w-lg max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-navy-light">
          <h3 className="font-serif font-bold text-gold">Global Assumptions</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">✕</button>
        </div>
        <div className="p-4 space-y-3">
          {fields.map((f) => (
            <div key={f.key} className="flex items-center justify-between gap-2">
              <label className="text-sm text-slate-300 flex-1">{f.label}</label>
              <div className="flex items-center gap-1">
                {!f.isPercent && f.key.includes('Cost') && <span className="text-slate-400 text-xs">$</span>}
                <input
                  type="number"
                  value={f.isPercent ? (local[f.key] * 100).toFixed(1) : local[f.key]}
                  step={f.isPercent ? '0.1' : f.key.includes('Cost') ? '1000' : '1'}
                  onChange={(e) => update(f.key, f.isPercent ? parseFloat(e.target.value) / 100 : e.target.value)}
                  className="w-24 text-right"
                />
                {f.isPercent && <span className="text-slate-400 text-xs">%</span>}
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-2 p-4 border-t border-navy-light">
          <button
            onClick={() => { onChange(local); onClose(); }}
            className="btn-primary flex-1"
          >
            Apply Changes
          </button>
          <button
            onClick={() => { setLocal({ ...DEFAULT_ASSUMPTIONS }); }}
            className="btn-secondary"
          >
            Reset Defaults
          </button>
          <button onClick={onClose} className="btn-secondary">Cancel</button>
        </div>
      </div>
    </div>
  );
}

export default function AnalysisView({ data, assumptions, onAssumptionsChange, onBack }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [showAssumptions, setShowAssumptions] = useState(false);

  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj) || 0;
  const totalAnnualIncome = (data.income || []).reduce((s, i) => s + getV(i.annual), 0);

  const exportMarkdown = () => {
    const md = `# ${data.familyName} Family — NPFC Analysis

**Date:** ${new Date().toLocaleDateString()}
**Combined Annual Income:** ${fmt.currency(totalAnnualIncome)}
**Family Members:** ${(data.familyMembers || []).map((m) => `${m.name} (${m.age})`).join(', ')}

## Goals
${(data.goals || []).map((g) => `- [${g.category}] ${g.text}`).join('\n')}

## Debts
${(data.debts || []).map((d) => `- ${getV(d.name)}: ${fmt.currency(getV(d.balance))} at ${fmt.percent(getV(d.apr))}`).join('\n')}

## Savings
${(data.savings || []).map((s) => `- ${getV(s.type)}: ${fmt.currency(getV(s.balance))}`).join('\n')}

## Key Findings
${(data.specialConsiderations || []).map((sc) => `- **${sc.label}**: ${sc.description}`).join('\n')}
`;
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data.familyName}-analysis.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabProps = { data, assumptions };

  return (
    <div>
      {/* Analysis Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-gold">
            {data.familyName} Family — Full Analysis
          </h2>
          <p className="text-slate-400 text-sm">
            Combined income: {fmt.currency(totalAnnualIncome)} | {(data.debts || []).length} debts | {(data.savings || []).length} accounts
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowAssumptions(true)} className="btn-secondary flex items-center gap-1 text-sm">
            <Settings size={13} /> Assumptions
          </button>
          <button onClick={exportMarkdown} className="btn-secondary flex items-center gap-1 text-sm">
            <Download size={13} /> Export
          </button>
          <button onClick={onBack} className="btn-secondary flex items-center gap-1 text-sm">
            <ChevronLeft size={13} /> Back
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-1 mb-4 border-b border-navy-light pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded text-sm font-semibold transition-colors ${
              activeTab === tab.id
                ? 'bg-gold text-navy'
                : 'text-slate-400 hover:text-white hover:bg-navy-light'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'dashboard' && <Dashboard {...tabProps} />}
        {activeTab === 'budget' && <BudgetBuilder {...tabProps} />}
        {activeTab === 'debt' && <DebtAnalysis {...tabProps} />}
        {activeTab === 'savings' && <SavingsInvesting {...tabProps} />}
        {activeTab === 'insurance' && <InsuranceAudit {...tabProps} />}
        {activeTab === 'tax' && <TaxStrategy {...tabProps} />}
        {activeTab === 'special' && <SpecialConsiderations {...tabProps} />}
        {activeTab === 'slides' && <SlideOutline {...tabProps} />}
        {activeTab === 'qa' && <JudgeQA {...tabProps} />}
      </div>

      {/* Assumptions Panel */}
      {showAssumptions && (
        <AssumptionsPanel
          assumptions={assumptions}
          onChange={onAssumptionsChange}
          onClose={() => setShowAssumptions(false)}
        />
      )}
    </div>
  );
}
