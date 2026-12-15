import { showToast } from '../components/feedback.js';
import { createSvgIcon } from '../components/icons.js';
import { createModalController } from '../components/modal-a11y.js';
import { createMonthNavigator, renderRichEmptyState } from '../components/ui-shared.js';
import { calculateHabitCompletion, getMonthKey } from '../core/bujo-logic.js';
import { clearElement, createElement, safeResetForm } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { setPagePrimaryAction } from '../router/navigation.js';
import { bujoService } from '../services/bujo-service.js';
import { renderHabitChart } from './graph.js';

const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function getElapsedDenominator(year, month, daysInMonth, referenceToday) {
    const refYear = referenceToday.getFullYear();
    const refMonth = referenceToday.getMonth();
    if (year === refYear && month === refMonth) {
        return referenceToday.getDate();
    }
    return daysInMonth;
}

function getCurrentWeekDates(year, month, today) {
    const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
    const anchor = isCurrentMonth ? new Date(year, month, today.getDate()) : new Date(year, month, 1);
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - anchor.getDay());
    const cells = [];
    for (let offset = 0; offset < 7; offset += 1) {
        cells.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset));
    }
    return cells;
}

export default function initHabitsView({ signal } = {}) {
    const scope = createEventScope(signal);
    const expandedHabits = new Set();

    const monthYearEl = document.getElementById('habits-month-year');
    const prevMonthBtn = document.getElementById('habits-prev-month');
    const nextMonthBtn = document.getElementById('habits-next-month');
    const newHabitModal = document.getElementById('new-habit-modal');
    const newHabitCloseBtn = document.getElementById('new-habit-close-btn');
    const newHabitCancelBtn = document.getElementById('new-habit-cancel-btn');
    const newHabitForm = document.getElementById('new-habit-form');
    const newHabitNameEl = document.getElementById('new-habit-name');
    const gridContainerEl = document.getElementById('habit-tracker-grid-container');
    const chartCardEl = document.getElementById('habits-chart-card');
    const chartContainerEl = document.getElementById('habits-chart-container');

    if (!monthYearEl || !gridContainerEl) return scope.dispose;

    const modalController = newHabitModal
        ? createModalController({
            modalElement: newHabitModal,
            closeButton: newHabitCloseBtn,
            closeOnBackdrop: true,
            openClass: 'visible',
            hiddenClass: 'hidden',
            signal: scope.signal,
            onClose: () => safeResetForm(newHabitForm)
        })
        : null;

    function openNewHabitModal(triggerEl = null) {
        if (!modalController) return;
        modalController.open({
            returnFocusTo: triggerEl,
            initialFocus: newHabitNameEl || newHabitCloseBtn
        });
    }

    const monthNav = createMonthNavigator({
        initialDate: new Date(),
        monthYearEl,
        prevBtn: prevMonthBtn,
        nextBtn: nextMonthBtn,
        scope,
        onChange: () => renderHabitGrid()
    });

    function buildDesktopMatrix(habitsForMonth, habitNames, year, month, daysInMonth, today) {
        const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
        const todayDate = today.getDate();
        const denom = getElapsedDenominator(year, month, daysInMonth, today);

        const table = createElement('table', { className: 'habit-tracker-grid' });
        const thead = table.createTHead();
        const headerRow = thead.insertRow();
        headerRow.appendChild(
            createElement('th', {
                className: 'habit-col-head',
                text: 'Hábito',
                attrs: { scope: 'col' }
            })
        );

        for (let d = 1; d <= daysInMonth; d += 1) {
            const isTodayCol = isCurrentMonth && d === todayDate;
            const th = createElement('th', {
                className: `habit-day-th tabular-nums ${isTodayCol ? 'is-today' : ''}`.trim(),
                attrs: { scope: 'col' },
                children: [
                    createElement('span', {
                        className: isTodayCol ? 'habit-today-pill' : '',
                        text: String(d)
                    })
                ]
            });
            headerRow.appendChild(th);
        }

        const tbody = table.createTBody();
        habitNames.forEach((habitName) => {
            const habitData = habitsForMonth[habitName] || [];
            const { completed } = calculateHabitCompletion(habitData);
            const habitRow = tbody.insertRow();

            habitRow.appendChild(
                createElement('th', {
                    className: 'habit-name-cell',
                    attrs: { scope: 'row' },
                    children: [
                        createElement('span', { className: 'habit-name-text', text: habitName }),
                        createElement('span', {
                            className: 'habit-count-text tabular-nums',
                            text: `${completed} de ${denom}`
                        })
                    ]
                })
            );

            for (let i = 0; i < daysInMonth; i += 1) {
                const dayNumber = i + 1;
                const isTodayCol = isCurrentMonth && dayNumber === todayDate;
                const isDone = Boolean(habitData[i]);

                const cell = habitRow.insertCell();
                cell.className = `habit-day-cell ${isDone ? 'completed' : ''} ${isTodayCol ? 'is-today' : ''}`.trim();
                cell.dataset.habit = habitName;
                cell.dataset.day = String(i);

                const mark = createElement('span', {
                    className: 'habit-matrix-mark',
                    attrs: { 'aria-hidden': 'true' },
                    children: isDone ? [createSvgIcon('check', { className: 'icon--16 habit-check-svg' })] : []
                });

                const dayBtn = createElement('button', {
                    className: 'habit-day-btn',
                    attrs: {
                        type: 'button',
                        'aria-pressed': isDone ? 'true' : 'false',
                        'aria-label': `${habitName}, dia ${dayNumber}: ${isDone ? 'concluído' : 'não concluído'}`
                    },
                    children: [mark]
                });
                cell.appendChild(dayBtn);
            }
        });

        return createElement('div', {
            className: 'habits-matrix-wrap bujo-card',
            children: [table]
        });
    }

    function buildMobileHabitCards(habitsForMonth, habitNames, year, month, daysInMonth, today) {
        const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
        const todayDate = today.getDate();
        const firstDayCol = new Date(year, month, 1).getDay() + 1;
        const denom = getElapsedDenominator(year, month, daysInMonth, today);
        const weekDates = getCurrentWeekDates(year, month, today);

        const wrap = createElement('div', { className: 'habits-cards-wrap' });

        habitNames.forEach((habitName, cardIdx) => {
            const habitData = habitsForMonth[habitName] || [];
            const { completed, percentage } = calculateHabitCompletion(habitData);
            const isExpanded = expandedHabits.has(habitName);
            const monthGridId = `habit-month-expand-${cardIdx}`;

            const fill = createElement('div', {
                className: `ui-progress-fill ${percentage >= 100 ? 'ui-progress-fill--complete' : ''}`.trim()
            });
            fill.style.width = `${percentage}%`;

            const progressTrack = createElement('div', {
                className: 'ui-progress-track',
                attrs: {
                    role: 'progressbar',
                    'aria-label': `Progresso de ${habitName}`,
                    'aria-valuemin': '0',
                    'aria-valuemax': '100',
                    'aria-valuenow': String(percentage)
                },
                children: [fill]
            });

            const toggleMonthBtn = createElement('button', {
                className: 'btn btn--ghost habit-expand-btn',
                dataset: { expandHabit: habitName },
                attrs: {
                    type: 'button',
                    'aria-expanded': isExpanded ? 'true' : 'false',
                    'aria-controls': monthGridId
                },
                text: isExpanded ? 'Ocultar mês' : 'Ver mês'
            });

            const weekRow = createElement('div', {
                className: 'habit-week-row',
                children: weekDates.map((cellDate, offset) => {
                    const inViewedMonth = cellDate.getFullYear() === year && cellDate.getMonth() === month;
                    const dayNumber = cellDate.getDate();
                    const dayIdx = dayNumber - 1;
                    const isDone = inViewedMonth && Boolean(habitData[dayIdx]);
                    const isTodayCell = inViewedMonth && isCurrentMonth && dayNumber === todayDate;

                    const statusBadge = isDone
                        ? createElement('span', {
                            className: 'habit-card-check-circle',
                            attrs: { 'aria-hidden': 'true' },
                            children: [createSvgIcon('check', { className: 'icon--16 habit-check-svg' })]
                        })
                        : createElement('span', {
                            className: 'habit-card-day-num tabular-nums',
                            attrs: { 'aria-hidden': 'true' },
                            text: String(dayNumber)
                        });

                    const btn = createElement('button', {
                        className: 'habit-day-btn habit-week-day-btn',
                        attrs: {
                            type: 'button',
                            ...(inViewedMonth
                                ? {
                                    'aria-pressed': isDone ? 'true' : 'false',
                                    'aria-label': `${habitName}, dia ${dayNumber}: ${isDone ? 'concluído' : 'não concluído'}`
                                }
                                : {
                                    disabled: 'disabled',
                                    'aria-label': `Dia ${dayNumber} fora deste mês`
                                })
                        },
                        children: [
                            createElement('span', {
                                className: 'habit-week-dow',
                                attrs: { 'aria-hidden': 'true' },
                                text: WEEKDAY_INITIALS[offset]
                            }),
                            statusBadge
                        ]
                    });

                    return createElement('div', {
                        className: [
                            'habit-week-cell',
                            isDone ? 'completed' : '',
                            isTodayCell ? 'is-today' : ''
                        ].filter(Boolean).join(' '),
                        dataset: inViewedMonth ? { habit: habitName, day: String(dayIdx) } : {},
                        children: [btn]
                    });
                })
            });

            const weekdayRow = WEEKDAY_INITIALS.map((label) =>
                createElement('span', {
                    className: 'habit-card-weekday',
                    attrs: { 'aria-hidden': 'true' },
                    text: label
                })
            );

            const dayCells = [];
            for (let i = 0; i < daysInMonth; i += 1) {
                const dayNumber = i + 1;
                const isDone = Boolean(habitData[i]);
                const isTodayCell = isCurrentMonth && dayNumber === todayDate;
                const startColClass = i === 0 ? `habit-col-start-${firstDayCol}` : '';

                const cellClasses = [
                    'habit-day-cell',
                    'habit-card-day-cell',
                    startColClass,
                    isDone ? 'completed' : '',
                    isTodayCell ? 'is-today' : ''
                ]
                    .filter(Boolean)
                    .join(' ');

                const btnContent = isDone
                    ? [
                        createElement('span', {
                            className: 'habit-card-check-circle',
                            attrs: { 'aria-hidden': 'true' },
                            children: [createSvgIcon('check', { className: 'icon--16 habit-check-svg' })]
                        })
                    ]
                    : [
                        createElement('span', {
                            className: 'habit-card-day-num tabular-nums',
                            attrs: { 'aria-hidden': 'true' },
                            text: String(dayNumber)
                        })
                    ];

                const btn = createElement('button', {
                    className: 'habit-day-btn habit-card-day-btn',
                    attrs: {
                        type: 'button',
                        'aria-pressed': isDone ? 'true' : 'false',
                        'aria-label': `${habitName}, dia ${dayNumber}: ${isDone ? 'concluído' : 'não concluído'}`
                    },
                    children: btnContent
                });

                dayCells.push(
                    createElement('div', {
                        className: cellClasses,
                        dataset: { habit: habitName, day: String(i) },
                        children: [btn]
                    })
                );
            }

            const calendarGrid = createElement('div', {
                className: 'habit-card-calendar',
                children: [...weekdayRow, ...dayCells]
            });

            const expandWrap = createElement('div', {
                className: `habit-month-expand ${isExpanded ? '' : 'hidden'}`.trim(),
                attrs: { id: monthGridId },
                children: [calendarGrid]
            });

            const card = createElement('section', {
                className: 'ui-card habit-mobile-card',
                attrs: { 'aria-label': habitName },
                children: [
                    createElement('div', {
                        className: 'habit-mobile-card-head',
                        children: [
                            createElement('div', {
                                className: 'habit-mobile-card-title-wrap',
                                children: [
                                    createElement('h3', { className: 'habit-mobile-card-title', text: habitName }),
                                    createElement('span', {
                                        className: 'habit-mobile-card-meta tabular-nums',
                                        text: `${completed} de ${denom} dias`
                                    })
                                ]
                            }),
                            toggleMonthBtn
                        ]
                    }),
                    progressTrack,
                    weekRow,
                    expandWrap
                ]
            });

            wrap.appendChild(card);
        });

        return wrap;
    }

    const renderHabitGrid = () => {
        clearElement(gridContainerEl);
        const data = bujoService.getState();
        const currentDate = monthNav.getDate();
        const month = currentDate.getMonth();
        const year = currentDate.getFullYear();
        const monthKey = getMonthKey(currentDate);
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const today = new Date();

        monthNav.updateLabel();

        const habitsForMonth = data.habits[monthKey] || {};
        const habitNames = Object.keys(habitsForMonth);

        if (habitNames.length === 0) {
            const emptyCard = createElement('div', { className: 'ui-card' });
            renderRichEmptyState(emptyCard, {
                iconName: 'check-circle',
                artName: 'empty-habits',
                handPhrase: 'Um hábito pequeno já é um começo.',
                title: 'Nenhum hábito este mês',
                text: 'Adicione um hábito para acompanhar sua constância dia a dia.',
                actionLabel: modalController ? 'Novo hábito' : '',
                onAction: () => openNewHabitModal(null)
            });
            gridContainerEl.replaceChildren(emptyCard);
            if (chartCardEl) chartCardEl.classList.add('hidden');
            return;
        }

        const matrixWrap = buildDesktopMatrix(habitsForMonth, habitNames, year, month, daysInMonth, today);
        const cardsWrap = buildMobileHabitCards(habitsForMonth, habitNames, year, month, daysInMonth, today);
        gridContainerEl.replaceChildren(matrixWrap, cardsWrap);

        if (chartCardEl && chartContainerEl) {
            chartCardEl.classList.remove('hidden');
            renderHabitChart(chartContainerEl, data, {
                referenceDate: currentDate,
                emptyHint: 'Adicione hábitos para acompanhar as taxas de conclusão.'
            });
        }
    };

    if (newHabitCancelBtn && modalController) {
        scope.on(newHabitCancelBtn, 'click', () => modalController.close({ restoreFocus: true }));
    }

    if (newHabitForm && newHabitNameEl) {
        scope.on(newHabitForm, 'submit', (e) => {
            e.preventDefault();
            const newName = newHabitNameEl.value.trim();
            if (!newName) {
                showToast('Informe um nome para o hábito.', 'info');
                newHabitNameEl.focus();
                return;
            }

            const currentDate = monthNav.getDate();
            const monthKey = getMonthKey(currentDate);
            const result = bujoService.addHabit(
                monthKey,
                newName,
                currentDate.getFullYear(),
                currentDate.getMonth()
            );
            if (!result.ok) {
                showToast(result.error.userMessage, 'error');
                newHabitNameEl.focus();
                return;
            }
            modalController?.close({ restoreFocus: true, triggerCallback: false });
            safeResetForm(newHabitForm);
            showToast('Hábito adicionado.', 'success');
        });
    }

    scope.on(gridContainerEl, 'click', (e) => {
        const expandBtn = e.target.closest('.habit-expand-btn');
        if (expandBtn) {
            const habitName = expandBtn.dataset.expandHabit;
            if (!habitName) return;
            if (expandedHabits.has(habitName)) {
                expandedHabits.delete(habitName);
            } else {
                expandedHabits.add(habitName);
            }
            renderHabitGrid();
            const restored = Array.from(gridContainerEl.querySelectorAll('.habit-expand-btn'))
                .find((btn) => btn.dataset.expandHabit === habitName);
            restored?.focus();
            return;
        }

        const cell = e.target.closest('[data-habit][data-day]');
        if (!cell) return;

        const { habit, day } = cell.dataset;
        const dayIndex = parseInt(day, 10);
        if (!Number.isInteger(dayIndex)) return;
        const monthKey = getMonthKey(monthNav.getDate());

        const result = bujoService.toggleHabitDay(monthKey, habit, dayIndex);
        if (!result.ok) {
            showToast(result.error.userMessage, 'error');
            return;
        }

        const inMatrix = Boolean(cell.closest('.habits-matrix-wrap'));
        const inWeekStrip = Boolean(cell.closest('.habit-week-row'));
        const scopeSelector = inMatrix
            ? '.habits-matrix-wrap'
            : inWeekStrip
                ? '.habit-week-row'
                : '.habit-month-expand';
        const matchingBtn = Array.from(
            gridContainerEl.querySelectorAll(`${scopeSelector} [data-habit][data-day]`)
        ).find((el) => el.dataset.habit === habit && Number(el.dataset.day) === dayIndex);
        matchingBtn?.querySelector('.habit-day-btn')?.focus();
    });

    setPagePrimaryAction({
        label: 'Novo hábito',
        onClick: (_event, triggerEl) => openNewHabitModal(triggerEl)
    });

    renderHabitGrid();

    bujoService.subscribe(() => {
        renderHabitGrid();
    }, { signal: scope.signal });

    return scope.dispose;
}
