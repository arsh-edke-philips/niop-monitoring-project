const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
    constructor(tag = 'div') {
        this.tag = tag;
        this.children = [];
        this.listeners = {};
        this.dataset = {};
        this.value = '';
        this.textContent = '';
        this.disabled = false;
        this.attributes = {};
    }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    append(...children) { children.forEach(child => this.appendChild(child)); }
    appendChild(child) { child.parent = this; this.children.push(child); return child; }
    replaceChildren(...children) { this.children = []; this.append(...children); }
    after(child) {
        child.parent = this.parent;
        this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, child);
    }
    remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }
    setAttribute(name, value) { this.attributes[name] = value; }
    querySelector(selector) {
        if (selector === "input[name='__RequestVerificationToken']") return { value: 'token' };
        if (selector === '.chat-welcome') return this.children.find(child => child.className === 'chat-welcome');
        return null;
    }
    createTHead() { return this.appendChild(new Element('thead')); }
    createTBody() { return this.appendChild(new Element('tbody')); }
    insertRow() { return this.appendChild(new Element('tr')); }
    insertCell() { return this.appendChild(new Element('td')); }
    focus() {}
}

function setup(events, resetOk = true, openLineage = async () => true) {
    const elements = Object.fromEntries(['chat-messages', 'chat-form', 'chat-input', 'chat-send', 'chat-new']
        .map(id => [id, new Element()]));
    const opened = [];
    const lineageCalls = [];
    const document = {
        getElementById: id => elements[id],
        createElement: tag => new Element(tag)
    };
    const context = {
        document, window: {
            open: (...args) => opened.push(args),
            lineageModal: { open: (entity, value, button) => {
                lineageCalls.push({ entity, value, button });
                return openLineage(entity, value, button);
            } }
        },
        URLSearchParams, TextDecoder, console: { error() {} },
        fetch: async url => url === '/chat/new' ? { ok: resetOk, status: 500 } : {
            ok: true,
            body: { getReader() {
                let done = false;
                return { read: async () => {
                    if (done) return { done: true };
                    done = true;
                    return { done: false, value: new TextEncoder().encode(events) };
                } };
            } }
        }
    };
    const script = fs.readFileSync(path.join(__dirname, '..', 'wwwroot', 'js', 'chat.js'), 'utf8');
    vm.runInNewContext(script, context);
    return { elements, opened, lineageCalls };
}

test('streamed results stay collapsed while lineage is selectable', async () => {
    const event = 'event: table\ndata: ' + JSON.stringify({
        entity: 'device', rows: [
            { SerialNumber: 'first', Status: 'Ready' },
            { SerialNumber: 'second & third', Status: 'Pending' }
        ], truncated: true
    }) + '\n\nevent: delta\ndata: {"text":"Two devices found."}\n\n';
    const { elements, opened, lineageCalls } = setup(event);
    elements['chat-input'].value = 'Find devices';
    await elements['chat-form'].listeners.submit({ preventDefault() {} });
    const result = elements['chat-messages'].children[2].children[0];
    const [controls, details, note] = result.children;
    assert.equal(details.tag, 'details');
    assert.equal(details.open, undefined);
    assert.equal(details.children[1].children[1].children.length, 2);
    assert.match(note.textContent, /More exist/);
    controls.children[0].value = 'second & third';
    await controls.children[1].listeners.click();
    assert.equal(lineageCalls[0].entity, 'device');
    assert.equal(lineageCalls[0].value, 'second & third');
    assert.equal(lineageCalls[0].button, controls.children[1]);
    assert.equal(opened.length, 0);
});

test('failed new chat preserves the conversation and reports an error', async () => {
    const { elements } = setup('', false);
    elements['chat-messages'].appendChild(new Element());
    await elements['chat-new'].listeners.click();
    assert.equal(elements['chat-messages'].children.length, 2);
    assert.match(elements['chat-messages'].children[1].textContent, /Could not start/);
    assert.equal(elements['chat-send'].disabled, false);
});

test('a single record opens local lineage and results without an identifier stay accessible', async () => {
    const event = [
        { entity: 'order', rows: [{ OrderNumber: 'order-1' }] },
        { entity: 'order', rows: [{ Status: 'Pending' }] }
    ].map(result => 'event: table\ndata: ' + JSON.stringify(result) + '\n\n').join('');
    const { elements, opened, lineageCalls } = setup(event);
    elements['chat-input'].value = 'Find orders';
    await elements['chat-form'].listeners.submit({ preventDefault() {} });
    const results = elements['chat-messages'].children[2].children;
    await results[0].children[0].children[0].listeners.click();
    assert.equal(lineageCalls[0].entity, 'order');
    assert.equal(lineageCalls[0].value, 'order-1');
    assert.equal(opened.length, 0);
    assert.equal(results[1].children[0].tag, 'details');
});

test('lineage loading prevents duplicate requests and re-enables the button', async () => {
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    const event = 'event: table\ndata: {"entity":"device","rows":[{"SerialNumber":"sample-1"}]}\n\n';
    const { elements, lineageCalls } = setup(event, true, () => pending);
    elements['chat-input'].value = 'Find device';
    await elements['chat-form'].listeners.submit({ preventDefault() {} });
    const controls = elements['chat-messages'].children[2].children[0].children[0];
    const [button, status] = controls.children;
    const loading = button.listeners.click();
    assert.equal(button.disabled, true);
    assert.match(status.textContent, /Loading/);
    await button.listeners.click();
    assert.equal(lineageCalls.length, 1);
    finish(true);
    await loading;
    assert.equal(button.disabled, false);
    assert.equal(status.textContent, '');
});

for (const [outcome, openLineage, message] of [
    ['missing', async () => false, /No matching lineage record/],
    ['failed', async () => { throw new Error('Request failed (500)'); }, /Could not load lineage/]
]) {
    test(`${outcome} lineage reports an error without navigating`, async () => {
        const event = 'event: table\ndata: {"entity":"device","rows":[{"SerialNumber":"sample-1"}]}\n\n';
        const { elements, opened } = setup(event, true, openLineage);
        elements['chat-input'].value = 'Find device';
        await elements['chat-form'].listeners.submit({ preventDefault() {} });
        const [button, status] = elements['chat-messages'].children[2].children[0].children[0].children;
        await button.listeners.click();
        assert.match(status.textContent, message);
        assert.equal(button.disabled, false);
        assert.equal(opened.length, 0);
    });
}
