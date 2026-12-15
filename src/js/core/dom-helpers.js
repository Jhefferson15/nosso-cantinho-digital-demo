import {
    ALLOWED_HTML_TAGS,
    buildSafeLinkRel,
    isExternalUrl,
    sanitizeAttribute,
    sanitizeHtml
} from './sanitize-logic.js';

function getDescriptorGetter(CtorName, propName) {
    const Ctor = globalThis[CtorName];
    if (typeof Ctor !== 'function' || !Ctor.prototype) {
        return null;
    }
    return Object.getOwnPropertyDescriptor(Ctor.prototype, propName)?.get || null;
}

function readNodeProp(node, CtorName, propName) {
    const Ctor = globalThis[CtorName];
    if (typeof Ctor === 'function' && node instanceof Ctor) {
        const getter = getDescriptorGetter(CtorName, propName);
        if (getter) {
            return getter.call(node);
        }
    }
    return node?.[propName];
}

/**
 * Reseta um formulario de forma resistente a DOM Clobbering (ex.: input name="reset").
 *
 * @param {HTMLFormElement|null|undefined} form
 */
export function safeResetForm(form) {
    if (!form) return;
    if (typeof globalThis.HTMLFormElement === 'function' && form instanceof globalThis.HTMLFormElement) {
        globalThis.HTMLFormElement.prototype.reset.call(form);
        return;
    }
    if (typeof form.reset === 'function') {
        form.reset();
    }
}

/**
 * Converte apenas a primeira letra da string para maiuscula (sentence case pt-BR).
 *
 * @param {unknown} value
 * @returns {string}
 */
