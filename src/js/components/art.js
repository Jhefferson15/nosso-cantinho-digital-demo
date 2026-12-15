const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Definicoes vetoriais de vinhetas e composicoes de caderno (viewBox padrao 96x72).
 * Camadas semanticas: wash (mancha de aquarela sem contorno), terra (mancha terracota),
 * ochre (mancha mostarda), padrao (traco de tinta currentColor), accent (detalhe em terracota).
 */
export const ART_DEFINITIONS = Object.freeze({
    'empty-log': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'path', layer: 'wash', attrs: { d: 'M24 14h38l4 46-40-1z' } },
            { tag: 'rect', layer: 'ochre', attrs: { x: '66', y: '22', width: '9', height: '30', rx: '2', transform: 'rotate(11 70 37)' } },
            { tag: 'path', attrs: { d: 'M20 12h42v48H20z' } },
            { tag: 'path', attrs: { d: 'M30 24h22M30 34h18M30 44h12' } },
            { tag: 'circle', layer: 'accent', attrs: { cx: '26', cy: '24', r: '2.2', fill: 'currentColor', stroke: 'none' } },
            { tag: 'path', attrs: { d: 'M71 19l5 2-6 33-4 4-1-5z' } },
            { tag: 'path', attrs: { d: 'M69 24l5 1.8' } }
        ])
    }),
    'empty-habits': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'circle', layer: 'wash', attrs: { cx: '49', cy: '38', r: '18' } },
            { tag: 'path', layer: 'terra', attrs: { d: 'M34 38h28v13a12 12 0 0 1-12 12h-4a12 12 0 0 1-12-12z' } },
            { tag: 'path', attrs: { d: 'M32 37h30v12a13 13 0 0 1-13 13h-4a13 13 0 0 1-13-13z' } },
            { tag: 'path', attrs: { d: 'M62 41h4a4 4 0 0 1 0 8h-4' } },
            { tag: 'path', attrs: { d: 'M47 37V22' } },
            { tag: 'path', attrs: { d: 'M47 26c-7-1-11-6-10-11 6 0 10 4 10 11z' } },
            { tag: 'path', attrs: { d: 'M47 23c6-1 10-5 10-10-6 0-10 4-10 10z' } },
            { tag: 'path', layer: 'accent', attrs: { d: 'M36 42h20' } }
        ])
    }),
    'empty-collections': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'rect', layer: 'wash', attrs: { x: '24', y: '20', width: '48', height: '14', rx: '3' } },
            { tag: 'rect', layer: 'ochre', attrs: { x: '26', y: '38', width: '46', height: '13', rx: '3' } },
            { tag: 'rect', attrs: { x: '22', y: '18', width: '48', height: '13', rx: '3', transform: 'rotate(-2 46 24)' } },
            { tag: 'rect', attrs: { x: '24', y: '32', width: '48', height: '13', rx: '3', transform: 'rotate(1 48 38)' } },
            { tag: 'rect', attrs: { x: '22', y: '46', width: '48', height: '13', rx: '3' } },
            { tag: 'path', attrs: { d: 'M32 18v13M34 32v13M32 46v13' } },
            { tag: 'path', layer: 'accent', attrs: { d: 'M57 59v7l3-2.5 3 2.5v-7' } }
        ])
    }),
    'empty-collection-items': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'path', layer: 'wash', attrs: { d: 'M24 30h48v28H24z' } },
            { tag: 'path', layer: 'terra', attrs: { d: 'M38 14h22v8H38z', transform: 'rotate(-4 49 18)' } },
            { tag: 'path', attrs: { d: 'M24 30h48v26a2 2 0 0 1-2 2H26a2 2 0 0 1-2-2z' } },
            { tag: 'path', attrs: { d: 'M24 30l-6-10h60l-6 10' } },
            { tag: 'path', attrs: { d: 'M42 38h12' } },
            { tag: 'circle', layer: 'accent', attrs: { cx: '48', cy: '23', r: '2.2', fill: 'currentColor', stroke: 'none' } }
        ])
    }),
    'empty-finances': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'rect', layer: 'wash', attrs: { x: '20', y: '24', width: '46', height: '32', rx: '4' } },
            { tag: 'circle', layer: 'ochre', attrs: { cx: '72', cy: '47', r: '10' } },
            { tag: 'rect', attrs: { x: '18', y: '22', width: '46', height: '32', rx: '3' } },
            { tag: 'path', attrs: { d: 'M18 24l23 16 23-16' } },
            { tag: 'circle', attrs: { cx: '70', cy: '45', r: '10' } },
            { tag: 'path', layer: 'accent', attrs: { d: 'M70 40v10M67.5 43h5' } }
        ])
    }),
    'empty-plans': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'path', layer: 'wash', attrs: { d: 'M18 52c16-14 28-4 40-16s18-16 20-18v38H18z' } },
            { tag: 'path', attrs: { d: 'M18 54c12-10 22-3 32-11s14-14 22-18', 'stroke-dasharray': '4 4' } },
            { tag: 'path', attrs: { d: 'M70 16v36' } },
            { tag: 'path', layer: 'accent', attrs: { d: 'M70 16l13 4.5L70 25z' } },
            { tag: 'circle', attrs: { cx: '18', cy: '54', r: '2.5', fill: 'currentColor', stroke: 'none' } }
        ])
    }),
    'empty-moments': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'rect', layer: 'wash', attrs: { x: '31', y: '18', width: '36', height: '42', rx: '3', transform: 'rotate(2 49 39)' } },
            { tag: 'path', layer: 'terra', attrs: { d: 'M38 10h20v6H38z', transform: 'rotate(-4 48 13)' } },
            { tag: 'rect', attrs: { x: '29', y: '15', width: '38', height: '45', rx: '3', transform: 'rotate(-2 48 37)' } },
            { tag: 'rect', attrs: { x: '34', y: '21', width: '28', height: '24', rx: '1.5', transform: 'rotate(-2 48 33)' } },
            { tag: 'path', layer: 'accent', attrs: { d: 'M72 20c.8 2.8 2.8 4.8 5.6 5.6-2.8.8-4.8 2.8-5.6 5.6-.8-2.8-2.8-4.8-5.6-5.6 2.8-.8 4.8-2.8 5.6-5.6z' } }
        ])
    }),
    'empty-gallery': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'rect', layer: 'wash', attrs: { x: '26', y: '24', width: '46', height: '34', rx: '3' } },
            { tag: 'path', attrs: { d: 'M32 23l16-11 16 11' } },
            { tag: 'rect', attrs: { x: '24', y: '23', width: '48', height: '35', rx: '3' } },
            { tag: 'rect', attrs: { x: '31', y: '29', width: '34', height: '23', rx: '1.5' } },
            { tag: 'circle', layer: 'accent', attrs: { cx: '48', cy: '12', r: '2.4', fill: 'currentColor', stroke: 'none' } }
        ])
    }),
    'empty-audios': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'circle', layer: 'wash', attrs: { cx: '48', cy: '36', r: '18' } },
            { tag: 'path', attrs: { d: 'M28 40v-5a20 20 0 0 1 40 0v5' } },
            { tag: 'rect', attrs: { x: '24', y: '38', width: '8', height: '14', rx: '4' } },
            { tag: 'rect', attrs: { x: '64', y: '38', width: '8', height: '14', rx: '4' } },
            { tag: 'path', layer: 'accent', attrs: { d: 'M37 44q5.5-7 11 0t11 0' } }
        ])
    }),
    'empty-404': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'path', layer: 'wash', attrs: { d: 'M24 20h48v34H24z' } },
            { tag: 'path', attrs: { d: 'M20 20l18-5 20 5 18-5v38l-18 5-20-5-18 5z' } },
            { tag: 'path', attrs: { d: 'M38 15v38M58 20v38' } },
            { tag: 'circle', layer: 'accent', attrs: { cx: '48', cy: '34', r: '4.5' } }
        ])
    }),
    'empty-gratitude': Object.freeze({
        viewBox: '0 0 96 72',
        shapes: Object.freeze([
            { tag: 'path', layer: 'ochre', attrs: { d: 'M27 14h42l2 46-42-1z' } },
            { tag: 'path', layer: 'terra', attrs: { d: 'M37 8h20v6H37z', transform: 'rotate(-3 47 11)' } },
            { tag: 'rect', attrs: { x: '24', y: '12', width: '44', height: '48', rx: '3' } },
            { tag: 'circle', layer: 'accent', attrs: { cx: '32', cy: '25', r: '2.2', fill: 'currentColor', stroke: 'none' } },
            { tag: 'circle', attrs: { cx: '32', cy: '36', r: '2.2' } },
            { tag: 'circle', attrs: { cx: '32', cy: '47', r: '2.2' } },
            { tag: 'path', attrs: { d: 'M39 25h21M39 36h18M39 47h15', 'stroke-dasharray': '3 3' } }
        ])
    }),
    'login-mesa-de-dois': Object.freeze({
        viewBox: '0 0 240 280',
        shapes: Object.freeze([
            // Fita washi rasgada + manchas de aquarela fora do registro
            { tag: 'path', layer: 'wash', attrs: { d: 'M46 98h146l6 112-154-2z' } },
            { tag: 'path', layer: 'wash', attrs: { d: 'M144 26h54v14h-54z', transform: 'rotate(-6 171 33)' } },
            { tag: 'circle', layer: 'terra', attrs: { cx: '78', cy: '62', r: '23' } },
            { tag: 'circle', layer: 'ochre', attrs: { cx: '132', cy: '66', r: '21' } },
            // Duas xicaras com vapor leve (dualidade sem rostos)
            { tag: 'circle', attrs: { cx: '74', cy: '58', r: '20' } },
            { tag: 'path', attrs: { d: 'M94 53h7a4 4 0 0 1 0 10h-7' } },
            { tag: 'circle', attrs: { cx: '74', cy: '58', r: '13' } },
            { tag: 'circle', attrs: { cx: '128', cy: '62', r: '18.5' } },
            { tag: 'path', attrs: { d: 'M109.5 58h-6.5a4 4 0 0 0 0 9h6.5' } },
            { tag: 'circle', attrs: { cx: '128', cy: '62', r: '12' } },
            { tag: 'path', layer: 'accent', attrs: { d: 'M68 28c-3-4 3-7 0-11M78 26c-3-4 3-7 0-11M123 33c-3-4 3-7 0-10' } },
            // Ramo botanico no copinho
            { tag: 'rect', layer: 'wash', attrs: { x: '166', y: '56', width: '24', height: '30', rx: '6' } },
            { tag: 'path', attrs: { d: 'M165 60h24v22a6 6 0 0 1-6 6h-12a6 6 0 0 1-6-6z' } },
            { tag: 'path', attrs: { d: 'M177 74V43M177 56c-8-2-12-7-10-13 6 1 10 6 10 13zM177 52c8-2 12-7 10-13-6 1-10 6-10 13z' } },
            { tag: 'circle', layer: 'accent', attrs: { cx: '170', cy: '44', r: '2.5', fill: 'currentColor', stroke: 'none' } },
            { tag: 'circle', layer: 'accent', attrs: { cx: '185', cy: '49', r: '2.2', fill: 'currentColor', stroke: 'none' } },
            // Caderno aberto pontilhado + duas canetas cruzadas
            { tag: 'path', attrs: { d: 'M42 114a10 10 0 0 1 10-10h68v104H52a10 10 0 0 0-10 10z' } },
            { tag: 'path', attrs: { d: 'M198 114a10 10 0 0 0-10-10h-68v104h68a10 10 0 0 1 10 10z' } },
            { tag: 'path', attrs: { d: 'M58 128h46M58 144h42M58 160h36M134 128h46M134 144h38' } },
            { tag: 'path', attrs: { d: 'M134 160h26M134 176h34', 'stroke-dasharray': '2 6' } },
            { tag: 'path', layer: 'accent', attrs: { d: 'M164 208v18l6-5 6 5v-18' } },
            // Duas canetas cruzadas sobre o caderno
            { tag: 'path', attrs: { d: 'M78 196l92-26 5 9-92 26-8-1z' } },
            { tag: 'path', layer: 'ochre', attrs: { d: 'M98 158l82 54-5 7-82-54z' } },
            { tag: 'path', attrs: { d: 'M96 158l84 55-5 8-84-55-5-8z' } }
        ])
    })
});

