import { showToast } from '../components/feedback.js';
import { openQuickAddDialog } from '../components/quick-add.js';
import {
    createMonthNavigator,
    formatMonthYearLabel,
    renderDailyLogList
} from '../components/ui-shared.js';
import { getDayKey } from '../core/bujo-logic.js';
import { clearElement, createElement } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { setPagePrimaryAction } from '../router/navigation.js';
import { bujoService } from '../services/bujo-service.js';

const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WEEKDAY_LABELS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

export default function initLogView({ signal } = {}) {
    const scope = createEventScope(signal);
    let selectedDate = new Date();

    const monthYearEl = document.getElementById('log-month-year');
    const calendarGridEl = document.getElementById('log-calendar-grid');
    const prevMonthBtn = document.getElementById('log-prev-month');
    const nextMonthBtn = document.getElementById('log-next-month');
    const weekLabelEl = document.getElementById('log-week-label');
    const weekStripEl = document.getElementById('log-week-strip');
    const prevWeekBtn = document.getElementById('log-prev-week');
    const nextWeekBtn = document.getElementById('log-next-week');
    const monthToggleBtn = document.getElementById('log-month-toggle-btn');
    const monthPanelEl = document.getElementById('log-month-panel');
    const dailyLogEntriesEl = document.getElementById('daily-log-entries');
    const selectedDateDisplayEl = document.getElementById('selected-date-display');

    if (!monthYearEl || !calendarGridEl || !dailyLogEntriesEl) return scope.dispose;

    function openLogQuickAdd(triggerEl) {
        const label = selectedDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
        openQuickAddDialog({
            date: selectedDate,
            title: `Novo registro (${label})`,
            triggerEl
        });
    }

    const renderDailyLog = () => {
        const data = bujoService.getState();
        const dateKey = getDayKey(selectedDate);
        const entries = data.monthlyLogs[dateKey] || [];

        if (selectedDateDisplayEl) {
            selectedDateDisplayEl.textContent = selectedDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
        }

        renderDailyLogList({
            listEl: dailyLogEntriesEl,
            entries,
            emptyTitle: 'Nada registrado neste dia',
            emptyMessage: 'Selecione outro dia ou adicione um novo registro.',
            emptyIcon: 'calendar',
            emptyArt: 'empty-log',
            emptyHandPhrase: 'Hoje ainda está em branco.',
            emptyActionLabel: 'Adicionar registro',
            onEmptyAction: () => openLogQuickAdd(null)
        });
    };

    const monthNav = createMonthNavigator({
        initialDate: new Date(),
        monthYearEl,
        prevBtn: prevMonthBtn,
        nextBtn: nextMonthBtn,
        scope,
        onChange: () => {
            renderCalendar();
            renderWeekStrip();
        }
    });

    const renderWeekStrip = () => {
        if (!weekStripEl) return;
        const data = bujoService.getState();
        const today = new Date();
        const startOfWeek = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() - selectedDate.getDay());

        if (weekLabelEl) {
            weekLabelEl.textContent = formatMonthYearLabel(selectedDate);
        }

        const fragment = document.createDocumentFragment();
        for (let offset = 0; offset < 7; offset += 1) {
            const cellDate = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + offset);
            const dayKey = getDayKey(cellDate);
            const hasEntries = Array.isArray(data.monthlyLogs?.[dayKey]) && data.monthlyLogs[dayKey].length > 0;
            const isToday =
                cellDate.getDate() === today.getDate()
                && cellDate.getMonth() === today.getMonth()
                && cellDate.getFullYear() === today.getFullYear();
            const isSelected =
                cellDate.getDate() === selectedDate.getDate()
                && cellDate.getMonth() === selectedDate.getMonth()
                && cellDate.getFullYear() === selectedDate.getFullYear();

            const classes = ['log-week-cell', 'tabular-nums'];
            if (isToday) classes.push('today');
            if (isSelected) classes.push('selected');

            const children = [
                createElement('span', { className: 'log-week-cell-dow', text: WEEKDAY_INITIALS[offset] }),
                createElement('span', { className: 'log-week-cell-num', text: String(cellDate.getDate()) })
            ];
            if (hasEntries) {
                children.push(
                    createElement('span', {
                        className: 'calendar-day-dot',
                        attrs: { 'aria-hidden': 'true' }
                    })
                );
            }

            const btn = createElement('button', {
                className: classes.join(' '),
                dataset: {
                    year: cellDate.getFullYear(),
                    month: cellDate.getMonth(),
                    day: cellDate.getDate()
                },
                attrs: {
                    type: 'button',
                    'aria-pressed': isSelected ? 'true' : 'false',
                    'aria-label': cellDate.toLocaleDateString('pt-BR', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long'
                    })
                },
                children
            });
            fragment.appendChild(btn);
        }

        weekStripEl.replaceChildren(fragment);
    };

    const renderCalendar = (focusDayNumber = null) => {
        clearElement(calendarGridEl);
        const data = bujoService.getState();
        const currentDate = monthNav.getDate();
        const month = currentDate.getMonth();
        const year = currentDate.getFullYear();
        const monthName = currentDate.toLocaleString('pt-BR', { month: 'long' });

        monthNav.updateLabel();

        const firstDayOfMonth = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const fragment = document.createDocumentFragment();

        WEEKDAY_LABELS.forEach((day) => {
            fragment.appendChild(
                createElement('div', {
                    className: 'calendar-weekday',
                    text: day
                })
            );
        });

        for (let i = 0; i < firstDayOfMonth; i++) {
            fragment.appendChild(
                createElement('div', {
                    className: 'calendar-day other-month',
                    attrs: { 'aria-hidden': 'true' }
                })
            );
        }

        const today = new Date();
        for (let i = 1; i <= daysInMonth; i++) {
            const cellDate = new Date(year, month, i);
            const dayKey = getDayKey(cellDate);
            const hasEntries = Array.isArray(data.monthlyLogs?.[dayKey]) && data.monthlyLogs[dayKey].length > 0;
            const isToday = i === today.getDate() && month === today.getMonth() && year === today.getFullYear();
            const isSelected = i === selectedDate.getDate() && month === selectedDate.getMonth() && year === selectedDate.getFullYear();

            const classes = ['calendar-day', 'tabular-nums'];
            if (isToday) classes.push('today');
            if (isSelected) classes.push('selected');
            if (hasEntries) classes.push('has-entries');

            const children = [
                createElement('span', { className: 'calendar-day-num', text: String(i) })
            ];
            if (hasEntries) {
                children.push(
                    createElement('span', {
                        className: 'calendar-day-dot',
                        attrs: { 'aria-hidden': 'true' }
                    })
                );
            }

            const dayBtn = createElement('button', {
                className: classes.join(' '),
                dataset: { day: i },
                attrs: {
                    type: 'button',
                    'aria-pressed': isSelected ? 'true' : 'false',
                    'aria-label': `${i} de ${monthName} de ${year}${isToday ? ' (hoje)' : ''}${hasEntries ? ', com registros' : ''}`
                },
                children
            });

            fragment.appendChild(dayBtn);
        }

        calendarGridEl.replaceChildren(fragment);

        if (focusDayNumber !== null) {
            const btnToFocus = Array.from(calendarGridEl.querySelectorAll('.calendar-day'))
                .find((btn) => Number(btn.dataset.day) === Number(focusDayNumber));
            btnToFocus?.focus();
        }
    };

    scope.on(calendarGridEl, 'click', (e) => {
        const dayEl = e.target.closest('.calendar-day');
        if (!dayEl || dayEl.classList.contains('other-month')) return;

        const currentDate = monthNav.getDate();
        const day = parseInt(dayEl.dataset.day, 10);
        selectedDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);

        renderCalendar(day);
        renderWeekStrip();
        renderDailyLog();
    });

    if (weekStripEl) {
        scope.on(weekStripEl, 'click', (e) => {
            const cellEl = e.target.closest('.log-week-cell');
            if (!cellEl) return;
            const year = parseInt(cellEl.dataset.year, 10);
            const month = parseInt(cellEl.dataset.month, 10);
            const day = parseInt(cellEl.dataset.day, 10);
            if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return;
            selectedDate = new Date(year, month, day);
            const activeMonth = monthNav.getDate();
            if (activeMonth.getFullYear() !== year || activeMonth.getMonth() !== month) {
                monthNav.setDate(new Date(year, month, 1));
            } else {
                renderCalendar();
                renderWeekStrip();
            }
            renderDailyLog();
        });
    }

    function shiftSelectedWeek(deltaDays) {
        selectedDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + deltaDays);
        const activeMonth = monthNav.getDate();
        if (activeMonth.getFullYear() !== selectedDate.getFullYear() || activeMonth.getMonth() !== selectedDate.getMonth()) {
            monthNav.setDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
        } else {
            renderCalendar();
            renderWeekStrip();
        }
        renderDailyLog();
    }

    if (prevWeekBtn) {
        scope.on(prevWeekBtn, 'click', () => shiftSelectedWeek(-7));
    }
    if (nextWeekBtn) {
        scope.on(nextWeekBtn, 'click', () => shiftSelectedWeek(7));
    }

    if (monthToggleBtn && monthPanelEl) {
        scope.on(monthToggleBtn, 'click', () => {
            const expanded = monthToggleBtn.getAttribute('aria-expanded') === 'true';
            const nextExpanded = !expanded;
            monthToggleBtn.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
            monthPanelEl.classList.toggle('is-collapsed', !nextExpanded);
        });
    }

    scope.on(dailyLogEntriesEl, 'click', (e) => {
        if (e.target.type === 'checkbox') {
            const li = e.target.closest('li');
            if (!li) return;
            const index = parseInt(li.dataset.index, 10);
            if (!Number.isInteger(index)) return;
            const res = bujoService.toggleLogEntry(getDayKey(selectedDate), index);
            if (!res.ok) {
                showToast(res.error.userMessage, 'error');
            }
        }
    });

    setPagePrimaryAction({
        label: 'Adicionar registro',
        onClick: (_event, triggerEl) => openLogQuickAdd(triggerEl)
    });

    renderCalendar();
    renderWeekStrip();
    renderDailyLog();

    bujoService.subscribe(() => {
        renderCalendar();
        renderWeekStrip();
        renderDailyLog();
    }, { signal: scope.signal });

    return scope.dispose;
}
