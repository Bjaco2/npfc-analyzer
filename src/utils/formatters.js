export const fmt = {
  currency: (n) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(n || 0),

  currencyFull: (n) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(n || 0),

  percent: (n) => `${((n || 0) * 100).toFixed(1)}%`,

  percentRaw: (n) => `${(n || 0).toFixed(1)}%`,

  number: (n) =>
    new Intl.NumberFormat('en-US').format(Math.round(n || 0)),

  months: (n) => {
    n = Math.round(n || 0);
    if (n < 12) return `${n} mo`;
    const yrs = Math.floor(n / 12);
    const mos = n % 12;
    return mos > 0 ? `${yrs}y ${mos}mo` : `${yrs}y`;
  },

  years: (n) => `${(n || 0).toFixed(1)} yrs`,
};
