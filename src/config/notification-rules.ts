export const NOTIFICATION_RULES = {
  highFitScore: 75,
  reminderFitScore: 60,
  deadlineWindowsHours: [168, 72, 24],
  deduplicationWindowHours: 48,
  defaultDailyCap: 3,
  digestInactiveDays: 7,
  /** A newly published listing scoring at least this for someone triggers a "new match" alert (instant alerts only). */
  newMatchScore: 60,
  /** How far back "new" reaches when someone has had no new-listings notice yet. */
  newListingWindowHours: 72,
} as const;

export function notificationDailyCap(): number {
  const configured = Number(process.env.NOTIFICATION_DAILY_CAP);
  return Number.isInteger(configured) && configured > 0
    ? configured
    : NOTIFICATION_RULES.defaultDailyCap;
}
