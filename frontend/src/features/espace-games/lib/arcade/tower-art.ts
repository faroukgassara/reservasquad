/**
 * The drawings of the book tower. Lengths are in the units of the rules (a phone is 360 wide), and heights
 * count upwards from the desk.
 */
type Ctx = CanvasRenderingContext2D;

/** What the camera sees. */
export interface View {
    /** Size of the canvas, in pixels. */
    width: number;
    height: number;
    /** Pixels for one unit. */
    scale: number;
    /** Height of the bottom of the screen, and shift to the right. */
    y: number;
    x: number;
    /** Progress through the scenery: 0 the medina … 6 space. */
    scene: number;
    now: number;
    /** Reduced motion: the clouds stand still. */
    calm: boolean;
}

export const BOOK_HEIGHT = 28;

export interface Book {
    /** 0 for the first one, which was already there. */
    n: number;
    /** Middle and width of what is left of it. */
    x: number;
    width: number;
    /** Its width before the cut, and how much was cut off at the left. */
    fullWidth: number;
    cutLeft: number;
    cover: number;
    title: string;
    /** Lies with its pages to the front. */
    pages: boolean;
    /** Where its ribbon hangs (0 to 1), 0 when it has none. */
    ribbon: number;
    trim: number;
    /** The first book of a level is golden. */
    golden: boolean;
    landedAt: number;
}

interface Cover {
    cloth: string;
    trim: string;
    ink: string;
}

const COVERS: readonly Cover[] = [
    { cloth: '#2b4590', trim: '#f3d27a', ink: '#fff' },
    { cloth: '#cf352f', trim: '#ffe2b0', ink: '#fff' },
    { cloth: '#2f7f5e', trim: '#f5dfa0', ink: '#fff' },
    { cloth: '#e9b13a', trim: '#7a4b12', ink: '#3a2508' },
    { cloth: '#6d3f86', trim: '#f0c8e8', ink: '#fff' },
    { cloth: '#1f7f92', trim: '#d6f3f0', ink: '#fff' },
    { cloth: '#d0703d', trim: '#ffe9c9', ink: '#fff' },
    { cloth: '#f1e5cd', trim: '#b2452f', ink: '#2a2f55' },
    { cloth: '#4f93d1', trim: '#eaf6ff', ink: '#0f2340' },
    { cloth: '#30344a', trim: '#e9b13a', ink: '#fff' },
];
const GOLDEN: Cover = { cloth: '#f4bf3f', trim: '#fff3cf', ink: '#1d2a5c' };
/** Lines on the spine: distance from the edge, and thickness. */
const TRIMS = [
    [[13, 4]],
    [
        [11, 2.5],
        [17, 2.5],
    ],
    [
        [13, 6],
        [22, 1.5],
    ],
];

/** Sky from top to bottom (three colours), hills, walls, their shade, desk. */
const PALETTES = [
    ['#2f7fc6', '#9fd3ea', '#fde6bd', '#a3c6d6', '#dba86e', '#b9814f', '#a86f45'],
    ['#2c74c2', '#74b3e0', '#c5e6f7', '#8fbcd9', '#e2b47e', '#c08b59', '#a86f45'],
    ['#c2423c', '#ee8557', '#ffc67c', '#dd7560', '#8f3d42', '#6c2b36', '#7d4634'],
    ['#3a2c6e', '#8f4484', '#de6c8e', '#7c4b88', '#3f2d60', '#2b1e48', '#54354a'],
    ['#101b4f', '#25357c', '#4054a8', '#2c3b80', '#19234f', '#101838', '#38304a'],
    ['#080c2b', '#141c4c', '#26307a', '#1b2558', '#0f1536', '#0a0e27', '#2b2740'],
    ['#03040f', '#0a0f2e', '#171d4c', '#12183d', '#0b0e29', '#06081a', '#241f35'],
].map((colors) => colors.map((color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))));

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
export const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/** The same numbers each time from the same seed: only for the decor. */
function dice(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
}

const decor = dice(7);
const STARS = Array.from({ length: 110 }, () => ({
    x: decor(),
    y: decor(),
    size: 0.5 + decor() * 1.3,
    phase: decor() * 6,
}));
const CLOUDS = Array.from({ length: 15 }, (_, i) => ({
    x: (decor() - 0.5) * 640,
    y: 330 + i * 78 + decor() * 40,
    size: 0.7 + decor() * 0.8,
    alpha: 0.5 + decor() * 0.4,
}));

