const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Definicoes vetoriais locais "Traco de caneta" (pen-24, viewBox 24x24).
 * Fonte unica de verdade para runtime inline e geracao de SVGs estaticos em assets/icons/ui/.
 * Camadas: wash (mancha deslocada sem traco), padrao (tinta currentColor), accent (detalhe terracota).
 */
export const ICON_DEFINITIONS = Object.freeze({
    // ---- IDENTIDADE E NAVEGACAO ----
    'brand-mark': Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.8 4.4H19a2 2 0 0 1 2 2v12.8l-8.2-.2z' } },
        { tag: 'path', attrs: { d: 'M3.2 6A2.5 2.5 0 0 1 5.7 3.5H12v16.8H5.7A2.5 2.5 0 0 0 3.2 22V6z' } },
        { tag: 'path', attrs: { d: 'M20.8 7.6V22a2.5 2.5 0 0 0-2.5-1.7H12V3.5h5.3' } },
        { tag: 'path', attrs: { d: 'M5.8 8.4 9.5 8M5.8 11.7l3.2-.2M14.5 11.6l3.4-.2' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '20.1', cy: '4.9', r: '2.3', fill: 'currentColor', stroke: 'none' } }
    ]),
    home: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M7 12.2 12.6 7.4l5.6 4.8V20H7z' } },
        { tag: 'path', attrs: { d: 'M3.5 11 12 4l8.5 7' } },
        { tag: 'path', attrs: { d: 'M5.5 9.6V19a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-7.5' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M10 21v-5.5a2 2 0 0 1 4 0V21' } }
    ]),
    journal: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M10.6 3.8h8.9v14.8h-8.9z' } },
        { tag: 'path', attrs: { d: 'M7.5 2.5H17a2 2 0 0 1 2 2v12.5a2 2 0 0 1-2 2H7.5A2.5 2.5 0 0 1 5 16.5V5a2.5 2.5 0 0 1 2.5-2.5z' } },
        { tag: 'path', attrs: { d: 'M9.5 2.5v16.5' } },
        { tag: 'path', attrs: { d: 'M12.2 8 16 7.7M12.2 11.3l2.7-.2' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M15.3 18.8v3l1.4-1.1 1.4 1.1v-3' } }
    ]),
    'book-open': Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.8 4.4H19a2 2 0 0 1 2 2v12.8l-8.2-.2z' } },
        { tag: 'path', attrs: { d: 'M3.2 6A2.5 2.5 0 0 1 5.7 3.5H12v16.8H5.7A2.5 2.5 0 0 0 3.2 22V6z' } },
        { tag: 'path', attrs: { d: 'M20.8 7.6V22a2.5 2.5 0 0 0-2.5-1.7H12V3.5h5.3' } },
        { tag: 'path', attrs: { d: 'M5.8 8.4 9.5 8M5.8 11.7l3.2-.2' } }
    ]),
    plans: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M3.6 4.4Q12 3 21 4.2V20.4Q12 21.3 4.2 20z' } },
        { tag: 'path', attrs: { d: 'M10.5 7.5H20M10.5 12.2H20M10.5 16.9H17' } },
        { tag: 'circle', attrs: { cx: '5.8', cy: '12.2', r: '1.25', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M4.9 15.4l2.1 1.5-2.1 1.5' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M4 7.4l1.7 1.7 2.6-3.5' } }
    ]),
    'list-check': Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M3.6 4.4Q12 3 21 4.2V20.4Q12 21.3 4.2 20z' } },
        { tag: 'path', attrs: { d: 'M10.5 7.5H20M10.5 12.2H20M10.5 16.9H17' } },
        { tag: 'circle', attrs: { cx: '5.8', cy: '12.2', r: '1.25', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M4.9 15.4l2.1 1.5-2.1 1.5' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M4 7.4l1.7 1.7 2.6-3.5' } }
    ]),
    moments: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M8.4 7.4h9v8h-9z' } },
        { tag: 'path', attrs: { d: 'M6 3.5h12A1.5 1.5 0 0 1 19.5 5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z' } },
        { tag: 'rect', attrs: { x: '7.5', y: '6.5', width: '9', height: '8', rx: '1.5' } },
        { tag: 'path', attrs: { d: 'M7.5 13.2 10.8 10l2.2 2.1 1.5-1.2 2 1.9' } },
        { tag: 'path', attrs: { d: 'M9 17.9q1.5-1.2 3 0t3 0' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M9 3.2l6.2-.6' } }
    ]),
    'image-stack': Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M8.4 7.4h9v8h-9z' } },
        { tag: 'path', attrs: { d: 'M6 3.5h12A1.5 1.5 0 0 1 19.5 5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z' } },
        { tag: 'rect', attrs: { x: '7.5', y: '6.5', width: '9', height: '8', rx: '1.5' } },
        { tag: 'path', attrs: { d: 'M7.5 13.2 10.8 10l2.2 2.1 1.5-1.2 2 1.9' } },
        { tag: 'path', attrs: { d: 'M9 17.9q1.5-1.2 3 0t3 0' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M9 3.2l6.2-.6' } }
    ]),
    gallery: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '13.9', y: '12.4', width: '7', height: '8.4', rx: '1.6' } },
        { tag: 'rect', attrs: { x: '3.8', y: '3.8', width: '7', height: '10.5', rx: '1.6' } },
        { tag: 'rect', attrs: { x: '13.2', y: '3.8', width: '7', height: '5.5', rx: '1.6' } },
        { tag: 'rect', attrs: { x: '13.2', y: '11.8', width: '7', height: '8.4', rx: '1.6' } },
        { tag: 'rect', attrs: { x: '3.8', y: '16.8', width: '7', height: '3.4', rx: '1.5' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '16.7', cy: '6.5', r: '1', fill: 'currentColor', stroke: 'none' } }
    ]),
    audios: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.2', r: '7.4' } },
        { tag: 'path', attrs: { d: 'M4.5 10v4M8.5 7v10M16.5 8v8M20 10.5v3' } },
        { tag: 'path', attrs: { d: 'M7 21.4q1.5-1.2 3 0t3 0t3 0' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M12.5 4.5v15' } }
    ]),
    waveform: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.2', r: '7.4' } },
        { tag: 'path', attrs: { d: 'M4.5 10v4M8.5 7v10M16.5 8v8M20 10.5v3' } },
        { tag: 'path', attrs: { d: 'M7 21.4q1.5-1.2 3 0t3 0t3 0' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M12.5 4.5v15' } }
    ]),
    integrations: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M7.2 8.8h10.6v3.6a5.3 5.3 0 0 1-10.6 0z' } },
        { tag: 'path', attrs: { d: 'M6.5 8h11v4a5.5 5.5 0 0 1-11 0z' } },
        { tag: 'path', attrs: { d: 'M12 17.5V19a2.5 2.5 0 0 0 2.5 2.5H19' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M9 3.5V8M15 3.5V8' } }
    ]),
    plug: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M7.2 8.8h10.6v3.6a5.3 5.3 0 0 1-10.6 0z' } },
        { tag: 'path', attrs: { d: 'M6.5 8h11v4a5.5 5.5 0 0 1-11 0z' } },
        { tag: 'path', attrs: { d: 'M12 17.5V19a2.5 2.5 0 0 0 2.5 2.5H19' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M9 3.5V8M15 3.5V8' } }
    ]),
    more: Object.freeze([
        { tag: 'circle', attrs: { cx: '5.5', cy: '12', r: '1.4', fill: 'currentColor', stroke: 'none' } },
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '1.85', fill: 'currentColor', stroke: 'none' } },
        { tag: 'circle', attrs: { cx: '18.5', cy: '12', r: '1.4', fill: 'currentColor', stroke: 'none' } }
    ]),

    // ---- BULLETS OFICIAIS DO BUJO ----
    'bullet-task': Object.freeze([
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '3.1', fill: 'currentColor', stroke: 'none' } }
    ]),
    'bullet-done': Object.freeze([
        { tag: 'path', attrs: { d: 'M7 7l10.2 10.2M17 7 6.8 17.2' } }
    ]),
    'bullet-migrated': Object.freeze([
        { tag: 'path', attrs: { d: 'M9 6l7 6-7 6' } }
    ]),
    'bullet-event': Object.freeze([
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '5' } }
    ]),
    'bullet-note': Object.freeze([
        { tag: 'path', attrs: { d: 'M7 12.2 17 11.8' } }
    ]),
    'bullet-priority': Object.freeze([
        { tag: 'path', attrs: { d: 'M12 5.4v13.2M6.4 9l11.2 6.2M17.6 8.9 6.4 15.1' } }
    ]),

    // ---- CONTROLES E ACOES GERAIS ----
    heart: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.8 20.6C8 17 5 14 5 10.6a3.9 3.9 0 0 1 7.8-1.2 3.9 3.9 0 0 1 7.8 1.2c0 3.4-3 6.4-7.8 10z' } },
        { tag: 'path', attrs: { d: 'M12 20C7 16.2 3.8 13.2 3.8 9.4A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 8.2 1.4C20.2 13.2 17 16.2 12.6 19.6' } }
    ]),
    check: Object.freeze([
        { tag: 'path', attrs: { d: 'M4.8 12.6 9.4 17.2 19.8 5.8' } }
    ]),
    x: Object.freeze([
        { tag: 'path', attrs: { d: 'M6.2 6 18 17.8M17.6 6.4 6 18' } }
    ]),
    close: Object.freeze([
        { tag: 'path', attrs: { d: 'M6.2 6 18 17.8M17.6 6.4 6 18' } }
    ]),
    plus: Object.freeze([
        { tag: 'path', attrs: { d: 'M12 5v14M5 12h14' } }
    ]),
    minus: Object.freeze([
        { tag: 'path', attrs: { d: 'M5 12h14' } }
    ]),
    'plus-circle': Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'path', attrs: { d: 'M20.3 10.2A8.5 8.5 0 1 0 20.5 12' } },
        { tag: 'path', attrs: { d: 'M12 8.5v7M8.5 12h7' } }
    ]),
    circle: Object.freeze([
        { tag: 'path', attrs: { d: 'M20.3 10.2A8.5 8.5 0 1 0 20.5 12' } }
    ]),
    'check-circle': Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.3' } },
        { tag: 'path', attrs: { d: 'M20.3 10.2A8.5 8.5 0 1 0 20.5 12' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M8 12.4l2.8 2.8L16.3 9' } }
    ]),
    square: Object.freeze([
        { tag: 'path', attrs: { d: 'M17.8 3.5H6A2.5 2.5 0 0 0 3.5 6v12A2.5 2.5 0 0 0 6 20.5h12A2.5 2.5 0 0 0 20.5 18V7.8' } }
    ]),
    'check-square': Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '4.4', y: '4.4', width: '15.8', height: '15.8', rx: '2.4' } },
        { tag: 'path', attrs: { d: 'M17.8 3.5H6A2.5 2.5 0 0 0 3.5 6v12A2.5 2.5 0 0 0 6 20.5h12A2.5 2.5 0 0 0 20.5 18V9.5' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M7.4 12.2l3 3.2L20.8 4.6' } }
    ]),
    'chevron-left': Object.freeze([
        { tag: 'path', attrs: { d: 'M15.2 5.4 8.2 12l7 6.6' } }
    ]),
    'chevron-right': Object.freeze([
        { tag: 'path', attrs: { d: 'M8.8 5.4 15.8 12l-7 6.6' } }
    ]),
    'chevron-up': Object.freeze([
        { tag: 'path', attrs: { d: 'M5.4 15.2 12 8.2l6.6 7' } }
    ]),
    'chevron-down': Object.freeze([
        { tag: 'path', attrs: { d: 'M5.4 8.8 12 15.8l6.6-7' } }
    ]),
    'arrow-right': Object.freeze([
        { tag: 'path', attrs: { d: 'M4.5 12.4Q12 11.4 18.8 12' } },
        { tag: 'path', attrs: { d: 'M13.5 6.6 19.2 12l-5.7 5.4' } }
    ]),
    'arrow-up': Object.freeze([
        { tag: 'path', attrs: { d: 'M12.4 19.5Q11.4 12 12 5.2' } },
        { tag: 'path', attrs: { d: 'M6.6 10.5 12 4.8l5.4 5.7' } }
    ]),
    'arrow-down': Object.freeze([
        { tag: 'path', attrs: { d: 'M11.6 4.5Q12.6 12 12 18.8' } },
        { tag: 'path', attrs: { d: 'M6.6 13.5 12 19.2l5.4-5.7' } }
    ]),
    'arrow-up-right': Object.freeze([
        { tag: 'path', attrs: { d: 'M6.5 17.5Q12 12.2 17.5 6.5' } },
        { tag: 'path', attrs: { d: 'M10 6.5h7.5V14' } }
    ]),
    'arrow-down-left': Object.freeze([
        { tag: 'path', attrs: { d: 'M17.5 6.5Q12 11.8 6.5 17.5' } },
        { tag: 'path', attrs: { d: 'M14 17.5H6.5V10' } }
    ]),

    // ---- STATUS, PWA E FEEDBACK ----
    info: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'path', attrs: { d: 'M20.3 10.2A8.5 8.5 0 1 0 20.5 12' } },
        { tag: 'path', attrs: { d: 'M12 11.2v5.4' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '12', cy: '7.8', r: '1.1', fill: 'currentColor', stroke: 'none' } }
    ]),
    success: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'path', attrs: { d: 'M20.3 10.2A8.5 8.5 0 1 0 20.5 12' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M8 12.4l2.8 2.8L16.3 9' } }
    ]),
    warning: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.6 5.2 4.6 19.2h16z' } },
        { tag: 'path', attrs: { d: 'M14 5.4a2 2 0 0 0-3.5 0L3.5 17.6A1.8 1.8 0 0 0 5.1 20h13.8a1.8 1.8 0 0 0 1.6-2.7l-5.3-9.3' } },
        { tag: 'path', attrs: { d: 'M12 9.8v4.2' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '12', cy: '16.9', r: '1', fill: 'currentColor', stroke: 'none' } }
    ]),
    'alert-triangle': Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.6 5.2 4.6 19.2h16z' } },
        { tag: 'path', attrs: { d: 'M14 5.4a2 2 0 0 0-3.5 0L3.5 17.6A1.8 1.8 0 0 0 5.1 20h13.8a1.8 1.8 0 0 0 1.6-2.7l-5.3-9.3' } },
        { tag: 'path', attrs: { d: 'M12 9.8v4.2' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '12', cy: '16.9', r: '1', fill: 'currentColor', stroke: 'none' } }
    ]),
    error: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'path', attrs: { d: 'M20.3 10.2A8.5 8.5 0 1 0 20.5 12' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M9 9.2l6 5.8M14.8 9l-5.8 6' } }
    ]),
    'alert-circle': Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'path', attrs: { d: 'M20.3 10.2A8.5 8.5 0 1 0 20.5 12' } },
        { tag: 'path', attrs: { d: 'M12 8.2v4.6' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '12', cy: '16.2', r: '1', fill: 'currentColor', stroke: 'none' } }
    ]),
    cloud: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M8 18.8h9.6a3.6 3.6 0 0 0 .5-7.1 5.4 5.4 0 0 0-10.3-1.4A4.2 4.2 0 0 0 8 18.8z' } },
        { tag: 'path', attrs: { d: 'M17.5 18.5H7.3a4.3 4.3 0 0 1-.4-8.6A5.8 5.8 0 0 1 18.2 8.7a3.8 3.8 0 0 1 1.6 6.8' } }
    ]),
    download: Object.freeze([
        { tag: 'path', attrs: { d: 'M12 4.2v10.5M7.5 10.6l4.5 4.3 4.5-4.3' } },
        { tag: 'path', attrs: { d: 'M4.5 15.8v2.7a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.7' } }
    ]),
    upload: Object.freeze([
        { tag: 'path', attrs: { d: 'M12 15.2V4.7M7.5 8.8 12 4.5l4.5 4.3' } },
        { tag: 'path', attrs: { d: 'M4.5 15.8v2.7a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.7' } }
    ]),
    'mobile-install': Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '7.6', y: '4.2', width: '9.8', height: '16.4', rx: '2' } },
        { tag: 'path', attrs: { d: 'M15.2 3.2H9a2 2 0 0 0-2 2v13.6a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V7.2' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M12 8.2v6M9.5 11.8l2.5 2.4 2.5-2.4' } },
        { tag: 'path', attrs: { d: 'M10.5 17.8h3' } }
    ]),
    wifi: Object.freeze([
        { tag: 'path', attrs: { d: 'M4.5 9.5a11 11 0 0 1 15 0M7.5 13a6.8 6.8 0 0 1 9 0M10.3 16.3a2.6 2.6 0 0 1 3.4 0' } },
        { tag: 'circle', attrs: { cx: '12', cy: '19', r: '1.1', fill: 'currentColor', stroke: 'none' } }
    ]),
    'wifi-off': Object.freeze([
        { tag: 'path', attrs: { d: 'M4.5 9.5a11 11 0 0 1 11-2M8.2 13.2a6.5 6.5 0 0 1 7.8.2' } },
        { tag: 'circle', attrs: { cx: '12', cy: '19', r: '1.1', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M4.5 4.8l15 14.4' } }
    ]),
    'rotate-ccw': Object.freeze([
        { tag: 'path', attrs: { d: 'M4.5 9.2h10a5.2 5.2 0 0 1 0 10.4H11' } },
        { tag: 'path', attrs: { d: 'M8.5 5.4 4.2 9.2l4.3 3.8' } }
    ]),
    undo: Object.freeze([
        { tag: 'path', attrs: { d: 'M4.5 9.2h10a5.2 5.2 0 0 1 0 10.4H11' } },
        { tag: 'path', attrs: { d: 'M8.5 5.4 4.2 9.2l4.3 3.8' } }
    ]),
    sync: Object.freeze([
        { tag: 'path', attrs: { d: 'M19.5 10.5A7.8 7.8 0 0 0 6.8 6.8L4.8 8.8M4.5 13.5a7.8 7.8 0 0 0 12.7 3.7l2-2' } },
        { tag: 'path', attrs: { d: 'M4.5 5.2v3.6h3.6M19.5 18.8v-3.6h-3.6' } }
    ]),

    // ---- DIARIO, COLECOES, HABITOS, FINANCAS, PLANOS, MIDIA, INTEGRACOES ----
    user: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '8.6', r: '3.6' } },
        { tag: 'path', attrs: { d: 'M15.6 8.4a3.7 3.7 0 1 1-1.2-2.7' } },
        { tag: 'path', attrs: { d: 'M5 19.5a7.2 7.2 0 0 1 14 0' } }
    ]),
    calendar: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M4.4 6.2h16v4.2h-16z' } },
        { tag: 'path', attrs: { d: 'M18.2 5H6a2.2 2.2 0 0 0-2.2 2.2v11.6A2.2 2.2 0 0 0 6 21h12a2.2 2.2 0 0 0 2.2-2.2V8.8' } },
        { tag: 'path', attrs: { d: 'M8.2 3.2v3.6M15.8 3.2v3.6M4 10.2h16' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '15.4', cy: '15.4', r: '1.2', fill: 'currentColor', stroke: 'none' } }
    ]),
    'calendar-ahead': Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M4.4 6.2h15.6v4H4.4z' } },
        { tag: 'path', attrs: { d: 'M17 5H5.8A2 2 0 0 0 3.8 7v11a2 2 0 0 0 2 2h8.2' } },
        { tag: 'path', attrs: { d: 'M8 3.2v3.4M15 3.2v3.4M4 10h14' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M14 16.5h6.5M17.8 13.8l2.9 2.7-2.9 2.7' } }
    ]),
    'page-lines': Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M5.8 4.4h13.2v16.4H5.8z' } },
        { tag: 'path', attrs: { d: 'M16.4 3.5H7A2.2 2.2 0 0 0 4.8 5.7v12.6A2.2 2.2 0 0 0 7 20.5h10a2.2 2.2 0 0 0 2.2-2.2V7.2' } },
        { tag: 'path', attrs: { d: 'M8.2 8.6 15.8 8M8.2 12.2l7.2-.5M8.2 15.8l5-.3' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '16.5', cy: '15.6', r: '1.1', fill: 'currentColor', stroke: 'none' } }
    ]),
    'book-stack': Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '4.8', y: '10.4', width: '15.6', height: '4.6', rx: '1.5' } },
        { tag: 'rect', attrs: { x: '4.2', y: '4.2', width: '14.5', height: '4.5', rx: '1.5' } },
        { tag: 'rect', attrs: { x: '5.5', y: '10.2', width: '14.5', height: '4.5', rx: '1.5' } },
        { tag: 'rect', attrs: { x: '3.8', y: '16.2', width: '15.5', height: '4.5', rx: '1.5' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M8.2 10.2v4.5' } }
    ]),
    sprout: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.6 12.2c0-4.4 3.4-7 7.4-7 0 4.2-3 7-7.4 7z' } },
        { tag: 'path', attrs: { d: 'M12 20V11.2' } },
        { tag: 'path', attrs: { d: 'M12 11.4c0-4.2 3.2-6.8 7.2-6.8 0 4-2.8 6.8-7.2 6.8z' } },
        { tag: 'path', attrs: { d: 'M12 14c0-3.4-2.8-5.6-6.4-5.6 0 3.3 2.5 5.6 6.4 5.6z' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M7 20.4q5-.9 10 0' } }
    ]),
    wallet: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '4.5', y: '6.8', width: '16', height: '13', rx: '2.2' } },
        { tag: 'path', attrs: { d: 'M18.2 6.2H6A2.2 2.2 0 0 0 3.8 8.4v9.4A2.2 2.2 0 0 0 6 20h12a2.2 2.2 0 0 0 2.2-2.2V9.5' } },
        { tag: 'path', attrs: { d: 'M4 8.2l11.5-3.4a1.5 1.5 0 0 1 1.9 1.4' } },
        { tag: 'path', attrs: { d: 'M15.2 11.5h5v4.2h-5a2.1 2.1 0 0 1 0-4.2z' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '17.3', cy: '13.6', r: '.95', fill: 'currentColor', stroke: 'none' } }
    ]),
    pen: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M15.2 5.2l4.2 4.2-9 9-4.2-4.2z' } },
        { tag: 'path', attrs: { d: 'M16.2 3.8a2.2 2.2 0 0 1 3.1 3.1l-9.8 9.8-5 1.2 1.2-5z' } },
        { tag: 'path', attrs: { d: 'M13.6 6.4l3.1 3.1M5.5 17.8l1.6-1.6' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M14 20h6' } }
    ]),
    pencil: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M14.8 5.8l4 4-8.8 8.8-4-4z' } },
        { tag: 'path', attrs: { d: 'M16 4a2.2 2.2 0 0 1 3.1 3.1L7.8 18.4l-4.1 1 1-4.1z' } },
        { tag: 'path', attrs: { d: 'M13.8 6.3l3.2 3.2' } }
    ]),
    trash: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M7.4 8h10l-.8 12.2H8.2z' } },
        { tag: 'path', attrs: { d: 'M4.5 7.2h15M9.2 7V4.6a1.4 1.4 0 0 1 1.4-1.4h2.8a1.4 1.4 0 0 1 1.4 1.4V7' } },
        { tag: 'path', attrs: { d: 'M6.5 7.4l.9 11.8a1.8 1.8 0 0 0 1.8 1.6h5.6a1.8 1.8 0 0 0 1.8-1.6l.8-9.5' } },
        { tag: 'path', attrs: { d: 'M10.1 11l.2 6M13.9 11l-.2 6' } }
    ]),
    film: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '6.8', y: '5', width: '11.4', height: '14.6', rx: '1.5' } },
        { tag: 'rect', attrs: { x: '3.5', y: '4.5', width: '17', height: '15', rx: '2' } },
        { tag: 'path', attrs: { d: 'M7.5 4.5v15M16.5 4.5v15M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M10.5 12h3' } }
    ]),
    bulb: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '10.6', r: '5.5' } },
        { tag: 'path', attrs: { d: 'M9.5 15.8a6 6 0 1 1 5 0v1.8a1.5 1.5 0 0 1-1.5 1.5h-2a1.5 1.5 0 0 1-1.5-1.5z' } },
        { tag: 'path', attrs: { d: 'M10 21.4h4' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M12 10.5v3.8M10.5 11.2 12 9.6l1.5 1.6' } }
    ]),
    suitcase: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '4.4', y: '7.6', width: '16.2', height: '12.4', rx: '2' } },
        { tag: 'rect', attrs: { x: '3.5', y: '7', width: '17', height: '12.5', rx: '2.2' } },
        { tag: 'path', attrs: { d: 'M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M8.5 7v12.5M15.5 7v12.5' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '12', cy: '13.2', r: '1.2', fill: 'currentColor', stroke: 'none' } }
    ]),
    folder: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M4.2 8h16.2v11.6H4.2z' } },
        { tag: 'path', attrs: { d: 'M18.4 7.5h-7.2l-2-2.5H5.2A2 2 0 0 0 3.2 7v11a2 2 0 0 0 2 2h13.6a2 2 0 0 0 2-2v-7.5' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M14 14h4' } }
    ]),
    table: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '4.4', y: '4.8', width: '16', height: '4.2', rx: '1.2' } },
        { tag: 'rect', attrs: { x: '3.5', y: '4.5', width: '17', height: '15', rx: '2' } },
        { tag: 'path', attrs: { d: 'M3.5 9.5h17M9.5 9.5v10M15 9.5v10' } }
    ]),
    bars: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '14.5', y: '5.5', width: '4.6', height: '14.2', rx: '1.2' } },
        { tag: 'path', attrs: { d: 'M4 20h16M6.5 19.5V14h3v5.5M11.2 19.5V9.5h3v10' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M16 19.5V5.5h3v14' } }
    ]),
    flag: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M6.8 5.2h11.8l-2.4 4.2 2.4 4.2H6.8z' } },
        { tag: 'path', attrs: { d: 'M6 21V4.5' } },
        { tag: 'path', attrs: { d: 'M6 5h12l-2.4 4L18 13H6' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '6', cy: '4.2', r: '1.1', fill: 'currentColor', stroke: 'none' } }
    ]),
    camera: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '4.6', y: '8', width: '15.8', height: '11.4', rx: '2' } },
        { tag: 'path', attrs: { d: 'M18.2 7.2h-2.5l-1.4-2h-4.6l-1.4 2H5.5a2 2 0 0 0-2 2v8.6a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V10.5' } },
        { tag: 'circle', attrs: { cx: '12', cy: '13.4', r: '3.3' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '17.2', cy: '10.2', r: '.95', fill: 'currentColor', stroke: 'none' } }
    ]),
    play: Object.freeze([
        { tag: 'path', attrs: { d: 'M7.5 5.8a1.4 1.4 0 0 1 2.1-1.2l9.6 6.2a1.4 1.4 0 0 1 0 2.4l-9.6 6.2a1.4 1.4 0 0 1-2.1-1.2z', fill: 'currentColor', stroke: 'none' } }
    ]),
    pause: Object.freeze([
        { tag: 'rect', attrs: { x: '6.5', y: '5.2', width: '4.2', height: '13.6', rx: '1.8', fill: 'currentColor', stroke: 'none' } },
        { tag: 'rect', attrs: { x: '13.3', y: '5.2', width: '4.2', height: '13.6', rx: '1.8', fill: 'currentColor', stroke: 'none' } }
    ]),
    timer: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '13.4', r: '7.2' } },
        { tag: 'path', attrs: { d: 'M19 10.6A7.8 7.8 0 1 0 19.8 13' } },
        { tag: 'path', attrs: { d: 'M10 3.2h4M12 3.2v2.2M12 9.4v3.8l2.6 1.8' } }
    ]),
    photos: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'path', attrs: { d: 'M12 12c0-4 2.4-6.8 4.4-5.2S16 12 12 12c4 0 6.8 2.4 5.2 4.4S12 16 12 12c0 4-2.4 6.8-4.4 5.2S8 12 12 12c-4 0-6.8-2.4-5.2-4.4S12 8 12 12' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '12', cy: '12', r: '1.6', fill: 'currentColor', stroke: 'none' } }
    ]),
    drive: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M8 18.8h9.6a3.6 3.6 0 0 0 .5-7.1 5.4 5.4 0 0 0-10.3-1.4A4.2 4.2 0 0 0 8 18.8z' } },
        { tag: 'path', attrs: { d: 'M17.5 18.5H7.3a4.3 4.3 0 0 1-.4-8.6A5.8 5.8 0 0 1 18.2 8.7a3.8 3.8 0 0 1 1.6 6.8' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M12 17V10.5M9.2 13.2 12 10.2l2.8 3' } }
    ]),
    'star-4': Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.6 4.4Q13.5 11.4 20.4 12.6Q13.5 13.5 12.6 20.4Q11.5 13.5 4.4 12.6Q11.5 11.4 12.6 4.4z' } },
        { tag: 'path', attrs: { d: 'M12 3.8Q13 11 20.2 12Q13 13 12 20.2Q11 13 3.8 12Q11 11 12 3.8z' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M18.6 3.8v3.2M17 5.4h3.2' } }
    ]),
    sparkles: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.6 4.4Q13.5 11.4 20.4 12.6Q13.5 13.5 12.6 20.4Q11.5 13.5 4.4 12.6Q11.5 11.4 12.6 4.4z' } },
        { tag: 'path', attrs: { d: 'M12 3.8Q13 11 20.2 12Q13 13 12 20.2Q11 13 3.8 12Q11 11 12 3.8z' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M18.6 3.8v3.2M17 5.4h3.2' } }
    ]),
    heartbeat: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.8 20.4C8 16.8 5 13.8 5 10.4a3.9 3.9 0 0 1 7.8-1.2 3.9 3.9 0 0 1 7.8 1.2c0 3.4-3 6.4-7.8 10z' } },
        { tag: 'path', attrs: { d: 'M12 20C7 16.2 3.8 13.2 3.8 9.4A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 8.2 1.4C20.2 13.2 17 16.2 12.6 19.6' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M6.8 12h2.4l1.4-2.5 2.2 5 1.4-2.5h2.8' } }
    ]),
    activity: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.8 20.4C8 16.8 5 13.8 5 10.4a3.9 3.9 0 0 1 7.8-1.2 3.9 3.9 0 0 1 7.8 1.2c0 3.4-3 6.4-7.8 10z' } },
        { tag: 'path', attrs: { d: 'M12 20C7 16.2 3.8 13.2 3.8 9.4A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 8.2 1.4C20.2 13.2 17 16.2 12.6 19.6' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M6.8 12h2.4l1.4-2.5 2.2 5 1.4-2.5h2.8' } }
    ]),
    clock: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'path', attrs: { d: 'M20.3 10.2A8.5 8.5 0 1 0 20.5 12' } },
        { tag: 'path', attrs: { d: 'M12 7.5v4.8l3.2 2' } }
    ]),

    // ---- MOOD TRACKER (FORMA + COR PARA FASE 5 / FOLHA DE CONTATO) ----
    'mood-4': Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '8' } },
        { tag: 'circle', layer: 'accent', attrs: { cx: '12', cy: '12', r: '5', fill: 'currentColor', stroke: 'none' } }
    ]),
    'mood-3': Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '8' } },
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '3.2', fill: 'currentColor', stroke: 'none' } }
    ]),
    'mood-2': Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '8' } },
        { tag: 'path', attrs: { d: 'M7.5 12a4.5 4.5 0 0 0 9 0z', fill: 'currentColor', stroke: 'none' } }
    ]),
    'mood-1': Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '12.6', cy: '12.6', r: '7.4' } },
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '8' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M8 12.2 16 11.8' } }
    ]),
    'mood-none': Object.freeze([
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '8', 'stroke-dasharray': '2.2 3.2' } }
    ]),

    // ---- CHAVES LEGADAS PRESERVADAS ----
    list: Object.freeze([
        { tag: 'circle', attrs: { cx: '5.5', cy: '7', r: '1.25', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M9.8 7.2 19.5 6.8' } },
        { tag: 'circle', attrs: { cx: '5.5', cy: '12', r: '1.25', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M9.8 12.2 19.5 11.8' } },
        { tag: 'circle', attrs: { cx: '5.5', cy: '17', r: '1.25', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M9.8 17.2 18.5 16.8' } }
    ]),
    'list-ul': Object.freeze([
        { tag: 'circle', attrs: { cx: '5.5', cy: '7', r: '1.25', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M9.8 7.2 19.5 6.8' } },
        { tag: 'circle', attrs: { cx: '5.5', cy: '12', r: '1.25', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M9.8 12.2 19.5 11.8' } },
        { tag: 'circle', attrs: { cx: '5.5', cy: '17', r: '1.25', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M9.8 17.2 18.5 16.8' } }
    ]),
    layers: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '7.6', y: '4.6', width: '12.6', height: '12.6', rx: '2' } },
        { tag: 'rect', attrs: { x: '7', y: '4', width: '13', height: '13', rx: '2' } },
        { tag: 'path', attrs: { d: 'M4 8.5v9.5a2 2 0 0 0 2 2h9.5' } }
    ]),
    cards: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '7.6', y: '4.6', width: '12.6', height: '12.6', rx: '2' } },
        { tag: 'rect', attrs: { x: '7', y: '4', width: '13', height: '13', rx: '2' } },
        { tag: 'path', attrs: { d: 'M4 8.5v9.5a2 2 0 0 0 2 2h9.5' } }
    ]),
    grid: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '13.9', y: '12.4', width: '7', height: '8.4', rx: '1.6' } },
        { tag: 'rect', attrs: { x: '3.8', y: '3.8', width: '7', height: '10.5', rx: '1.6' } },
        { tag: 'rect', attrs: { x: '13.2', y: '3.8', width: '7', height: '5.5', rx: '1.6' } },
        { tag: 'rect', attrs: { x: '13.2', y: '11.8', width: '7', height: '8.4', rx: '1.6' } },
        { tag: 'rect', attrs: { x: '3.8', y: '16.8', width: '7', height: '3.4', rx: '1.5' } }
    ]),
    lock: Object.freeze([
        { tag: 'rect', layer: 'wash', attrs: { x: '5', y: '11.6', width: '15.2', height: '9.4', rx: '2' } },
        { tag: 'path', attrs: { d: 'M18 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4.5' } },
        { tag: 'path', attrs: { d: 'M7.5 11V7.5a4.5 4.5 0 0 1 9 0V11' } }
    ]),
    search: Object.freeze([
        { tag: 'circle', layer: 'wash', attrs: { cx: '11.4', cy: '11.4', r: '6.2' } },
        { tag: 'path', attrs: { d: 'M17.2 9.4A6.8 6.8 0 1 0 17.5 11' } },
        { tag: 'path', attrs: { d: 'M15.8 15.8l4.7 4.7' } }
    ]),
    brain: Object.freeze([
        { tag: 'path', layer: 'wash', attrs: { d: 'M12.6 4.4Q13.5 11.4 20.4 12.6Q13.5 13.5 12.6 20.4Q11.5 13.5 4.4 12.6Q11.5 11.4 12.6 4.4z' } },
        { tag: 'path', attrs: { d: 'M12 3.8Q13 11 20.2 12Q13 13 12 20.2Q11 13 3.8 12Q11 11 12 3.8z' } },
        { tag: 'path', layer: 'accent', attrs: { d: 'M18.6 3.8v3.2M17 5.4h3.2' } }
    ])
});

