const ALLOWED_FILTERS = new Set(['all', 'responsivo', 'bujo', 'momentos', 'galeria', 'planos']);
const SAFE_ASSET_SUBPATH_PATTERN = /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(?:svg|png|jpe?g|webp|avif)$/i;

/**
 * Valida se o caminho de asset pertence estritamente ao diretorio local permitido.
 *
 * @param {string} rawPath
 * @returns {string}
 */
export function isSafeLocalAssetPath(rawPath) {
    if (typeof rawPath !== 'string') return '';
    const trimmed = rawPath.trim();
    const prefix = trimmed.startsWith('../../assets/')
        ? '../../assets/'
        : (trimmed.startsWith('./assets/') ? './assets/' : '');
    if (!prefix) return '';

    const subPath = trimmed.slice(prefix.length);
    if (!SAFE_ASSET_SUBPATH_PATTERN.test(subPath)) {
        return '';
    }
    return trimmed;
}

/**
 * Calcula o proximo indice circular em colecoes do lightbox.
 *
 * @param {number} currentIndex
 * @param {number} total
 * @param {number} delta
 * @returns {number}
 */
export function computeNextIndex(currentIndex, total, delta) {
    if (!Number.isInteger(total) || total <= 0) return -1;
    const base = Number.isInteger(currentIndex) && currentIndex >= 0 ? currentIndex : 0;
    return (base + delta + total) % total;
}

/**
 * Filtra os cartoes de captura visual por categoria e atualiza controles e live region.
 *
 * @param {object} params
 * @param {Array<Element>} params.cards
 * @param {Array<Element>} params.buttons
 * @param {Element|null} params.statusElement
 * @param {string} params.category
 * @returns {number} Quantidade de cartoes visiveis
 */
export function applyCaptureFilter({ cards, buttons, statusElement, category }) {
    const activeCategory = ALLOWED_FILTERS.has(category) ? category : 'all';
    let visibleCount = 0;

    for (const card of cards) {
        const cardCategory = card.getAttribute('data-category') || '';
        const shouldShow = activeCategory === 'all' || cardCategory === activeCategory;
        card.hidden = !shouldShow;
        if (shouldShow) {
            visibleCount += 1;
        }
    }

    for (const btn of buttons) {
        const isSelected = (btn.getAttribute('data-filter') || '') === activeCategory;
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        if (btn.classList) {
            btn.classList.toggle('is-active', isSelected);
        }
    }

    if (statusElement) {
        if (activeCategory === 'all') {
            statusElement.textContent = `Exibindo todos os ${visibleCount} blocos de capturas visuais.`;
        } else if (visibleCount === 1) {
            statusElement.textContent = 'Exibindo 1 bloco de capturas para o filtro selecionado.';
        } else {
            statusElement.textContent = `Exibindo ${visibleCount} blocos de capturas para o filtro selecionado.`;
        }
    }

    return visibleCount;
}

/**
 * Sincroniza indicador ativo e aria-current entre links de navegacao da vitrine.
 *
 * @param {object} params
 * @param {Array<Element>} params.links
 * @param {Element|null} params.moreButton
 * @param {Array<Element>} [params.moreLinks]
 * @param {string} params.sectionId
 * @param {Window|null} [params.win]
 */
export function setActiveNavTarget({ links, moreButton = null, moreLinks = [], sectionId, win = null }) {
    if (!sectionId) return;
    for (const link of links) {
        const isCurrent = link.getAttribute('data-nav-target') === sectionId;
        if (link.classList) {
            link.classList.toggle('is-active', isCurrent);
        }
        if (isCurrent) {
            link.setAttribute('aria-current', 'location');
        } else if (typeof link.removeAttribute === 'function') {
            link.removeAttribute('aria-current');
        }
    }

    if (moreButton && moreButton.classList) {
        const hasVisibleActiveInMore = moreLinks.some((link) => {
            if (link.getAttribute('data-nav-target') !== sectionId) return false;
            if (win && typeof win.getComputedStyle === 'function') {
                return win.getComputedStyle(link).display !== 'none';
            }
            return true;
        });
        moreButton.classList.toggle('is-active', hasVisibleActiveInMore);
    }
}