/** Rounded corners where the browser knows them (Safari 16), square ones before. */
export function roundedRect(c: Ctx, x: number, y: number, width: number, height: number, radius: number | number[]) {
    if (typeof c.roundRect === 'function') c.roundRect(x, y, width, height, radius);
    else c.rect(x, y, width, height);
}

function disc(c: Ctx, x: number, y: number, radius: number) {
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fill();
}

/** Makes the books of one game: never twice the same cover in a row, nor a title seen lately. */
export function bookMaker(seed: number, titles: readonly string[], levelTitle: (level: number) => string) {
    const lately: string[] = [];
    let lastCover = -1;
    return (n: number, x: number, width: number): Book => {
        const roll = dice(seed + n * 7919);
        const golden = n > 0 && n % 10 === 0;
        let cover = Math.floor(roll() * COVERS.length);
        if (cover === lastCover) cover = (cover + 3) % COVERS.length;
        lastCover = cover;
        const pages = !golden && roll() < 0.32;
        const ribbon = roll() < 0.4 ? 0.25 + roll() * 0.5 : 0;
        const fitting = titles.filter((title) => title.length * 7.4 < width - 62 && !lately.includes(title));
        const title = golden
            ? levelTitle(n / 10 + 1)
            : pages
              ? ''
              : (fitting[Math.floor(roll() * fitting.length)] ?? '');
        if (title) lately.push(title);
        if (lately.length > 6) lately.shift();
        const trim = Math.floor(roll() * TRIMS.length);
        return {
            n,
            x,
            width,
            fullWidth: width,
            cutLeft: 0,
            cover,
            title,
            pages,
            ribbon,
            trim,
            golden,
            landedAt: 0,
        };
    };
}

/** What is left of a book; the origin is its top left corner. */
export function drawBook(c: Ctx, book: Book, font: string) {
    const { cloth, trim, ink } = book.golden ? GOLDEN : COVERS[book.cover];
    const full = book.fullWidth;
    const left = book.cutLeft > 0.5 ? 0 : 4;
    const right = book.cutLeft + book.width < full - 0.5 ? 0 : 4;

    c.save();
    c.beginPath();
    roundedRect(c, 0, 0, book.width, BOOK_HEIGHT, [left, right, right, left]);
    c.clip();
    c.translate(-book.cutLeft, 0);
    c.fillStyle = cloth;
    c.fillRect(0, 0, full, BOOK_HEIGHT);
    if (book.pages) {
        c.fillStyle = '#f8f0df';
        c.fillRect(10, 4, full, BOOK_HEIGHT - 8);
        c.fillStyle = '#dccdaf';
        for (let y = 8; y < BOOK_HEIGHT - 5; y += 3) c.fillRect(10, y, full, 0.8);
        c.fillStyle = '#5a3d1e38';
        c.fillRect(10, 4, full, 2.5);
    } else {
        c.fillStyle = trim;
        for (const [from, size] of TRIMS[book.trim]) {
            c.fillRect(from, 0, size, BOOK_HEIGHT);
            c.fillRect(full - from - size, 0, size, BOOK_HEIGHT);
        }
        if (book.title && book.width > 54) {
            c.fillStyle = ink;
            c.font = `700 13px ${font}`;
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(book.title, full / 2, BOOK_HEIGHT / 2 + 0.5);
        }
    }
    c.fillStyle = '#ffffff40';
    c.fillRect(0, 0, full, 2);
    c.fillStyle = '#0a103030';
    c.fillRect(0, BOOK_HEIGHT - 4, full, 4);
    c.restore();

    const x = book.ribbon * full - book.cutLeft;
    if (book.pages && book.ribbon && x > 6 && x < book.width - 10) {
        c.fillStyle = '#e23b30';
        c.beginPath();
        c.moveTo(x, BOOK_HEIGHT - 6);
        c.lineTo(x + 7, BOOK_HEIGHT - 6);
        c.lineTo(x + 7, BOOK_HEIGHT + 13);
        c.lineTo(x + 3.5, BOOK_HEIGHT + 9);
        c.lineTo(x, BOOK_HEIGHT + 13);
        c.fill();
    }
}

