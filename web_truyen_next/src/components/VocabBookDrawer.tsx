'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  VocabEntry,
  downloadVocabTSV,
  removeVocabEntry,
} from '@/lib/vocabBook';

interface VocabBookDrawerProps {
  open: boolean;
  entries: VocabEntry[];
  onClose: () => void;
  onSpeakZh: (word: string) => void;
  onEntriesChange: (next: VocabEntry[]) => void;
}

export default function VocabBookDrawer({
  open,
  entries,
  onClose,
  onSpeakZh,
  onEntriesChange,
}: VocabBookDrawerProps) {
  const [flashcardMode, setFlashcardMode] = useState(false);
  const [revealedWords, setRevealedWords] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => {
      const hay = `${e.word} ${e.pinyin} ${e.hanviet} ${e.meaning} ${e.novelTitle}`.toLowerCase();
      return hay.includes(q);
    });
  }, [entries, query]);

  if (!open) return null;

  const toggleReveal = (word: string) => {
    setRevealedWords((prev) => ({ ...prev, [word]: !prev[word] }));
  };

  return (
    <div
      className="vocab-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Sổ từ vựng Hán–Việt"
      onClick={onClose}
    >
      <div className="vocab-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="vocab-drawer-head">
          <div>
            <h2>⭐ Sổ Từ Vựng ({entries.length})</h2>
            <p className="vocab-drawer-sub">
              Lưu trên trình duyệt • Nhấn 🔊 nghe phát âm hoặc xuất Anki TSV
            </p>
          </div>
          <button
            type="button"
            className="dict-close-btn"
            onClick={onClose}
            aria-label="Đóng Sổ từ vựng"
          >
            ✕
          </button>
        </div>

        <div className="vocab-drawer-toolbar">
          <button
            type="button"
            className={`pill-btn ${flashcardMode ? 'active' : ''}`}
            onClick={() => {
              setFlashcardMode((v) => !v);
              setRevealedWords({});
            }}
            disabled={entries.length === 0}
          >
            {flashcardMode ? '👁 Hiện nghĩa' : '🙈 Ẩn nghĩa để ôn'}
          </button>

          <button
            type="button"
            className="pill-btn"
            onClick={() => downloadVocabTSV(filtered)}
            disabled={filtered.length === 0}
            title="Xuất file TSV chuẩn để nhập vào Anki (Hán tự / Pinyin / Hán-Việt / Nghĩa / Ngữ cảnh)"
          >
            ⬇ Xuất Anki (.tsv)
          </button>
        </div>

        {entries.length > 4 && (
          <div className="vocab-search-wrap">
            <input
              type="search"
              className="vocab-search-input"
              placeholder="Tìm chữ Hán, Pinyin, Hán–Việt hoặc nghĩa..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}

        <div className="vocab-list">
          {entries.length === 0 ? (
            <div className="vocab-empty">
              <strong>Sổ từ đang trống</strong>
              <p>
                Chuyển sang chế độ <strong>Song Ngữ</strong> hoặc <strong>Full Trung</strong>, bấm
                vào chữ Hán bất kỳ rồi nhấn <strong>⭐ Lưu vào Sổ từ</strong> để ôn tập lại sau.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="vocab-empty">
              Không tìm thấy từ nào khớp &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item) => {
              const isBlurred = flashcardMode && !revealedWords[item.word];
              const cleanMeaning = item.meaning
                ? item.meaning.split('/').slice(0, 6).join(' • ')
                : '';

              return (
                <div key={item.word} className="vocab-item">
                  <div className="vocab-item-top">
                    <div className="vocab-item-word-group">
                      <span className="vocab-word" translate="no">
                        {item.word}
                      </span>
                      <button
                        type="button"
                        className="dict-audio-btn"
                        onClick={() => onSpeakZh(item.word)}
                        title={`Nghe phát âm ${item.word}`}
                        aria-label={`Nghe phát âm ${item.word}`}
                      >
                        🔊
                      </button>
                      {item.pinyin && (
                        <span className={`vocab-pinyin ${isBlurred ? 'is-masked' : ''}`}>
                          {item.pinyin}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="vocab-del-btn"
                      onClick={() => {
                        const next = removeVocabEntry(item.word);
                        onEntriesChange(next);
                      }}
                      title="Xóa khỏi Sổ từ"
                      aria-label={`Xóa ${item.word}`}
                    >
                      ✕
                    </button>
                  </div>

                  <div
                    className={`vocab-item-details ${isBlurred ? 'is-blurred' : ''}`}
                    onClick={flashcardMode ? () => toggleReveal(item.word) : undefined}
                    title={isBlurred ? 'Bấm để hiện nghĩa' : undefined}
                  >
                    {item.hanviet && (
                      <div className="vocab-hanviet">
                        Hán–Việt: <strong>{item.hanviet}</strong>
                      </div>
                    )}
                    {cleanMeaning && <p className="vocab-meaning">{cleanMeaning}</p>}
                  </div>

                  {item.novelTitle && (
                    <div className="vocab-item-ctx">
                      <Link
                        href={`/truyen/${item.novelSlug}/${item.chapterId}`}
                        onClick={onClose}
                      >
                        {item.novelTitle} • Ch.{item.chapterId}
                      </Link>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
