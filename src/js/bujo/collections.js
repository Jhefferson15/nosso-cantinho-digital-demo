import { showConfirmDialog, showToast } from '../components/feedback.js';
import { createSvgIcon } from '../components/icons.js';
import { createModalController } from '../components/modal-a11y.js';
import { renderRichEmptyState } from '../components/ui-shared.js';
import { clearElement, createElement, safeResetForm } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { setPagePrimaryAction } from '../router/navigation.js';
import { bujoService } from '../services/bujo-service.js';

function formatItemCount(count) {
    return `${count} ${count === 1 ? 'item' : 'itens'}`;
}

function getCollectionIconName(name) {
    const normalized = String(name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    if (normalized.includes('livro') || normalized.includes('leitura')) return 'book-stack';
    if (normalized.includes('filme') || normalized.includes('serie') || normalized.includes('cinema')) return 'film';
    if (normalized.includes('ideia') || normalized.includes('inspirac')) return 'bulb';
    if (normalized.includes('roteiro') || normalized.includes('viag') || normalized.includes('passeio')) return 'suitcase';
    return 'folder';
}

export default function initCollectionsView({ signal } = {}) {
    const scope = createEventScope(signal);
    let selectedCollection = null;
    let returnToMobileSheet = false;

    const collectionsListEl = document.getElementById('collections-list');
    const newCollectionModal = document.getElementById('new-collection-modal');
    const newCollectionCloseBtn = document.getElementById('new-collection-close-btn');
    const newCollectionCancelBtn = document.getElementById('new-collection-cancel-btn');
    const newCollectionForm = document.getElementById('new-collection-form');
    const newCollectionNameEl = document.getElementById('new-collection-name');

    const collectionViewEl = document.getElementById('collection-view');
    const collectionSelectPlaceholderEl = document.getElementById('collection-select-placeholder');
    const collectionViewTitleEl = document.getElementById('collection-view-title');
    const collectionItemListEl = document.getElementById('collection-item-list');
    const openNewItemBtn = document.getElementById('open-new-item-btn');
    const detailMoreBtn = document.getElementById('collection-detail-more-btn');
    const detailMenu = document.getElementById('collection-detail-menu');
    const detailDeleteBtn = document.getElementById('collection-delete-menu-btn');

    const newItemModal = document.getElementById('new-item-modal');
    const newItemModalTitle = document.getElementById('new-item-modal-title');
    const newItemCloseBtn = document.getElementById('new-item-close-btn');
    const newItemCancelBtn = document.getElementById('new-item-cancel-btn');
    const newItemForm = document.getElementById('new-item-form');
    const newItemTextEl = document.getElementById('new-item-text');

    const mobileSheet = document.getElementById('collection-mobile-sheet');
    const mobileTitleEl = document.getElementById('mobile-collection-title');
    const mobileCloseBtn = document.getElementById('mobile-collection-close-btn');
    const mobileDoneBtn = document.getElementById('mobile-collection-done-btn');
    const mobileOpenNewItemBtn = document.getElementById('mobile-open-new-item-btn');
    const mobileItemListEl = document.getElementById('mobile-collection-item-list');
    const mobileMoreBtn = document.getElementById('mobile-collection-more-btn');
    const mobileMenu = document.getElementById('mobile-collection-menu');
    const mobileDeleteBtn = document.getElementById('mobile-collection-delete-menu-btn');

    if (!collectionsListEl || !collectionItemListEl) return scope.dispose;

    const mobileMq = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 599px)') : null;
    const isMobileViewport = () => (mobileMq ? mobileMq.matches : window.innerWidth <= 599);

    function setMenuOpen(btn, menu, open, restoreFocus = false) {
        if (!menu || !btn) return;
        const wasOpen = !menu.classList.contains('hidden');
        menu.classList.toggle('hidden', !open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
            menu.querySelector('[role="menuitem"]')?.focus?.();
        } else if (wasOpen && restoreFocus) {
            btn.focus?.();
        }
    }

    function closeAllMenus(restoreFocus = false) {
        setMenuOpen(detailMoreBtn, detailMenu, false, restoreFocus);
        setMenuOpen(mobileMoreBtn, mobileMenu, false, restoreFocus);
    }

    const newCollectionController = newCollectionModal
        ? createModalController({
            modalElement: newCollectionModal,
            closeButton: newCollectionCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => safeResetForm(newCollectionForm)
        })
        : null;

    const mobileSheetController = mobileSheet
        ? createModalController({
            modalElement: mobileSheet,
            closeButton: mobileCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => closeAllMenus(false)
        })
        : null;

    const newItemController = newItemModal
        ? createModalController({
            modalElement: newItemModal,
            closeButton: newItemCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => {
                safeResetForm(newItemForm);
                if (returnToMobileSheet && selectedCollection && mobileSheetController && isMobileViewport()) {
                    returnToMobileSheet = false;
                    renderMobileSheetItems();
                    mobileSheetController.open({ initialFocus: mobileOpenNewItemBtn || mobileCloseBtn });
                } else {
                    returnToMobileSheet = false;
                }
            }
        })
        : null;

    function openNewCollectionModal(triggerEl = null) {
        if (!newCollectionController) return;
        newCollectionController.open({
            returnFocusTo: triggerEl,
            initialFocus: newCollectionNameEl || newCollectionCloseBtn
        });
    }

    function openNewItemModal(triggerEl = openNewItemBtn, fromMobileSheet = false) {
        if (!newItemController || !selectedCollection) return;
        closeAllMenus(false);
        returnToMobileSheet = fromMobileSheet;
        if (fromMobileSheet && mobileSheetController?.isOpen()) {
            mobileSheetController.close({ restoreFocus: false, triggerCallback: false });
        }
        if (newItemModalTitle) {
            newItemModalTitle.textContent = `Adicionar em ${selectedCollection}`;
        }
        newItemController.open({
            returnFocusTo: triggerEl,
            initialFocus: newItemTextEl || newItemCloseBtn
        });
    }

    function buildItemsFragment(items, onEmptyAction) {
        if (items.length === 0) {
            const li = createElement('li', { className: 'collection-item-empty-li' });
            renderRichEmptyState(li, {
                iconName: 'folder',
                artName: 'empty-collection-items',
                handPhrase: 'Esta caixa espera o primeiro item.',
                title: 'Nenhum item nesta coleção',
                text: 'Adicione o primeiro item para começar a preencher esta lista.',
                actionLabel: newItemController ? 'Adicionar item' : '',
                onAction: onEmptyAction
            });
            return [li];
        }

        return items.map((item, index) => {
            const span = createElement('span', { className: 'collection-item-text', text: item });
            const deleteBtn = createElement('button', {
                className: 'btn btn--icon delete-item-btn',
                dataset: { index },
                attrs: {
                    type: 'button',
                    title: 'Remover item',
                    'aria-label': `Remover item ${item}`
                },
                children: [createSvgIcon('trash', { className: 'icon--20' })]
            });

            return createElement('li', {
                className: 'collection-item-row',
                children: [span, deleteBtn]
            });
        });
    }

    function ensureDesktopSelection(data) {
        const collectionNames = Object.keys(data.collections);
        if (!isMobileViewport() && collectionNames.length > 0) {
            if (!selectedCollection || !Object.hasOwn(data.collections, selectedCollection)) {
                selectedCollection = collectionNames[0];
            }
        }
        return collectionNames;
    }

    function renderMobileSheetItems() {
        if (!mobileItemListEl || !selectedCollection) return;
        const data = bujoService.getState();
        const items = data.collections[selectedCollection] || [];
        if (mobileTitleEl) {
            mobileTitleEl.textContent = selectedCollection;
        }
        clearElement(mobileItemListEl);
        const nodes = buildItemsFragment(items, () => openNewItemModal(mobileOpenNewItemBtn, true));
        mobileItemListEl.replaceChildren(...nodes);
    }

    const renderCollectionContent = () => {
        const data = bujoService.getState();
        ensureDesktopSelection(data);

        if (!selectedCollection || !Object.hasOwn(data.collections, selectedCollection)) {
            selectedCollection = null;
            collectionViewEl?.classList.add('hidden');
            collectionSelectPlaceholderEl?.classList.remove('hidden');
            if (mobileSheetController?.isOpen()) {
                mobileSheetController.close({ restoreFocus: false, triggerCallback: false });
            }
            return;
        }

        collectionViewEl?.classList.remove('hidden');
        collectionSelectPlaceholderEl?.classList.add('hidden');
        if (collectionViewTitleEl) {
            collectionViewTitleEl.textContent = selectedCollection;
        }

        clearElement(collectionItemListEl);
        const items = data.collections[selectedCollection];
        const nodes = buildItemsFragment(items, () => openNewItemModal(openNewItemBtn, false));
        collectionItemListEl.replaceChildren(...nodes);

        if (mobileSheetController?.isOpen()) {
            renderMobileSheetItems();
        }
    };

    const renderCollectionsList = (focusCollectionName = null) => {
        const data = bujoService.getState();
        const collectionNames = ensureDesktopSelection(data);
        clearElement(collectionsListEl);

        if (collectionNames.length === 0) {
            const li = createElement('li', { className: 'collection-empty-li' });
            renderRichEmptyState(li, {
                iconName: 'folder',
                artName: 'empty-collections',
                handPhrase: 'Comece uma lista de coisas a guardar.',
                title: 'Nenhuma coleção ainda',
                text: 'Crie coleções temáticas para listas de livros, filmes, ideias ou viagens.',
                actionLabel: newCollectionController ? 'Nova coleção' : '',
                onAction: () => openNewCollectionModal(null)
            });
            collectionsListEl.replaceChildren(li);
            return;
        }

        const fragment = document.createDocumentFragment();
        collectionNames.forEach((name) => {
            const isActive = name === selectedCollection;
            const itemCount = Array.isArray(data.collections[name]) ? data.collections[name].length : 0;
            const iconName = getCollectionIconName(name);

            const selectBtn = createElement('button', {
                className: 'collection-select-btn',
                attrs: {
                    type: 'button',
                    'aria-pressed': isActive ? 'true' : 'false'
                },
                children: [
                    createSvgIcon(iconName, {
                        className: `icon--20 collection-select-icon ${isActive ? 'app-icon--duo' : ''}`.trim()
                    }),
                    createElement('span', {
                        className: 'collection-select-copy',
                        children: [
                            createElement('span', { className: 'collection-select-name', text: name }),
                            createElement('span', {
                                className: 'collection-select-count tabular-nums',
                                text: formatItemCount(itemCount)
                            })
                        ]
                    }),
                    createSvgIcon('chevron-right', { className: 'icon--16 collection-select-chevron' })
                ]
            });

            const li = createElement('li', {
                className: isActive ? 'collection-list-item active' : 'collection-list-item',
                dataset: { name },
                children: [selectBtn]
            });
            fragment.appendChild(li);
        });
        collectionsListEl.replaceChildren(fragment);

        if (focusCollectionName) {
            const activeItem = Array.from(collectionsListEl.querySelectorAll('.collection-list-item'))
                .find((item) => item.dataset.name === focusCollectionName);
            activeItem?.querySelector('.collection-select-btn')?.focus();
        }
    };

    async function confirmAndDeleteActiveCollection() {
        const targetName = selectedCollection;
        if (!targetName) return;
        closeAllMenus(false);

        const savedItems = [...(bujoService.getState().collections?.[targetName] || [])];
        const confirmed = await showConfirmDialog({
            title: 'Excluir coleção',
            message: `Tem certeza que deseja apagar a coleção "${targetName}"?`,
            confirmLabel: 'Excluir',
            cancelLabel: 'Cancelar',
            danger: true
        });
        if (scope.isAborted() || !confirmed) return;

        if (mobileSheetController?.isOpen()) {
            mobileSheetController.close({ restoreFocus: false, triggerCallback: false });
        }
        selectedCollection = null;
        const result = bujoService.deleteCollection(targetName);
        if (!result.ok) {
            showToast(result.error.userMessage, 'error');
            return;
        }
        showToast('Coleção removida.', {
            type: 'info',
            durationMs: 6000,
            action: {
                label: 'Desfazer',
                onClick: () => {
                    const addRes = bujoService.addCollection(targetName);
                    if (addRes.ok) {
                        savedItems.forEach((item) => bujoService.addCollectionItem(targetName, item));
                        selectedCollection = targetName;
                        renderCollectionsList();
                        renderCollectionContent();
                    }
                }
            }
        });
    }

    if (detailMoreBtn && detailMenu) {
        scope.on(detailMoreBtn, 'click', () => {
            setMenuOpen(detailMoreBtn, detailMenu, detailMenu.classList.contains('hidden'));
        });
    }
    if (detailDeleteBtn) {
        scope.on(detailDeleteBtn, 'click', confirmAndDeleteActiveCollection);
    }
    if (mobileMoreBtn && mobileMenu) {
        scope.on(mobileMoreBtn, 'click', () => {
            setMenuOpen(mobileMoreBtn, mobileMenu, mobileMenu.classList.contains('hidden'));
        });
    }
    if (mobileDeleteBtn) {
        scope.on(mobileDeleteBtn, 'click', confirmAndDeleteActiveCollection);
    }

    scope.on(window, 'click', (e) => {
        if (detailMenu && !detailMenu.classList.contains('hidden')) {
            if (!detailMoreBtn?.contains(e.target) && !detailMenu.contains(e.target)) {
                setMenuOpen(detailMoreBtn, detailMenu, false, false);
            }
        }
        if (mobileMenu && !mobileMenu.classList.contains('hidden')) {
            if (!mobileMoreBtn?.contains(e.target) && !mobileMenu.contains(e.target)) {
                setMenuOpen(mobileMoreBtn, mobileMenu, false, false);
            }
        }
    });

    scope.on(document, 'keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (detailMenu && !detailMenu.classList.contains('hidden')) {
            e.preventDefault();
            e.stopPropagation();
            setMenuOpen(detailMoreBtn, detailMenu, false, true);
        } else if (mobileMenu && !mobileMenu.classList.contains('hidden')) {
            e.preventDefault();
            e.stopPropagation();
            setMenuOpen(mobileMoreBtn, mobileMenu, false, true);
        }
    });

    if (newCollectionCancelBtn && newCollectionController) {
        scope.on(newCollectionCancelBtn, 'click', () => newCollectionController.close({ restoreFocus: true }));
    }
    if (newCollectionForm && newCollectionNameEl) {
        scope.on(newCollectionForm, 'submit', (e) => {
            e.preventDefault();
            const result = bujoService.addCollection(newCollectionNameEl.value);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                newCollectionNameEl.focus();
                return;
            }
            const createdName = newCollectionNameEl.value.trim();
            selectedCollection = createdName;
            newCollectionController?.close({ restoreFocus: true, triggerCallback: false });
            safeResetForm(newCollectionForm);
            showToast('Coleção criada.', 'success');
        });
    }

    if (openNewItemBtn) {
        scope.on(openNewItemBtn, 'click', () => openNewItemModal(openNewItemBtn, false));
    }
    if (mobileOpenNewItemBtn) {
        scope.on(mobileOpenNewItemBtn, 'click', () => openNewItemModal(mobileOpenNewItemBtn, true));
    }
    if (mobileDoneBtn && mobileSheetController) {
        scope.on(mobileDoneBtn, 'click', () => mobileSheetController.close({ restoreFocus: true }));
    }
    if (newItemCancelBtn && newItemController) {
        scope.on(newItemCancelBtn, 'click', () => newItemController.close({ restoreFocus: true }));
    }
    if (newItemForm && newItemTextEl) {
        scope.on(newItemForm, 'submit', (e) => {
            e.preventDefault();
            if (!selectedCollection) return;
            const newItem = newItemTextEl.value.trim();
            if (!newItem) {
                showToast('Informe um item para adicionar.', 'info');
                newItemTextEl.focus();
                return;
            }
            const result = bujoService.addCollectionItem(selectedCollection, newItem);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                newItemTextEl.focus();
                return;
            }
            newItemController?.close({ restoreFocus: !returnToMobileSheet });
            showToast('Item adicionado à coleção.', 'success');
        });
    }

    scope.on(collectionsListEl, 'click', (e) => {
        const listItem = e.target.closest('.collection-list-item');
        if (!listItem) return;
        selectedCollection = listItem.dataset.name;
        const trigger = listItem.querySelector('.collection-select-btn');
        renderCollectionsList(isMobileViewport() ? null : selectedCollection);
        renderCollectionContent();
        if (isMobileViewport() && mobileSheetController) {
            renderMobileSheetItems();
            mobileSheetController.open({
                returnFocusTo: trigger,
                initialFocus: mobileCloseBtn || mobileOpenNewItemBtn
            });
        }
    });

    function handleDeleteItemClick(e) {
        const deleteItemBtn = e.target.closest('.delete-item-btn');
        if (deleteItemBtn && selectedCollection) {
            const targetCollection = selectedCollection;
            const itemIndexToDelete = parseInt(deleteItemBtn.dataset.index, 10);
            const removedItem = bujoService.getState().collections?.[targetCollection]?.[itemIndexToDelete] || null;
            const result = bujoService.deleteCollectionItem(targetCollection, itemIndexToDelete);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                return;
            }
            if (removedItem !== null) {
                showToast('Item removido da coleção.', {
                    type: 'info',
                    durationMs: 6000,
                    action: {
                        label: 'Desfazer',
                        onClick: () => {
                            bujoService.addCollectionItem(targetCollection, removedItem);
                        }
                    }
                });
            } else {
                showToast('Item removido da coleção.', 'info');
            }
        }
    }

    scope.on(collectionItemListEl, 'click', handleDeleteItemClick);
    if (mobileItemListEl) {
        scope.on(mobileItemListEl, 'click', handleDeleteItemClick);
    }

    setPagePrimaryAction({
        label: 'Nova coleção',
        onClick: (_event, triggerEl) => openNewCollectionModal(triggerEl)
    });

    renderCollectionsList();
    renderCollectionContent();

    bujoService.subscribe(() => {
        renderCollectionsList();
        renderCollectionContent();
    }, { signal: scope.signal });

    return scope.dispose;
}
