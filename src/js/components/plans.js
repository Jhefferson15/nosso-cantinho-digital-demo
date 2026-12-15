import {
    clearElement,
    createElement,
    renderEmptyState,
    safeResetForm
} from '../core/dom-helpers.js';
import { AppError, ERROR_CODES, toUserErrorMessage } from '../core/errors.js';
import { createEventScope } from '../core/lifecycle.js';
import { PLANS_IMPORT_LIMITS } from '../core/plans-logic.js';
import { setFab, setTopbar } from '../router/navigation.js';
import { plansService } from '../services/plans-service.js';
import { showConfirmDialog, showToast } from './feedback.js';
import { createSvgIcon } from './icons.js';
import { createModalController } from './modal-a11y.js';
import { renderRichEmptyState, updateProgressBar } from './ui-shared.js';

const ALLOWED_JSON_MIME_TYPES = new Set(['application/json', 'text/json', 'text/plain']);

function findItemByDatasetId(container, itemSelector, targetId) {
    if (!container) return null;
    return Array.from(container.querySelectorAll(itemSelector))
        .find((el) => Number(el.dataset.id) === Number(targetId)) || null;
}

function formatPlural(count, singular, plural) {
    return `${count} ${count === 1 ? singular : plural}`;
}

export function initPlansPage({ signal } = {}) {
    const pageRoot = document.querySelector('.plans-page');
    const form = document.getElementById('add-plan-form');
    const textInput = document.getElementById('new-plan-text');
    const dateInput = document.getElementById('new-plan-date');
    const list = document.getElementById('plans-list');
    const progressContainer = document.getElementById('plans-progress-container');
    const progressBar = document.getElementById('plans-progress-bar');
    const progressText = document.getElementById('plans-progress-text');
    const fileInput = document.getElementById('import-file-input');
    const newPlanBtn = document.getElementById('new-plan-btn');

    const settingsBtn = document.getElementById('settings-btn');
    const settingsDropdown = document.getElementById('settings-dropdown');
    const importBtn = document.getElementById('dropdown-import-btn');
    const exportBtn = document.getElementById('dropdown-export-btn');
    const resetPlansBtn = document.getElementById('dropdown-reset-plans-btn');

    const planFormModal = document.getElementById('plan-form-modal');
    const planFormModalTitle = document.getElementById('plan-form-modal-title');
    const planFormCloseBtn = document.getElementById('plan-form-close-btn');
    const planFormCancelBtn = document.getElementById('plan-form-cancel-btn');

    const subtaskModal = document.getElementById('subtask-modal');
    const modalTitle = document.getElementById('modal-title');
    const modalSubtaskList = document.getElementById('modal-subtask-list');
    const modalAddForm = document.getElementById('modal-add-subtask-form');
    const newSubtaskInput = document.getElementById('new-subtask-text');
    const modalCloseBtn = document.getElementById('modal-close-btn');
    const subtaskDoneBtn = document.getElementById('subtask-modal-done-btn');

    const planActionsSheet = document.getElementById('plan-actions-sheet');
    const planActionsTitle = document.getElementById('plan-actions-sheet-title');
    const planActionsCloseBtn = document.getElementById('plan-actions-close-btn');
    const sheetSubtasksBtn = document.getElementById('sheet-plan-subtasks-btn');
    const sheetMoveUpBtn = document.getElementById('sheet-plan-up-btn');
    const sheetMoveDownBtn = document.getElementById('sheet-plan-down-btn');
    const sheetEditBtn = document.getElementById('sheet-plan-edit-btn');
    const sheetDeleteBtn = document.getElementById('sheet-plan-delete-btn');

    const planActionsPopover = document.getElementById('plan-actions-popover');
    const popoverSubtasksBtn = document.getElementById('popover-plan-subtasks-btn');
    const popoverMoveUpBtn = document.getElementById('popover-plan-up-btn');
    const popoverMoveDownBtn = document.getElementById('popover-plan-down-btn');
    const popoverEditBtn = document.getElementById('popover-plan-edit-btn');
    const popoverDeleteBtn = document.getElementById('popover-plan-delete-btn');

    if (!form || !list || !progressBar || !progressText) return () => {};

    const scope = createEventScope(signal);
    let currentPlanIdInModal = null;
    let editingPlanId = null;
    let sheetPlanId = null;
    let activePopoverPlanId = null;
    let activePopoverTrigger = null;

    function isMobileViewport() {
        return typeof window !== 'undefined'
            && typeof window.matchMedia === 'function'
            && window.matchMedia('(max-width: 599px)').matches;
    }

    function getPlanById(planId) {
        if (planId === null || planId === undefined) return null;
        return plansService.getPlans().find((p) => p.id === planId) || null;
    }

    function getPlanInModal() {
        return getPlanById(currentPlanIdInModal);
    }

    function getPlanGroupState(planId) {
        const plans = plansService.getPlans();
        const target = plans.find((p) => p.id === planId) || null;
        if (!target) {
            return { plans, target: null, pending: [], completed: [], group: [], index: -1 };
        }
        const pending = plans.filter((p) => !p.completed);
        const completed = plans.filter((p) => Boolean(p.completed));
        const group = target.completed ? completed : pending;
        const index = group.findIndex((p) => p.id === planId);
        return { plans, target, pending, completed, group, index };
    }

    function updateProgress() {
        const plans = plansService.getPlans();
        const { totalTasks, completedTasks, percentage } = plansService.getProgress();
        updateProgressBar({
            containerEl: progressContainer,
            barEl: progressBar,
            percentage
        });
        progressText.textContent = `${formatPlural(plans.length, 'plano', 'planos')} · ${completedTasks} de ${formatPlural(totalTasks, 'etapa', 'etapas')}`;
    }

    function createCustomCheckbox(isChecked, ariaLabel) {
        const iconName = isChecked ? 'check-square' : 'square';
        const iconClass = isChecked
            ? 'icon--24 plan-checkbox-icon app-icon--duo'
            : 'icon--24 plan-checkbox-icon';

        return createElement('button', {
            className: `plan-checkbox ${isChecked ? 'is-checked' : ''}`.trim(),
            attrs: {
                type: 'button',
                role: 'checkbox',
                'aria-checked': isChecked ? 'true' : 'false',
                'aria-label': ariaLabel
            },
            children: [
                createElement('span', {
                    className: 'plan-checkbox-box',
                    attrs: { 'aria-hidden': 'true' },
                    children: [createSvgIcon(iconName, { className: iconClass })]
                })
            ]
        });
    }

    function createPlanElement(plan) {
        const subtasks = Array.isArray(plan.subtasks) ? plan.subtasks : [];
        const hasSubtasks = subtasks.length > 0;
        const completedSubtasks = subtasks.filter((st) => Boolean(st.completed)).length;
        const subtaskPct = hasSubtasks ? Math.round((completedSubtasks / subtasks.length) * 100) : 0;

        const checkboxBtn = createCustomCheckbox(
            Boolean(plan.completed),
            `Marcar plano ${plan.text} como ${plan.completed ? 'pendente' : 'concluído'}`
        );

        const metaChildren = [];
        if (plan.targetDate) {
            metaChildren.push(
                createElement('span', {
                    className: 'plan-date-chip',
                    children: [
                        createSvgIcon('calendar', { className: 'icon--16' }),
                        createElement('span', {
                            className: 'target-date',
                            text: `Meta: ${new Date(`${plan.targetDate}T00:00:00`).toLocaleDateString('pt-BR')}`
                        })
                    ]
                })
            );
        }

        if (hasSubtasks) {
            const miniFill = createElement('span', {
                className: `plan-mini-progress-fill ${subtaskPct >= 100 ? 'is-complete' : ''}`.trim()
            });
            miniFill.style.width = `${subtaskPct}%`;

            metaChildren.push(
                createElement('span', {
                    className: 'plan-subtask-meta',
                    children: [
                        createElement('span', {
                            className: 'tabular-nums',
                            text: `${completedSubtasks} de ${subtasks.length} ${subtasks.length === 1 ? 'etapa' : 'etapas'}`
                        }),
                        createElement('span', {
                            className: 'plan-mini-progress',
                            attrs: { 'aria-hidden': 'true' },
                            children: [miniFill]
                        })
                    ]
                })
            );
        }

        const bodyChildren = [
            createElement('span', {
                className: 'plan-text',
                text: plan.text
            })
        ];

        if (metaChildren.length > 0) {
            bodyChildren.push(
                createElement('span', {
                    className: 'plan-meta-row',
                    children: metaChildren
                })
            );
        }

        const detailsBtn = createElement('button', {
            className: 'plan-body-btn',
            attrs: {
                type: 'button',
                'aria-label': `Abrir detalhes e etapas de ${plan.text}`
            },
            children: bodyChildren
        });

        const details = createElement('div', {
            className: 'plan-details',
            children: [detailsBtn]
        });

        const moreBtn = createElement('button', {
            className: 'btn btn--icon plan-more-btn',
            attrs: {
                type: 'button',
                title: 'Mais ações',
                'aria-label': `Mais ações para ${plan.text}`,
                'aria-haspopup': 'menu',
                'aria-expanded': 'false',
                'aria-controls': 'plan-actions-popover'
            },
            children: [createSvgIcon('more', { className: 'icon--20' })]
        });

        const moreAnchor = createElement('div', {
            className: 'plan-more-anchor',
            children: [moreBtn]
        });

        const header = createElement('div', {
            className: 'plan-header',
            children: [checkboxBtn, details, moreAnchor]
        });

        const li = createElement('li', {
            className: `plan-item ${plan.completed ? 'completed' : ''}`.trim(),
            dataset: { id: plan.id },
            children: [header]
        });
        li.draggable = true;
        return li;
    }

    function createSubPlanElement(subtask) {
        const checkboxBtn = createCustomCheckbox(
            Boolean(subtask.completed),
            `Marcar etapa ${subtask.text} como ${subtask.completed ? 'pendente' : 'concluída'}`
        );

        const details = createElement('div', {
            className: 'plan-details',
            children: [
                createElement('span', {
                    className: 'plan-text',
                    text: subtask.text
                })
            ]
        });

        const deleteBtn = createElement('button', {
            className: 'btn btn--icon delete-btn',
            attrs: {
                type: 'button',
                title: 'Excluir etapa',
                'aria-label': `Excluir etapa ${subtask.text}`
            },
            children: [createSvgIcon('trash', { className: 'icon--20' })]
        });

        const actions = createElement('div', {
            className: 'plan-actions',
            children: [deleteBtn]
        });

        return createElement('li', {
            className: `sub-plan-item ${subtask.completed ? 'completed' : ''}`.trim(),
            dataset: { id: subtask.id },
            children: [checkboxBtn, details, actions]
        });
    }

    function renderSubtasksInModal() {
        const plan = getPlanInModal();
        if (!plan || !modalSubtaskList) return;
        clearElement(modalSubtaskList);
        if (!plan.subtasks || plan.subtasks.length === 0) {
            renderEmptyState(modalSubtaskList, 'li', 'plans-empty-state', 'Nenhuma etapa cadastrada ainda.');
            return;
        }
        const fragment = document.createDocumentFragment();
        plan.subtasks.forEach((subtask) => {
            fragment.appendChild(createSubPlanElement(subtask));
        });
        modalSubtaskList.replaceChildren(fragment);
    }

    let planFormController = null;
    if (planFormModal) {
        planFormController = createModalController({
            modalElement: planFormModal,
            closeButton: planFormCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => {
                editingPlanId = null;
                safeResetForm(form);
            }
        });
    }

    function openPlanFormModal({ plan = null, triggerEl = newPlanBtn } = {}) {
        if (!planFormModal || !planFormController) return;
        if (plan) {
            editingPlanId = plan.id;
            if (planFormModalTitle) planFormModalTitle.textContent = 'Editar plano';
            if (textInput) textInput.value = plan.text || '';
            if (dateInput) dateInput.value = plan.targetDate || '';
        } else {
            editingPlanId = null;
            if (planFormModalTitle) planFormModalTitle.textContent = 'Novo plano';
            safeResetForm(form);
        }

        planFormController.open({
            returnFocusTo: triggerEl,
            initialFocus: textInput || planFormCloseBtn
        });
    }

    let modalController = null;
    if (subtaskModal) {
        modalController = createModalController({
            modalElement: subtaskModal,
            closeButton: modalCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => {
                const closedPlanId = currentPlanIdInModal;
                currentPlanIdInModal = null;
                renderPlans();
                if (closedPlanId !== null) {
                    const targetItem = findItemByDatasetId(list, '.plan-item', closedPlanId);
                    targetItem?.querySelector('.plan-body-btn')?.focus();
                }
            }
        });
    }

    let actionsSheetController = null;
    if (planActionsSheet) {
        actionsSheetController = createModalController({
            modalElement: planActionsSheet,
            closeButton: planActionsCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => {
                sheetPlanId = null;
            }
        });
    }

    function openSubtaskModal(plan, triggerEl) {
        if (!subtaskModal || !modalTitle || !modalController) return;
        currentPlanIdInModal = plan.id;
        modalTitle.textContent = `Etapas: ${plan.text}`;
        renderSubtasksInModal();
        modalController.open({
            returnFocusTo: triggerEl,
            initialFocus: newSubtaskInput || modalCloseBtn
        });
    }

    function closePlanActionsPopover({ restoreFocus = true } = {}) {
        if (!planActionsPopover) return;
        const wasOpen = !planActionsPopover.classList.contains('hidden');
        const prevBtn = activePopoverTrigger;
        activePopoverPlanId = null;
        activePopoverTrigger = null;
        planActionsPopover.classList.add('hidden');
        if (prevBtn && typeof prevBtn.setAttribute === 'function') {
            prevBtn.setAttribute('aria-expanded', 'false');
        }
        if (pageRoot && planActionsPopover.parentNode !== pageRoot) {
            pageRoot.appendChild(planActionsPopover);
        }
        if (wasOpen && restoreFocus && prevBtn && typeof prevBtn.focus === 'function') {
            prevBtn.focus();
        }
    }

    function openPlanActionsPopover(plan, triggerEl) {
        if (!planActionsPopover) {
            openPlanActionsSheet(plan, triggerEl);
            return;
        }
        if (activePopoverTrigger === triggerEl && !planActionsPopover.classList.contains('hidden')) {
            closePlanActionsPopover({ restoreFocus: true });
            return;
        }

        closePlanActionsPopover({ restoreFocus: false });
        setSettingsMenuOpen(false);

        const { group, index } = getPlanGroupState(plan.id);
        if (popoverMoveUpBtn) popoverMoveUpBtn.disabled = index <= 0;
        if (popoverMoveDownBtn) popoverMoveDownBtn.disabled = index < 0 || index >= group.length - 1;

        const anchor = triggerEl?.closest?.('.plan-more-anchor') || triggerEl?.parentNode || pageRoot;
        if (anchor && planActionsPopover.parentNode !== anchor) {
            anchor.appendChild(planActionsPopover);
        }

        activePopoverPlanId = plan.id;
        activePopoverTrigger = triggerEl || null;
        planActionsPopover.classList.remove('hidden');
        triggerEl?.setAttribute?.('aria-expanded', 'true');

        const firstEnabled = [
            popoverSubtasksBtn,
            popoverMoveUpBtn,
            popoverMoveDownBtn,
            popoverEditBtn,
            popoverDeleteBtn
        ].find((btn) => btn && !btn.disabled);
        firstEnabled?.focus?.();
    }

    function openPlanActionsSheet(plan, triggerEl) {
        if (!planActionsSheet || !actionsSheetController) return;
        sheetPlanId = plan.id;
        if (planActionsTitle) {
            planActionsTitle.textContent = plan.text;
        }
        const { group, index } = getPlanGroupState(plan.id);
        if (sheetMoveUpBtn) {
            sheetMoveUpBtn.disabled = index <= 0;
        }
        if (sheetMoveDownBtn) {
            sheetMoveDownBtn.disabled = index < 0 || index >= group.length - 1;
        }
        actionsSheetController.open({
            returnFocusTo: triggerEl,
            initialFocus: sheetSubtasksBtn || planActionsCloseBtn
        });
    }

    function movePlanByOffset(planId, offset) {
        const { target, pending, completed, group, index } = getPlanGroupState(planId);
        if (!target) return;
        const toIdx = index + offset;
        if (index < 0 || toIdx < 0 || toIdx >= group.length) return;

        const nextGroup = group.map((p) => p.id);
        [nextGroup[index], nextGroup[toIdx]] = [nextGroup[toIdx], nextGroup[index]];
        const orderedIds = target.completed
            ? [...pending.map((p) => p.id), ...nextGroup]
            : [...nextGroup, ...completed.map((p) => p.id)];

        const result = plansService.reorderPlans(orderedIds);
        if (!result.ok) {
            showToast(result.error.userMessage, 'error');
            return;
        }
        const movedItem = findItemByDatasetId(list, '.plan-item', planId);
        (movedItem?.querySelector('.plan-more-btn') || movedItem?.querySelector('.plan-body-btn'))?.focus();
        showToast('Ordem dos planos atualizada.', 'info');
    }

    async function confirmAndDeletePlan(plan) {
        const confirmed = await showConfirmDialog({
            title: 'Excluir plano',
            message: `Tem certeza que deseja excluir o plano "${plan.text}"?`,
            confirmLabel: 'Excluir',
            cancelLabel: 'Cancelar',
            danger: true
        });
        if (scope.isAborted()) return;
        if (confirmed) {
            const result = plansService.deletePlan(plan.id);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                return;
            }
            showToast('Plano excluído.', 'info');
        }
    }

    function renderPlans() {
        closePlanActionsPopover({ restoreFocus: false });
        const plans = plansService.getPlans();
        clearElement(list);
        if (plans.length === 0) {
            const li = createElement('li', { className: 'plans-empty-item' });
            const emptyHolder = createElement('div', { className: 'ui-card plans-empty-card' });
            const rendered = renderRichEmptyState(emptyHolder, {
                iconName: 'list-check',
                artName: 'empty-plans',
                handPhrase: 'Que tal um plano para o próximo fim de semana?',
                title: 'Nenhum plano ainda',
                text: 'Crie um objetivo para acompanhar etapas e prazos.',
                actionLabel: planFormController ? 'Novo plano' : '',
                onAction: planFormController ? () => openPlanFormModal({ triggerEl: newPlanBtn }) : null
            });
            if (rendered) {
                li.appendChild(emptyHolder);
                list.replaceChildren(li);
            } else {
                renderEmptyState(list, 'li', 'plans-empty-state', 'Nenhum plano ainda.');
            }
        } else {
            const pendingPlans = plans.filter((p) => !p.completed);
            const completedPlans = plans.filter((p) => Boolean(p.completed));
            const fragment = document.createDocumentFragment();
            pendingPlans.forEach((plan) => {
                fragment.appendChild(createPlanElement(plan));
            });
            if (completedPlans.length > 0) {
                fragment.appendChild(
                    createElement('li', {
                        className: 'plans-group-header',
                        attrs: { role: 'presentation' },
                        children: [
                            createElement('span', {
                                className: 'plans-group-label tabular-nums',
                                text: `Concluídos (${completedPlans.length})`
                            })
                        ]
                    })
                );
                completedPlans.forEach((plan) => {
                    fragment.appendChild(createPlanElement(plan));
                });
            }
            list.replaceChildren(fragment);
        }

        updateProgress();
    }

    async function handleMainListClick(e) {
        const mainItem = e.target.closest('.plan-item');
        if (!mainItem) return;

        const mainPlanId = Number(mainItem.dataset.id);
        const mainPlan = getPlanById(mainPlanId);
        if (!mainPlan) return;

        const moreBtn = e.target.closest('.plan-more-btn');
        if (moreBtn) {
            if (isMobileViewport()) {
                openPlanActionsSheet(mainPlan, moreBtn);
            } else {
                openPlanActionsPopover(mainPlan, moreBtn);
            }
            return;
        }

        if (e.target.closest('.plan-checkbox')) {
            const result = plansService.togglePlan(mainPlanId);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                return;
            }
            const restoredItem = findItemByDatasetId(list, '.plan-item', mainPlanId);
            restoredItem?.querySelector('.plan-checkbox')?.focus();
            if (result.data.plan) {
                showToast(
                    result.data.plan.completed ? 'Plano marcado como concluído.' : 'Plano reaberto.',
                    'success'
                );
            }
            return;
        }

        const bodyBtn = e.target.closest('.plan-body-btn');
        if (bodyBtn) {
            openSubtaskModal(mainPlan, bodyBtn);
        }
    }

    function handleModalListClick(e) {
        const subItem = e.target.closest('.sub-plan-item');
        const plan = getPlanInModal();
        if (!subItem || !plan) return;

        const subPlanId = Number(subItem.dataset.id);

        if (e.target.closest('.delete-btn')) {
            const removedSubtask = Array.isArray(plan.subtasks)
                ? plan.subtasks.find((s) => s.id === subPlanId) || null
                : null;
            const result = plansService.deleteSubtask(plan.id, subPlanId);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                return;
            }
            renderSubtasksInModal();
            if (removedSubtask) {
                showToast('Etapa removida.', {
                    type: 'info',
                    durationMs: 6000,
                    action: {
                        label: 'Desfazer',
                        onClick: () => {
                            const addRes = plansService.addSubtask(plan.id, removedSubtask.text);
                            if (addRes.ok && removedSubtask.completed) {
                                const updated = getPlanById(plan.id);
                                const restored = updated?.subtasks?.[updated.subtasks.length - 1];
                                if (restored) {
                                    plansService.toggleSubtask(plan.id, restored.id);
                                }
                            }
                            renderSubtasksInModal();
                        }
                    }
                });
            }
            return;
        }

        if (e.target.closest('.plan-checkbox')) {
            const result = plansService.toggleSubtask(plan.id, subPlanId);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                return;
            }
            renderSubtasksInModal();
            const restoredSubItem = findItemByDatasetId(modalSubtaskList, '.sub-plan-item', subPlanId);
            restoredSubItem?.querySelector('.plan-checkbox')?.focus();
        }
    }

    if (newPlanBtn) {
        scope.on(newPlanBtn, 'click', () => {
            openPlanFormModal({ triggerEl: newPlanBtn });
        });
    }

    if (planFormCancelBtn && planFormController) {
        scope.on(planFormCancelBtn, 'click', () => {
            planFormController.close({ restoreFocus: true });
        });
    }

    if (subtaskDoneBtn && modalController) {
        scope.on(subtaskDoneBtn, 'click', () => {
            modalController.close({ restoreFocus: true });
        });
    }

    if (sheetSubtasksBtn && actionsSheetController) {
        scope.on(sheetSubtasksBtn, 'click', () => {
            const plan = getPlanById(sheetPlanId);
            actionsSheetController.close({ restoreFocus: false });
            if (plan) {
                const targetItem = findItemByDatasetId(list, '.plan-item', plan.id);
                const trigger = targetItem?.querySelector('.plan-more-btn') || targetItem?.querySelector('.plan-body-btn');
                openSubtaskModal(plan, trigger);
            }
        });
    }

    if (sheetMoveUpBtn && actionsSheetController) {
        scope.on(sheetMoveUpBtn, 'click', () => {
            const targetId = sheetPlanId;
            actionsSheetController.close({ restoreFocus: false });
            if (targetId !== null) {
                movePlanByOffset(targetId, -1);
            }
        });
    }

    if (sheetMoveDownBtn && actionsSheetController) {
        scope.on(sheetMoveDownBtn, 'click', () => {
            const targetId = sheetPlanId;
            actionsSheetController.close({ restoreFocus: false });
            if (targetId !== null) {
                movePlanByOffset(targetId, 1);
            }
        });
    }

    if (sheetEditBtn && actionsSheetController) {
        scope.on(sheetEditBtn, 'click', () => {
            const plan = getPlanById(sheetPlanId);
            actionsSheetController.close({ restoreFocus: false });
            if (plan) {
                const targetItem = findItemByDatasetId(list, '.plan-item', plan.id);
                const trigger = targetItem?.querySelector('.plan-more-btn') || targetItem?.querySelector('.plan-body-btn');
                openPlanFormModal({ plan, triggerEl: trigger });
            }
        });
    }

    if (sheetDeleteBtn && actionsSheetController) {
        scope.on(sheetDeleteBtn, 'click', async () => {
            const plan = getPlanById(sheetPlanId);
            actionsSheetController.close({ restoreFocus: true });
            if (plan) {
                await confirmAndDeletePlan(plan);
            }
        });
    }

    if (popoverSubtasksBtn) {
        scope.on(popoverSubtasksBtn, 'click', () => {
            const plan = getPlanById(activePopoverPlanId);
            const trigger = activePopoverTrigger;
            closePlanActionsPopover({ restoreFocus: false });
            if (plan) {
                openSubtaskModal(plan, trigger);
            }
        });
    }

    if (popoverMoveUpBtn) {
        scope.on(popoverMoveUpBtn, 'click', () => {
            const targetId = activePopoverPlanId;
            closePlanActionsPopover({ restoreFocus: false });
            if (targetId !== null) {
                movePlanByOffset(targetId, -1);
            }
        });
    }

    if (popoverMoveDownBtn) {
        scope.on(popoverMoveDownBtn, 'click', () => {
            const targetId = activePopoverPlanId;
            closePlanActionsPopover({ restoreFocus: false });
            if (targetId !== null) {
                movePlanByOffset(targetId, 1);
            }
        });
    }

    if (popoverEditBtn) {
        scope.on(popoverEditBtn, 'click', () => {
            const plan = getPlanById(activePopoverPlanId);
            const trigger = activePopoverTrigger;
            closePlanActionsPopover({ restoreFocus: false });
            if (plan) {
                openPlanFormModal({ plan, triggerEl: trigger });
            }
        });
    }

    if (popoverDeleteBtn) {
        scope.on(popoverDeleteBtn, 'click', async () => {
            const plan = getPlanById(activePopoverPlanId);
            closePlanActionsPopover({ restoreFocus: true });
            if (plan) {
                await confirmAndDeletePlan(plan);
            }
        });
    }

    if (modalAddForm && newSubtaskInput) {
        scope.on(modalAddForm, 'submit', (e) => {
            e.preventDefault();
            const plan = getPlanInModal();
            if (!plan) return;

            const result = plansService.addSubtask(plan.id, newSubtaskInput.value);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                newSubtaskInput.focus();
                return;
            }

            renderSubtasksInModal();
            newSubtaskInput.value = '';
            newSubtaskInput.focus();
        });
    }

    const mobileSettingsBtn = createElement('button', {
        className: 'btn btn--icon',
        attrs: {
            id: 'plans-topbar-menu-btn',
            type: 'button',
            title: 'Opções dos planos',
            'aria-label': 'Opções dos planos',
            'aria-haspopup': 'menu',
            'aria-expanded': 'false',
            'aria-controls': 'settings-dropdown'
        },
        children: [createSvgIcon('more', { className: 'icon--20' })]
    });

    function setSettingsMenuOpen(open) {
        if (settingsDropdown) {
            settingsDropdown.classList.toggle('show', open);
        }
        if (settingsBtn) {
            settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
        mobileSettingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function toggleSettingsMenu() {
        if (!settingsDropdown) return;
        const willOpen = !settingsDropdown.classList.contains('show');
        if (willOpen) {
            closePlanActionsPopover({ restoreFocus: false });
        }
        setSettingsMenuOpen(willOpen);
    }

    if (settingsDropdown) {
        scope.on(window, 'click', (e) => {
            const clickedSettingsTrigger = (settingsBtn && settingsBtn.contains(e.target))
                || mobileSettingsBtn.contains(e.target);
            if (!clickedSettingsTrigger && !settingsDropdown.contains(e.target)) {
                setSettingsMenuOpen(false);
            }
            if (
                planActionsPopover
                && !planActionsPopover.classList.contains('hidden')
                && !planActionsPopover.contains(e.target)
                && !e.target.closest?.('.plan-more-btn')
            ) {
                closePlanActionsPopover({ restoreFocus: false });
            }
        });

        scope.on(document, 'keydown', (e) => {
            if (e.key === 'Escape' && planActionsPopover && !planActionsPopover.classList.contains('hidden')) {
                e.preventDefault();
                closePlanActionsPopover({ restoreFocus: true });
                return;
            }
            if (e.key === 'Escape' && settingsDropdown.classList.contains('show')) {
                e.preventDefault();
                setSettingsMenuOpen(false);
                if (isMobileViewport()) {
                    mobileSettingsBtn.focus();
                } else {
                    settingsBtn?.focus();
                }
            }
        });
    }

    function exportPlans() {
        const payload = plansService.exportPlansPayload();
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute('href', payload.dataUrl);
        downloadAnchorNode.setAttribute('download', payload.filename);
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
        setSettingsMenuOpen(false);
        showToast('Planos exportados em JSON.', 'success');
    }

    function importPlans(event) {
        const file = event.target.files?.[0];
        if (!file) return;

        if (file.name && !/\.json$/i.test(file.name)) {
            setSettingsMenuOpen(false);
            if (fileInput) fileInput.value = '';
            showToast('Selecione um arquivo com extensão .json.', 'error');
            return;
        }

        const mime = typeof file.type === 'string' ? file.type.trim().toLowerCase() : '';
        if (mime && !ALLOWED_JSON_MIME_TYPES.has(mime) && !mime.endsWith('+json')) {
            setSettingsMenuOpen(false);
            if (fileInput) fileInput.value = '';
            showToast('Tipo de arquivo inválido para importação JSON.', 'error');
            return;
        }

        if (typeof file.size === 'number') {
            if (file.size === 0) {
                setSettingsMenuOpen(false);
                if (fileInput) fileInput.value = '';
                showToast('O arquivo selecionado está vazio.', 'error');
                return;
            }
            if (file.size > PLANS_IMPORT_LIMITS.maxFileBytes) {
                setSettingsMenuOpen(false);
                if (fileInput) fileInput.value = '';
                showToast(
                    `O arquivo excede o limite máximo de ${Math.round(PLANS_IMPORT_LIMITS.maxFileBytes / 1024)} KB.`,
                    'error'
                );
                return;
            }
        }

        const reader = new FileReader();
        reader.onerror = () => {
            if (scope.isAborted()) return;
            setSettingsMenuOpen(false);
            showToast(
                toUserErrorMessage(new AppError(ERROR_CODES.STORAGE_READ_ERROR, 'Não foi possível ler o arquivo selecionado.')),
                'error'
            );
        };
        reader.onload = async function (e) {
            if (scope.isAborted()) return;
            try {
                const parsed = plansService.parseAndValidateImport(e.target?.result);
                if (!parsed.ok) {
                    showToast(`Erro: ${parsed.error.userMessage}`, 'error');
                } else {
                    setSettingsMenuOpen(false);
                    const confirmed = await showConfirmDialog({
                        title: 'Importar planos',
                        message: 'Isso substituirá os planos atuais. Deseja continuar?',
                        confirmLabel: 'Substituir planos',
                        cancelLabel: 'Cancelar'
                    });
                    if (scope.isAborted()) return;
                    if (confirmed) {
                        const saved = plansService.replacePlans(parsed.data);
                        if (!saved.ok) {
                            showToast(saved.error.userMessage, 'error');
                        } else {
                            showToast('Planos importados com sucesso.', 'success');
                        }
                    }
                }
            } catch {
                showToast('Erro ao ler o arquivo. Verifique se é um JSON válido.', 'error');
            } finally {
                setSettingsMenuOpen(false);
            }
        };
        reader.readAsText(file, 'utf-8');
        if (fileInput) fileInput.value = '';
    }

    function getDragAfterElement(container, y) {
        const draggableElements = [...container.querySelectorAll('.plan-item:not(.dragging)')];
        return draggableElements.reduce(
            (closest, child) => {
                const box = child.getBoundingClientRect();
                const offset = y - box.top - box.height / 2;
                if (offset < 0 && offset > closest.offset) {
                    return { offset, element: child };
                }
                return closest;
            },
            { offset: Number.NEGATIVE_INFINITY }
        ).element;
    }

    scope.on(list, 'dragstart', (e) => {
        const item = e.target.closest('.plan-item');
        if (item) item.classList.add('dragging');
    });

    scope.on(list, 'dragend', (e) => {
        const item = e.target.closest('.plan-item');
        if (item) item.classList.remove('dragging');
    });

    scope.on(list, 'dragover', (e) => {
        e.preventDefault();
        const draggingItem = list.querySelector('.dragging');
        if (!draggingItem) return;

        const afterElement = getDragAfterElement(list, e.clientY);
        list.insertBefore(draggingItem, afterElement);
    });

    scope.on(list, 'drop', () => {
        const domIds = [...list.querySelectorAll('.plan-item')].map((item) => Number(item.dataset.id));
        const completedById = new Map(plansService.getPlans().map((p) => [p.id, Boolean(p.completed)]));
        const pendingIds = domIds.filter((id) => !completedById.get(id));
        const completedIds = domIds.filter((id) => Boolean(completedById.get(id)));
        const result = plansService.reorderPlans([...pendingIds, ...completedIds]);
        if (!result.ok) {
            showToast(result.error.userMessage, 'error');
            renderPlans();
        }
    });

    scope.on(form, 'submit', (e) => {
        e.preventDefault();
        const rawText = textInput ? textInput.value : '';
        const rawDate = dateInput ? dateInput.value : null;

        if (editingPlanId !== null) {
            const result = plansService.editPlan(editingPlanId, rawText, rawDate || null);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                textInput?.focus();
                return;
            }
            const editedId = editingPlanId;
            if (planFormController?.isOpen()) {
                planFormController.close({ restoreFocus: false });
            } else {
                editingPlanId = null;
                safeResetForm(form);
            }
            const restoredItem = findItemByDatasetId(list, '.plan-item', editedId);
            restoredItem?.querySelector('.plan-more-btn')?.focus();
            showToast('Plano atualizado.', 'success');
            return;
        }

        const result = plansService.addPlan(rawText, rawDate || null);
        if (!result.ok) {
            showToast(result.error.userMessage, 'error');
            textInput?.focus();
            return;
        }
        safeResetForm(form);
        if (planFormController?.isOpen()) {
            planFormController.close({ restoreFocus: true });
        }
        showToast('Plano adicionado.', 'success');
    });

    scope.on(list, 'click', handleMainListClick);

    if (settingsBtn) scope.on(settingsBtn, 'click', toggleSettingsMenu);
    scope.on(mobileSettingsBtn, 'click', toggleSettingsMenu);
    if (exportBtn) scope.on(exportBtn, 'click', exportPlans);
    if (importBtn && fileInput) scope.on(importBtn, 'click', () => fileInput.click());
    if (fileInput) scope.on(fileInput, 'change', importPlans);
    if (resetPlansBtn) {
        scope.on(resetPlansBtn, 'click', async () => {
            setSettingsMenuOpen(false);
            const confirmed = await showConfirmDialog({
                title: 'Restaurar planos de demonstração',
                message: 'Restaurar a lista de planos para os dados iniciais da demonstração?',
                confirmLabel: 'Restaurar',
                cancelLabel: 'Cancelar',
                danger: true
            });
            if (scope.isAborted()) return;
            if (confirmed) {
                const result = plansService.resetPlans();
                if (!result.ok) {
                    showToast(result.error.userMessage, 'error');
                    return;
                }
                showToast('Lista de planos restaurada.', 'success');
            }
        });
    }

    if (modalSubtaskList) scope.on(modalSubtaskList, 'click', handleModalListClick);

    plansService.subscribe(
        () => {
            if (currentPlanIdInModal === null) {
                renderPlans();
            } else {
                renderSubtasksInModal();
                updateProgress();
            }
        },
        { signal: scope.signal }
    );

    setTopbar({
        title: 'Planos',
        showBrandMark: false,
        actions: [mobileSettingsBtn]
    });
    setFab({
        label: 'Novo plano',
        onClick: (_event, fabEl) => openPlanFormModal({ triggerEl: fabEl || newPlanBtn })
    });

    if (signal && typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', () => {
            closePlanActionsPopover({ restoreFocus: false });
            setFab(null);
        }, { once: true });
    }

    renderPlans();

    return () => {
        closePlanActionsPopover({ restoreFocus: false });
        scope.dispose();
        setFab(null);
        setTopbar({ actions: [] });
    };
}
