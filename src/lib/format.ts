export function formatCurrency(amount: number): string {
  // 'en' locale guarantees Western digits (0-9), never Eastern Arabic numerals.
  return new Intl.NumberFormat('en-US', {
    style: 'decimal',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

// Groups the integer part of a raw amount string with thousands separators
// while the user types (e.g. "1500000.5" -> "1,500,000.5"). The raw value is
// stored comma-free in state; this is display-only.
export function formatAmountInput(raw: string): string {
  if (!raw) return '';
  const [intPart, decPart] = raw.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart !== undefined ? `${grouped}.${decPart}` : grouped;
}

export function formatDate(iso: string): string {
  // Arabic month names with Western (English) digits.
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function timeRemaining(expiresAt: string): string {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return 'انتهت المدة';
  const totalHours = Math.ceil(ms / (1000 * 60 * 60));
  if (totalHours < 24) return `باقي ${totalHours} ساعة`;
  const days = Math.ceil(ms / (1000 * 60 * 60 * 24));
  return `باقي ${days} يوم`;
}

export function formatDuration(value: number, unit: 'hours' | 'days'): string {
  if (unit === 'hours') {
    if (value % 24 === 0 && value >= 24) {
      const d = value / 24;
      return `${d} ${d === 1 ? 'يوم' : 'يوم'}`;
    }
    return `${value} ${value === 1 ? 'ساعة' : 'ساعة'}`;
  }
  return `${value} ${value === 1 ? 'يوم' : 'يوم'}`;
}

export function countdown(expiresAt: string): { days: number; hours: number; minutes: number; seconds: number; expired: boolean } {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, expired: false };
}
