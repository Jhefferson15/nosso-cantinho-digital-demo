import { getDayKey, getMonthKey } from '../core/bujo-logic.js';
import { clearElement, createElement } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { MOMENT_DEFAULTS } from '../core/moments-logic.js';
import { sanitizeMediaUrl } from '../core/sanitize-logic.js';
import { momentsService } from '../moments/moments-service.js';
import { setFab } from '../router/navigation.js';
import { appState } from '../services/app-store.js';
import { bujoService } from '../services/bujo-service.js';
import { plansService } from '../services/plans-service.js';
import { showToast } from './feedback.js';
import { createSvgIcon } from './icons.js';
import { openQuickAddDialog } from './quick-add.js';
import { createProgressBar, renderDailyLogList } from './ui-shared.js';

export function getGreetingPrefix(referenceDate = new Date()) {
    const hour = referenceDate instanceof Date ? referenceDate.getHours() : 12;
    if (hour < 12) return 'Bom dia';
    if (hour < 18) return 'Boa tarde';
    return 'Boa noite';
}

export function renderHomeLiveMetrics(doc = globalThis.document, referenceDate = new Date(), { onOpenQuickAdd = null } = {}) {
    if (!doc) return;

    const bujo = bujoService.getState();
    const todayKey = getDayKey(referenceDate);
    const monthKey = getMonthKey(referenceDate);
    const dayIndex = referenceDate.getDate() - 1;

    const greetingEl = doc.getElementById('home-greeting');
    const greetingPrefixEl = doc.getElementById('home-greeting-prefix');
    const greetingNameEl = doc.getElementById('home-greeting-name');
    const prefixText = `${getGreetingPrefix(referenceDate)}, `;
    const userName = bujoService.getUserName();
    if (greetingPrefixEl && greetingNameEl) {
        greetingPrefixEl.textContent = prefixText;
        greetingNameEl.textContent = userName;
    } else if (greetingEl) {
        greetingEl.textContent = `${prefixText}${userName}`;
    }

    const dateEl = doc.getElementById('home-date');
    if (dateEl) {
        dateEl.textContent = referenceDate.toLocaleDateString('pt-BR', {
            weekday: 'long',
            day: 'numeric',
            month: 'long'
        });
    }

    // Card Hoje
    const allTodayEntries = Array.isArray(bujo?.monthlyLogs?.[todayKey]) ? bujo.monthlyLogs[todayKey] : [];
    const todayEntries = allTodayEntries.slice(0, 5);
    const doneCount = allTodayEntries.filter((entry) => Boolean(entry?.completed)).length;
    const todayCounterEl = doc.getElementById('home-today-counter');
    if (todayCounterEl) {
        todayCounterEl.textContent = allTodayEntries.length > 0
            ? `${doneCount} de ${allTodayEntries.length} ${allTodayEntries.length === 1 ? 'feito' : 'feitos'}`
            : 'Sem registros';
    }

    const todayListEl = doc.getElementById('home-today-list');
    if (todayListEl) {
        if (todayEntries.length === 0) {
            const emptyChildren = [
                createElement('p', { className: 'home-empty-text', text: 'Nada registrado hoje.' }, doc)
            ];
            if (typeof onOpenQuickAdd === 'function') {
                const addTextBtn = createElement(
                    'button',
                    {
                        className: 'btn btn--ghost btn--sm home-empty-action',
                        text: 'Adicionar registro',
                        attrs: { type: 'button', id: 'home-empty-add-btn' }
                    },
                    doc
                );
                addTextBtn.addEventListener('click', () => onOpenQuickAdd(addTextBtn));
                emptyChildren.push(addTextBtn);
            }
            const emptyLi = createElement('li', { className: 'home-empty-row', children: emptyChildren }, doc);
            todayListEl.replaceChildren(emptyLi);
        } else {
            renderDailyLogList({
                listEl: todayListEl,
                entries: todayEntries,
                itemClassName: 'home-today-item'
            });
        }
    }

    // Card Hábitos de hoje
    const monthHabits = bujo?.habits?.[monthKey] || {};
    const habitEntries = Object.entries(monthHabits);
    const habitsDoneToday = habitEntries.filter(([, days]) => Boolean(days?.[dayIndex])).length;
    const habitsCounterEl = doc.getElementById('home-habits-counter');
    if (habitsCounterEl) {
        habitsCounterEl.textContent = habitEntries.length > 0
            ? `${habitsDoneToday} de ${habitEntries.length}`
            : '';
    }

    const habitsListEl = doc.getElementById('home-habits-list');
    if (habitsListEl) {
        clearElement(habitsListEl);
        if (habitEntries.length === 0) {
            const emptyLi = createElement(
                'li',
                {
                    className: 'home-empty-row',
                    children: [
                        createElement('p', { className: 'home-empty-text', text: 'Nenhum hábito ativo este mês.' }, doc),
                        createElement(
                            'a',
                            {
                                className: 'btn btn--ghost btn--sm',
                                text: 'Ir para o Diário',
                                attrs: { href: '#/journal', 'data-link': true }
                            },
                            doc
                        )
                    ]
                },
                doc
            );
            habitsListEl.replaceChildren(emptyLi);
        } else {
            const frag = doc.createDocumentFragment ? doc.createDocumentFragment() : null;
            const rows = habitEntries.map(([habitName, days]) => {
                const isDone = Boolean(days?.[dayIndex]);
                const toggleBtn = createElement(
                    'button',
                    {
                        className: `home-habit-toggle ${isDone ? 'is-done' : ''}`.trim(),
                        dataset: { habit: habitName },
                        attrs: {
                            type: 'button',
                            'aria-pressed': isDone ? 'true' : 'false',
                            'aria-label': `Marcar hábito ${habitName} hoje como ${isDone ? 'pendente' : 'concluído'}`
                        },
                        children: [
                            createElement(
                                'span',
                                {
                                    className: 'home-habit-check',
                                    attrs: { 'aria-hidden': 'true' },
                                    children: [
                                        createSvgIcon(isDone ? 'check-circle' : 'circle', {
                                            className: isDone ? 'icon--24 app-icon--duo' : 'icon--24',
                                            doc
                                        })
                                    ]
                                },
                                doc
                            )
                        ]
                    },
                    doc
                );

                return createElement(
                    'li',
                    {
                        className: 'home-habit-row',
                        children: [
                            createElement('span', { className: 'home-habit-name', text: habitName }, doc),
                            toggleBtn
                        ]
                    },
                    doc
                );
            });
            if (frag) {
                rows.forEach((row) => frag.appendChild(row));
                habitsListEl.replaceChildren(frag);
            } else {
                habitsListEl.replaceChildren(...rows);
            }
        }
    }

    // Card Planos (até 3 não concluídos)
    const plans = plansService.getPlans();
    const pendingPlans = plans.filter((p) => !p?.completed).slice(0, 3);
    const plansListEl = doc.getElementById('home-plans-list');
    if (plansListEl) {
        clearElement(plansListEl);
        if (pendingPlans.length === 0) {
            const emptyLi = createElement(
                'li',
                {
                    className: 'home-empty-row',
                    children: [
                        createElement('p', { className: 'home-empty-text', text: 'Nenhum plano pendente.' }, doc),
                        createElement(
                            'a',
                            {
                                className: 'btn btn--ghost btn--sm',
                                text: 'Abrir Planos',
                                attrs: { href: '#/planos', 'data-link': true }
                            },
                            doc
                        )
                    ]
                },
                doc
            );
            plansListEl.replaceChildren(emptyLi);
        } else {
            const planRows = pendingPlans.map((plan) => {
                const subtasks = Array.isArray(plan.subtasks) ? plan.subtasks : [];
                const completedSub = subtasks.filter((st) => Boolean(st.completed)).length;
                const pct = subtasks.length > 0 ? Math.round((completedSub / subtasks.length) * 100) : 0;
                const metaLabel = subtasks.length > 0
                    ? `${completedSub} de ${subtasks.length} ${subtasks.length === 1 ? 'etapa' : 'etapas'}`
                    : 'Sem etapas cadastradas';

                const { container: barTrack } = createProgressBar({
                    percentage: pct,
                    ariaLabel: `Progresso de ${plan.text}`,
                    containerClassName: 'ui-progress-track home-plan-track',
                    barClassName: 'ui-progress-fill',
                    doc
                });

                const link = createElement(
                    'a',
                    {
                        className: 'home-plan-row',
                        attrs: { href: '#/planos', 'data-link': true },
                        children: [
                            createElement('span', { className: 'home-plan-title', text: plan.text }, doc),
                            createElement('span', { className: 'home-plan-meta tabular-nums', text: metaLabel }, doc),
                            barTrack
                        ]
                    },
                    doc
                );
                return createElement('li', { className: 'home-plan-item', children: [link] }, doc);
            });
            plansListEl.replaceChildren(...planRows);
        }
    }

    // Card Momentos recentes (3 miniaturas 1:1)
    const moments = momentsService.getMoments().slice(0, 3);
    const momentsGridEl = doc.getElementById('home-moments-grid');
    if (momentsGridEl) {
        clearElement(momentsGridEl);
        if (moments.length === 0) {
            momentsGridEl.replaceChildren(
                createElement('p', { className: 'home-empty-text', text: 'Nenhum momento salvo ainda.' }, doc)
            );
        } else {
            const thumbs = moments.map((moment) => {
                const safeSrc = sanitizeMediaUrl(moment.imageUrl, './assets/img/momentos/momento-1.webp');
                const img = createElement(
                    'img',
                    {
                        className: 'home-moment-thumb',
                        attrs: {
                            src: safeSrc,
                            alt: moment.caption || MOMENT_DEFAULTS.fallbackAlt,
                            loading: 'lazy'
                        }
                    },
                    doc
                );
                return createElement(
                    'a',
                    {
                        className: 'home-moment-link',
                        attrs: {
                            href: '#/momentos',
                            'data-link': true,
                            'aria-label': `Ver momento: ${moment.caption || MOMENT_DEFAULTS.fallbackCaption}`
                        },
                        children: [img]
                    },
                    doc
                );
            });
            momentsGridEl.replaceChildren(...thumbs);
        }
    }
}

