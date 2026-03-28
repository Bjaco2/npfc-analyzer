import { CheckCircle, AlertTriangle, XCircle } from 'lucide-react';

export default function HealthIndicator({ status, label, value }) {
  const config = {
    green: { cls: 'health-green', Icon: CheckCircle, text: 'Good' },
    yellow: { cls: 'health-yellow', Icon: AlertTriangle, text: 'Caution' },
    red: { cls: 'health-red', Icon: XCircle, text: 'Critical' },
  };

  const { cls, Icon, text } = config[status] || config.yellow;

  return (
    <div className="flex items-center gap-1">
      <Icon size={14} className={cls} />
      {value && <span className={`font-semibold ${cls}`}>{value}</span>}
      {label && <span className="text-slate-400 text-xs">{label}</span>}
    </div>
  );
}
