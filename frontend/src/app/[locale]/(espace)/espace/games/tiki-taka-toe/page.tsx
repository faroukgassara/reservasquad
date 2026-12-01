'use client';

import { GameShell } from '@/features/espace-games/components/GameShell';
import { TikiDuel } from '@/features/espace-games/components/tiki-taka-toe/TikiDuel';
import { TikiLocal } from '@/features/espace-games/components/tiki-taka-toe/TikiLocal';

export default function TikiTakaToePage() {
    return <GameShell slug="tiki-taka-toe" panels={{ local: <TikiLocal />, duel: <TikiDuel /> }} />;
}
