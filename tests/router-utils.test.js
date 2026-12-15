import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeHashPath, resolveRoute } from '../src/js/router/route-utils.js';
import { routes } from '../src/js/router/routes.js';

describe('route-utils', () => {
    const routesMap = {
        '#/': { template: './src/pages/home.html', title: 'Início' },
        '#/momentos': { template: './src/pages/momentos.html', title: 'Momentos' },
        '#/planos': { template: './src/pages/plans.html', title: 'Planos' },
        '404': { template: './src/pages/404.html', title: '404' }
    };

    it('normaliza hashes vazios, raiz, barras finais e entradas inseguras', () => {
        assert.equal(normalizeHashPath(''), '#/');
        assert.equal(normalizeHashPath(null), '#/');
        assert.equal(normalizeHashPath('#'), '#/');
        assert.equal(normalizeHashPath('/'), '#/');
        assert.equal(normalizeHashPath('#/'), '#/');
        assert.equal(normalizeHashPath('#/momentos/'), '#/momentos');
        assert.equal(normalizeHashPath('#/planos?filtro=ativos'), '#/planos');
        assert.equal(normalizeHashPath('momentos'), '#/momentos');
        assert.equal(normalizeHashPath('#momentos'), '#/momentos');
        assert.equal(normalizeHashPath('  #/planos/?x=1  '), '#/planos');
        assert.equal(normalizeHashPath('javascript:alert(1)'), '#/');
        assert.equal(normalizeHashPath('vbscript:msgbox(1)'), '#/');
        assert.equal(normalizeHashPath('//evil.example/path'), '#/');
        assert.equal(normalizeHashPath('\\evil'), '#/');
        assert.equal(normalizeHashPath('#/ok\u0000bad'), '#/');
    });

    it('resolve rotas validas e retorna 404 para desconhecidas', () => {
        const home = resolveRoute('', routesMap);
        assert.equal(home.path, '#/');
        assert.equal(home.isNotFound, false);
        assert.equal(home.route.title, 'Início');

        const planos = resolveRoute('#/planos/', routesMap);
        assert.equal(planos.path, '#/planos');
        assert.equal(planos.isNotFound, false);

        const missing = resolveRoute('#/desconhecida', routesMap);
        assert.equal(missing.isNotFound, true);
        assert.equal(missing.route.title, '404');

        const noRoutesMap = resolveRoute('#/planos', null);
        assert.equal(noRoutesMap.isNotFound, true);
        assert.equal(noRoutesMap.route, null);
    });

    it('mantem tabela routes com shortTitle e alias #/integracoes coerente', () => {
        const integracoes = resolveRoute('#/integracoes', routes);
        const integrations = resolveRoute('#/integrations', routes);
        assert.equal(integracoes.isNotFound, false);
        assert.equal(integrations.isNotFound, false);
        assert.equal(integracoes.route.template, integrations.route.template);
        assert.equal(routes['#/'].shortTitle, 'Início');
        assert.equal(routes['#/planos'].shortTitle, 'Planos');
        assert.equal(routes['#/journal'].shortTitle, 'Diário');
    });
});