export function capitalizeFirst(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function applySafeAnchorRel(el, getAttrFn, setAttrFn) {
    const href = getAttrFn('href');
    const target = getAttrFn('target');
    const currentRel = getAttrFn('rel');
    const external = isExternalUrl(href);
    const safeRel = buildSafeLinkRel(currentRel, { external, target });
    if (safeRel) {
        setAttrFn('rel', safeRel);
    }
}

/**
 * Remove todos os nos filhos de um elemento sem usar innerHTML.
 *
 * @param {Element|null|undefined} element
 */
export function clearElement(element) {
    if (!element) return;
    if (typeof element.replaceChildren === 'function') {
        element.replaceChildren();
        return;
    }
    while (element.firstChild) {
        element.removeChild(element.firstChild);
    }
}

/**
 * Cria um elemento DOM de forma declarativa e segura usando textContent e atributos validados.
 *
 * @param {string} tagName
 * @param {{
 *   className?: string,
 *   text?: string,
 *   attrs?: Record<string, string|number|boolean|null|undefined>,
 *   dataset?: Record<string, string|number|undefined>,
 *   children?: Array<Node|string|null|undefined>
 * }} [options]
 * @param {Document} [doc]
 * @returns {HTMLElement}
 */
export function createElement(tagName, options = {}, doc = globalThis.document) {
    if (!doc) {
        throw new Error('Document nao disponivel para criar elemento DOM.');
    }
    const el = doc.createElement(tagName);
    const { className, text, attrs, dataset, children } = options;

    if (className) {
        el.className = className;
    }

    if (text !== undefined && text !== null) {
        el.textContent = String(text);
    }

    if (attrs && typeof attrs === 'object') {
        const lowerTag = tagName.toLowerCase();
        for (const [key, rawValue] of Object.entries(attrs)) {
            if (rawValue === undefined || rawValue === null || rawValue === false) continue;
            const checked = sanitizeAttribute(lowerTag, key, rawValue === true ? '' : String(rawValue));
            if (checked.allowed && checked.name) {
                el.setAttribute(checked.name, checked.value ?? '');
            }
        }
        if (lowerTag === 'a') {
            applySafeAnchorRel(
                el,
                (name) => el.getAttribute(name),
                (name, val) => el.setAttribute(name, val)
            );
        }
    }

    if (dataset && typeof dataset === 'object') {
        for (const [key, value] of Object.entries(dataset)) {
            if (value !== undefined && value !== null) {
                el.dataset[key] = String(value);
            }
        }
    }

    if (Array.isArray(children)) {
        for (const child of children) {
            if (child === null || child === undefined) continue;
            if (typeof child === 'string') {
                el.appendChild(doc.createTextNode(child));
            } else {
                el.appendChild(child);
            }
        }
    }

    return el;
}

/**
 * Cria um elemento de icone decorativo (<i aria-hidden="true">).
 *
 * @param {string} iconClass
 * @param {boolean} [ariaHidden]
 * @returns {HTMLElement}
 */
export function createIcon(iconClass, ariaHidden = true, doc = globalThis.document) {
    return createElement(
        'i',
        {
            className: iconClass,
            attrs: ariaHidden ? { 'aria-hidden': 'true' } : undefined
        },
        doc
    );
}

/**
 * Cria um botao de simbolo tipografico (ex.: fechar ou remover) sem innerHTML.
 *
 * @param {{
 *   className?: string,
 *   ariaLabel?: string,
 *   title?: string,
 *   symbol?: string,
 *   dataset?: Record<string, string|number|undefined>
 * }} [options]
 * @returns {HTMLButtonElement}
 */
export function createSymbolButton({
    className = 'bujo-button-icon',
    ariaLabel,
    title,
    symbol = '\u00d7',
    dataset
} = {}, doc = globalThis.document) {
    const attrs = { type: 'button' };
    if (ariaLabel) attrs['aria-label'] = ariaLabel;
    if (title) attrs.title = title;

    return createElement(
        'button',
        {
            className,
            attrs,
            dataset,
            children: [
                createElement(
                    'span',
                    {
                        attrs: { 'aria-hidden': 'true' },
                        text: symbol
                    },
                    doc
                )
            ]
        },
        doc
    );
}

/**
 * Renderiza estado vazio ou placeholder em um container substituindo filhos anteriores.
 *
 * @param {Element|null|undefined} container
 * @param {string} tagName
 * @param {string} className
 * @param {string} text
 */
export function renderEmptyState(container, tagName, className, text) {
    if (!container) return null;
    const item = createElement(
        tagName,
        { className, text },
        container.ownerDocument || globalThis.document
    );
    container.replaceChildren(item);
    return item;
}

function sanitizeParsedNode(node, targetDoc) {
    const nodeType = readNodeProp(node, 'Node', 'nodeType');
    if (nodeType === 3) {
        return targetDoc.createTextNode(readNodeProp(node, 'Node', 'textContent') || '');
    }

    if (nodeType !== 1) {
        return null;
    }

    const rawTagName = readNodeProp(node, 'Element', 'tagName');
    if (typeof rawTagName !== 'string') {
        return null;
    }

    const tagName = rawTagName.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tagName)) {
        return null;
    }

    const cleanEl = targetDoc.createElement(tagName);
    const rawAttributes = readNodeProp(node, 'Element', 'attributes');
    for (const attr of Array.from(rawAttributes || [])) {
        const checked = sanitizeAttribute(tagName, attr.name, attr.value);
        if (checked.allowed && checked.name) {
            cleanEl.setAttribute(checked.name, checked.value ?? '');
        }
    }

    if (tagName === 'a') {
        applySafeAnchorRel(
            cleanEl,
            (name) => cleanEl.getAttribute(name),
            (name, val) => cleanEl.setAttribute(name, val)
        );
    }

    const rawChildren = readNodeProp(node, 'Node', 'childNodes');
    for (const child of Array.from(rawChildren || [])) {
        const cleanChild = sanitizeParsedNode(child, targetDoc);
        if (cleanChild) {
            cleanEl.appendChild(cleanChild);
        }
    }

    return cleanEl;
}

/**
 * Sanitiza um template HTML e injeta os nos seguros no container usando DOMParser
 * (documento inerte) e replaceChildren, sem atribuir innerHTML.
 *
 * @param {Element|null|undefined} container
 * @param {string} rawHtml
 */
export function renderSafeHtml(container, rawHtml, ParserCtor = globalThis.DOMParser) {
    if (!container) return;

    const cleanMarkup = sanitizeHtml(rawHtml);
    const targetDoc = container.ownerDocument || globalThis.document;

    if (typeof ParserCtor !== 'function') {
        clearElement(container);
        container.textContent = cleanMarkup;
        return;
    }

    const parser = new ParserCtor();
    const parsedDoc = parser.parseFromString(cleanMarkup, 'text/html');
    const body = readNodeProp(parsedDoc, 'Document', 'body');
    const fragment = targetDoc.createDocumentFragment();
    const bodyChildren = readNodeProp(body, 'Node', 'childNodes') || [];

    for (const child of Array.from(bodyChildren)) {
        const cleanNode = sanitizeParsedNode(child, targetDoc);
        if (cleanNode) {
            fragment.appendChild(cleanNode);
        }
    }

    container.replaceChildren(fragment);
}
