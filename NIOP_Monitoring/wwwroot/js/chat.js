(() => {
    // Entity names and identifier columns used by the lineage lookup.
    const LINEAGE = {
        device:       { key: "SerialNumber" },
        order:        { key: "OrderNumber" },
        enrollment:   { key: "EnrollmentNumber" },
        report:       { key: "ReportNumber" },
        prebuilt_kit: { key: "PBKSerialNumber" },
        transfer:     { key: "TransferNumber" },
    };

    const $ = id => document.getElementById(id);
    const messages = $("chat-messages");
    const form = $("chat-form");
    const input = $("chat-input");
    const sendButton = $("chat-send");
    const newButton = $("chat-new");
    const token = () => form.querySelector("input[name='__RequestVerificationToken']").value;
    let lineageLoading = false;

    newButton.addEventListener("click", async () => {
        newButton.disabled = true;
        sendButton.disabled = true;
        try {
            const response = await fetch("/chat/new", { method: "POST", headers: { RequestVerificationToken: token() } });
            if (!response.ok) throw new Error(`Request failed (${response.status})`);
            messages.replaceChildren();
            input.value = "";
        } catch (error) {
            console.error("Could not start a new chat:", error);
            addBubble("status", "Could not start a new chat. Please try again.");
        } finally {
            newButton.disabled = false;
            sendButton.disabled = false;
            input.focus();
        }
    });

    input.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            form.requestSubmit();
        }
    });

    form.addEventListener("submit", async e => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text || sendButton.disabled) return;
        input.value = "";
        messages.querySelector(".chat-welcome")?.remove();
        addBubble("user", text);
        await ask(text);
    });

    async function ask(text) {
        sendButton.disabled = true;
        newButton.disabled = true;
        const status = addBubble("status", "Thinking...");
        const answer = addBubble("bot", "");
        const tables = document.createElement("div");
        answer.after(tables);
        let raw = "";  

        try {
            const resp = await fetch("/chat/send", {
                method: "POST",
                headers: { "Content-Type": "application/json", RequestVerificationToken: token() },
                body: JSON.stringify({ message: text }),
            });
            if (!resp.ok) {
                answer.textContent = errorText(resp.status);
                return;
            }
            await readEvents(resp, (kind, data) => {
                if (kind === "tool") status.textContent = describeTool(data);
                else if (kind === "table") tables.appendChild(renderTable(data));
                else if (kind === "delta") {                       // ← changed
                    raw += data.text;
                    answer.innerHTML = renderMarkdown(raw);
                }
                else if (kind === "error") answer.textContent = data.message;
                scrollDown();
            });
            if (!answer.textContent) answer.textContent = "(no answer)";
        } catch (error) {
            console.error("Chat request failed:", error);
            answer.textContent = "Connection lost. Please try again.";
        } finally {
            status.remove();
            sendButton.disabled = false;
            newButton.disabled = false;
            input.focus();
        }
    }

    async function readEvents(resp, onEvent) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
            const { value, done } = await reader.read();
            if (done) return;
            buffer += decoder.decode(value, { stream: true });

            let end;
            while ((end = buffer.indexOf("\n\n")) >= 0) {
                const block = buffer.slice(0, end);
                buffer = buffer.slice(end + 2);
                let kind = "message", data = "";
                for (const line of block.split("\n")) {
                    if (line.startsWith("event: ")) kind = line.slice(7);
                    else if (line.startsWith("data: ")) data = line.slice(6);
                }
                if (data) onEvent(kind, JSON.parse(data));
            }
        }
    }

    function renderTable({ entity, rows, truncated }) {
        const wrap = document.createElement("div");
        wrap.className = "chat-result";
        if (!Array.isArray(rows) || rows.length === 0) return wrap;
        const columns = Object.keys(rows[0]);
        const lineage = Object.hasOwn(LINEAGE, entity) ? LINEAGE[entity] : null;

        if (lineage) {
            const values = [...new Set(rows.map(row => row[lineage.key]).filter(value => value != null && String(value).trim() !== ""))];
            if (values.length) {
                const controls = document.createElement("div");
                controls.className = "chat-lineage-controls";
                const status = document.createElement("span");
                status.className = "chat-status";
                status.setAttribute("aria-live", "polite");
                if (values.length === 1) {
                    controls.appendChild(lineageButton(entity, () => values[0], status));
                } else {
                    const select = document.createElement("select");
                    select.setAttribute("aria-label", `Select ${entity.replaceAll("_", " ")} for lineage`);
                    for (const value of values) {
                        const option = document.createElement("option");
                        option.value = value;
                        option.textContent = value;
                        select.appendChild(option);
                    }
                    controls.append(select, lineageButton(entity, () => select.value, status));
                }
                controls.appendChild(status);
                wrap.appendChild(controls);
            }
        }

        const details = document.createElement("details");
        details.className = "chat-table";
        const summary = document.createElement("summary");
        summary.textContent = `Show ${rows.length} ${entity ? entity.replaceAll("_", " ") + " " : ""}result${rows.length === 1 ? "" : "s"}`;
        details.appendChild(summary);
        const table = document.createElement("table");
        const head = table.createTHead().insertRow();
        for (const c of columns) {
            const th = document.createElement("th");
            th.textContent = c;
            head.appendChild(th);
        }
        const body = table.createTBody();
        for (const row of rows) {
            const tr = body.insertRow();
            for (const c of columns) tr.insertCell().textContent = row[c] ?? "";
        }

        details.appendChild(table);
        wrap.appendChild(details);
        if (truncated) {
            const note = document.createElement("p");
            note.className = "chat-note";
            note.textContent = "Showing the first rows only. More exist.";
            wrap.appendChild(note);
        }
        return wrap;
    }

    function lineageButton(entity, value, status) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "chat-lineage";
        button.textContent = "View lineage";
        button.addEventListener("click", async () => {
            if (lineageLoading) return;
            lineageLoading = true;
            button.disabled = true;
            status.textContent = "Loading lineage...";
            try {
                const found = await window.lineageModal.open(entity, value(), button);
                status.textContent = found ? "" : "No matching lineage record was found.";
            } catch (error) {
                console.error("Could not load lineage:", error);
                status.textContent = "Could not load lineage. Please try again.";
            } finally {
                lineageLoading = false;
                button.disabled = false;
            }
        });
        return button;
    }

    function describeTool({ name, arguments: args = {} }) {
        const what = (args.entity || "records").replaceAll("_", " ");
        if (name === "find_by_identifier") return `Looking up ${args.value}...`;
        if (name === "count_entity") return `Counting ${what}...`;
        return `Searching ${what}...`;
    }

    function errorText(status) {
        if (status === 409) return "Still answering your previous question. Please wait.";
        if (status === 400) return "The message is empty or too long.";
        if (status === 503) return "The assistant is not available right now.";
        return "Something went wrong. Please try again.";
    }

    function addBubble(role, text) {
        const div = document.createElement("div");
        div.className = `chat-msg chat-${role}`;
        div.textContent = text;
        messages.appendChild(div);
        scrollDown();
        return div;
    }

    function renderMarkdown(text) {
        return DOMPurify.sanitize(marked.parse(text));
    }

    function scrollDown() {
        messages.scrollTop = messages.scrollHeight;
    }

})();