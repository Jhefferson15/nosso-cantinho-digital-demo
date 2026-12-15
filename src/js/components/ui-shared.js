import { capitalizeFirst, clearElement, createElement, renderEmptyState } from '../core/dom-helpers.js';
import { sanitizeMediaUrl } from '../core/sanitize-logic.js';
import { createArt } from './art.js';
import { showToast } from './feedback.js';
import { createSvgIcon } from './icons.js';

/**
 * Formata mes e ano por extenso para cabecalhos mensais do Bullet Journal.
 *
 * @param {Date} date
 * @param {string} [locale]
 * @returns {string}
 */
export function formatMonthYearLabel(date, locale = 'pt-BR') {
    const safeDate = date instanceof Date ? date : new Date();
    const formatted = safeDate.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    return capitalizeFirst(formatted);
}

/**
 * Controlador reutilizavel de navegacao mensal (Mes Anterior / Proximo Mes)
 * compartilhado entre log, habits e finances.
 *
 * @param {{
 *   initialDate?: Date,
 *   monthYearEl?: Element|null,
 *   prevBtn?: Element|null,
 *   nextBtn?: Element|null,
 *   scope: ReturnType<typeof import('../core/lifecycle.js').createEventScope>,
 *   onChange: (date: Date) => void
 * }} options
 */
export function createMonthNavigator({
    initialDate = new Date(),
    monthYearEl = null,
    prevBtn = null,
    nextBtn = null,
    scope,
    onChange
}) {
    const currentDate = new Date(initialDate.getTime());

    function updateLabel() {
        if (monthYearEl) {
            monthYearEl.textContent = formatMonthYearLabel(currentDate);
        }
    }

    function shiftMonth(delta) {
        currentDate.setMonth(currentDate.getMonth() + delta);
        updateLabel();
        if (typeof onChange === 'function') {
            onChange(currentDate);
        }
    }

    function setDate(nextDate) {
        if (!(nextDate instanceof Date) || Number.isNaN(nextDate.getTime())) return;
        currentDate.setTime(nextDate.getTime());
        updateLabel();
        if (typeof onChange === 'function') {
            onChange(currentDate);
        }
    }

    if (prevBtn && scope) {
        scope.on(prevBtn, 'click', () => shiftMonth(-1));
    }
    if (nextBtn && scope) {
        scope.on(nextBtn, 'click', () => shiftMonth(1));
    }

    updateLabel();

    return {
        getDate: () => currentDate,
        updateLabel,
        shiftMonth,
        setDate
    };
}

/**
 * Atualiza uma barra de progresso existente com atributos WAI-ARIA consistentes.
 *
 * @param {{ containerEl?: Element|null, barEl?: Element|null, percentage: number }} options
 */
export function updateProgressBar({ containerEl = null, barEl = null, percentage = 0 }) {
    const safePercentage = Number.isFinite(Number(percentage))
        ? Math.max(0, Math.min(100, Number(percentage)))
        : 0;

    if (barEl) {
        barEl.style.width = `${safePercentage}%`;
    }
    if (containerEl) {
        containerEl.setAttribute('aria-valuenow', String(Math.round(safePercentage)));
        containerEl.classList?.toggle('is-complete', safePercentage >= 100);
    }
}

/**
 * Renderiza estado vazio padronizado (§5.13) com icone 48px, titulo, texto e CTA opcional.
 *
 * @param {Element|null|undefined} container
 * @param {{
 *   iconName?: string,
 *   title: string,
 *   text?: string,
 *   actionLabel?: string,
 *   actionHref?: string,
 *   onAction?: () => void,
 *   doc?: Document
 * }} options
 */
export function renderRichEmptyState(
    container,
    {
        iconName = 'info',
        artName = '',
        handPhrase = '',
        title,
        text = '',
        actionLabel = '',
        actionHref = '',
        onAction = null,
        doc = container?.ownerDocument || globalThis.document
    } = {}
) {
    if (!container || !doc) return null;

    const useArt = Boolean(artName) && typeof doc.createElementNS === 'function';
    const mediaWrap = useArt
        ? createElement(
            'div',
            {
                className: 'empty-state-art',
                attrs: { 'aria-hidden': 'true' },
                children: [createArt(artName, { className: 'app-art--vignette', doc })]
            },
            doc
        )
        : createElement(
            'div',
            {
                className: 'empty-state-icon',
                attrs: { 'aria-hidden': 'true' },
                children: [createSvgIcon(iconName, { className: 'icon--48', doc })]
            },
            doc
        );

    const children = [
        mediaWrap,
        createElement('h3', { className: 'empty-state-title', text: title }, doc)
    ];

    if (handPhrase) {
        children.push(createElement('p', { className: 'empty-state-hand', text: handPhrase }, doc));
    }

    if (text) {
        children.push(createElement('p', { className: 'empty-state-text', text }, doc));
    }

    if (actionLabel) {
        if (actionHref) {
            children.push(
                createElement(
                    'a',
                    {
                        className: 'btn btn--primary',
                        text: actionLabel,
                        attrs: { href: actionHref, 'data-link': true }
                    },
                    doc
                )
            );
        } else if (typeof onAction === 'function') {
            const btn = createElement(
                'button',
                {
                    className: 'btn btn--primary',
                    text: actionLabel,
                    attrs: { type: 'button' }
                },
                doc
            );
            btn.addEventListener('click', onAction);
            children.push(btn);
        }
    }

    const wrapper = createElement('div', { className: 'empty-state', children }, doc);
    container.replaceChildren(wrapper);
    return wrapper;
}

