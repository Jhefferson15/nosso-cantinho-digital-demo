import { createEventScope } from '../core/lifecycle.js';
import { initGalleryView } from './gallery-view.js';
import { initModal } from './modal.js';
import { momentsService } from './moments-service.js';

function updateMomentsSubtitle() {
    const subtitle = document.getElementById('moments-count-subtitle');
    if (!subtitle) return;
    const count = momentsService.getMoments().length;
    subtitle.textContent = `${count} ${count === 1 ? 'momento' : 'momentos'}`;
}

export function initMomentsPage({ signal } = {}) {
    const scope = createEventScope(signal);

    initModal({ signal: scope.signal });
    initGalleryView({ signal: scope.signal });
    updateMomentsSubtitle();

    scope.on(document, 'momentsUpdated', () => {
        initGalleryView({ signal: scope.signal });
        updateMomentsSubtitle();
    });

    momentsService.subscribe(
        () => {
            initGalleryView({ signal: scope.signal });
            updateMomentsSubtitle();
        },
        { signal: scope.signal }
    );

    return scope.dispose;
}
