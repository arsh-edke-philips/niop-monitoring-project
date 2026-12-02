document.addEventListener('DOMContentLoaded', function () {
    // Device modal - populate from data attribute
    const deviceModal = document.getElementById('deviceTreeModal');
    if (deviceModal) {
        deviceModal.addEventListener('show.bs.modal', function (e) {
            const button = e.relatedTarget;
            const deviceData = JSON.parse(button.dataset.deviceData);

            document.getElementById('deviceHeader').textContent = `Device: ${deviceData.device}`;
            document.getElementById('dev-id').textContent = deviceData.device || '—';
            document.getElementById('dev-type').textContent = deviceData.deviceType || '—';
            document.getElementById('dev-category').textContent = deviceData.deviceCategory || '—';
            document.getElementById('dev-config').textContent = deviceData.deviceConfig || '—';
            document.getElementById('dev-part').textContent = deviceData.part || '—';
            document.getElementById('dev-location').textContent = deviceData.location || '—';
            document.getElementById('dev-center').textContent = deviceData.center || '—';
            document.getElementById('dev-facility').textContent = deviceData.facility || '—';
            document.getElementById('dev-po').textContent = deviceData.purchaseOrderNumber || '—';
            document.getElementById('dev-bundle').textContent = deviceData.bundle || '—';
            document.getElementById('dev-order').textContent = deviceData.order || '—';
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
            document.getElementById('ord-kit').textContent = orderData.kit || '—';
            document.getElementById('ord-prebuilt').textContent = orderData.preBuiltKit || '—';
            document.getElementById('ord-bundle').textContent = orderData.bundle || '—';
            document.getElementById('ord-device').textContent = orderData.device || '—';
        });
    }
});


