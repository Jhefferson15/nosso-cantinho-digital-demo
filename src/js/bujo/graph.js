import { renderRichEmptyState } from '../components/ui-shared.js';
import {
    buildFinanceSeries,
    buildMonthlyIncomeExpenseSeries,
    formatCurrencyBRL,
    getMonthKey,
    summarizeMonthlyHabits
} from '../core/bujo-logic.js';
import { clearElement, createElement, renderEmptyState } from '../core/dom-helpers.js';
import { createEventScope } from '../core/lifecycle.js';
import { bujoService } from '../services/bujo-service.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgNode(doc, tag, attrs = {}) {
    const node = doc.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
        node.setAttribute(key, String(value));
    }
    return node;
}

function formatCompactAxisBRL(value) {
    if (!Number.isFinite(value) || value <= 0) return 'R$ 0';
    if (value >= 1000) {
        const thousands = value / 1000;
        const formatted = Number.isInteger(thousands)
            ? String(thousands)
            : thousands.toFixed(1).replace('.', ',');
        return `R$ ${formatted} mil`;
    }
    return `R$ ${Math.round(value)}`;
}

function computeNiceAxisMax(maxVal) {
    if (!Number.isFinite(maxVal) || maxVal <= 0) return 1000;
    const step = maxVal >= 4000 ? 2000 : maxVal >= 1000 ? 1000 : 200;
    return Math.ceil(maxVal / step) * step;
}

function buildTopRoundedBarPath(x, y, width, height, radius = 4) {
    const r = Math.min(radius, width / 2, height);
    if (height <= 0) {
        return `M ${x} ${y} H ${x + width} V ${y} H ${x} Z`;
    }
    return [
        `M ${x.toFixed(1)} ${(y + height).toFixed(1)}`,
        `V ${(y + r).toFixed(1)}`,
        `Q ${x.toFixed(1)} ${y.toFixed(1)} ${(x + r).toFixed(1)} ${y.toFixed(1)}`,
        `H ${(x + width - r).toFixed(1)}`,
        `Q ${(x + width).toFixed(1)} ${y.toFixed(1)} ${(x + width).toFixed(1)} ${(y + r).toFixed(1)}`,
        `V ${(y + height).toFixed(1)}`,
        'Z'
    ].join(' ');
}

/**
 * Renderiza lista de barras acessivel em HTML puro (usada para habitos e fallback sem SVG).
 *
 * @param {Element} containerEl
 * @param {Array<{ label: string, value: number }>} items
 * @param {(val: number) => string} formatVal
 */
export function renderFallbackBarList(containerEl, items, formatVal) {
    clearElement(containerEl);
    const maxVal = Math.max(...items.map((item) => Math.abs(item.value)), 1);

    const list = createElement('div', { className: 'fallback-bar-list' });

    items.forEach((item) => {
        const clamped = item.value === 0 ? 0 : Math.max(4, Math.round((Math.abs(item.value) / maxVal) * 100));
        const fill = createElement('div', {
            className: `fallback-bar-fill ${item.value >= 0 ? 'fallback-bar-fill--positive' : 'fallback-bar-fill--negative'}`
        });
        fill.style.width = `${clamped}%`;

        const row = createElement('div', {
            className: 'fallback-bar-row',
            children: [
                createElement('span', {
                    className: 'fallback-bar-label',
                    text: item.label
                }),
                createElement('div', {
                    className: 'fallback-bar-track',
                    children: [fill]
                }),
                createElement('span', {
                    className: 'fallback-bar-value tabular-nums',
                    text: formatVal(item.value)
                })
            ]
        });

        list.appendChild(row);
    });

    containerEl.appendChild(list);
}

/**
 * Gera grafico de linha local em SVG puro para o balanco financeiro mensal.
 *
 * @param {Document} doc
 * @param {string[]} labels
 * @param {number[]} values
 * @returns {SVGElement|null}
 */
