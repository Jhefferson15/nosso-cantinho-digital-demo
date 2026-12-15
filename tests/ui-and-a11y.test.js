import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildConfirmDialogConfig, normalizeToastOptions } from '../src/js/core/ui-feedback-logic.js';
import {
    getNextFocusTrapIndex,
    getNextTabIndex,
    resolveLightboxKeyAction
} from '../src/js/core/a11y-logic.js';

describe('ui-feedback-logic', () => {
    it('normaliza opcoes de toast e atribui role/aria-live adequados', () => {
        assert.equal(normalizeToastOptions('').valid, false);
        assert.equal(normalizeToastOptions('   ').valid, false);
        assert.equal(normalizeToastOptions(null).valid, false);

        const info = normalizeToastOptions('  Registro salvo  ');
        assert.equal(info.valid, true);
        assert.deepEqual(info.config, {
            message: 'Registro salvo',
            type: 'info',
            durationMs: 4000,
            role: 'status',
            ariaLive: 'polite'
        });

        const err = normalizeToastOptions('Falha de validacao', { type: 'error', durationMs: 500 });
        assert.equal(err.valid, true);
        assert.equal(err.config.role, 'alert');
        assert.equal(err.config.ariaLive, 'assertive');
        assert.equal(err.config.durationMs, 1500);

        const errDefault = normalizeToastOptions('Erro critico', 'error');
        assert.equal(errDefault.config.durationMs, 7000);

        const warnDefault = normalizeToastOptions('Atencao', { type: 'warning' });
        assert.equal(warnDefault.config.durationMs, 7000);

        const unknownType = normalizeToastOptions('Aviso', { type: 'custom', durationMs: 99999 });
        assert.equal(unknownType.config.type, 'info');
        assert.equal(unknownType.config.durationMs, 15000);
    });

    it('monta configuracao de dialogo de confirmacao com defaults seguros', () => {
        assert.equal(buildConfirmDialogConfig('').valid, false);
        assert.equal(buildConfirmDialogConfig({ message: '   ' }).valid, false);

        const simple = buildConfirmDialogConfig('Deseja continuar?');
        assert.equal(simple.valid, true);
        assert.deepEqual(simple.config, {
            title: 'Confirmar ação',
            message: 'Deseja continuar?',
            confirmLabel: 'Confirmar',
            cancelLabel: 'Cancelar',
            danger: false,
            role: 'alertdialog'
        });

        const custom = buildConfirmDialogConfig({
            title: 'Excluir plano',
            message: 'Confirma exclusao?',
            confirmLabel: 'Excluir',
            cancelLabel: 'Voltar',
            danger: true
        });
        assert.equal(custom.valid, true);
        assert.equal(custom.config.danger, true);
        assert.equal(custom.config.confirmLabel, 'Excluir');
        assert.equal(custom.config.cancelLabel, 'Voltar');
    });
});

describe('a11y-logic', () => {
    it('calcula navegacao circular em abas horizontais, Home e End', () => {
        assert.equal(getNextTabIndex(0, 'ArrowRight', 4), 1);
        assert.equal(getNextTabIndex(3, 'ArrowRight', 4), 0);
        assert.equal(getNextTabIndex(0, 'ArrowLeft', 4), 3);
        assert.equal(getNextTabIndex(2, 'Home', 4), 0);
        assert.equal(getNextTabIndex(1, 'End', 4), 3);
        assert.equal(getNextTabIndex(1, 'Enter', 4), null);
        assert.equal(getNextTabIndex(0, 'ArrowRight', 0), null);
    });

    it('suporta orientacao vertical e mista em abas', () => {
        assert.equal(getNextTabIndex(0, 'ArrowDown', 3, { orientation: 'horizontal' }), null);
        assert.equal(getNextTabIndex(0, 'ArrowDown', 3, { orientation: 'vertical' }), 1);
        assert.equal(getNextTabIndex(0, 'ArrowUp', 3, { orientation: 'vertical' }), 2);
        assert.equal(getNextTabIndex(1, 'ArrowDown', 3, { orientation: 'both' }), 2);
    });

    it('calcula ciclo de foco (Focus Trap) para Tab e Shift+Tab', () => {
        assert.equal(getNextFocusTrapIndex(0, false, 3), 1);
        assert.equal(getNextFocusTrapIndex(2, false, 3), 0);
        assert.equal(getNextFocusTrapIndex(0, true, 3), 2);
        assert.equal(getNextFocusTrapIndex(2, true, 3), 1);
        assert.equal(getNextFocusTrapIndex(-1, false, 3), 0);
        assert.equal(getNextFocusTrapIndex(-1, true, 3), 2);
        assert.equal(getNextFocusTrapIndex(0, false, 0), -1);
    });

    it('mapeia teclas de acao para o visualizador compartilhado de midia', () => {
        assert.equal(resolveLightboxKeyAction('Escape'), 'close');
        assert.equal(resolveLightboxKeyAction('ArrowLeft'), 'prev');
        assert.equal(resolveLightboxKeyAction('ArrowRight'), 'next');
        assert.equal(resolveLightboxKeyAction('Tab'), null);
    });
});