/**
 * Inicializa os filtros de capturas, navegacao responsiva, scrollspy e lightbox acessivel da vitrine.
 *
 * @param {Document} [doc]
 * @returns {{ destroy: () => void } | null}
 */
export function initShowcase(doc = typeof document !== 'undefined' ? document : null) {
    if (!doc) return null;

    const controller = new AbortController();
    const { signal } = controller;
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);

    const setDialogScrollLock = (locked) => {
        if (doc.body && doc.body.classList) {
            doc.body.classList.toggle('has-dialog', locked);
        }
    };

    const filterButtons = Array.from(doc.querySelectorAll('.filter-btn'));
    const captureCards = Array.from(doc.querySelectorAll('.capture-card'));
    const filterStatus = doc.getElementById('filter-status');

    for (const button of filterButtons) {
        button.addEventListener(
            'click',
            () => {
                const category = button.getAttribute('data-filter') || 'all';
                applyCaptureFilter({
                    cards: captureCards,
                    buttons: filterButtons,
                    statusElement: filterStatus,
                    category
                });
            },
            { signal }
        );
    }

    // ---- NAVEGACAO RESPONSIVA: GAVETA MOBILE + POPOVER "MAIS" + SCROLLSPY ----
    const navTargets = Array.from(doc.querySelectorAll('[data-nav-target]'));
    const menuBtn = doc.getElementById('showcase-menu-btn');
    const drawer = doc.getElementById('showcase-nav-drawer');
    const drawerCloseBtn = doc.getElementById('showcase-drawer-close');
    const drawerLinks = drawer ? Array.from(drawer.querySelectorAll('.nav-drawer-link')) : [];
    const drawerBackdropEls = drawer ? Array.from(drawer.querySelectorAll('[data-drawer-close="true"]')) : [];

    const moreBtn = doc.getElementById('showcase-more-btn');
    const moreMenu = doc.getElementById('showcase-more-menu');
    const moreLinks = moreMenu ? Array.from(moreMenu.querySelectorAll('.nav-menu-link')) : [];

    const isDrawerOpen = () => Boolean(drawer && !drawer.hidden);
    const isMoreMenuOpen = () => Boolean(moreMenu && !moreMenu.hidden);

    const openDrawer = () => {
        if (!drawer || !menuBtn) return;
        drawer.hidden = false;
        drawer.setAttribute('aria-hidden', 'false');
        menuBtn.setAttribute('aria-expanded', 'true');
        setDialogScrollLock(true);
        const firstFocusTarget = drawerCloseBtn || drawerLinks[0];
        if (firstFocusTarget && typeof firstFocusTarget.focus === 'function') {
            firstFocusTarget.focus();
        }
    };

    const closeDrawer = ({ restoreFocus = true } = {}) => {
        if (!drawer || drawer.hidden) return;
        drawer.hidden = true;
        drawer.setAttribute('aria-hidden', 'true');
        if (menuBtn) {
            menuBtn.setAttribute('aria-expanded', 'false');
        }
        setDialogScrollLock(false);
        if (restoreFocus && menuBtn && typeof menuBtn.focus === 'function') {
            menuBtn.focus();
        }
    };

    const setMoreMenuOpen = (open, { restoreFocus = false } = {}) => {
        if (!moreBtn || !moreMenu) return;
        moreMenu.hidden = !open;
        moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (!open && restoreFocus && typeof moreBtn.focus === 'function') {
            moreBtn.focus();
        }
    };

    if (menuBtn && drawer) {
        menuBtn.addEventListener(
            'click',
            () => {
                if (isDrawerOpen()) closeDrawer();
                else openDrawer();
            },
            { signal }
        );
    }

    if (drawerCloseBtn) {
        drawerCloseBtn.addEventListener('click', () => closeDrawer({ restoreFocus: true }), { signal });
    }

    for (const el of drawerBackdropEls) {
        el.addEventListener('click', () => closeDrawer({ restoreFocus: true }), { signal });
    }

    if (drawer) {
        drawer.addEventListener(
            'click',
            (event) => {
                if (event.target === drawer) {
                    closeDrawer({ restoreFocus: true });
                }
            },
            { signal }
        );
    }

    for (const link of drawerLinks) {
        link.addEventListener(
            'click',
            () => {
                const targetId = link.getAttribute('data-nav-target') || '';
                if (targetId) {
                    setActiveNavTarget({ links: navTargets, moreButton: moreBtn, moreLinks, sectionId: targetId, win });
                }
                closeDrawer({ restoreFocus: false });
            },
            { signal }
        );
    }

    if (moreBtn && moreMenu) {
        moreBtn.addEventListener(
            'click',
            () => {
                const nextOpen = !isMoreMenuOpen();
                setMoreMenuOpen(nextOpen);
            },
            { signal }
        );

        for (const link of moreLinks) {
            link.addEventListener(
                'click',
                () => {
                    const targetId = link.getAttribute('data-nav-target') || '';
                    if (targetId) {
                        setActiveNavTarget({ links: navTargets, moreButton: moreBtn, moreLinks, sectionId: targetId, win });
                    }
                    setMoreMenuOpen(false, { restoreFocus: false });
                },
                { signal }
            );
        }

        doc.addEventListener(
            'click',
            (event) => {
                if (!isMoreMenuOpen()) return;
                const targetNode = event.target;
                const insideBtn = moreBtn === targetNode || (typeof moreBtn.contains === 'function' && moreBtn.contains(targetNode));
                const insideMenu = moreMenu === targetNode || (typeof moreMenu.contains === 'function' && moreMenu.contains(targetNode));
                if (!insideBtn && !insideMenu) {
                    setMoreMenuOpen(false, { restoreFocus: false });
                }
            },
            { signal }
        );
    }

    for (const link of navTargets) {
        const isPrimaryOrOther = !drawerLinks.includes(link) && !moreLinks.includes(link);
        if (isPrimaryOrOther) {
            link.addEventListener(
                'click',
                () => {
                    const targetId = link.getAttribute('data-nav-target') || '';
                    if (targetId) {
                        setActiveNavTarget({ links: navTargets, moreButton: moreBtn, moreLinks, sectionId: targetId, win });
                    }
                },
                { signal }
            );
        }
    }

    if (win && typeof win.matchMedia === 'function' && moreMenu) {
        const mqDesktop = win.matchMedia('(min-width: 600px)');
        const onViewportChange = () => {
            if (mqDesktop.matches && isDrawerOpen()) {
                closeDrawer({ restoreFocus: false });
            }
            if (!mqDesktop.matches && isMoreMenuOpen()) {
                setMoreMenuOpen(false, { restoreFocus: false });
            }
        };
        if (typeof mqDesktop.addEventListener === 'function') {
            mqDesktop.addEventListener('change', onViewportChange, { signal });
        }
        const mqWide = win.matchMedia('(min-width: 1024px)');
        if (typeof mqWide.addEventListener === 'function') {
            mqWide.addEventListener('change', () => {
                const current = navTargets.find((l) => l.getAttribute('aria-current') === 'location')?.getAttribute('data-nav-target');
                if (current) {
                    setActiveNavTarget({ links: navTargets, moreButton: moreBtn, moreLinks, sectionId: current, win });
                }
            }, { signal });
        }
    }

    // ScrollSpy para sincronizar indicador ativo durante a rolagem
    const sectionIds = Array.from(
        new Set(navTargets.map((el) => el.getAttribute('data-nav-target')).filter(Boolean))
    );
    const observedSections = sectionIds
        .map((id) => doc.getElementById(id))
        .filter(Boolean);

    let scrollObserver = null;
    if (win && typeof win.IntersectionObserver === 'function' && observedSections.length > 0) {
        const ratios = new Map();
        scrollObserver = new win.IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
                }
                let bestId = '';
                let bestRatio = 0;
                for (const sec of observedSections) {
                    const ratio = ratios.get(sec.id) || 0;
                    if (ratio > bestRatio) {
                        bestRatio = ratio;
                        bestId = sec.id;
                    }
                }
                if (bestId) {
                    setActiveNavTarget({ links: navTargets, moreButton: moreBtn, moreLinks, sectionId: bestId, win });
                }
            },
            {
                rootMargin: '-18% 0px -60% 0px',
                threshold: [0.05, 0.25, 0.5]
            }
        );
        for (const sec of observedSections) {
            scrollObserver.observe(sec);
        }
    }

    if (win && typeof win.addEventListener === 'function' && observedSections.length > 0) {
        win.addEventListener(
            'scroll',
            () => {
                const scrollY = win.scrollY || 0;
                if (scrollY < 48) {
                    setActiveNavTarget({ links: navTargets, moreButton: moreBtn, moreLinks, sectionId: observedSections[0].id, win });
                    return;
                }
                const docEl = doc.documentElement;
                if (docEl && win.innerHeight + scrollY >= docEl.scrollHeight - 24) {
                    const lastSec = observedSections[observedSections.length - 1];
                    setActiveNavTarget({ links: navTargets, moreButton: moreBtn, moreLinks, sectionId: lastSec.id, win });
                }
            },
            { signal, passive: true }
        );
    }

    // ---- LIGHTBOX DA VITRINE ----
    const zoomButtons = Array.from(doc.querySelectorAll('.asset-zoom-btn'));
    const lightbox = doc.getElementById('showcase-lightbox');
    const lightboxImage = doc.getElementById('lightbox-image');
    const lightboxTitle = doc.getElementById('lightbox-title');
    const lightboxDesc = doc.getElementById('lightbox-desc');
    const lightboxCounter = doc.getElementById('lightbox-counter');
    const closeBtn = doc.getElementById('lightbox-close');
    const prevBtn = doc.getElementById('lightbox-prev');
    const nextBtn = doc.getElementById('lightbox-next');

    if (!lightbox || !lightboxImage || !lightboxTitle || !lightboxDesc || !closeBtn) {
        return {
            destroy: () => {
                scrollObserver?.disconnect();
                setDialogScrollLock(false);
                controller.abort();
            }
        };
    }

    let currentTrigger = null;
    let lastTrigger = null;

    const getVisibleZoomButtons = () => {
        return zoomButtons.filter((btn) => {
            if (typeof btn.closest === 'function') {
                const card = btn.closest('.capture-card');
                if (card && card.hidden) return false;
            }
            return true;
        });
    };

    const getLightboxFocusables = () => {
        return [closeBtn, prevBtn, nextBtn].filter((el) => Boolean(el && !el.disabled));
    };

    const renderTriggerAsset = (trigger) => {
        if (!trigger) return false;
        const activeButtons = getVisibleZoomButtons();
        const activeIndex = activeButtons.indexOf(trigger);
        if (activeIndex < 0) return false;

        const rawSrc = trigger.getAttribute('data-zoom-src') || '';
        const safeSrc = isSafeLocalAssetPath(rawSrc);
        if (!safeSrc) return false;

        const title = trigger.getAttribute('data-zoom-title') || 'Visualização de captura local';
        const desc = trigger.getAttribute('data-zoom-desc') || '';
        const imgInside = trigger.querySelector('img');
        const altText = (imgInside && imgInside.getAttribute('alt')) || title;

        lightboxImage.setAttribute('src', safeSrc);
        lightboxImage.setAttribute('alt', altText);
        lightboxTitle.textContent = title;
        lightboxDesc.textContent = desc;
        if (lightboxCounter) {
            lightboxCounter.textContent = `${activeIndex + 1} de ${activeButtons.length}`;
        }
        currentTrigger = trigger;
        return true;
    };

    const stepLightbox = (delta) => {
        const activeButtons = getVisibleZoomButtons();
        if (activeButtons.length === 0) return;
        const currentPos = Math.max(0, activeButtons.indexOf(currentTrigger));
        const nextPos = computeNextIndex(currentPos, activeButtons.length, delta);
        if (nextPos >= 0) {
            renderTriggerAsset(activeButtons[nextPos]);
        }
    };

    const openLightbox = (triggerEl) => {
        if (!renderTriggerAsset(triggerEl)) return;
        lastTrigger = triggerEl || null;
        lightbox.hidden = false;
        lightbox.setAttribute('aria-hidden', 'false');
        setDialogScrollLock(true);
        if (typeof closeBtn.focus === 'function') {
            closeBtn.focus();
        }
    };

    const closeLightbox = () => {
        lightbox.hidden = true;
        lightbox.setAttribute('aria-hidden', 'true');
        setDialogScrollLock(false);
        currentTrigger = null;
        if (lastTrigger && typeof lastTrigger.focus === 'function') {
            lastTrigger.focus();
        }
        lastTrigger = null;
    };

    zoomButtons.forEach((button) => {
        button.addEventListener(
            'click',
            () => openLightbox(button),
            { signal }
        );
    });

    closeBtn.addEventListener('click', closeLightbox, { signal });

    if (prevBtn) {
        prevBtn.addEventListener('click', () => stepLightbox(-1), { signal });
    }

    if (nextBtn) {
        nextBtn.addEventListener('click', () => stepLightbox(1), { signal });
    }

    lightbox.addEventListener(
        'click',
        (event) => {
            if (event.target === lightbox) {
                closeLightbox();
            }
        },
        { signal }
    );

    doc.addEventListener(
        'keydown',
        (event) => {
            if (!lightbox.hidden) {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    closeLightbox();
                    return;
                }

                if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    stepLightbox(-1);
                    return;
                }

                if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    stepLightbox(1);
                    return;
                }

                if (event.key === 'Tab') {
                    const focusables = getLightboxFocusables();
                    if (focusables.length === 0) return;
                    const first = focusables[0];
                    const last = focusables[focusables.length - 1];
                    const active = doc.activeElement;
                    const isOutside = typeof lightbox.contains === 'function' ? !lightbox.contains(active) : false;

                    if (event.shiftKey && (active === first || isOutside)) {
                        event.preventDefault();
                        last.focus();
                    } else if (!event.shiftKey && active === last) {
                        event.preventDefault();
                        first.focus();
                    }
                }
                return;
            }

            if (isDrawerOpen()) {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    closeDrawer({ restoreFocus: true });
                    return;
                }
                if (event.key === 'Tab') {
                    const drawerFocusables = [drawerCloseBtn, ...drawerLinks].filter(Boolean);
                    if (drawerFocusables.length === 0) return;
                    const first = drawerFocusables[0];
                    const last = drawerFocusables[drawerFocusables.length - 1];
                    const active = doc.activeElement;
                    const isOutside = typeof drawer.contains === 'function' ? !drawer.contains(active) : false;

                    if (event.shiftKey && (active === first || isOutside)) {
                        event.preventDefault();
                        last.focus();
                    } else if (!event.shiftKey && active === last) {
                        event.preventDefault();
                        first.focus();
                    }
                }
                return;
            }

            if (isMoreMenuOpen() && event.key === 'Escape') {
                event.preventDefault();
                setMoreMenuOpen(false, { restoreFocus: true });
            }
        },
        { signal }
    );

    return {
        destroy: () => {
            scrollObserver?.disconnect();
            setDialogScrollLock(false);
            controller.abort();
        }
    };
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => initShowcase(document), { once: true });
    } else {
        initShowcase(document);
    }
}