export function buildFinanceLineChartSvg(doc, labels, values) {
    if (!doc || typeof doc.createElementNS !== 'function' || !Array.isArray(values) || values.length === 0) {
        return null;
    }

    const width = 560;
    const height = 210;
    const padLeft = 36;
    const padRight = 24;
    const padTop = 22;
    const padBottom = 34;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const minVal = Math.min(...values, 0);
    const maxVal = Math.max(...values, 0);
    const span = maxVal - minVal || 1;

    const mapY = (val) => padTop + ((maxVal - val) / span) * plotH;
    const stepX = values.length > 1 ? plotW / (values.length - 1) : 0;
    const mapX = (idx) => (values.length > 1 ? padLeft + idx * stepX : padLeft + plotW / 2);

    const svg = createSvgNode(doc, 'svg', {
        class: 'local-chart-svg',
        viewBox: `0 0 ${width} ${height}`,
        role: 'img',
        'aria-label': 'Gráfico do balanço financeiro dos últimos 6 meses'
    });

    for (let g = 0; g <= 3; g += 1) {
        const y = padTop + (plotH / 3) * g;
        svg.appendChild(
            createSvgNode(doc, 'line', {
                class: 'local-chart-grid',
                x1: padLeft,
                y1: y.toFixed(1),
                x2: width - padRight,
                y2: y.toFixed(1)
            })
        );
    }

    const zeroY = mapY(0);
    svg.appendChild(
        createSvgNode(doc, 'line', {
            class: 'local-chart-axis',
            x1: padLeft,
            y1: zeroY.toFixed(1),
            x2: width - padRight,
            y2: zeroY.toFixed(1)
        })
    );

    const points = values.map((val, idx) => ({
        x: mapX(idx),
        y: mapY(val),
        val,
        label: labels[idx] || ''
    }));

    const lineCoords = points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    svg.appendChild(
        createSvgNode(doc, 'polyline', {
            class: 'local-chart-line',
            fill: 'none',
            points: lineCoords
        })
    );

    points.forEach((pt) => {
        svg.appendChild(
            createSvgNode(doc, 'circle', {
                class: pt.val >= 0 ? 'local-chart-point local-chart-point--positive' : 'local-chart-point local-chart-point--negative',
                cx: pt.x.toFixed(1),
                cy: pt.y.toFixed(1),
                r: '4.5'
            })
        );

        const labelNode = createSvgNode(doc, 'text', {
            class: 'local-chart-label',
            x: pt.x.toFixed(1),
            y: height - 10,
            'text-anchor': 'middle'
        });
        labelNode.textContent = pt.label;
        svg.appendChild(labelNode);
    });

    return svg;
}

/**
 * Gera grafico de barras agrupadas verticais em SVG puro para receitas e despesas (§5.12).
 *
 * @param {Document} doc
 * @param {{ labels: string[], incomes: number[], expenses: number[] }} series
 * @returns {SVGElement|null}
 */
export function buildFinanceGroupedBarChartSvg(doc, series) {
    if (!doc || typeof doc.createElementNS !== 'function' || !series?.labels?.length) {
        return null;
    }

    const { labels, incomes, expenses } = series;
    const width = 560;
    const height = 224;
    const padLeft = 64;
    const padRight = 16;
    const padTop = 16;
    const padBottom = 34;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const rawMax = Math.max(...incomes, ...expenses, 0);
    const axisMax = computeNiceAxisMax(rawMax);

    const svg = createSvgNode(doc, 'svg', {
        class: 'local-chart-svg',
        viewBox: `0 0 ${width} ${height}`,
        role: 'img',
        'aria-label': 'Gráfico de barras agrupadas de receitas e despesas dos últimos 6 meses'
    });

    // 3 linhas de grade horizontais (topo, meio, base) + rotulos do eixo Y
    for (let step = 0; step <= 2; step += 1) {
        const ratio = step / 2;
        const val = axisMax * (1 - ratio);
        const y = padTop + ratio * plotH;

        svg.appendChild(
            createSvgNode(doc, 'line', {
                class: step === 2 ? 'local-chart-axis' : 'local-chart-grid',
                x1: padLeft,
                y1: y.toFixed(1),
                x2: width - padRight,
                y2: y.toFixed(1)
            })
        );

        const yLabel = createSvgNode(doc, 'text', {
            class: 'local-chart-y-label',
            x: padLeft - 8,
            y: (y + 4).toFixed(1),
            'text-anchor': 'end'
        });
        yLabel.textContent = formatCompactAxisBRL(val);
        svg.appendChild(yLabel);
    }

    const groupW = plotW / labels.length;
    const barW = 16;
    const innerGap = 4;
    const pairW = barW * 2 + innerGap;
    const baseY = padTop + plotH;

    labels.forEach((label, idx) => {
        const incomeVal = Math.max(0, Number(incomes[idx]) || 0);
        const expenseVal = Math.max(0, Number(expenses[idx]) || 0);

        const groupCenter = padLeft + groupW * idx + groupW / 2;
        const startX = groupCenter - pairW / 2;

        const incomeH = incomeVal > 0 ? Math.max(4, (incomeVal / axisMax) * plotH) : 0;
        const incomeY = baseY - incomeH;
        const incomePath = createSvgNode(doc, 'path', {
            class: 'local-chart-bar--income',
            d: buildTopRoundedBarPath(startX, incomeY, barW, incomeH, 4)
        });
        const incomeTitle = createSvgNode(doc, 'title');
        incomeTitle.textContent = `Receitas (${label}): ${formatCurrencyBRL(incomeVal)}`;
        incomePath.appendChild(incomeTitle);
        svg.appendChild(incomePath);

        const expenseH = expenseVal > 0 ? Math.max(4, (expenseVal / axisMax) * plotH) : 0;
        const expenseY = baseY - expenseH;
        const expensePath = createSvgNode(doc, 'path', {
            class: 'local-chart-bar--expense',
            d: buildTopRoundedBarPath(startX + barW + innerGap, expenseY, barW, expenseH, 4)
        });
        const expenseTitle = createSvgNode(doc, 'title');
        expenseTitle.textContent = `Despesas (${label}): ${formatCurrencyBRL(expenseVal)}`;
        expensePath.appendChild(expenseTitle);
        svg.appendChild(expensePath);

        const xLabel = createSvgNode(doc, 'text', {
            class: 'local-chart-label',
            x: groupCenter.toFixed(1),
            y: height - 10,
            'text-anchor': 'middle'
        });
        xLabel.textContent = label;
        svg.appendChild(xLabel);
    });

    return svg;
}

