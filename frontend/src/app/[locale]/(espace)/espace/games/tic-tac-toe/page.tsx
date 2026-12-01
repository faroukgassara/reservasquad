'use client';

import { GameShell } from '@/features/espace-games/components/GameShell';
import { TicTacToeDuel } from '@/features/espace-games/components/tic-tac-toe/TicTacToeDuel';
import { TicTacToeSolo } from '@/features/espace-games/components/tic-tac-toe/TicTacToeSolo';

export default function TicTacToePage() {
    return <GameShell slug="tic-tac-toe" panels={{ solo: <TicTacToeSolo />, duel: <TicTacToeDuel /> }} />;
}