const LEGACY_ICON_ALIAS = Object.freeze({
    'fa-home': 'home',
    'fa-camera-retro': 'moments',
    'fa-images': 'gallery',
    'fa-list-check': 'plans',
    'fa-book-open': 'journal',
    'fa-microphone-alt': 'audios',
    'fa-cogs': 'integrations',
    'fa-user': 'user',
    'fa-arrow-right': 'arrow-right',
    'fa-clone': 'cards',
    'fa-th': 'gallery',
    'fa-plus': 'plus',
    'fa-times': 'x',
    'fa-upload': 'upload',
    'fa-google-drive': 'drive',
    'fa-camera': 'camera',
    'fa-heart': 'heart',
    'fa-chevron-left': 'chevron-left',
    'fa-chevron-right': 'chevron-right',
    'fa-ellipsis-v': 'more',
    'fa-download': 'download',
    'fa-undo': 'rotate-ccw',
    'fa-list-ul': 'list-ul',
    'fa-plus-circle': 'plus-circle',
    'fa-check-square': 'check-square',
    'fa-square': 'square',
    'fa-pencil-alt': 'pencil',
    'fa-trash-alt': 'trash',
    'fa-play': 'play',
    'fa-pause': 'pause',
    'fa-google': 'photos',
    'fa-brain': 'star-4',
    'fa-heartbeat': 'heartbeat',
    'fa-circle-info': 'info',
    'fa-circle-check': 'success',
    'fa-triangle-exclamation': 'warning',
    'fa-circle-exclamation': 'error',
    'fa-sync': 'sync',
    'fa-wifi': 'wifi',
    'fa-mobile-install': 'mobile-install'
});

