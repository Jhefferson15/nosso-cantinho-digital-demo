import { showToast } from '../components/feedback.js';
import { createSvgIcon } from '../components/icons.js';
import { createModalController } from '../components/modal-a11y.js';
import { openQuickAddDialog } from '../components/quick-add.js';
import {
    bindSegmentedRadioGroup,
    renderDailyLogList,
    renderRichEmptyState
} from '../components/ui-shared.js';
import {
    BUJO_MOOD_OPTIONS,
    calculateMonthlyFinances,
    formatCurrencyBRL,
    getDayKey,
    getMonthKey,
    normalizeGratitudeItems,
    summarizeMonthlyHabits,
    summarizeMonthlyMoods
} from '../core/bujo-logic.js';
import { capitalizeFirst, clearElement, createElement, safeResetForm } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { setPagePrimaryAction } from '../router/navigation.js';
import { bujoService } from '../services/bujo-service.js';

const MONTH_NOTES = [
    'Um dia de cada vez.',
    'Cuidar também é planejar.',
    'Pequenas coisas, grande caderno.',
    'Hoje merece uma linha.',
    'Guarde o que importa.',
    'Devagar também chega.',
    'Registre o simples.',
    'Mais respiro, menos pressa.',
    'O que se anota, se lembra.',
    'Mais um capítulo.',
    'Com calma e com carinho.',
    'Fechando o ano com gratidão.'
];

const SESSION_COVER_SETTLED_KEY = 'ncd_cover_settled';
const MOOD_WEEKDAY_LABELS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const MOOD_META_BY_LEVEL = new Map(BUJO_MOOD_OPTIONS.map((opt) => [opt.level, opt]));

function formatSignedAmount(amount, sign) {
    const absText = formatCurrencyBRL(Math.abs(amount));
    if (sign === '+') return `+ ${absText}`;
    if (sign === '-') return `\u2212 ${absText}`;
    return absText;
}

function formatCompactBalance(balance) {
    const sign = balance > 0 ? '+' : balance < 0 ? '-' : '';
    return formatSignedAmount(balance, sign);
}

