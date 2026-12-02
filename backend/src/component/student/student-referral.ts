import { randomInt } from 'crypto';
import { EStudentPointReason, Prisma } from 'src/generated/prisma/client';

/** Points the inviter gets once a friend they referred earns their first point. */
export const REFERRAL_REWARD_POINTS = 5;

// No 0/O, 1/I/L: codes are read aloud and typed from links copied by hand.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

export function generateReferralCode(pick: (max: number) => number = randomInt): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_ALPHABET[pick(CODE_ALPHABET.length)];
  return code;
}

/** Cleans a code from a link; anything that can't be one of ours becomes null. */
export function normalizeReferralCode(value: string | null | undefined): string | null {
  const code = value?.trim().toUpperCase() ?? '';
  return /^[A-Z0-9]{6,16}$/.test(code) ? code : null;
}

/**
 * Only new customers can be referred: not the inviter themself, not someone already referred,
 * and not anyone who has already earned points (an existing customer linking their account).
 */
export function canAttachReferral(input: {
  referrerId: string;
  friendId: string;
  friendReferredById: string | null;
  friendHasEarnedPoints: boolean;
}): boolean {
  return (
    input.referrerId !== input.friendId && input.friendReferredById === null && !input.friendHasEarnedPoints
  );
}

/**
 * Links a customer who just signed up with a share link to the student who invited them.
 * Runs in the sign-up transaction; an unknown or ineligible code is ignored, never an error,
 * so a bad link can't block someone from creating their account.
 */
export async function attachReferral(
  tx: Prisma.TransactionClient,
  friendClientId: string,
  rawCode: string | null | undefined,
): Promise<boolean> {
  const code = normalizeReferralCode(rawCode);
  if (!code) return false;

  const [referrer, friend, earned] = await Promise.all([
    tx.creditClient.findFirst({ where: { referralCode: code, deletedAt: null }, select: { id: true } }),
    tx.creditClient.findUnique({ where: { id: friendClientId }, select: { referredById: true } }),
    tx.studentPointLedger.count({
      where: { clientId: friendClientId, reason: EStudentPointReason.POS_PURCHASE },
    }),
  ]);
  if (!referrer || !friend) return false;
  if (
    !canAttachReferral({
      referrerId: referrer.id,
      friendId: friendClientId,
      friendReferredById: friend.referredById,
      friendHasEarnedPoints: earned > 0,
    })
  ) {
    return false;
  }

  const updated = await tx.creditClient.updateMany({
    where: { id: friendClientId, referredById: null },
    data: { referredById: referrer.id, referredAt: new Date() },
  });
  return updated.count === 1;
}

/** "Sana B." — what an inviter sees of the friends they brought in. */
export function friendDisplayName(firstName: string, lastName: string): string {
  const initial = lastName.trim().charAt(0);
  return initial ? `${firstName.trim()} ${initial.toUpperCase()}.` : firstName.trim();
}
