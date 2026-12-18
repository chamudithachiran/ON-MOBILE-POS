const REMINDER_INTERVAL = 30 * 60 * 1000;

let reminder: {
  version: string;
  expiresAt: number;
} | null = null;

export function postponeUpdateReminder(version: string): void {
  reminder = {
    version,
    expiresAt: Date.now() + REMINDER_INTERVAL,
  };
}

export function clearUpdateReminder(): void {
  reminder = null;
}

export function isUpdateReminderPostponed(
  version: string | null | undefined
): boolean {
  return Boolean(
    version &&
    reminder &&
    reminder.version === version &&
    Date.now() < reminder.expiresAt
  );
}