export default function initDashboardView({ signal, referenceDate } = {}) {
    const scope = createEventScope(signal);
    const today = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
        ? new Date(referenceDate.getTime())
        : new Date();
    const todayKey = getDayKey(today);

    const todayDateEl = document.getElementById('dashboard-today-date');
    const todayCounterEl = document.getElementById('dashboard-today-counter');
    const listEl = document.getElementById('daily-log-widget-list');
    const goHabitsBtn = document.getElementById('dashboard-go-habits-btn');
    const goFinancesBtn = document.getElementById('dashboard-go-finances-btn');

    const moodCounterEl = document.getElementById('dashboard-mood-counter');
    const editMoodBtn = document.getElementById('dashboard-edit-mood-btn');
    const moodTodaySummaryEl = document.getElementById('mood-today-summary');
    const moodLegendEl = document.getElementById('mood-legend');
    const moodCalendarGridEl = document.getElementById('mood-calendar-grid');

    const moodModal = document.getElementById('mood-modal');
    const moodModalCloseBtn = document.getElementById('mood-modal-close-btn');
    const moodForm = document.getElementById('mood-form');
    const moodDialogDateEl = document.getElementById('mood-dialog-date');
    const moodOptionsGroup = document.getElementById('mood-options-group');
    const moodClearBtn = document.getElementById('mood-clear-btn');
    const moodCancelBtn = document.getElementById('mood-cancel-btn');

    const editGratitudeBtn = document.getElementById('dashboard-edit-gratitude-btn');
    const editGratitudeLabelEl = document.getElementById('dashboard-edit-gratitude-label');
    const gratitudeWidgetEl = document.getElementById('gratitude-summary-widget');

    const gratitudeModal = document.getElementById('gratitude-modal');
    const gratitudeModalCloseBtn = document.getElementById('gratitude-modal-close-btn');
    const gratitudeForm = document.getElementById('gratitude-form');
    const gratitudeInput1 = document.getElementById('gratitude-input-1');
    const gratitudeInput2 = document.getElementById('gratitude-input-2');
    const gratitudeInput3 = document.getElementById('gratitude-input-3');
    const gratitudeClearBtn = document.getElementById('gratitude-clear-btn');
    const gratitudeCancelBtn = document.getElementById('gratitude-cancel-btn');
    const gratitudeInputs = [gratitudeInput1, gratitudeInput2, gratitudeInput3].filter(Boolean);

    const moodControl = bindSegmentedRadioGroup({
        container: moodOptionsGroup,
        scope
    });

    const moodModalController = moodModal
        ? createModalController({
            modalElement: moodModal,
            closeButton: moodModalCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => {
                safeResetForm(moodForm);
                moodControl.setValue('4');
            }
        })
        : null;

    const gratitudeModalController = gratitudeModal
        ? createModalController({
            modalElement: gratitudeModal,
            closeButton: gratitudeModalCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => safeResetForm(gratitudeForm)
        })
        : null;

    function openMoodModal(triggerEl = editMoodBtn) {
        if (!moodModalController) return;
        const data = bujoService.getState();
        const currentMood = Object.prototype.hasOwnProperty.call(data.moods || {}, todayKey)
            ? data.moods[todayKey]
            : null;
        if (moodDialogDateEl) {
            moodDialogDateEl.textContent = capitalizeFirst(
                today.toLocaleDateString('pt-BR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long'
                })
            );
        }
        moodControl.setValue(currentMood ? String(currentMood) : '4');
        moodClearBtn?.classList.toggle('hidden', !currentMood);

        const selectedRadio = moodOptionsGroup?.querySelector('[aria-checked="true"]');
        moodModalController.open({
            returnFocusTo: triggerEl,
            initialFocus: selectedRadio || moodModalCloseBtn
        });
    }

    function openGratitudeModal(triggerEl = editGratitudeBtn) {
        if (!gratitudeModalController) return;
        const data = bujoService.getState();
        const currentItems = normalizeGratitudeItems(data.gratitude?.[todayKey]);
        const hasAny = currentItems.some(Boolean);
        gratitudeInputs.forEach((inputEl, idx) => {
            inputEl.value = currentItems[idx] || '';
        });
        gratitudeClearBtn?.classList.toggle('hidden', !hasAny);
        gratitudeModalController.open({
            returnFocusTo: triggerEl,
            initialFocus: gratitudeInput1 || gratitudeModalCloseBtn
        });
    }

    function openTodayQuickAdd(triggerEl) {
        openQuickAddDialog({
            date: today,
            title: 'Adicionar registro de hoje',
            triggerEl
        });
    }

    function renderTodayMeta(entriesCount) {
        if (todayDateEl) {
            todayDateEl.textContent = capitalizeFirst(
                today.toLocaleDateString('pt-BR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long'
                })
            );
        }
        if (todayCounterEl) {
            todayCounterEl.textContent = `${entriesCount} ${entriesCount === 1 ? 'registro' : 'registros'}`;
        }
    }

    function renderFinanceWidget() {
        const container = document.getElementById('finances-summary-widget');
        if (!container) return;

        const data = bujoService.getState();
        const monthKey = getMonthKey(today);
        const transactions = data.finances?.[monthKey] || [];
        const { totalIncome, totalExpenses, balance } = calculateMonthlyFinances(transactions);

        const maxFlow = Math.max(totalIncome, totalExpenses, 1);
        const incomePct = totalIncome > 0 ? Math.max(4, Math.round((totalIncome / maxFlow) * 100)) : 0;
        const expensePct = totalExpenses > 0 ? Math.max(4, Math.round((totalExpenses / maxFlow) * 100)) : 0;

        const balanceSign = balance > 0 ? '+' : balance < 0 ? '-' : '';
        const balanceTone = balance > 0 ? 'is-positive' : balance < 0 ? 'is-negative' : '';

        const incomeFill = createElement('div', { className: 'dashboard-flow-fill dashboard-flow-fill--income' });
        incomeFill.style.width = `${incomePct}%`;

        const expenseFill = createElement('div', { className: 'dashboard-flow-fill dashboard-flow-fill--expense' });
        expenseFill.style.width = `${expensePct}%`;

        container.replaceChildren(
            createElement('div', {
                className: 'dashboard-balance-block',
                children: [
                    createElement('span', { className: 'dashboard-balance-label', text: 'Saldo do mês' }),
                    createElement('p', {
                        className: `dashboard-balance-value tabular-nums ${balanceTone}`.trim(),
                        text: formatSignedAmount(balance, balanceSign)
                    })
                ]
            }),
            createElement('div', {
                className: 'dashboard-flow-rows',
                children: [
                    createElement('div', {
                        className: 'dashboard-flow-row',
                        children: [
                            createElement('div', {
                                className: 'dashboard-flow-head',
                                children: [
                                    createElement('span', {
                                        className: 'dashboard-flow-name',
                                        children: [
                                            createSvgIcon('arrow-up-right', { className: 'icon--16 dashboard-flow-icon--income' }),
                                            createElement('span', { text: 'Receitas' })
                                        ]
                                    }),
                                    createElement('span', {
                                        className: 'dashboard-flow-amount dashboard-flow-amount--income tabular-nums',
                                        text: formatSignedAmount(totalIncome, '+')
                                    })
                                ]
                            }),
                            createElement('div', {
                                className: 'dashboard-flow-track',
                                attrs: { 'aria-hidden': 'true' },
                                children: [incomeFill]
                            })
                        ]
                    }),
                    createElement('div', {
                        className: 'dashboard-flow-row',
                        children: [
                            createElement('div', {
                                className: 'dashboard-flow-head',
                                children: [
                                    createElement('span', {
                                        className: 'dashboard-flow-name',
                                        children: [
                                            createSvgIcon('arrow-down-left', { className: 'icon--16 dashboard-flow-icon--expense' }),
                                            createElement('span', { text: 'Despesas' })
                                        ]
                                    }),
                                    createElement('span', {
                                        className: 'dashboard-flow-amount dashboard-flow-amount--expense tabular-nums',
                                        text: formatSignedAmount(totalExpenses, '-')
                                    })
                                ]
                            }),
                            createElement('div', {
                                className: 'dashboard-flow-track',
                                attrs: { 'aria-hidden': 'true' },
                                children: [expenseFill]
                            })
                        ]
                    })
                ]
            })
        );
    }

    function renderDailyLogWidget() {
        const data = bujoService.getState();
        const dayKey = getDayKey(today);
        const entries = data.monthlyLogs?.[dayKey] || [];
        renderTodayMeta(entries.length);
        if (!listEl) return;

        renderDailyLogList({
            listEl,
            entries,
            itemClassName: 'daily-log-item',
            emptyTitle: 'Nada registrado hoje',
            emptyMessage: 'Adicione uma tarefa, evento ou nota para acompanhar o dia.',
            emptyIcon: 'calendar',
            emptyArt: 'empty-log',
            emptyHandPhrase: 'Hoje ainda está em branco.',
            emptyActionLabel: 'Adicionar registro',
            onEmptyAction: () => openTodayQuickAdd(null)
        });
    }

    function renderHabitsWidget() {
        const container = document.getElementById('habits-summary-widget');
        if (!container) return;

        const data = bujoService.getState();
        const monthKey = getMonthKey(today);
        const habits = data.habits?.[monthKey] || {};
        const summaries = summarizeMonthlyHabits(habits).slice(0, 3);

        clearElement(container);
        if (summaries.length === 0) {
            renderRichEmptyState(container, {
                iconName: 'check-circle',
                artName: 'empty-habits',
                handPhrase: 'Um hábito pequeno já é um começo.',
                title: 'Nenhum hábito este mês',
                text: 'Crie hábitos mensais para acompanhar sua consistência.',
                actionLabel: 'Ir para Hábitos',
                onAction: () => document.getElementById('bujo-tab-habits')?.click()
            });
            return;
        }

        const fragment = document.createDocumentFragment();
        summaries.forEach((habit) => {
            const fill = createElement('div', {
                className: `ui-progress-fill ${habit.percentage >= 100 ? 'ui-progress-fill--complete' : ''}`.trim()
            });
            fill.style.width = `${habit.percentage}%`;

            const track = createElement('div', {
                className: 'ui-progress-track',
                attrs: {
                    role: 'progressbar',
                    'aria-label': `Progresso do hábito ${habit.name}`,
                    'aria-valuemin': '0',
                    'aria-valuemax': '100',
                    'aria-valuenow': String(habit.percentage)
                },
                children: [fill]
            });

            const item = createElement('div', {
                className: 'habit-summary-row',
                children: [
                    createElement('span', {
                        className: 'habit-summary-label',
                        text: habit.name
                    }),
                    track,
                    createElement('span', {
                        className: 'habit-summary-pct tabular-nums',
                        text: `${habit.percentage}%`
                    })
                ]
            });
            fragment.appendChild(item);
        });

        container.replaceChildren(fragment);
    }

    function renderMonthCover() {
        const coverEl = document.getElementById('month-cover');
        if (!coverEl) return;

        const year = today.getFullYear();
        const month = today.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const todayDate = today.getDate();
        const monthKey = getMonthKey(today);
        const data = bujoService.getState();

        const titleEl = document.getElementById('month-cover-title');
        if (titleEl) {
            titleEl.textContent = capitalizeFirst(today.toLocaleDateString('pt-BR', { month: 'long' }));
        }
        const yearEl = document.getElementById('month-cover-year');
        if (yearEl) {
            yearEl.textContent = String(year);
        }
        const noteEl = document.getElementById('month-cover-note');
        if (noteEl) {
            noteEl.textContent = MONTH_NOTES[month % MONTH_NOTES.length];
        }

        const captionText = `Dia ${todayDate} de ${daysInMonth}`;
        const captionEl = document.getElementById('month-cover-caption');
        if (captionEl) {
            captionEl.textContent = captionText;
        }

        const dotsEl = document.getElementById('month-dots');
        if (dotsEl) {
            dotsEl.setAttribute('aria-label', captionText);
            const dotsFrag = document.createDocumentFragment();
            for (let d = 1; d <= daysInMonth; d += 1) {
                const dayDate = new Date(year, month, d);
                const dayEntries = data.monthlyLogs?.[getDayKey(dayDate)] || [];
                const classes = ['month-dot'];
                if (d < todayDate) classes.push('is-past');
                else if (d === todayDate) classes.push('is-today');
                else classes.push('is-future');
                if (dayEntries.length > 0) classes.push('has-entries');

                dotsFrag.appendChild(
                    createElement('li', {
                        className: classes.join(' '),
                        attrs: { 'aria-hidden': 'true' }
                    })
                );
            }
            dotsEl.replaceChildren(dotsFrag);
        }

        const statsEl = document.getElementById('month-cover-stats');
        if (statsEl) {
            let totalEntries = 0;
            const monthPrefix = `${monthKey}-`;
            for (const [k, list] of Object.entries(data.monthlyLogs || {})) {
                if (k.startsWith(monthPrefix) && Array.isArray(list)) {
                    totalEntries += list.length;
                }
            }
            const summaries = summarizeMonthlyHabits(data.habits?.[monthKey] || {});
            const avgHabitsPct = summaries.length > 0
                ? Math.round(summaries.reduce((acc, item) => acc + item.percentage, 0) / summaries.length)
                : 0;
            const { balance } = calculateMonthlyFinances(data.finances?.[monthKey] || []);

            const stats = [
                { value: String(totalEntries), label: totalEntries === 1 ? 'registro no mês' : 'registros no mês' },
                { value: `${avgHabitsPct}%`, label: 'hábitos no mês' },
                { value: formatCompactBalance(balance), label: 'saldo do mês' }
            ];

            const statNodes = stats.map((stat) =>
                createElement('li', {
                    className: 'month-cover-stat',
                    children: [
                        createElement('span', { className: 'month-cover-stat-val tabular-nums', text: stat.value }),
                        createElement('span', { className: 'month-cover-stat-lbl', text: stat.label })
                    ]
                })
            );
            statsEl.replaceChildren(...statNodes);
        }

        try {
            if (!sessionStorage.getItem(SESSION_COVER_SETTLED_KEY)) {
                sessionStorage.setItem(SESSION_COVER_SETTLED_KEY, '1');
                coverEl.classList.add('is-settling');
            }
        } catch {
            // sessionStorage indisponivel; mantem sem animacao de sessao
        }
    }

    function renderMoodWidget() {
        const data = bujoService.getState();
        const year = today.getFullYear();
        const month = today.getMonth();
        const summary = summarizeMonthlyMoods(data.moods, year, month);
        const todayMood = Object.prototype.hasOwnProperty.call(data.moods || {}, todayKey)
            ? data.moods[todayKey]
            : null;
        const todayMeta = todayMood ? MOOD_META_BY_LEVEL.get(todayMood) : null;

        if (moodCounterEl) {
            moodCounterEl.textContent = `${summary.recordedCount} de ${summary.daysInMonth} dias`;
        }
        if (editMoodBtn) {
            editMoodBtn.textContent = todayMeta ? 'Editar hoje' : 'Registrar hoje';
            editMoodBtn.setAttribute(
                'aria-label',
                todayMeta ? 'Editar humor de hoje' : 'Registrar humor de hoje'
            );
        }

        if (moodTodaySummaryEl) {
            const tone = todayMeta ? String(todayMeta.level) : 'none';
            const iconName = todayMeta ? todayMeta.icon : 'mood-none';
            const iconClass = `icon--24 mood-glyph mood-tone--${tone} ${todayMeta ? 'app-icon--duo' : ''}`.trim();
            moodTodaySummaryEl.replaceChildren(
                createElement('span', {
                    className: 'mood-today-badge',
                    children: [
                        createSvgIcon(iconName, { className: iconClass }),
                        createElement('span', { className: 'mood-today-prefix', text: 'Hoje:' }),
                        createElement('strong', {
                            className: 'mood-today-value',
                            text: todayMeta ? todayMeta.label : 'Sem registro'
                        })
                    ]
                })
            );
        }

        if (moodLegendEl) {
            const legendItems = [
                ...BUJO_MOOD_OPTIONS,
                { level: 'none', label: 'Sem registro', icon: 'mood-none' }
            ];
            const legendNodes = legendItems.map((opt) =>
                createElement('span', {
                    className: 'mood-legend-item',
                    children: [
                        createSvgIcon(opt.icon, {
                            className: `icon--16 mood-glyph mood-tone--${opt.level} ${opt.level !== 'none' ? 'app-icon--duo' : ''}`.trim()
                        }),
                        createElement('span', { className: 'mood-legend-label', text: opt.label })
                    ]
                })
            );
            moodLegendEl.replaceChildren(...legendNodes);
        }

        if (moodCalendarGridEl) {
            const firstWeekday = new Date(year, month, 1).getDay();
            const todayNum = today.getDate();
            const frag = document.createDocumentFragment();

            moodCalendarGridEl.setAttribute(
                'aria-label',
                `Calendário de humor do mês: ${summary.recordedCount} de ${summary.daysInMonth} dias registrados`
            );

            for (const dayName of MOOD_WEEKDAY_LABELS) {
                frag.appendChild(
                    createElement('span', {
                        className: 'mood-cal-weekday',
                        text: dayName,
                        attrs: { 'aria-hidden': 'true' }
                    })
                );
            }

            for (let i = 0; i < firstWeekday; i += 1) {
                frag.appendChild(
                    createElement('span', {
                        className: 'mood-cal-day mood-cal-day--empty',
                        attrs: { 'aria-hidden': 'true' }
                    })
                );
            }

            for (const entry of summary.days) {
                const isToday = entry.day === todayNum;
                const tone = entry.mood ? String(entry.mood) : 'none';
                const iconName = entry.mood ? `mood-${entry.mood}` : 'mood-none';
                const moodLabel = entry.mood ? MOOD_META_BY_LEVEL.get(entry.mood)?.label || '' : 'Sem registro';

                const classes = ['mood-cal-day'];
                if (isToday) classes.push('is-today');
                if (entry.mood) classes.push('is-recorded');

                frag.appendChild(
                    createElement('div', {
                        className: classes.join(' '),
                        attrs: {
                            'aria-label': `Dia ${entry.day}: ${moodLabel}${isToday ? ' (hoje)' : ''}`
                        },
                        children: [
                            createElement('span', {
                                className: 'mood-cal-glyph',
                                attrs: { 'aria-hidden': 'true' },
                                children: [
                                    createSvgIcon(iconName, {
                                        className: `icon--28 mood-glyph mood-tone--${tone} ${entry.mood ? 'app-icon--duo' : ''}`.trim()
                                    })
                                ]
                            }),
                            createElement('span', {
                                className: 'mood-cal-num tabular-nums',
                                text: String(entry.day)
                            })
                        ]
                    })
                );
            }

            moodCalendarGridEl.replaceChildren(frag);
        }
    }

    function renderGratitudeWidget() {
        if (!gratitudeWidgetEl) return;
        const data = bujoService.getState();
        const items = normalizeGratitudeItems(data.gratitude?.[todayKey]);
        const hasAny = items.some(Boolean);

        if (editGratitudeLabelEl) {
            editGratitudeLabelEl.textContent = hasAny ? 'Editar hoje' : 'Escrever hoje';
        }
        if (editGratitudeBtn) {
            editGratitudeBtn.setAttribute(
                'aria-label',
                hasAny ? 'Editar gratidão de hoje' : 'Escrever gratidão de hoje'
            );
        }

        clearElement(gratitudeWidgetEl);
        if (!hasAny) {
            renderRichEmptyState(gratitudeWidgetEl, {
                iconName: 'pen',
                artName: 'empty-gratitude',
                handPhrase: 'Escreva a primeira.',
                title: 'Nenhuma gratidão registrada hoje',
                text: 'Guarde até três coisas boas que aconteceram no dia.',
                actionLabel: 'Escrever gratidão',
                onAction: () => openGratitudeModal(editGratitudeBtn)
            });
            return;
        }

        const listNode = createElement('ol', {
            className: 'gratitude-ruled-list',
            children: items.map((text, idx) =>
                createElement('li', {
                    className: `gratitude-ruled-line ${text ? '' : 'gratitude-ruled-line--empty'}`.trim(),
                    children: [
                        createElement('span', {
                            className: 'gratitude-line-num tabular-nums',
                            text: String(idx + 1),
                            attrs: { 'aria-hidden': 'true' }
                        }),
                        createElement('span', {
                            className: `gratitude-line-text ${text ? '' : 'gratitude-line-text--empty'}`.trim(),
                            text: text || 'Espaço livre'
                        })
                    ]
                })
            )
        });
        gratitudeWidgetEl.replaceChildren(listNode);
    }

    function renderAll() {
        renderMonthCover();
        renderFinanceWidget();
        renderDailyLogWidget();
        renderHabitsWidget();
        renderMoodWidget();
        renderGratitudeWidget();
    }

    if (listEl) {
        scope.on(listEl, 'click', (e) => {
            if (e.target.type === 'checkbox') {
                const li = e.target.closest('li');
                if (!li) return;
                const index = parseInt(li.dataset.index, 10);
                if (!Number.isInteger(index)) return;
                const res = bujoService.toggleLogEntry(getDayKey(today), index);
                if (!res.ok) {
                    showToast(res.error.userMessage, 'error');
                }
            }
        });
    }

    if (goHabitsBtn) {
        scope.on(goHabitsBtn, 'click', () => {
            document.getElementById('bujo-tab-habits')?.click();
        });
    }

    if (goFinancesBtn) {
        scope.on(goFinancesBtn, 'click', () => {
            document.getElementById('bujo-tab-finances')?.click();
        });
    }

    if (editMoodBtn) {
        scope.on(editMoodBtn, 'click', () => openMoodModal(editMoodBtn));
    }

    if (moodCancelBtn && moodModalController) {
        scope.on(moodCancelBtn, 'click', () => moodModalController.close({ restoreFocus: true }));
    }

    if (moodClearBtn && moodModalController) {
        scope.on(moodClearBtn, 'click', () => {
            const previousMood = bujoService.getState().moods?.[todayKey] ?? null;
            const res = bujoService.setMood(todayKey, null);
            if (!res.ok) {
                showToast(res.error.userMessage, 'error');
                return;
            }
            moodModalController.close({ restoreFocus: true, triggerCallback: false });
            showToast('Registro de humor removido.', {
                type: 'info',
                durationMs: 6000,
                action: previousMood
                    ? {
                        label: 'Desfazer',
                        onClick: () => bujoService.setMood(todayKey, previousMood)
                    }
                    : undefined
            });
        });
    }

    if (moodForm && moodModalController) {
        scope.on(moodForm, 'submit', (e) => {
            e.preventDefault();
            const selectedMood = Number(moodControl.getValue());
            const previousMood = bujoService.getState().moods?.[todayKey] ?? null;
            const res = bujoService.setMood(todayKey, selectedMood);
            if (!res.ok) {
                showToast(res.error.userMessage, 'error');
                return;
            }
            moodModalController.close({ restoreFocus: true, triggerCallback: false });
            showToast('Humor de hoje registrado.', {
                type: 'success',
                durationMs: 6000,
                action: previousMood !== selectedMood
                    ? {
                        label: 'Desfazer',
                        onClick: () => bujoService.setMood(todayKey, previousMood)
                    }
                    : undefined
            });
        });
    }

    if (editGratitudeBtn) {
        scope.on(editGratitudeBtn, 'click', () => openGratitudeModal(editGratitudeBtn));
    }

    if (gratitudeCancelBtn && gratitudeModalController) {
        scope.on(gratitudeCancelBtn, 'click', () => gratitudeModalController.close({ restoreFocus: true }));
    }

    if (gratitudeClearBtn && gratitudeModalController) {
        scope.on(gratitudeClearBtn, 'click', () => {
            const previousItems = bujoService.getState().gratitude?.[todayKey] || null;
            const res = bujoService.setGratitude(todayKey, null);
            if (!res.ok) {
                showToast(res.error.userMessage, 'error');
                return;
            }
            gratitudeModalController.close({ restoreFocus: true, triggerCallback: false });
            showToast('Gratidão de hoje removida.', {
                type: 'info',
                durationMs: 6000,
                action: previousItems
                    ? {
                        label: 'Desfazer',
                        onClick: () => bujoService.setGratitude(todayKey, previousItems)
                    }
                    : undefined
            });
        });
    }

    if (gratitudeForm && gratitudeModalController) {
        scope.on(gratitudeForm, 'submit', (e) => {
            e.preventDefault();
            const rawItems = gratitudeInputs.map((inputEl) => inputEl.value);
            const normalized = normalizeGratitudeItems(rawItems);
            if (!normalized.some(Boolean)) {
                showToast('Escreva pelo menos uma coisa boa de hoje.', 'info');
                gratitudeInput1?.focus();
                return;
            }
            const previousItems = bujoService.getState().gratitude?.[todayKey] || null;
            const res = bujoService.setGratitude(todayKey, normalized);
            if (!res.ok) {
                showToast(res.error.userMessage, 'error');
                return;
            }
            gratitudeModalController.close({ restoreFocus: true, triggerCallback: false });
            showToast('Gratidão de hoje salva.', {
                type: 'success',
                durationMs: 6000,
                action: {
                    label: 'Desfazer',
                    onClick: () => bujoService.setGratitude(todayKey, previousItems)
                }
            });
        });
    }

    setPagePrimaryAction({
        label: 'Adicionar registro',
        onClick: (_event, triggerEl) => openTodayQuickAdd(triggerEl)
    });

    renderAll();

    bujoService.subscribe(() => {
        renderAll();
    }, { signal: scope.signal });

    return scope.dispose;
}