/**
 * Cria uma barra de progresso acessivel reutilizavel.
 *
 * @param {{
 *   percentage: number,
 *   ariaLabel: string,
 *   text?: string,
 *   containerClassName?: string,
 *   barClassName?: string,
 *   doc?: Document
 * }} options
 */
export function createProgressBar({
    percentage,
    ariaLabel,
    text,
    containerClassName = 'progress-bar-container',
    barClassName = 'progress-bar',
    doc = globalThis.document
}) {
    const safePercentage = Number.isFinite(Number(percentage))
        ? Math.max(0, Math.min(100, Number(percentage)))
        : 0;

    const bar = createElement(
        'div',
        {
            className: barClassName,
            text
        },
        doc
    );

    const container = createElement(
        'div',
        {
            className: containerClassName,
            attrs: {
                role: 'progressbar',
                'aria-label': ariaLabel,
                'aria-valuemin': '0',
                'aria-valuemax': '100',
                'aria-valuenow': String(Math.round(safePercentage))
            },
            children: [bar]
        },
        doc
    );

    updateProgressBar({ containerEl: container, barEl: bar, percentage: safePercentage });
    return { container, bar };
}

/**
 * Cria um elemento <img> somente apos validar e sanitizar a URL de midia.
 *
 * @param {{
 *   src: unknown,
 *   alt: string,
 *   className?: string,
 *   draggable?: boolean,
 *   doc?: Document
 * }} options
 * @returns {HTMLImageElement|null}
 */
export function createSafeMediaImage({
    src,
    alt,
    className,
    draggable,
    doc = globalThis.document
}) {
    const safeSrc = sanitizeMediaUrl(src);
    if (!safeSrc) {
        return null;
    }

    const img = createElement(
        'img',
        {
            className,
            attrs: {
                src: safeSrc,
                alt: alt || 'Imagem de demonstração'
            }
        },
        doc
    );

    if (typeof draggable === 'boolean') {
        img.draggable = draggable;
    }

    return img;
}

export function resolveEntryKind(rawType) {
    if (rawType === 'o Evento') return 'event';
    if (rawType === '– Nota') return 'note';
    return 'task';
}

export function stripEntryTypePrefix(text, rawType) {
    const str = String(text || '');
    if (rawType && str.startsWith(`${rawType} `)) {
        return str.slice(rawType.length + 1);
    }
    return str;
}

/**
 * Renderiza lista de entradas do registro diario (compartilhado entre dashboard e log).
 *
 * @param {{
 *   listEl: Element|null,
 *   entries: Array<{ type: string, text: string, completed?: boolean }>,
 *   itemClassName?: string,
 *   emptyMessage?: string,
 *   emptyTitle?: string,
 *   emptyIcon?: string,
 *   emptyActionLabel?: string,
 *   onEmptyAction?: () => void
 * }} options
 */
export function renderDailyLogList({
    listEl,
    entries = [],
    itemClassName = '',
    emptyMessage = 'Nenhum registro para este dia.',
    emptyTitle = '',
    emptyIcon = 'calendar',
    emptyArt = '',
    emptyHandPhrase = '',
    emptyActionLabel = '',
    onEmptyAction = null
}) {
    if (!listEl) return;
    clearElement(listEl);

    if (!Array.isArray(entries) || entries.length === 0) {
        if (emptyTitle && typeof onEmptyAction === 'function') {
            const doc = listEl.ownerDocument || globalThis.document;
            const li = createElement('li', { className: 'log-empty-item' }, doc);
            renderRichEmptyState(
                li,
                {
                    iconName: emptyIcon,
                    artName: emptyArt,
                    handPhrase: emptyHandPhrase,
                    title: emptyTitle,
                    text: emptyMessage,
                    actionLabel: emptyActionLabel,
                    onAction: onEmptyAction,
                    doc
                }
            );
            listEl.replaceChildren(li);
            return;
        }
        renderEmptyState(listEl, 'li', 'log-entry-placeholder', emptyMessage);
        return;
    }

    const doc = listEl.ownerDocument || globalThis.document;

    entries.forEach((entry, index) => {
        const kind = resolveEntryKind(entry.type);
        const checkbox = createElement(
            'input',
            {
                className: `bujo-entry-checkbox bujo-entry-checkbox--${kind}`,
                attrs: {
                    type: 'checkbox',
                    'aria-label': `Marcar ${entry.type} ${entry.text} como ${entry.completed ? 'pendente' : 'concluído'}`
                }
            },
            doc
        );
        checkbox.checked = Boolean(entry.completed);

        const classes = ['bujo-log-item', `bujo-log-item--${kind}`];
        if (itemClassName) classes.push(itemClassName);
        if (entry.completed) classes.push('completed');

        const displayText = stripEntryTypePrefix(entry.text, entry.type);
        const li = createElement(
            'li',
            {
                className: classes.join(' '),
                dataset: { index, kind },
                children: [
                    checkbox,
                    createElement('span', { className: 'bujo-log-text', text: displayText }, doc)
                ]
            },
            doc
        );

        listEl.appendChild(li);
    });
}

