import { describe, expect, it, jest } from '@jest/globals';
import { StudentPointsService } from './student-points.service';
import { StudentService } from './student.service';

describe('StudentService.leaderboard', () => {
  const student = (id: string, firstName: string, lastName: string) => ({
    creditClient: { id, firstName, lastName },
  });

  const build = () => {
    const prisma: any = {
      user: {
        // The student asking.
        findFirst: jest.fn<any>().mockResolvedValue({
          id: 'u-me',
          email: 'me@x.tn',
          role: 'STUDENT',
          creditClient: { id: 'c-me', firstName: 'Mia', lastName: 'Mansour' },
        }),
        findMany: jest.fn<any>().mockResolvedValue([
          student('c-me', 'Mia', 'Mansour'),
          student('c-bilel', 'Bilel', 'Broke'),
          student('c-rania', 'Rania', 'rich'),
        ]),
      },
      posSettings: { findUnique: jest.fn<any>().mockResolvedValue(null) },
      // Attendance: nobody came this month, so ranks fall back to name order.
      subscription: { findMany: jest.fn<any>().mockResolvedValue([]) },
    };
    return new StudentService(
      prisma,
      new StudentPointsService(prisma),
      {} as any,
      {} as any,
      {} as any,
      { get: jest.fn().mockReturnValue({}) } as any,
      {} as any,
    );
  };

  it('ranks by attendance by default', async () => {
    const board = await build().leaderboard('u-me', {} as any);
    expect(board.type).toBe('hours');
    expect(board.entries.every((entry) => entry.unit === 'days')).toBe(true);
  });

  it('shows every student as first name + last initial', async () => {
    const board = await build().leaderboard('u-me', { type: 'hours' } as any);
    const byId = new Map(board.entries.map((entry) => [entry.clientId, entry]));

    expect(byId.get('c-bilel')).toMatchObject({ firstName: 'Bilel', lastName: 'B' });
    expect(byId.get('c-rania')).toMatchObject({ firstName: 'Rania', lastName: 'R' });
    expect(byId.get('c-me')).toMatchObject({ firstName: 'Mia', lastName: 'M' });
    expect(board.entries.map((entry) => entry.rank)).toEqual([1, 2, 3]);
  });

  it('never sends a full last name', async () => {
    const board = await build().leaderboard('u-me', { type: 'hours' } as any);
    const json = JSON.stringify(board.entries);
    expect(json).not.toContain('Broke');
    expect(json).not.toContain('Mansour');
  });
});
