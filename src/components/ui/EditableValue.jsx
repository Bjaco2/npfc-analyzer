import { useState } from 'react';
import { Pencil, Check } from 'lucide-react';

export default function EditableValue({ value, onChange, prefix = '', suffix = '', type = 'number' }) {
  const [editing, setEditing] = useState(false);
  const [local, setLocal] = useState(value);

  const commit = () => {
    const num = parseFloat(local);
    if (!isNaN(num)) onChange(num);
    setEditing(false);
  };

  if (editing) {
    return (
      <span className="inline-flex items-center gap-1">
        {prefix}
        <input
          type="number"
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
          onBlur={commit}
          className="w-24 text-right"
          autoFocus
        />
        {suffix}
        <button onClick={commit} className="text-green-400 hover:text-green-300">
          <Check size={13} />
        </button>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 group">
      {prefix}{value?.toLocaleString()}{suffix}
      <button
        onClick={() => { setLocal(value); setEditing(true); }}
        className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-gold transition-opacity"
      >
        <Pencil size={11} />
      </button>
    </span>
  );
}