/** The tower. A book that has just landed drops the last bit and squashes a little. */
export function drawTower(c: Ctx, view: View, books: readonly Book[], font: string) {
    const { width, height, scale, now } = view;
    for (const book of books) {
        const y = height - (book.n * BOOK_HEIGHT + BOOK_HEIGHT - view.y) * scale;
        if (y > height + 40 || y < -60) continue;
        const age = book.landedAt ? now - book.landedAt : Infinity;
        const above = age < 80 ? (1 - (age / 80) ** 2) * 16 : 0;
        const squash = age > 80 && age < 230 ? 1 - 0.13 * Math.sin((Math.PI * (age - 80)) / 150) : 1;
        c.save();
        c.translate(
            width / 2 + (book.x - book.width / 2 - view.x) * scale,
            y - above * scale + BOOK_HEIGHT * scale * (1 - squash),
        );
        c.scale(scale, scale * squash);
        drawBook(c, book, font);
        c.restore();
    }
}

function colorsAt(scene: number): string[] {
    const from = clamp(Math.floor(scene), 0, PALETTES.length - 2);
    const part = clamp(scene - from, 0, 1);
    return PALETTES[from].map((color, i) => {
        const next = PALETTES[from + 1][i];
        return `rgb(${color.map((value, j) => Math.round(mix(value, next[j], part))).join()})`;
    });
}

/** The sky, the medina of Sfax, the clouds, the desk. What is far moves less than the tower. */
export function drawScenery(c: Ctx, view: View) {
    const { width, height, scale, scene } = view;
    const [top, middle, bottom, hills, walls, shade, desk] = colorsAt(scene);
    const sky = c.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, top);
    sky.addColorStop(0.58, middle);
    sky.addColorStop(1, bottom);
    c.fillStyle = sky;
    c.fillRect(0, 0, width, height);

    const edge = Math.ceil((width / 2 / scale + Math.abs(view.x) + 80) / 60) * 60;
    const layer = (depth: number, draw: () => void) => {
        c.save();
        c.translate(width / 2 - view.x * depth * scale, height + view.y * depth * scale);
        c.scale(scale, scale);
        draw();
        c.restore();
    };

    drawStars(c, view, clamp((scene - 2.9) / 1.3, 0, 1));
    drawSun(c, view, clamp(3.1 - scene, 0, 1));
    drawMoon(c, view, clamp(scene - 3.4, 0, 1));
    layer(0.4, () => {
        drawHills(c, edge, hills);
        drawPlanet(c);
    });
    layer(0.62, () => drawMedina(c, edge, walls, shade));
    layer(0.8, () => {
        drawPalm(c, -196, 150, shade);
        drawPalm(c, 190, 128, shade);
    });
    const clouds = clamp(5 - scene, 0, 1);
    if (clouds > 0) {
        layer(0.85, () => {
            drawClouds(c, view, clouds * (scene > 2 ? 0.55 : 0.95));
            c.globalAlpha = clouds;
            drawBalloon(c);
            c.globalAlpha = 1;
        });
    }
    layer(1, () => drawDesk(c, edge, desk));
}

function drawStars(c: Ctx, view: View, alpha: number) {
    if (alpha <= 0) return;
    c.fillStyle = '#fff';
    for (const star of STARS) {
        c.globalAlpha = alpha * (0.45 + 0.4 * Math.sin(view.now / 700 + star.phase));
        const y = (star.y * 1.3 * view.height + view.y * 0.1 * view.scale) % (view.height * 1.05);
        disc(c, star.x * view.width, y, star.size);
    }
    c.globalAlpha = 1;
}

function drawSun(c: Ctx, { width, height, scale, scene }: View, alpha: number) {
    if (alpha <= 0) return;
    const x = width / 2 + 116 * scale;
    const y = height * 0.42 - clamp(1.3 - scene, -1.2, 1.3) * 70 * scale;
    c.globalAlpha = alpha * 0.28;
    c.fillStyle = '#fff2c8';
    disc(c, x, y, 54 * scale);
    c.globalAlpha = alpha;
    c.fillStyle = '#fff1bd';
    disc(c, x, y, 34 * scale);
    c.globalAlpha = 1;
}

