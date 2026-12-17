import type {
  Activity,
  Booking,
  TaskItem,
  TravelPace,
  Trip,
  TripTimeStatus,
} from '../types';
import { TRAVEL_PACE_LABELS } from '../types';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount || 0);
}

export function formatDateShort(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function formatDateLong(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function formatDateRange(start: string, end: string): string {
  if (!start || !end) return '';
  const s = start.split('-').map(Number);
  const e = end.split('-').map(Number);
  if (s.length !== 3 || e.length !== 3) return `${start} – ${end}`;
  const startDate = new Date(s[0], s[1] - 1, s[2]);
  const endDate = new Date(e[0], e[1] - 1, e[2]);
  const sameYear = s[0] === e[0];
  const sameMonth = sameYear && s[1] === e[1];

  if (sameMonth) {
    const monthYear = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(endDate);
    return `${s[2]}–${e[2]} de ${monthYear}`;
  }
  const sFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(startDate);
  const eFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).format(endDate);
  return `${sFmt} – ${eFmt}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTripTimeStatus(trip: Pick<Trip, 'start_date' | 'end_date'>): TripTimeStatus {
  const today = todayIsoDate();
  if (trip.end_date < today) return 'pasado';
  if (trip.start_date > today) return 'futuro';
  return 'actual';
}

export function getDaysUntil(isoDate: string): number {
  const todayStr = todayIsoDate();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [y, m, d] = isoDate.split('-').map(Number);
  const tMs = Date.UTC(ty, tm - 1, td);
  const dMs = Date.UTC(y, m - 1, d);
  return Math.round((dMs - tMs) / (1000 * 60 * 60 * 24));
}

export function getTripDays(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || endDate < startDate) return [];
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const cur = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  const days: string[] = [];
  let guard = 0;
  while (cur <= end && guard < 60) {
    days.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard += 1;
  }
  return days;
}

export function computeTripOrganizationPercent(
  trip: Trip,
  tasks: TaskItem[],
  bookings: Booking[],
  activities: Activity[]
): number {
  const tripTasks = tasks.filter((t) => t.trip_id === trip.id);
  const tripBookings = bookings.filter((b) => b.trip_id === trip.id && b.status !== 'cancelada');
  const tripActivities = activities.filter((a) => a.trip_id === trip.id);
  const totalDays = Math.max(1, getTripDays(trip.start_date, trip.end_date).length);

  // Weighted score: 40% tasks, 30% confirmed bookings & accommodation, 30% itinerary coverage
  const taskScore =
    tripTasks.length > 0
      ? tripTasks.filter((t) => t.completed).length / tripTasks.length
      : 0.5;

  const confirmedBookings = tripBookings.filter((b) => b.status === 'confirmada').length;
  const bookingScore =
    tripBookings.length > 0
      ? confirmedBookings / tripBookings.length
      : trip.accommodation_name
      ? 0.5
      : 0;

  const coveredDays = new Set(tripActivities.map((a) => a.date)).size;
  const itineraryScore = Math.min(1, coveredDays / totalDays);

  return Math.round((taskScore * 0.4 + bookingScore * 0.3 + itineraryScore * 0.3) * 100);
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return '0 min';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export interface DayScheduleWarnings {
  overlappingIds: Set<string>;
  overlapPairs: Array<{ first: Activity; second: Activity }>;
  isOverloaded: boolean;
  totalMinutes: number;
  activityCount: number;
  maxActivities: number;
  maxMinutes: number;
}

export function analyzeDaySchedule(
  dayActivities: Activity[],
  pace: TravelPace = 'equilibrado'
): DayScheduleWarnings {
  const sorted = [...dayActivities].sort(
    (a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time)
  );
  const overlappingIds = new Set<string>();
  const overlapPairs: Array<{ first: Activity; second: Activity }> = [];

  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const aStart = timeToMinutes(a.start_time);
    const aEnd = aStart + (a.duration_minutes || 60);
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      const bStart = timeToMinutes(b.start_time);
      if (bStart < aEnd) {
        overlappingIds.add(a.id);
        overlappingIds.add(b.id);
        overlapPairs.push({ first: a, second: b });
      }
    }
  }

  const totalMinutes = sorted.reduce((acc, item) => acc + (item.duration_minutes || 60), 0);
  const limits = TRAVEL_PACE_LABELS[pace] || TRAVEL_PACE_LABELS.equilibrado;
  const isOverloaded =
    sorted.length > limits.maxActivities || totalMinutes > limits.maxMinutes;

  return {
    overlappingIds,
    overlapPairs,
    isOverloaded,
    totalMinutes,
    activityCount: sorted.length,
    maxActivities: limits.maxActivities,
    maxMinutes: limits.maxMinutes,
  };
}

export function buildGoogleMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildGoogleMapsDirectionsUrl(destination: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

/** Validate dynamic external URLs to block javascript: and data: schemes */
export function safeExternalUrl(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/src/assets/images/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
