import { useStore } from '@nanostores/preact';
import {
  speedModeStore,
  unlockAudio,
  voiceModeStore,
  type SpeedMode,
  type VoiceMode,
} from '../lib/audio';

interface Props {
  onVoiceChange?: (mode: VoiceMode) => void;
  compact?: boolean;
}

const VOICE_OPTIONS: { mode: VoiceMode; label: string; activeCls: string }[] = [
  { mode: 'female', label: '👩 Nữ (US)', activeCls: 'bg-rose-500 text-white border-rose-500 shadow-sm' },
  { mode: 'male', label: '👨 Nam (US)', activeCls: 'bg-sky-500 text-white border-sky-500 shadow-sm' },
  { mode: 'both', label: '👩+👨 Cả hai', activeCls: 'bg-violet-500 text-white border-violet-500 shadow-sm' },
  { mode: 'human', label: '🎙️ Người thật', activeCls: 'bg-emerald-500 text-white border-emerald-500 shadow-sm' },
];

export default function AudioControlsBar({ onVoiceChange, compact = false }: Props) {
  const voiceMode = useStore(voiceModeStore);
  const speedMode = useStore(speedModeStore);

  const selectVoice = (mode: VoiceMode) => {
    unlockAudio();
    voiceModeStore.set(mode);
    onVoiceChange?.(mode);
  };

  const selectSpeed = (mode: SpeedMode) => {
    unlockAudio();
    speedModeStore.set(mode);
  };

  return (
    <div class="flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap items-center gap-1.5">
        {!compact && (
          <span class="text-xs font-bold text-slate-500 uppercase tracking-wide mr-1">
            Giọng đọc:
          </span>
        )}
        {VOICE_OPTIONS.map((opt) => (
          <button
            key={opt.mode}
            type="button"
            onClick={() => selectVoice(opt.mode)}
            class={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              voiceMode === opt.mode
                ? opt.activeCls
                : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div class="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/70">
        <button
          type="button"
          onClick={() => selectSpeed('slow')}
          class={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
            speedMode === 'slow' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          🐢 Chậm
        </button>
        <button
          type="button"
          onClick={() => selectSpeed('normal')}
          class={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
            speedMode === 'normal' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          🐇 Vừa
        </button>
      </div>
    </div>
  );
}
