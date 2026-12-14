export default function NovelDetailLoading() {
  return (
    <main className="shell novel-detail-page" aria-busy="true">
      <div className="route-skeleton-card">
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-line skeleton-sub" />
        <div className="skeleton-line" />
        <div className="skeleton-line skeleton-short" />
      </div>
    </main>
  );
}