/**
 * Conecta um controle segmentado com papel radiogroup.
 *
 * @param {{
 *   container: Element|null,
 *   scope: ReturnType<typeof import('../core/lifecycle.js').createEventScope>,
 *   onChange?: (value: string) => void
 * }} options
 */
export function bindSegmentedRadioGroup({ container, scope, onChange } = {}) {
    if (!container || !scope) return { getValue: () => '', setValue: () => {} };

    const items = Array.from(container.querySelectorAll('[role="radio"]'));
    let currentValue = items.find((btn) => btn.getAttribute('aria-checked') === 'true')?.getAttribute('value')
        || items[0]?.getAttribute('value')
        || '';

    function setValue(nextVal, { notify = false, focus = false } = {}) {
        const target = items.find((btn) => btn.getAttribute('value') === nextVal) || items[0];
        if (!target) return;
        currentValue = target.getAttribute('value') || '';

        items.forEach((btn) => {
            const selected = btn === target;
            btn.classList.toggle('active', selected);
            btn.setAttribute('aria-checked', selected ? 'true' : 'false');
            btn.setAttribute('tabindex', selected ? '0' : '-1');
        });

        if (focus && typeof target.focus === 'function') {
            target.focus();
        }
        if (notify && typeof onChange === 'function') {
            onChange(currentValue);
        }
    }

    scope.on(container, 'click', (e) => {
        const btn = e.target?.closest?.('[role="radio"]');
        if (!btn || !items.includes(btn)) return;
        setValue(btn.getAttribute('value') || '', { notify: true, focus: false });
    });

    scope.on(container, 'keydown', (e) => {
        const current = e.target?.closest?.('[role="radio"]');
        const idx = items.indexOf(current);
        if (idx === -1) return;

        let nextIdx = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            nextIdx = (idx + 1) % items.length;
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            nextIdx = (idx - 1 + items.length) % items.length;
        } else if (e.key === 'Home') {
            nextIdx = 0;
        } else if (e.key === 'End') {
            nextIdx = items.length - 1;
        }

        if (nextIdx !== null) {
            e.preventDefault();
            const target = items[nextIdx];
            setValue(target.getAttribute('value') || '', { notify: true, focus: true });
        }
    });

    setValue(currentValue, { notify: false, focus: false });

    return {
        getValue: () => currentValue,
        setValue: (val) => setValue(val, { notify: false, focus: false })
    };
}

/**
 * Conecta delegacao de alternancia e envio de novo registro diario (dashboard e log).
 *
 * @param {{
 *   listEl?: Element|null,
 *   submitBtn?: Element|null,
 *   typeSelect?: HTMLSelectElement|null,
 *   textInput?: HTMLInputElement|null,
 *   scope: ReturnType<typeof import('../core/lifecycle.js').createEventScope>,
 *   onToggle?: (index: number) => void,
 *   onSubmit?: (entryType: string, text: string) => { ok: boolean, error?: { userMessage?: string } },
 *   emptyToastType?: 'info'|'error',
 *   emptyMessage?: string,
 *   successMessage?: string,
 *   notifyToast?: (message: string, type?: string) => unknown
 * }} options
 */
export function bindDailyLogInteractions({
    listEl,
    submitBtn,
    typeSelect,
    textInput,
    scope,
    onToggle,
    onSubmit,
    emptyToastType = 'info',
    emptyMessage = 'Escreva uma anotação antes de adicionar.',
    successMessage = 'Registro adicionado.',
    notifyToast = showToast
}) {
    if (listEl && typeof onToggle === 'function') {
        scope.on(listEl, 'click', (e) => {
            if (e.target.type === 'checkbox') {
                const li = e.target.closest('li');
                if (!li) return;
                const index = parseInt(li.dataset.index, 10);
                if (Number.isInteger(index)) {
                    onToggle(index);
                }
            }
        });
    }

    if (submitBtn && typeSelect && textInput && typeof onSubmit === 'function') {
        scope.on(submitBtn, 'click', () => {
            const type = typeSelect.value;
            const rawText = textInput.value;

            if (!rawText.trim()) {
                notifyToast(emptyMessage, emptyToastType);
                textInput.focus();
                return;
            }

            const result = onSubmit(type, rawText);
            if (!result.ok) {
                notifyToast(result.error?.userMessage || emptyMessage, 'error');
                textInput.focus();
                return;
            }

            textInput.value = '';
            notifyToast(successMessage, 'success');
        });
    }
}
