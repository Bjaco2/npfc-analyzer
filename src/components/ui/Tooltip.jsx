import { useState } from 'react';
import { Info } from 'lucide-react';

export default function Tooltip({ text }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-block ml-1">
      <Info
        size={13}
        className="text-slate-400 cursor-help inline"
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
      />
      {show && (
        <div className="absolute z-50 bottom-full left-0 mb-1 w-56 bg-navy-dark border border-navy-light rounded p-2 text-xs text-slate-300 shadow-lg">
          {text}
        </div>
      )}
    </span>
  );
}
