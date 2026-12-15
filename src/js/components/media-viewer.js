import { resolveLightboxKeyAction } from '../core/a11y-logic.js';
import { createElement } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { sanitizeMediaUrl } from '../core/sanitize-logic.js';
import { createSvgIcon } from './icons.js';
import { createModalController } from './modal-a11y.js';

const viewerInstances = new WeakMap();

function buildMediaViewerDom(doc) {
    const counterEl = createElement(
        'p',
        {
            className: 'media-viewer-counter tabular-nums',
            text: '1 de 1',
            attrs: { id: 'media-viewer-counter' }
        },
        doc
    );

    const closeBtn = createElement(
        'button',
        {
            className: 'media-viewer-btn media-viewer-close',
            attrs: {
                type: 'button',
                id: 'media-viewer-close',
                'aria-label': 'Fechar visualizador'
            },
            children: [createSvgIcon('x', { className: 'icon--20', doc })]
        },
        doc
    );

    const topBar = createElement(
        'div',
        {
            className: 'media-viewer-top',
            children: [counterEl, closeBtn]
        },
        doc
    );

    const imgEl = createElement(
        'img',
        {
            className: 'media-viewer-img',
            attrs: {
                id: 'media-viewer-img',
                src: './assets/img/momentos/momento-1.webp',
                alt: ''
            }
        },
        doc
    );

    const stageEl = createElement(
        'div',
        {
            className: 'media-viewer-stage',
            attrs: { id: 'media-viewer-stage' },
            children: [
                createElement(
                    'figure',
                    {
                        className: 'media-viewer-figure',
                        children: [imgEl]
                    },
                    doc
                )
            ]
        },
        doc
    );

    const captionEl = createElement(
        'p',
        {
            className: 'media-viewer-caption',
            attrs: { id: 'media-viewer-caption' }
        },
        doc
    );

    const prevBtn = createElement(
        'button',
        {
            className: 'media-viewer-btn',
            attrs: {
                type: 'button',
                id: 'media-viewer-prev',
                'aria-label': 'Imagem anterior'
            },
            children: [createSvgIcon('chevron-left', { className: 'icon--20', doc })]
        },
        doc
    );

    const nextBtn = createElement(
        'button',
        {
            className: 'media-viewer-btn',
            attrs: {
                type: 'button',
                id: 'media-viewer-next',
                'aria-label': 'Próxima imagem'
            },
            children: [createSvgIcon('chevron-right', { className: 'icon--20', doc })]
        },
        doc
    );

    const bottomBar = createElement(
        'div',
        {
            className: 'media-viewer-bottom',
            children: [
                captionEl,
                createElement('div', { className: 'media-viewer-nav', children: [prevBtn, nextBtn] }, doc)
            ]
        },
        doc
    );

    const viewer = createElement(
        'div',
        {
            className: 'media-viewer hidden',
            attrs: {
                id: 'media-viewer',
                role: 'dialog',
                'aria-modal': 'true',
                'aria-labelledby': 'media-viewer-caption',
                'aria-hidden': 'true'
            },
            children: [topBar, stageEl, bottomBar]
        },
        doc
    );

    doc.body?.appendChild(viewer);

    return {
        viewer,
        stageEl,
        imgEl,
        captionEl,
        counterEl,
        closeBtn,
        prevBtn,
        nextBtn
    };
}

