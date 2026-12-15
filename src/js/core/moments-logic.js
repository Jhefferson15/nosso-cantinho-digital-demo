import { getUtf8ByteLength } from './json-security.js';
import { sanitizeMediaUrl } from './sanitize-logic.js';

export const MOMENT_DEFAULTS = Object.freeze({
    emptyMessage: 'Nenhum momento adicionado ainda.',
    fallbackCaption: 'Momento de demonstração',
    fallbackAlt: 'Imagem de momento de demonstração'
});

export const MOMENTS_LIMITS = Object.freeze({
    maxItems: 50,
    maxTotalImageBytes: 3 * 1024 * 1024,
    maxCaptionLength: 500,
    maxCommentLength: 300,
    maxCommentsPerMoment: 100
});

/**
 * Valida e sanitiza URL de imagem de momento.
 *
 * @param {unknown} rawUrl
 * @returns {string}
 */
export function sanitizeMomentImageUrl(rawUrl) {
    return sanitizeMediaUrl(rawUrl);
}

const MAX_CAPTION_LENGTH = MOMENTS_LIMITS.maxCaptionLength;
const MAX_COMMENT_LENGTH = MOMENTS_LIMITS.maxCommentLength;
const MAX_COMMENTS_PER_MOMENT = MOMENTS_LIMITS.maxCommentsPerMoment;
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/g;

function normalizeSafeText(raw, maxLen) {
    if (typeof raw !== 'string') return '';
    return raw.replace(CONTROL_CHARS_REGEX, ' ').trim().slice(0, maxLen);
}

/**
 * Normaliza e sanitiza um registro de momento persistido ou carregado.
 *
 * @param {unknown} rawMoment
 * @returns {object|null}
 */
export function sanitizeMomentRecord(rawMoment) {
    if (!rawMoment || typeof rawMoment !== 'object' || Array.isArray(rawMoment)) {
        return null;
    }

    const safeImageUrl = sanitizeMomentImageUrl(rawMoment.imageUrl);
    if (!safeImageUrl) {
        return null;
    }

    const parsedLikes = Number(rawMoment.likes);
    const parsedId = Number(rawMoment.id);
    return {
        id: Number.isFinite(parsedId) && parsedId >= 0 ? Math.trunc(parsedId) : 0,
        imageUrl: safeImageUrl,
        caption: normalizeSafeText(rawMoment.caption, MAX_CAPTION_LENGTH),
        likes: Number.isFinite(parsedLikes) && parsedLikes >= 0 ? Math.trunc(parsedLikes) : 0,
        comments: Array.isArray(rawMoment.comments)
            ? rawMoment.comments
                  .map((comment) => normalizeSafeText(comment, MAX_COMMENT_LENGTH))
                  .filter(Boolean)
                  .slice(0, MAX_COMMENTS_PER_MOMENT)
            : []
    };
}

/**
 * Sanitiza lista de momentos descartando registros invalidos ou com URL insegura.
 *
 * @param {unknown} rawList
 * @returns {Array<object>}
 */
export function sanitizeMomentsList(rawList) {
    if (!Array.isArray(rawList)) {
        return [];
    }
    return rawList.map(sanitizeMomentRecord).filter(Boolean);
}

/**
 * Valida quantidade e volume total de midias em uma lista de momentos.
 *
 * @param {unknown} value
 * @returns {{ ok: boolean, reason?: string, error?: string, totalImageBytes: number }}
 */
export function validateMomentsLimits(value) {
    if (!Array.isArray(value)) {
        return {
            ok: false,
            reason: 'invalid_type',
            error: 'A lista de momentos informada é inválida.',
            totalImageBytes: 0
        };
    }

    if (value.length > MOMENTS_LIMITS.maxItems) {
        return {
            ok: false,
            reason: 'count_exceeded',
            error: `Limite máximo de ${MOMENTS_LIMITS.maxItems} momentos atingido. Remova um momento antes de adicionar outro.`,
            totalImageBytes: 0
        };
    }

    let totalImageBytes = 0;
    for (const moment of value) {
        if (moment && typeof moment === 'object' && typeof moment.imageUrl === 'string') {
            totalImageBytes += getUtf8ByteLength(moment.imageUrl);
        }
    }

    if (totalImageBytes > MOMENTS_LIMITS.maxTotalImageBytes) {
        return {
            ok: false,
            reason: 'total_size_exceeded',
            error: 'Espaço local para fotos cheio. Remova um momento antes de adicionar outra imagem.',
            totalImageBytes
        };
    }

    return { ok: true, totalImageBytes };
}