/**
 * Gera grafico de barras verticais local em SVG puro para conclusao de habitos.
 *
 * @param {Document} doc
 * @param {Array<{ name: string, percentage: number }>} summaries
 * @returns {SVGElement|null}
 */
export function buildHabitsBarChartSvg(doc, summaries) {
    if (!doc || typeof doc.createElementNS !== 'function' || !Array.isArray(summaries) || summaries.length === 0) {
        return null;
    }

    const width = 560;
    const height = 210;
    const padLeft = 24;
    const padRight = 24;
    const padTop = 24;
    const padBottom = 38;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const svg = createSvgNode(doc, 'svg', {
        class: 'local-chart-svg',
        viewBox: `0 0 ${width} ${height}`,
        role: 'img',
        'aria-label': 'Gráfico de barras da conclusão de hábitos do mês atual'
    });

    for (let pct = 0; pct <= 100; pct += 50) {
        const y = padTop + ((100 - pct) / 100) * plotH;
        svg.appendChild(
            createSvgNode(doc, 'line', {
                class: pct === 0 ? 'local-chart-axis' : 'local-chart-grid',
                x1: padLeft,
                y1: y.toFixed(1),
                x2: width - padRight,
                y2: y.toFixed(1)
            })
        );
    }

    const slotW = plotW / summaries.length;
    const barW = Math.min(54, Math.max(18, slotW * 0.52));

    summaries.forEach((item, idx) => {
        const safePct = Math.max(0, Math.min(100, Number(item.percentage) || 0));
        const barH = Math.max(3, (safePct / 100) * plotH);
        const cx = padLeft + slotW * idx + slotW / 2;
        const x = cx - barW / 2;
        const y = padTop + plotH - barH;

        svg.appendChild(
            createSvgNode(doc, 'rect', {
                class: 'local-chart-bar',
                x: x.toFixed(1),
                y: y.toFixed(1),
                width: barW.toFixed(1),
                height: barH.toFixed(1),
                rx: '5'
            })
        );

        const pctNode = createSvgNode(doc, 'text', {
            class: 'local-chart-value',
            x: cx.toFixed(1),
            y: Math.max(14, y - 6).toFixed(1),
            'text-anchor': 'middle'
        });
        pctNode.textContent = `${safePct}%`;
        svg.appendChild(pctNode);

        const shortName = item.name.length > 14 ? `${item.name.slice(0, 13)}.` : item.name;
        const labelNode = createSvgNode(doc, 'text', {
            class: 'local-chart-label',
            x: cx.toFixed(1),
            y: height - 12,
            'text-anchor': 'middle'
        });
        labelNode.textContent = shortName;
        svg.appendChild(labelNode);
    });

    return svg;
}

function buildDetailsTable(doc, headers, rows) {
    const theadRow = createElement('tr', {
        children: headers.map((h) => createElement('th', { text: h, attrs: { scope: 'col' } }, doc))
    }, doc);

    const tbodyRows = rows.map((cells) =>
        createElement('tr', {
            children: cells.map((cell, idx) =>
                createElement(idx === 0 ? 'th' : 'td', {
                    className: idx === 0 ? '' : 'tabular-nums',
                    text: cell,
                    attrs: idx === 0 ? { scope: 'row' } : undefined
                }, doc)
            )
        }, doc)
    );

    const table = createElement('table', {
        className: 'chart-data-table',
        children: [
            createElement('thead', { children: [theadRow] }, doc),
            createElement('tbody', { children: tbodyRows }, doc)
        ]
    }, doc);

    return createElement('details', {
        className: 'chart-table-details',
        children: [
            createElement('summary', { className: 'chart-table-summary', text: 'Ver como tabela' }, doc),
            createElement('div', { className: 'chart-table-scroll', children: [table] }, doc)
        ]
    }, doc);
}

