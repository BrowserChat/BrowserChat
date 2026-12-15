(function () {
    'use strict';

    // Sync theme with main app
    const savedTheme = localStorage.getItem('theme');
    const htmlEl = document.documentElement;
    if (savedTheme === 'dark' || savedTheme === 'orion_light') {
        htmlEl.setAttribute('data-theme', savedTheme === 'dark' ? 'light' : 'dark');
    } else if (savedTheme === 'light') {
        // Legacy inverted mapping or explicit light
        htmlEl.setAttribute('data-theme', 'dark');
    }

    const editUrl = new URL(document.URL);
    const chatId = editUrl.searchParams.get('chat_id')?.trim();
    const formEle = document.createElement('div');
    formEle.id = 'my_form';
    const editTask = document.querySelector('#edit_task');
    let chatData = null;

    function markDirty() {
        document.querySelector('#save_changes')?.classList.add('save');
    }

    function createBlock(role, content) {
        const block = document.createElement('div');
        block.classList.add('block');

        const header = document.createElement('div');
        header.style.display = 'flex';
        header.style.justifyContent = 'space-between';
        header.style.alignItems = 'center';
        header.style.marginBottom = '6px';

        const roleSelect = document.createElement('select');
        roleSelect.className = 'role_select';
        ['user', 'assistant'].forEach(r => {
            const opt = document.createElement('option');
            opt.value = r;
            opt.textContent = r;
            if (r === role) opt.selected = true;
            roleSelect.appendChild(opt);
        });
        roleSelect.onchange = markDirty;

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.textContent = 'Delete';
        deleteBtn.addEventListener('click', () => {
            block.remove();
            markDirty();
        });

        header.appendChild(roleSelect);
        header.appendChild(deleteBtn);

        const txtArea = document.createElement('textarea');
        txtArea.value = content || '';
        txtArea.oninput = markDirty;

        const totLines = (txtArea.value.match(/\n/g) || []).length;
        if (totLines > 2) {
            txtArea.style.height = `${Math.min(Math.max(totLines * 18, 70), 220)}px`;
        }

        block.appendChild(header);
        block.appendChild(txtArea);
        return block;
    }

    async function loadChat() {
        if (!chatId) {
            editTask.textContent = 'No chat_id specified.';
            return;
        }
        if (window.OrionDB) {
            chatData = await window.OrionDB.getChat(chatId);
        }
        if (!chatData) {
            const raw = localStorage.getItem(chatId);
            if (raw) {
                try {
                    chatData = JSON.parse(raw);
                    chatData.id = chatId;
                } catch {
                    chatData = null;
                }
            }
        }

        if (chatData && Array.isArray(chatData.messages)) {
            chatData.messages.forEach(msg => {
                formEle.appendChild(createBlock(msg.role || 'user', msg.content || ''));
            });
            editTask.appendChild(formEle);
        } else {
            chatData = { id: chatId, messages: [] };
            editTask.appendChild(formEle);
        }
    }

    window.saveChanges = async function () {
        if (!chatId || !chatData) return;
        const blocks = formEle.querySelectorAll('.block');
        const newMessages = [];
        blocks.forEach(block => {
            const role = block.querySelector('.role_select')?.value || 'user';
            const content = block.querySelector('textarea')?.value || '';
            if (content.trim() !== '') {
                newMessages.push({ role, content });
            }
        });
        chatData.messages = newMessages;
        chatData.last_interact = Date.now();
        if (window.OrionDB) {
            await window.OrionDB.saveChat(chatData);
        } else {
            localStorage.setItem(chatId, JSON.stringify(chatData));
        }
        window.location.href = '../../#' + encodeURIComponent(chatId);
    };

    window.addField = function () {
        const blocks = formEle.querySelectorAll('.block');
        const lastRole = blocks.length
            ? blocks[blocks.length - 1].querySelector('.role_select')?.value
            : 'assistant';
        const nextRole = lastRole === 'user' ? 'assistant' : 'user';
        const block = createBlock(nextRole, '');
        formEle.appendChild(block);
        markDirty();
        block.querySelector('textarea')?.scrollIntoView({ behavior: 'smooth' });
    };

    loadChat();
})();
