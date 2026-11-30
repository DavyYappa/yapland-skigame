/*
 * The slope: world, physics and drawing of the ski game, after Jeroen's Zomerski Hallenberg.
 * No DOM and no storage here: game.js owns the page, the HUD and the scores.
 *
 * World units: x across the piste (0 = middle), y downhill. The screen follows the skier.
 */

const PISTE_HALF = 430; // half the piste width
const FOREST = PISTE_HALF + 158; // behind this the forest starts, out of reach
// Screen position of the skier, 0 = top. High up for a long view ahead; when the yeti closes in
// the camera slides down so you see him coming (zoomed in, there is little room behind the skier).
const HORIZON = 0.24;
const HORIZON_YETI = 0.44;
// World units across the screen: lower = more zoomed in. The piste is 2 × PISTE_HALF wide.
const VIEW_WIDE = 720;
const VIEW_NARROW = 440; // phones and small iframes
const MAX_DIR = 1.3; // sharpest heading, in radians from the fall line

const START_TIME = 45; // seconds on the clock at the start
const TIME_GATE = 1.5;
const TIME_TOKEN = 3;
const TIME_CRASH = -4;
const SALTO_POINTS = 400;
const SALTO_SPEED = (Math.PI * 2) / 0.55; // one salto takes 0.55 s; a big jump gives ~0.9 s of air
const BANNER_Y = 380; // the start arch, just below where every run begins
const YETI_AFTER = 11000; // distance after which the yeti comes
const STEEPNESS = 330; // lower = slower game
const STEEPNESS_EXTRA = 180; // how much steeper it gets further down

// Who stands on the piste. `often` puts them in the pot that many times, `talking` shows their quote all the time,
// `elf` swaps the Santa hat for an elf hat and `tipsy` makes them zigzag.
const BYSTANDERS = [
    { name: 'De kerstman', quote: 'Ho ho… hó, voorrang!' },
    { name: 'Een elf', quote: 'Hik. Waar is de après-ski?', elf: true, tipsy: true, often: 2 },
    { name: 'De kerstvrouw', quote: 'Heb jij de cadeautjes ingepakt?' },
    { name: 'Een engeltje', quote: 'Zachtjes, het is een stille nacht!' },
    { name: 'Een kerstzanger', quote: 'Jingle bells, jingle… aaah!' },
    { name: 'Een kerstelf', quote: 'Ik moest nog 300 pakjes doen.', elf: true },
];
const BYSTANDER_POT = BYSTANDERS.flatMap((b) => Array(b.often ?? 1).fill(b));

// Yapland colors and snow; the client's colors come in through createSlope
const C = {
    snow: '#F4F8FB',
    band1: '#EEF4F8',
    band2: '#F8FBFD',
    ice: '#DCE8F0',
    powder: '#E6EEF4',
    deep: '#DCE5EC',
    forest: '#CFDCE5',
    spray: '#C3D3DF',
    shadow: 'rgba(40,70,100,.18)',
    ink: '#111111',
    mid: '#5F5F5F',
    red: '#A3262A',
    blue: '#1D408E',
    peach: '#F6BA93',
    santa: '#C8202F',
    gold: '#E8B931',
    elf: '#2E8B57',
    pink: '#F4A6C0',
    antler: '#8A5A33',
    tree: '#2F6444',
    treeLight: '#3D7D54',
    treeDim: '#466F58',
};

// What the bobblehead skiers shout when you hit them
const SKIER_QUOTES = ['Hé, voorrang!', 'Oei, sorry!', 'Kijk uit waar je skiet!', 'Mijn bobbel!', 'Safety first, hé!'];

// a color made darker (f < 1) or lighter (f > 1), for rims and visors
function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
    return 'rgb(' + c(n >> 16) + ',' + c((n >> 8) & 255) + ',' + c(n & 255) + ')';
}

/**
 * One bobblehead skier built from a look (see App\Entity\Skier::OPTIONS), feet at (X, Y),
 * k pixels per unit, t in ms for the wobble. Exported so the character creator shows
 * exactly what skis on the piste. Unknown values just draw nothing extra.
 */
