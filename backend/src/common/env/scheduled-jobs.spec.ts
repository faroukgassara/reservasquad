import { describe, expect, it } from '@jest/globals';
import { scheduledJobsEnabled } from './scheduled-jobs';

describe('scheduled jobs are switched on explicitly', () => {
  it('are off on a development machine', () => {
    expect(scheduledJobsEnabled({})).toBe(false);
    expect(scheduledJobsEnabled({ ENVIRONMENT: 'development' })).toBe(false);
  });

  it('are on when asked, or on the Render service', () => {
    expect(scheduledJobsEnabled({ SCHEDULED_JOBS: 'on' })).toBe(true);
    expect(scheduledJobsEnabled({ RENDER: 'true' })).toBe(true);
  });

  it('can be switched off anywhere', () => {
    expect(scheduledJobsEnabled({ RENDER: 'true', SCHEDULED_JOBS: 'off' })).toBe(false);
  });
});
