export interface EtaCalculationInput {
  patientToken: number;
  currentServingToken: number;
  rollingAvgMinutes: number;
  isPaused?: boolean;
  pauseMinutes?: number;
  pauseUntilIso?: string | null;
}

/**
 * Computes rolling average consultation duration in minutes from the last 3 to 5
 * valid completed consultation durations (in seconds).
 */
export function calculateRollingAvgMinutes(
  recentDurationsSeconds: number[],
  fallbackAvgMinutes = 8
): number {
  const valid = recentDurationsSeconds
    .filter((sec) => Number.isFinite(sec) && sec >= 60 && sec <= 3600)
    .slice(0, 5);

  if (valid.length === 0) {
    return clampAvgMinutes(fallbackAvgMinutes);
  }

  // Prefer last 3 to 5 completed consults as specified in PRD/prompt
  const window = valid.length >= 3 ? valid.slice(0, 5) : valid;
  const meanMinutes = window.reduce((sum, sec) => sum + sec, 0) / window.length / 60;
  return clampAvgMinutes(Number(meanMinutes.toFixed(1)));
}

function clampAvgMinutes(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 8;
  return Math.min(45, Math.max(3, minutes));
}

/**
 * Computes dynamic ETA in minutes:
 *   (Patient Token - Current Serving Token) * Rolling Avg Time (+ active pause delay)
 */
export function calculatePatientEtaMinutes(input: EtaCalculationInput): number {
  const delta = Math.max(0, input.patientToken - input.currentServingToken);
  if (delta === 0) {
    return 0;
  }

  const baseEta = Math.round(delta * clampAvgMinutes(input.rollingAvgMinutes));

  let pauseOffset = 0;
  if (input.isPaused) {
    if (input.pauseUntilIso) {
      const remainingMs = new Date(input.pauseUntilIso).getTime() - Date.now();
      pauseOffset = remainingMs > 0 ? Math.ceil(remainingMs / 60_000) : 0;
    } else if (input.pauseMinutes && input.pauseMinutes > 0) {
      pauseOffset = input.pauseMinutes;
    }
  }

  return baseEta + pauseOffset;
}

export function getTodayIstDateString(date = new Date()): string {
  // Format YYYY-MM-DD in Asia/Kolkata (+05:30)
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function generateReferenceNo(tokenNumber: number, date = new Date()): string {
  const year = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
  }).format(date);
  const rand = Math.floor(100 + Math.random() * 900);
  const seq = String(tokenNumber).padStart(2, '0');
  return `DBH-${year}-${seq}${rand}`;
}

export function generateUhid(sequenceHint: number, date = new Date()): string {
  const year = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
  }).format(date);
  const suffix = String(sequenceHint).padStart(4, '0');
  const salt = Math.floor(10 + Math.random() * 89);
  return `DBH-UHID-${year}-${suffix}${salt}`;
}

export function maskPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '******';
  return `${digits.slice(0, 2)}******${digits.slice(-2)}`;
}

export function getPatientInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function parseQrOrReference(raw: string): { referenceNo?: string; appointmentId?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { reference_no?: string; appointment_id?: string };
      return {
        referenceNo: parsed.reference_no?.trim().toUpperCase(),
        appointmentId: parsed.appointment_id?.trim(),
      };
    } catch {
      // fall through
    }
  }
  const uuidMatch = trimmed.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (uuidMatch) {
    return { appointmentId: uuidMatch[0] };
  }
  const refMatch = trimmed.match(/DBH-[A-Z0-9-]+/i);
  if (refMatch) {
    return { referenceNo: refMatch[0].toUpperCase() };
  }
  return { referenceNo: trimmed.toUpperCase() };
}
