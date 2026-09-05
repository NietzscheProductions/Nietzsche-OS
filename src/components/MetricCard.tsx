export function MetricCard({ label, value, change, tone = '' }: { label: string; value: string; change: string; tone?: string }) {
  return <div className="metric-card"><span className="metric-label">{label}</span><div className={`metric-value ${tone}`}>{value}</div><span className="metric-change">{change}</span></div>;
}
