import { useState } from 'react';
import { ChevronLeft, CheckCircle, Plus, Trash2 } from 'lucide-react';
import Badge from './ui/Badge';
import { fmt } from '../utils/formatters';

function EditableField({ value: initVal, source, onChange, type = 'text', prefix = '' }) {
  const [v, setV] = useState(initVal ?? '');
  const handleChange = (e) => {
    const newVal = type === 'number' ? parseFloat(e.target.value) || 0 : e.target.value;
    setV(e.target.value);
    onChange(newVal);
  };
  return (
    <div className="flex items-center gap-1.5">
      {prefix && <span className="text-slate-400">{prefix}</span>}
      <input
        type={type}
        value={v}
        onChange={handleChange}
        className="w-full"
      />
      <Badge source={source} />
    </div>
  );
}

function SectionCard({ title, children }) {
  return (
    <div className="card mb-4">
      <div className="card-header">{title}</div>
      {children}
    </div>
  );
}

export default function ReviewView({ data, onConfirm, onBack }) {
  const [d, setD] = useState(() => JSON.parse(JSON.stringify(data)));

  const update = (path, value) => {
    setD((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const keys = path.split('.');
      let obj = next;
      for (let i = 0; i < keys.length - 1; i++) obj = obj[keys[i]];
      obj[keys[keys.length - 1]] = value;
      return next;
    });
  };

  const updateNestedVal = (path, value) => {
    setD((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const keys = path.split('.');
      let obj = next;
      for (let i = 0; i < keys.length - 1; i++) obj = obj[keys[i]];
      const last = keys[keys.length - 1];
      if (obj[last] && typeof obj[last] === 'object' && 'value' in obj[last]) {
        obj[last].value = value;
      } else {
        obj[last] = value;
      }
      return next;
    });
  };

  const getV = (obj) => (obj && typeof obj === 'object' && 'value' in obj ? obj.value : obj);
  const getSrc = (obj) => (obj && typeof obj === 'object' ? obj.source : 'ASSUMED');

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="font-serif text-2xl font-bold text-gold">
            Review Parsed Data — {d.familyName} Family
          </h2>
          <p className="text-slate-400 text-sm">
            Review and correct any values before the full analysis. All fields are editable.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="btn-secondary flex items-center gap-2">
            <ChevronLeft size={14} /> Back
          </button>
          <button
            onClick={() => onConfirm(d)}
            className="btn-primary flex items-center gap-2"
          >
            <CheckCircle size={14} /> Confirm &amp; Analyze
          </button>
        </div>
      </div>

      {/* Family Members */}
      <SectionCard title="Family Members">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Age</th>
              <th>Role</th>
              <th>Employment</th>
              <th>Annual Income</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {(d.familyMembers || []).map((m, i) => (
              <tr key={i}>
                <td>
                  <input
                    type="text"
                    value={m.name}
                    onChange={(e) => updateNestedVal(`familyMembers.${i}.name`, e.target.value)}
                    className="w-28"
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={m.age}
                    onChange={(e) => updateNestedVal(`familyMembers.${i}.age`, parseInt(e.target.value))}
                    className="w-16"
                  />
                </td>
                <td>
                  <select
                    value={m.role}
                    onChange={(e) => updateNestedVal(`familyMembers.${i}.role`, e.target.value)}
                  >
                    {['Primary', 'Spouse', 'Child', 'Dependent Adult', 'Other'].map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="text"
                    value={m.employment || ''}
                    onChange={(e) => updateNestedVal(`familyMembers.${i}.employment`, e.target.value)}
                    className="w-36"
                  />
                </td>
                <td>
                  {m.salary ? (
                    <input
                      type="number"
                      value={getV(m.salary) || ''}
                      onChange={(e) =>
                        updateNestedVal(`familyMembers.${i}.salary`, { value: parseFloat(e.target.value), source: m.salary?.source || 'FROM_CASE' })
                      }
                      className="w-28"
                    />
                  ) : (
                    <span className="text-slate-500 text-xs">—</span>
                  )}
                </td>
                <td><Badge source={m.salary?.source || 'ASSUMED'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      {/* Goals */}
      <SectionCard title="Financial Goals">
        <div className="space-y-2">
          {(d.goals || []).map((g, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
                g.category === 'retirement' ? 'bg-blue-900 text-blue-200' :
                g.category === 'education' ? 'bg-green-900 text-green-200' :
                g.category === 'debt' ? 'bg-red-900 text-red-200' :
                g.category === 'savings' ? 'bg-amber-900 text-amber-200' :
                'bg-purple-900 text-purple-200'
              }`}>
                {g.category}
              </span>
              <input
                type="text"
                value={g.text}
                onChange={(e) => updateNestedVal(`goals.${i}.text`, e.target.value)}
                className="flex-1"
              />
              <button
                onClick={() => setD((prev) => ({ ...prev, goals: prev.goals.filter((_, j) => j !== i) }))}
                className="text-red-500 hover:text-red-400"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          <button
            onClick={() => setD((prev) => ({ ...prev, goals: [...(prev.goals || []), { text: 'New goal', category: 'general', source: 'ASSUMED' }] }))}
            className="btn-secondary text-xs flex items-center gap-1 mt-1"
          >
            <Plus size={12} /> Add Goal
          </button>
        </div>
      </SectionCard>

      {/* Income */}
      <SectionCard title="Income">
        <table className="data-table">
          <thead>
            <tr>
              <th>Person</th>
              <th>Annual Income</th>
              <th>Monthly Income</th>
              <th>Type</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {(d.income || []).map((inc, i) => (
              <tr key={i}>
                <td>{getV(inc.name)}</td>
                <td>
                  <input
                    type="number"
                    value={getV(inc.annual) || ''}
                    onChange={(e) => {
                      const annual = parseFloat(e.target.value) || 0;
                      setD((prev) => {
                        const next = JSON.parse(JSON.stringify(prev));
                        next.income[i].annual = { value: annual, source: 'FROM_CASE' };
                        next.income[i].monthly = { value: Math.round(annual / 12), source: 'ESTIMATED' };
                        return next;
                      });
                    }}
                    className="w-32"
                  />
                </td>
                <td className="text-slate-400">{fmt.currency(getV(inc.monthly))}</td>
                <td>
                  <select
                    value={getV(inc.type) || 'W-2 Employment'}
                    onChange={(e) => updateNestedVal(`income.${i}.type`, { value: e.target.value, source: 'FROM_CASE' })}
                  >
                    {['W-2 Employment', 'Self-Employment', 'Pension', 'Social Security', 'Investment', 'Other'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </td>
                <td><Badge source={getSrc(inc.annual)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      {/* Debts */}
      <SectionCard title="Debts">
        <table className="data-table">
          <thead>
            <tr>
              <th>Debt Name</th>
              <th>Balance</th>
              <th>APR</th>
              <th>Min. Payment</th>
              <th>Source</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {(d.debts || []).map((debt, i) => (
              <tr key={i}>
                <td>
                  <input
                    type="text"
                    value={getV(debt.name) || ''}
                    onChange={(e) => updateNestedVal(`debts.${i}.name`, { value: e.target.value, source: 'FROM_CASE' })}
                    className="w-36"
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={getV(debt.balance) || ''}
                    onChange={(e) => updateNestedVal(`debts.${i}.balance`, { value: parseFloat(e.target.value) || 0, source: 'FROM_CASE' })}
                    className="w-28"
                  />
                </td>
                <td>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      step="0.1"
                      value={((getV(debt.apr) || 0) * 100).toFixed(2)}
                      onChange={(e) => updateNestedVal(`debts.${i}.apr`, { value: parseFloat(e.target.value) / 100 || 0, source: 'FROM_CASE' })}
                      className="w-20"
                    />
                    <span className="text-slate-400 text-xs">%</span>
                  </div>
                </td>
                <td>
                  <input
                    type="number"
                    value={getV(debt.minPayment) || ''}
                    onChange={(e) => updateNestedVal(`debts.${i}.minPayment`, { value: parseFloat(e.target.value) || 0, source: debt.minPayment?.source || 'ASSUMED' })}
                    className="w-24"
                  />
                </td>
                <td><Badge source={getSrc(debt.balance)} /></td>
                <td>
                  <button
                    onClick={() => setD((prev) => ({ ...prev, debts: prev.debts.filter((_, j) => j !== i) }))}
                    className="text-red-500 hover:text-red-400"
                  >
                    <Trash2 size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          onClick={() => setD((prev) => ({
            ...prev,
            debts: [...(prev.debts || []), {
              name: { value: 'New Debt', source: 'ASSUMED' },
              balance: { value: 0, source: 'ASSUMED' },
              apr: { value: 0.10, source: 'ASSUMED' },
              minPayment: { value: 50, source: 'ASSUMED' },
              type: 'Other',
            }]
          }))}
          className="btn-secondary text-xs flex items-center gap-1 mt-2"
        >
          <Plus size={12} /> Add Debt
        </button>
      </SectionCard>

      {/* Savings & Assets */}
      <SectionCard title="Savings &amp; Assets">
        <table className="data-table">
          <thead>
            <tr>
              <th>Account Type</th>
              <th>Balance</th>
              <th>Description</th>
              <th>Source</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {(d.savings || []).map((s, i) => (
              <tr key={i}>
                <td>
                  <select
                    value={getV(s.type) || ''}
                    onChange={(e) => updateNestedVal(`savings.${i}.type`, { value: e.target.value, source: 'FROM_CASE' })}
                  >
                    {['401(k)', '403(b)', 'IRA', 'Roth IRA', '529 Plan', 'HSA', 'Checking/Savings', 'Taxable Brokerage', 'Emergency Fund/Cash', 'Trust Fund', 'Home Equity', 'Other'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="number"
                    value={getV(s.balance) || ''}
                    onChange={(e) => updateNestedVal(`savings.${i}.balance`, { value: parseFloat(e.target.value) || 0, source: 'FROM_CASE' })}
                    className="w-28"
                  />
                </td>
                <td className="text-slate-400 text-xs">{getV(s.description)?.substring(0, 40)}</td>
                <td><Badge source={getSrc(s.balance)} /></td>
                <td>
                  <button
                    onClick={() => setD((prev) => ({ ...prev, savings: prev.savings.filter((_, j) => j !== i) }))}
                    className="text-red-500 hover:text-red-400"
                  >
                    <Trash2 size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          onClick={() => setD((prev) => ({
            ...prev,
            savings: [...(prev.savings || []), {
              type: { value: 'Other', source: 'ASSUMED' },
              balance: { value: 0, source: 'ASSUMED' },
              description: { value: '', source: 'ASSUMED' },
            }]
          }))}
          className="btn-secondary text-xs flex items-center gap-1 mt-2"
        >
          <Plus size={12} /> Add Account
        </button>
      </SectionCard>

      {/* Insurance */}
      <SectionCard title="Insurance">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          <div className="p-2 bg-[#0f1724] rounded border border-[#2d4070]">
            <div className="font-semibold text-slate-300 mb-1">Life Insurance</div>
            {(d.insurance?.life || []).map((li, i) => (
              <div key={i} className="flex items-center gap-2 mb-1">
                <span className="text-slate-400 text-xs">Coverage:</span>
                <input
                  type="number"
                  value={getV(li.amount) || ''}
                  onChange={(e) => updateNestedVal(`insurance.life.${i}.amount`, { value: parseFloat(e.target.value) || 0, source: 'FROM_CASE' })}
                  className="w-28"
                />
                <Badge source="FROM_CASE" />
              </div>
            ))}
            {(!d.insurance?.life || d.insurance.life.length === 0) && (
              <span className="text-red-400 text-xs">No life insurance found</span>
            )}
          </div>

          <div className="p-2 bg-[#0f1724] rounded border border-[#2d4070]">
            <div className="font-semibold text-slate-300 mb-1">Health Insurance</div>
            <div className="flex items-center gap-2 mb-1">
              <input
                type="checkbox"
                checked={d.insurance?.health?.hasInsurance || false}
                onChange={(e) => setD((prev) => ({ ...prev, insurance: { ...prev.insurance, health: { ...prev.insurance?.health, hasInsurance: e.target.checked } } }))}
              />
              <span>Has Health Insurance</span>
            </div>
            {d.insurance?.health?.monthlyPremium && (
              <div className="text-xs text-slate-400">
                Premium: {fmt.currency(getV(d.insurance.health.monthlyPremium))}/mo
              </div>
            )}
          </div>

          <div className="p-2 bg-[#0f1724] rounded border border-[#2d4070]">
            <div className="font-semibold text-slate-300 mb-1">Disability Insurance</div>
            <div className="flex gap-3 text-sm">
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={d.insurance?.disability?.hasShortTerm || false}
                  onChange={(e) => setD((prev) => ({ ...prev, insurance: { ...prev.insurance, disability: { ...prev.insurance?.disability, hasShortTerm: e.target.checked } } }))}
                />
                Short-Term
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={d.insurance?.disability?.hasLongTerm || false}
                  onChange={(e) => setD((prev) => ({ ...prev, insurance: { ...prev.insurance, disability: { ...prev.insurance?.disability, hasLongTerm: e.target.checked } } }))}
                />
                Long-Term
              </label>
            </div>
          </div>

          <div className="p-2 bg-[#0f1724] rounded border border-[#2d4070]">
            <div className="font-semibold text-slate-300 mb-1">Property &amp; Liability</div>
            <div className="space-y-1 text-xs text-slate-400">
              <div>Auto: {d.insurance?.auto?.hasCoverage ? fmt.currency(getV(d.insurance.auto.annual)) + '/yr' : 'Not found'}</div>
              <div>Homeowners: {d.insurance?.homeowners?.hasCoverage ? fmt.currency(getV(d.insurance.homeowners.annual)) + '/yr' : 'Not found'}</div>
              <div>Umbrella: {d.insurance?.umbrella ? <span className="text-green-400">Yes</span> : <span className="text-red-400">No</span>}</div>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Taxes */}
      <SectionCard title="Tax Situation">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <div>
            <div className="text-slate-400 text-xs mb-1">Filing Status</div>
            <select
              value={d.taxes?.filingStatus || 'mfj'}
              onChange={(e) => setD((prev) => ({ ...prev, taxes: { ...prev.taxes, filingStatus: e.target.value } }))}
            >
              <option value="mfj">Married Filing Jointly</option>
              <option value="single">Single</option>
              <option value="hoh">Head of Household</option>
            </select>
          </div>
          <div>
            <div className="text-slate-400 text-xs mb-1">Tax Outcome</div>
            <select
              value={d.taxes?.refundOrOwed || 'unknown'}
              onChange={(e) => setD((prev) => ({ ...prev, taxes: { ...prev.taxes, refundOrOwed: e.target.value } }))}
            >
              <option value="refund">Refund</option>
              <option value="owed">Owed</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>
          {d.taxes?.refundOrOwed === 'refund' && (
            <div>
              <div className="text-slate-400 text-xs mb-1">Refund Amount</div>
              <input
                type="number"
                value={getV(d.taxes?.refundAmount) || ''}
                onChange={(e) => setD((prev) => ({ ...prev, taxes: { ...prev.taxes, refundAmount: { value: parseFloat(e.target.value) || 0, source: 'FROM_CASE' } } }))}
              />
            </div>
          )}
          {d.taxes?.refundOrOwed === 'owed' && (
            <div>
              <div className="text-slate-400 text-xs mb-1">Amount Owed</div>
              <input
                type="number"
                value={getV(d.taxes?.owedAmount) || ''}
                onChange={(e) => setD((prev) => ({ ...prev, taxes: { ...prev.taxes, owedAmount: { value: parseFloat(e.target.value) || 0, source: 'FROM_CASE' } } }))}
              />
            </div>
          )}
          <div>
            <div className="text-slate-400 text-xs mb-1">Flags</div>
            <div className="space-y-0.5 text-xs">
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={d.taxes?.selfEmployed || false}
                  onChange={(e) => setD((prev) => ({ ...prev, taxes: { ...prev.taxes, selfEmployed: e.target.checked } }))}
                />
                Self-Employed
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={d.taxes?.isPSLF || false}
                  onChange={(e) => setD((prev) => ({ ...prev, taxes: { ...prev.taxes, isPSLF: e.target.checked } }))}
                />
                PSLF
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={d.taxes?.hasCARESIssue || false}
                  onChange={(e) => setD((prev) => ({ ...prev, taxes: { ...prev.taxes, hasCARESIssue: e.target.checked } }))}
                />
                CARES Act
              </label>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Housing */}
      <SectionCard title="Housing">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <div>
            <div className="text-slate-400 text-xs mb-1">Ownership</div>
            <select
              value={d.housing?.owns ? 'owns' : 'rents'}
              onChange={(e) => setD((prev) => ({ ...prev, housing: { ...prev.housing, owns: e.target.value === 'owns', rents: e.target.value === 'rents' } }))}
            >
              <option value="owns">Owns Home</option>
              <option value="rents">Rents</option>
            </select>
          </div>
          {d.housing?.owns && (
            <>
              <div>
                <div className="text-slate-400 text-xs mb-1">Mortgage Balance</div>
                <input
                  type="number"
                  value={getV(d.housing?.mortgageBalance) || ''}
                  onChange={(e) => setD((prev) => ({ ...prev, housing: { ...prev.housing, mortgageBalance: { value: parseFloat(e.target.value) || 0, source: 'FROM_CASE' } } }))}
                />
              </div>
              <div>
                <div className="text-slate-400 text-xs mb-1">Home Value</div>
                <input
                  type="number"
                  value={getV(d.housing?.homeValue) || ''}
                  onChange={(e) => setD((prev) => ({ ...prev, housing: { ...prev.housing, homeValue: { value: parseFloat(e.target.value) || 0, source: 'FROM_CASE' } } }))}
                />
              </div>
              <div>
                <div className="text-slate-400 text-xs mb-1">Mortgage Rate</div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    step="0.01"
                    value={((getV(d.housing?.mortgageRate) || 0) * 100).toFixed(2)}
                    onChange={(e) => setD((prev) => ({ ...prev, housing: { ...prev.housing, mortgageRate: { value: parseFloat(e.target.value) / 100, source: 'FROM_CASE' } } }))}
                    className="w-20"
                  />
                  <span className="text-slate-400">%</span>
                </div>
              </div>
            </>
          )}
          {d.housing?.rents && (
            <div>
              <div className="text-slate-400 text-xs mb-1">Monthly Rent</div>
              <input
                type="number"
                value={getV(d.housing?.monthlyRent) || ''}
                onChange={(e) => setD((prev) => ({ ...prev, housing: { ...prev.housing, monthlyRent: { value: parseFloat(e.target.value) || 0, source: 'FROM_CASE' } } }))}
              />
            </div>
          )}
        </div>
      </SectionCard>

      {/* Special Considerations */}
      {d.specialConsiderations?.length > 0 && (
        <SectionCard title="Special Considerations Detected">
          <div className="flex flex-wrap gap-2">
            {d.specialConsiderations.map((sc, i) => (
              <div key={i} className="flex items-center gap-1 bg-[#0f1724] border border-[#2d4070] rounded px-2 py-1 text-xs">
                <span className="text-gold font-semibold">{sc.label}</span>
                <button
                  onClick={() => setD((prev) => ({ ...prev, specialConsiderations: prev.specialConsiderations.filter((_, j) => j !== i) }))}
                  className="text-red-500 hover:text-red-400 ml-1"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Bottom Actions */}
      <div className="flex justify-between mt-4">
        <button onClick={onBack} className="btn-secondary flex items-center gap-2">
          <ChevronLeft size={14} /> Back to Input
        </button>
        <button onClick={() => onConfirm(d)} className="btn-primary flex items-center gap-2 px-6 py-3 text-base">
          <CheckCircle size={16} /> Confirm &amp; Run Analysis
        </button>
      </div>
    </div>
  );
}