const FONT_AWESOME_STYLE_CLASSES = new Set(['fas', 'far', 'fab', 'fa-solid', 'fa-regular', 'fa-brands']);

/**
 * Resolve nome canonico de icone e classes extras a partir de um nome direto ou classe legada.
 *
 * @param {string} iconSpec
 * @returns {{ iconName: string, extraClasses: string[] }}
 */
export function parseIconSpec(iconSpec) {
    const tokens = String(iconSpec || '')
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean);

    let iconName = 'info';
    const extraClasses = [];

    for (const token of tokens) {
        if (FONT_AWESOME_STYLE_CLASSES.has(token)) continue;
        if (Object.hasOwn(ICON_DEFINITIONS, token)) {
            iconName = token;
            continue;
        }
        if (Object.hasOwn(LEGACY_ICON_ALIAS, token)) {
            iconName = LEGACY_ICON_ALIAS[token];
            continue;
        }
        extraClasses.push(token);
    }

    return { iconName, extraClasses };
}

/**
 * Cria um icone SVG inline local em camadas (wash -> ink -> accent) sem innerHTML ou estilos inline.
 * Em ambientes DOM minimos de teste sem createElementNS, cria um span compativel.
 *
 * @param {string} iconSpec
 * @param {{ className?: string, ariaHidden?: boolean, doc?: Document }} [options]
 * @returns {SVGElement|HTMLElement}
 */
