import { getDayKey } from '../core/bujo-logic.js';
import { createElement, safeResetForm } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { bujoService } from '../services/bujo-service.js';
import { showToast } from './feedback.js';
import { createSvgIcon } from './icons.js';
import { createModalController } from './modal-a11y.js';
import { bindSegmentedRadioGroup } from './ui-shared.js';

const DEFAULT_ENTRY_TYPE = '• Tarefa';
const ENTRY_TYPE_OPTIONS = Object.freeze([
    { value: '• Tarefa', label: 'Tarefa', glyphClass: 'bujo-glyph bujo-glyph--task', selected: true },
    { value: 'o Evento', label: 'Evento', glyphClass: 'bujo-glyph bujo-glyph--event', selected: false },
    { value: '– Nota', label: 'Nota', glyphClass: 'bujo-glyph bujo-glyph--note', selected: false }
]);

const docInstances = new WeakMap();

function buildQuickAddModal(doc) {
    const closeBtn = createElement(
        'button',
        {
            className: 'btn btn--icon',
            attrs: {
                type: 'button',
                id: 'quick-add-close-btn',
                'aria-label': 'Fechar diálogo'
            },
            children: [createSvgIcon('x', { className: 'icon--20', doc })]
        },
        doc
    );

    const titleEl = createElement(
        'h2',
        {
            text: 'Adicionar registro',
            attrs: { id: 'quick-add-modal-title' }
        },
        doc
    );

    const header = createElement(
        'div',
        {
            className: 'ui-dialog-header',
            children: [titleEl, closeBtn]
        },
        doc
    );

    const typeButtons = ENTRY_TYPE_OPTIONS.map((opt) =>
        createElement(
            'button',
            {
                className: `segmented-item ${opt.selected ? 'active' : ''}`.trim(),
                attrs: {
                    type: 'button',
                    role: 'radio',
                    'aria-checked': opt.selected ? 'true' : 'false',
                    tabindex: opt.selected ? '0' : '-1',
                    value: opt.value
                },
                children: [
                    createElement('span', { className: opt.glyphClass, attrs: { 'aria-hidden': 'true' } }, doc),
                    createElement('span', { text: opt.label }, doc)
                ]
            },
            doc
        )
    );

    const typeGroup = createElement(
        'div',
        {
            className: 'segmented bujo-type-segmented',
            attrs: {
                id: 'quick-add-type-group',
                role: 'radiogroup',
                'aria-labelledby': 'quick-add-type-label'
            },
            children: typeButtons
        },
        doc
    );

    const typeField = createElement(
        'div',
        {
            className: 'field',
            children: [
                createElement(
                    'span',
                    {
                        className: 'field-label',
                        text: 'Tipo de registro',
                        attrs: { id: 'quick-add-type-label' }
                    },
                    doc
                ),
                typeGroup
            ]
        },
        doc
    );

    const textInput = createElement(
        'textarea',
        {
            className: 'textarea',
            attrs: {
                id: 'quick-add-text',
                rows: '3',
                placeholder: 'Escreva sua anotação...',
                required: 'required'
            }
        },
        doc
    );

    const textField = createElement(
        'div',
        {
            className: 'field',
            children: [
                createElement(
                    'label',
                    {
                        className: 'field-label',
                        text: 'Anotação',
                        attrs: { for: 'quick-add-text' }
                    },
                    doc
                ),
                textInput
            ]
        },
        doc
    );

    const cancelBtn = createElement(
        'button',
        {
            className: 'btn btn--secondary',
            text: 'Cancelar',
            attrs: { type: 'button', id: 'quick-add-cancel-btn' }
        },
        doc
    );

    const submitBtn = createElement(
        'button',
        {
            className: 'btn btn--primary',
            text: 'Adicionar registro',
            attrs: { type: 'submit', id: 'quick-add-btn' }
        },
        doc
    );

    const form = createElement(
        'form',
        {
            className: 'bujo-dialog-form',
            attrs: { id: 'quick-add-form' },
            children: [
                createElement('div', { className: 'ui-dialog-body bujo-dialog-body', children: [typeField, textField] }, doc),
                createElement('div', { className: 'ui-dialog-footer', children: [cancelBtn, submitBtn] }, doc)
            ]
        },
        doc
    );

    const dialog = createElement(
        'div',
        {
            className: 'ui-dialog',
            children: [header, form]
        },
        doc
    );

    const overlay = createElement(
        'div',
        {
            className: 'modal-overlay hidden',
            attrs: {
                id: 'quick-add-modal',
                role: 'dialog',
                'aria-modal': 'true',
                'aria-labelledby': 'quick-add-modal-title',
                'aria-hidden': 'true'
            },
            children: [dialog]
        },
        doc
    );

    doc.body?.appendChild(overlay);
    return {
        overlay,
        titleEl,
        closeBtn,
        cancelBtn,
        form,
        typeGroup,
        textInput
    };
}

