import type { TimeSettings } from '../types/models';

export function createDefaultTimeSettings(): TimeSettings {
  const now = Date.now();
  return {
    mode: 'real',
    virtualBaseTimestamp: now,
    virtualAnchorRealTimestamp: now,
  };
}

export function getEffectiveNow(settings: TimeSettings, realNowMs = Date.now()): Date {
  if (settings.mode === 'virtual') {
    const elapsed = Math.max(0, realNowMs - settings.virtualAnchorRealTimestamp);
    return new Date(settings.virtualBaseTimestamp + elapsed);
  }
  return new Date(realNowMs);
}

export function formatClockHHmm(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatFullDateTime(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

export function formatContextTimePrompt(settings: TimeSettings): string {
  const date = getEffectiveNow(settings);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const weekLabel = weekdays[date.getDay()] ?? '';
  const modeLabel = settings.mode === 'virtual' ? '虚拟时间' : '现实时间';
  return `${y}年${m}月${d}日 ${weekLabel} ${hh}:${mm}（${modeLabel}）`;
}

export function toDatetimeLocalInput(timestamp: number): string {
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

export function fromDatetimeLocalInput(value: string): number | null {
  if (!value) return null;
  const parsed = new Date(value);
  const ts = parsed.getTime();
  return Number.isNaN(ts) ? null : ts;
}
