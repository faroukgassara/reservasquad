import {
    BOOK_HEIGHT,
    bookMaker,
    clamp,
    drawBook,
    drawScenery,
    drawTower,
    mix,
    roundedRect,
    type Book,
    type View,
} from './tower-art';
import { bookOffset, dropBook, newTower, TOWER, type Landing, type Tower } from './tower.rules';

/** The first book waits a little, the time to look at the screen. */
const FIRST_BOOK_MS = 300;
const RING_MS = 420;
const WORD_MS = 800;
const BIT_MS = 2600;
/** From the fall to the end screen: the camera shows the whole tower. */
const FALL_MS = 1900;
const CONFETTI = ['#fff', '#f4bf3f', '#e23b30'];

export interface TowerSceneOptions {
    seed: number;
    /** Reduced motion. */
    calm: boolean;
    titles: readonly string[];
    levelTitle: (level: number) => string;
    perfectWord: (streak: number) => string;
    onLand: (tower: Tower, landing: Landing, taps: readonly number[]) => void;
    onEnd: (tower: Tower, taps: readonly number[]) => void;
}

/** Something that falls: a cut piece of book, or a bit of confetti. */
interface Bit {
    x: number;
    y: number;
    speedX: number;
    speedY: number;
    angle: number;
    spin: number;
    since: number;
    book?: Book;
    color?: string;
}

