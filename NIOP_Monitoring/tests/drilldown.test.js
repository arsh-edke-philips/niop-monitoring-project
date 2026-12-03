const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
    constructor(tagName = '') {
        this.tagName = tagName.toUpperCase();
        this.dataset = {};
        this.children = [];
        this.listeners = {};
        this._textContent = '';
        this.value = '';
        this.disabled = false;
        this.className = '';
        this.style = {};
    }

    get textContent() { return this._textContent; }
    set textContent(value) { this._textContent = value; this.children = []; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    getAttribute(name) {
        const key = name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
        return this.dataset[key];
    }
    dispatch(name) { if (this.listeners[name]) this.listeners[name](); }
    click() { this.clicked = true; this.dispatch('click'); }
    append(...children) { this.children.push(...children); }
    appendChild(child) { this.children.push(child); }
    replaceChildren(...children) { this._textContent = ''; this.children = children; }
    querySelector(selector) {
        return selector === '.record-row' ? this.children.find(x => x.className === 'record-row') || null : null;
    }
}

function setup(fetchResponse, search = '', chatPage = false) {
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
    const modalElements = {};
    const shown = [];
    const document = {
        addEventListener: (name, callback) => { if (name === 'DOMContentLoaded') ready.push(callback); },
        getElementById: id => chatPage ? (modalElements[id] ||= new Element()) : null,
        querySelector: selector => chatPage && selector === '[data-lineage-url]'
            ? { dataset: { lineageUrl: '/Home/Lineage' } } : null,
        querySelectorAll: selector => !chatPage && selector === '.lineage-column[data-kind]' ? [column] : [],
        createElement: tag => new Element(tag)
    };
    const window = {};
    const context = {
        document, window, location: { search }, URLSearchParams, AbortController,
        setTimeout, clearTimeout,
        console: { error() {} },
        bootstrap: { Modal: { getOrCreateInstance: modal => ({
            show(button) {
                modal.listeners['show.bs.modal']({ relatedTarget: button });
                shown.push(modal);
            }
        }) } },
        fetch: async (url, options) => {
            const params = new URL(url, 'http://localhost').searchParams;
            calls.push(params);
            return fetchResponse(params, options);
        }
    };
    const script = fs.readFileSync(path.join(__dirname, '..', 'wwwroot', 'js', 'drilldown.js'), 'utf8');
    vm.runInNewContext(script, context);
    ready.forEach(callback => callback());
    return { elements, window, calls, modalElements, shown };
}

async function waitFor(predicate) {
    for (let i = 0; i < 100; i++) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail('Timed out waiting for the list');
}

const item = { serialNumber: 'sample-1', deviceType: 'Monitor', partNumber: 'A' };

