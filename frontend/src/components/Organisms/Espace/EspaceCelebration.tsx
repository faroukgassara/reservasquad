'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const COLORS = ['bg-accent-500', 'bg-(--espace-gold)', 'bg-success-500', 'bg-primary-300', 'bg-(--espace-silver)'];
const PIECE_COUNT = 28;

// Laid out once from the index (no randomness) so every burst is identical and render stays pure.
const PIECES = Array.from({ length: PIECE_COUNT }, (_, index) => {
    const angle = (index / PIECE_COUNT) * Math.PI * 2 + (index % 3) * 0.21;
    const distance = 110 + ((index * 53) % 130);
    return {
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance - 50,
        rotate: (index * 67) % 360,
        color: COLORS[index % COLORS.length],
        delay: (index % 5) * 0.02,
        wide: index % 2 === 0,
    };
});

/**
 * One confetti burst each time `burst` changes to a new non-zero number.
 * Kept for the single moment that deserves it: a reward was just won.
 */
export default function EspaceCelebration({ burst }: Readonly<{ burst: number }>) {
    const reduceMotion = useReducedMotion();
    const [finished, setFinished] = useState(0);

    if (reduceMotion || burst === 0 || finished === burst) return null;

    return (
        <div
            key={burst}
            aria-hidden
            className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center overflow-hidden"
        >
            {PIECES.map((piece, index) => (
                <motion.span
                    key={index}
                    className={`absolute rounded-xs ${piece.wide ? 'h-2 w-3.5' : 'size-2'} ${piece.color}`}
                    initial={{ x: 0, y: 0, opacity: 1, scale: 0.4, rotate: 0 }}
                    animate={{
                        x: piece.x,
                        y: [0, piece.y, piece.y + 180],
                        opacity: [1, 1, 0],
                        scale: 1,
                        rotate: piece.rotate,
                    }}
                    transition={{
                        duration: 1.3,
                        delay: piece.delay,
                        ease: 'easeOut',
                        // Rise, then fall: only the multi-step tracks get keyframe timings.
                        y: { duration: 1.3, delay: piece.delay, ease: 'easeOut', times: [0, 0.45, 1] },
                        opacity: { duration: 1.3, delay: piece.delay, times: [0, 0.7, 1] },
                    }}
                    onAnimationComplete={index === PIECE_COUNT - 1 ? () => setFinished(burst) : undefined}
                />
            ))}
        </div>
    );
}