/** Plays one game on the canvas. The rules say what happens; everything here is only for the eyes. */
export function playTower(canvas: HTMLCanvasElement, options: TowerSceneOptions) {
    const c = canvas.getContext('2d')!;
    const { fontFamily: font } = getComputedStyle(canvas);
    const makeBook = bookMaker(options.seed, options.titles, options.levelTitle);
    const { calm } = options;

    let tower = newTower();
    const taps: number[] = [];
    const books = [makeBook(0, 0, TOWER.width)];
    let moving = makeBook(1, 0, TOWER.width);
    let shownAt = performance.now() + FIRST_BOOK_MS;
    let fellAt = 0;
    let ended = false;

    let bits: Bit[] = [];
    let rings: { x: number; y: number; width: number; since: number }[] = [];
    let words: {
        text: string;
        x: number;
        y: number;
        big: boolean;
        since: number;
    }[] = [];

    let width = 0;
    let height = 0;
    let density = 1;
    let unit = 1;
    const measure = () => {
        const box = canvas.getBoundingClientRect();
        if (!box.width) return;
        ({ width, height } = box);
        // Sharp enough for the eye, light enough for a small phone.
        density = Math.min(window.devicePixelRatio || 1, width > 700 ? 1.5 : 2.5);
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
        unit = Math.min(width, 480, height * 0.72) / 360;
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(canvas);

    /** Height of the top of the tower. */
    const topOf = () => (tower.books + 1) * BOOK_HEIGHT;
    const cameraGoal = () => Math.max(-78, topOf() - (height / unit) * 0.44);
    const camera = { x: 0, y: cameraGoal(), zoom: 1, scene: 0 };
    let last = performance.now();
    let frame = requestAnimationFrame(draw);

    function tap() {
        const now = performance.now();
        const ms = Math.round(now - shownAt);
        if (tower.fallen || ms < TOWER.minTapMs) return;
        const before = tower;
        const y = topOf();
        const { tower: after, landing } = dropBook(tower, ms);
        tower = after;
        taps.push(ms);
        const book: Book = { ...moving, x: before.x + landing.offset };

        if (after.fallen) {
            fellAt = now;
            const side = Math.sign(landing.offset);
            bits.push({
                book,
                x: book.x,
                y,
                speedX: side * 50,
                speedY: 0,
                angle: 0,
                spin: side * 1.6,
                since: now,
            });
        } else {
            if (landing.perfect) {
                Object.assign(book, {
                    x: after.x,
                    width: after.width,
                    fullWidth: after.width,
                });
                rings.push({ x: book.x, y, width: book.width, since: now });
                words.push({
                    text: options.perfectWord(after.streak),
                    x: book.x,
                    y: y + 58,
                    big: true,
                    since: now,
                });
                if (!calm) throwConfetti(book, y, now);
            } else {
                cutOff(book, before, after, landing, y, now);
                if (!landing.levelUp)
                    words.push({
                        text: `+${landing.points}`,
                        x: after.x,
                        y: y + 34,
                        big: false,
                        since: now,
                    });
            }
            books.push({ ...book, landedAt: now });
            moving = makeBook(after.books + 1, 0, after.width);
            shownAt = now + TOWER.pauseMs;
        }
        options.onLand(after, landing, taps);
    }

    /** The part that sticks out falls; the rest stays on the tower. */
    function cutOff(book: Book, before: Tower, after: Tower, { offset, cut }: Landing, y: number, now: number) {
        const side = Math.sign(offset);
        const kept = before.width - cut;
        bits.push({
            book: { ...book, width: cut, cutLeft: side < 0 ? 0 : kept },
            x: book.x + (side * kept) / 2,
            y,
            speedX: side * 60,
            speedY: 20,
            angle: 0,
            spin: side * 2.4,
            since: now,
        });
        Object.assign(book, {
            x: after.x,
            width: after.width,
            cutLeft: side < 0 ? cut : 0,
        });
    }

    function throwConfetti(book: Book, y: number, now: number) {
        for (let i = 0; i < 14; i++) {
            const angle = Math.random() * Math.PI;
            bits.push({
                x: book.x + (Math.random() - 0.5) * book.width,
                y: y + BOOK_HEIGHT / 2,
                speedX: Math.cos(angle) * 120,
                speedY: 90 + Math.random() * 150,
                angle: 0,
                spin: (Math.random() - 0.5) * 12,
                color: CONFETTI[i % CONFETTI.length],
                since: now,
            });
        }
    }

    function moveCamera(now: number, seconds: number) {
        let zoom = 1;
        let y = cameraGoal();
        if (tower.fallen && now - fellAt > 350 && !calm) {
            zoom = Math.min(1, (height - 168 - 62 * unit) / (unit * topOf()));
            y = -62 / zoom;
        }
        const slow = 1 - Math.exp(-seconds * 3.4);
        const quick = 1 - Math.exp(-seconds * 7);
        camera.zoom = mix(camera.zoom, zoom, slow);
        camera.y = mix(camera.y, y, tower.fallen ? slow : quick);
        camera.x = mix(camera.x, tower.fallen ? 0 : tower.x, quick);
        camera.scene = mix(camera.scene, tower.books / TOWER.booksPerLevel, 1 - Math.exp(-seconds * 2.2));
    }

    function draw(now: number) {
        const seconds = Math.min(0.05, Math.max(0, now - last) / 1000);
        last = now;
        moveCamera(now, seconds);
        const view: View = {
            width,
            height,
            scale: unit * camera.zoom,
            y: camera.y,
            x: camera.x,
            scene: camera.scene,
            now,
            calm,
        };
        const { scale } = view;
        const px = (x: number) => width / 2 + (x - view.x) * scale;
        const py = (y: number) => height - (y - view.y) * scale;

        c.setTransform(density, 0, 0, density, 0, 0);
        drawScenery(c, view);
        drawTower(c, view, books, font);

        rings = rings.filter(({ since }) => now - since < RING_MS);
        for (const ring of rings) {
            const age = Math.max(0, now - ring.since) / RING_MS;
            const grow = age * 20;
            c.globalAlpha = 1 - age;
            c.strokeStyle = '#fff';
            c.lineWidth = 3 * scale;
            c.beginPath();
            roundedRect(
                c,
                px(ring.x - ring.width / 2 - grow),
                py(ring.y + BOOK_HEIGHT + grow * 0.6),
                (ring.width + grow * 2) * scale,
                (BOOK_HEIGHT + grow * 1.2) * scale,
                6 * scale,
            );
            c.stroke();
            c.globalAlpha = 1;
        }

        if (!tower.fallen && now >= shownAt) {
            const x = tower.x + bookOffset(tower.books + 1, now - shownAt) - moving.width / 2;
            c.save();
            c.globalAlpha = clamp((now - shownAt) / 90, 0, 1);
            c.translate(px(x), py(topOf() + BOOK_HEIGHT + 16));
            c.scale(scale, scale);
            drawBook(c, moving, font);
            c.restore();
        }

        drawBits(now, seconds, scale, px, py);
        drawWords(now, scale, px, py);

        if (tower.fallen && !ended && now - fellAt > (calm ? 500 : FALL_MS)) {
            ended = true;
            options.onEnd(tower, taps);
        }
        // The scene is still once the end screen covers it.
        if (!ended) frame = requestAnimationFrame(draw);
    }

    function drawBits(
        now: number,
        seconds: number,
        scale: number,
        px: (x: number) => number,
        py: (y: number) => number,
    ) {
        bits = bits.filter((bit) => bit.y > camera.y - 140 && now - bit.since < BIT_MS);
        for (const bit of bits) {
            bit.speedY -= (bit.book ? 900 : 420) * seconds;
            bit.x += bit.speedX * seconds;
            bit.y += bit.speedY * seconds;
            bit.angle += bit.spin * seconds;
            c.save();
            c.translate(px(bit.x), py(bit.y + BOOK_HEIGHT / 2));
            c.rotate(bit.angle);
            c.scale(scale, scale);
            if (bit.book) {
                c.translate(-bit.book.width / 2, -BOOK_HEIGHT / 2);
                drawBook(c, bit.book, font);
            } else {
                c.fillStyle = bit.color ?? '#fff';
                c.globalAlpha = clamp(1.2 - (now - bit.since) / 900, 0, 1);
                c.fillRect(-3.5, -2.5, 7, 5);
            }
            c.restore();
        }
    }

    function drawWords(now: number, scale: number, px: (x: number) => number, py: (y: number) => number) {
        words = words.filter(({ since }) => now - since < WORD_MS);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        for (const word of words) {
            const age = Math.max(0, now - word.since) / WORD_MS;
            const y = py(word.y + 34 * (1 - (1 - age) ** 3));
            c.globalAlpha = age < 0.6 ? 1 : (1 - age) / 0.4;
            c.font = `800 ${(word.big ? 25 : 19) * scale}px ${font}`;
            c.lineWidth = 5 * scale;
            c.strokeStyle = '#1d2a5c';
            c.fillStyle = word.big ? '#ffd35c' : '#fff';
            c.strokeText(word.text, px(word.x), y);
            c.fillText(word.text, px(word.x), y);
        }
        c.globalAlpha = 1;
    }

    return {
        tap,
        stop() {
            ended = true;
            cancelAnimationFrame(frame);
            resize.disconnect();
        },
    };
}