function drawMoon(c: Ctx, { width, height, scale, scene }: View, alpha: number) {
    if (alpha <= 0) return;
    const x = width / 2 - 104 * scale;
    const y = height * 0.34 + (scene - 4) * 26 * scale;
    c.globalAlpha = alpha;
    c.fillStyle = '#f4efdc';
    disc(c, x, y, 36 * scale);
    c.fillStyle = '#d9d2b8';
    for (const [dx, dy, radius] of [
        [-10, -8, 8],
        [12, 6, 6],
        [-4, 15, 5],
        [14, -14, 4],
    ]) {
        disc(c, x + dx * scale, y + dy * scale, radius * scale);
    }
    c.globalAlpha = 1;
}

function drawHills(c: Ctx, edge: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-edge, 60);
    for (let x = -edge; x <= edge; x += 60) c.lineTo(x, -46 - Math.abs((x / 60) % 5) * 9);
    c.lineTo(edge, 60);
    c.fill();
}

/** Far above the tower, for the last levels. */
function drawPlanet(c: Ctx) {
    c.save();
    c.translate(96, -1190);
    c.rotate(-0.35);
    c.fillStyle = '#e58a4c';
    disc(c, 0, 0, 38);
    c.fillStyle = '#c96a35';
    c.fillRect(-36, -8, 72, 7);
    c.fillRect(-34, 10, 68, 5);
    c.strokeStyle = '#f5d9a0';
    c.lineWidth = 7;
    c.beginPath();
    c.ellipse(0, 2, 66, 14, 0, 0, Math.PI);
    c.stroke();
    c.restore();
}

/** The rounded teeth on top of the walls. */
function drawTeeth(c: Ctx, from: number, to: number, y: number) {
    c.beginPath();
    for (let x = from; x < to - 9; x += 16) {
        c.moveTo(x, y);
        c.lineTo(x, y - 8);
        c.quadraticCurveTo(x + 0.5, y - 13, x + 5, y - 16);
        c.quadraticCurveTo(x + 9.5, y - 13, x + 10, y - 8);
        c.lineTo(x + 10, y);
    }
    c.fill();
}

function drawArch(c: Ctx, x: number, width: number, height: number) {
    c.beginPath();
    roundedRect(c, x, -height, width, height + 40, [width / 2, width / 2, 0, 0]);
    c.fill();
}

/** The minaret of the great mosque, the ramparts and Bab Diwan. */
function drawMedina(c: Ctx, edge: number, walls: string, shade: string) {
    c.fillStyle = shade;
    c.fillRect(-edge, -62, edge * 2, 300);

    c.fillStyle = walls;
    c.fillRect(92, -176, 40, 180);
    c.fillRect(99, -204, 26, 30);
    c.fillRect(105, -222, 14, 20);
    c.beginPath();
    c.arc(112, -222, 8, Math.PI, 0);
    c.fill();
    c.fillRect(111, -242, 2, 14);
    drawTeeth(c, 92, 136, -175);
    c.fillStyle = shade;
    for (const y of [-156, -122, -88]) {
        c.beginPath();
        roundedRect(c, 107, y, 10, 18, [5, 5, 0, 0]);
        c.fill();
    }

    c.fillStyle = walls;
    c.fillRect(-edge, -70, edge * 2, 300);
    drawTeeth(c, -edge, edge, -69);
    for (const x of [-560, -330, -52, 170, 400, 640]) {
        c.fillRect(x, -104, 50, 120);
        drawTeeth(c, x + 1, x + 52, -103);
    }
    c.fillRect(-166, -98, 92, 110);
    drawTeeth(c, -165, -72, -97);
    c.fillStyle = shade;
    drawArch(c, -157, 20, 44);
    drawArch(c, -134, 28, 62);
    drawArch(c, -103, 20, 44);
}

function drawPalm(c: Ctx, x: number, height: number, color: string) {
    const top = 40 - height;
    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, 40);
    c.quadraticCurveTo(x + 9, 40 - height / 2, x + 4, top);
    c.stroke();
    for (let i = 0; i < 9; i++) {
        const angle = -Math.PI * (0.02 + i * 0.12);
        const dx = Math.cos(angle) * 44;
        const dy = Math.sin(angle) * 24;
        c.beginPath();
        c.moveTo(x + 4, top);
        c.quadraticCurveTo(x + 4 + dx * 0.6, top + dy - 13, x + 4 + dx, top + dy + 13);
        c.quadraticCurveTo(x + 4 + dx * 0.5, top + dy * 0.7 - 1, x + 4, top);
        c.fill();
    }
}

