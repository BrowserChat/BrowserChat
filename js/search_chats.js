(function (global) {
    'use strict';

    const inputSearch = document.querySelector('#input_search');
    const IGNORED_KEYS = new Set([
        'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab',
        'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
        'Home', 'End', 'PageUp', 'PageDown'
    ]);

    function openOldChat(chatId) {
        global.closeDialogs?.();
        if (typeof global.loadOldConversation === 'function') {
            global.loadOldConversation(String(chatId));
        }
    }

    function formatRelativeTime(timestamp) {
        const pastSeconds = Math.max(0, (Date.now() - Number(timestamp)) / 1000);
        const pastDays = pastSeconds / 86400;
        if (pastDays >= 2) return `${Math.floor(pastDays)} days ago`;
        if (pastDays >= 1) return '1 day ago';
        const pastHours = pastSeconds / 3600;
        if (pastHours >= 1) return `${Math.floor(pastHours)} hours ago`;
        return 'Minutes ago';
    }

    async function runChatSearch(query) {
        const trimmed = String(query || '').trim();
        if (!trimmed) {
            global.closeDialogs?.();
            return;
        }
        if (trimmed.length < 2) {
            return;
        }

        const results = await global.OrionDB.searchChats(trimmed);
        if (!results || results.length === 0) {
            global.closeDialogs?.();
            global.addWarning?.(`No results found for "${global.OrionSecurity.escapeHtml(trimmed)}"`, true, 'fail_dialog');
            return;
        }

        const container = document.createElement('div');
        const header = document.createElement('div');
        const headerP = document.createElement('p');
        headerP.className = 'search_header';
        headerP.textContent = `Search results (${results.length})`;
        header.appendChild(headerP);
        container.appendChild(header);

        results.slice(0, 25).forEach(result => {
            const item = document.createElement('div');
            item.className = 'result_item';
            item.setAttribute('data-chat-id', result.id);

            const textEl = document.createElement('div');
            const preview = result.snippet.length > 137
                ? result.snippet.substring(0, 133) + '...'
                : (result.snippet || result.title || 'Click to view');
            textEl.textContent = preview;

            const dateEl = document.createElement('div');
            dateEl.className = 'date_info';
            dateEl.textContent = formatRelativeTime(result.last_interact || result.id);

            item.append(textEl, dateEl);
            item.addEventListener('click', () => openOldChat(result.id));
            container.appendChild(item);
        });

        global.closeDialogs?.();
        global.createDialog?.('', 0, 'search_results');
        const dialogs = document.querySelectorAll('#all_dialogs .search_results');
        const latest = dialogs[dialogs.length - 1];
        if (latest) {
            const closeBtn = latest.querySelector('.dialog_close');
            latest.prepend(container);
            if (closeBtn) latest.append(closeBtn);
        }
    }

    let searchTimer = null;
    let lastSearched = '';

    if (inputSearch) {
        inputSearch.addEventListener('keyup', (e) => {
            if (IGNORED_KEYS.has(e.key)) return;
            const val = inputSearch.value.trim();
            if (val === lastSearched && e.key !== 'Enter') return;
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                lastSearched = val;
                runChatSearch(val);
            }, 400);
        });
    }

    global.openOldChat = openOldChat;
})(window);