/**
 * Cria um SVG vetorial de vinheta / composicao de caderno com 3 camadas (wash/ink/accent).
 *
 * @param {string} artSpec
 * @param {{ className?: string, ariaHidden?: boolean, doc?: Document }} [options]
 * @returns {Element}
 */
export function createArt(artSpec, { className = '', ariaHidden = true, doc = globalThis.document } = {}) {
    const def = ART_DEFINITIONS[artSpec] || ART_DEFINITIONS['empty-log'];
    const viewBox = def.viewBox || '0 0 96 72';
    const shapes = Array.isArray(def.shapes) ? def.shapes : [];

    if (!doc || typeof doc.createElementNS !== 'function') {
        const fallback = doc.createElement('span');
        fallback.className = `app-art app-art--${artSpec} ${className}`.trim();
        fallback.dataset.art = artSpec;
        if (ariaHidden) {
            fallback.setAttribute('aria-hidden', 'true');
        }
        return fallback;
    }

    const svg = doc.createElementNS(SVG_NS, 'svg');
    const cls = ['app-art', `app-art--${artSpec}`, className].filter(Boolean).join(' ');
    svg.setAttribute('class', cls);
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('focusable', 'false');
    if (ariaHidden) {
        svg.setAttribute('aria-hidden', 'true');
    }

    for (const shape of shapes) {
        const node = doc.createElementNS(SVG_NS, shape.tag);
        if (shape.layer === 'wash') {
            node.setAttribute('class', 'art-wash');
            node.setAttribute('stroke', 'none');
        } else if (shape.layer === 'terra') {
            node.setAttribute('class', 'art-wash art-wash--terra');
            node.setAttribute('stroke', 'none');
        } else if (shape.layer === 'ochre') {
            node.setAttribute('class', 'art-wash art-wash--ochre');
            node.setAttribute('stroke', 'none');
        } else if (shape.layer === 'accent') {
            node.setAttribute('class', 'art-accent');
        }
        for (const [attr, value] of Object.entries(shape.attrs || {})) {
            node.setAttribute(attr, String(value));
        }
        svg.appendChild(node);
    }

    return svg;
}

/**
 * Hidrata slots [data-art] declarativos em templates HTML.
 *
 * @param {Element|Document|null|undefined} root
 * @param {Document} [doc]
 */
export function hydrateArt(root = globalThis.document, doc = root?.ownerDocument || globalThis.document) {
    if (!root || typeof root.querySelectorAll !== 'function' || !doc) return 0;

    const slots = Array.from(root.querySelectorAll('[data-art]'));
    let hydrated = 0;

    for (const slot of slots) {
        if (slot.tagName && slot.tagName.toLowerCase() === 'svg') continue;
        const artName = slot.getAttribute('data-art');
        if (!artName) continue;

        const extraClass = (slot.getAttribute('class') || '')
            .split(/\s+/)
            .filter((cls) => cls && cls !== 'app-art-slot')
            .join(' ');
        const ariaHidden = slot.getAttribute('aria-hidden') !== 'false';
        const svg = createArt(artName, { className: extraClass, ariaHidden, doc });

        if (typeof slot.replaceWith === 'function') {
            slot.replaceWith(svg);
        } else if (slot.parentNode && typeof slot.parentNode.replaceChild === 'function') {
            slot.parentNode.replaceChild(svg, slot);
        }
        hydrated += 1;
    }

    return hydrated;
}
