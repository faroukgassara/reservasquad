'use client';

import { GameShell } from '@/features/espace-games/components/GameShell';
import { DuelGame } from '@/features/espace-games/components/vache-toro/DuelGame';
import { SoloGame } from '@/features/espace-games/components/vache-toro/SoloGame';

export default function VacheToroPage() {
    return <GameShell slug="vache-toro" panels={{ solo: <SoloGame />, duel: <DuelGame /> }} />;
}