document.addEventListener('DOMContentLoaded', function () {
    const kinds = {
        device: { modal: 'deviceTreeModal', data: 'deviceData', label: x => x.device, detail: x => `${x.deviceType}, ${x.part}` },
        order: { modal: 'orderTreeModal', data: 'orderData', label: x => x.orderNumber, detail: x => `${x.orderType} · ${x.orderStatus}` },
        enrollment: { modal: 'enrollmentTreeModal', data: 'enrollmentData', label: x => x.enrollmentNumber, detail: x => `${x.enrollmentStatus} · ${x.facility}` },
        report: { modal: 'reportTreeModal', data: 'reportData', label: x => x.reportNumber, detail: x => `${x.reportType} · ${x.reportStatus}` },
        prebuilt_kit: { modal: 'pbkTreeModal', data: 'pbkData', label: x => x.pbkSerialNumber, detail: x => `${x.center} · ${x.pbkStatus}` },
        transfer: { modal: 'transferTreeModal', data: 'transferData', label: x => `Transfer #${x.transferNumber}`, detail: x => `${x.fromCenter} → ${x.toCenter} . ${x.transferStatus}` }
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
            const attachment = (data.attachment && data.attachment[0]) || {};
            const report = data.report || {};
            document.getElementById('enrollmentHeader').textContent = 'Enrollment: ' + (data.enrollmentNumber || '—');
            document.getElementById('enr-status').textContent = data.enrollmentStatus || '—';
            document.getElementById('enr-deviceType').textContent = data.deviceType || '—';
            document.getElementById('enr-billingMethod').textContent = data.billingMethod || '—';
            document.getElementById('enr-billingStatus').textContent = data.billingStatus || '—';
            document.getElementById('enr-pendingAttachments').textContent = data.pendingAttachmentCount ?? '—';
            document.getElementById('enr-facility').textContent = data.facility || '—';
            document.getElementById('enr-attachmentId').textContent = attachment.attachmentId || '—';
            document.getElementById('enr-contentType').textContent = attachment.contentType || '—';
            document.getElementById('enr-attachmentType').textContent = attachment.attachmentType || '—';
            document.getElementById('enr-objectType').textContent = data.objectType || '—';
            document.getElementById('enr-reportNumber').textContent = report.reportNumber || '—';
            document.getElementById('enr-reportType').textContent = report.reportType || '—';
            document.getElementById('enr-reportFileId').textContent = report.reportFileId || '—';
            document.getElementById('enr-orderNumber').textContent = data.orderNumber || '—';
        });
    }

    const reportModal = document.getElementById('reportTreeModal');
    if (reportModal) {
        reportModal.addEventListener('show.bs.modal', function (e) {
            const data = getData(e.relatedTarget, 'data-report-data');
            const attachment = data.attachment || {};
            const enrollment = data.enrollment || {};
            document.getElementById('reportHeader').textContent = 'Report: ' + (data.reportNumber ?? '');
            document.getElementById('rep-status').textContent = data.reportStatus || '—';
            document.getElementById('rep-type').textContent = data.reportType || '—';
            document.getElementById('rep-number').textContent = data.reportNumber || '—';
            document.getElementById('rep-onhold').textContent = data.onHold ?? '—';
            document.getElementById('rep-onholdby').textContent = data.onHoldBy || '—';
            document.getElementById('rep-onholdreason').textContent = data.onHoldReason || '—';
            document.getElementById('rep-attachmentId').textContent = attachment.attachmentId || '—';
            document.getElementById('rep-attachmentType').textContent = attachment.attachmentType || '—';
            document.getElementById('rep-objectType').textContent = attachment.objectType || data.objectType || '—';
            document.getElementById('rep-contentType').textContent = attachment.contentType || '—';
            document.getElementById('rep-enrollmentNumber').textContent = enrollment.enrollmentNumber || '—';
            document.getElementById('rep-enrollmentStatus').textContent = enrollment.enrollmentStatus || '—';
            document.getElementById('rep-enrollmentDeviceType').textContent = enrollment.deviceType || '—';
            document.getElementById('rep-enrollmentFacility').textContent = enrollment.facility || '—';
        });
    }

    const pbkModal = document.getElementById('pbkTreeModal');
    if (pbkModal) {
        pbkModal.addEventListener('show.bs.modal', function (e) {
            const data = getData(e.relatedTarget, 'data-pbk-data');
            const partNumbers = Array.isArray(data.partNumbers)
                ? data.partNumbers.filter(p => p)
                : (typeof data.partNumbers === 'string' && data.partNumbers.trim() ? [data.partNumbers] : []);

            document.getElementById('pbkHeader').textContent = 'PBK: ' + (data.pbkSerialNumber || '');
            document.getElementById('pbk-number').textContent = data.pbkSerialNumber || '—';
            document.getElementById('pbk-status').textContent = data.pbkStatus || '—';
            document.getElementById('pbk-center').textContent = data.center || '—';
            document.getElementById('pbk-bundle').textContent = data.bundleNumber || '—';
            document.getElementById('pbk-expiration').textContent = data.expirationDate || '—';
            const pbkPartNumberElement = document.getElementById('pbk-partNumber');
            pbkPartNumberElement.replaceChildren();
            if (partNumbers.length === 0) {
                pbkPartNumberElement.textContent = '—';
            } else {
                partNumbers.forEach(partNumber => {
                    const line = document.createElement('span');
                    line.textContent = partNumber;
                    line.style.display = 'block';
                    pbkPartNumberElement.appendChild(line);
                });
            }
            document.getElementById('pbk-kit').textContent = data.kit || '—';
            document.getElementById('pbk-orderNumber').textContent = data.orderNumber || '—';
            document.getElementById('pbk-orderStatus').textContent = data.orderStatus || '—';
            document.getElementById('pbk-orderType').textContent = data.orderType || '—';
            document.getElementById('pbk-orderCenter').textContent = data.orderCenter || '—';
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

            const transferDevices = Array.isArray(data.device) ? data.device   : [];
            const transferDevicesElement = document.getElementById('trn-devices');
            transferDevicesElement.replaceChildren();

            if (transferDevices.length === 0) {
                transferDevicesElement.textContent = '—';
            } else {
                transferDevices.forEach(device => {
                    const line = document.createElement('span');
                    const serial = device.device || '—';
                    const type = device.deviceType || '';
                    line.textContent = type ? `${serial} (${type})` : serial;
                    line.style.display = 'block';
                    transferDevicesElement.appendChild(line);
                });
            }
        });
    }
});
