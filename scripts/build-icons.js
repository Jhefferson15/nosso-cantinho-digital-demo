import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICON_DEFINITIONS } from '../src/js/components/icons.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'assets/icons/ui');

/**
 * Mapeia os nomes de arquivos estaticos existentes e novos em assets/icons/ui/
 * para a definicao canonica correspondente em ICON_DEFINITIONS.
 */
export const STATIC_ICON_FILE_MAP = Object.freeze({
    'arrow-down': 'arrow-down',
    'arrow-down-left': 'arrow-down-left',
    'arrow-right': 'arrow-right',
    'arrow-up': 'arrow-up',
    'arrow-up-right': 'arrow-up-right',
    bars: 'bars',
    'book-open': 'journal',
    'book-stack': 'book-stack',
    brain: 'star-4',
    'brand-mark': 'brand-mark',
    bulb: 'bulb',
    'bullet-done': 'bullet-done',
    'bullet-event': 'bullet-event',
    'bullet-migrated': 'bullet-migrated',
    'bullet-note': 'bullet-note',
    'bullet-priority': 'bullet-priority',
    'bullet-task': 'bullet-task',
    calendar: 'calendar',
    'calendar-ahead': 'calendar-ahead',
    'camera-retro': 'moments',
    camera: 'camera',
    'check-circle': 'check-circle',
    'check-square': 'check-square',
    check: 'check',
    'chevron-down': 'chevron-down',
    'chevron-left': 'chevron-left',
    'chevron-right': 'chevron-right',
    'chevron-up': 'chevron-up',
    'circle-check': 'check-circle',
    'circle-exclamation': 'error',
    'circle-info': 'info',
    circle: 'circle',
    clock: 'clock',
    clone: 'cards',
    cloud: 'cloud',
    cogs: 'integrations',
    download: 'download',
    drive: 'drive',
    'ellipsis-v': 'more',
    error: 'error',
    film: 'film',
    flag: 'flag',
    folder: 'folder',
    gallery: 'gallery',
    'google-drive': 'drive',
    google: 'photos',
    heart: 'heart',
    heartbeat: 'heartbeat',
    home: 'home',
    images: 'gallery',
    info: 'info',
    integrations: 'integrations',
    journal: 'journal',
    'list-check': 'plans',
    'list-ul': 'list-ul',
    'microphone-alt': 'audios',
    minus: 'minus',
    'mobile-install': 'mobile-install',
    moments: 'moments',
    'mood-1': 'mood-1',
    'mood-2': 'mood-2',
    'mood-3': 'mood-3',
    'mood-4': 'mood-4',
    'mood-none': 'mood-none',
    more: 'more',
    'page-lines': 'page-lines',
    pause: 'pause',
    pen: 'pen',
    'pencil-alt': 'pencil',
    pencil: 'pencil',
    photos: 'photos',
    plans: 'plans',
    play: 'play',
    'plus-circle': 'plus-circle',
    plus: 'plus',
    'rotate-ccw': 'rotate-ccw',
    sprout: 'sprout',
    square: 'square',
    'star-4': 'star-4',
    success: 'success',
    suitcase: 'suitcase',
    sync: 'sync',
    table: 'table',
    th: 'gallery',
    timer: 'timer',
    times: 'x',
    'trash-alt': 'trash',
    trash: 'trash',
    'triangle-exclamation': 'warning',
    undo: 'rotate-ccw',
    upload: 'upload',
    user: 'user',
    wallet: 'wallet',
    warning: 'warning',
    'wifi-off': 'wifi-off',
    wifi: 'wifi',
    x: 'x'
});

function escapeAttr(val) {
    return String(val)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Serializa uma definicao de ICON_DEFINITIONS como SVG estatico monocromatico (tinta apenas).
 *
 * @param {string} defName
 * @returns {string}
 */
export function renderStaticIconSvg(defName) {
    const shapes = ICON_DEFINITIONS[defName];
    if (!shapes) {
        throw new Error(`Definicao de icone ausente: ${defName}`);
    }

    const inkAndAccentShapes = shapes.filter((shape) => shape.layer !== 'wash');
    const nodes = inkAndAccentShapes
        .map((shape) => {
            const attrs = Object.entries(shape.attrs)
                .map(([key, value]) => {
                    const normalized = value === 'currentColor' ? '#000' : value;
                    return `${key}="${escapeAttr(normalized)}"`;
                })
                .join(' ');
            return `  <${shape.tag} ${attrs}/>`;
        })
        .join('\n');

    return [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">',
        nodes,
        '</svg>',
        ''
    ].join('\n');
}

export function buildAllStaticIcons(outputDir = OUTPUT_DIR) {
    fs.mkdirSync(outputDir, { recursive: true });
    const written = [];
    for (const [fileSlug, defName] of Object.entries(STATIC_ICON_FILE_MAP)) {
        const svgContent = renderStaticIconSvg(defName);
        const outPath = path.join(outputDir, `${fileSlug}.svg`);
        fs.writeFileSync(outPath, svgContent, 'utf8');
        written.push(outPath);
    }
    return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const generated = buildAllStaticIcons();
    console.log(`Icones SVG estaticos gerados: ${generated.length} arquivos em assets/icons/ui/`);
}
