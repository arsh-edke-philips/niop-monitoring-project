const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
    constructor() {
        this.dataset = {};
        this.children = [];
        this.listeners = {};
        this.textContent = '';
        this.value = '';
        this.disabled = false;
        this.className = '';
    }

    addEventListener(name, callback) { this.listeners[name] = callback; }
    dispatch(name) { if (this.listeners[name]) this.listeners[name](); }
    click() { this.clicked = true; this.dispatch('click'); }
    append(...children) { this.children.push(...children); }
    appendChild(child) { this.children.push(child); }
    replaceChildren(...children) { this.children = children; }
    querySelector(selector) {
        return selector === '.record-row' ? this.children.find(x => x.className === 'record-row') || null : null;
    }
}

function setup(fetchResponse, search = '') {
    const elements = Object.fromEntries([
        '.lineage-search', '.record-list', '.lineage-status',
        '.lineage-load', '.lineage-previous', '.lineage-next'
    ].map(key => [key, new Element()]));
    const column = {
        dataset: { kind: 'device', url: '/Home/Lineage' },
        querySelector: selector => elements[selector]
    };
    const ready = [];
    const calls = [];
    const document = {
        addEventListener: (name, callback) => { if (name === 'DOMContentLoaded') ready.push(callback); },
        getElementById: () => null,
        querySelectorAll: selector => selector === '.lineage-column[data-kind]' ? [column] : [],
        createElement: () => new Element()
    };
    const window = {};
    const context = {
        document, window, location: { search }, URLSearchParams, AbortController,
        setTimeout, clearTimeout,
        console: { error() {} },
        fetch: async (url, options) => {
            const params = new URL(url, 'http://localhost').searchParams;
            calls.push(params);
            return fetchResponse(params, options);
        }
    };
    const script = fs.readFileSync(path.join(__dirname, '..', 'wwwroot', 'js', 'drilldown.js'), 'utf8');
    vm.runInNewContext(script, context);
    ready.forEach(callback => callback());
    return { elements, window, calls };
}

async function waitFor(predicate) {
    for (let i = 0; i < 100; i++) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail('Timed out waiting for the list');
}

const item = { device: 'sample-1', deviceType: 'Monitor', part: 'A' };

test('lists load on demand and navigate pages', async () => {
    const ui = setup(params => ({
        ok: true,
        json: async () => params.get('page') === '1'
            ? { items: [item], hasMore: true }
            : { items: [{ ...item, device: 'sample-2' }], hasMore: false }
    }));
    assert.equal(ui.calls.length, 0);
    ui.elements['.lineage-load'].click();
    await waitFor(() => ui.elements['.lineage-status'].textContent === 'Page 1');
    assert.equal(ui.calls[0].get('search'), '');
    assert.equal(ui.elements['.lineage-next'].disabled, false);
    ui.elements['.lineage-next'].click();
    await waitFor(() => ui.elements['.lineage-status'].textContent === 'Page 2');
    assert.equal(ui.calls[1].get('page'), '2');
    assert.equal(ui.elements['.lineage-previous'].disabled, false);
    assert.equal(ui.elements['.lineage-next'].disabled, true);
});

test('chat lineage lookup requests an exact identifier and opens its modal', async () => {
    const ui = setup(() => ({ ok: true, json: async () => ({ items: [item], hasMore: false }) }));
    assert.equal(await ui.window.dashboardLineage.open('device', 'sample-1'), true);
    assert.equal(ui.calls[0].get('search'), 'sample-1');
    assert.equal(ui.calls[0].get('exact'), 'true');
    const row = ui.elements['.record-list'].children[0];
    assert.equal(row.dataset.bsTarget, '#deviceTreeModal');
    assert.equal(JSON.parse(row.dataset.deviceData).device, 'sample-1');
    assert.equal(row.clicked, true);
});

test('dashboard opens a linked chat lineage record', async () => {
    const ui = setup(() => ({ ok: true, json: async () => ({ items: [item], hasMore: false }) }),
        '?lineage=device&id=sample-1');
    await waitFor(() => ui.elements['.record-list'].children[0]?.clicked);
    assert.equal(ui.calls[0].get('search'), 'sample-1');
    assert.equal(ui.calls[0].get('exact'), 'true');
});

test('typing a search requests matching records from the server', async () => {
    const ui = setup(() => ({ ok: true, json: async () => ({ items: [item], hasMore: false }) }));
    ui.elements['.lineage-search'].value = 'monitor';
    ui.elements['.lineage-search'].dispatch('input');
    await waitFor(() => ui.elements['.lineage-status'].textContent === 'Page 1');
    assert.equal(ui.calls[0].get('search'), 'monitor');
    assert.equal(ui.calls[0].get('exact'), 'false');
});

test('request failures display an error and allow a retry', async () => {
    let attempts = 0;
    const ui = setup(() => {
        attempts++;
        return attempts === 1
            ? { ok: false, status: 500 }
            : { ok: true, json: async () => ({ items: [], hasMore: false }) };
    });
    ui.elements['.lineage-load'].click();
    await waitFor(() => ui.elements['.lineage-status'].textContent.startsWith('Could not load'));
    ui.elements['.lineage-load'].click();
    await waitFor(() => ui.elements['.lineage-status'].textContent === 'No matching records.');
});
