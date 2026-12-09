'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ReaderUser, fetchCurrentUser, getCachedUser } from '@/lib/userSession';
import { getCultivationInfo } from '@/lib/cultivation';

interface CommentItem {
  id: string;
  authorName: string;
  isVip: boolean;
  realmTitle?: string;
  realmColor?: string;
  realmRank?: number;
  kind: 'comment' | 'report';
  content: string;
  likes: number;
  createdAt: number;
}

interface ChapterCommentsProps {
  slug: string;
  chapterId: number;
}

function formatTimeAgo(ts: number): string {
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return 'vừa xong';
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  return new Date(ts).toLocaleDateString('vi-VN');
}

export default function ChapterComments({ slug, chapterId }: ChapterCommentsProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const [activated, setActivated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [user, setUser] = useState<ReaderUser | null>(null);

  const [kind, setKind] = useState<'comment' | 'report'>('comment');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});

  // Lazy-load only when user scrolls close to the bottom of the chapter
  useEffect(() => {
    setActivated(false);
    setComments([]);
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setActivated(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setActivated(true);
          observer.disconnect();
        }
      },
      { rootMargin: '240px' }
    );
    observer.observe(el);
    const userRealm = user
    ? getCultivationInfo(user.cultivationExp || 0, Boolean(user.isVip), user.totalPaid || 0)
    : null;

  return () => observer.disconnect();
  }, [slug, chapterId]);

  useEffect(() => {
    if (!activated) return;
    let mounted = true;
    setLoading(true);
    setUser(getCachedUser());
    fetchCurrentUser().then((u) => {
      if (mounted) setUser(u);
    });

    fetch(`/api/comments?slug=${encodeURIComponent(slug)}&chapterId=${chapterId}`)
      .then((res) => res.json())
      .then((data: { ok?: boolean; comments?: CommentItem[] }) => {
        if (mounted && data.ok && Array.isArray(data.comments)) {
          setComments(data.comments);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const userRealm = user
    ? getCultivationInfo(user.cultivationExp || 0, Boolean(user.isVip), user.totalPaid || 0)
    : null;

  return () => {
      mounted = false;
    };
  }, [activated, slug, chapterId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = content.trim();
    if (trimmed.length < 2) {
      setError('Nội dung cần ít nhất 2 ký tự.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, chapterId, kind, content: trimmed }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        comment?: CommentItem;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.comment) {
        setError(data.error || 'Không thể gửi bình luận.');
        return;
      }
      setComments((prev) => [data.comment!, ...prev]);
      setContent('');
      setKind('comment');
      // Refresh user Tu vi silently so the user sees their updated EXP
      void fetchCurrentUser().then((u) => {
        if (u) setUser(u);
      });
    } catch {
      setError('Không thể kết nối máy chủ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLike = async (id: string) => {
    if (likedIds[id]) return;
    setLikedIds((prev) => ({ ...prev, [id]: true }));
    setComments((prev) =>
      prev.map((c) => (c.id === id ? { ...c, likes: c.likes + 1 } : c))
    );
    try {
      await fetch(`/api/comments/${encodeURIComponent(id)}/like`, { method: 'POST' });
    } catch {
      // ignore
    }
  };

  const userRealm = user
    ? getCultivationInfo(user.cultivationExp || 0, Boolean(user.isVip), user.totalPaid || 0)
    : null;

  return (
    <section ref={containerRef} className="comments-section" aria-label="Bình luận cộng đồng">
      <div className="comments-head">
        <h2>Bình luận &amp; Thảo luận ({comments.length})</h2>
        <Link href="/ung-ho" className="comments-vip-link">
          ★ Ủng hộ / Lên VIP
        </Link>
      </div>

      {user ? (
        <form onSubmit={handleSubmit} className="comment-form">
          <div className="comment-kind-row">
            <button
              type="button"
              className={`pill-btn ${kind === 'comment' ? 'active' : ''}`}
              onClick={() => setKind('comment')}
            >
              💬 Bình luận
            </button>
            <button
              type="button"
              className={`pill-btn ${kind === 'report' ? 'active' : ''}`}
              onClick={() => setKind('report')}
            >
              🛠️ Báo lỗi dịch
            </button>
          </div>

          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              kind === 'report'
                ? 'Ghi rõ câu bị lỗi dịch hoặc sai tên nhân vật để tụi mình sửa nhanh...'
                : 'Chia sẻ cảm nhận của bạn về chương này...'
            }
            maxLength={1000}
            required
          />

          {error && <div className="auth-error">{error}</div>}

          <div className="comment-form-foot">
            <span className="muted-tag">
              Đang bình luận với tên <strong>{user.username}</strong>
              {userRealm && (
                <span
                  className="tuvi-badge"
                  style={{ background: userRealm.color }}
                >
                  {userRealm.fullTitle}
                </span>
              )}
              {user.isVip && <span className="vip-badge">VIP</span>}
            </span>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Đang gửi...' : kind === 'report' ? 'Gửi báo lỗi' : 'Gửi bình luận'}
            </button>
          </div>
        </form>
      ) : (
        <div className="comment-login-prompt">
          <span>Đăng nhập để bình luận, thảo luận cùng độc giả hoặc báo lỗi bản dịch.</span>
          <Link href="/dang-nhap" className="btn-primary">
            Đăng nhập ngay
          </Link>
        </div>
      )}

      <div className="comment-list">
        {loading ? (
          <div className="empty-box">Đang tải bình luận...</div>
        ) : comments.length === 0 ? (
          <div className="empty-box">Chưa có bình luận nào cho chương này. Hãy là người đầu tiên!</div>
        ) : (
          comments.map((c) => (
            <article key={c.id} className="comment-item">
              <div className="comment-item-head">
                <div className="comment-author-row">
                  <strong>{c.authorName}</strong>
                  {c.realmTitle && (
                    <span
                      className="tuvi-badge"
                      style={{ background: c.realmColor || '#0f766e' }}
                    >
                      {c.realmTitle}
                    </span>
                  )}
                  {c.isVip && <span className="vip-badge">VIP</span>}
                  {c.kind === 'report' && <span className="report-badge">Báo lỗi dịch</span>}
                </div>
                <span className="comment-time">{formatTimeAgo(c.createdAt)}</span>
              </div>
              <p className="comment-body">{c.content}</p>
              <div className="comment-actions">
                <button
                  type="button"
                  className={`comment-like-btn ${likedIds[c.id] ? 'liked' : ''}`}
                  onClick={() => handleLike(c.id)}
                >
                  ♥ {c.likes}
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
