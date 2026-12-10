import { describe, expect, it } from '@jest/globals';
import { ValidationPipe } from '@nestjs/common';
import { ApplyDaysDto, ScheduleInputDto } from 'src/dto/opening-calendar/opening-calendar.dto';

// Same options as the global pipe in main.ts: implicit conversion empties nested plain objects
// unless the DTO keeps them as sent.
const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: false,
  transformOptions: { enableImplicitConversion: true },
});

const week = Array.from({ length: 7 }, () => [{ opens: '08:00', closes: '00:00' }]);

describe('opening calendar DTOs through the global pipe', () => {
  it('keeps every time range of a schedule as sent', async () => {
    const out = (await pipe.transform(
      { name: 'Ramadan', color: 'sky', week },
      { type: 'body', metatype: ScheduleInputDto },
    )) as ScheduleInputDto;
    expect(out.week[0]).toEqual([{ opens: '08:00', closes: '00:00' }]);
    expect(out.week).toHaveLength(7);
  });

  it('rejects a color outside the palette', async () => {
    await expect(
      pipe.transform({ name: 'Ramadan', color: 'pink', week }, { type: 'body', metatype: ScheduleInputDto }),
    ).rejects.toBeDefined();
  });

  it('accepts a reset (scheduleId null) and rejects an impossible date', async () => {
    const reset = (await pipe.transform(
      { from: '2026-12-07', to: '2026-12-21', scheduleId: null },
      { type: 'body', metatype: ApplyDaysDto },
    )) as ApplyDaysDto;
    expect(reset.scheduleId).toBeNull();
    await expect(
      pipe.transform({ from: '2027-02-31', to: '2027-03-01', scheduleId: null }, { type: 'body', metatype: ApplyDaysDto }),
    ).rejects.toBeDefined();
  });
});
