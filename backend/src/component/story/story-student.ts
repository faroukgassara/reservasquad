import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

/** The client file of a signed-in student: what stories and messages are tied to. */
export async function studentClientId(prisma: PrismaService, userId: string): Promise<string> {
  const user = await prisma.user.findFirst({
    where: { id: userId, role: 'STUDENT', deletedAt: null, creditClient: { is: { deletedAt: null } } },
    select: { creditClientId: true },
  });
  if (!user?.creditClientId) throw new ForbiddenException('Student account not linked to a client');
  return user.creditClientId;
}