export function createSvgIcon(iconSpec, { className = '', ariaHidden = true, doc = globalThis.document } = {}) {
    if (!doc) {
        throw new Error('Document nao disponivel para criar icone SVG.');
    }

    const { iconName, extraClasses } = parseIconSpec(iconSpec);
    const mergedClasses = ['app-icon', `app-icon--${iconName}`, ...extraClasses];
    if (className) {
        mergedClasses.push(...String(className).split(/\s+/).filter(Boolean));
    }
    const finalClassName = Array.from(new Set(mergedClasses)).join(' ');

    if (typeof doc.createElementNS !== 'function') {
        const fallback = doc.createElement('span');
        fallback.className = finalClassName;
        fallback.dataset.icon = iconName;
        if (ariaHidden) {
            fallback.setAttribute('aria-hidden', 'true');
        }
        return fallback;
    }

    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '24');
    svg.setAttribute('height', '24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', finalClassName);
    svg.setAttribute('data-icon', iconName);
    if (ariaHidden) {
        svg.setAttribute('aria-hidden', 'true');
    }

    const shapes = ICON_DEFINITIONS[iconName] || ICON_DEFINITIONS.info;
    const washShapes = [];
    const inkShapes = [];
    const accentShapes = [];

    for (const shape of shapes) {
        if (shape.layer === 'wash') {
            washShapes.push(shape);
        } else if (shape.layer === 'accent') {
            accentShapes.push(shape);
        } else {
            inkShapes.push(shape);
        }
    }

    for (const shape of [...washShapes, ...inkShapes, ...accentShapes]) {
        const node = doc.createElementNS(SVG_NS, shape.tag);
        if (shape.layer === 'wash') {
            node.setAttribute('class', 'ic-wash');
        } else if (shape.layer === 'accent') {
            node.setAttribute('class', 'ic-accent');
        }
        for (const [attr, value] of Object.entries(shape.attrs)) {
            if (shape.layer === 'wash' && attr === 'stroke') continue;
            node.setAttribute(attr, value);
        }
        svg.appendChild(node);
    }

    return svg;
}

