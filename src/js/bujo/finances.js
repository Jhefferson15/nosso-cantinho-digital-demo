import { showToast } from '../components/feedback.js';
import { createSvgIcon } from '../components/icons.js';
import { createModalController } from '../components/modal-a11y.js';
import {
    bindSegmentedRadioGroup,
    createMonthNavigator,
    renderRichEmptyState
} from '../components/ui-shared.js';
import { calculateMonthlyFinances, formatCurrencyBRL, getMonthKey } from '../core/bujo-logic.js';
import { clearElement, createElement, safeResetForm } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { setPagePrimaryAction } from '../router/navigation.js';
import { bujoService } from '../services/bujo-service.js';
import { renderFinanceChart } from './graph.js';

function formatSignedAmount(amount, sign) {
    const absText = formatCurrencyBRL(Math.abs(amount));
    if (sign === '+') return `+${absText}`;
    if (sign === '-') return `\u2212${absText}`;
    return absText;
}

export default function initFinancesView({ signal } = {}) {
    const scope = createEventScope(signal);

    const monthYearEl = document.getElementById('finances-month-year');
    const prevMonthBtn = document.getElementById('finances-prev-month');
    const nextMonthBtn = document.getElementById('finances-next-month');

    const summaryIncomeEl = document.getElementById('summary-income');
    const summaryExpensesEl = document.getElementById('summary-expenses');
    const summaryBalanceEl = document.getElementById('summary-balance');

    const modal = document.getElementById('transaction-modal');
    const closeBtn = document.getElementById('transaction-close-btn');
    const cancelBtn = document.getElementById('transaction-cancel-btn');
    const form = document.getElementById('transaction-form');
    const typeGroup = document.getElementById('transaction-type-group');
    const descriptionEl = document.getElementById('transaction-description');
    const amountEl = document.getElementById('transaction-amount');
    const transactionsListEl = document.getElementById('transactions-list');
    const chartContainerEl = document.getElementById('finance-chart-container');
    const chartToggleBtn = document.getElementById('finances-chart-toggle-btn');

    if (!monthYearEl || !transactionsListEl) return scope.dispose;

    const typeControl = bindSegmentedRadioGroup({
        container: typeGroup,
        scope
    });

    const modalController = modal
        ? createModalController({
            modalElement: modal,
            closeButton: closeBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => {
                safeResetForm(form);
                typeControl.setValue('income');
            }
        })
        : null;

    function openTransactionModal(triggerEl = null) {
        if (!modalController) return;
        modalController.open({
            returnFocusTo: triggerEl,
            initialFocus: descriptionEl || closeBtn
        });
    }

    const monthNav = createMonthNavigator({
        initialDate: new Date(),
        monthYearEl,
        prevBtn: prevMonthBtn,
        nextBtn: nextMonthBtn,
        scope,
        onChange: () => renderFinances()
    });

    const renderFinances = () => {
        const data = bujoService.getState();
        const currentDate = monthNav.getDate();
        const monthKey = getMonthKey(currentDate);
        const transactions = data.finances[monthKey] || [];

        monthNav.updateLabel();

        clearElement(transactionsListEl);
        if (transactions.length === 0) {
            const li = createElement('li', { className: 'transaction-empty-li' });
            renderRichEmptyState(li, {
                iconName: 'activity',
                artName: 'empty-finances',
                handPhrase: 'Nenhum lançamento por aqui ainda.',
                title: 'Nenhuma transação este mês',
                text: 'Registre receitas ou despesas para acompanhar o saldo mensal.',
                actionLabel: modalController ? 'Nova transação' : '',
                onAction: () => openTransactionModal(null)
            });
            transactionsListEl.replaceChildren(li);
        } else {
            const fragment = document.createDocumentFragment();
            transactions.forEach((trx, index) => {
                const isIncome = trx.type === 'income';

                const infoCol = createElement('div', {
                    className: 'transaction-info',
                    children: [
                        createElement('span', {
                            className: 'transaction-desc',
                            text: trx.description
                        }),
                        createElement('span', {
                            className: 'transaction-kind',
                            text: isIncome ? 'Receita' : 'Despesa'
                        })
                    ]
                });

                const amountSpan = createElement('span', {
                    className: 'amount tabular-nums',
                    text: formatSignedAmount(trx.amount, isIncome ? '+' : '-')
                });

                const deleteBtn = createElement('button', {
                    className: 'btn btn--icon delete-trx-btn',
                    dataset: { index },
                    attrs: {
                        type: 'button',
                        title: 'Excluir transação',
                        'aria-label': `Excluir transação ${trx.description}`
                    },
                    children: [createSvgIcon('trash', { className: 'icon--20' })]
                });

                const li = createElement('li', {
                    className: `transaction-item ${isIncome ? 'income' : 'expense'}`,
                    children: [infoCol, amountSpan, deleteBtn]
                });
                fragment.appendChild(li);
            });
            transactionsListEl.replaceChildren(fragment);
        }

        const { totalIncome, totalExpenses, balance } = calculateMonthlyFinances(transactions);
        if (summaryIncomeEl) {
            summaryIncomeEl.textContent = formatSignedAmount(totalIncome, '+');
        }
        if (summaryExpensesEl) {
            summaryExpensesEl.textContent = formatSignedAmount(totalExpenses, '-');
        }
        if (summaryBalanceEl) {
            const sign = balance > 0 ? '+' : balance < 0 ? '-' : '';
            summaryBalanceEl.textContent = formatSignedAmount(balance, sign);
            summaryBalanceEl.classList.toggle('is-positive', balance > 0);
            summaryBalanceEl.classList.toggle('is-negative', balance < 0);
        }

        if (chartContainerEl) {
            renderFinanceChart(chartContainerEl, data, { referenceDate: currentDate });
        }
    };

    if (chartToggleBtn && chartContainerEl) {
        scope.on(chartToggleBtn, 'click', () => {
            const expanded = chartToggleBtn.getAttribute('aria-expanded') === 'true';
            const nextExpanded = !expanded;
            chartToggleBtn.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
            chartContainerEl.classList.toggle('is-collapsed', !nextExpanded);
        });
    }

    if (cancelBtn && modalController) {
        scope.on(cancelBtn, 'click', () => modalController.close({ restoreFocus: true }));
    }

    if (form && descriptionEl && amountEl) {
        scope.on(form, 'submit', (e) => {
            e.preventDefault();
            const monthKey = getMonthKey(monthNav.getDate());
            const trxType = typeControl.getValue() || 'income';
            const result = bujoService.addTransaction(
                monthKey,
                descriptionEl.value,
                amountEl.value,
                trxType
            );
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                descriptionEl.focus();
                return;
            }

            modalController?.close({ restoreFocus: true, triggerCallback: false });
            safeResetForm(form);
            typeControl.setValue('income');
            showToast('Transação registrada.', 'success');
        });
    }

    scope.on(transactionsListEl, 'click', (e) => {
        const deleteBtn = e.target.closest('.delete-trx-btn');
        if (deleteBtn) {
            const index = parseInt(deleteBtn.dataset.index, 10);
            const monthKey = getMonthKey(monthNav.getDate());
            const removedTrx = bujoService.getState().finances?.[monthKey]?.[index] || null;
            const result = bujoService.deleteTransaction(monthKey, index);
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                return;
            }
            if (removedTrx) {
                showToast('Transação removida.', {
                    type: 'info',
                    durationMs: 6000,
                    action: {
                        label: 'Desfazer',
                        onClick: () => {
                            bujoService.addTransaction(
                                monthKey,
                                removedTrx.description,
                                removedTrx.amount,
                                removedTrx.type
                            );
                        }
                    }
                });
            } else {
                showToast('Transação removida.', 'info');
            }
        }
    });

    setPagePrimaryAction({
        label: 'Nova transação',
        onClick: (_event, triggerEl) => openTransactionModal(triggerEl)
    });

    renderFinances();

    bujoService.subscribe(() => {
        renderFinances();
    }, { signal: scope.signal });

    return scope.dispose;
}
