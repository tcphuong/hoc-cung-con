import { useStore } from '@nanostores/preact';
import { useEffect, useState } from 'preact/hooks';
import { activeProfileStore, activeProgressStore, setActiveProfile, type ProfileId } from '../lib/progress';

interface Props {
  initialGrade?: ProfileId;
}

function gradeFromPathname(pathname: string): ProfileId | null {
  if (pathname === '/lop-1' || pathname.startsWith('/lop-1/')) return 'lop-1';
  if (pathname === '/lop-3' || pathname.startsWith('/lop-3/')) return 'lop-3';
  return null;
}

export default function TopBarControls({ initialGrade }: Props) {
  const profile = useStore(activeProfileStore);
  const progress = useStore(activeProgressStore);
  const [isOnline, setIsOnline] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    setIsOnline(navigator.onLine);

    const syncFromLocation = () => {
      const detected = gradeFromPathname(window.location.pathname);
      if (detected) setActiveProfile(detected);
    };

    syncFromLocation();

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('astro:page-load', syncFromLocation);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('astro:page-load', syncFromLocation);
    };
  }, []);

  const activeGrade: ProfileId = hydrated ? profile : initialGrade ?? 'lop-3';

  return (
    <div class="flex flex-wrap items-center gap-2">
      <nav
        class="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200"
        aria-label="Chuyển nhanh giữa Lớp 1 và Lớp 3"
      >
        <a
          href="/lop-1/"
          onClick={() => setActiveProfile('lop-1')}
          aria-current={activeGrade === 'lop-1' ? 'page' : undefined}
          class={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition ${
            activeGrade === 'lop-1'
              ? 'bg-emerald-500 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          🌱 Lớp 1
        </a>
        <a
          href="/lop-3/"
          onClick={() => setActiveProfile('lop-3')}
          aria-current={activeGrade === 'lop-3' ? 'page' : undefined}
          class={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition ${
            activeGrade === 'lop-3'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          🚀 Lớp 3
        </a>
      </nav>

      <div
        class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-extrabold"
        title={`Tổng sao của Bé ${activeGrade === 'lop-1' ? 'Lớp 1' : 'Lớp 3'}`}
      >
        <span>⭐</span>
        <span>{hydrated ? progress.stars : 0}</span>
        {hydrated && progress.streakDays > 0 && (
          <span class="ml-1 pl-1.5 border-l border-amber-300 text-rose-600" title="Chuỗi ngày học liên tiếp">
            🔥 {progress.streakDays}
          </span>
        )}
      </div>

      <a
        href="/offline/"
        class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-sky-300 text-slate-700 text-xs font-bold transition"
        title="Quản lý học Offline và Sao lưu tiến độ"
      >
        <span
          class={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}
          aria-hidden="true"
        />
        <span class="hidden sm:inline">{isOnline ? 'Offline & Cài đặt' : 'Đang Offline'}</span>
        <span class="sm:hidden">⚙️</span>
      </a>
    </div>
  );
}