test('lists load on demand and navigate pages', async () => {
    const ui = setup(params => ({
        ok: true,
        json: async () => params.get('page') === '1'
            ? { items: [item], hasMore: true }
            : { items: [{ ...item, serialNumber: 'sample-2' }], hasMore: false }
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
    assert.equal(JSON.parse(row.dataset.deviceData).serialNumber, 'sample-1');
    assert.equal(row.children[0].textContent, 'sample-1');
    assert.equal(row.children[1].textContent, 'Monitor, A');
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

for (const [kind, modal, header, record] of [
    ['device', 'deviceTreeModal', 'deviceHeader', { serialNumber: 'sample-1' }],
    ['order', 'orderTreeModal', 'orderHeader', { orderNumber: 'sample-1' }],
    ['enrollment', 'enrollmentTreeModal', 'enrollmentHeader', { enrollmentNumber: 'sample-1' }],
    ['report', 'reportTreeModal', 'reportHeader', { reportNumber: 'sample-1' }],
    ['prebuilt_kit', 'pbkTreeModal', 'pbkHeader', { pbkSerialNumber: 'sample-1' }],
    ['transfer', 'transferTreeModal', 'transferHeader', { transferNumber: 'sample-1' }]
]) {
    test(`chat requests and populates the ${kind} modal`, async () => {
        const ui = setup(() => ({ ok: true, json: async () => ({ items: [record], hasMore: false }) }), '', true);
        const button = new Element();
        assert.equal(ui.calls.length, 0);
        assert.equal(await ui.window.lineageModal.open(kind, ' sample-1 ', button), true);
        assert.equal(ui.calls[0].get('kind'), kind);
        assert.equal(ui.calls[0].get('search'), 'sample-1');
        assert.equal(ui.calls[0].get('page'), '1');
        assert.equal(ui.calls[0].get('exact'), 'true');
        assert.deepEqual(ui.shown, [ui.modalElements[modal]]);
        assert.match(ui.modalElements[header].textContent, /sample-1/);
    });
}

test('chat does not open a modal when no lineage record matches', async () => {
    const ui = setup(() => ({ ok: true, json: async () => ({ items: [], hasMore: false }) }), '', true);
    assert.equal(await ui.window.lineageModal.open('device', 'missing', new Element()), false);
    assert.equal(ui.shown.length, 0);
});

test('chat lineage request errors propagate without opening a modal', async () => {
    const ui = setup(() => ({ ok: false, status: 500 }), '', true);
    await assert.rejects(ui.window.lineageModal.open('device', 'sample-1', new Element()), /Request failed \(500\)/);
    assert.equal(ui.shown.length, 0);
});

for (const [kind, record, expected] of [
    ['device', { serialNumber: 'D1', partNumber: 'P1', bundleId: 'B1', orderNumber: 42, orderNumbers: ['42', '43'], orderCount: 2, pbkSerialNumber: 9, transferNumber: 8 },
        { 'dev-id': 'D1', 'dev-part': 'P1', 'dev-bundle': 'B1', 'dev-order': 42, 'dev-orders': ['42', '43'], 'dev-orderCount': 2, 'dev-pbk': 9, 'dev-transfer': 8 }],
    ['order', { orderNumber: 42, kits: ['Kit A, Large', 'Kit "B"\\C\nD', '  spaced  '], pbkSerialNumbers: ['9', '10'], pbkCount: 2, bundleIds: ['B1'], bundleCount: 1, deviceSerials: ['D1', 'D2'], deviceCount: 2, enrollmentNumber: 5 },
        { 'ord-kit': ['Kit A, Large', 'Kit "B"\\C\nD', '  spaced  '], 'ord-prebuilt': ['9', '10'], 'ord-pbkCount': 2, 'ord-bundle': ['B1'], 'ord-bundleCount': 1, 'ord-device': ['D1', 'D2'], 'ord-deviceCount': 2, 'ord-enrollment': 5 }],
    ['enrollment', { enrollmentNumber: 5, attachmentIds: ['A1', 'A2'], attachmentCount: 2, reportNumbers: ['6', '7'], reportTypes: ['Final', 'Draft'], reportCount: 2, orderNumbers: ['42'], orderCount: 1 },
        { 'enr-attachmentId': ['A1', 'A2'], 'enr-attachmentCount': 2, 'enr-reportNumber': ['6', '7'], 'enr-reportType': ['Final', 'Draft'], 'enr-reportCount': 2, 'enr-orderNumber': ['42'], 'enr-orderCount': 1 }],
    ['report', { reportNumber: 6, createdDate: '2026-01-01', attachmentId: 'A1', objectType: 'Report', enrollmentNumber: 5, enrollmentStatus: 'Open', deviceType: 'Monitor', facility: 'Facility A' },
        { 'rep-created': '2026-01-01', 'rep-attachmentId': 'A1', 'rep-objectType': 'Report', 'rep-enrollmentNumber': 5, 'rep-enrollmentStatus': 'Open', 'rep-enrollmentDeviceType': 'Monitor', 'rep-enrollmentFacility': 'Facility A' }],
    ['prebuilt_kit', { pbkSerialNumber: 9, partNumbers: ['P1', 'P2'], partCount: 2, deviceSerials: ['D1'], deviceCount: 1, orderNumber: 42, orderStatus: 'Open', orderType: 'Delivery' },
        { 'pbk-partNumber': ['P1', 'P2'], 'pbk-partCount': 2, 'pbk-devices': ['D1'], 'pbk-deviceCount': 1, 'pbk-orderNumber': 42, 'pbk-orderStatus': 'Open', 'pbk-orderType': 'Delivery' }],
    ['transfer', { transferNumber: 8, deviceSerials: ['D1', 'D2'], deviceCount: 2, deviceTypes: ['Monitor', 'Sensor'] },
        { 'trn-devices': ['D1', 'D2'], 'trn-deviceCount': 2, 'trn-deviceTypes': ['Monitor', 'Sensor'] }]
]) {
    test(`${kind} modal displays query fields`, async () => {
        const ui = setup(() => ({ ok: true, json: async () => ({ items: [record], hasMore: false }) }), '', true);
        await ui.window.lineageModal.open(kind, '1', new Element());
        for (const [id, value] of Object.entries(expected)) {
            const element = ui.modalElements[id];
            if (Array.isArray(value)) {
                assert.equal(element.children.length, 1, id);
                assert.equal(element.children[0].tagName, 'UL', id);
                assert.ok(element.children[0].children.every(child => child.tagName === 'LI'), id);
                assert.deepEqual(element.children[0].children.map(child => child.textContent), value, id);
            } else {
                assert.equal(element.textContent, value, id);
            }
        }
    });
}

test('empty aggregated fields show placeholders and zero counts', async () => {
    const ui = setup(() => ({ ok: true, json: async () => ({
        items: [{ transferNumber: 8, deviceSerials: [], deviceCount: 0, deviceTypes: [] }], hasMore: false
    }) }), '', true);
    await ui.window.lineageModal.open('transfer', 8, new Element());
    assert.equal(ui.modalElements['trn-devices'].textContent, '—');
    assert.equal(ui.modalElements['trn-deviceCount'].textContent, 0);
    assert.equal(ui.modalElements['trn-deviceTypes'].textContent, '—');
});

test('opening another record replaces lists and preserves literal text', async () => {
    let record = { transferNumber: 8, deviceSerials: ['<device>', 'D2'], deviceTypes: ['Monitor'] };
    const ui = setup(() => ({ ok: true, json: async () => ({ items: [record], hasMore: false }) }), '', true);
    await ui.window.lineageModal.open('transfer', 8, new Element());
    assert.deepEqual(ui.modalElements['trn-devices'].children[0].children.map(x => x.textContent), ['<device>', 'D2']);
    record = { transferNumber: 9, deviceSerials: [], deviceTypes: ['Sensor'] };
    await ui.window.lineageModal.open('transfer', 9, new Element());
    assert.equal(ui.modalElements['trn-devices'].textContent, '—');
    assert.equal(ui.modalElements['trn-devices'].children.length, 0);
    assert.deepEqual(ui.modalElements['trn-deviceTypes'].children[0].children.map(x => x.textContent), ['Sensor']);
});

test('all modal fields referenced by the script exist in the shared markup', () => {
    const script = fs.readFileSync(path.join(__dirname, '..', 'wwwroot', 'js', 'drilldown.js'), 'utf8');
    const markup = fs.readFileSync(path.join(__dirname, '..', 'Views', 'Shared', '_LineageModals.cshtml'), 'utf8');
    for (const match of script.matchAll(/getElementById\('([^']+)'\)/g)) {
        assert.ok(markup.includes(`id="${match[1]}"`), `Missing modal element ${match[1]}`);
    }
});
