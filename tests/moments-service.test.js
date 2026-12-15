import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MomentsService } from '../src/js/moments/moments-service.js';

function createMemoryStorage() {
    const store = new Map();
    return {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: (key) => store.delete(key)
    };
}

describe('MomentsService', () => {
    it('semeia momentos locais em WebP quando storage esta vazio', () => {
        const storage = createMemoryStorage();
        const service = new MomentsService({ storage });
        const moments = service.getMoments();

        assert.ok(moments.length >= 3);
        for (const moment of moments) {
            assert.ok(moment.imageUrl.startsWith('./assets/img/momentos/'));
            assert.ok(moment.imageUrl.endsWith('.webp'));
            assert.equal(typeof moment.caption, 'string');
            assert.ok(moment.caption.trim().length > 0);
        }
    });

    it('adiciona momentos, curtidas e comentarios com persistencia', () => {
        const storage = createMemoryStorage();
        const service = new MomentsService({ storage });
        const initialCount = service.getMoments().length;

        assert.equal(service.addMoment('', 'Sem imagem'), null);

        const created = service.addMoment('./assets/img/momentos/momento-1.webp', '  Novo registro  ');
        assert.ok(created);
        assert.equal(created.caption, 'Novo registro');
        assert.equal(service.getMoments().length, initialCount + 1);

        service.addLike(created.id);
        assert.equal(created.likes, 1);

        assert.equal(service.addComment(created.id, '   '), null);
        service.addComment(created.id, '  Excelente registro! ');
        assert.deepEqual(created.comments, ['Excelente registro!']);

        const reloaded = new MomentsService({ storage });
        assert.equal(reloaded.getMoments().length, initialCount + 1);
    });

    it('restaura os dados iniciais ao chamar reset()', () => {
        const storage = createMemoryStorage();
        const service = new MomentsService({ storage });
        const initialCount = service.getMoments().length;

        service.addMoment('./assets/img/momentos/momento-2.webp', 'Temporario');
        assert.equal(service.getMoments().length, initialCount + 1);

        service.reset();
        assert.equal(service.getMoments().length, initialCount);
    });
});
