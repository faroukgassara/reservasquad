'use client';

import { ChkobbaDuel } from '@/features/espace-games/components/chkobba/ChkobbaDuel';
import { ChkobbaLocal } from '@/features/espace-games/components/chkobba/ChkobbaLocal';
import { GameShell } from '@/features/espace-games/components/GameShell';

export default function ChkobbaPage() {
    return <GameShell slug="chkobba" panels={{ local: <ChkobbaLocal />, duel: <ChkobbaDuel /> }} />;
}
