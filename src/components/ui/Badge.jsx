export default function Badge({ source }) {
  if (!source) return null;
  if (source === 'FROM_CASE') return <span className="tag-from-case">FROM CASE</span>;
  if (source === 'ASSUMED') return <span className="tag-assumed">ASSUMED</span>;
  if (source === 'ESTIMATED') return <span className="tag-estimated">ESTIMATED</span>;
  return null;
}
