type BrandProps = { onHome?: () => void; compact?: boolean };

export function Brand({ onHome, compact }: BrandProps) {
  if (!onHome) {
    return <a href="/" className="khelgrid-brand khelgrid-brand-hero">
      <img src="/branding/khelgrid-logo.webp" alt="KhelGrid Sports Desk" width={820} height={520} fetchPriority="high" />
    </a>;
  }
  return <button type="button" className={`khelgrid-brand ${compact ? "khelgrid-brand-compact" : "khelgrid-brand-sidebar"}`}
    aria-label="KhelGrid overview" onClick={onHome}>
    <img className="khelgrid-symbol" src="/branding/khelgrid-symbol.webp" alt="" width={144} height={144} />
    {!compact && <img className="khelgrid-wordmark" src="/branding/khelgrid-wordmark.webp" alt="" width={440} height={109} />}
  </button>;
}
