/**
 * Scheduled jobs send real e-mails and notifications, so a machine must ask for them:
 * SCHEDULED_JOBS=on. Render sets RENDER=true by itself, so the live service keeps them
 * without extra setup; SCHEDULED_JOBS=off turns them off there too.
 */
export function scheduledJobsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const value = env.SCHEDULED_JOBS?.trim().toLowerCase();
  if (value) return value === 'on';
  return env.RENDER === 'true';
}
