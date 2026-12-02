import { describe, expect, it } from '@jest/globals';
import {
  feedbackUpdatePush,
  formatPointsFr,
  pointsEarnedPush,
  referralRewardPush,
  rewardReadyPush,
} from './push.messages';

const FEEDBACK = {
  id: 'f1',
  category: 'WIFI' as const,
  location: 'SALLE_2' as const,
  status: 'IN_PROGRESS' as const,
  staffReply: null as string | null,
};

describe('push messages', () => {
  it('formats points in French, singular below 2', () => {
    expect(formatPointsFr(1)).toBe('1 point');
    expect(formatPointsFr(1.5)).toBe('1,5 point');
    expect(formatPointsFr(12)).toBe('12 points');
    expect(formatPointsFr(12.345)).toBe('12,345 points');
  });

  it('points earned: amount in the title, new balance in the body', () => {
    const push = pointsEarnedPush('o1', 12.5, 154);
    expect(push.title).toBe('+12,5 points');
    expect(push.body).toContain('154 points');
    expect(push.url).toBe('/espace/classement');
    expect(push.tag).toBe('points-o1');
  });

  it('referral: names the friend, falls back when the name is empty', () => {
    expect(referralRewardPush('c2', 'Sami', 5, 40).body).toMatch(/^Sami a fait son premier achat/);
    expect(referralRewardPush('c2', '  ', 5, 40).body).toMatch(/^Votre ami\(e\)/);
    expect(referralRewardPush('c2', 'Sami', 5, 40).title).toBe('+5 points de parrainage');
  });

  it('réclamation: status change uses the status title and the subject', () => {
    const push = feedbackUpdatePush(FEEDBACK, { status: true, reply: false });
    expect(push?.title).toBe('Réclamation prise en charge');
    expect(push?.body).toBe('Wi-Fi · Salle 2');
    expect(push?.tag).toBe('feedback-f1');
  });

  it('réclamation: a new reply is shown, shortened when long', () => {
    const push = feedbackUpdatePush({ ...FEEDBACK, staffReply: 'x'.repeat(300) }, { status: false, reply: true });
    expect(push?.title).toBe('Nouvelle réponse à votre réclamation');
    expect(push?.body.startsWith('Réponse : ')).toBe(true);
    expect(push?.body.length).toBeLessThanOrEqual(140);
  });

  it('réclamation: nothing to send when nothing changed or the reply was only removed', () => {
    expect(feedbackUpdatePush(FEEDBACK, { status: false, reply: false })).toBeNull();
    expect(feedbackUpdatePush(FEEDBACK, { status: false, reply: true })).toBeNull();
  });

  it('reward ready: one or several rewards', () => {
    expect(rewardReadyPush(['Café offert']).body).toContain('« Café offert »');
    expect(rewardReadyPush(['A', 'B']).body).toMatch(/^2 récompenses/);
  });
});
