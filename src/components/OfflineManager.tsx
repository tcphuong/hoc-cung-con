import { useStore } from '@nanostores/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  clearOfflinePack,
  downloadOfflineUrls,
  fetchPwaManifestData,
  getCachedCount,
  type PwaManifestData,
} from '../lib/offline';
import {
  exportProgressJson,
  importProgressJson,
  progressStore,
  resetProfileProgress,
  type ProfileId,
} from '../lib/progress';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function OfflineManager() {
  const progress = useStore(progressStore);
  const [manifest, setManifest] = useState<PwaManifestData | null>(null);
  const [cachedStats, setCachedStats] = useState<Record<string, { cached: number; total: number }>>({});
  const [downloading, setDownloading] = useState<string | null>(null);
  const [dlProgress, setDlProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [statusMsg, setStatusMsg] = useState('');
  const [isOnline, setIsOnline] = useState(true);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshCounts = async (data: PwaManifestData) => {
    const next: Record<string, { cached: number; total: number }> = {};
    for (const [grade, pack] of Object.entries(data.grades)) {
      const urls = [...pack.pages, ...pack.audio];
      const cached = await getCachedCount(urls);
      next[grade] = { cached, total: urls.length };
    }
    setCachedStats(next);
  };

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    fetchPwaManifestData()
      .then((data) => {
        setManifest(data);
        return refreshCounts(data);
      })
      .catch(() => {
        setStatusMsg('Chế độ dev chưa có pwa-manifest-data.json — dữ liệu gói offline sẽ tự sinh khi chạy npm run build.');
      });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const startDownload = async (grade: string) => {
    if (!manifest) return;
    const pack = manifest.grades[grade];
    if (!pack) return;
    const urls = [...manifest.shellAssets, ...pack.pages, ...pack.audio];

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setDownloading(grade);
    setDlProgress({ done: 0, total: urls.length });
    setStatusMsg('');

    try {
      const res = await downloadOfflineUrls(
        urls,
        (done, total) => setDlProgress({ done, total }),
        ctrl.signal
      );
      await refreshCounts(manifest);
      setStatusMsg(
        ctrl.signal.aborted
          ? '⏹️ Đã tạm dừng tải offline.'
          : `✅ Đã lưu gói offline ${grade === 'lop-1' ? 'Lớp 1' : 'Lớp 3'} (${res.ok} tệp thành công${res.failed ? `, ${res.failed} lỗi` : ''}).`
      );
    } catch (err) {
      setStatusMsg(`❌ Lỗi khi tải gói offline: ${String(err)}`);
    } finally {
      setDownloading(null);
      abortRef.current = null;
    }
  };

  const handleClear = async (grade: string) => {
    if (!manifest) return;
    const pack = manifest.grades[grade];
    if (!pack) return;
    await clearOfflinePack([...pack.pages, ...pack.audio]);
    await refreshCounts(manifest);
    setStatusMsg(`🗑️ Đã xóa bộ nhớ đệm offline của ${grade === 'lop-1' ? 'Lớp 1' : 'Lớp 3'}.`);
  };

  const handleExport = () => {
    const json = exportProgressJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hoc-cung-con-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('💾 Đã tải xuống file sao lưu tiến độ.');
  };

  const handleImport = (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importProgressJson(String(reader.result || ''));
      setStatusMsg(res.ok ? '✅ Đã khôi phục tiến độ học tập thành công!' : `❌ ${res.error}`);
    };
    reader.readAsText(file);
  };

  return (
    <div class="space-y-6">
      {/* PWA Install & Status */}
      <section class="bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="font-display text-2xl font-black text-slate-900">⚙️ Học Offline &amp; Cài đặt App</h1>
            <p class="text-sm text-slate-500 mt-0.5">
              Cài đặt ứng dụng ra màn hình chính và tải sẵn âm thanh + đề thi để bé học không cần mạng.
            </p>
          </div>
          <span
            class={`px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
              isOnline
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {isOnline ? '🟢 Đang kết nối mạng' : '🟡 Đang dùng chế độ Offline'}
          </span>
        </div>

        <div class="bg-sky-50/80 border border-sky-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="text-sm text-sky-950">
            <strong>📲 Cài đặt PWA như ứng dụng thật:</strong>
            <p class="text-xs text-sky-800 mt-0.5">
              Trên iPad / iPhone (Safari): bấm nút <strong>Chia sẻ (Share)</strong> → <strong>Thêm vào MH chính</strong>. Trên Android / máy tính: bấm nút cài đặt bên cạnh.
            </p>
          </div>
          {installEvent && (
            <button
              type="button"
              onClick={async () => {
                await installEvent.prompt();
                await installEvent.userChoice;
                setInstallEvent(null);
              }}
              class="shrink-0 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-sm cursor-pointer"
            >
              ⬇️ Cài đặt ứng dụng
            </button>
          )}
        </div>
      </section>

      {/* Per-Grade Offline Packs */}
      <section class="bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
        <div>
          <h2 class="font-display text-lg font-black text-slate-900">📦 Gói tải học Offline theo Lớp</h2>
          <p class="text-xs sm:text-sm text-slate-500">
            Chỉ tải đúng lớp con đang học để tiết kiệm dung lượng thiết bị. Các bài bé đã mở cũng tự động được lưu đệm.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(['lop-1', 'lop-3'] as const).map((grade) => {
            const pack = manifest?.grades[grade];
            const stat = cachedStats[grade];
            const isBusy = downloading === grade;
            const pct =
              isBusy && dlProgress.total > 0
                ? Math.round((dlProgress.done / dlProgress.total) * 100)
                : stat && stat.total > 0
                  ? Math.round((stat.cached / stat.total) * 100)
                  : 0;

            return (
              <div key={grade} class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <h3 class="font-display text-lg font-black text-slate-900">
                      {grade === 'lop-1' ? '🌱 Gói Lớp 1' : '🚀 Gói Lớp 3'}
                    </h3>
                    <p class="text-xs text-slate-500">
                      {pack
                        ? `${pack.pages.length} trang học • ${pack.audio.length} file âm thanh MP3`
                        : 'Sẵn sàng khi đã build bản production'}
                    </p>
                  </div>
                  <span class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-extrabold text-sky-700">
                    {pct}%
                  </span>
                </div>

                <div class="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    class="h-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {isBusy && (
                  <p class="text-xs font-semibold text-sky-700">
                    Đang tải {dlProgress.done} / {dlProgress.total} tệp...
                  </p>
                )}

                <div class="flex flex-wrap gap-2">
                  {isBusy ? (
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      class="px-3.5 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      ⏹️ Dừng tải
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!pack || Boolean(downloading) || !isOnline}
                      onClick={() => startDownload(grade)}
                      class="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      {stat && stat.cached > 0 ? '🔄 Cập nhật gói Offline' : '⬇️ Tải học Offline'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!pack || Boolean(downloading)}
                    onClick={() => handleClear(grade)}
                    class="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-rose-300 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    🗑️ Xóa cache
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {statusMsg && (
          <div class="rounded-2xl bg-sky-50 border border-sky-200 px-4 py-3 text-sm font-semibold text-sky-900">
            {statusMsg}
          </div>
        )}
      </section>

      {/* Progress Summary & Backup */}
      <section class="bg-white/95 border border-sky-100 rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
        <div>
          <h2 class="font-display text-lg font-black text-slate-900">⭐ Tiến độ &amp; Sao lưu hồ sơ bé</h2>
          <p class="text-xs sm:text-sm text-slate-500">
            Điểm số và sao thưởng được lưu riêng theo từng bé ngay trên thiết bị. Có thể xuất file JSON để chuyển sang iPad/máy khác.
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(['lop-1', 'lop-3'] as ProfileId[]).map((pid) => {
            const p = progress.profiles[pid];
            const examsDone = Object.values(p.examBestScores).reduce(
              (sum, set) => sum + Object.keys(set).length,
              0
            );
            const lessonsTouched = Object.keys(p.completedLessons).length;
            return (
              <div key={pid} class="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="font-display text-base font-black text-slate-900">
                    {pid === 'lop-1' ? '🌱 Bé Lớp 1' : '🚀 Bé Lớp 3'}
                  </span>
                  <span class="text-sm font-black text-amber-600">{p.stars} ⭐</span>
                </div>
                <div class="text-xs text-slate-600 space-y-1">
                  <div>📚 Hoạt động đã luyện: <strong>{lessonsTouched}</strong></div>
                  <div>📝 Đề kiểm tra đã làm: <strong>{examsDone}</strong></div>
                  <div>🔥 Chuỗi ngày học: <strong>{p.streakDays} ngày</strong></div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Xóa toàn bộ điểm & sao của ${pid === 'lop-1' ? 'Bé Lớp 1' : 'Bé Lớp 3'}?`)) {
                      resetProfileProgress(pid);
                      setStatusMsg(`Đã đặt lại tiến độ của ${pid === 'lop-1' ? 'Bé Lớp 1' : 'Bé Lớp 3'}.`);
                    }
                  }}
                  class="mt-2 text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Đặt lại tiến độ hồ sơ này
                </button>
              </div>
            );
          })}
        </div>

        <div class="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleExport}
            class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer"
          >
            💾 Xuất file sao lưu (JSON)
          </button>
          <label class="px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-sky-400 text-slate-800 text-xs sm:text-sm font-bold cursor-pointer">
            📂 Khôi phục từ file JSON
            <input type="file" accept="application/json" onChange={handleImport} class="hidden" />
          </label>
        </div>
      </section>
    </div>
  );
}