export function initHomePage({ signal } = {}) {
    const scope = createEventScope(signal);
    const doc = globalThis.document;
    const referenceDate = new Date();

    const openAdd = (triggerEl = null) => {
        openQuickAddDialog({
            date: new Date(),
            title: 'Adicionar registro de hoje',
            triggerEl,
            doc
        });
    };

    const render = () => renderHomeLiveMetrics(doc, referenceDate, { onOpenQuickAdd: openAdd });

    const desktopAddBtn = doc.getElementById('home-open-add-btn');
    if (desktopAddBtn) {
        scope.on(desktopAddBtn, 'click', () => openAdd(desktopAddBtn));
    }

    setFab(
        {
            label: 'Adicionar registro',
            onClick: (_event, fabEl) => openAdd(fabEl)
        },
        doc
    );

    const todayListEl = doc.getElementById('home-today-list');
    if (todayListEl) {
        scope.on(todayListEl, 'click', (e) => {
            if (e.target.type === 'checkbox') {
                const li = e.target.closest('li');
                if (!li) return;
                const index = parseInt(li.dataset.index, 10);
                if (!Number.isInteger(index)) return;
                const res = bujoService.toggleLogEntry(getDayKey(referenceDate), index);
                if (!res.ok) {
                    showToast(res.error.userMessage, 'error');
                    return;
                }
                const updatedItem = todayListEl.querySelectorAll('li')[index];
                updatedItem?.querySelector('input[type="checkbox"]')?.focus();
            }
        });
    }

    const habitsListEl = doc.getElementById('home-habits-list');
    if (habitsListEl) {
        scope.on(habitsListEl, 'click', (e) => {
            const btn = e.target.closest('.home-habit-toggle');
            if (!btn) return;
            const habitName = btn.dataset.habit;
            if (!habitName) return;
            const monthKey = getMonthKey(referenceDate);
            const dayIndex = referenceDate.getDate() - 1;
            const res = bujoService.toggleHabitDay(monthKey, habitName, dayIndex);
            if (!res.ok) {
                showToast(res.error.userMessage, 'error');
                return;
            }
            const restoredBtn = Array.from(habitsListEl.querySelectorAll('.home-habit-toggle'))
                .find((el) => el.dataset.habit === habitName);
            restoredBtn?.focus();
        });
    }

    render();

    if (typeof appState?.subscribe === 'function') {
        appState.subscribe(() => {
            render();
        }, { signal: scope.signal });
    }

    return scope.dispose;
}
