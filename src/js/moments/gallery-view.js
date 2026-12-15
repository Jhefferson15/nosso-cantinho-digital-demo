import { openMediaViewer } from '../components/media-viewer.js';
import { createSafeMediaImage, renderRichEmptyState } from '../components/ui-shared.js';
import { clearElement, createElement, renderEmptyState } from '../core/dom-helpers.js';
import { MOMENT_DEFAULTS } from '../core/moments-logic.js';
import { momentsService } from './moments-service.js';

function triggerAddMoment() {
    const desktopBtn = document.getElementById('desktop-add-moment-btn');
    const appFab = document.getElementById('app-fab');
    if (appFab && !appFab.hidden) {
        appFab.click();
    } else if (desktopBtn) {
        desktopBtn.click();
    }
}

export function initGalleryView({ signal } = {}) {
    const galleryView = document.getElementById('gallery-view');
    if (!galleryView) return;

    const moments = momentsService.getMoments();
    clearElement(galleryView);

    if (moments.length === 0) {
        const emptyWrap = createElement('div', { className: 'ui-card moments-gallery-empty' });
        const rendered = renderRichEmptyState(emptyWrap, {
            iconName: 'image-stack',
            artName: 'empty-moments',
            handPhrase: 'O primeiro momento merece uma foto.',
            title: 'Nenhum momento ainda',
            text: 'Adicione uma foto para visualizar na grade.',
            actionLabel: 'Novo momento',
            onAction: triggerAddMoment
        });
        if (rendered) {
            galleryView.replaceChildren(emptyWrap);
        } else {
            renderEmptyState(galleryView, 'p', 'all-seen', MOMENT_DEFAULTS.emptyMessage);
        }
        return;
    }

    const viewerItems = moments.map((moment) => ({
        src: moment.imageUrl,
        alt: moment.caption || MOMENT_DEFAULTS.fallbackAlt,
        caption: moment.caption || MOMENT_DEFAULTS.fallbackCaption
    }));

    const fragment = document.createDocumentFragment();
    moments.forEach((moment, index) => {
        const img = createSafeMediaImage({
            src: moment.imageUrl,
            alt: moment.caption || MOMENT_DEFAULTS.fallbackAlt,
            className: 'gallery-item-img'
        });
        if (!img) return;
        img.setAttribute('loading', 'lazy');

        const thumb = createElement('span', {
            className: 'gallery-item-thumb',
            children: [img]
        });

        const caption = createElement('span', {
            className: 'gallery-item-caption',
            text: moment.caption || MOMENT_DEFAULTS.fallbackCaption
        });

        const button = createElement('button', {
            className: 'gallery-item',
            dataset: { index },
            attrs: {
                type: 'button',
                'aria-label': `Ampliar momento: ${moment.caption || MOMENT_DEFAULTS.fallbackCaption}`
            },
            children: [thumb, caption]
        });

        button.addEventListener(
            'click',
            () => {
                openMediaViewer({
                    items: viewerItems,
                    startIndex: index,
                    triggerEl: button
                });
            },
            signal ? { signal } : undefined
        );

        fragment.appendChild(button);
    });

    galleryView.replaceChildren(fragment);
}