function drawClouds(c: Ctx, { now, calm }: View, alpha: number) {
    c.fillStyle = '#fff';
    for (const { x: home, y, size, alpha: own } of CLOUDS) {
        const x = home + (calm ? 0 : Math.sin(now / 9000 + y) * 22);
        c.globalAlpha = own * alpha;
        c.beginPath();
        c.arc(x - 26 * size, -y, 17 * size, 0, 7);
        c.arc(x, -y - 11 * size, 24 * size, 0, 7);
        c.arc(x + 28 * size, -y, 18 * size, 0, 7);
        roundedRect(c, x - 44 * size, -y, 90 * size, 18 * size, 9 * size);
        c.fill();
    }
    c.globalAlpha = 1;
}

function drawBalloon(c: Ctx) {
    c.save();
    c.translate(-126, -770);
    c.fillStyle = '#e23b30';
    c.beginPath();
    c.arc(0, 0, 34, Math.PI * 0.86, Math.PI * 0.14);
    c.lineTo(9, 44);
    c.lineTo(-9, 44);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(0, 2, 11, 33, 0, 0, 7);
    c.fill();
    c.fillStyle = '#7a4b2a';
    c.fillRect(-8, 52, 16, 12);
    c.strokeStyle = '#7a4b2a';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-8, 44);
    c.lineTo(-7, 53);
    c.moveTo(8, 44);
    c.lineTo(7, 53);
    c.stroke();
    c.restore();
}

/** The desk the tower stands on, with a cup and a pot of pencils. */
function drawDesk(c: Ctx, edge: number, color: string) {
    c.fillStyle = color;
    c.fillRect(-edge, 0, edge * 2, 900);
    c.fillStyle = '#ffffff2e';
    c.fillRect(-edge, 0, edge * 2, 4);
    c.fillStyle = '#0a103033';
    c.fillRect(-edge, 22, edge * 2, 900);

    c.fillStyle = '#f6f1e6';
    c.beginPath();
    roundedRect(c, -160, -34, 32, 34, [3, 3, 9, 9]);
    c.fill();
    c.strokeStyle = '#f6f1e6';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(-128, -19, 9, -1.4, 1.4);
    c.stroke();
    c.fillStyle = '#e23b30';
    c.fillRect(-160, -20, 32, 6);

    for (const [x, angle, pencil] of [
        [136, -0.18, '#e9b13a'],
        [144, 0.02, '#e23b30'],
        [151, 0.2, '#4f93d1'],
    ] as const) {
        c.save();
        c.translate(x, -26);
        c.rotate(angle);
        c.fillStyle = pencil;
        c.fillRect(-3, -32, 6, 34);
        c.fillStyle = '#f3dcb6';
        c.beginPath();
        c.moveTo(-3, -32);
        c.lineTo(3, -32);
        c.lineTo(0, -41);
        c.fill();
        c.restore();
    }
    c.fillStyle = '#22336f';
    c.beginPath();
    roundedRect(c, 130, -32, 28, 32, 4);
    c.fill();
}

/** The still picture on the card of the game. */
export function drawTowerPoster(canvas: HTMLCanvasElement, titles: readonly string[], font: string) {
    const { width, height } = canvas.getBoundingClientRect();
    const c = canvas.getContext('2d');
    if (!c || !width) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    c.setTransform(density, 0, 0, density, 0, 0);

    const scale = Math.min(width / 330, height / 262);
    const view: View = {
        width,
        height,
        scale,
        y: -34,
        x: 0,
        scene: 1.95,
        now: 0,
        calm: true,
    };
    drawScenery(c, view);

    const makeBook = bookMaker(13, titles, () => '');
    const books: Book[] = [];
    let x = 0;
    let size = 190;
    for (const [shift, cut] of [
        [5, 8],
        [-7, 10],
        [4, 6],
        [-3, 8],
        [0, 0],
    ]) {
        books.push({ ...makeBook(books.length + 1, x, size), n: books.length });
        x += shift;
        size -= cut;
    }
    drawTower(c, view, books, font);
    c.save();
    c.translate(width / 2 + (34 - size / 2) * scale, height - (6 * BOOK_HEIGHT + 56) * scale);
    c.scale(scale, scale);
    drawBook(c, makeBook(9, 0, size), font);
    c.restore();
}
