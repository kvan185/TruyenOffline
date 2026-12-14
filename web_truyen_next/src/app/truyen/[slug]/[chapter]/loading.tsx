export default function ChapterReaderLoading() {
  return (
    <div className="reader-page" aria-busy="true">
      <div className="reader-bar">
        <div className="shell reader-bar-inner">
          <div className="skeleton-line" style={{ width: '120px', height: '24px' }} />
          <div className="skeleton-line" style={{ width: '220px', height: '32px' }} />
          <div className="skeleton-line" style={{ width: '140px', height: '28px' }} />
        </div>
      </div>
      <main className="reader-shell">
        <article className="chapter-article">
          <div className="skeleton-line skeleton-title" style={{ marginBottom: '20px' }} />
          <div className="skeleton-line" />
          <div className="skeleton-line" />
          <div className="skeleton-line skeleton-short" />
          <div className="skeleton-line" style={{ marginTop: '18px' }} />
          <div className="skeleton-line" />
        </article>
      </main>
    </div>
  );
}
