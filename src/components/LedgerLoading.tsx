export function LedgerLoading() {
  return (
    <div className="loading" role="status" aria-live="polite" aria-busy="true">
      <div className="galaxy-skeleton" aria-hidden="true">
        <div className="galaxy-skeleton-icon" />
        <div className="galaxy-skeleton-copy">
          <span />
          <span />
          <span />
        </div>
      </div>
      <p>正在打开你的本地账本…</p>
    </div>
  );
}
