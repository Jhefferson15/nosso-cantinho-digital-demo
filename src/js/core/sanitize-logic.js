export const ALLOWED_HTML_TAGS = new Set([
    'a',
    'article',
    'aside',
    'audio',
    'blockquote',
    'br',
    'button',
    'code',
    'div',
    'em',
    'figcaption',
    'figure',
    'footer',
    'form',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'header',
    'hr',
    'i',
    'img',
    'input',
    'label',
    'li',
    'main',
    'nav',
    'ol',
    'option',
    'p',
    'pre',
    'section',
    'select',
    'small',
    'span',
    'strong',
    'table',
    'tbody',
    'td',
    'textarea',
    'th',
    'thead',
    'time',
    'tr',
    'ul'
]);

export const VOID_HTML_TAGS = new Set(['br', 'hr', 'img', 'input']);

export const DROP_VOID_TAGS = new Set(['base', 'embed', 'link', 'meta']);

export const DROP_CONTENT_TAGS = new Set([
    'applet',
    'iframe',
    'math',
    'noembed',
    'noscript',
    'object',
    'script',
    'style',
    'svg',
    'template',
    'title',
    'xmp'
]);

const GLOBAL_ALLOWED_ATTRS = new Set([
    'accept',
    'alt',
    'autocomplete',
    'checked',
    'class',
    'cols',
    'colspan',
    'controls',
    'data-art',
    'data-icon',
    'data-id',
    'data-index',
    'data-link',
    'data-tab-target',
    'data-view',
    'disabled',
    'for',
    'hidden',
    'id',
    'max',
    'maxlength',
    'min',
    'minlength',
    'multiple',
    'placeholder',
    'preload',
    'readonly',
    'required',
    'role',
    'rows',
    'rowspan',
    'scope',
    'selected',
    'step',
    'tabindex',
    'title',
    'type',
    'value'
]);

const SAFE_DOM_ID_REGEX = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
export const DOM_CLOBBERING_RESERVED_NAMES = new Set([
    'window',
    'self',
    'top',
    'parent',
    'frames',
    'globalthis',
    'document',
    'location',
    'history',
    'navigator',
    'screen',
    'localstorage',
    'sessionstorage',
    'indexeddb',
    'caches',
    'crypto',
    'performance',
    'fetch',
    'xmlhttprequest',
    'eval',
    'function',
    'promise',
    'console',
    'alert',
    'confirm',
    'prompt',
    'settimeout',
    'setinterval',
    'frappe',
    'appstate',
    'bujoservice',
    'plansservice',
    'momentsservice',
    'body',
    'head',
    'documentelement',
    'forms',
    'scripts',
    'links',
    'images',
    'anchors',
    'embeds',
    'plugins',
    'all',
    'cookie',
    'domain',
    'referrer',
    'title',
    'url',
    'baseuri',
    'readystate',
    'defaultview',
    'ownerdocument',
    'parentnode',
    'parentelement',
    'childnodes',
    'children',
    'firstchild',
    'lastchild',
    'firstelementchild',
    'lastelementchild',
    'nextsibling',
    'previoussibling',
    'attributes',
    'tagname',
    'nodename',
    'nodetype',
    'nodevalue',
    'textcontent',
    'innerhtml',
    'outerhtml',
    'action',
    'method',
    'target',
    'enctype',
    'encoding',
    'elements',
    'length',
    'submit',
    'reset',
    'checkvalidity',
    'reportvalidity',
    'requestsubmit',
    'constructor',
    '__proto__',
    'prototype',
    'tostring',
    'valueof',
    'hasownproperty',
    'isprototypeof',
    'propertyisenumerable',
    'tolocalestring'
]);

const ALLOWED_ANCHOR_TARGETS = new Set(['_blank', '_self']);
const ALLOWED_ANCHOR_REL_TOKENS = new Set(['noopener', 'noreferrer', 'nofollow', 'external']);

const URL_ATTRS = new Set(['href', 'src', 'action']);
const MAX_URL_LENGTH = 2048;
const MAX_DATA_IMAGE_URL_LENGTH = 2100 * 1024;
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/i;
const CONTROL_OR_SPACE_REGEX = /[\u0000-\u0020\u007F-\u009F\u200B-\u200D\uFEFF\s]/g;
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/;

