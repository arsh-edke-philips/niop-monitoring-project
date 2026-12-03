document.addEventListener('DOMContentLoaded', function () {
    function renderList(element, value) {
        const items = value ?? [];
        if (!Array.isArray(items)) throw new TypeError('Expected a lineage list.');
        element.replaceChildren();
        if (!items.length) {
            element.textContent = '—';
            return;
        }

        const list = document.createElement('ul');
        for (const item of items) {
            const entry = document.createElement('li');
            entry.textContent = item;
            list.appendChild(entry);
        }
        element.appendChild(list);
    }

    // Device modal - populate from data attribute
    const deviceModal = document.getElementById('deviceTreeModal');
    if (deviceModal) {
        deviceModal.addEventListener('show.bs.modal', function (e) {
            const button = e.relatedTarget;
            const deviceData = JSON.parse(button.dataset.deviceData);

            document.getElementById('deviceHeader').textContent = `Device: ${deviceData.serialNumber}`;
            document.getElementById('dev-id').textContent = deviceData.serialNumber || '—';
            document.getElementById('dev-type').textContent = deviceData.deviceType || '—';
            document.getElementById('dev-category').textContent = deviceData.deviceCategory || '—';
            document.getElementById('dev-config').textContent = deviceData.deviceConfig || '—';
            document.getElementById('dev-part').textContent = deviceData.partNumber || '—';
            document.getElementById('dev-location').textContent = deviceData.location || '—';
            document.getElementById('dev-center').textContent = deviceData.center || '—';
            document.getElementById('dev-facility').textContent = deviceData.facility || '—';
            document.getElementById('dev-po').textContent = deviceData.purchaseOrderNumber || '—';
            document.getElementById('dev-bundle').textContent = deviceData.bundleId || '—';
            document.getElementById('dev-order').textContent = deviceData.orderNumber ?? '—';
            renderList(document.getElementById('dev-orders'), deviceData.orderNumbers);
            document.getElementById('dev-orderCount').textContent = deviceData.orderCount ?? '—';
            document.getElementById('dev-pbk').textContent = deviceData.pbkSerialNumber ?? '—';
            document.getElementById('dev-transfer').textContent = deviceData.transferNumber ?? '—';
        });
    }

    // Order modal - populate from data attribute
    const orderModal = document.getElementById('orderTreeModal');
    if (orderModal) {
        orderModal.addEventListener('show.bs.modal', function (e) {
            const button = e.relatedTarget;
            const orderData = JSON.parse(button.dataset.orderData);

            document.getElementById('orderHeader').textContent = `Order: ${orderData.orderNumber}`;
            document.getElementById('ord-id').textContent = orderData.orderNumber || '—';
            document.getElementById('ord-type').textContent = orderData.orderType || '—';
            document.getElementById('ord-status').textContent = orderData.orderStatus || '—';
            document.getElementById('ord-center').textContent = orderData.center || '—';
            document.getElementById('ord-facility').textContent = orderData.facility || '—';
            document.getElementById('ord-user').textContent = orderData.createdUser || '—';
            renderList(document.getElementById('ord-kit'), orderData.kits);
            renderList(document.getElementById('ord-prebuilt'), orderData.pbkSerialNumbers);
            document.getElementById('ord-pbkCount').textContent = orderData.pbkCount ?? '—';
            renderList(document.getElementById('ord-bundle'), orderData.bundleIds);
            document.getElementById('ord-bundleCount').textContent = orderData.bundleCount ?? '—';
            renderList(document.getElementById('ord-device'), orderData.deviceSerials);
            document.getElementById('ord-deviceCount').textContent = orderData.deviceCount ?? '—';
            document.getElementById('ord-enrollment').textContent = orderData.enrollmentNumber ?? '—';
        });
    }
    const kinds = {
        device: { modal: 'deviceTreeModal', data: 'deviceData', label: x => x.serialNumber, detail: x => `${x.deviceType || '—'}, ${x.partNumber || '—'}` },
        order: { modal: 'orderTreeModal', data: 'orderData', label: x => x.orderNumber, detail: x => `${x.orderType || '—'} · ${x.orderStatus || '—'}` },
        enrollment: { modal: 'enrollmentTreeModal', data: 'enrollmentData', label: x => x.enrollmentNumber, detail: x => `${x.enrollmentStatus || '—'} · ${x.facility || '—'}` },
        report: { modal: 'reportTreeModal', data: 'reportData', label: x => x.reportNumber, detail: x => `${x.reportType || '—'} · ${x.reportStatus || '—'}` },
        prebuilt_kit: { modal: 'pbkTreeModal', data: 'pbkData', label: x => x.pbkSerialNumber, detail: x => `${x.center || '—'} · ${x.pbkStatus || '—'}` },
        transfer: { modal: 'transferTreeModal', data: 'transferData', label: x => `Transfer #${x.transferNumber}`, detail: x => `${x.fromCenter || '—'} → ${x.toCenter || '—'} . ${x.transferStatus || '—'}` }
    };
    const lists = {};

    document.querySelectorAll('.lineage-column[data-kind]').forEach(column => {
        const kind = column.dataset.kind;
        const config = kinds[kind];
        const input = column.querySelector('.lineage-search');
        const list = column.querySelector('.record-list');
        const status = column.querySelector('.lineage-status');
        const loadButton = column.querySelector('.lineage-load');
        const previous = column.querySelector('.lineage-previous');
        const next = column.querySelector('.lineage-next');
        let currentPage = 1;
        let exact = false;
        let controller;
        let timer;

        async function loadPage(page, exactSearch = false) {
            clearTimeout(timer);
            if (controller) controller.abort();
            const request = new AbortController();
            controller = request;
            const params = new URLSearchParams({ kind, search: input.value.trim(), page: String(page), exact: String(exactSearch) });
            status.textContent = 'Loading...';
            list.replaceChildren();
            previous.disabled = true;
            next.disabled = true;
            try {
                const response = await fetch(`${column.dataset.url}?${params}`, { signal: request.signal });
                if (!response.ok) throw new Error(`Request failed (${response.status})`);
                const result = await response.json();
                if (controller !== request) return false;
                currentPage = page;
                exact = exactSearch;
                for (const item of result.items) {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = 'record-row';
                    button.dataset.bsToggle = 'modal';
                    button.dataset.bsTarget = `#${config.modal}`;
                    button.dataset[config.data] = JSON.stringify(item);
                    const label = document.createElement('span');
                    label.textContent = config.label(item) ?? '';
                    const detail = document.createElement('small');
                    detail.textContent = config.detail(item);
                    button.append(label, detail);
                    list.appendChild(button);
                }
                previous.disabled = page <= 1;
                next.disabled = !result.hasMore;
                status.textContent = result.items.length ? `Page ${page}` : 'No matching records.';
                return result.items.length > 0;
            } catch (error) {
                if (controller === request && error.name !== 'AbortError') {
                    status.textContent = 'Could not load records. Please try again.';
                }
                throw error;
            }
        }

        function run(page, exactSearch = false) {
            loadPage(page, exactSearch).catch(error => {
                if (error.name !== 'AbortError') console.error('Lineage list request failed', error);
            });
        }
        loadButton.addEventListener('click', () => run(1));
        previous.addEventListener('click', () => run(currentPage - 1, exact));
        next.addEventListener('click', () => run(currentPage + 1, exact));
        input.addEventListener('input', () => {
            clearTimeout(timer);
            if (controller) controller.abort();
            timer = setTimeout(() => run(1), 400);
        });
        lists[kind] = {
            async open(value) {
                input.value = String(value).trim();
                if (!await loadPage(1, true)) return false;
                const row = list.querySelector('.record-row');
                if (!row) return false;
                row.click();
                return true;
            }
        };
    });

    window.dashboardLineage = {
        open(kind, value) {
            return lists[kind] ? lists[kind].open(value) : Promise.resolve(false);
        }
    };

    window.lineageModal = {
        async open(kind, value, button) {
            const host = document.querySelector('[data-lineage-url]');
            if (!Object.hasOwn(kinds, kind) || !host) throw new Error('Lineage is not available on this page.');
            const config = kinds[kind];
            const params = new URLSearchParams({ kind, search: String(value).trim(), page: '1', exact: 'true' });
            const response = await fetch(`${host.dataset.lineageUrl}?${params}`);
            if (!response.ok) throw new Error(`Request failed (${response.status})`);
            const result = await response.json();
            if (!result.items.length) return false;
            button.dataset[config.data] = JSON.stringify(result.items[0]);
            const modal = document.getElementById(config.modal);
            bootstrap.Modal.getOrCreateInstance(modal).show(button);
            return true;
        }
    };

    const params = new URLSearchParams(location.search);
    const linkEntity = params.get('lineage');
    const linkId = params.get('id');
    if (linkEntity && linkId && Object.hasOwn(kinds, linkEntity)) {
        window.dashboardLineage.open(linkEntity, linkId).then(found => {
            if (!found) window.alert('No matching lineage record was found.');
        }).catch(error => {
            console.error('Could not load lineage', error);
            window.alert('Could not load lineage. Please try again.');
        });
    }

    const getData = function (button, attr) {
        const raw = button.getAttribute(attr);
        return raw ? JSON.parse(raw) : {};
    };

    const enrollmentModal = document.getElementById('enrollmentTreeModal');
    if (enrollmentModal) {
        enrollmentModal.addEventListener('show.bs.modal', function (e) {
            const data = getData(e.relatedTarget, 'data-enrollment-data');
            document.getElementById('enrollmentHeader').textContent = 'Enrollment: ' + (data.enrollmentNumber || '—');
            document.getElementById('enr-status').textContent = data.enrollmentStatus || '—';
            document.getElementById('enr-deviceType').textContent = data.deviceType || '—';
            document.getElementById('enr-billingMethod').textContent = data.billingMethod || '—';
            document.getElementById('enr-billingStatus').textContent = data.billingStatus || '—';
            document.getElementById('enr-pendingAttachments').textContent = data.pendingAttachmentCount ?? '—';
            document.getElementById('enr-facility').textContent = data.facility || '—';
            renderList(document.getElementById('enr-attachmentId'), data.attachmentIds);
            document.getElementById('enr-attachmentCount').textContent = data.attachmentCount ?? '—';
            renderList(document.getElementById('enr-reportNumber'), data.reportNumbers);
            renderList(document.getElementById('enr-reportType'), data.reportTypes);
            document.getElementById('enr-reportCount').textContent = data.reportCount ?? '—';
            renderList(document.getElementById('enr-orderNumber'), data.orderNumbers);
            document.getElementById('enr-orderCount').textContent = data.orderCount ?? '—';
        });
    }

    const reportModal = document.getElementById('reportTreeModal');
    if (reportModal) {
        reportModal.addEventListener('show.bs.modal', function (e) {
            const data = getData(e.relatedTarget, 'data-report-data');
            document.getElementById('reportHeader').textContent = 'Report: ' + (data.reportNumber ?? '');
            document.getElementById('rep-status').textContent = data.reportStatus || '—';
            document.getElementById('rep-type').textContent = data.reportType || '—';
            document.getElementById('rep-number').textContent = data.reportNumber || '—';
            document.getElementById('rep-created').textContent = data.createdDate || '—';
            document.getElementById('rep-onhold').textContent = data.onHold ?? '—';
            document.getElementById('rep-onholdby').textContent = data.onHoldBy || '—';
            document.getElementById('rep-onholdreason').textContent = data.onHoldReason || '—';
            document.getElementById('rep-attachmentId').textContent = data.attachmentId || '—';
            document.getElementById('rep-attachmentType').textContent = data.attachmentType || '—';
            document.getElementById('rep-objectType').textContent = data.objectType || '—';
            document.getElementById('rep-contentType').textContent = data.contentType || '—';
            document.getElementById('rep-enrollmentNumber').textContent = data.enrollmentNumber ?? '—';
            document.getElementById('rep-enrollmentStatus').textContent = data.enrollmentStatus || '—';
            document.getElementById('rep-enrollmentDeviceType').textContent = data.deviceType || '—';
            document.getElementById('rep-enrollmentFacility').textContent = data.facility || '—';
        });
    }

    const pbkModal = document.getElementById('pbkTreeModal');
    if (pbkModal) {
        pbkModal.addEventListener('show.bs.modal', function (e) {
            const data = getData(e.relatedTarget, 'data-pbk-data');
            document.getElementById('pbkHeader').textContent = 'PBK: ' + (data.pbkSerialNumber || '');
            document.getElementById('pbk-number').textContent = data.pbkSerialNumber || '—';
            document.getElementById('pbk-status').textContent = data.pbkStatus || '—';
            document.getElementById('pbk-center').textContent = data.center || '—';
            document.getElementById('pbk-bundle').textContent = data.bundleNumber || '—';
            document.getElementById('pbk-expiration').textContent = data.expirationDate || '—';
            renderList(document.getElementById('pbk-partNumber'), data.partNumbers);
            document.getElementById('pbk-partCount').textContent = data.partCount ?? '—';
            renderList(document.getElementById('pbk-devices'), data.deviceSerials);
            document.getElementById('pbk-deviceCount').textContent = data.deviceCount ?? '—';
            document.getElementById('pbk-kit').textContent = data.kit || '—';
            document.getElementById('pbk-orderNumber').textContent = data.orderNumber || '—';
            document.getElementById('pbk-orderStatus').textContent = data.orderStatus || '—';
            document.getElementById('pbk-orderType').textContent = data.orderType || '—';
        });
    }

    const transferModal = document.getElementById('transferTreeModal');
    if (transferModal) {
        transferModal.addEventListener('show.bs.modal', function (e) {
            const data = getData(e.relatedTarget, 'data-transfer-data');
            document.getElementById('transferHeader').textContent = 'Transfer: ' + (data.transferNumber || '—');
            document.getElementById('trn-number').textContent = data.transferNumber || '—';
            document.getElementById('trn-status').textContent = data.transferStatus || '—';
            document.getElementById('trn-note').textContent = data.note || '—';
            document.getElementById('trn-centerFrom').textContent = data.fromCenter || '—';
            document.getElementById('trn-centerTo').textContent = data.toCenter || '—';

            renderList(document.getElementById('trn-devices'), data.deviceSerials);
            document.getElementById('trn-deviceCount').textContent = data.deviceCount ?? '—';
            renderList(document.getElementById('trn-deviceTypes'), data.deviceTypes);
        });
    }
});