export function renderFinanceChart(containerEl, data, { referenceDate = new Date() } = {}) {
    if (!containerEl) return;
    const finances = data?.finances || {};
    const doc = containerEl.ownerDocument || globalThis.document;
    const series = buildMonthlyIncomeExpenseSeries(finances, referenceDate, 6, 'pt-BR');
    const svgChart = buildFinanceGroupedBarChartSvg(doc, series);

    if (!svgChart) {
        const legacy = buildFinanceSeries(finances, referenceDate, 6, 'pt-BR');
        const items = legacy.labels.map((label, idx) => ({ label, value: legacy.balances[idx] }));
        renderFallbackBarList(containerEl, items, (val) => formatCurrencyBRL(val));
        return;
    }

    const legend = createElement('div', {
        className: 'chart-legend',
        children: [
            createElement('span', {
                className: 'chart-legend-item',
                children: [
                    createElement('span', { className: 'chart-legend-swatch chart-legend-swatch--income', attrs: { 'aria-hidden': 'true' } }, doc),
                    createElement('span', { text: 'Receitas' }, doc)
                ]
            }, doc),
            createElement('span', {
                className: 'chart-legend-item',
                children: [
                    createElement('span', { className: 'chart-legend-swatch chart-legend-swatch--expense', attrs: { 'aria-hidden': 'true' } }, doc),
                    createElement('span', { text: 'Despesas' }, doc)
                ]
            }, doc)
        ]
    }, doc);

    const rows = series.labels.map((label, idx) => [
        label,
        formatCurrencyBRL(series.incomes[idx]),
        formatCurrencyBRL(series.expenses[idx]),
        formatCurrencyBRL(series.balances[idx])
    ]);

    const detailsTable = buildDetailsTable(doc, ['Mês', 'Receitas', 'Despesas', 'Saldo'], rows);
    containerEl.replaceChildren(legend, svgChart, detailsTable);
}

export function renderHabitChart(containerEl, data, { referenceDate = new Date(), emptyHint } = {}) {
    if (!containerEl) return;
    const doc = containerEl.ownerDocument || globalThis.document;
    const monthKey = getMonthKey(referenceDate);
    const habits = data?.habits?.[monthKey] || {};
    const summaries = summarizeMonthlyHabits(habits);

    if (summaries.length === 0) {
        if (typeof doc.createElementNS === 'function') {
            renderRichEmptyState(containerEl, {
                iconName: 'check-circle',
                artName: 'empty-habits',
                handPhrase: 'Um hábito pequeno já é um começo.',
                title: 'Nenhum hábito neste mês',
                text: emptyHint || 'Adicione hábitos para acompanhar as taxas de conclusão.',
                doc
            });
        } else {
            renderEmptyState(containerEl, 'p', 'log-entry-placeholder', 'Nenhum hábito para visualizar este mês.');
        }
        return;
    }

    renderFallbackBarList(
        containerEl,
        summaries.map((item) => ({ label: item.name, value: item.percentage })),
        (val) => `${val}%`
    );

    const rows = summaries.map((item) => [
        item.name,
        String(item.completed),
        String(item.total),
        `${item.percentage}%`
    ]);
    const detailsTable = buildDetailsTable(doc, ['Hábito', 'Feitos', 'Dias', 'Conclusão'], rows);
    containerEl.appendChild(detailsTable);
}

export default function initGraphView({ signal } = {}) {
    const scope = createEventScope(signal);

    const renderOfflineNotice = (visible) => {
        const host = document.querySelector('.graph-card') || document.querySelector('.bujo-card');
        if (!host) return;
        let note = host.querySelector('.graph-offline-note');
        if (!visible) {
            if (note) note.hidden = true;
            return;
        }
        if (!note) {
            note = createElement('p', {
                className: 'graph-offline-note',
                text: 'Modo offline ativo: gráficos locais e tabelas permanecem disponíveis sem conexão.',
                attrs: { role: 'status' }
            });
            host.appendChild(note);
        }
        note.hidden = false;
    };

    const syncOfflineNotice = () => {
        renderOfflineNotice(globalThis.navigator?.onLine === false);
    };

    const updateCharts = (data) => {
        if (scope.isAborted()) return;
        renderFinanceChart(document.querySelector('#finance-chart-container'), data);
        renderHabitChart(document.querySelector('#habits-chart-container'), data, {
            emptyHint: 'Adicione hábitos na aba Hábitos para acompanhar as taxas de conclusão.'
        });
    };

    const initialData = bujoService.getState();
    updateCharts(initialData);
    syncOfflineNotice();

    if (typeof globalThis.window?.addEventListener === 'function') {
        scope.on(globalThis.window, 'online', syncOfflineNotice);
        scope.on(globalThis.window, 'offline', syncOfflineNotice);
    }

    bujoService.subscribe((nextBujo) => {
        updateCharts(nextBujo);
        syncOfflineNotice();
    }, { signal: scope.signal });

    return scope.dispose;
}
