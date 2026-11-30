import '../styles/tokens.css';
import './game.css';
import { createSlope, formatPoints } from './slope.js';

/*
 * The client's game page: panels, HUD, controls and the scoreboard.
 * The slope itself (world, physics, drawing) lives in slope.js.
 * Everything client-specific comes from data-config, set by Twig. Nothing is kept in the browser:
 * the player's name and the scores come from the server, per game.
 */
const root = document.getElementById('ski-game');
const config = JSON.parse(root.dataset.config);
const canvas = root.querySelector('canvas');
const ctx = canvas.getContext('2d');
const hud = root.querySelector('.hud');
const hudTime = root.querySelector('.hud-time');
const hudTimeBar = root.querySelector('.hud-timebar i');
const hudScore = root.querySelector('.hud-score');
const hudCombo = root.querySelector('.hud-combo');
const offPiste = root.querySelector('.off-piste');
const startPanel = root.querySelector('.start');
const pausePanel = root.querySelector('.paused');
const overPanel = root.querySelector('.over');
const finalScore = root.querySelector('.final-score');
const verdict = root.querySelector('.verdict');
const statusLine = root.querySelector('.status');
const board = root.querySelector('.board');

const slope = createSlope({
    colors: config.colors,
    skiers: config.skiers,
    art: config.art,
    font: getComputedStyle(document.documentElement).getPropertyValue('--f-display'),
});

let state = 'idle'; // idle | playing | paused | over
let last = performance.now();

function resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const width = root.clientWidth;
    const height = root.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    slope.resize(width, height, ctx);
}

// One loop for the whole page: a run while playing, a calm descent behind the panels otherwise
function frame(now) {
    const dt = Math.min(0.034, (now - last) / 1000);
    last = now;
    if (state === 'playing') {
        const end = slope.update(dt, input());
        updateHud();
        if (end) finish(end);
    } else if (state !== 'paused') {
        slope.idle(dt);
    }
    if (state !== 'paused') slope.render();
    requestAnimationFrame(frame);
}

function updateHud() {
    const { time, timeShare, points, combo, offPiste: off } = slope.stats();
    hudTime.textContent = time.toFixed(1);
    hudTimeBar.style.width = timeShare * 100 + '%';
    hudScore.textContent = formatPoints(points);
    hudCombo.hidden = combo < 2;
    hudCombo.textContent = '×' + combo;
    offPiste.hidden = !off;
}

function start() {
    slope.start();
    state = 'playing';
    startPanel.hidden = true;
    overPanel.hidden = true;
    pausePanel.hidden = true;
    hud.hidden = false;
    updateHud();
}

function pause(on) {
    state = on ? 'paused' : 'playing';
    pausePanel.hidden = !on;
    if (on) pausePanel.querySelector('.resume').focus();
}

function verdictFor(reason, points) {
    if (reason === 'yeti') return 'De yeti heeft je. Sneller naar beneden, dus.';
    if (points > 12000) return 'De klok is leeg. Dat is Wereldbeker-materiaal.';
    if (points > 7000) return 'De klok is leeg. Stevige afdaling.';
    if (points > 3000) return 'De klok is leeg. Je hebt de smaak te pakken.';
    return 'De klok is leeg. De piste heeft gewonnen. Nog een keer?';
}

async function finish(reason) {
    state = 'over';
    const { points } = slope.stats();
    hud.hidden = true;
    finalScore.textContent = formatPoints(points);
    verdict.textContent = verdictFor(reason, points);
    overPanel.hidden = false;
    overPanel.querySelector('.play').focus();

    if (!config.scoreUrl) {
        statusLine.textContent = 'Voorbeeld: deze score wordt niet bewaard.';
        renderBoard(config.top);
        return;
    }

    statusLine.textContent = 'Score doorsturen…';
    try {
        const response = await fetch(config.scoreUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            // A stateless game (/spel) proves its load with a signed ticket instead of a session cookie
            body: JSON.stringify(config.ticket ? { points, ticket: config.ticket } : { points }),
        });
        const data = await response.json();
        if (!response.ok) {
            statusLine.textContent = data.error || 'Je score kon niet bewaard worden.';
            return;
        }
        config.top = data.top;
        statusLine.textContent = '';
        renderBoard(data.top);
    } catch {
        statusLine.textContent = 'Geen verbinding. Je score kon niet bewaard worden.';
    }
}

function renderBoard(top) {
    board.replaceChildren(
        ...top.map((row) => {
            const li = document.createElement('li');
            if (row.me) li.className = 'me';
            const name = document.createElement('span');
            name.textContent = row.name;
            const pts = document.createElement('b');
            pts.textContent = formatPoints(row.points);
            li.append(name, pts);
            return li;
        }),
    );
    board.hidden = top.length === 0;
}

// controls: turn with ← →, tuck with ↓ or space, snowplough with ↑; on touch the skis follow the thumb
const KEYS = {
    ArrowLeft: 'left', a: 'left', q: 'left',
    ArrowRight: 'right', d: 'right',
    ArrowDown: 'tuck', s: 'tuck', ' ': 'tuck',
    ArrowUp: 'brake', w: 'brake', Shift: 'brake',
};
const held = new Set();
let pointerX = null;
let touchTuck = false;

function input() {
    return {
        steer: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
        tuck: held.has('tuck') || touchTuck,
        brake: held.has('brake'),
        pointerX,
    };
}

window.addEventListener('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if ((key === 'Escape' || key === 'p') && (state === 'playing' || state === 'paused')) {
        pause(state === 'playing');
        return;
    }
    if ((key === 'Enter' || key === ' ') && (state === 'idle' || state === 'over') && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        start();
        return;
    }
    if (!KEYS[key]) return;
    e.preventDefault();
    held.add(KEYS[key]);
});
window.addEventListener('keyup', (e) => held.delete(KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]));
window.addEventListener('blur', () => {
    held.clear();
    if (state === 'playing') pause(true);
});
document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pause(true);
});

canvas.addEventListener('pointerdown', (e) => {
    pointerX = e.clientX - canvas.getBoundingClientRect().left;
    canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
    if (pointerX !== null) pointerX = e.clientX - canvas.getBoundingClientRect().left;
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => (pointerX = null));

const tuckButton = root.querySelector('.tuck');
tuckButton.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    touchTuck = true;
});
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) tuckButton.addEventListener(type, () => (touchTuck = false));

root.querySelector('.pause').addEventListener('click', () => pause(true));
root.querySelector('.resume').addEventListener('click', () => pause(false));
for (const button of root.querySelectorAll('.start .play, .over .play')) button.addEventListener('click', start);

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