const NAMED_ENTITIES = Object.freeze({
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    colon: ':',
    tab: '\t',
    newline: '\n',
    nbsp: ' '
});

/**
 * Escapa caracteres especiais HTML para interpolacao segura como texto ou valor de atributo.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
    if (value === null || value === undefined) {
        return '';
    }
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/`/g, '&#96;');
}

function decodeHtmlEntities(value) {
    return String(value).replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);?/gi, (match, entity) => {
        const lower = entity.toLowerCase();
        if (lower.startsWith('#x')) {
            const codePoint = Number.parseInt(lower.slice(2), 16);
            return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
                ? String.fromCodePoint(codePoint)
                : '';
        }
        if (lower.startsWith('#')) {
            const codePoint = Number.parseInt(lower.slice(1), 10);
            return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
                ? String.fromCodePoint(codePoint)
                : '';
        }
        return Object.hasOwn(NAMED_ENTITIES, lower) ? NAMED_ENTITIES[lower] : match;
    });
}

/**
 * Valida e normaliza URLs contra esquemas perigosos (javascript:, vbscript:, data:text/html, //).
 *
 * @param {unknown} rawUrl
 * @param {{
 *   allowRelative?: boolean,
 *   allowHash?: boolean,
 *   allowHttp?: boolean,
 *   allowDataImage?: boolean,
 *   fallback?: string
 * }} [options]
 * @returns {string}
 */