/**
 * Verifica se a estrutura carregada de momentos e uma lista valida dentro dos limites.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidMomentsList(value) {
    return validateMomentsLimits(value).ok;
}

/**
 * Cria um novo registro de momento validando URL da imagem.
 *
 * @param {{ id: number, imageUrl: unknown, caption?: unknown }} input
 * @returns {{ ok: boolean, error?: string, moment?: object }}
 */
export function createMomentRecord({ id, imageUrl, caption = '' }) {
    const safeUrl = sanitizeMomentImageUrl(imageUrl);
    if (!safeUrl) {
        return {
            ok: false,
            error: 'Formato de imagem inválido. Utilize PNG, JPG, GIF ou WebP.'
        };
    }

    return {
        ok: true,
        moment: {
            id,
            imageUrl: safeUrl,
            caption: normalizeSafeText(caption, MAX_CAPTION_LENGTH),
            likes: 0,
            comments: []
        }
    };
}

/**
 * Adiciona um momento de forma imutavel a lista.
 *
 * @param {Array<object>} moments
 * @param {{ id: number, imageUrl: unknown, caption?: unknown }} input
 * @returns {{ ok: boolean, error?: string, moments: Array<object>, moment?: object }}
 */
export function addMomentRecord(moments = [], input = {}) {
    const safeMoments = Array.isArray(moments) ? moments : [];
    const created = createMomentRecord(input);
    if (!created.ok) {
        return { ok: false, error: created.error, moments };
    }
    const nextMoments = [...safeMoments, created.moment];
    const limitCheck = validateMomentsLimits(nextMoments);
    if (!limitCheck.ok) {
        return { ok: false, error: limitCheck.error, moments };
    }
    return {
        ok: true,
        moment: created.moment,
        moments: nextMoments
    };
}

/**
 * Incrementa curtidas de um momento de forma imutavel.
 *
 * @param {Array<object>} moments
 * @param {number} momentId
 * @returns {{ ok: boolean, error?: string, moments: Array<object>, moment?: object }}
 */
export function likeMomentInList(moments = [], momentId) {
    let updatedMoment = null;
    const nextMoments = moments.map((moment) => {
        if (moment.id !== momentId) return moment;
        updatedMoment = {
            ...moment,
            likes: (Number(moment.likes) || 0) + 1
        };
        return updatedMoment;
    });

    if (!updatedMoment) {
        return { ok: false, error: 'Momento não encontrado.', moments };
    }

    return {
        ok: true,
        moment: updatedMoment,
        moments: nextMoments
    };
}

/**
 * Adiciona comentario valido a um momento de forma imutavel.
 *
 * @param {Array<object>} moments
 * @param {number} momentId
 * @param {unknown} rawComment
 * @returns {{ ok: boolean, error?: string, moments: Array<object>, moment?: object }}
 */
export function commentOnMomentInList(moments = [], momentId, rawComment) {
    const cleanComment = normalizeSafeText(rawComment, MAX_COMMENT_LENGTH);
    if (!cleanComment) {
        return { ok: false, error: 'Escreva um comentário antes de enviar.', moments };
    }

    let updatedMoment = null;
    const nextMoments = moments.map((moment) => {
        if (moment.id !== momentId) return moment;
        updatedMoment = {
            ...moment,
            comments: [...(moment.comments || []), cleanComment]
        };
        return updatedMoment;
    });

    if (!updatedMoment) {
        return { ok: false, error: 'Momento não encontrado.', moments };
    }

    return {
        ok: true,
        moment: updatedMoment,
        moments: nextMoments
    };
}

/**
 * Reducer puro para a fatia de momentos da aplicacao.
 *
 * @param {Array<object>} state
 * @param {{ type: string, [key: string]: any }} action
 * @returns {Array<object>}
 */
export function momentsReducer(state = [], action = {}) {
    switch (action.type) {
        case 'moments/set':
        case 'moments/sync':
            return sanitizeMomentsList(action.moments);
        case 'moments/add': {
            const res = addMomentRecord(state, {
                id: action.id,
                imageUrl: action.imageUrl,
                caption: action.caption
            });
            return res.ok ? res.moments : state;
        }
        case 'moments/like': {
            const res = likeMomentInList(state, action.momentId);
            return res.ok ? res.moments : state;
        }
        case 'moments/comment': {
            const res = commentOnMomentInList(state, action.momentId, action.commentText);
            return res.ok ? res.moments : state;
        }
        default:
            return state;
    }
}