function getOrCreateMediaViewer(doc) {
    const existing = doc.getElementById('media-viewer');
    const cached = viewerInstances.get(doc);
    if (cached && existing === cached.viewer) {
        return cached;
    }

    const els = existing
        ? {
            viewer: existing,
            stageEl: doc.getElementById('media-viewer-stage'),
            imgEl: doc.getElementById('media-viewer-img'),
            captionEl: doc.getElementById('media-viewer-caption'),
            counterEl: doc.getElementById('media-viewer-counter'),
            closeBtn: doc.getElementById('media-viewer-close') || existing.querySelector('.media-viewer-close'),
            prevBtn: doc.getElementById('media-viewer-prev'),
            nextBtn: doc.getElementById('media-viewer-next')
        }
        : buildMediaViewerDom(doc);

    const scope = createEventScope();
    let currentItems = [];
    let currentIndex = 0;

    function showAt(index) {
        if (currentItems.length === 0) return;
        const safeIndex = ((index % currentItems.length) + currentItems.length) % currentItems.length;
        currentIndex = safeIndex;
        const item = currentItems[safeIndex];

        if (els.imgEl) {
            const safeSrc = sanitizeMediaUrl(item.src);
            if (safeSrc) {
                els.imgEl.setAttribute('src', safeSrc);
            } else {
                els.imgEl.removeAttribute('src');
            }
            els.imgEl.setAttribute('alt', item.alt || item.caption || 'Imagem ampliada');
        }

        if (els.captionEl) {
            els.captionEl.textContent = item.caption || item.alt || '';
        }

        if (els.counterEl) {
            els.counterEl.textContent = `${safeIndex + 1} de ${currentItems.length}`;
        }

        const single = currentItems.length <= 1;
        if (els.prevBtn) els.prevBtn.disabled = single;
        if (els.nextBtn) els.nextBtn.disabled = single;
    }

    const modalController = createModalController({
        modalElement: els.viewer,
        closeButton: els.closeBtn,
        closeOnBackdrop: true,
        openClass: 'is-open',
        hiddenClass: 'hidden',
        signal: scope.signal,
        onKeyDown: (event) => {
            const action = resolveLightboxKeyAction(event.key);
            if (action === 'prev') {
                event.preventDefault();
                showAt(currentIndex - 1);
            } else if (action === 'next') {
                event.preventDefault();
                showAt(currentIndex + 1);
            }
        }
    });

    if (els.prevBtn) {
        scope.on(els.prevBtn, 'click', () => showAt(currentIndex - 1));
    }

    if (els.nextBtn) {
        scope.on(els.nextBtn, 'click', () => showAt(currentIndex + 1));
    }

    if (els.stageEl) {
        scope.on(els.stageEl, 'click', (event) => {
            if (event.target === els.stageEl) {
                modalController.close({ restoreFocus: true });
            }
        });

        let touchStartX = null;
        scope.on(
            els.stageEl,
            'touchstart',
            (event) => {
                touchStartX = event.touches?.[0]?.clientX ?? null;
            },
            { passive: true }
        );
        scope.on(els.stageEl, 'touchend', (event) => {
            if (touchStartX === null || currentItems.length <= 1) return;
            const endX = event.changedTouches?.[0]?.clientX;
            const startX = touchStartX;
            touchStartX = null;
            if (typeof endX !== 'number') return;
            const deltaX = endX - startX;
            if (Math.abs(deltaX) >= 48) {
                showAt(deltaX < 0 ? currentIndex + 1 : currentIndex - 1);
            }
        });
    }

    const instance = {
        ...els,
        open({ items = [], startIndex = 0, triggerEl = null } = {}) {
            if (!Array.isArray(items) || items.length === 0) return;
            currentItems = items;
            showAt(startIndex);
            modalController.open({
                returnFocusTo: triggerEl,
                initialFocus: els.closeBtn || els.viewer
            });
        },
        close(opts) {
            modalController.close(opts);
        },
        showAt,
        isOpen: () => modalController.isOpen(),
        destroy() {
            scope.dispose();
            modalController.destroy();
            viewerInstances.delete(doc);
        }
    };

    viewerInstances.set(doc, instance);
    return instance;
}

/**
 * Abre o visualizador de midia compartilhado no shell (#media-viewer).
 *
 * @param {{
 *   items: Array<{ src: string, alt?: string, caption?: string }>,
 *   startIndex?: number,
 *   triggerEl?: HTMLElement|null,
 *   doc?: Document
 * }} options
 */
export function openMediaViewer({
    items = [],
    startIndex = 0,
    triggerEl = null,
    doc = globalThis.document
} = {}) {
    if (!doc || !Array.isArray(items) || items.length === 0) return null;
    const instance = getOrCreateMediaViewer(doc);
    instance.open({ items, startIndex, triggerEl });
    return instance;
}
