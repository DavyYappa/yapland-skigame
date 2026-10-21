import { drawSkier } from './ski/slope.js';

/*
 * Character creator for the skiers on a client's piste, after the look editor in World of Yappa:
 * the cast in a row, tap one to open it, change face, hair, clothes and extras with chips.
 * The hidden form field holds the JSON; the server keeps only known options (App\Entity\Skier).
 * Every text goes in with textContent: skier names are typed by clients.
 */
for (const input of document.querySelectorAll('input[data-skier-options]')) mount(input);

function mount(input) {
    const { options, max, nameMax } = JSON.parse(input.dataset.skierOptions);
    const keys = Object.keys(options);
    const tabs = [...new Set(keys.map((key) => options[key].tab))];
    const valuesOf = (key) => options[key].colors ?? Object.keys(options[key].choices);
    const randomLook = (name = '') => {
        const look = { name };
        for (const key of keys) {
            const values = valuesOf(key);
            look[key] = values[(Math.random() * values.length) | 0];
        }
        return look;
    };

    let skiers;
    try {
        skiers = JSON.parse(input.value || '[]');
    } catch {
        skiers = [];
    }
    let open = -1;
    let tab = tabs[0];

    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const button = (className, text, onClick) => {
        const b = el('button', className, text);
        b.type = 'button'; // inside the form: never submit it
        b.addEventListener('click', onClick);
        return b;
    };

    const root = el('div', 'skier-editor');
    const cast = el('div', 'skier-cast');
    const studio = el('div', 'skier-studio');
    studio.hidden = true;
    root.append(cast, studio);
    input.after(root);

    // every canvas on screen, redrawn each frame so the heads keep bobbing
    let canvases = [];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = (now) => {
        for (const { canvas, index, scale } of canvases) {
            const look = skiers[index];
            if (!look) continue;
            const g = canvas.getContext('2d');
            g.clearRect(0, 0, canvas.width, canvas.height);
            drawSkier(g, look, canvas.width / 2, canvas.height - 6 * scale, scale, still ? 0 : now);
        }
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);

    const save = () => {
        input.value = JSON.stringify(skiers);
    };

    function renderCast() {
        canvases = canvases.filter((c) => c.studio);
        cast.replaceChildren();
        skiers.forEach((look, index) => {
            const card = button('skier-card' + (index === open ? ' on' : ''), undefined, () => openSkier(index === open ? -1 : index));
            card.setAttribute('aria-pressed', index === open);
            card.setAttribute('aria-label', 'Pas ' + (look.name || 'skiër ' + (index + 1)) + ' aan');
            const canvas = el('canvas');
            canvas.width = 120;
            canvas.height = 128;
            canvas.setAttribute('aria-hidden', 'true');
            canvases.push({ canvas, index, scale: 2 });
            card.append(canvas, el('span', 'skier-name', look.name || 'Skiër ' + (index + 1)));
            cast.append(card);
        });
        if (skiers.length < max) {
            cast.append(
                button('skier-card add', '+ Skiër toevoegen', () => {
                    skiers.push(randomLook());
                    save();
                    openSkier(skiers.length - 1);
                }),
            );
        }
    }

    function openSkier(index) {
        open = index;
        renderCast();
        studio.hidden = open < 0;
        if (open >= 0) renderStudio();
    }

    function renderStudio() {
        const look = skiers[open];
        canvases = canvases.filter((c) => !c.studio);
        studio.replaceChildren();

        const stage = el('div', 'skier-stage');
        const canvas = el('canvas');
        canvas.width = 220;
        canvas.height = 250;
        canvas.setAttribute('aria-label', 'Voorbeeld van ' + (look.name || 'deze skiër'));
        canvases.push({ canvas, index: open, scale: 3.4, studio: true });
        stage.append(
            canvas,
            button('btn ghost', 'Willekeurig', () => {
                skiers[open] = randomLook(look.name);
                save();
                renderStudio();
            }),
        );

        const side = el('div', 'skier-side');
        const nameLabel = el('label', 'skier-name-field', 'Naam (mag leeg)');
        const name = el('input');
        name.type = 'text';
        name.maxLength = nameMax;
        name.value = look.name;
        name.placeholder = 'Bv. Sofie van sales';
        name.addEventListener('input', () => {
            look.name = name.value;
            save();
            cast.querySelectorAll('.skier-name')[open].textContent = look.name || 'Skiër ' + (open + 1);
        });
        nameLabel.append(name);

        const tabBar = el('div', 'skier-tabs');
        tabBar.setAttribute('role', 'tablist');
        for (const t of tabs) {
            const b = button(t === tab ? 'on' : '', t, () => {
                tab = t;
                renderStudio();
            });
            b.setAttribute('role', 'tab');
            b.setAttribute('aria-selected', t === tab);
            tabBar.append(b);
        }

        const rows = el('div', 'skier-rows');
        for (const key of keys.filter((k) => options[k].tab === tab)) {
            const option = options[key];
            const row = el('div', 'skier-row');
            const chips = el('div', 'skier-chips');
            for (const value of valuesOf(key)) {
                const label = option.choices ? option.choices[value] : undefined;
                const chip = button('skier-chip' + (option.colors ? ' swatch' : '') + (look[key] === value ? ' on' : ''), label, () => {
                    look[key] = value;
                    save();
                    renderStudio();
                });
                if (option.colors) {
                    chip.style.setProperty('--swatch', value);
                    chip.setAttribute('aria-label', option.label + ' ' + value);
                }
                chip.setAttribute('aria-pressed', look[key] === value);
                chips.append(chip);
            }
            row.append(el('span', 'skier-row-label', option.label), chips);
            rows.append(row);
        }

        const actions = el('div', 'skier-actions');
        actions.append(
            button('link danger', 'Verwijder deze skiër', () => {
                skiers.splice(open, 1);
                save();
                openSkier(-1);
            }),
            button('btn', 'Klaar', () => openSkier(-1)),
        );

        side.append(nameLabel, tabBar, rows, actions);
        studio.append(stage, side);
    }

    renderCast();
}