export function drawSkier(ctx, look, X, Y, k, t) {
    const oval = (x, y, rx, ry, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, 7);
        ctx.fill();
    };
    const cap = (y, r, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, y, r, Math.PI, 0);
        ctx.fill();
    };
    const hair = look.hair || '#2B2118';
    const hat = look.hatColor || '#C8202F';
    const style = look.style;

    ctx.save();
    ctx.translate(X, Y);
    ctx.scale(k, k);
    ctx.lineCap = 'round';
    // skis, poles, legs, jacket, arms
    ctx.fillStyle = '#232323';
    ctx.fillRect(-14, -2, 28, 3);
    ctx.strokeStyle = '#4A4A4A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9, -15);
    ctx.lineTo(-14, 1);
    ctx.moveTo(9, -15);
    ctx.lineTo(14, 1);
    ctx.stroke();
    ctx.fillStyle = look.pants || '#2B2B2B';
    ctx.fillRect(-5, -10, 4, 9);
    ctx.fillRect(1, -10, 4, 9);
    ctx.fillStyle = look.jacket || '#4A7BD0';
    ctx.beginPath();
    ctx.roundRect(-8, -22, 16, 14, 5);
    ctx.fill();
    ctx.strokeStyle = look.jacket || '#4A7BD0';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-7, -19);
    ctx.lineTo(-10, -14);
    ctx.moveTo(7, -19);
    ctx.lineTo(10, -14);
    ctx.stroke();

    // the bobble: a big head swaying on its spring
    ctx.translate(0, -22);
    ctx.rotate(Math.sin(t / 220) * 0.18);
    ctx.fillStyle = '#9AA0A0';
    ctx.fillRect(-1, -3, 2, 3);
    // hair behind the head
    if (style === 'lang') oval(0, -6, 14, 12.5, hair);
    if (style === 'staart') {
        ctx.save();
        ctx.translate(11, -14);
        ctx.rotate(0.6 + Math.sin(t / 160) * 0.35);
        oval(0, 6, 4.4, 8.5, hair);
        ctx.restore();
    }
    if (style === 'knot' && look.hat !== 'muts' && look.hat !== 'kerstmuts' && look.hat !== 'helm') oval(0, -25, 5, 4.6, hair);

    // face
    oval(0, -12, 11, 11.5, look.skin || '#EBC3A3');
    oval(-4, -12, 1.3, 1.6, '#111111');
    oval(4, -12, 1.3, 1.6, '#111111');
    oval(-6.5, -8.5, 2, 1.3, 'rgba(232,120,120,.45)');
    oval(6.5, -8.5, 2, 1.3, 'rgba(232,120,120,.45)');
    if (look.beard === 'kort') oval(0, -5, 9.5, 6.5, hair);
    if (look.beard === 'vol') oval(0, -4, 11, 8.5, hair);
    const bearded = look.beard === 'kort' || look.beard === 'vol';
    ctx.strokeStyle = bearded ? '#F2E3D5' : '#111111';
    ctx.lineWidth = 1;
    if (look.mouth === 'oh') {
        oval(0, -7.5, 1.8, 2.2, bearded ? '#F2E3D5' : '#7A2E2E');
    } else {
        ctx.beginPath();
        ctx.arc(0, -8.5, look.mouth === 'grijns' ? 4 : 3, 0.15 * Math.PI, 0.85 * Math.PI);
        if (look.mouth === 'grijns') {
            ctx.closePath();
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
        }
        ctx.stroke();
    }
    if (look.beard === 'snor') oval(0, -8.6, 4.2, 1.5, hair);

    // hair on top
    if (style === 'kort' || style === 'lang' || style === 'staart' || style === 'knot') {
        cap(-14, 11.2, hair);
        ctx.fillRect(-11.2, -15, 4, 5);
        ctx.fillRect(7.2, -15, 4, 5);
    }
    const covered = ['muts', 'kerstmuts', 'helm', 'pet'].includes(look.hat);
    if (style === 'krullen' && covered) {
        // under a hat only the curls at the sides show, below the rim
        for (const side of [-1, 1]) {
            oval(side * 10.5, -11.5, 4.2, 4.2, hair);
            oval(side * 9.5, -6.5, 3.6, 3.6, hair);
        }
    } else if (style === 'krullen') {
        for (let i = 0; i <= 8; i++) {
            const a = Math.PI + (i / 8) * Math.PI;
            oval(Math.cos(a) * 10.5, -13 + Math.sin(a) * 10.5, 4.2, 4.2, hair);
        }
    }

    switch (look.hat) {
        case 'muts':
            cap(-16, 11.6, hat);
            ctx.fillStyle = shade(hat, 0.8);
            ctx.fillRect(-11.8, -17, 23.6, 3.5);
            oval(0, -28, 3.5, 3.5, shade(hat, 0.8));
            break;
        case 'kerstmuts':
            ctx.fillStyle = hat;
            ctx.beginPath();
            ctx.moveTo(-11, -16);
            ctx.quadraticCurveTo(-2, -36, 13, -27);
            ctx.lineTo(11, -16);
            ctx.closePath();
            ctx.fill();
            oval(0, -16, 12, 3, '#FFFFFF');
            oval(13, -27, 3.2, 3.2, '#FFFFFF');
            break;
        case 'helm':
            cap(-12, 12, hat);
            ctx.fillStyle = hat;
            ctx.fillRect(-12, -15.5, 24, 4);
            oval(-4, -21, 3, 1.5, 'rgba(255,255,255,.35)');
            break;
        case 'pet':
            cap(-15, 11.4, hat);
            oval(0, -14.5, 9, 2.6, shade(hat, 0.75));
            break;
        case 'oorwarmers':
            ctx.strokeStyle = hat;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, -13, 12, Math.PI, 0);
            ctx.stroke();
            oval(-11.5, -11, 3.6, 3.6, hat);
            oval(11.5, -11, 3.6, 3.6, hat);
            break;
    }

    if (look.glasses === 'rond') {
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1.1;
        for (const x of [-4, 4]) {
            ctx.beginPath();
            ctx.arc(x, -12, 3, 0, 7);
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(-1, -12);
        ctx.lineTo(1, -12);
        ctx.stroke();
    }
    if (look.glasses === 'skibril') {
        ctx.fillStyle = '#2B2B2B';
        ctx.fillRect(-11.5, -14, 23, 3.5);
        oval(0, -12.3, 8, 3.2, '#E8B931');
        oval(-2.5, -13, 2.2, 1, 'rgba(255,255,255,.7)');
    }
    ctx.restore();
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
// Stable noise per grid cell, so the scenery does not flicker
function hash2(x, y) {
    let h = (x | 0) * 374761393 + (y | 0) * 668265263;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const formatPoints = (n) => Math.round(n).toLocaleString('nl-BE');

function difficulty(y) {
    return clamp(y / 20000, 0, 1);
}
function slopeAt(y) {
    return STEEPNESS + STEEPNESS_EXTRA * difficulty(y);
}
// typical downhill speed of someone making neat turns
function speedAt(y) {
    return (slopeAt(y) / 0.92) * 0.8;
}

let audio = null;
function beep(freq, dur = 0.1, type = 'triangle', vol = 0.05) {
    try {
        audio ??= new AudioContext();
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.value = vol;
        o.connect(g);
        g.connect(audio.destination);
        o.start();
        g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
        o.stop(audio.currentTime + dur + 0.02);
    } catch {
        // no sound is fine
    }
}

/**
 * @param {{colors: {primary: string, secondary: string, accent: string}, font: string, skiers?: object[], art?: Record<string, string>}} options
 *   art: URLs of the designer's SVGs (ski, tuck, jump, yeti). Until one has loaded, or if it fails, the drawn version shows.
 */
export function createSlope({ colors, font, skiers = [], art = {} }) {
    let ctx = null;
    let W = 0;
    let H = 0;
    let S = 1; // pixels per world unit
    let viewW = 900;
    let camX = 0;
    let horizon = HORIZON;
    let vignette = null;

    const P = {};

    // The designer's skier wears Yappa blue (#1E408B); it becomes the client's primary color
    const sprites = {};
    for (const [key, url] of Object.entries(art)) {
        fetch(url)
            .then((r) => (r.ok ? r.text() : Promise.reject()))
            .then((svg) => {
                const img = new Image();
                img.onload = () => (sprites[key] = img);
                img.src = URL.createObjectURL(new Blob([svg.replace(/#1e408b/gi, colors.primary)], { type: 'image/svg+xml' }));
            })
            .catch(() => {});
    }
    let yeti = null;
    let objs = [];
    let pops = [];
    let parts = [];
    let time = 0;
    let score = 0;
    let combo = 1;
    let streak = 0;
    let prevY = 0;
    let shake = 0;
    let tucking = false;
    let next = {};
    let gateX = 0;
    let gateSide = 1;

    function resetWorld() {
        objs = [];
        pops = [];
        parts = [];
        next = { gate: 760, jump: 1500, token: 1200, obstacle: 620, mogul: 2200, hut: 2600 };
        objs.push({ t: 'banner', x: 0, y: BANNER_Y });
        gateX = 0;
        gateSide = 1;
    }

    function corridorBlocked(x, y, pad) {
        for (let i = objs.length - 1; i >= 0; i--) {
            const o = objs[i];
            if (o.y < y - 300) break;
            if (Math.abs(o.y - y) < 170) {
                if ((o.t === 'gate' || o.t === 'jump') && Math.abs(x - o.x) < o.w / 2 + pad) return true;
                if (o.t === 'token' && Math.abs(x - o.x) < 70) return true;
                if (Math.abs(o.y - y) < 70 && Math.abs(x - o.x) < 70) return true;
            }
        }
        return false;
    }

    function generate(upto) {
        while (next.gate < upto) {
            const d = difficulty(next.gate);
            const w = rnd(210, 250) - 90 * d;
            const spd = speedAt(next.gate);
            const gap = spd * (1.3 - 0.42 * d); // a constant reaction time instead of a fixed distance
            gateSide = -gateSide;
            // how far sideways you can get in that time (most at a ~45° heading)
            const reach = (slopeAt(next.gate) / (2 * 0.92)) * (gap / spd) * 0.8;
            const span = Math.min(reach, 120 + 200 * d);
            gateX = clamp(gateX + gateSide * rnd(span * 0.4, span), -(PISTE_HALF - w / 2 - 40), PISTE_HALF - w / 2 - 40);
            objs.push({ t: 'gate', x: gateX, y: next.gate, w, first: objs.length % 2 === 0, done: false });
            next.gate += gap + rnd(-20, 50);
        }
        while (next.jump < upto) {
            const d = difficulty(next.jump);
            const x = rnd(-(PISTE_HALF - 140), PISTE_HALF - 140);
            if (!corridorBlocked(x, next.jump, 60)) objs.push({ t: 'jump', x, y: next.jump, w: rnd(150, 210), done: false });
            next.jump += speedAt(next.jump) * (5.4 - 2.1 * d) + rnd(-150, 350);
        }
        while (next.token < upto) {
            const x = rnd(-(PISTE_HALF - 90), PISTE_HALF - 90);
            if (!corridorBlocked(x, next.token, 50)) objs.push({ t: 'token', x, y: next.token, r: 20, done: false });
            next.token += speedAt(next.token) * 3.6 + rnd(-200, 500);
        }
        while (next.obstacle < upto) {
            const d = difficulty(next.obstacle);
            const n = Math.random() < 0.35 + 0.5 * d ? 2 : 1;
            for (let k = 0; k < n; k++) {
                const x = rnd(-(PISTE_HALF - 40), PISTE_HALF - 40);
                const y = next.obstacle + rnd(-50, 50);
                if (corridorBlocked(x, y, 55)) continue;
                const r = Math.random();
                if (r < 0.22) objs.push({ t: 'tree', x, y, r: 21, s: rnd(0.85, 1.25) });
                else if (r < 0.4) objs.push({ t: 'rock', x, y, r: 19, s: rnd(0.8, 1.3) });
                else if (r < 0.56) objs.push({ t: 'snowman', x, y, r: 22, s: rnd(0.9, 1.15) });
                else if (r < 0.62) objs.push({ t: 'cow', x, y, r: 25, vx: rnd(-24, 24), vy: rnd(-10, 10), ph: rnd(0, 6) });
                else if (r < 0.68) objs.push({ t: 'reindeer', x, y, r: 22, vx: rnd(-40, 40), vy: rnd(-10, 20), ph: rnd(0, 6) });
                else if (r < 0.74) objs.push({ t: 'sled', x, y, r: 17, vx: rnd(-45, 45), vy: rnd(110, 190), ph: rnd(0, 6) });
                else if (r < 0.88 && skiers.length) {
                    const look = pick(skiers);
                    objs.push({ t: 'skier', x, y, r: 16, look, name: look.name, quote: pick(SKIER_QUOTES), vx: pick([-1, 1]) * rnd(50, 110), vy: rnd(60, 140), ph: rnd(0, 6000) });
                } else {
                    const b = pick(BYSTANDER_POT);
                    objs.push({ t: 'bystander', x, y, r: 17, ...b, talking: !!b.talking, vx: b.tipsy ? rnd(-60, 60) : rnd(-16, 16), ph: rnd(0, 6) });
                }
            }
            next.obstacle += speedAt(next.obstacle) * (0.9 - 0.3 * d) + rnd(-40, 70);
        }
        // the Yaprès-ski hut, at the edge of the piste
        while (next.hut < upto) {
            const side = pick([-1, 1]);
            objs.push({ t: 'hut', x: side * (PISTE_HALF + 70), y: next.hut, r: 48, side, name: 'De Yaprès-ski', quote: 'Proost! Nog één glühwein?' });
            next.hut += rnd(5500, 7500);
        }
        while (next.mogul < upto) {
            const d = difficulty(next.mogul);
            const cx = rnd(-(PISTE_HALF - 160), PISTE_HALF - 160);
            const n = 5 + ((Math.random() * 5) | 0);
            for (let k = 0; k < n; k++) {
                const mx = cx + rnd(-150, 150);
                const my = next.mogul + k * rnd(55, 85);
                if (!corridorBlocked(mx, my, 30)) objs.push({ t: 'mogul', x: mx, y: my, w: rnd(46, 74), done: false });
            }
            next.mogul += speedAt(next.mogul) * (6 - 2.2 * d) + rnd(-200, 400);
        }
        objs.sort((a, b) => a.y - b.y);
    }

    function pop(x, y, text, color = C.ink, big = false) {
        pops.push({ x, y, text, c: color, life: 1, big });
    }
    function spray(x, y, n, color = C.spray, spread = 60) {
        for (let i = 0; i < n; i++) {
            parts.push({ x, y, vx: rnd(-spread, spread), vy: rnd(-140, -20), r: rnd(3, 8), life: rnd(0.35, 0.8), c: color });
        }
    }

    function start() {
        Object.assign(P, { x: 0, y: 0, dir: 0, v: 120, vy: 120, z: 0, vz: 0, rot: 0, lean: 0, crash: 0, air: 0, spin: 0, inv: 0, jumped: false, flip: 0, flipTarget: 0 });
        yeti = null;
        horizon = HORIZON;
        time = START_TIME;
        score = 0;
        combo = 1;
        streak = 0;
        prevY = 0;
        shake = 0;
        resetWorld();
        generate(3000);
    }

    /**
     * One step of a run. Returns why the run ended ('time' or 'yeti'), or null while it goes on.
     * @param {{steer: number, tuck: boolean, brake: boolean, pointerX: ?number}} input
     */
    function update(dt, input) {
        const off = Math.abs(P.x) > PISTE_HALF;
        const airborne = P.z > 0;
        const d = difficulty(P.y);
        let steer = input.steer;
        const tapped = input.tuck && !tucking;
        tucking = input.tuck;

        // heading: you turn your skis (SkiFree style). Across = slow, fall line = fast.
        const turnRate = 1.5 * (airborne ? 0.5 : 1) * (tucking ? 0.7 : 1) * (P.crash > 0 ? 0.45 : 1);
        if (input.pointerX !== null) {
            // touch: the skis turn towards the thumb
            const target = clamp((camX + (input.pointerX - W / 2) / S - P.x) / 200, -1, 1) * MAX_DIR;
            P.dir += clamp(target - P.dir, -turnRate * dt, turnRate * dt);
            steer = clamp((target - P.dir) * 4, -1, 1);
        } else {
            P.dir += steer * turnRate * dt;
            if (!steer) P.dir -= clamp(P.dir, -0.14 * dt, 0.14 * dt); // drift back to the fall line, slowly
        }
        P.dir = clamp(P.dir, -MAX_DIR, MAX_DIR);

        // speed comes from gravity against friction, not from a fixed value
        let K = 0.92;
        if (tucking && !airborne) K = 0.63;
        if (input.brake && !airborne) K = 2.3; // snowplough
        if (off) K += 1.1; // deep snow next to the piste
        if (P.crash > 0) K = 4.5;
        if (airborne) K = 0.25;
        P.v = Math.max(0, P.v + (slopeAt(P.y) * Math.cos(P.dir) - K * P.v) * dt);
        P.vy = P.v * Math.cos(P.dir);
        P.lean += (clamp(P.dir / MAX_DIR, -1, 1) - P.lean) * Math.min(1, dt * 9);

        prevY = P.y;
        P.y += P.vy * dt;
        P.x = clamp(P.x + P.v * Math.sin(P.dir) * dt, -PISTE_HALF - 150, PISTE_HALF + 150);
        if (Math.abs(P.x) >= PISTE_HALF + 149) P.dir *= -0.5;

        if (airborne) {
            P.air += dt;
            P.z += P.vz * dt;
            P.vz -= 1150 * dt;
            P.rot += steer * 5.2 * dt;
            P.spin += Math.abs(steer * 5.2 * dt);
            // off a jump, every tap of tuck is one more salto; holding it does nothing
            if (P.jumped && tapped) P.flipTarget += Math.PI * 2;
            P.flip = Math.min(P.flipTarget, P.flip + SALTO_SPEED * dt);
            if (P.z <= 0) land();
        } else {
            P.rot -= P.rot * Math.min(1, dt * 10);
        }

        if (P.crash > 0) P.crash -= dt;
        if (P.inv > 0) P.inv -= dt;

        time -= dt;
        score += P.vy * dt * 0.09 * (tucking ? 1.35 : 1);
        if (time <= 0) {
            time = 0;
            return 'time';
        }

        if (!airborne && P.crash <= 0 && Math.random() < 0.85) {
            spray(P.x - P.lean * 14 + rnd(-7, 7), P.y - 16, 1, off ? C.deep : C.spray, 40 + P.vy * 0.06);
        }

        // the yeti: it's coming, just like in the old days
        if (!yeti && P.y > YETI_AFTER) {
            yeti = { x: P.x, y: P.y - 900 };
            pop(P.x, P.y - 120, 'er komt iets achter je aan…', C.red, true);
            beep(90, 0.5, 'sawtooth', 0.05);
        }
        if (yeti) {
            yeti.y += (275 + 235 * d + Math.min(140, (P.y - YETI_AFTER) * 0.006)) * dt;
            yeti.x += clamp(P.x - yeti.x, -260 * dt, 260 * dt);
            if (yeti.y > P.y - 20 && Math.abs(yeti.x - P.x) < 46 && P.z <= 60) return 'yeti';
        }

        generate(P.y + (H * (1 - horizon)) / S + 900);
        for (let i = objs.length - 1; i >= 0; i--) {
            const o = objs[i];
            if (o.y < P.y - 400 / S - 200) {
                objs.splice(i, 1);
                continue;
            }
            if (o.y > P.y + 2600) continue;
            meet(o, dt);
        }

        for (let i = pops.length - 1; i >= 0; i--) {
            const p = pops[i];
            p.life -= dt * 0.85;
            p.y -= dt * 30;
            if (p.life <= 0) pops.splice(i, 1);
        }
        moveParticles(dt);
        if (shake > 0) shake = Math.max(0, shake - dt * 30);
        camX += (P.x * 0.78 - camX) * Math.min(1, dt * 6); // keep the skier in view
        const yetiNear = yeti && P.y - yeti.y < 700;
        horizon += ((yetiNear ? HORIZON_YETI : HORIZON) - horizon) * Math.min(1, dt * 1.5);

        return null;
    }

    function land() {
        P.z = 0;
        P.vz = 0;
        const saltos = Math.round(P.flip / (Math.PI * 2));
        const unfinished = P.flipTarget - P.flip > Math.PI * 0.3;
        P.flip = 0;
        P.flipTarget = 0;
        P.jumped = false;
        if (unfinished) {
            P.air = 0;
            P.spin = 0;
            P.rot = 0;
            pop(P.x, P.y - 40, 'Op je kop!', C.red, true);
            crash({});
            return;
        }
        const halves = Math.floor(P.spin / Math.PI);
        const pts = Math.round(P.air * 300 + halves * 280 + saltos * SALTO_POINTS);
        score += pts;
        let label = Math.round(P.air * 10) / 10 + 's lucht';
        if (halves > 0) label += ' · ' + halves * 180 + '°';
        if (saltos > 0) label += ' · ' + (saltos > 1 ? saltos + '× ' : '') + 'salto';
        pop(P.x, P.y, '+' + formatPoints(pts) + '  ' + label, C.blue, true);
        spray(P.x, P.y, 14, C.spray, 130);
        shake = Math.min(9, 3 + P.air * 4);
        P.air = 0;
        P.spin = 0;
        P.rot = 0;
        beep(330, 0.09, 'square', 0.035);
    }

    // what happens when the skier meets object o
    function meet(o, dt) {
        if (o.vy) o.y += o.vy * dt;
        if (o.vx) {
            if (o.tipsy && Math.random() < dt * 1.5) o.vx *= -1; // the elf has had a few
            o.x += o.vx * dt;
            if (Math.abs(o.x) > PISTE_HALF - 20) o.vx *= -1;
        }

        if (o.t === 'gate' && !o.done && prevY < o.y && P.y >= o.y) {
            o.done = true;
            if (Math.abs(P.x - o.x) < o.w / 2 - 8) {
                streak++;
                combo = Math.min(9, 1 + Math.floor(streak / 3));
                const pts = 110 * combo;
                score += pts;
                time += TIME_GATE;
                pop(o.x, o.y, '+' + pts + (combo > 1 ? ' ×' + combo : ''), C.red);
                beep(660 + combo * 40, 0.06, 'triangle', 0.03);
            } else {
                combo = 1;
                streak = 0;
                pop(o.x, o.y, 'gemist', C.mid);
                beep(180, 0.08, 'sine', 0.02);
            }
        }
        if (o.t === 'jump' && !o.done && P.z <= 0 && prevY < o.y + 55 && P.y >= o.y + 55 && Math.abs(P.x - o.x) < o.w / 2) {
            o.done = true;
            P.vz = 300 + P.vy * 0.58;
            P.jumped = true;
            P.z = 1;
            P.air = 0;
            P.spin = 0;
            spray(P.x, P.y, 12, C.spray, 110);
            beep(520, 0.1, 'triangle', 0.035);
        }
        // a mogul bumps you up a little, it never crashes you
        if (o.t === 'mogul' && !o.done && P.z <= 0 && prevY < o.y && P.y >= o.y && Math.abs(P.x - o.x) < o.w / 2) {
            o.done = true;
            if (P.vy > 200) {
                P.vz = 90 + P.vy * 0.1;
                P.z = 1;
                P.air = 0;
                P.spin = 0;
                score += 15;
            }
            spray(P.x, P.y, 3, C.spray, 60);
        }
        if (o.t === 'token' && !o.done && Math.abs(o.y - P.y) < 34 && Math.abs(o.x - P.x) < 38) {
            o.done = true;
            time += TIME_TOKEN;
            score += 250;
            pop(o.x, o.y, '+' + TIME_TOKEN + 's  +250', C.red, true);
            beep(880, 0.12, 'triangle', 0.04);
        }
        // in the air you hit nothing
        if (P.z <= 0 && P.crash <= 0 && P.inv <= 0 && o.r && o.t !== 'token') {
            const dx = o.x - P.x;
            const dy = o.y - P.y;
            if (dx * dx + dy * dy < (o.r + 14) * (o.r + 14)) crash(o);
        }
    }

    function crash(o) {
        P.crash = 0.95;
        P.inv = 1.5;
        combo = 1;
        streak = 0;
        time += TIME_CRASH;
        P.dir *= -0.3;
        P.v *= 0.25;
        if (o.quote && !o.talking) {
            pop(P.x, P.y - 30, (o.name ? o.name + ': ' : '') + '“' + o.quote + '”', C.red, true);
            pop(P.x, P.y - 6, TIME_CRASH + 's', C.red);
        } else {
            pop(P.x, P.y - 16, TIME_CRASH + 's', C.red, true);
        }
        spray(P.x, P.y, 22, C.spray, 150);
        shake = 12;
        beep(120, 0.22, 'sawtooth', 0.05);
        if (o.vx !== undefined) o.vx = (o.x > P.x ? 1 : -1) * 140; // whoever moves, flees
    }

    // snowfall in screen space, 0..1 across and down
    const flakes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.8, 2.4), ph: rnd(0, 6) }));

    function moveParticles(dt) {
        for (const f of flakes) {
            // falls down, but the world scrolls up past you as you ski
            f.y += ((40 + f.r * 15 - (P.vy || 0) * 0.35 * S) * dt) / Math.max(1, H);
            f.x += (Math.sin(performance.now() / 900 + f.ph) * 12 * dt) / Math.max(1, W);
            f.y = ((f.y % 1) + 1) % 1;
            f.x = ((f.x % 1) + 1) % 1;
        }
        for (let i = parts.length - 1; i >= 0; i--) {
            const q = parts[i];
            q.life -= dt;
            q.x += q.vx * dt;
            q.y += q.vy * dt;
            q.vy += 120 * dt;
            q.vx *= 0.96;
            if (q.life <= 0) parts.splice(i, 1);
        }
    }

    // behind the start and end screens: a calm run down the slope
    function idle(dt) {
        P.y += 96 * dt;
        P.x = Math.sin(P.y / 900) * 180;
        P.dir = Math.cos(P.y / 900) * 0.5;
        P.lean = P.dir;
        P.flip = 0;
        P.flipTarget = 0;
        P.z = 0;
        P.crash = 0;
        tucking = false;
        yeti = null;
        generate(P.y + (H * (1 - horizon)) / S + 900);
        objs = objs.filter((o) => o.y >= P.y - 600);
        moveParticles(dt);
        camX += (P.x * 0.78 - camX) * Math.min(1, dt * 3);
    }

    function resize(width, height, context) {
        ctx = context;
        W = width;
        H = height;
        viewW = W < 700 ? VIEW_NARROW : VIEW_WIDE;
        S = W / viewW;
        vignette = ctx.createRadialGradient(W / 2, H * 0.4, Math.min(W, H) * 0.35, W / 2, H * 0.45, Math.max(W, H) * 0.78);
        vignette.addColorStop(0, 'rgba(0,0,0,0)');
        vignette.addColorStop(1, 'rgba(30,50,70,.22)');
    }

    /* ---------------- drawing ---------------- */

    const sx = (x) => (x - camX) * S + W / 2;
    const sy = (y) => (y - P.y) * S + H * horizon;
    const setFont = (px) => (ctx.font = '700 ' + px + 'px ' + font);

    function blob(X, Y, rx, ry, color, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(X, Y, Math.max(1, rx), Math.max(1, ry), 0, 0, 7);
        ctx.fill();
        ctx.restore();
    }
    const shadow = (X, Y, rx, ry) => blob(X + 3 * S, Y + 4 * S, rx, ry, C.shadow);

    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
    }

    function drawGround() {
        const top = P.y - (H * horizon) / S - 60;
        const bot = P.y + (H * (1 - horizon)) / S + 60;
        const lx = sx(-PISTE_HALF);
        const rx = sx(PISTE_HALF);

        ctx.fillStyle = C.deep;
        ctx.fillRect(0, 0, W, H);
        const flx = sx(-FOREST);
        const frx = sx(FOREST);
        ctx.fillStyle = C.forest;
        if (flx > 0) ctx.fillRect(0, 0, flx, H);
        if (frx < W) ctx.fillRect(frx, 0, W - frx, H);

        // groomed bands on the piste give a sense of speed
        const band = 230;
        for (let i = Math.floor(top / band); i <= Math.ceil(bot / band); i++) {
            ctx.fillStyle = i % 2 === 0 ? C.band1 : C.band2;
            const y0 = sy(i * band);
            ctx.fillRect(Math.max(0, lx), y0, Math.min(W, rx) - Math.max(0, lx), sy((i + 1) * band) - y0 + 1);
        }

        // patches: ice, powder, glitter; out of the piste: drifts and the forest
        const cell = 150;
        const cx0 = Math.floor((camX - viewW / 2 - cell) / cell);
        const cx1 = Math.ceil((camX + viewW / 2 + cell) / cell);
        for (let gx = cx0; gx <= cx1; gx++) {
            for (let gy = Math.floor(top / cell); gy <= Math.ceil(bot / cell); gy++) {
                const h = hash2(gx, gy);
                const wx = gx * cell + hash2(gx + 91, gy) * cell;
                const wy = gy * cell + hash2(gx, gy + 57) * cell;
                const X = sx(wx);
                const Y = sy(wy);
                if (X < -160 || X > W + 160 || Y < -160 || Y > H + 160) continue;
                if (Math.abs(wx) < PISTE_HALF) {
                    if (h < 0.3) blob(X, Y, (38 + h * 90) * S, (18 + h * 40) * S, C.ice, 0.6);
                    else if (h < 0.46) blob(X, Y, (30 + h * 70) * S, (16 + h * 30) * S, C.powder, 0.8);
                    else if (h < 0.62) {
                        ctx.fillStyle = 'rgba(160,190,210,.7)';
                        for (let k = 0; k < 5; k++) {
                            ctx.fillRect(X + (hash2(gx * 7 + k, gy * 13 + k) - 0.5) * 80 * S, Y + (hash2(gx + k, gy * 3 + k) - 0.5) * 80 * S, 2 * S, 2 * S);
                        }
                    }
                } else if (Math.abs(wx) < FOREST) {
                    if (h < 0.4) blob(X, Y, 26 * S * (0.8 + h), 12 * S * (0.8 + h), '#FFFFFF', 0.7);
                } else if (h < 0.72) {
                    treeShape(X, Y, (0.8 + h) * 1.1, true);
                } else if (h < 0.9) {
                    blob(X, Y, 26 * S, 16 * S, '#B9CAD6', 0.8);
                }
            }
        }

        // piste markers
        for (let i = Math.floor(top / 200); i <= Math.ceil(bot / 200); i++) {
            const Y = sy(i * 200);
            for (const side of [-1, 1]) {
                const X = sx(side * (PISTE_HALF + 12));
                blob(X + 2 * S, Y + 2 * S, 7 * S, 3.5 * S, C.shadow);
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(X - 2.4 * S, Y - 26 * S, 4.8 * S, 26 * S);
                ctx.fillStyle = C.red;
                ctx.fillRect(X - 2.4 * S, Y - 26 * S, 4.8 * S, 9 * S);
            }
        }

        // chairlift on the left
        const lift = -PISTE_HALF - 110;
        ctx.strokeStyle = 'rgba(40,45,50,.55)';
        ctx.lineWidth = Math.max(1, 1.6 * S);
        for (const dx of [-16, 16]) {
            ctx.beginPath();
            ctx.moveTo(sx(lift + dx), 0);
            ctx.lineTo(sx(lift + dx), H);
            ctx.stroke();
        }
        for (let i = Math.floor(top / 520); i <= Math.ceil(bot / 520); i++) {
            const Y = sy(i * 520);
            const X = sx(lift);
            blob(X + 6 * S, Y + 8 * S, 26 * S, 10 * S, C.shadow);
            ctx.fillStyle = '#8A8F94';
            ctx.fillRect(X - 5 * S, Y - 8 * S, 10 * S, 16 * S);
            ctx.fillStyle = '#B9BEC3';
            ctx.fillRect(X - 30 * S, Y - 12 * S, 60 * S, 7 * S);
        }
        for (let i = Math.floor(top / 260); i <= Math.ceil(bot / 260); i++) {
            const Y = sy(i * 260 + 90);
            const X = sx(lift + (i % 2 ? 16 : -16));
            ctx.fillStyle = C.ink;
            ctx.fillRect(X - 9 * S, Y - 4 * S, 18 * S, 13 * S);
            ctx.fillStyle = '#5C5F62';
            ctx.fillRect(X - 1.2 * S, Y - 14 * S, 2.4 * S, 11 * S);
        }
    }

    function treeShape(X, Y, s, dim) {
        const h = 34 * s * S;
        const w = 20 * s * S;
        shadow(X, Y + 2 * S, w * 0.9, w * 0.42);
        ctx.fillStyle = dim ? C.treeDim : C.tree;
        ctx.beginPath();
        ctx.moveTo(X, Y - h);
        ctx.lineTo(X + w, Y + 4 * S);
        ctx.lineTo(X - w, Y + 4 * S);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = C.treeLight;
        ctx.beginPath();
        ctx.moveTo(X, Y - h * 0.98);
        ctx.lineTo(X + w * 0.62, Y - h * 0.1);
        ctx.lineTo(X - w * 0.1, Y - h * 0.1);
        ctx.closePath();
        ctx.fill();
        // snow on top
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(X, Y - h);
        ctx.lineTo(X + w * 0.38, Y - h * 0.55);
        ctx.lineTo(X - w * 0.38, Y - h * 0.55);
        ctx.closePath();
        ctx.fill();
        if (dim) return;
        // the trees on the piste are Christmas trees: baubles and a star
        const baubles = [[-0.45, -0.15], [0.35, -0.3], [-0.1, -0.45], [0.55, -0.05], [0.05, -0.12]];
        baubles.forEach(([bx, by], i) => blob(X + bx * w, Y + by * h, 2.6 * s * S, 2.6 * s * S, i % 2 ? C.gold : C.santa));
        star(X, Y - h, 5 * s * S);
    }

    function star(X, Y, r) {
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = (i * Math.PI) / 5 - Math.PI / 2;
            const d = i % 2 ? r * 0.45 : r;
            ctx.lineTo(X + Math.cos(a) * d, Y + Math.sin(a) * d);
        }
        ctx.closePath();
        ctx.fill();
    }

    // Santa or elf hat on a head at (X, Y) with radius r, tip flopping to the side
    function hat(X, Y, r, elf) {
        ctx.fillStyle = elf ? C.elf : C.santa;
        ctx.beginPath();
        ctx.moveTo(X - r, Y - r * 0.2);
        ctx.quadraticCurveTo(X, Y - r * 2.4, X + r * 1.3, Y - r * 1.2);
        ctx.lineTo(X + r, Y - r * 0.2);
        ctx.closePath();
        ctx.fill();
        blob(X, Y - r * 0.2, r * 1.05, r * 0.3, elf ? C.santa : '#FFFFFF');
        blob(X + r * 1.3, Y - r * 1.2, r * 0.32, r * 0.32, elf ? C.gold : '#FFFFFF');
    }

    function drawObjects() {
        const top = P.y - (H * horizon) / S - 120;
        const bot = P.y + (H * (1 - horizon)) / S + 120;
        const now = performance.now();
        for (const o of objs) {
            if (o.y < top) continue;
            if (o.y > bot) break;
            const X = sx(o.x);
            const Y = sy(o.y);
            switch (o.t) {
                case 'jump': {
                    const w = o.w * S;
                    blob(X + 4 * S, Y + 34 * S, w * 0.55, 14 * S, C.shadow);
                    ctx.fillStyle = '#E2EBF2';
                    ctx.beginPath();
                    ctx.moveTo(X - w / 2, Y + 56 * S);
                    ctx.lineTo(X - w * 0.33, Y - 14 * S);
                    ctx.lineTo(X + w * 0.33, Y - 14 * S);
                    ctx.lineTo(X + w / 2, Y + 56 * S);
                    ctx.closePath();
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(150,175,195,.6)';
                    ctx.lineWidth = Math.max(1, 2 * S);
                    for (let k = -2; k <= 2; k++) {
                        ctx.beginPath();
                        ctx.moveTo(X + k * w * 0.12, Y + 54 * S);
                        ctx.lineTo(X + k * w * 0.075, Y - 12 * S);
                        ctx.stroke();
                    }
                    blob(X, Y - 14 * S, w * 0.335, 8 * S, '#C9D8E3');
                    blob(X, Y - 17 * S, w * 0.3, 5.5 * S, '#F8FBFD');
                    ctx.strokeStyle = 'rgba(29,64,142,.35)';
                    ctx.lineWidth = Math.max(1.4, 2.6 * S);
                    for (let k = 0; k < 3; k++) {
                        const yy = Y + (34 - k * 17) * S;
                        const ww = w * (0.12 + k * 0.03);
                        ctx.beginPath();
                        ctx.moveTo(X - ww, yy);
                        ctx.lineTo(X, yy - 9 * S);
                        ctx.lineTo(X + ww, yy);
                        ctx.stroke();
                    }
                    break;
                }
                case 'mogul': {
                    const w = o.w * S;
                    blob(X, Y + 3 * S, w * 0.52, w * 0.3, 'rgba(60,90,120,.16)');
                    blob(X, Y, w * 0.5, w * 0.28, '#EEF3F7');
                    blob(X, Y - 2 * S, w * 0.34, w * 0.17, '#FFFFFF');
                    break;
                }
                case 'gate': {
                    // the flags are the client's
                    const color = o.first ? colors.primary : colors.secondary;
                    for (const side of [-1, 1]) {
                        const px = sx(o.x + (side * o.w) / 2);
                        blob(px + 3 * S, Y + 3 * S, 7 * S, 3.4 * S, C.shadow);
                        ctx.fillStyle = color;
                        ctx.fillRect(px - 2.6 * S, Y - 46 * S, 5.2 * S, 48 * S);
                        ctx.fillStyle = 'rgba(255,255,255,.8)';
                        ctx.fillRect(px - 2.6 * S, Y - 30 * S, 5.2 * S, 6 * S);
                    }
                    ctx.save();
                    ctx.globalAlpha = o.done ? 0.28 : 0.62;
                    ctx.fillStyle = color;
                    ctx.fillRect(sx(o.x - o.w / 2), Y - 46 * S, o.w * S, 13 * S);
                    ctx.restore();
                    break;
                }
                case 'token': {
                    if (o.done) break;
                    const t = now / 380;
                    shadow(X, Y + 6 * S, 13 * S, 5 * S);
                    ctx.save();
                    ctx.translate(X, Y + Math.sin(t + o.y) * 4 * S);
                    const pulse = 1 + Math.sin(t * 1.6) * 0.12;
                    ctx.globalAlpha = 0.3;
                    ctx.fillStyle = C.red;
                    roundRect(-20 * S * pulse, -20 * S * pulse, 40 * S * pulse, 40 * S * pulse, 13 * S);
                    ctx.fill();
                    ctx.globalAlpha = 1;
                    roundRect(-15 * S, -15 * S, 30 * S, 30 * S, 9 * S);
                    ctx.fill();
                    ctx.fillStyle = '#FFFFFF';
                    setFont(19 * S);
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('Y', 0, 1 * S);
                    ctx.restore();
                    break;
                }
                case 'tree':
                    treeShape(X, Y, o.s, false);
                    break;
                case 'rock': {
                    const r = o.r * o.s * S;
                    shadow(X, Y + 3 * S, r * 1.1, r * 0.5);
                    blob(X, Y - r * 0.3, r, r * 0.85, '#8E9194');
                    blob(X - r * 0.15, Y - r * 0.6, r * 0.7, r * 0.42, '#FFFFFF'); // snow cap
                    break;
                }
                case 'snowman': {
                    const r = o.r * o.s * S;
                    shadow(X, Y + 4 * S, r * 1.1, r * 0.45);
                    blob(X, Y - r * 0.2, r * 0.95, r * 0.85, C.spray);
                    blob(X, Y - r * 0.25, r * 0.88, r * 0.78, '#FFFFFF');
                    blob(X, Y - r * 1.2, r * 0.62, r * 0.58, C.spray);
                    blob(X, Y - r * 1.24, r * 0.56, r * 0.52, '#FFFFFF');
                    ctx.fillStyle = C.ink;
                    ctx.fillRect(X - r * 0.22, Y - r * 1.38, r * 0.12, r * 0.12);
                    ctx.fillRect(X + r * 0.1, Y - r * 1.38, r * 0.12, r * 0.12);
                    ctx.fillStyle = '#E8822E'; // carrot
                    ctx.beginPath();
                    ctx.moveTo(X, Y - r * 1.25);
                    ctx.lineTo(X + r * 0.5, Y - r * 1.15);
                    ctx.lineTo(X, Y - r * 1.12);
                    ctx.closePath();
                    ctx.fill();
                    break;
                }
                case 'cow': {
                    const w = o.r * S;
                    const sw = Math.sin(now / 500 + o.ph) * 2 * S;
                    shadow(X, Y + 5 * S, w * 1.1, w * 0.45);
                    blob(X + sw * 0.3, Y - w * 0.1, w * 0.82, w * 0.99, C.spray);
                    blob(X + sw * 0.3, Y - w * 0.1, w * 0.78, w * 0.95, '#FFFDF8');
                    blob(X - w * 0.3 + sw * 0.3, Y - w * 0.35, w * 0.3, w * 0.28, '#3A3733');
                    blob(X + w * 0.3 + sw * 0.3, Y + w * 0.3, w * 0.26, w * 0.24, '#3A3733');
                    blob(X + sw, Y + w * 0.85, w * 0.4, w * 0.3, '#FFFDF8');
                    blob(X + sw, Y + w, w * 0.2, w * 0.14, '#E8A0A6');
                    break;
                }
                case 'reindeer': {
                    // pink, with a red nose; seen from above, nose downhill
                    const w = o.r * S;
                    const sw = Math.sin(now / 300 + o.ph) * 2 * S;
                    shadow(X, Y + 5 * S, w, w * 0.45);
                    blob(X + sw * 0.3, Y - w * 0.15, w * 0.62, w * 0.9, C.pink);
                    blob(X + sw, Y + w * 0.75, w * 0.36, w * 0.34, C.pink);
                    ctx.strokeStyle = C.antler;
                    ctx.lineWidth = Math.max(1, 2.2 * S);
                    ctx.lineCap = 'round';
                    for (const side of [-1, 1]) {
                        ctx.beginPath();
                        ctx.moveTo(X + sw + side * w * 0.2, Y + w * 0.6);
                        ctx.lineTo(X + sw + side * w * 0.7, Y + w * 0.25);
                        ctx.lineTo(X + sw + side * w * 0.95, Y + w * 0.4);
                        ctx.moveTo(X + sw + side * w * 0.5, Y + w * 0.38);
                        ctx.lineTo(X + sw + side * w * 0.55, Y + w * 0.05);
                        ctx.stroke();
                    }
                    blob(X + sw, Y + w * 1.08, w * 0.17, w * 0.15, C.santa);
                    break;
                }
                case 'banner': {
                    // Welcome to Mount Yapland: an arch over the start of the piste
                    const half = 250 * S;
                    for (const side of [-1, 1]) {
                        blob(X + side * half + 3 * S, Y + 3 * S, 8 * S, 4 * S, C.shadow);
                        ctx.fillStyle = '#5C5F62';
                        ctx.fillRect(X + side * half - 3 * S, Y - 70 * S, 6 * S, 72 * S);
                    }
                    ctx.fillStyle = C.red;
                    ctx.fillRect(X - half, Y - 74 * S, half * 2, 30 * S);
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(X - half, Y - 74 * S, half * 2, 3 * S);
                    setFont(15 * S);
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('WELCOME TO MOUNT YAPLAND', X, Y - 58 * S);
                    // a garland under the banner
                    for (let i = -6; i <= 6; i++) {
                        blob(X + (i * half) / 6.5, Y - 40 * S + Math.cos(i / 1.6) * 3 * S, 3 * S, 3 * S, i % 2 ? C.gold : C.tree);
                    }
                    break;
                }
                case 'hut': {
                    // the Yaprès-ski hut: wooden cabin, snowy roof, lights and a sign towards the piste
                    const w = 120 * S;
                    const h = 70 * S;
                    shadow(X, Y + 4 * S, w * 0.62, 14 * S);
                    ctx.fillStyle = '#8A5A33';
                    ctx.fillRect(X - w / 2, Y - h, w, h);
                    ctx.strokeStyle = 'rgba(0,0,0,.18)';
                    ctx.lineWidth = Math.max(1, 1.2 * S);
                    for (let k = 1; k < 5; k++) {
                        ctx.beginPath();
                        ctx.moveTo(X - w / 2, Y - (h * k) / 5);
                        ctx.lineTo(X + w / 2, Y - (h * k) / 5);
                        ctx.stroke();
                    }
                    ctx.fillStyle = '#5E3B20';
                    ctx.fillRect(X - 12 * S, Y - 36 * S, 24 * S, 36 * S); // door
                    ctx.fillStyle = '#F7D774';
                    ctx.fillRect(X - w / 2 + 12 * S, Y - 46 * S, 22 * S, 18 * S); // warm windows
                    ctx.fillRect(X + w / 2 - 34 * S, Y - 46 * S, 22 * S, 18 * S);
                    ctx.fillStyle = '#FFFFFF'; // snow on the roof
                    ctx.beginPath();
                    ctx.moveTo(X - w / 2 - 12 * S, Y - h + 4 * S);
                    ctx.lineTo(X, Y - h - 34 * S);
                    ctx.lineTo(X + w / 2 + 12 * S, Y - h + 4 * S);
                    ctx.closePath();
                    ctx.fill();
                    ctx.strokeStyle = C.spray;
                    ctx.stroke();
                    for (let i = 0; i < 9; i++) {
                        const lx = X - w / 2 + (i + 0.5) * (w / 9);
                        const on = Math.sin(now / 300 + i) > -0.3;
                        blob(lx, Y - h + 6 * S, 2.4 * S, 2.4 * S, on ? [C.santa, C.gold, C.elf][i % 3] : '#9AA0A0');
                    }
                    // the sign hangs on the piste side of the hut
                    const signX = X - o.side * (w / 2 + 4 * S);
                    setFont(9 * S);
                    ctx.textBaseline = 'middle';
                    ctx.textAlign = 'center';
                    const tw = ctx.measureText('Yaprès-ski').width + 12 * S;
                    ctx.fillStyle = C.ink;
                    ctx.fillRect(signX - tw / 2, Y - h - 4 * S, tw, 16 * S);
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillText('Yaprès-ski', signX, Y - h + 4 * S);
                    // chimney smoke
                    for (let i = 0; i < 3; i++) {
                        const t = (now / 1400 + i / 3) % 1;
                        blob(X + w * 0.25 + Math.sin(t * 6) * 4 * S, Y - h - 30 * S - t * 40 * S, (5 + t * 7) * S, (5 + t * 7) * S, 'rgba(180,195,205,1)', 0.5 * (1 - t));
                    }
                    break;
                }
                case 'skier':
                    shadow(X, Y + 2 * S, 15 * S, 5 * S);
                    drawSkier(ctx, o.look, X, Y, S * 1.15, now + o.ph);
                    if (o.name && S > 0.42) nameTag(X, Y - 64 * S, o.name);
                    break;
                case 'sled': {
                    const w = o.r * S;
                    const wob = Math.sin(now / 160 + o.ph) * 2.5 * S;
                    shadow(X, Y + 6 * S, w * 0.9, w * 0.4);
                    ctx.fillStyle = '#8A5A33';
                    roundRect(X - 7 * S + wob, Y - 12 * S, 14 * S, 30 * S, 4 * S);
                    ctx.fill();
                    blob(X + wob, Y - 2 * S, w * 0.5, w * 0.72, C.blue);
                    blob(X + wob, Y - 14 * S, w * 0.42, w * 0.42, C.peach);
                    hat(X + wob, Y - 16 * S, w * 0.44, false);
                    break;
                }
                case 'bystander': {
                    const w = o.r * S;
                    const bob = Math.sin(now / 420 + o.ph) * 2 * S;
                    shadow(X, Y + 6 * S, w * 0.95, w * 0.42);
                    ctx.save();
                    if (o.tipsy) {
                        ctx.translate(X, Y);
                        ctx.rotate(Math.sin(now / 260 + o.ph) * 0.25);
                        ctx.translate(-X, -Y);
                    }
                    blob(X, Y + bob, w * 0.55, w * 0.8, o.elf ? C.elf : C.ink);
                    blob(X, Y - 13 * S + bob, w * 0.44, w * 0.44, C.peach);
                    hat(X, Y - 15 * S + bob, w * 0.46, o.elf);
                    ctx.restore();
                    if (S > 0.42) nameTag(X, Y - 50 * S + bob, o.name);
                    if (o.talking && S > 0.38) balloon(X, Y - 56 * S + bob, o.quote);
                    break;
                }
            }
        }
    }

    // white name plate, top edge at Y
    function nameTag(X, Y, name) {
        setFont(9 * S);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        const tw = ctx.measureText(name).width;
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        roundRect(X - tw / 2 - 6 * S, Y, tw + 12 * S, 15 * S, 7 * S);
        ctx.fill();
        ctx.fillStyle = C.ink;
        ctx.fillText(name, X, Y + 11 * S);
    }

    // speech balloon for whoever always has something to say
    function balloon(X, Y, text) {
        const fs = Math.max(9, 10 * S);
        setFont(fs);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        const w = ctx.measureText(text).width + 16 * S;
        const h = fs + 10 * S;
        const x = clamp(X - w / 2, 4, Math.max(4, W - w - 4));
        const y = Y - h;
        const tail = clamp(X, x + 8 * S, x + w - 8 * S);
        ctx.save();
        ctx.fillStyle = 'rgba(17,17,17,.18)';
        roundRect(x + 2 * S, y + 2.5 * S, w, h, h / 2);
        ctx.fill();
        ctx.fillStyle = C.red;
        roundRect(x, y, w, h, h / 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tail - 4 * S, y + h - 1);
        ctx.lineTo(tail + 4 * S, y + h - 1);
        ctx.lineTo(X, y + h + 6 * S);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(text, x + w / 2, y + h / 2 + fs * 0.36);
        ctx.restore();
    }

    function drawPlayer() {
        const X = sx(P.x);
        const Y = sy(P.y);
        const lift = P.z / 260;
        ctx.save();
        ctx.globalAlpha = 0.28 - lift * 0.14;
        ctx.fillStyle = '#28465F';
        ctx.beginPath();
        ctx.ellipse(X + 4 * S, Y + 8 * S + P.z * 0.06 * S, 15 * S * (1 - lift * 0.25), 7 * S * (1 - lift * 0.25), 0, 0, 7);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(X, Y - P.z * 0.34 * S);
        ctx.rotate(P.dir * 0.92 + P.rot);
        if (P.flip) ctx.scale(1, Math.cos(P.flip)); // a salto seen from above: the skier folds over and back
        if (P.crash > 0) ctx.rotate(Math.sin(performance.now() / 40) * 0.5);
        const k = S * (1 + lift * 0.55) * 1.35;
        const tk = tucking && P.z <= 0;
        const sprite = P.z > 0 ? sprites.jump || sprites.ski : tk ? sprites.tuck || sprites.ski : sprites.ski;
        if (sprite) {
            // 500×500 viewBox, the skier's body at about (250, 235); 140k makes the whole figure ~65k tall
            ctx.drawImage(sprite, -70 * k, -66 * k, 140 * k, 140 * k);
            ctx.restore();
            return;
        }
        // skis, tips downhill in the client's accent
        ctx.fillStyle = '#232323';
        roundRect(-12 * k, -12 * k, 7 * k, 36 * k, 3.5 * k);
        ctx.fill();
        roundRect(5 * k, -12 * k, 7 * k, 36 * k, 3.5 * k);
        ctx.fill();
        ctx.fillStyle = colors.accent;
        roundRect(-12 * k, 18 * k, 7 * k, 6 * k, 3 * k);
        ctx.fill();
        roundRect(5 * k, 18 * k, 7 * k, 6 * k, 3 * k);
        ctx.fill();
        // poles trail behind
        ctx.strokeStyle = '#4A4A4A';
        ctx.lineWidth = 1.8 * k;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-9 * k, -2 * k);
        ctx.lineTo((tk ? -13 : -16) * k, -20 * k);
        ctx.moveTo(9 * k, -2 * k);
        ctx.lineTo((tk ? 13 : 16) * k, -20 * k);
        ctx.stroke();
        // body in the client's color
        ctx.fillStyle = P.crash > 0 ? '#9AA0A0' : colors.primary;
        roundRect(-10 * k, (tk ? -7 : -10) * k, 20 * k, (tk ? 17 : 22) * k, 8 * k);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.16)';
        roundRect(-10 * k, (tk ? -7 : -10) * k, 20 * k, 6 * k, 6 * k);
        ctx.fill();
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 3.4 * k;
        ctx.beginPath();
        ctx.moveTo(-7 * k, (tk ? -3 : -1) * k);
        ctx.lineTo(-9.5 * k, (tk ? -8 : -6) * k);
        ctx.moveTo(7 * k, (tk ? -3 : -1) * k);
        ctx.lineTo(9.5 * k, (tk ? -8 : -6) * k);
        ctx.stroke();
        // Santa hat from behind, the tip trailing uphill
        const head = (tk ? -11 : -14) * k;
        ctx.fillStyle = C.santa;
        ctx.beginPath();
        ctx.moveTo(-8 * k, head + 2 * k);
        ctx.quadraticCurveTo(-2 * k, head - 14 * k, 4 * k, head - 17 * k);
        ctx.quadraticCurveTo(4 * k, head - 6 * k, 8 * k, head + 2 * k);
        ctx.closePath();
        ctx.fill();
        blob(0, head + 2 * k, 8.6 * k, 3.4 * k, '#FFFFFF');
        blob(4 * k, head - 17 * k, 3 * k, 3 * k, '#FFFFFF');
        ctx.restore();
    }

    function drawYeti() {
        if (!yeti) return;
        const X = sx(yeti.x);
        const Y = sy(yeti.y);
        const k = S * 1.9;
        if (Y < -40) {
            // still off screen: a warning arrow at the top
            ctx.save();
            ctx.globalAlpha = 0.55 + Math.sin(performance.now() / 180) * 0.35;
            ctx.fillStyle = C.red;
            const ax = clamp(X, 40, W - 40);
            ctx.beginPath();
            ctx.moveTo(ax, 14);
            ctx.lineTo(ax - 15, 40);
            ctx.lineTo(ax + 15, 40);
            ctx.closePath();
            ctx.fill();
            setFont(12);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText('YETI', ax, 60);
            ctx.restore();
            return;
        }
        const step = Math.sin(performance.now() / 110) * 2.4 * k;
        if (sprites.yeti) {
            // 500×500 viewBox, the yeti stands in about y 155..380 and walks to the right
            const size = 95 * k;
            ctx.save();
            ctx.translate(X, Y);
            blob(0, 9 * k, 15 * k, 6 * k, 'rgba(40,70,100,.28)');
            if (yeti.x > P.x) ctx.scale(-1, 1);
            ctx.rotate(step * 0.012);
            ctx.drawImage(sprites.yeti, -size / 2, -size * 0.56, size, size);
            ctx.restore();
            return;
        }
        ctx.save();
        ctx.translate(X, Y);
        blob(0, 9 * k, 15 * k, 6 * k, 'rgba(40,70,100,.28)');
        // arms wide, with an outline so he stands out on the snow
        ctx.lineCap = 'round';
        for (const [color, width] of [[C.spray, 7.5], ['#F2F6F7', 5.5]]) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width * k;
            ctx.beginPath();
            ctx.moveTo(-8 * k, -3 * k);
            ctx.lineTo(-17 * k, 6 * k + step);
            ctx.moveTo(8 * k, -3 * k);
            ctx.lineTo(17 * k, 6 * k - step);
            ctx.stroke();
        }
        ctx.strokeStyle = C.spray;
        ctx.lineWidth = 1.5 * k;
        ctx.fillStyle = '#F2F6F7';
        roundRect(-11 * k, -9 * k, 22 * k, 24 * k, 9 * k);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#DFE6E8';
        roundRect(-9 * k, 11 * k + step * 0.4, 7 * k, 7 * k, 3 * k);
        ctx.fill();
        roundRect(2 * k, 11 * k - step * 0.4, 7 * k, 7 * k, 3 * k);
        ctx.fill();
        ctx.fillStyle = '#F7FAFB';
        ctx.beginPath();
        ctx.ellipse(0, -13 * k, 10.5 * k, 9 * k, 0, 0, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#232323'; // sunglasses, the snow is bright
        roundRect(-8.5 * k, -16 * k, 17 * k, 5.6 * k, 2.4 * k);
        ctx.fill();
        blob(0, -7.5 * k, 5.2 * k, 3.4 * k, C.red);
        ctx.fillStyle = '#FFFFFF';
        for (let i = -2; i <= 2; i++) ctx.fillRect(i * 2 * k - 0.7 * k, -10.2 * k, 1.5 * k, 2.4 * k);
        ctx.restore();
    }

    function drawFx() {
        for (const q of parts) {
            const a = clamp(q.life * 1.6, 0, 1);
            blob(sx(q.x), sy(q.y), Math.max(0.6, q.r * S * a), Math.max(0.6, q.r * S * a), q.c, a * 0.75);
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.lineWidth = 3.4;
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        for (const p of pops) {
            ctx.save();
            ctx.globalAlpha = clamp(p.life * 1.4, 0, 1);
            setFont((p.big ? 15 : 12) * Math.max(0.75, S));
            ctx.strokeText(p.text, sx(p.x), sy(p.y) - 24 * S);
            ctx.fillStyle = p.c;
            ctx.fillText(p.text, sx(p.x), sy(p.y) - 24 * S);
            ctx.restore();
        }
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(150,180,205,.7)';
        for (const f of flakes) {
            ctx.beginPath();
            ctx.arc(f.x * W, f.y * H, f.r, 0, 7);
            ctx.fill();
        }
        if (tucking && P.z <= 0) {
            ctx.strokeStyle = 'rgba(120,150,175,.35)';
            ctx.lineWidth = 2;
            for (let i = 0; i < 10; i++) {
                const yy = ((performance.now() / 2 + i * 140) % (H + 200)) - 100;
                const xx = (i % 2 ? W * 0.1 : W * 0.9) + Math.sin(i) * 40;
                ctx.beginPath();
                ctx.moveTo(xx, yy);
                ctx.lineTo(xx, yy + 60);
                ctx.stroke();
            }
        }
    }

    function render() {
        ctx.save();
        if (shake > 0) ctx.translate(rnd(-shake, shake), rnd(-shake, shake));
        drawGround();
        drawObjects();
        drawYeti();
        drawPlayer();
        drawFx();
        ctx.restore();
    }

    start();

    return {
        start,
        update,
        idle,
        resize,
        render,
        stats: () => ({
            time,
            timeShare: clamp(time / 60, 0, 1),
            points: Math.round(score),
            combo,
            offPiste: Math.abs(P.x) > PISTE_HALF,
        }),
    };
}
