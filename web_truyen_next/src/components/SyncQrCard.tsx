'use client';

import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  ReaderSettings,
  exportSyncCode,
  exportSyncPayload,
  importSyncCode,
} from '@/lib/readingProgress';

interface SyncQrCardProps {
  username?: string;
  settings: ReaderSettings;
  novelsCount: number;
  onSynced: () => void;
}

function drawCenterLogo(ctx: CanvasRenderingContext2D, size: number) {
  const box = Math.round(size * 0.2); // ~20% width, safe under ECC-H (30%)
  const x = Math.round((size - box) / 2);
  const y = Math.round((size - box) / 2);
  const r = Math.round(box * 0.22);

  // Outer cream frame
  ctx.save();
  ctx.fillStyle = '#fffcf7';
  ctx.strokeStyle = '#d4a373';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x - 4, y - 4, box + 8, box + 8, r + 3);
  ctx.fill();
  ctx.stroke();

  // Inner teal app badge
  ctx.fillStyle = '#0f4c5c';
  ctx.beginPath();
  ctx.roundRect(x, y, box, box, r);
  ctx.fill();

  // Open book emblem inside badge
  const pad = Math.round(box * 0.22);
  const midX = x + box / 2;
  const topY = y + pad;
  const botY = y + box - pad;
  const tilt = Math.round(box * 0.07);

  ctx.fillStyle = '#faf4e8';
  // Left page
  ctx.beginPath();
  ctx.moveTo(x + pad, topY);
  ctx.lineTo(midX - 1.5, topY + tilt);
  ctx.lineTo(midX - 1.5, botY);
  ctx.lineTo(x + pad, botY - tilt);
  ctx.closePath();
  ctx.fill();

  // Right page
  ctx.fillStyle = '#eadbc4';
  ctx.beginPath();
  ctx.moveTo(x + box - pad, topY);
  ctx.lineTo(midX + 1.5, topY + tilt);
  ctx.lineTo(midX + 1.5, botY);
  ctx.lineTo(x + box - pad, botY - tilt);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export default function SyncQrCard({
  username,
  settings,
  novelsCount,
  onSynced,
}: SyncQrCardProps) {
  const [syncCode, setSyncCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [importStrategy, setImportStrategy] = useState<'merge' | 'overwrite'>('merge');
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [showTextFallback, setShowTextFallback] = useState(false);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  // Render QR onto canvas whenever syncCode changes
  useEffect(() => {
    if (!syncCode || !qrCanvasRef.current) return;
    const canvas = qrCanvasRef.current;
    const size = 280;
    QRCode.toCanvas(
      canvas,
      syncCode,
      {
        errorCorrectionLevel: 'H',
        margin: 2,
        width: size,
        color: {
          dark: '#14262e',
          light: '#fffcf7',
        },
      },
      (err) => {
        if (err) return;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawCenterLogo(ctx, canvas.width);
        }
      }
    );
  }, [syncCode]);

  // Stop camera on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  function stopCamera() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  function applyDecodedPayload(raw: string) {
    const res = importSyncCode(raw, importStrategy);
    if (res.ok) {
      onSynced();
      setImportMsg({
        ok: true,
        text: `Đã đồng bộ cấu hình${res.label ? ` (${res.label})` : ''} và ${res.novelsCount} bộ truyện!`,
      });
    } else {
      setImportMsg({ ok: false, text: res.error });
    }
  }

  async function startCameraScan() {
    setImportMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setImportMsg({
        ok: false,
        text: 'Trình duyệt không hỗ trợ Camera. Hãy dùng nút "Quét từ ảnh QR" bên cạnh.',
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);

      requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.play().catch(() => {});

        const offscreen = document.createElement('canvas');
        const ctx = offscreen.getContext('2d');

        const tick = () => {
          if (!streamRef.current || !videoRef.current) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
            offscreen.width = video.videoWidth;
            offscreen.height = video.videoHeight;
            ctx.drawImage(video, 0, 0, offscreen.width, offscreen.height);
            const imgData = ctx.getImageData(0, 0, offscreen.width, offscreen.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height);
            if (decoded?.data) {
              stopCamera();
              applyDecodedPayload(decoded.data);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      });
    } catch {
      setImportMsg({
        ok: false,
        text: 'Không mở được Camera (cần cấp quyền hoặc dùng HTTPS/localhost). Bạn có thể chọn "Quét từ ảnh QR".',
      });
    }
  }

  function handleQrImageUpload(file: File) {
    setImportMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (!decoded?.data) {
          setImportMsg({
            ok: false,
            text: 'Không nhận diện được mã QR trong ảnh này. Hãy chọn ảnh QR rõ nét hơn.',
          });
          return;
        }
        applyDecodedPayload(decoded.data);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  const modeLabel =
    settings.mode === 'vi'
      ? 'Full Việt'
      : settings.mode === 'cn'
      ? 'Full Trung'
      : 'Song Ngữ';

  return (
    <section className="profile-section">
      <div className="section-head">
        <h2>Chuyển cấu hình &amp; tiến độ bằng mã QR</h2>
      </div>
      <div className="sync-grid">
        {/* Export QR Card */}
        <div className="sync-card">
          <h3>1. Tạo mã QR từ máy này</h3>
          <p className="muted-tag">
            Quét bằng camera trên App Android hoặc Web ở máy khác để chuyển ngay kiểu giấy, cỡ chữ,
            tốc độ TTS và tiến độ đọc.
          </p>

          <div className="sync-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setSyncCode(exportSyncCode(username));
                setCopiedCode(false);
              }}
            >
              {syncCode ? 'Cập nhật mã QR' : 'Tạo mã QR chuyển dữ liệu'}
            </button>
            {syncCode && (
              <button
                type="button"
                className="btn-soft"
                onClick={() => {
                  const canvas = qrCanvasRef.current;
                  if (!canvas) return;
                  const a = document.createElement('a');
                  a.href = canvas.toDataURL('image/png');
                  a.download = `truyen-song-ngu-qr-${new Date().toISOString().slice(0, 10)}.png`;
                  a.click();
                }}
              >
                Tải ảnh QR (.png)
              </button>
            )}
          </div>

          {syncCode && (
            <div className="qr-badge-card">
              <div className="qr-badge-head">
                <span className="qr-brand-pill">Truyện Song Ngữ • Sync QR</span>
                <span className="muted-tag">
                  {modeLabel} • {novelsCount} truyện
                </span>
              </div>
              <div className="qr-canvas-wrap">
                <canvas
                  ref={qrCanvasRef}
                  className="qr-canvas"
                  aria-label="Mã QR chứa cấu hình và tiến độ đọc"
                />
              </div>
              <div className="qr-badge-foot">
                <code className="qr-code-preview">{syncCode.slice(0, 26)}...</code>
                <div className="sync-actions">
                  <button
                    type="button"
                    className="btn-soft btn-xs"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(syncCode);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2000);
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    {copiedCode ? '✓ Đã chép' : 'Chép mã'}
                  </button>
                  <button
                    type="button"
                    className="btn-soft btn-xs"
                    onClick={() => {
                      const payload = exportSyncPayload(username);
                      const blob = new Blob([JSON.stringify(payload, null, 2)], {
                        type: 'application/json',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `truyen-song-ngu-backup-${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    .json
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Import / Scan QR Card */}
        <div className="sync-card">
          <h3>2. Quét hoặc nhập QR từ máy khác</h3>
          <p className="muted-tag">
            Dùng Camera quét trực tiếp hoặc chọn ảnh QR <code>.png</code> đã lưu để khôi phục cấu
            hình ngay lập tức.
          </p>

          <div className="sync-strategy-row">
            <button
              type="button"
              className={`pill-btn ${importStrategy === 'merge' ? 'active' : ''}`}
              onClick={() => setImportStrategy('merge')}
            >
              Gộp tiến độ (giữ mới hơn)
            </button>
            <button
              type="button"
              className={`pill-btn ${importStrategy === 'overwrite' ? 'active' : ''}`}
              onClick={() => setImportStrategy('overwrite')}
            >
              Ghi đè toàn bộ
            </button>
          </div>

          <div className="sync-actions">
            {!cameraOpen ? (
              <button type="button" className="btn-primary" onClick={startCameraScan}>
                Quét QR bằng Camera
              </button>
            ) : (
              <button type="button" className="btn-soft" onClick={stopCamera}>
                Đóng Camera
              </button>
            )}
            <label className="btn-soft sync-file-label">
              Quét từ ảnh QR
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleQrImageUpload(file);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              className="btn-soft"
              onClick={() => setShowTextFallback((v) => !v)}
            >
              {showTextFallback ? 'Ẩn nhập mã' : 'Dán mã / .json'}
            </button>
          </div>

          {cameraOpen && (
            <div className="qr-camera-box">
              <video ref={videoRef} className="qr-video" playsInline muted />
              <span className="muted-tag">Đưa mã QR vào giữa khung hình...</span>
            </div>
          )}

          {showTextFallback && (
            <>
              <textarea
                className="sync-textarea"
                placeholder="Dán mã TO1-... vào đây..."
                value={importInput}
                onChange={(e) => {
                  setImportInput(e.target.value);
                  setImportMsg(null);
                }}
                rows={3}
                aria-label="Ô nhập mã chuyển dữ liệu"
              />
              <div className="sync-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => applyDecodedPayload(importInput)}
                >
                  Áp dụng mã
                </button>
                <label className="btn-soft sync-file-label">
                  Chọn file .json
                  <input
                    type="file"
                    accept=".json,.txt"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          applyDecodedPayload(reader.result);
                        }
                      };
                      reader.readAsText(file);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </>
          )}

          {importMsg && (
            <div className={`sync-msg ${importMsg.ok ? 'ok' : 'err'}`}>{importMsg.text}</div>
          )}
        </div>
      </div>
    </section>
  );
}
