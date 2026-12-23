import type { Sky } from '@/lib/visit';

/** The light of the drawing follows the real hour in Tunis. The wall stays dark enough for white text. */
export const SCENE_LIGHT: Record<Sky, { wall: string; sky: [string, string]; roofs: string; paper: string; lamp: boolean }> = {
    day: { wall: 'linear-gradient(#2f3d7d, #253165)', sky: ['#b9d3f4', '#eaf2fc'], roofs: '#93a9d9', paper: '#ffffff', lamp: false },
    evening: { wall: 'linear-gradient(#2b3773, #1f2a5a)', sky: ['#5a4c93', '#f0a27f'], roofs: '#3a2f63', paper: '#f8f8fd', lamp: true },
    night: { wall: 'linear-gradient(#222d62, #171f47)', sky: ['#0c1231', '#1c2652'], roofs: '#0a0f28', paper: '#f3f4fb', lamp: true },
};

const WIDTH = 880;
const TASKS = [
    { y: 432, length: 176, delay: 700 },
    { y: 496, length: 132, delay: 1180 },
    { y: 560, length: 194, delay: 1560 },
];
const LIT_WINDOWS = ['322 262', '412 264', '474 282', '606 262', '650 282'];
const STARS = ['384 88 3', '446 146 2.5', '560 84 3', '612 132 2', '664 92 2.5', '536 172 2'];

/** A desk by a window in Sfax: the list on the notebook gets ticked, once. Its bottom edge is the desk. */
export default function VisitScene({ sky, rtl, label, className }: Readonly<{ sky: Sky; rtl: boolean; label: string; className?: string }>) {
    const light = SCENE_LIGHT[sky];
    return (
        <svg viewBox={`0 0 ${WIDTH} 620`} role="img" aria-label={label} className={className}>
            <defs>
                <linearGradient id="visit-sky" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={light.sky[0]} />
                    <stop offset="1" stopColor={light.sky[1]} />
                </linearGradient>
                <linearGradient id="visit-lamp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#ffe28c" stopOpacity=".6" />
                    <stop offset="1" stopColor="#ffe28c" stopOpacity=".06" />
                </linearGradient>
                <clipPath id="visit-pane">
                    <rect x="310" y="42" width="404" height="264" rx="8" />
                </clipPath>
            </defs>

            <g transform={rtl ? `translate(${WIDTH} 0) scale(-1 1)` : undefined}>
                {/* Window */}
                <g transform="translate(36 0)">
                    <rect x="292" y="24" width="440" height="300" rx="20" fill={light.paper} />
                    <g clipPath="url(#visit-pane)">
                        <rect x="310" y="42" width="404" height="264" fill="url(#visit-sky)" />
                        {sky === 'day' && (
                            <>
                                <circle cx="390" cy="112" r="30" fill="#ffe6a0" />
                                <path d="M566 146a20 20 0 0 1 4-40 30 30 0 0 1 56-8 24 24 0 0 1 30 24 13 13 0 0 1-4 24z" fill="#fff" fillOpacity=".92" />
                            </>
                        )}
                        {sky === 'evening' && <circle cx="404" cy="236" r="42" fill="#ffd79a" />}
                        {sky === 'night' && (
                            <>
                                <path d="M640 66a38 38 0 1 0 34 56 32 32 0 1 1-34-56z" fill="#f4f1e6" />
                                {STARS.map((star) => {
                                    const [cx, cy, r] = star.split(' ');
                                    return <circle key={star} cx={cx} cy={cy} r={r} fill="#f4f1e6" />;
                                })}
                            </>
                        )}
                        <path d="M310 306v-52h46v-22h58v30h44v-14h60v24h52v-44h40v26h46v-12h58v66z" fill={light.roofs} />
                        <g fill="none" stroke={light.roofs} strokeWidth="7" strokeLinecap="round">
                            <path d="M556 274c-3-34 0-56 6-80" />
                            <path d="M562 194c-14-15-32-13-42 2M562 194c13-15 32-14 42 1M562 194c-11-20-28-26-44-18M562 194c10-21 27-27 43-20M562 194c-3-17 2-28 10-36" strokeWidth="6" />
                        </g>
                        {light.lamp &&
                            LIT_WINDOWS.map((place) => {
                                const [x, y] = place.split(' ');
                                return <rect key={place} x={x} y={y} width="9" height="13" rx="1" fill="#ffd98a" />;
                            })}
                    </g>
                    <rect x="506" y="42" width="12" height="264" fill={light.paper} />
                    <rect x="268" y="318" width="488" height="18" rx="6" fill={light.paper} />
                </g>

                {/* Lamp */}
                {light.lamp && <path d="M146 348h124l150 272H14z" fill="url(#visit-lamp)" />}
                <g fill="none" stroke={light.paper} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M106 606V404l102-116" />
                </g>
                <circle cx="106" cy="404" r="12" fill="#8f9cd6" />
                <ellipse cx="208" cy="346" rx="28" ry="12" fill={light.lamp ? '#ffeeb8' : '#c9cfe8'} />
                <path d="M140 346h136l-38-78a12 12 0 0 0-11-7h-38a12 12 0 0 0-11 7z" fill="#e4191d" />
                <path d="M42 620v-8a10 10 0 0 1 10-10h108a10 10 0 0 1 10 10v8z" fill={light.paper} />

                {/* Notebook, standing on the desk */}
                <path d="M312 380h330a12 12 0 0 1 12 12v228H312z" fill="#c3caea" />
                <rect x="304" y="372" width="340" height="248" rx="12" fill={light.paper} />
                <path d="M330 372v248h-14a12 12 0 0 1-12-12V384a12 12 0 0 1 12-12z" fill="#e4191d" />
                {TASKS.map((task) => (
                    <g key={task.y} fill="none" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="358" y={task.y - 17} width="34" height="34" rx="7" stroke="#253165" strokeWidth="5" />
                        <path d={`M418 ${task.y}h${task.length}`} stroke="#253165" strokeWidth="11" />
                        {/* The drawing is mirrored in Arabic, a tick is not. */}
                        <path
                            d={`M365 ${task.y - 3}l11 12 21-27`}
                            transform={rtl ? 'translate(756 0) scale(-1 1)' : undefined}
                            pathLength={1}
                            stroke="#e4191d"
                            strokeWidth="9"
                            className="visit-tick"
                            style={{ animationDelay: `${task.delay}ms` }}
                        />
                    </g>
                ))}

                {/* Coffee */}
                <g fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round">
                    <path d="M690 540c-8-9 8-17 0-27M710 540c-8-9 8-17 0-27" />
                </g>
                <path d="M730 570h9a14 14 0 0 1 0 28h-11" fill="none" stroke={light.paper} strokeWidth="8" />
                <path d="M668 556h64v36a28 28 0 0 1-28 28h-8a28 28 0 0 1-28-28z" fill={light.paper} />

                {/* Books */}
                <rect x="770" y="590" width="106" height="30" rx="4" fill="#e4191d" />
                <rect x="778" y="560" width="96" height="30" rx="4" fill={light.paper} />
                <rect x="772" y="530" width="104" height="30" rx="4" fill="#8f9cd6" />
                <rect x="782" y="500" width="88" height="30" rx="4" fill={light.paper} />
                <g fill="#253165">
                    <rect x="792" y="571" width="34" height="8" rx="2" />
                    <rect x="796" y="511" width="24" height="8" rx="2" />
                </g>
            </g>
        </svg>
    );
}
