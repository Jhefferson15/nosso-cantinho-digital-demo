import { showToast } from '../components/feedback.js';
import { createSvgIcon } from '../components/icons.js';
import { createModalController } from '../components/modal-a11y.js';
import { formatMonthYearLabel } from '../components/ui-shared.js';
import { getMonthKey } from '../core/bujo-logic.js';
import { clearElement, createElement, safeResetForm } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { setPagePrimaryAction } from '../router/navigation.js';
import { bujoService } from '../services/bujo-service.js';

function parseFutureItems(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) return [];
    return rawText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
}

export default function initFutureLogView({ signal } = {}) {
    const scope = createEventScope(signal);
    const container = document.getElementById('future-log-grid');
    if (!container) return scope.dispose;

    const modal = document.getElementById('future-log-modal');
    const modalTitle = document.getElementById('future-log-modal-title');
    const closeBtn = document.getElementById('future-log-close-btn');
    const cancelBtn = document.getElementById('future-log-cancel-btn');
    const deleteBtn = document.getElementById('future-log-delete-btn');
    const form = document.getElementById('future-log-form');
    const input = document.getElementById('future-log-input');

    let activeMonthKey = null;
    let activeMonthLabel = '';
    let editingItemIndex = null;

    const modalController = modal
        ? createModalController({
            modalElement: modal,
            closeButton: closeBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => {
                activeMonthKey = null;
                activeMonthLabel = '';
                editingItemIndex = null;
                safeResetForm(form);
                deleteBtn?.classList.add('hidden');
            }
        })
        : null;

    function openFutureModal({ monthKey, monthLabel, itemIndex = null, triggerEl = null }) {
        if (!modalController || !input) return;
        activeMonthKey = monthKey;
        activeMonthLabel = monthLabel;
        editingItemIndex = itemIndex;

        const items = parseFutureItems(bujoService.getState().futureLog?.[monthKey] || '');
        if (itemIndex !== null && items[itemIndex] !== undefined) {
            if (modalTitle) modalTitle.textContent = `Editar — ${monthLabel}`;
            input.value = items[itemIndex];
            deleteBtn?.classList.remove('hidden');
        } else {
            if (modalTitle) modalTitle.textContent = `Adicionar — ${monthLabel}`;
            input.value = '';
            deleteBtn?.classList.add('hidden');
        }

        modalController.open({
            returnFocusTo: triggerEl,
            initialFocus: input
        });
    }

    function renderGrid() {
        const today = new Date();
        const data = bujoService.getState();
        clearElement(container);
        const fragment = document.createDocumentFragment();

        for (let i = 0; i < 6; i += 1) {
            const date = new Date(today.getFullYear(), today.getMonth() + i, 1);
            const monthKey = getMonthKey(date);
            const monthName = formatMonthYearLabel(date);
            const items = parseFutureItems(data.futureLog?.[monthKey] || '');

            const addBtn = createElement('button', {
                className: 'btn btn--ghost btn--sm future-log-add-btn',
                dataset: { monthKey, monthLabel: monthName },
                attrs: {
                    type: 'button',
                    'aria-label': `Adicionar item em ${monthName}`
                },
                children: [
                    createSvgIcon('plus', { className: 'icon--16' }),
                    createElement('span', { text: 'Adicionar' })
                ]
            });

            if (items.length === 0) {
                fragment.appendChild(
                    createElement('section', {
                        className: 'future-log-section future-log-section--empty',
                        attrs: { 'aria-label': monthName },
                        children: [
                            createElement('h2', { className: 'future-log-month-title', text: monthName }),
                            addBtn
                        ]
                    })
                );
                continue;
            }

            const listEl = createElement('ul', {
                className: 'future-log-list',
                children: items.map((text, itemIndex) => {
                    const editBtn = createElement('button', {
                        className: 'btn btn--icon future-log-edit-btn',
                        dataset: { monthKey, monthLabel: monthName, itemIndex },
                        attrs: {
                            type: 'button',
                            'aria-label': `Editar "${text}" em ${monthName}`,
                            title: 'Editar item'
                        },
                        children: [createSvgIcon('pencil', { className: 'icon--16' })]
                    });

                    return createElement('li', {
                        className: 'future-log-item',
                        children: [
                            createElement('span', { className: 'future-log-bullet', attrs: { 'aria-hidden': 'true' } }),
                            createElement('span', { className: 'future-log-item-text', text }),
                            editBtn
                        ]
                    });
                })
            });

            fragment.appendChild(
                createElement('section', {
                    className: 'future-log-section',
                    attrs: { 'aria-label': monthName },
                    children: [
                        createElement('h2', { className: 'future-log-month-title', text: monthName }),
                        listEl,
                        addBtn
                    ]
                })
            );
        }

        container.replaceChildren(fragment);
    }

    scope.on(container, 'click', (e) => {
        const addBtn = e.target.closest('.future-log-add-btn');
        if (addBtn) {
            openFutureModal({
                monthKey: addBtn.dataset.monthKey,
                monthLabel: addBtn.dataset.monthLabel,
                triggerEl: addBtn
            });
            return;
        }

        const editBtn = e.target.closest('.future-log-edit-btn');
        if (editBtn) {
            openFutureModal({
                monthKey: editBtn.dataset.monthKey,
                monthLabel: editBtn.dataset.monthLabel,
                itemIndex: Number(editBtn.dataset.itemIndex),
                triggerEl: editBtn
            });
        }
    });

    if (cancelBtn && modalController) {
        scope.on(cancelBtn, 'click', () => modalController.close({ restoreFocus: true }));
    }

    if (deleteBtn && modalController) {
        scope.on(deleteBtn, 'click', () => {
            if (!activeMonthKey || editingItemIndex === null) return;
            const targetMonthKey = activeMonthKey;
            const previousText = bujoService.getState().futureLog?.[targetMonthKey] || '';
            const items = parseFutureItems(previousText);
            items.splice(editingItemIndex, 1);
            const result = bujoService.saveFutureLog(targetMonthKey, items.join('\n'));
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                return;
            }
            modalController.close({ restoreFocus: true, triggerCallback: false });
            showToast('Item removido do registro futuro.', {
                type: 'info',
                durationMs: 6000,
                action: {
                    label: 'Desfazer',
                    onClick: () => {
                        bujoService.saveFutureLog(targetMonthKey, previousText);
                    }
                }
            });
        });
    }

    if (form && input) {
        scope.on(form, 'submit', (e) => {
            e.preventDefault();
            if (!activeMonthKey) return;
            const cleanText = input.value.replace(/\s*\n+\s*/g, ' ').trim();
            if (!cleanText) {
                showToast('Informe um texto antes de salvar.', 'info');
                input.focus();
                return;
            }

            const items = parseFutureItems(bujoService.getState().futureLog?.[activeMonthKey] || '');
            if (editingItemIndex !== null && items[editingItemIndex] !== undefined) {
                items[editingItemIndex] = cleanText;
            } else {
                items.push(cleanText);
            }

            const result = bujoService.saveFutureLog(activeMonthKey, items.join('\n'));
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                input.focus();
                return;
            }

            const msg = editingItemIndex !== null
                ? `Item atualizado em ${activeMonthLabel}.`
                : `Item adicionado em ${activeMonthLabel}.`;
            modalController?.close({ restoreFocus: true, triggerCallback: false });
            showToast(msg, 'success');
        });
    }

    setPagePrimaryAction(null);
    renderGrid();

    bujoService.subscribe(() => {
        setPagePrimaryAction(null);
    renderGrid();
    }, { signal: scope.signal });

    return scope.dispose;
}