export function sanitizeUrl(rawUrl, options = {}) {
    const {
        allowRelative = true,
        allowHash = true,
        allowHttp = true,
        allowDataImage = false,
        fallback = ''
    } = options;

    if (typeof rawUrl !== 'string') {
        return fallback;
    }

    const trimmed = rawUrl.trim();
    if (!trimmed || CONTROL_CHARS_REGEX.test(trimmed)) {
        return fallback;
    }

    const decodedProbe = decodeHtmlEntities(decodeHtmlEntities(trimmed))
        .replace(CONTROL_OR_SPACE_REGEX, '')
        .toLowerCase();
    if (!decodedProbe) {
        return fallback;
    }

    if (
        decodedProbe.startsWith('javascript:') ||
        decodedProbe.startsWith('vbscript:') ||
        decodedProbe.startsWith('file:') ||
        decodedProbe.startsWith('blob:') ||
        decodedProbe.startsWith('filesystem:')
    ) {
        return fallback;
    }

    if (trimmed.startsWith('#')) {
        if (!allowHash || trimmed.length > MAX_URL_LENGTH) {
            return fallback;
        }
        return trimmed;
    }

    if (decodedProbe.startsWith('data:')) {
        if (!allowDataImage || trimmed.length > MAX_DATA_IMAGE_URL_LENGTH) {
            return fallback;
        }
        return SAFE_DATA_IMAGE_REGEX.test(trimmed) ? trimmed : fallback;
    }

    if (trimmed.length > MAX_URL_LENGTH) {
        return fallback;
    }

    // Bloqueia protocol-relative URLs (//evil.com) e barras invertidas (/\evil.com)
    if (decodedProbe.startsWith('//') || decodedProbe.startsWith('/\\') || decodedProbe.startsWith('\\')) {
        return fallback;
    }

    const schemeMatch = decodedProbe.match(/^([a-z][a-z0-9+.-]*):/i);
    if (schemeMatch) {
        const protocol = schemeMatch[1].toLowerCase();
        if (allowHttp && (protocol === 'http' || protocol === 'https')) {
            if (!/^https?:\/\//i.test(trimmed)) {
                return fallback;
            }
            try {
                const parsed = new URL(trimmed);
                if (
                    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
                    parsed.hostname &&
                    !parsed.username &&
                    !parsed.password
                ) {
                    return trimmed;
                }
            } catch {
                return fallback;
            }
        }
        return fallback;
    }

    if (!allowRelative) {
        return fallback;
    }

    if (trimmed.includes('\\') || /%0[0ad]/i.test(trimmed)) {
        return fallback;
    }

    const firstSegment = decodedProbe.split(/[/?#]/)[0];
    if (firstSegment.includes(':')) {
        return fallback;
    }

    return trimmed;
}

/**
 * Verifica se um ID de elemento DOM e seguro contra DOM Clobbering.
 *
 * @param {unknown} rawId
 * @returns {boolean}
 */
export function isSafeDomId(rawId) {
    if (typeof rawId !== 'string') return false;
    const trimmed = rawId.trim();
    if (!SAFE_DOM_ID_REGEX.test(trimmed)) return false;
    return !DOM_CLOBBERING_RESERVED_NAMES.has(trimmed.toLowerCase());
}

/**
 * Indica se uma URL sanitizada aponta para origem externa HTTP/HTTPS.
 *
 * @param {unknown} rawUrl
 * @param {string|null} [baseOrigin]
 * @returns {boolean}
 */
export function isExternalUrl(rawUrl, baseOrigin = globalThis.location?.origin || null) {
    if (typeof rawUrl !== 'string') return false;
    const safe = sanitizeUrl(rawUrl, {
        allowRelative: false,
        allowHash: false,
        allowHttp: true,
        allowDataImage: false
    });
    if (!safe) return false;
    try {
        const parsed = new URL(safe);
        if (!baseOrigin || baseOrigin === 'null') {
            return true;
        }
        return parsed.origin !== baseOrigin;
    } catch {
        return true;
    }
}

/**
 * Garante rel seguro com noopener e noreferrer quando necessario.
 *
 * @param {string|null|undefined} rawRel
 * @param {{ external?: boolean, target?: string|null }} [options]
 * @returns {string}
 */
export function buildSafeLinkRel(rawRel, { external = false, target = null } = {}) {
    const tokens = new Set();
    if (typeof rawRel === 'string') {
        for (const part of rawRel.toLowerCase().split(/\s+/)) {
            if (ALLOWED_ANCHOR_REL_TOKENS.has(part)) {
                tokens.add(part);
            }
        }
    }
    if (external || target === '_blank') {
        tokens.add('noopener');
        tokens.add('noreferrer');
    }
    return Array.from(tokens).join(' ');
}

/**
 * Sanitiza URLs de midia (imagens locais, HTTP/HTTPS e data:image raster) de forma padronizada.
 *
 * @param {unknown} rawUrl
 * @param {string} [fallback]
 * @returns {string}
 */
export function sanitizeMediaUrl(rawUrl, fallback = '') {
    return sanitizeUrl(rawUrl, {
        allowRelative: true,
        allowHash: false,
        allowHttp: true,
        allowDataImage: true,
        fallback
    });
}

/**
 * Verifica se um atributo HTML e permitido para a tag informada e retorna o valor sanitizado.
 *
 * @param {string} tagName
 * @param {string} rawAttrName
 * @param {string|null} rawAttrValue
 * @returns {{ allowed: boolean, name?: string, value?: string|null }}
 */
export function sanitizeAttribute(tagName, rawAttrName, rawAttrValue) {
    const attrName = String(rawAttrName || '').toLowerCase();
    if (!attrName || !/^[a-z][a-z0-9:-]*$/.test(attrName)) {
        return { allowed: false };
    }

    if (attrName.startsWith('on') || attrName === 'style' || attrName === 'srcdoc' || attrName === 'formaction' || attrName === 'name') {
        return { allowed: false };
    }

    if (attrName === 'id') {
        if (rawAttrValue === null) return { allowed: false };
        const decodedId = decodeHtmlEntities(rawAttrValue).trim();
        if (!isSafeDomId(decodedId)) {
            return { allowed: false };
        }
        return { allowed: true, name: 'id', value: decodedId };
    }

    if (attrName === 'target') {
        if (tagName !== 'a' || rawAttrValue === null) return { allowed: false };
        const normalizedTarget = decodeHtmlEntities(rawAttrValue).trim().toLowerCase();
        if (!ALLOWED_ANCHOR_TARGETS.has(normalizedTarget)) {
            return { allowed: false };
        }
        return { allowed: true, name: 'target', value: normalizedTarget };
    }

    if (attrName === 'rel') {
        if (tagName !== 'a' || rawAttrValue === null) return { allowed: false };
        const safeRel = buildSafeLinkRel(decodeHtmlEntities(rawAttrValue));
        if (!safeRel) {
            return { allowed: false };
        }
        return { allowed: true, name: 'rel', value: safeRel };
    }

    if (URL_ATTRS.has(attrName)) {
        if (attrName === 'href' && tagName !== 'a') return { allowed: false };
        if (attrName === 'src' && tagName !== 'img' && tagName !== 'audio') return { allowed: false };
        if (attrName === 'action' && tagName !== 'form') return { allowed: false };
        if (rawAttrValue === null) return { allowed: false };

        const decodedUrl = decodeHtmlEntities(rawAttrValue);
        const safeUrl = sanitizeUrl(decodedUrl, {
            allowRelative: true,
            allowHash: attrName === 'href',
            allowHttp: true,
            allowDataImage: attrName === 'src' && tagName === 'img'
        });

        if (!safeUrl) {
            return { allowed: false };
        }
        return { allowed: true, name: attrName, value: safeUrl };
    }

    const isAriaAttr = /^aria-[a-z0-9-]+$/.test(attrName);
    if (!isAriaAttr && !GLOBAL_ALLOWED_ATTRS.has(attrName)) {
        return { allowed: false };
    }

    if (rawAttrValue === null) {
        return { allowed: true, name: attrName, value: null };
    }

    return { allowed: true, name: attrName, value: decodeHtmlEntities(rawAttrValue) };
}

function parseTagAttributes(rawHtml, startIndex, tagName) {
    let pos = startIndex;
    const len = rawHtml.length;
    const attrs = [];
    let selfClosing = false;

    while (pos < len) {
        while (pos < len && /\s/.test(rawHtml[pos])) {
            pos += 1;
        }
        if (pos >= len) break;
        if (rawHtml[pos] === '/') {
            if (rawHtml[pos + 1] === '>') {
                selfClosing = true;
                pos += 2;
                break;
            }
            pos += 1;
            continue;
        }
        if (rawHtml[pos] === '>') {
            pos += 1;
            break;
        }

        const nameStart = pos;
        while (pos < len && !/[\s=/>]/.test(rawHtml[pos])) {
            pos += 1;
        }
        const rawAttrName = rawHtml.slice(nameStart, pos);

        while (pos < len && /\s/.test(rawHtml[pos])) {
            pos += 1;
        }

        let rawAttrValue = null;
        if (pos < len && rawHtml[pos] === '=') {
            pos += 1;
            while (pos < len && /\s/.test(rawHtml[pos])) {
                pos += 1;
            }
            if (pos < len && (rawHtml[pos] === '"' || rawHtml[pos] === "'" || rawHtml[pos] === '`')) {
                const quote = rawHtml[pos];
                pos += 1;
                const valStart = pos;
                while (pos < len && rawHtml[pos] !== quote) {
                    pos += 1;
                }
                rawAttrValue = rawHtml.slice(valStart, pos);
                if (pos < len && rawHtml[pos] === quote) {
                    pos += 1;
                }
            } else {
                const valStart = pos;
                while (pos < len && !/[\s>]/.test(rawHtml[pos])) {
                    pos += 1;
                }
                rawAttrValue = rawHtml.slice(valStart, pos);
            }
        }

        const checked = sanitizeAttribute(tagName, rawAttrName, rawAttrValue);
        if (checked.allowed) {
            attrs.push({ name: checked.name, value: checked.value });
        }
    }

    return { attrs, nextPos: pos, selfClosing };
}

function finalizeTagAttributes(tagName, attrs) {
    if (tagName !== 'a') {
        return attrs;
    }

    let hrefValue = null;
    let targetValue = null;
    let relIndex = -1;
    let relValue = '';

    for (let i = 0; i < attrs.length; i += 1) {
        const attr = attrs[i];
        if (attr.name === 'href') hrefValue = attr.value;
        else if (attr.name === 'target') targetValue = attr.value;
        else if (attr.name === 'rel') {
            relIndex = i;
            relValue = attr.value || '';
        }
    }

    const external = isExternalUrl(hrefValue);
    const enforcedRel = buildSafeLinkRel(relValue, { external, target: targetValue });
    if (!enforcedRel) {
        return attrs;
    }

    const nextAttrs = [...attrs];
    if (relIndex !== -1) {
        nextAttrs[relIndex] = { name: 'rel', value: enforcedRel };
    } else {
        nextAttrs.push({ name: 'rel', value: enforcedRel });
    }
    return nextAttrs;
}

/**
 * Sanitiza fragmentos HTML por whitelist de tags/atributos, removendo scripts,
 * event handlers inline, estilos inline e URLs inseguras.
 *
 * @param {unknown} rawHtml
 * @returns {string}
 */
export function sanitizeHtml(rawHtml) {
    if (typeof rawHtml !== 'string' || !rawHtml) {
        return '';
    }

    let pos = 0;
    const len = rawHtml.length;
    const output = [];
    let dropUntilTag = null;
    let inTextarea = false;

    while (pos < len) {
        const ltIndex = rawHtml.indexOf('<', pos);
        if (ltIndex === -1) {
            const tail = rawHtml.slice(pos);
            if (!dropUntilTag) {
                output.push(tail.replace(/>/g, '&gt;'));
            }
            break;
        }

        if (ltIndex > pos) {
            const textChunk = rawHtml.slice(pos, ltIndex);
            if (!dropUntilTag) {
                output.push(textChunk.replace(/>/g, '&gt;'));
            }
            pos = ltIndex;
        }

        // Comentarios HTML (<!-- ... -->)
        if (rawHtml.startsWith('<!--', pos)) {
            const endComment = rawHtml.indexOf('-->', pos + 4);
            pos = endComment === -1 ? len : endComment + 3;
            continue;
        }

        // Declaracoes <!DOCTYPE ...> ou instrucoes <? ... ?>
        if (rawHtml[pos + 1] === '!' || rawHtml[pos + 1] === '?') {
            const endDecl = rawHtml.indexOf('>', pos + 2);
            pos = endDecl === -1 ? len : endDecl + 1;
            continue;
        }

        // Tag de fechamento </tag>
        if (rawHtml[pos + 1] === '/') {
            const closeMatch = rawHtml.slice(pos + 2).match(/^([a-zA-Z][a-zA-Z0-9-]*)(?:\s*[^>]*)?>/);
            if (!closeMatch) {
                if (!dropUntilTag) {
                    output.push('&lt;');
                }
                pos += 1;
                continue;
            }

            const closeTag = closeMatch[1].toLowerCase();
            pos += 2 + closeMatch[0].length;

            if (dropUntilTag) {
                if (closeTag === dropUntilTag) {
                    dropUntilTag = null;
                }
                continue;
            }

            if (inTextarea) {
                if (closeTag === 'textarea') {
                    inTextarea = false;
                    output.push('</textarea>');
                } else {
                    output.push(`&lt;/${escapeHtml(closeTag)}&gt;`);
                }
                continue;
            }

            if (ALLOWED_HTML_TAGS.has(closeTag) && !VOID_HTML_TAGS.has(closeTag)) {
                output.push(`</${closeTag}>`);
            }
            continue;
        }

        // Tag de abertura <tag ...>
        const openMatch = rawHtml.slice(pos + 1).match(/^([a-zA-Z][a-zA-Z0-9-]*)(?=[\s/>])/);
        if (!openMatch) {
            if (!dropUntilTag) {
                output.push('&lt;');
            }
            pos += 1;
            continue;
        }

        const tagName = openMatch[1].toLowerCase();
        const afterNamePos = pos + 1 + openMatch[1].length;

        // Dentro de <textarea>, apenas texto eh permitido ate </textarea>
        if (inTextarea) {
            output.push('&lt;');
            pos += 1;
            continue;
        }

        const { attrs, nextPos, selfClosing } = parseTagAttributes(rawHtml, afterNamePos, tagName);
        pos = nextPos;

        if (dropUntilTag) {
            continue;
        }

        if (DROP_VOID_TAGS.has(tagName)) {
            continue;
        }

        if (DROP_CONTENT_TAGS.has(tagName)) {
            if (!selfClosing || (tagName !== 'svg' && tagName !== 'math')) {
                dropUntilTag = tagName;
            }
            continue;
        }

        if (!ALLOWED_HTML_TAGS.has(tagName)) {
            continue;
        }

        const finalAttrs = finalizeTagAttributes(tagName, attrs);
        const serializedAttrs = finalAttrs
            .map((attr) => (attr.value === null ? attr.name : `${attr.name}="${escapeHtml(attr.value)}"`))
            .join(' ');

        output.push(serializedAttrs ? `<${tagName} ${serializedAttrs}>` : `<${tagName}>`);

        if (tagName === 'textarea') {
            inTextarea = true;
        }
    }

    return output.join('');
}