function getOrCreateQuickAddInstance(doc) {
    const existingOverlay = doc.getElementById('quick-add-modal');
    const cached = docInstances.get(doc);
    if (cached && existingOverlay === cached.overlay) {
        return cached;
    }

    const els = existingOverlay
        ? {
            overlay: existingOverlay,
            titleEl: doc.getElementById('quick-add-modal-title'),
            closeBtn: doc.getElementById('quick-add-close-btn'),
            cancelBtn: doc.getElementById('quick-add-cancel-btn'),
            form: doc.getElementById('quick-add-form'),
            typeGroup: doc.getElementById('quick-add-type-group'),
            textInput: doc.getElementById('quick-add-text')
        }
        : buildQuickAddModal(doc);

    const scope = createEventScope();
    let targetDate = new Date();
    let onAddedCallback = null;

    const typeControl = bindSegmentedRadioGroup({
        container: els.typeGroup,
        scope
    });

    const modalController = createModalController({
        modalElement: els.overlay,
        closeButton: els.closeBtn,
        closeOnBackdrop: true,
        openClass: 'visible',
        hiddenClass: 'hidden',
        signal: scope.signal,
        onClose: () => {
            safeResetForm(els.form);
            typeControl.setValue(DEFAULT_ENTRY_TYPE);
            onAddedCallback = null;
        }
    });

    if (els.cancelBtn) {
        scope.on(els.cancelBtn, 'click', () => {
            modalController.close({ restoreFocus: true });
        });
    }

    if (els.form && els.textInput) {
        scope.on(els.form, 'submit', (e) => {
            e.preventDefault();
            const type = typeControl.getValue() || DEFAULT_ENTRY_TYPE;
            const rawText = els.textInput.value;
            if (!rawText.trim()) {
                showToast('Escreva uma anotação antes de adicionar.', 'info');
                els.textInput.focus();
                return;
            }
            const dateKey = getDayKey(targetDate);
            const res = bujoService.addLogEntry(dateKey, type, rawText);
            if (!res.ok) {
                showToast(res.error.userMessage, 'error');
                els.textInput.focus();
                return;
            }
            const cb = onAddedCallback;
            modalController.close({ restoreFocus: true, triggerCallback: false });
            safeResetForm(els.form);
            typeControl.setValue(DEFAULT_ENTRY_TYPE);
            onAddedCallback = null;
            showToast('Registro adicionado.', 'success');
            if (typeof cb === 'function') {
                cb(dateKey);
            }
        });
    }

    const instance = {
        ...els,
        open({ date = new Date(), title = 'Adicionar registro', triggerEl = null, onAdded = null } = {}) {
            targetDate = date instanceof Date ? new Date(date.getTime()) : new Date();
            onAddedCallback = typeof onAdded === 'function' ? onAdded : null;
            if (els.titleEl) {
                els.titleEl.textContent = title;
            }
            modalController.open({
                returnFocusTo: triggerEl,
                initialFocus: els.textInput || els.closeBtn
            });
        },
        close(opts) {
            modalController.close(opts);
        },
        destroy() {
            scope.dispose();
            modalController.destroy();
            docInstances.delete(doc);
        }
    };

    docInstances.set(doc, instance);
    return instance;
}

/**
 * Abre o dialogo compartilhado de adicao rapida de registro diario (shell).
 *
 * @param {{
 *   date?: Date,
 *   title?: string,
 *   triggerEl?: HTMLElement|null,
 *   onAdded?: (dateKey: string) => void,
 *   doc?: Document
 * }} [options]
 */
export function openQuickAddDialog({
    date = new Date(),
    title = 'Adicionar registro',
    triggerEl = null,
    onAdded = null,
    doc = globalThis.document
} = {}) {
    if (!doc) return null;
    const instance = getOrCreateQuickAddInstance(doc);
    instance.open({ date, title, triggerEl, onAdded });
    return instance;
}