/**
 * Substitui marcadores [data-icon] em templates carregados por icones SVG inline locais.
 *
 * @param {Element|Document|null|undefined} root
 * @param {Document} [doc]
 */
export function hydrateIcons(root = globalThis.document, doc = root?.ownerDocument || globalThis.document) {
    if (!root || typeof root.querySelectorAll !== 'function' || !doc) return 0;

    const slots = Array.from(root.querySelectorAll('[data-icon]'));
    let hydrated = 0;

    for (const slot of slots) {
        if (slot.tagName && slot.tagName.toLowerCase() === 'svg') continue;
        const iconName = slot.getAttribute('data-icon');
        if (!iconName) continue;

        const extraClass = (slot.getAttribute('class') || '')
            .split(/\s+/)
            .filter((cls) => cls && cls !== 'app-icon-slot')
            .join(' ');
        const ariaHidden = slot.getAttribute('aria-hidden') !== 'false';
        const svg = createSvgIcon(iconName, { className: extraClass, ariaHidden, doc });

        if (typeof slot.replaceWith === 'function') {
            slot.replaceWith(svg);
        } else if (slot.parentNode && typeof slot.parentNode.replaceChild === 'function') {
            slot.parentNode.replaceChild(svg, slot);
        }
        hydrated += 1;
    }

    return hydrated;
}
