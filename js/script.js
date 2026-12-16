/* BrowserChat Main Controller */
let can_delete_history = false;
let max_chats_history = 512;
let save_history = true;
let chosen_platform = localStorage.getItem('chosen_platform') || '';
let model = localStorage.getItem('selected_model') || '';
let is_mobile = window.matchMedia('(max-width: 768px)').matches;
let api_key = localStorage.getItem(`${chosen_platform}.api_key`) || '';
let file_search_store_id = localStorage.getItem('file_search_store_id') || '';
let base64String = '';
let mimeType = '';
let attachedFileName = '';
let attachedFileSize = 0;
let story = '';
let story_reasoning = '';
let endpoint = localStorage.getItem('endpoint') || '';
let last_user_input = '';
let last_auto_yt_fn_call = 0;
let is_chat_enabled = true;
let SITE_TITLE = 'BrowserChat';
let js_code = '';
let js_code_exec_finished = true;
let js_code_exec_output = '';
let original_code = '';
let pre_function_text = '';
let grounding_rendered_cnt = '';
let dispatcher = 'user';
let currentAbortController = null;
let userScrolledUp = false;

// Markdown to HTML
showdown.setFlavor('github');
showdown.setOption('ghMentions', false);
showdown.setOption('openLinksInNewWindow', true);
let converter = new showdown.Converter();

let conversations = {
    id: chat_id,
    messages: [],
    title: '',
    pinned: false,
    model: model,
    platform: chosen_platform
};

const language_extension = {
    python: 'py', markdown: 'md', javascript: 'js', js: 'js',
    java: 'java', c: 'c', cpp: 'cpp', csharp: 'cs', ruby: 'rb',
    go: 'go', swift: 'swift', kotlin: 'kt', php: 'php',
    typescript: 'ts', tsx: 'tsx', jsx: 'jsx', rust: 'rs',
    dart: 'dart', scala: 'scala', perl: 'pl', r: 'r',
    shell: 'sh', bash: 'sh', sh: 'sh', zsh: 'sh',
    haskell: 'hs', lua: 'lua', objectivec: 'm', matlab: 'm',
    sql: 'sql', html: 'html', css: 'css', scss: 'scss',
    json: 'json', xml: 'xml', yaml: 'yaml', yml: 'yml',
    toml: 'toml', dockerfile: 'dockerfile', mermaid: 'mmd', txt: 'txt'
};

const SPECIAL_COMMANDS_META = [
    { cmd: 's:', alias: '/search', desc: 'Web search via Google CSE or RAG endpoint', insert: 's: ' },
    { cmd: 'g:', alias: '/google', desc: 'Grounding with Google Search (Gemini only)', insert: 'g: ' },
    { cmd: 'py:', alias: '/python', desc: 'Remote Python execution (Gemini only)', insert: 'py: ' },
    { cmd: 'js:', alias: '/js', desc: 'Execute JavaScript in sandboxed iframe', insert: 'js: ' },
    { cmd: 'dt:', alias: '/think', desc: 'Deep Thinking / Extended Reasoning', insert: 'dt: ' },
    { cmd: 't:', alias: '/translate', desc: 'Translate text (e.g. t:spanish Hello)', insert: 't:spanish ' },
    { cmd: 'pic:', alias: '/imagine', desc: 'Image generation (Gemini only)', insert: 'pic: ' },
    { cmd: 'fs:', alias: '/files', desc: 'Query Gemini File Search Store (RAG)', insert: 'fs: ' },
    { cmd: 'yt:', alias: '/youtube', desc: 'Summarize/ask about YouTube video', insert: 'yt: ' },
    { cmd: 'rp:', alias: '/reply', desc: 'Draft a human-like tweet reply', insert: 'rp: ' }
];

function sanitizeAndRenderMarkdown(rawText) {
    if (OrionEnhancements?.renderMarkdownWithMath) {
        return OrionEnhancements.renderMarkdownWithMath(rawText, converter);
    }
    const html = converter.makeHtml(String(rawText || ''));
    return OrionSecurity.sanitizeHtml(html);
}

function highlightElementBlocks(container) {
    if (!container || typeof hljs === 'undefined') return;
    container.querySelectorAll('pre code').forEach(block => {
        if (block.dataset.highlighted === 'yes') return;
        try {
            hljs.highlightElement(block);
        } catch {
            // ignore unsupported language class
        }
    });
}

function decorateRenderedMessage(container) {
    highlightElementBlocks(container);
    enableCopyForCode(true, container);
    OrionEnhancements?.enhanceMessageContainer(container);
}

// Sidebar open/close & navigation buttons
const settingsBtn = document.querySelector('#settings');
if (settingsBtn) {
    settingsBtn.onclick = () => {
        const cvns = document.querySelector('.conversations');
        cvns.style.display = 'block';
        localStorage.setItem('hide_conversations', '0');
        const hasTopic = document.querySelector('.conversations .topic');
        if (!hasTopic) {
            const ele = document.createElement('div');
            ele.innerText = 'No history';
            ele.classList.add('no_history');
            cvns.append(ele);
            setTimeout(() => ele.remove(), 2500);
        }
    };
}

const optionsBtn = document.querySelector('#open_options');
if (optionsBtn) {
    optionsBtn.onclick = () => {
        const cvns = document.querySelector('.conversations');
        if (cvns && is_mobile) cvns.style.display = 'none';
        setOptions();
    };
}

const newChatBtn = document.querySelector('#new_chat');
if (newChatBtn) {
    newChatBtn.addEventListener('click', () => newChat());
}

const jsClose = document.querySelector('.jsClose');
if (jsClose) {
    jsClose.onclick = () => {
        document.querySelector('.conversations').style.display = 'none';
        localStorage.setItem('hide_conversations', '1');
    };
}

const exportChatBtn = document.querySelector('#export_chat_btn');
if (exportChatBtn) {
    exportChatBtn.onclick = () => openExportChatDialog();
}

const cmdPaletteBtn = document.querySelector('#command_palette_btn');
if (cmdPaletteBtn) {
    cmdPaletteBtn.onclick = () => openCommandPalette();
}

function openExportChatDialog() {
    if (!conversations.messages || conversations.messages.length === 0) {
        addWarning('Current chat is empty.', true, 'fail_dialog');
        return;
    }
    const html = `
        <div class="export_chat_dialog">
            <h3>Export Current Chat</h3>
            <p>Choose a format to download this conversation:</p>
            <div class="dialog_actions">
                <button type="button" onclick="exportSingleChat(chat_id, 'md');closeDialogs();">Markdown (.md)</button>
                <button type="button" onclick="exportSingleChat(chat_id, 'html');closeDialogs();">HTML (.html)</button>
                <button type="button" onclick="exportSingleChat(chat_id, 'json');closeDialogs();">JSON (.json)</button>
            </div>
        </div>`;
    createDialog(html, 0, 'optionsDialog');
}

function stripCommand(text) {
    if (!text) return '';
    const rx = '^' + Object.keys(special_prompts).join(':(.*?)\\s|^') + ':';
    return String(text).replace(new RegExp(rx, 'i'), '').trim();
}

function formatMessageHtml(role, content, reasoningContent = '') {
    let body = String(content || '');
    if (reasoningContent) {
        const escapedReasoning = OrionSecurity.escapeHtml(reasoningContent);
        body = `<details><summary>See Reasoning</summary>${escapedReasoning}</details>\n\n${body}`;
    }
    return sanitizeAndRenderMarkdown(body);
}

function createAttachmentDomNode(b64, mime) {
    if (!b64 || !mime) return null;
    const media = mime.split('/')[0];
    if (media === 'image') {
        const img = document.createElement('img');
        img.src = b64;
        img.className = 'appended_pic';
        img.alt = 'Attached image';
        return img;
    }
    if (media === 'audio') {
        const audio = document.createElement('audio');
        audio.src = b64;
        audio.controls = true;
        audio.className = 'appended_audio';
        return audio;
    }
    if (media === 'video') {
        const video = document.createElement('video');
        video.src = b64;
        video.controls = true;
        video.className = 'appended_video';
        return video;
    }
    return null;
}

function createMessageActionBar(msgIndex, role, msgObj) {
    const bar = document.createElement('div');
    bar.className = 'btn-ft-group';

    const menu = document.createElement('div');
    menu.className = 'msg_actions_menu ds_none';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'msg_actions_toggle';
    toggleBtn.textContent = '⋯';
    toggleBtn.title = 'Message actions';
    toggleBtn.setAttribute('aria-label', 'Message actions');
    toggleBtn.setAttribute('aria-expanded', 'false');

    toggleBtn.onclick = (e) => {
        e.stopPropagation();
        const isOpen = !menu.classList.contains('ds_none');
        document.querySelectorAll('.msg_actions_menu').forEach(m => m.classList.add('ds_none'));
        document.querySelectorAll('.msg_actions_toggle').forEach(b => b.setAttribute('aria-expanded', 'false'));
        if (!isOpen) {
            menu.classList.remove('ds_none');
            toggleBtn.setAttribute('aria-expanded', 'true');
        }
    };

    if (role === 'assistant') {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'copy-btn';
        copyBtn.textContent = 'Copy text';
        copyBtn.onclick = () => {
            const msgEl = bar.closest('.message');
            if (!msgEl) return;
            const clone = msgEl.cloneNode(true);
            clone.querySelectorAll('.btn-group, .btn-ft-group, .play_audio_btn, .pause_audio_btn').forEach(el => el.remove());
            navigator.clipboard.writeText(clone.innerText.trim()).then(() => {
                copyBtn.textContent = 'Copied!';
                setTimeout(() => { copyBtn.textContent = 'Copy text'; }, 1800);
            }).catch(err => console.error(err));
        };

        const regenBtn = document.createElement('button');
        regenBtn.type = 'button';
        regenBtn.className = 'msg_action_btn';
        regenBtn.textContent = 'Regenerate';
        regenBtn.onclick = () => regenerateFromIndex(msgIndex);

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-edit';
        editBtn.textContent = 'Edit';
        editBtn.onclick = () => editMessageInline(msgIndex);

        const forkBtn = document.createElement('button');
        forkBtn.type = 'button';
        forkBtn.className = 'msg_action_btn';
        forkBtn.textContent = 'Fork';
        forkBtn.onclick = () => forkChatAt(msgIndex);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'msg_action_btn';
        delBtn.textContent = 'Delete';
        delBtn.onclick = () => deleteMessageAt(msgIndex);

        const infoBtn = document.createElement('button');
        infoBtn.type = 'button';
        infoBtn.className = 'see_info';
        infoBtn.textContent = 'Info';
        infoBtn.onclick = () => showInfo(msgObj);

        const fullEditBtn = document.createElement('button');
        fullEditBtn.type = 'button';
        fullEditBtn.className = 'msg_action_btn';
        fullEditBtn.textContent = 'Editor';
        fullEditBtn.title = 'Open full chat editor';
        fullEditBtn.onclick = () => window.open('experiments/chat_editing?chat_id=' + encodeURIComponent(chat_id), '_blank', 'noopener');

        menu.append(copyBtn, regenBtn, editBtn, forkBtn, delBtn, infoBtn, fullEditBtn);
    } else {
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-edit';
        editBtn.textContent = 'Edit';
        editBtn.onclick = () => editMessageInline(msgIndex, true);

        const forkBtn = document.createElement('button');
        forkBtn.type = 'button';
        forkBtn.className = 'msg_action_btn';
        forkBtn.textContent = 'Fork';
        forkBtn.onclick = () => forkChatAt(msgIndex);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'msg_action_btn';
        delBtn.textContent = 'Delete';
        delBtn.onclick = () => deleteMessageAt(msgIndex);

        menu.append(editBtn, forkBtn, delBtn);
    }

    bar.append(menu, toggleBtn);
    return bar;
}

document.addEventListener('click', (e) => {
    if (!e.target.closest?.('.btn-ft-group')) {
        document.querySelectorAll('.msg_actions_menu').forEach(m => m.classList.add('ds_none'));
        document.querySelectorAll('.msg_actions_toggle').forEach(b => b.setAttribute('aria-expanded', 'false'));
    }
});

function attachMessageActions(div, msgIndex, role, msgObj) {
    if (!div) return;
    div.dataset.msgIndex = String(msgIndex);
    div.querySelector('.btn-ft-group')?.remove();
    div.append(createMessageActionBar(msgIndex, role, msgObj));
    if (role === 'assistant') {
        div.classList.add('has_full_text_copy_btn');
    }
}

async function editMessageInline(msgIndex, canResend = false) {
    if (!is_chat_enabled) return;
    const msg = conversations.messages[msgIndex];
    if (!msg) return;
    const esc = OrionSecurity.escapeHtml;
    const html = `
        <div class="inline_edit_dialog">
            <h3>Edit ${esc(msg.role)} message</h3>
            <textarea id="inline_edit_ta" rows="8">${esc(msg.content || '')}</textarea>
            <div class="dialog_actions">
                <button type="button" id="inline_edit_save">Save</button>
                ${canResend ? '<button type="button" id="inline_edit_resend">Save &amp; Resend</button>' : ''}
            </div>
        </div>`;
    createDialog(html, 0, 'optionsDialog');

    document.getElementById('inline_edit_save').onclick = async () => {
        const val = document.getElementById('inline_edit_ta').value;
        if (!val.trim()) return;
        conversations.messages[msgIndex].content = val;
        await saveLocalHistory();
        await renderCurrentConversation();
        closeDialogs();
    };

    const resendBtn = document.getElementById('inline_edit_resend');
    if (resendBtn) {
        resendBtn.onclick = async () => {
            const val = document.getElementById('inline_edit_ta').value;
            if (!val.trim()) return;
            conversations.messages = conversations.messages.slice(0, msgIndex + 1);
            conversations.messages[msgIndex].content = val;
            await saveLocalHistory();
            await renderCurrentConversation();
            closeDialogs();
            disableChat();
            chat();
        };
    }
}

async function deleteMessageAt(msgIndex) {
    if (!is_chat_enabled) return;
    if (msgIndex < 0 || msgIndex >= conversations.messages.length) return;
    conversations.messages.splice(msgIndex, 1);
    if (conversations.messages.length === 0) {
        await OrionDB.deleteChat(chat_id);
    } else {
        await saveLocalHistory();
    }
    await renderCurrentConversation();
    await loadOldChatTopics();
}

async function forkChatAt(msgIndex) {
    if (!is_chat_enabled) return;
    const sliced = conversations.messages.slice(0, msgIndex + 1).map(m => ({ ...m }));
    if (sliced.length === 0) return;
    const newId = String(Date.now());
    const forked = {
        id: newId,
        messages: sliced,
        title: (conversations.title || OrionDB.deriveTitle(conversations)) + ' (Fork)',
        last_interact: Date.now(),
        pinned: false,
        model: model,
        platform: chosen_platform
    };
    await OrionDB.saveChat(forked);
    await loadOldChatTopics();
    await loadOldConversation(newId);
    addWarning('Chat forked!', true, 'success_dialog');
}

async function regenerateFromIndex(msgIndex) {
    if (!is_chat_enabled) return;
    // Find nearest preceding user message
    let targetUserIdx = -1;
    for (let i = msgIndex; i >= 0; i--) {
        if (conversations.messages[i].role === 'user') {
            targetUserIdx = i;
            break;
        }
    }
    if (targetUserIdx === -1) return;
    conversations.messages = conversations.messages.slice(0, targetUserIdx + 1);
    await saveLocalHistory();
    await renderCurrentConversation();
    disableChat();
    chat();
}

async function renderCurrentConversation() {
    const chatMessages = document.querySelector('#chat-messages');
    removeScreenConversation();
    conversations.messages.forEach((msg, idx) => {
        const div = document.createElement('div');
        div.classList.add('message', msg.role === 'user' ? 'user' : 'bot');
        div.innerHTML = formatMessageHtml(msg.role, msg.content, msg.reasoning_content || '');
        if (msg.role === 'assistant') {
            genAudio(msg.content, div);
        }
        attachMessageActions(div, idx, msg.role, msg);
        chatMessages.append(div);
        decorateRenderedMessage(div);
    });
    mediaFull();
    loadVideo();
}

function updateAttachmentPreview() {
    const previewEl = document.getElementById('attachment_preview');
    const fileLabel = document.querySelector('.upload_picture');
    if (!previewEl) return;

    if (!base64String) {
        previewEl.classList.add('ds_none');
        previewEl.innerHTML = '';
        if (fileLabel) fileLabel.classList.remove('has_attachment');
        return;
    }

    if (fileLabel) fileLabel.classList.add('has_attachment');
    previewEl.classList.remove('ds_none');
    previewEl.innerHTML = '';

    const chip = document.createElement('div');
    chip.className = 'attachment_chip';

    if (mimeType && mimeType.startsWith('image/')) {
        const thumb = document.createElement('img');
        thumb.src = base64String;
        thumb.alt = attachedFileName || 'Attached image';
        chip.appendChild(thumb);
    }

    const info = document.createElement('span');
    const sizeKb = attachedFileSize ? ` (${Math.max(1, Math.round(attachedFileSize / 1024))} KB)` : '';
    info.textContent = (attachedFileName || mimeType || 'Attachment') + sizeKb;
    chip.appendChild(info);

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'attachment_remove_btn';
    rmBtn.textContent = '×';
    rmBtn.title = 'Remove attachment';
    rmBtn.setAttribute('aria-label', 'Remove attachment');
    rmBtn.onclick = () => {
        base64String = '';
        mimeType = '';
        attachedFileName = '';
        attachedFileSize = 0;
        const fi = document.getElementById('fileInput');
        if (fi) fi.value = '';
        updateAttachmentPreview();
    };
    chip.appendChild(rmBtn);
    previewEl.appendChild(chip);
}

function removeAttachment() {
    updateAttachmentPreview();
}

async function addConversation(role, content, add_to_document = true, do_scroll = true, reasoning_content = '') {
    const cleanContent = String(content || '');
    closeDialogs();
    if (!cleanContent.trim()) {
        addWarning('Empty conversation', true);
        return false;
    }

    const newTalk = {
        role,
        content: cleanContent,
        timestamp: Date.now()
    };
    if (role === 'assistant') {
        newTalk.model = model || '';
        newTalk.platform = chosen_platform || '';
    }
    if (reasoning_content) {
        newTalk.reasoning_content = reasoning_content;
    }

    conversations.messages.push(newTalk);
    const msgIdx = conversations.messages.length - 1;
    const chatMessages = document.querySelector('#chat-messages');
    let targetDiv = null;

    if (role === 'user') {
        const div = document.createElement('div');
        div.classList.add('message', 'user');
        div.innerHTML = formatMessageHtml('user', cleanContent, '');
        if (base64String) {
            const mediaNode = createAttachmentDomNode(base64String, mimeType);
            if (mediaNode) div.prepend(mediaNode);
        }
        attachMessageActions(div, msgIdx, 'user', newTalk);
        chatMessages.append(div);
        decorateRenderedMessage(div);
        targetDiv = div;
    } else if (add_to_document) {
        const div = document.createElement('div');
        div.classList.add('message', 'bot');
        div.innerHTML = formatMessageHtml('assistant', cleanContent, reasoning_content);
        genAudio(cleanContent, div);
        attachMessageActions(div, msgIdx, 'assistant', newTalk);
        chatMessages.append(div);
        decorateRenderedMessage(div);
        targetDiv = div;
    } else {
        const bots = document.querySelectorAll('#chat-messages .message.bot');
        const lastBot = bots[bots.length - 1];
        if (lastBot) {
            genAudio(cleanContent, lastBot);
            attachMessageActions(lastBot, msgIdx, 'assistant', newTalk);
            decorateRenderedMessage(lastBot);
            targetDiv = lastBot;
        }
    }

    mediaFull();
    if (do_scroll && targetDiv && !userScrolledUp) {
        targetDiv.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    await saveLocalHistory();
    return targetDiv;
}

async function saveLocalHistory() {
    if (save_history && conversations.messages.length > 0) {
        try {
            conversations.id = String(chat_id);
            conversations.last_interact = Date.now();
            conversations.model = model || conversations.model;
            conversations.platform = chosen_platform || conversations.platform;
            await Promise.race([
                OrionDB.saveChat(conversations),
                delay(1500)
            ]);
        } catch (e) {
            console.error('Failed saving chat:', e);
            addWarning('Could not save chat history to browser storage.', false);
        }
    }
    save_history = true;
    loadOldChatTopics().catch(err => console.error('Failed loading topics:', err));
}

async function removeChat(div, id, force = false) {
    if (!can_delete_history && !force) return;
    const theChat = await OrionDB.getChat(id);
    const totMsgs = theChat?.messages?.length || 0;

    if (!force && !div?.classList.contains('confirm_deletion') && totMsgs >= 19) {
        document.querySelector('.del_caution')?.remove();
        div?.classList.add('confirm_deletion', 'del_caution');
        addWarning(
            `<p>Are you sure you want to delete?</p>
             <p>This conversation has ${totMsgs} messages.</p>
             <p>If yes, click again to delete.</p>`,
            false
        );
        return false;
    }

    document.querySelectorAll('.del_caution, .confirm_deletion').forEach(el => {
        el.classList.remove('del_caution', 'confirm_deletion');
    });

    await OrionDB.deleteChat(id);
    const ele = document.createElement('div');
    const content = document.querySelector('.container');
    ele.classList.add('chat_deleted_msg');

    if (String(id) === String(chat_id)) {
        removeScreenConversation();
        ele.innerText = 'Current chat deleted!';
        conversations = { id: String(Date.now()), messages: [], title: '', pinned: false, model, platform: chosen_platform };
        chat_id = conversations.id;
    } else {
        ele.innerText = 'Chat deleted!';
    }

    content.prepend(ele);
    setTimeout(() => ele.remove(), 2000);
    div?.remove();
}

function newChat() {
    if (currentAbortController) {
        currentAbortController.abort();
        currentAbortController = null;
    }
    is_chat_enabled = true;
    updateBusyControls(false);
    toggleAiGenAnimation(false);
    closeDialogs();
    OrionEnhancements?.closeArtifactPreview();
    document.title = SITE_TITLE;
    chat_id = String(Date.now());
    const cleanUrl = document.URL.split('?')[0].split('#')[0] + '#' + chat_id;
    history.pushState({ url: cleanUrl }, '', cleanUrl);
    removeScreenConversation();
    conversations = {
        id: chat_id,
        messages: [],
        title: '',
        pinned: false,
        model,
        platform: chosen_platform
    };
    userScrolledUp = false;
    document.querySelectorAll('.active_topic').forEach(t => t.classList.remove('active_topic'));
}

function removeScreenConversation() {
    const chatMessages = document.querySelector('#chat-messages');
    chatMessages.querySelectorAll('.message.user, .message.bot, .thinking-container').forEach(el => el.remove());
}

async function loadOldConversation(old_talk_id) {
    if (currentAbortController) {
        currentAbortController.abort();
        currentAbortController = null;
    }
    is_chat_enabled = true;
    updateBusyControls(false);
    toggleAiGenAnimation(false);

    chat_id = String(old_talk_id);
    const cleanUrl = document.URL.split('?')[0].split('#')[0] + '#' + encodeURIComponent(chat_id);
    history.pushState({ url: cleanUrl }, '', cleanUrl);

    const record = await OrionDB.getChat(chat_id);
    if (!record || !Array.isArray(record.messages)) {
        const missingTopic = Array.from(document.querySelectorAll('.topic')).find(t => t.getAttribute('data-id') === chat_id);
        missingTopic?.remove();
        createDialog('Conversation not found!', 6);
        return;
    }

    conversations = {
        id: chat_id,
        messages: record.messages,
        title: record.title || OrionDB.deriveTitle(record),
        pinned: Boolean(record.pinned),
        model: record.model || model,
        platform: record.platform || chosen_platform,
        last_interact: Date.now()
    };

    document.title = conversations.title || SITE_TITLE;
    document.querySelectorAll('.active_topic').forEach(t => t.classList.remove('active_topic'));
    const activeBtn = Array.from(document.querySelectorAll('.topic')).find(t => t.getAttribute('data-id') === chat_id);
    if (activeBtn) {
        activeBtn.classList.add('active_topic');
        activeBtn.setAttribute('data-last-interaction', String(conversations.last_interact));
    }

    await renderCurrentConversation();
    await OrionDB.saveChat(conversations);
    userScrolledUp = false;
}

async function loadOldChatTopics() {
    const allTopics = await OrionDB.listChatSummaries();
    const historyEl = document.querySelector('.conversations .history');
    if (!historyEl) return;

    historyEl.querySelectorAll('.topic_wrap').forEach(el => el.remove());

    for (const prev of allTopics) {
        const divWrap = document.createElement('div');
        divWrap.className = 'topic_wrap';

        const div = document.createElement('button');
        div.type = 'button';
        div.classList.add('topic', 'truncate');
        if (String(prev.id) === String(chat_id)) div.classList.add('active_topic');
        if (can_delete_history) div.classList.add('deletable');
        if (prev.pinned) div.classList.add('pinned_topic');

        div.textContent = (prev.pinned ? '📌 ' : '') + prev.title.substring(0, 50);
        div.title = prev.title.substring(0, 120);
        div.setAttribute('data-id', prev.id);
        div.setAttribute('data-last-interaction', String(prev.last_interact));

        div.addEventListener('click', () => {
            if (can_delete_history) {
                removeChat(divWrap, prev.id);
            } else {
                loadOldConversation(prev.id);
                if (is_mobile) {
                    document.querySelector('.conversations').style.display = 'none';
                }
            }
        });

        const controls = document.createElement('div');
        controls.className = 'topic_controls';

        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'topic_ctrl_btn';
        pinBtn.textContent = prev.pinned ? '★' : '☆';
        pinBtn.title = prev.pinned ? 'Unpin chat' : 'Pin chat';
        pinBtn.setAttribute('aria-label', pinBtn.title);
        pinBtn.onclick = async (e) => {
            e.stopPropagation();
            const rec = await OrionDB.getChat(prev.id);
            if (!rec) return;
            rec.pinned = !rec.pinned;
            await OrionDB.saveChat(rec);
            if (String(chat_id) === String(prev.id)) conversations.pinned = rec.pinned;
            await loadOldChatTopics();
        };

        const renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'topic_ctrl_btn';
        renameBtn.textContent = '✎';
        renameBtn.title = 'Rename chat';
        renameBtn.setAttribute('aria-label', 'Rename chat');
        renameBtn.onclick = async (e) => {
            e.stopPropagation();
            const rec = await OrionDB.getChat(prev.id);
            if (!rec) return;
            const esc = OrionSecurity.escapeHtml;
            createDialog(`
                <div>
                    <h3>Rename Chat</h3>
                    <input type="text" id="rename_chat_input" value="${esc(rec.title || prev.title)}">
                    <button type="button" id="rename_chat_save">Save</button>
                </div>`, 0, 'optionsDialog');
            document.getElementById('rename_chat_save').onclick = async () => {
                const newTitle = document.getElementById('rename_chat_input').value.trim();
                if (!newTitle) return;
                rec.title = newTitle;
                await OrionDB.saveChat(rec);
                if (String(chat_id) === String(prev.id)) {
                    conversations.title = newTitle;
                    document.title = newTitle;
                }
                closeDialogs();
                await loadOldChatTopics();
            };
        };

        controls.append(pinBtn, renameBtn);
        divWrap.append(div, controls);
        historyEl.append(divWrap);
    }
}

function getSystemPrompt() {
    let system_prompt = localStorage.getItem('system_prompt');
    if (!system_prompt) return system_prompt;
    const today = whatTimeIsIt();
    system_prompt = system_prompt.replaceAll('{{date}}', today);
    system_prompt = system_prompt.replaceAll('{{lang}}', navigator.language);
    return system_prompt;
}

function toggleAiGenAnimation(do_animate = 'toggle') {
    const ele = document.querySelector('.message:nth-last-of-type(1)');
    if (do_animate === 'toggle') {
        do_animate = !document.querySelector('.thinking-container');
    }
    if (do_animate === true && ele && ele.classList.contains('user')) {
        if (!document.querySelector('.thinking-container')) {
            const ai_gen_animation = document.createElement('div');
            ai_gen_animation.innerHTML =
                `<div class="ai-avatar">AI</div>
                 <div class="ai_dots-container">
                   <div class="dot_ai"></div>
                   <div class="dot_ai"></div>
                   <div class="dot_ai"></div>
                 </div>`;
            ai_gen_animation.classList.add('thinking-container');
            ele.insertAdjacentElement('afterend', ai_gen_animation);
            if (!userScrolledUp) ai_gen_animation.scrollIntoView({ block: 'end' });
        }
    } else if (do_animate === false) {
        document.querySelector('.thinking-container')?.remove();
    }
}

function hasURL(text) {
    const match = String(text || '').match(/https?:\/\/\S+/g);
    return match ? match[0] : false;
}

function isYouTubeURL(url) {
    return url.includes('youtube.com') || url.includes('youtu.be');
}

async function changeUserInputIfNeeded() {
    if (!conversations.messages.length) return false;
    last_user_input = conversations.messages[conversations.messages.length - 1].content;
    const url = hasURL(last_user_input);
    const use_rag = localStorage.getItem('use_rag_endpoint');

    if (url && !isYouTubeURL(url) && last_user_input.length < 500) {
        if (use_rag !== 'yes') return false;
        try {
            const data = await retrieveContentFromUrl(url);
            if (data?.text) {
                const escUrl = OrionSecurity.escapeHtml(url);
                const escText = OrionSecurity.escapeHtml(data.text);
                const newInput = `<details><summary><b>URL</b>: ${escUrl}</summary><br><b>Content</b>: ${escText}</details> ${last_user_input}`;
                conversations.messages[conversations.messages.length - 1].content = newInput;
                const uiUserMsgs = document.querySelectorAll('.message.user');
                const lastUserEl = uiUserMsgs[uiUserMsgs.length - 1];
                if (lastUserEl) {
                    lastUserEl.innerHTML = sanitizeAndRenderMarkdown(newInput);
                    attachMessageActions(lastUserEl, conversations.messages.length - 1, 'user', conversations.messages[conversations.messages.length - 1]);
                }
            } else {
                addWarning('Unable to get content from shared URL: ' + OrionSecurity.escapeHtml(url));
            }
        } catch {
            addWarning('Error while trying to get content from shared URL: ' + OrionSecurity.escapeHtml(url));
        }
    }
    return true;
}

function updateBusyControls(isBusy) {
    const stopBtn = document.getElementById('stop_gen');
    if (stopBtn) {
        stopBtn.classList.toggle('ds_none', !isBusy);
    }
    if (isBusy) {
        document.getElementById('send')?.classList.add('ds_none');
        document.getElementById('voice_rec')?.classList.add('ds_none');
    } else {
        toggleBtnOptions();
    }
}

document.getElementById('stop_gen')?.addEventListener('click', () => {
    if (currentAbortController) {
        currentAbortController.abort();
    } else {
        toggleAiGenAnimation(false);
        enableChat();
    }
});

async function chat() {
    userScrolledUp = false;
    toggleAiGenAnimation(true);
    updateBusyControls(true);
    try {
        await changeUserInputIfNeeded();
        if (chosen_platform === 'google') {
            return await geminiChat();
        }
        return await streamChat();
    } catch (err) {
        console.error('Chat execution error:', err);
        addWarning('Error: ' + OrionSecurity.escapeHtml(err?.message || String(err)), false, 'fail_dialog');
        currentAbortController = null;
        toggleAiGenAnimation(false);
        enableChat();
        return false;
    }
}

async function removeLastMessage(from_user = true) {
    const ele = document.querySelector('.message:nth-last-of-type(1)');
    if (!ele) return false;
    if (!ele.classList.contains('user') && from_user) return false;

    const lastMsg = conversations.messages[conversations.messages.length - 1];
    document.querySelector('.chat-input textarea').value = lastMsg?.content || ele.innerText;
    toggleBtnOptions();
    conversations.messages.pop();
    if (conversations.messages.length) {
        await OrionDB.saveChat(conversations);
    } else {
        await OrionDB.deleteChat(chat_id);
    }
    ele.remove();
    await loadOldChatTopics();
    return true;
}

const chatButton = document.querySelector('#send');
const chat_textarea = document.querySelector('.chat-input textarea');
const voice_rec = document.getElementById('voice_rec');
const wrap_rec_and_up = document.querySelector('.wrap_rec_and_up');

function toggleBtnOptions() {
    if (!is_chat_enabled) return;
    if (chat_textarea.value.trim().length) {
        chatButton.classList.remove('ds_none');
        voice_rec.classList.add('ds_none');
    } else {
        voice_rec.classList.remove('ds_none');
        chatButton.classList.add('ds_none');
    }
}

if (chat_textarea) {
    chat_textarea.addEventListener('input', () => {
        autoResizeTextarea();
        toggleBtnOptions();
        updateCommandSuggestions();
    });

    chat_textarea.addEventListener('keydown', (event) => {
        const sugBox = document.getElementById('command_suggestions');
        const sugOpen = sugBox && !sugBox.classList.contains('ds_none');

        if (sugOpen && (event.key === 'Tab' || event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            const items = Array.from(sugBox.querySelectorAll('.cmd_sug_item'));
            if (items.length > 0) {
                event.preventDefault();
                const activeIdx = items.findIndex(el => el.classList.contains('active'));
                if (event.key === 'Tab') {
                    const target = items[activeIdx >= 0 ? activeIdx : 0];
                    target.click();
                } else {
                    const nextIdx = event.key === 'ArrowDown'
                        ? (activeIdx + 1) % items.length
                        : (activeIdx - 1 + items.length) % items.length;
                    items.forEach(i => i.classList.remove('active'));
                    items[nextIdx].classList.add('active');
                }
                return;
            }
        }

        if (event.key === 'Enter' && !event.shiftKey) {
            if (sugOpen) {
                const activeItem = sugBox.querySelector('.cmd_sug_item.active');
                if (activeItem) {
                    event.preventDefault();
                    activeItem.click();
                    return;
                }
            }
            event.preventDefault();
            resetTextareaHeight();
            startChat();
        }
    });

    // Paste image directly from clipboard
    chat_textarea.addEventListener('paste', (event) => {
        const items = event.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
            if (item.kind === 'file') {
                const file = item.getAsFile();
                if (file) {
                    handleSelectedFile(file);
                    event.preventDefault();
                    break;
                }
            }
        }
    });
}

function autoResizeTextarea() {
    if (!chat_textarea) return;
    chat_textarea.style.height = 'auto';
    const nextH = Math.min(Math.max(chat_textarea.scrollHeight, 70), 180);
    chat_textarea.style.height = `${nextH}px`;
    if (wrap_rec_and_up) wrap_rec_and_up.style.height = `${nextH}px`;
}

function resetTextareaHeight() {
    if (!chat_textarea) return;
    chat_textarea.style.height = '70px';
    if (wrap_rec_and_up) wrap_rec_and_up.style.height = '70px';
}

function updateCommandSuggestions() {
    const sugBox = document.getElementById('command_suggestions');
    if (!sugBox || !chat_textarea) return;
    const val = chat_textarea.value;
    if (!val || (!val.startsWith('/') && !/^[a-z]{0,8}:?$/i.test(val))) {
        sugBox.classList.add('ds_none');
        sugBox.innerHTML = '';
        return;
    }

    const q = val.toLowerCase();
    const matches = SPECIAL_COMMANDS_META.filter(item =>
        val.startsWith('/')
            ? item.alias.startsWith(q) || item.cmd.startsWith(q.slice(1))
            : item.cmd.startsWith(q)
    );

    if (matches.length === 0 || (matches.length === 1 && q.startsWith(matches[0].cmd))) {
        sugBox.classList.add('ds_none');
        sugBox.innerHTML = '';
        return;
    }

    sugBox.innerHTML = '';
    matches.forEach((item, idx) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'cmd_sug_item' + (idx === 0 ? ' active' : '');
        const cmdStrong = document.createElement('strong');
        cmdStrong.textContent = item.cmd;
        const descSpan = document.createElement('span');
        descSpan.textContent = item.desc;
        row.append(cmdStrong, descSpan);
        row.onclick = () => {
            chat_textarea.value = item.insert;
            sugBox.classList.add('ds_none');
            chat_textarea.focus();
            toggleBtnOptions();
        };
        sugBox.appendChild(row);
    });
    sugBox.classList.remove('ds_none');
}

toggleBtnOptions();

voice_rec?.addEventListener('click', () => {
    chatButton.classList.remove('ds_none');
    voice_rec.classList.add('ds_none');
    recordVoice();
});

document.getElementById('cancel_rec_btn')?.addEventListener('click', () => {
    stopRecorder(false);
});

async function startChat() {
    stopRecorder(false);
    if (!is_chat_enabled) return false;

    const input_text = chat_textarea.value;
    if (input_text.trim().length > 0 || base64String) {
        if (chosen_platform && PLATFORM_DATA[chosen_platform]) {
            endpoint = PLATFORM_DATA[chosen_platform].endpoint || endpoint;
        }
        if (!api_key && chosen_platform) {
            api_key = localStorage.getItem(`${chosen_platform}.api_key`) || '';
        }

        if (!chosen_platform || !PLATFORM_DATA[chosen_platform] || !model || !endpoint) {
            addWarning('Please choose a provider and model before sending.', true, 'fail_dialog');
            setOptions();
            return false;
        }
        if (!api_key && chosen_platform !== 'ollama' && !PLATFORM_DATA[chosen_platform]?.isCustom) {
            addWarning('Please enter your API key for ' + OrionSecurity.escapeHtml(PLATFORM_DATA[chosen_platform].name) + '.', true, 'fail_dialog');
            setApiKeyDialog();
            return false;
        }

        const finalInput = input_text.trim() ? input_text : '[Attachment]';
        toggleAiGenAnimation(true);
        chat_textarea.value = '';
        resetTextareaHeight();
        document.getElementById('command_suggestions')?.classList.add('ds_none');
        disableChat();
        updateBusyControls(true);
        try {
            const added = await addConversation('user', finalInput);
            if (!added) {
                toggleAiGenAnimation(false);
                enableChat();
                return false;
            }
            if (chosen_platform && model) {
                recordModelUsage(chosen_platform, model, 1);
            }
            await chat();
        } catch (err) {
            console.error('Send error:', err);
            addWarning('Error sending message: ' + OrionSecurity.escapeHtml(err?.message || String(err)), false, 'fail_dialog');
            currentAbortController = null;
            toggleAiGenAnimation(false);
            enableChat();
        }
    }
}

chatButton.onclick = () => startChat();

function addWarning(msg, self_remove = true, add_class = '') {
    if (typeof msg !== 'string') {
        msg = JSON.stringify(msg);
    }
    const duration = self_remove ? 7 : 0;
    console.warn(msg);
    createDialog(msg, duration, add_class);
}

function disableChat() {
    is_chat_enabled = false;
}

function enableChat() {
    is_chat_enabled = true;
    updateBusyControls(false);
}

function toggleAnimation(force_off = false) {
    const loading = document.querySelector('#loading');
    if (!loading) return;
    if (force_off) {
        loading.style.display = 'none';
        return;
    }
    loading.style.display = loading.style.display === 'inline-flex' ? 'none' : 'inline-flex';
}

const can_delete = document.querySelector('#can_delete');
if (can_delete != null) {
    can_delete.addEventListener('change', (event) => {
        can_delete_history = Boolean(event.target.checked);
        document.querySelectorAll('.conversations .topic').forEach(topic => {
            topic.classList.toggle('deletable', can_delete_history);
        });
    });
}

function closeDialogs() {
    document.querySelectorAll('.dialog_close.can_delete').forEach(dc => dc.click());
}

function enableCopyForCode(enable_down_too = true, scopeRoot = document) {
    scopeRoot.querySelectorAll('pre code').forEach(block => {
        const pre = block.parentElement;
        if (!pre || pre.querySelector('.btn-group')) return;

        const divEle = document.createElement('div');
        divEle.className = 'btn-group btn-group-top';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'copy-btn';
        copyBtn.innerText = 'Copy';
        copyBtn.title = 'Copy code';
        bindCopyBtn(copyBtn, block);
        divEle.append(copyBtn);

        if (block.classList.contains('html') || block.classList.contains('language-html')) {
            const previewBtn = document.createElement('button');
            previewBtn.type = 'button';
            previewBtn.className = 'preview-btn';
            previewBtn.innerText = 'Preview';
            previewBtn.title = 'Preview code';
            previewBtn.addEventListener('click', savePreviewCode);
            divEle.append(previewBtn);
        }

        if (enable_down_too) {
            const downBtn = document.createElement('button');
            downBtn.type = 'button';
            downBtn.className = 'down-btn';
            downBtn.innerText = 'Down';
            downBtn.title = 'Download code';
            bindDownloadBtn(downBtn, block);
            divEle.append(downBtn);
        }

        pre.classList.add('code_header');
        pre.prepend(divEle);

        const codeLinesLen = (block.textContent || '').split('\n').length;
        if (codeLinesLen > 22) {
            const bottomGroup = divEle.cloneNode(false);
            bottomGroup.className = 'btn-group';
            const copyBottom = copyBtn.cloneNode(true);
            bindCopyBtn(copyBottom, block);
            bottomGroup.append(copyBottom);
            if (block.classList.contains('html') || block.classList.contains('language-html')) {
                const prevBottom = document.createElement('button');
                prevBottom.type = 'button';
                prevBottom.className = 'preview-btn';
                prevBottom.innerText = 'Preview';
                prevBottom.addEventListener('click', savePreviewCode);
                bottomGroup.append(prevBottom);
            }
            if (enable_down_too) {
                const downBottom = document.createElement('button');
                downBottom.type = 'button';
                downBottom.className = 'down-btn';
                downBottom.innerText = 'Down';
                bindDownloadBtn(downBottom, block);
                bottomGroup.append(downBottom);
            }
            pre.append(bottomGroup);
        }
    });
}

function bindCopyBtn(button, block) {
    button.addEventListener('click', () => {
        const codeText = block.textContent || block.innerText || '';
        navigator.clipboard.writeText(codeText)
            .then(() => {
                button.innerText = 'Copied!';
                setTimeout(() => { button.innerText = 'Copy'; }, 2000);
            })
            .catch(err => console.error('Copy error:', err));
    });
}

function bindDownloadBtn(btn, code) {
    if (btn.dataset.downBound === '1') return;
    btn.dataset.downBound = '1';
    btn.addEventListener('click', () => {
        let langName = 'txt';
        for (const cls of code.classList) {
            if (cls.startsWith('language-')) {
                langName = cls.slice('language-'.length).toLowerCase();
                break;
            }
            if (cls !== 'hljs' && cls !== 'code_execution') {
                langName = cls.toLowerCase();
                break;
            }
        }
        const extension = language_extension[langName] || 'txt';
        const messageEl = code.closest('.message') || code.parentElement?.parentElement;
        const aiText = messageEl?.innerText || '';
        const matches = aiText.match(new RegExp(`([a-zA-Z0-9_-]+\\.${extension})`, 'g'));
        const sameExtCount = messageEl ? messageEl.querySelectorAll('pre code').length : 1;
        const fileName = (matches && sameExtCount <= 1) ? matches[0] : `file.${extension}`;

        const blob = new Blob([code.textContent || ''], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
}

function ucFirst(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
}

function showInfo(msgObj = null) {
    closeDialogs();
    const usedModel = msgObj?.model || model || 'None';
    const usedPlat = msgObj?.platform || chosen_platform || '';
    const activePlatform = PLATFORM_DATA[usedPlat]?.name || ucFirst(usedPlat) || 'Unknown';
    addWarning(`Model: ${OrionSecurity.escapeHtml(usedModel)} (${OrionSecurity.escapeHtml(activePlatform)})`, true);
}

function createDialog(text, duration_seconds = 0, add_class_name = '', can_delete = true) {
    const all_dialogs = document.getElementById('all_dialogs');
    const dialog_close = document.createElement('button');
    dialog_close.type = 'button';
    dialog_close.classList.add('dialog_close');
    dialog_close.setAttribute('aria-label', 'Close dialog');

    const dialog = document.createElement('div');
    dialog.classList.add('dialog');
    if (add_class_name) {
        String(add_class_name).trim().split(/\s+/).filter(Boolean).forEach(cls => {
            dialog.classList.add(cls);
        });
    }
    dialog.innerHTML = text;
    dialog.append(dialog_close);
    dialog.style.display = 'block';
    all_dialogs.append(dialog);
    if (can_delete) {
        dialog_close.classList.add('can_delete');
    }
    dialog_close.onclick = () => dialog.remove();

    if (duration_seconds) {
        setTimeout(() => dialog.remove(), duration_seconds * 1000);
    }
}

async function geminiChat(fileUri = '', with_stream = true, the_data = '') {
    let allowToolUse = true;
    last_user_input = conversations.messages[conversations.messages.length - 1]?.content || '';
    if (dispatcher !== 'user') {
        allowToolUse = false;
        dispatcher = 'user';
        last_user_input = '';
    }

    let data;
    let geminiModel;
    let shouldStream;

    try {
        if (base64String) {
            const uploadedUri = await geminiUploadImage();
            if (uploadedUri) {
                const uploadedMime = mimeType;
                base64String = '';
                mimeType = '';
                attachedFileName = '';
                attachedFileSize = 0;
                updateAttachmentPreview();
                return geminiChat(uploadedUri, with_stream, the_data, uploadedMime);
            }
            base64String = '';
            mimeType = '';
            updateAttachmentPreview();
        }

        const activeMime = arguments[3] || mimeType;
        mimeType = '';
        attachedFileName = '';
        attachedFileSize = 0;
        updateAttachmentPreview();

        addFileToPrompt();

        const cmdPrompt = commandManager(last_user_input);
        const toolName = whichTool(last_user_input);
        const needsTool = allowToolUse && needToolUse(last_user_input);

        if (toolName === 'pic' || toolName === 'imagine') {
            save_history = false;
        }

        if (last_user_input.match(/^fs:/i) && !file_search_store_id) {
            addWarning('File Search is not configured!', false);
        }

        const built = OrionProviders.buildGeminiPayload({
            model,
            messages: conversations.messages,
            systemPrompt: getSystemPrompt(),
            fileUri,
            mimeType: activeMime,
            fileSearchStoreId: file_search_store_id,
            lastUserInput: last_user_input,
            cmdPrompt,
            toolName,
            needsTool,
            toolsList: tools_list,
            genParams: OrionProviders.getGenerationParams(),
            stripCommandFn: stripCommand
        });

        data = the_data || built.data;
        geminiModel = built.geminiModel;
        shouldStream = with_stream && built.withStream;
    } catch (prepErr) {
        console.error('Gemini request preparation error:', prepErr);
        addWarning('Error: ' + OrionSecurity.escapeHtml(prepErr?.message || String(prepErr)), false, 'fail_dialog');
        toggleAiGenAnimation(false);
        enableChat();
        return false;
    }

    if (shouldStream) {
        return geminiStreamChat(data);
    }

    let geminiEndpoint = (endpoint || PLATFORM_DATA.google.endpoint)
        .replaceAll('{{model}}', encodeURIComponent(geminiModel))
        .replaceAll('{{api_key}}', encodeURIComponent(api_key))
        .replaceAll('{{gen_mode}}', 'generateContent');

    currentAbortController = new AbortController();
    let invalidKey = false;
    let awaitingTool = false;

    try {
        const response = await fetch(geminiEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
            signal: currentAbortController.signal
        });
        const resData = await response.json();

        if (!response.ok || resData.error) {
            const msg = resData?.error?.message || `HTTP ${response.status}`;
            if (/API key not valid/i.test(msg)) invalidKey = true;
            addWarning(OrionSecurity.escapeHtml(msg), false, 'fail_dialog');
            await removeLastMessage();
            return;
        }

        const toolCall = OrionProviders.extractToolCall(resData, 'google');
        const extracted = OrionProviders.extractNonStreamResponse(resData, 'google');

        if (toolCall) {
            pre_function_text = extracted.text;
            awaitingTool = true;
            await toolHandle(toolCall);
            return;
        }

        if (extracted.text || extracted.reasoning) {
            await addConversation('assistant', extracted.text || ' ', true, true, extracted.reasoning);
        } else {
            addWarning('Error: Unexpected empty response from Gemini.', true, 'fail_dialog');
        }

        if (extracted.finishReason && extracted.finishReason !== 'STOP') {
            addWarning('finishReason: ' + OrionSecurity.escapeHtml(extracted.finishReason), false, 'fail_dialog');
        }
    } catch (error) {
        if (error.name === 'AbortError') {
            addWarning('Generation stopped.', true);
        } else {
            addWarning('Error: ' + OrionSecurity.escapeHtml(error.message || String(error)), false);
            await removeLastMessage();
        }
    } finally {
        currentAbortController = null;
        if (!awaitingTool) {
            toggleAiGenAnimation(false);
            enableChat();
        }
        if (invalidKey) setApiKeyDialog();
    }
}

async function geminiStreamChat(data) {
    const endpointStream = (endpoint || PLATFORM_DATA.google.endpoint)
        .replaceAll('{{model}}', encodeURIComponent(model))
        .replaceAll('{{gen_mode}}', 'streamGenerateContent')
        .replaceAll('{{api_key}}', encodeURIComponent(api_key) + '&alt=sse');

    currentAbortController = new AbortController();
    const parser = new OrionProviders.SSEStreamParser('google');
    let botMessageDiv = null;
    let firstResponse = true;
    let rafPending = false;
    let rafId = null;
    let streamEnded = false;
    let invalidKey = false;

    function renderPartial(force = false) {
        rafPending = false;
        rafId = null;
        if (!botMessageDiv || (streamEnded && !force)) return;
        botMessageDiv.innerHTML = formatMessageHtml('assistant', parser.story, parser.reasoning);
        highlightElementBlocks(botMessageDiv);
        if (firstResponse) {
            firstResponse = false;
            if (!userScrolledUp) botMessageDiv.scrollIntoView({ block: 'end' });
        }
    }

    try {
        const res = await fetch(endpointStream, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
            signal: currentAbortController.signal
        });

        if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            const errMsg = errJson?.error?.message || `HTTP ${res.status}`;
            if (/API key not valid/i.test(errMsg)) invalidKey = true;
            addWarning(OrionSecurity.escapeHtml(errMsg), false, 'fail_dialog');
            await removeLastMessage();
            return;
        }

        const chatContainer = document.querySelector('#chat-messages');
        botMessageDiv = document.createElement('div');
        botMessageDiv.classList.add('message', 'bot');
        chatContainer.append(botMessageDiv);

        const reader = res.body.getReader();
        while (true) {
            const { done, value } = await reader.read();
            if (done) {
                parser.flush();
                break;
            }
            parser.pushChunk(value);
            if (!rafPending && (parser.story || parser.reasoning)) {
                rafPending = true;
                rafId = requestAnimationFrame(() => renderPartial(false));
            }
        }

        streamEnded = true;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        renderPartial(true);
        if (parser.groundingHtml && botMessageDiv) {
            const gWrap = document.createElement('div');
            gWrap.className = 'grounding_wrap';
            gWrap.innerHTML = OrionSecurity.sanitizeHtml(parser.groundingHtml);
            botMessageDiv.appendChild(gWrap);
        }

        if (parser.story || parser.reasoning) {
            await addConversation('assistant', parser.story || ' ', false, false, parser.reasoning);
        }

        for (const reason of parser.finishReasons) {
            addWarning('finishReason: ' + OrionSecurity.escapeHtml(reason), false, 'fail_dialog');
        }
    } catch (error) {
        streamEnded = true;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (error.name === 'AbortError') {
            if (parser.story || parser.reasoning) {
                renderPartial(true);
                await addConversation('assistant', parser.story || ' ', false, false, parser.reasoning);
            }
            addWarning('Generation stopped.', true);
        } else {
            console.error('Gemini stream error:', error);
            addWarning('Error: ' + OrionSecurity.escapeHtml(error.message || String(error)), false);
        }
    } finally {
        currentAbortController = null;
        toggleAiGenAnimation(false);
        enableChat();
        if (invalidKey) setApiKeyDialog();
    }
}

async function streamChat(can_use_tools = true) {
    if (!endpoint && chosen_platform && PLATFORM_DATA[chosen_platform]) {
        endpoint = PLATFORM_DATA[chosen_platform].endpoint;
    }
    if (!endpoint || !chosen_platform) {
        setOptions();
        toggleAiGenAnimation(false);
        await removeLastMessage();
        enableChat();
        return false;
    }

    let botMessageDiv = null;
    let firstResponse = true;
    let rafPending = false;
    let rafId = null;
    let streamEnded = false;
    let awaitingTool = false;
    let parser = new OrionProviders.SSEStreamParser(chosen_platform);

    function renderPartial(force = false) {
        rafPending = false;
        rafId = null;
        if (!botMessageDiv || (streamEnded && !force)) return;
        botMessageDiv.innerHTML = formatMessageHtml('assistant', parser.story, parser.reasoning);
        highlightElementBlocks(botMessageDiv);
        if (firstResponse) {
            firstResponse = false;
            if (!userScrolledUp) botMessageDiv.scrollIntoView({ block: 'end' });
        }
    }

    try {
        addFileToPrompt();
        last_user_input = conversations.messages[conversations.messages.length - 1]?.content || '';
        const cmdPrompt = commandManager(last_user_input);
        const toolName = whichTool(last_user_input);
        const needsTool = can_use_tools && needToolUse(last_user_input);

        const attachmentObj = base64String ? { base64String, mimeType } : null;
        if (attachmentObj && !mimeType.startsWith('image/') && !(chosen_platform === 'anthropic' && mimeType === 'application/pdf')) {
            addWarning(`Provider "${PLATFORM_DATA[chosen_platform]?.name || chosen_platform}" may not support binary ${mimeType} uploads directly.`, true);
        }

        const { data, activeTool } = OrionProviders.buildStreamPayload({
            platformId: chosen_platform,
            model,
            messages: conversations.messages,
            systemPrompt: getSystemPrompt(),
            attachment: attachmentObj,
            lastUserInput: last_user_input,
            cmdPrompt,
            allowToolUse: can_use_tools,
            needsTool,
            toolName,
            toolsList: tools_list,
            genParams: OrionProviders.getGenerationParams(),
            stripCommandFn: stripCommand
        });

        base64String = '';
        mimeType = '';
        attachedFileName = '';
        attachedFileSize = 0;
        updateAttachmentPreview();

        const headers = OrionProviders.buildHeaders(chosen_platform, api_key);
        endpoint = getEndpoint() || endpoint;
        if (!endpoint) {
            throw new Error('Provider chat endpoint is not configured.');
        }
        currentAbortController = new AbortController();

        const response = await fetch(endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify(data),
            signal: currentAbortController.signal
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            const code = errData.code ?? errData.error?.code ?? errData.error?.message ?? errData.message ?? `HTTP ${response.status}`;
            addWarning(OrionSecurity.escapeHtml(typeof code === 'string' ? code : JSON.stringify(errData)), false, 'fail_dialog');
            await removeLastMessage();
            if (['wrong_api_key', 'invalid_api_key', 'invalid x-api-key', 'invalid api token'].includes(code)) {
                setApiKeyDialog();
            }
            return false;
        }

        if (!data.stream || activeTool) {
            const jsonData = await response.json();
            const toolCall = OrionProviders.extractToolCall(jsonData, chosen_platform);
            if (toolCall) {
                awaitingTool = true;
                toggleAiGenAnimation(false);
                await toolHandle(toolCall);
                return true;
            }
            const extracted = OrionProviders.extractNonStreamResponse(jsonData, chosen_platform);
            if (extracted.text || extracted.reasoning) {
                await addConversation('assistant', extracted.text || ' ', true, true, extracted.reasoning);
            } else {
                addWarning('Unexpected empty response.', true, 'fail_dialog');
            }
            return true;
        }

        const chatContainer = document.querySelector('#chat-messages');
        botMessageDiv = document.createElement('div');
        botMessageDiv.classList.add('message', 'bot');
        chatContainer.append(botMessageDiv);

        const cloned = response.clone();
        const reader = response.body.getReader();

        while (true) {
            const { done, value } = await reader.read();
            if (done) {
                parser.flush();
                break;
            }
            parser.pushChunk(value);
            if (!rafPending && (parser.story || parser.reasoning)) {
                rafPending = true;
                rafId = requestAnimationFrame(() => renderPartial(false));
            }
        }

        streamEnded = true;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }

        if (!parser.story && !parser.reasoning) {
            // Fallback for non-SSE JSON responses
            botMessageDiv.remove();
            const jsonData = await cloned.json().catch(() => null);
            if (jsonData) {
                const toolCall = OrionProviders.extractToolCall(jsonData, chosen_platform);
                if (toolCall) {
                    awaitingTool = true;
                    toggleAiGenAnimation(false);
                    await toolHandle(toolCall);
                    return true;
                }
                const extracted = OrionProviders.extractNonStreamResponse(jsonData, chosen_platform);
                if (extracted.text || extracted.reasoning) {
                    await addConversation('assistant', extracted.text || ' ', true, true, extracted.reasoning);
                }
            }
        } else {
            renderPartial(true);
            await addConversation('assistant', parser.story || ' ', false, false, parser.reasoning);
        }
    } catch (error) {
        streamEnded = true;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (error.name === 'AbortError') {
            if (parser.story || parser.reasoning) {
                renderPartial(true);
                await addConversation('assistant', parser.story || ' ', false, false, parser.reasoning);
            }
            addWarning('Generation stopped.', true);
        } else {
            console.error('Stream error:', error);
            addWarning(OrionSecurity.escapeHtml(error.message || String(error)), false);
        }
    } finally {
        currentAbortController = null;
        if (!awaitingTool) {
            enableChat();
            toggleAiGenAnimation(false);
        }
    }
    return true;
}

// Add text/code file content directly into user prompt as a fenced code block
function addFileToPrompt() {
    if (!base64String) return false;

    const geminiSupported = [
        'application/pdf', 'application/x-javascript', 'text/javascript',
        'application/x-python', 'text/x-python', 'text/plain', 'text/html',
        'text/css', 'text/md', 'text/csv', 'text/xml', 'text/rtf'
    ];

    if (chosen_platform === 'google' && geminiSupported.includes(mimeType)) {
        return false;
    }

    const mime = (mimeType.split('/')[0] || '').toLowerCase();
    const subtype = (mimeType.split('/')[1] || '').toLowerCase();
    if (subtype === 'pdf' || ['audio', 'video', 'image'].includes(mime)) {
        return false;
    }

    try {
        const rawB64 = base64String.split(',')[1] || '';
        const binStr = atob(rawB64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const decodedText = new TextDecoder('utf-8').decode(bytes);

        if (decodedText.trim().length > 0 && conversations.messages.length > 0) {
            const idx = conversations.messages.length - 1;
            const current = conversations.messages[idx].content || '';
            const fenceLang = subtype.replace(/[^a-z0-9]/gi, '') || 'text';
            const fileHeader = attachedFileName ? `File: \`${attachedFileName}\`\n` : '';
            const nextContent = `${current}\n\n${fileHeader}\`\`\`${fenceLang}\n${decodedText}\n\`\`\``;
            conversations.messages[idx].content = nextContent;

            const userEls = document.querySelectorAll('.message.user');
            const lastUserEl = userEls[userEls.length - 1];
            if (lastUserEl) {
                lastUserEl.innerHTML = formatMessageHtml('user', nextContent, '');
                attachMessageActions(lastUserEl, idx, 'user', conversations.messages[idx]);
                decorateRenderedMessage(lastUserEl);
            }
        }
    } catch (err) {
        console.warn('Could not decode attached text file:', err);
    }

    base64String = '';
    mimeType = '';
    attachedFileName = '';
    attachedFileSize = 0;
    updateAttachmentPreview();
    return true;
}

function handleSelectedFile(file) {
    if (!file) return;
    mimeType = file.type || 'application/octet-stream';
    attachedFileName = file.name || 'file';
    attachedFileSize = file.size || 0;
    const reader = new FileReader();
    reader.onload = function (event) {
        base64String = event.target.result;
        updateAttachmentPreview();
    };
    reader.readAsDataURL(file);
}

function detectAttachment() {
    const fileInput = document.getElementById('fileInput');
    if (fileInput) {
        fileInput.addEventListener('change', () => {
            if (fileInput.files.length > 0) {
                handleSelectedFile(fileInput.files[0]);
            }
        });
    }

    // Drag and drop on chat area
    const chatPane = document.querySelector('.chat');
    if (chatPane) {
        chatPane.addEventListener('dragover', (e) => {
            e.preventDefault();
            chatPane.classList.add('drag_over');
        });
        chatPane.addEventListener('dragleave', () => {
            chatPane.classList.remove('drag_over');
        });
        chatPane.addEventListener('drop', (e) => {
            e.preventDefault();
            chatPane.classList.remove('drag_over');
            const file = e.dataTransfer?.files?.[0];
            if (file) handleSelectedFile(file);
        });
    }
}
detectAttachment();

async function geminiUploadImage() {
    if (!base64String) return false;
    const md5Value = MD5(base64String);
    const uploadDate = localStorage.getItem(md5Value);
    if (uploadDate) {
        const hours = Math.floor((Date.now() - parseInt(uploadDate, 10)) / 3600000);
        if (hours < 48) {
            const cachedUri = localStorage.getItem('file_' + md5Value);
            if (cachedUri) return cachedUri;
        }
    }

    try {
        const baseUrl = 'https://generativelanguage.googleapis.com';
        const parsedMime = base64String.substring(base64String.indexOf(':') + 1, base64String.indexOf(';'));
        const byteChars = atob(base64String.split(',')[1]);
        const byteArray = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) byteArray[i] = byteChars.charCodeAt(i);
        const imgBlob = new Blob([byteArray], { type: parsedMime });

        const startRes = await fetch(`${baseUrl}/upload/v1beta/files?key=${encodeURIComponent(api_key)}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Goog-Upload-Protocol': 'resumable',
                'X-Goog-Upload-Command': 'start',
                'X-Goog-Upload-Header-Content-Length': String(imgBlob.size),
                'X-Goog-Upload-Header-Content-Type': imgBlob.type
            },
            body: JSON.stringify({ file: { display_name: attachedFileName || 'upload' } })
        });
        const uploadUrl = startRes.headers.get('X-Goog-Upload-URL');
        if (!uploadUrl) return false;

        const uploadRes = await fetch(uploadUrl, {
            method: 'POST',
            headers: {
                'Content-Length': String(imgBlob.size),
                'X-Goog-Upload-Offset': '0',
                'X-Goog-Upload-Command': 'upload, finalize'
            },
            body: imgBlob
        });
        const fileInfo = await uploadRes.json();
        const fileUri = fileInfo?.file?.uri;
        if (!fileUri) return false;

        let fileState = fileInfo?.file?.state || '';
        const startTime = Date.now();
        while (fileState !== 'ACTIVE') {
            const statusRes = await fetch(`${fileUri}?key=${encodeURIComponent(api_key)}`);
            const statusJson = await statusRes.json();
            fileState = statusJson.state || '';
            if (fileState === 'ACTIVE') break;
            if ((Date.now() - startTime) / 1000 > 180) {
                addWarning('Upload is taking too much time. Try again later.', false);
                break;
            }
            await delay(3000);
        }

        localStorage.setItem('file_' + md5Value, fileUri);
        localStorage.setItem(md5Value, String(Date.now()));
        return fileUri;
    } catch (error) {
        console.error('Gemini file upload error:', error);
        return false;
    }
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function setApiKey() {
    const el = document.querySelector('#set_api_key');
    if (el) {
        api_key = el.value.trim();
        if (api_key.length > 0) {
            localStorage.setItem(`${chosen_platform}.api_key`, api_key);
            closeDialogs();
            createDialog('Saved with success!', 4);
        } else {
            addWarning('Please enter a valid API key.', true, 'fail_dialog');
        }
    }
}

function setApiKeyDialog() {
    const platformName = PLATFORM_DATA[chosen_platform]?.name || chosen_platform;
    const cnt = `
        <div>Enter your API key for <strong>${OrionSecurity.escapeHtml(platformName)}</strong>!</div>
        <div class="pwd_wrap">
            <input id="set_api_key" type="text" class="masked_secret" data-secret-mask="1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="Your API key">
            <button type="button" class="toggle_pwd_btn" onclick="togglePasswordField('set_api_key', this)">Show</button>
        </div>
        <button type="button" onclick="setApiKey()">Save</button>
        <div><p>Your API key is stored locally in your browser.</p></div>`;
    createDialog(cnt, 0, 'setApiDialog');
}

function togglePasswordField(inputIdOrEl, btn) {
    const el = typeof inputIdOrEl === 'string' ? document.getElementById(inputIdOrEl) : inputIdOrEl;
    if (!el) return;
    if (el.dataset.secretMask === '1') {
        if (el.classList.contains('masked_secret')) {
            el.classList.remove('masked_secret');
            if (btn) btn.textContent = 'Hide';
        } else {
            el.classList.add('masked_secret');
            if (btn) btn.textContent = 'Show';
        }
        return;
    }
    if (el.type === 'password') {
        el.type = 'text';
        if (btn) btn.textContent = 'Hide';
    } else {
        el.type = 'password';
        if (btn) btn.textContent = 'Show';
    }
}

function ragEndpointDialog() {
    const useRag = localStorage.getItem('use_rag_endpoint');
    const savedEndpoint = localStorage.getItem('rag_endpoint') || '';
    const disableBlock = (useRag === 'yes' || useRag == null)
        ? `<div><p><b class="beta_warning">Warning</b> If you no longer wish to use or see this alert, click disable.</p>
           <button type="button" onclick="disableRag()">Disable</button></div>`
        : '';
    const cnt = `
        <div><p>Configure an endpoint for advanced search.</p></div>
        <input id="set_rag_endpoint" type="url" name="set_rag_endpoint" value="${OrionSecurity.escapeAttr(savedEndpoint)}" placeholder="RAG endpoint">
        <button type="button" onclick="saveRagEndpoint()">Activate</button>
        <div>
            ${disableBlock}
            <p>Learn more: <a target="_blank" rel="noopener" href="https://github.com/EliasPereirah/BrowserChat#rag-endpoint">RAG endpoint</a></p>
        </div>`;
    createDialog(cnt, 0, 'optionsDialog');
}

function disableRag() {
    localStorage.setItem('use_rag_endpoint', 'no');
    closeDialogs();
}

function saveRagEndpoint() {
    const inputEl = document.querySelector('#set_rag_endpoint');
    if (inputEl && inputEl.value.trim()) {
        localStorage.setItem('rag_endpoint', inputEl.value.trim());
        localStorage.setItem('use_rag_endpoint', 'yes');
    }
    closeDialogs();
}

const MODEL_USAGE_STORAGE_KEY = 'model_usage_counts';

function getModelUsageMap() {
    try {
        const raw = localStorage.getItem(MODEL_USAGE_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function saveModelUsageMap(map) {
    try {
        localStorage.setItem(MODEL_USAGE_STORAGE_KEY, JSON.stringify(map));
    } catch {
        // ignore storage quota errors
    }
}

function makeModelUsageKey(platformId, modelId) {
    return `${platformId}::${modelId}`;
}

function recordModelUsage(platformId, modelId, weight = 1) {
    if (!platformId || !modelId) return;
    const map = getModelUsageMap();
    const key = makeModelUsageKey(platformId, modelId);
    const prev = map[key] || { platform: platformId, model: modelId, count: 0, lastUsed: 0 };
    map[key] = {
        platform: platformId,
        model: modelId,
        count: (Number(prev.count) || 0) + weight,
        lastUsed: Date.now()
    };
    saveModelUsageMap(map);
}

function getModelUsageEntry(platformId, modelId) {
    const map = getModelUsageMap();
    const entry = map[makeModelUsageKey(platformId, modelId)];
    if (!entry) return { count: 0, lastUsed: 0 };
    return {
        count: Number(entry.count) || 0,
        lastUsed: Number(entry.lastUsed) || 0
    };
}

async function seedModelUsageFromHistory() {
    if (localStorage.getItem(MODEL_USAGE_STORAGE_KEY) !== null) return;
    try {
        const summaries = await OrionDB.listChatSummaries();
        const map = {};
        for (const chat of summaries) {
            if (!chat.platform || !chat.model) continue;
            const key = makeModelUsageKey(chat.platform, chat.model);
            const weight = Math.max(1, Number(chat.messageCount) || 1);
            if (!map[key]) {
                map[key] = {
                    platform: chat.platform,
                    model: chat.model,
                    count: 0,
                    lastUsed: Number(chat.last_interact) || 0
                };
            }
            map[key].count += weight;
            if ((Number(chat.last_interact) || 0) > map[key].lastUsed) {
                map[key].lastUsed = Number(chat.last_interact) || 0;
            }
        }
        saveModelUsageMap(map);
    } catch {
        // ignore
    }
}

function getMostUsedAvailableModels(limit = 8) {
    const map = getModelUsageMap();
    const available = [];
    for (const entry of Object.values(map)) {
        if (!entry || !entry.platform || !entry.model) continue;
        const pdata = PLATFORM_DATA[entry.platform];
        if (!pdata || !Array.isArray(pdata.models)) continue;
        if (!pdata.models.includes(entry.model)) continue;
        if ((Number(entry.count) || 0) <= 0) continue;
        available.push({
            platform: entry.platform,
            model: entry.model,
            providerName: pdata.name || entry.platform,
            count: Number(entry.count) || 0,
            lastUsed: Number(entry.lastUsed) || 0
        });
    }
    available.sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return b.lastUsed - a.lastUsed;
    });
    return available.slice(0, limit);
}

function sortModelsForProvider(platformId, models) {
    const list = Array.isArray(models) ? [...models] : [];
    const map = getModelUsageMap();
    const withIndex = list.map((m, idx) => {
        const entry = map[makeModelUsageKey(platformId, m)];
        return {
            model: m,
            idx,
            count: Number(entry?.count) || 0,
            lastUsed: Number(entry?.lastUsed) || 0
        };
    });
    withIndex.sort((a, b) => {
        if ((a.count > 0) !== (b.count > 0)) return a.count > 0 ? -1 : 1;
        if (b.count !== a.count) return b.count - a.count;
        if (b.lastUsed !== a.lastUsed) return b.lastUsed - a.lastUsed;
        return a.idx - b.idx;
    });
    return withIndex.map(x => x.model);
}

function getSelectedPickerModel() {
    const p = document.getElementById('selected_platform_input')?.value?.trim() || '';
    const m = document.getElementById('selected_model_input')?.value?.trim() || '';
    return { platform: p, model: m };
}

function renderPlatformSelectHtml() {
    const esc = OrionSecurity.escapeHtml;
    const escAttr = OrionSecurity.escapeAttr;
    const hasCurrent = Boolean(chosen_platform && model && PLATFORM_DATA[chosen_platform]);
    const initPlatform = hasCurrent ? chosen_platform : '';
    const initModel = hasCurrent ? model : '';
    const triggerLabel = hasCurrent
        ? `${PLATFORM_DATA[chosen_platform]?.name || chosen_platform} · ${model}`
        : 'Select a provider & model';

    return `
        <div id="model_picker" class="model_picker">
            <input type="hidden" id="selected_platform_input" value="${escAttr(initPlatform)}">
            <input type="hidden" id="selected_model_input" value="${escAttr(initModel)}">
            <div class="model_select_row">
                <button type="button" id="model_picker_trigger" class="model_picker_trigger" aria-expanded="false">
                    <span class="model_picker_trigger_text">${esc(triggerLabel)}</span>
                    <span class="model_picker_caret">▾</span>
                </button>
                <button type="button" id="fetch_models_btn" class="more_opt_btn" title="Fetch live models from selected provider">↻ Fetch</button>
            </div>
            <div id="model_picker_panel" class="model_picker_panel ds_none">
                <input type="text" id="model_picker_search" class="model_picker_search" placeholder="Search model or provider..." autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other">
                <div id="model_picker_list" class="model_picker_list"></div>
            </div>
        </div>`;
}

function setOptions() {
    closeDialogs();
    const esc = OrionSecurity.escapeHtml;
    const escAttr = OrionSecurity.escapeAttr;
    const systemPrompt = localStorage.getItem('system_prompt') || '';

    let promptsOptions = '';
    if (typeof all_prompts !== 'undefined') {
        promptsOptions += '<select name="prompt"><option selected="selected" disabled="disabled">Awesome Prompts</option>';
        all_prompts.forEach((p, idx) => {
            const byUser = p.by_user ? `class="by_user" data-created_time="${escAttr(p.created_time)}"` : '';
            promptsOptions += `<option ${byUser} id="prompt_id${idx}" value="${escAttr(p.prompt)}">${esc(p.act)}</option>`;
        });
        promptsOptions += '</select>';
    }

    const pNameActive = chosen_platform ? (PLATFORM_DATA[chosen_platform]?.name || chosen_platform) : '';
    const platformInfo = chosen_platform && model
        ? `<p class="platform_info">Active: <b>${esc(model)}</b> from <b>${esc(pNameActive)}</b></p>`
        : `<p class="platform_info">No active model selected yet.</p>`;

    const cnt = `
        <div>
            <p>Choose a Model</p>
            ${renderPlatformSelectHtml()}
            <div class="pwd_wrap">
                <input id="opt_api_key" type="text" class="masked_secret" data-secret-mask="1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="API Key (if not defined yet)">
                <button type="button" class="toggle_pwd_btn" onclick="togglePasswordField('opt_api_key', this)">Show</button>
            </div>
            <button type="button" id="save_api_key_btn" class="save_model">Save API Key</button>
            ${platformInfo}
        </div>
        <hr>
        <div>
            <strong>System Prompt</strong> <small>(supports <code>{{date}}</code> &amp; <code>{{lang}}</code>)</small>
            ${promptsOptions}
            <input id="prompt_name" type="text" name="prompt_name" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="Name your prompt">
            <textarea class="system_prompt" placeholder="(Optional) How the AI should respond?">${esc(systemPrompt)}</textarea>
            <button type="button" onclick="savePrompt()" class="save_prompt">Save Prompt</button>
            <button type="button" id="delete_prompt">Delete Prompt</button>
            <br>
            <div class="options_btn_grid">
                <button type="button" class="more_opt_btn" onclick="addModelsOptions()">Add Models</button>
                <button type="button" class="more_opt_btn" onclick="openGenerationParamsDialog()">Parameters</button>
                <button type="button" class="more_opt_btn" onclick="openCustomProvidersDialog()">Custom Providers</button>
                <button type="button" class="plugin_opt_btn" onclick="pluginOptions()">Plugins</button>
                <button type="button" class="more_opt_btn" onclick="moreOptions()">More Options</button>
                <button type="button" class="more_opt_btn" onclick="dialogFileSearchTool()">File Search</button>
                <button type="button" class="more_opt_btn" onclick="dialogSetYouTubeCaptionApiEndpoint()">YouTube Captions</button>
            </div>
        </div>`;

    createDialog(cnt, 0, 'optionsDialog');

    const pickerTrigger = document.getElementById('model_picker_trigger');
    const pickerPanel = document.getElementById('model_picker_panel');
    const pickerSearch = document.getElementById('model_picker_search');
    const pickerList = document.getElementById('model_picker_list');
    const hiddenPlatform = document.getElementById('selected_platform_input');
    const hiddenModel = document.getElementById('selected_model_input');
    const apiKeyInput = document.getElementById('opt_api_key');

    let expandedPlatform = null;
    let focusedPlatform = hiddenPlatform?.value || chosen_platform || '';
    const transientFetchedModels = {};
    const transientFetchedDates = {};

    function updateApiKeyPlaceholder(platformId) {
        if (!apiKeyInput) return;
        if (!platformId) {
            apiKeyInput.placeholder = 'API Key (if not defined yet)';
            return;
        }
        const pName = PLATFORM_DATA[platformId]?.name || platformId;
        if (platformId === 'ollama') {
            apiKeyInput.placeholder = 'API Key (not required for local Ollama)';
            return;
        }
        const savedKey = localStorage.getItem(`${platformId}.api_key`);
        apiKeyInput.placeholder = savedKey
            ? `API Key for ${pName} (saved — enter new to replace)`
            : `API Key for ${pName}`;
    }

    function updateFetchButtonHint() {
        const btn = document.getElementById('fetch_models_btn');
        if (!btn) return;
        const target = expandedPlatform || focusedPlatform || chosen_platform;
        const pName = target ? (PLATFORM_DATA[target]?.name || target) : '';
        btn.title = pName ? `Fetch live models from ${pName}` : 'Select a provider first to fetch models';
    }

    function setPanelOpen(open) {
        if (!pickerPanel || !pickerTrigger) return;
        pickerPanel.classList.toggle('ds_none', !open);
        pickerTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
        const caret = pickerTrigger.querySelector('.model_picker_caret');
        if (caret) caret.textContent = open ? '▴' : '▾';
        if (open) {
            renderPickerItems();
        }
    }

    function selectModelFromPicker(platformId, modelId) {
        if (!hiddenPlatform || !hiddenModel || !pickerTrigger) return;
        hiddenPlatform.value = platformId;
        hiddenModel.value = modelId;
        focusedPlatform = platformId;
        const pName = PLATFORM_DATA[platformId]?.name || platformId;
        const txtEl = pickerTrigger.querySelector('.model_picker_trigger_text');
        if (txtEl) txtEl.textContent = `${pName} · ${modelId}`;
        saveModel({ auto: true });
        updateApiKeyPlaceholder(platformId);
        updateFetchButtonHint();
        setPanelOpen(false);
    }

    function createModelRowButton(platformId, modelId, options = {}) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'model_option_item';
        const isSelected = hiddenPlatform?.value === platformId && hiddenModel?.value === modelId;
        if (isSelected) btn.classList.add('selected');

        const nameSpan = document.createElement('span');
        nameSpan.className = 'model_option_name';
        nameSpan.textContent = modelId;
        btn.appendChild(nameSpan);

        if (options.showProvider) {
            const badge = document.createElement('span');
            badge.className = 'model_provider_pill';
            badge.textContent = options.providerName || platformId;
            btn.appendChild(badge);
        } else if (options.createdMs > 0) {
            const isoDate = new Date(options.createdMs).toISOString().slice(0, 10);
            const dateBadge = document.createElement('span');
            dateBadge.className = 'model_date_pill';
            dateBadge.title = `Created: ${isoDate}`;
            dateBadge.textContent = isoDate;
            btn.appendChild(dateBadge);
        } else if (options.usageCount > 0) {
            const usedBadge = document.createElement('span');
            usedBadge.className = 'model_used_pill';
            usedBadge.title = `Used ${options.usageCount} time(s)`;
            usedBadge.textContent = '★';
            btn.appendChild(usedBadge);
        }

        btn.onclick = () => selectModelFromPicker(platformId, modelId);
        return btn;
    }

    function renderPickerItems() {
        if (!pickerList) return;
        pickerList.innerHTML = '';
        const query = (pickerSearch?.value || '').trim().toLowerCase();

        // 1. Most Used available models at the top
        const mostUsed = getMostUsedAvailableModels(8).filter(item => {
            if (!query) return true;
            return item.model.toLowerCase().includes(query) || item.providerName.toLowerCase().includes(query);
        });

        if (mostUsed.length > 0) {
            const secTitle = document.createElement('div');
            secTitle.className = 'model_picker_section_title';
            secTitle.textContent = '★ Most Used';
            pickerList.appendChild(secTitle);

            const mostUsedWrap = document.createElement('div');
            mostUsedWrap.className = 'most_used_models_list';
            for (const item of mostUsed) {
                mostUsedWrap.appendChild(createModelRowButton(item.platform, item.model, {
                    showProvider: true,
                    providerName: item.providerName,
                    usageCount: item.count
                }));
            }
            pickerList.appendChild(mostUsedWrap);
        }

        // 2. Providers (collapsed by default; click a provider to expand its models)
        const provTitle = document.createElement('div');
        provTitle.className = 'model_picker_section_title';
        provTitle.textContent = 'Providers';
        pickerList.appendChild(provTitle);

        let renderedProviders = 0;
        for (const [pid, pdata] of Object.entries(PLATFORM_DATA)) {
            const pName = pdata.name || pid;
            const savedModels = sortModelsForProvider(pid, pdata.models || []);
            const rawTransient = Array.isArray(transientFetchedModels[pid]) ? transientFetchedModels[pid] : [];
            const fetchedOnlyModels = rawTransient.filter(m => !savedModels.includes(m));

            const providerMatchesQuery = !query || pName.toLowerCase().includes(query) || pid.toLowerCase().includes(query);
            const matchingSaved = query
                ? (providerMatchesQuery ? savedModels : savedModels.filter(m => m.toLowerCase().includes(query)))
                : savedModels;
            const matchingFetched = query
                ? (providerMatchesQuery ? fetchedOnlyModels : fetchedOnlyModels.filter(m => m.toLowerCase().includes(query)))
                : fetchedOnlyModels;
            const totalMatching = matchingSaved.length + matchingFetched.length;

            if (query && !providerMatchesQuery && totalMatching === 0) {
                continue;
            }
            renderedProviders++;

            const hasAnyModelMatch = savedModels.some(m => m.toLowerCase().includes(query))
                || fetchedOnlyModels.some(m => m.toLowerCase().includes(query));
            const isExpanded = query
                ? (totalMatching > 0 && (expandedPlatform === pid || !providerMatchesQuery || hasAnyModelMatch))
                : expandedPlatform === pid;

            const group = document.createElement('div');
            group.className = 'provider_group' + (isExpanded ? ' expanded' : '');

            const headerBtn = document.createElement('button');
            headerBtn.type = 'button';
            headerBtn.className = 'provider_group_header';
            if (focusedPlatform === pid || hiddenPlatform?.value === pid) {
                headerBtn.classList.add('active_provider');
            }

            const arrow = document.createElement('span');
            arrow.className = 'provider_arrow';
            arrow.textContent = isExpanded ? '▾' : '▸';

            const label = document.createElement('span');
            label.className = 'provider_name';
            label.textContent = pName;

            const countBadge = document.createElement('span');
            countBadge.className = 'provider_count_badge';
            countBadge.textContent = matchingFetched.length > 0
                ? `${matchingSaved.length} + ${matchingFetched.length}`
                : String(matchingSaved.length);

            headerBtn.append(arrow, label, countBadge);
            headerBtn.onclick = () => {
                expandedPlatform = expandedPlatform === pid ? null : pid;
                focusedPlatform = pid;
                updateApiKeyPlaceholder(pid);
                updateFetchButtonHint();
                renderPickerItems();
            };
            group.appendChild(headerBtn);

            if (isExpanded) {
                const modelsWrap = document.createElement('div');
                modelsWrap.className = 'provider_models_list';

                if (totalMatching === 0) {
                    const emptyRow = document.createElement('div');
                    emptyRow.className = 'provider_empty_row';
                    emptyRow.textContent = 'No models loaded.';
                    if (pdata.get_models_endpoint) {
                        const inlineFetch = document.createElement('button');
                        inlineFetch.type = 'button';
                        inlineFetch.className = 'inline_fetch_btn';
                        inlineFetch.textContent = '↻ Fetch models';
                        inlineFetch.onclick = () => triggerFetchForPlatform(pid, inlineFetch);
                        emptyRow.appendChild(inlineFetch);
                    }
                    modelsWrap.appendChild(emptyRow);
                } else {
                    for (const m of matchingSaved) {
                        const usage = getModelUsageEntry(pid, m);
                        modelsWrap.appendChild(createModelRowButton(pid, m, { usageCount: usage.count }));
                    }
                    if (matchingFetched.length > 0) {
                        const fetchedLabel = document.createElement('div');
                        fetchedLabel.className = 'fetched_subsection_title';
                        fetchedLabel.textContent = 'Fetched (select one to save)';
                        modelsWrap.appendChild(fetchedLabel);
                        for (const m of matchingFetched) {
                            const createdMs = transientFetchedDates[pid]?.[m] || 0;
                            modelsWrap.appendChild(createModelRowButton(pid, m, { usageCount: 0, createdMs }));
                        }
                    }
                }
                group.appendChild(modelsWrap);
            }

            pickerList.appendChild(group);
        }

        if (renderedProviders === 0 && mostUsed.length === 0) {
            const noRes = document.createElement('div');
            noRes.className = 'provider_empty_row';
            noRes.textContent = 'No matching models found.';
            pickerList.appendChild(noRes);
        }
    }

    async function triggerFetchForPlatform(targetPlatform, btnEl) {
        const enteredKey = document.querySelector('#opt_api_key')?.value.trim();
        if (!targetPlatform) {
            addWarning('Expand/select a provider first before fetching models.', true, 'fail_dialog');
            return;
        }
        const origText = btnEl ? btnEl.textContent : '';
        if (btnEl) {
            btnEl.disabled = true;
            btnEl.textContent = '...';
        }
        try {
            const list = await OrionProviders.fetchProviderModels(targetPlatform, enteredKey, { textOnly: true });
            transientFetchedModels[targetPlatform] = list;
            transientFetchedDates[targetPlatform] = list.createdMap || {};
            const filteredNote = list.filteredOutCount > 0 ? ` (${list.filteredOutCount} non-text filtered)` : '';
            addWarning(`Found ${list.length} models for ${PLATFORM_DATA[targetPlatform].name}${filteredNote} — select one to save.`, true, 'success_dialog');
            expandedPlatform = targetPlatform;
            focusedPlatform = targetPlatform;
            updateFetchButtonHint();
            setPanelOpen(true);
        } catch (err) {
            addWarning('Fetch models failed: ' + esc(err.message), false, 'fail_dialog');
        } finally {
            if (btnEl) {
                btnEl.disabled = false;
                btnEl.textContent = origText || '↻ Fetch';
            }
        }
    }

    window._onModelSaved = () => {
        for (const k of Object.keys(transientFetchedModels)) {
            delete transientFetchedModels[k];
        }
        for (const k of Object.keys(transientFetchedDates)) {
            delete transientFetchedDates[k];
        }
        if (document.getElementById('model_picker_panel') && !document.getElementById('model_picker_panel').classList.contains('ds_none')) {
            renderPickerItems();
        }
    };

    window._refreshModelPicker = () => {
        if (document.getElementById('model_picker_panel') && !document.getElementById('model_picker_panel').classList.contains('ds_none')) {
            renderPickerItems();
        }
    };

    if (pickerTrigger) {
        pickerTrigger.onclick = () => {
            const isCurrentlyOpen = pickerPanel && !pickerPanel.classList.contains('ds_none');
            setPanelOpen(!isCurrentlyOpen);
            if (!isCurrentlyOpen && pickerSearch) {
                setTimeout(() => pickerSearch.focus(), 30);
            }
        };
    }

    if (pickerSearch) {
        pickerSearch.oninput = () => renderPickerItems();
    }

    const fetchBtn = document.getElementById('fetch_models_btn');
    if (fetchBtn) {
        fetchBtn.onclick = () => {
            const targetPlatform = expandedPlatform || focusedPlatform || hiddenPlatform?.value || chosen_platform;
            triggerFetchForPlatform(targetPlatform, fetchBtn);
        };
    }

    const saveKeyBtn = document.getElementById('save_api_key_btn');
    if (saveKeyBtn) {
        saveKeyBtn.onclick = () => {
            const targetPlatform = expandedPlatform || focusedPlatform || hiddenPlatform?.value || chosen_platform;
            const enteredKey = apiKeyInput?.value.trim() || '';
            if (!targetPlatform) {
                addWarning('Select a provider first.', true, 'fail_dialog');
                return;
            }
            if (!enteredKey) {
                addWarning('Enter an API key to save.', true, 'fail_dialog');
                return;
            }
            localStorage.setItem(`${targetPlatform}.api_key`, enteredKey);
            if (targetPlatform === chosen_platform) {
                api_key = enteredKey;
            }
            if (apiKeyInput) apiKeyInput.value = '';
            updateApiKeyPlaceholder(targetPlatform);
            const pName = PLATFORM_DATA[targetPlatform]?.name || targetPlatform;
            addWarning(`API key saved for ${esc(pName)}!`, true, 'success_dialog');
        };
    }

    if (apiKeyInput) {
        apiKeyInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveKeyBtn?.click();
            }
        });
    }

    updateApiKeyPlaceholder(focusedPlatform);
    updateFetchButtonHint();
    if (!hiddenPlatform?.value || !hiddenModel?.value) {
        setPanelOpen(true);
    }

    const sysPromptEl = document.querySelector('textarea.system_prompt');
    let lastPrompt = sysPromptEl?.value.trim() || '';
    const promptNameEl = document.querySelector('#prompt_name');

    if (sysPromptEl) {
        sysPromptEl.onkeyup = () => {
            const curr = sysPromptEl.value.trim();
            if (curr !== lastPrompt) {
                promptNameEl.style.display = 'inline-block';
                promptNameEl.setAttribute('required', 'true');
                const delBtn = document.querySelector('#delete_prompt');
                if (delBtn) delBtn.style.display = 'none';
            } else {
                promptNameEl.style.display = 'none';
                promptNameEl.value = '';
                promptNameEl.setAttribute('required', 'false');
            }
        };
    }

    const slPrompt = document.querySelector('select[name=prompt]');
    if (slPrompt) {
        slPrompt.onchange = (item) => {
            const selectedOpt = slPrompt.options[slPrompt.selectedIndex];
            const delBtn = document.querySelector('#delete_prompt');
            if (selectedOpt.getAttribute('data-created_time')) {
                if (delBtn) {
                    delBtn.style.display = 'inline-block';
                    delBtn.onclick = () => deletePrompt();
                }
            } else if (delBtn) {
                delBtn.style.display = 'none';
            }
            promptNameEl.style.display = 'none';
            promptNameEl.value = '';
            document.querySelector('.save_prompt')?.classList.add('animate');
            if (sysPromptEl) {
                sysPromptEl.value = item.target.value;
                lastPrompt = item.target.value;
            }
        };
    }
}

function openGenerationParamsDialog() {
    closeDialogs();
    const p = OrionProviders.getGenerationParams();
    const html = `
        <div class="gen_params_dialog">
            <h3>Model Generation Parameters</h3>
            <p>Leave blank to use provider defaults.</p>
            <label for="param_temp">Temperature (0.0 – 2.0)</label>
            <input id="param_temp" type="number" step="0.1" min="0" max="2" value="${OrionSecurity.escapeAttr(p.temperature)}" placeholder="Default">

            <label for="param_top_p">Top-P (0.0 – 1.0)</label>
            <input id="param_top_p" type="number" step="0.05" min="0" max="1" value="${OrionSecurity.escapeAttr(p.top_p)}" placeholder="Default">

            <label for="param_max_tokens">Max Output Tokens</label>
            <input id="param_max_tokens" type="number" step="1" min="1" value="${OrionSecurity.escapeAttr(p.max_tokens)}" placeholder="Default">

            <label for="param_reasoning">Reasoning / Thinking Effort</label>
            <select id="param_reasoning">
                <option value="" ${p.reasoning_effort === '' ? 'selected' : ''}>Provider Default</option>
                <option value="none" ${p.reasoning_effort === 'none' ? 'selected' : ''}>None</option>
                <option value="low" ${p.reasoning_effort === 'low' ? 'selected' : ''}>Low</option>
                <option value="medium" ${p.reasoning_effort === 'medium' ? 'selected' : ''}>Medium</option>
                <option value="high" ${p.reasoning_effort === 'high' ? 'selected' : ''}>High</option>
            </select>
            <div class="dialog_actions">
                <button type="button" id="save_gen_params_btn">Save Parameters</button>
                <button type="button" class="disable_btn" id="reset_gen_params_btn">Reset</button>
            </div>
        </div>`;
    createDialog(html, 0, 'optionsDialog');

    document.getElementById('save_gen_params_btn').onclick = () => {
        OrionProviders.saveGenerationParams({
            temperature: document.getElementById('param_temp').value,
            top_p: document.getElementById('param_top_p').value,
            max_tokens: document.getElementById('param_max_tokens').value,
            reasoning_effort: document.getElementById('param_reasoning').value
        });
        closeDialogs();
        addWarning('Generation parameters saved!', true, 'success_dialog');
    };
    document.getElementById('reset_gen_params_btn').onclick = () => {
        OrionProviders.saveGenerationParams({ temperature: '', top_p: '', max_tokens: '', reasoning_effort: '' });
        closeDialogs();
        addWarning('Parameters reset to defaults.', true, 'success_dialog');
    };
}

function openCustomProvidersDialog() {
    closeDialogs();
    const esc = OrionSecurity.escapeHtml;
    const escAttr = OrionSecurity.escapeAttr;
    const list = OrionProviders.getCustomProviders();

    let listHtml = '';
    if (list.length > 0) {
        listHtml = '<hr><strong>Saved Custom Providers:</strong><div class="custom_prov_list">';
        list.forEach((cp, idx) => {
            listHtml += `
                <div class="custom_prov_row">
                    <span><b>${esc(cp.name)}</b> (${esc(cp.default_model || 'no default')})</span>
                    <button type="button" class="disable_btn" data-rm-cp="${idx}">Remove</button>
                </div>`;
        });
        listHtml += '</div>';
    }

    const html = `
        <div class="custom_providers_dialog">
            <h3>Custom OpenAI-Compatible Providers</h3>
            <p>Connect LM Studio, vLLM, llama.cpp, or custom endpoints.</p>
            <input id="cp_name" type="text" autocomplete="off" data-lpignore="true" data-form-type="other" placeholder="Display Name (e.g. LM Studio)">
            <input id="cp_endpoint" type="url" autocomplete="off" data-lpignore="true" data-form-type="other" placeholder="Chat Endpoint (e.g. http://localhost:1234/v1/chat/completions)">
            <input id="cp_models_ep" type="url" autocomplete="off" data-lpignore="true" data-form-type="other" placeholder="(Optional) Models Endpoint (e.g. http://localhost:1234/v1/models)">
            <input id="cp_default_model" type="text" autocomplete="off" data-lpignore="true" data-form-type="other" placeholder="Default Model ID">
            <input id="cp_api_key" type="text" class="masked_secret" data-secret-mask="1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="(Optional) API Key">
            <button type="button" id="cp_save_btn">Add Provider</button>
            ${listHtml}
        </div>`;
    createDialog(html, 0, 'optionsDialog');

    document.getElementById('cp_save_btn').onclick = () => {
        const name = document.getElementById('cp_name').value.trim();
        const ep = document.getElementById('cp_endpoint').value.trim();
        const modelsEp = document.getElementById('cp_models_ep').value.trim();
        const defModel = document.getElementById('cp_default_model').value.trim();
        const key = document.getElementById('cp_api_key').value.trim();
        if (!name || !ep) {
            addWarning('Name and Chat Endpoint are required.', true, 'fail_dialog');
            return;
        }
        const id = 'custom_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
        const current = OrionProviders.getCustomProviders().filter(p => p.id !== id);
        current.push({ id, name, endpoint: ep, models_endpoint: modelsEp, default_model: defModel });
        OrionProviders.saveCustomProviders(current);
        if (key) localStorage.setItem(`${id}.api_key`, key);
        if (defModel) {
            chosen_platform = id;
            model = defModel;
            endpoint = ep;
            api_key = key || 'custom_key';
            localStorage.setItem('chosen_platform', id);
            localStorage.setItem('selected_model', defModel);
            localStorage.setItem('endpoint', ep);
            updateChatPlaceholder();
        }
        addWarning(`Provider "${esc(name)}" saved!`, true, 'success_dialog');
        openCustomProvidersDialog();
    };

    document.querySelectorAll('[data-rm-cp]').forEach(btn => {
        btn.onclick = () => {
            const idx = parseInt(btn.getAttribute('data-rm-cp'), 10);
            const current = OrionProviders.getCustomProviders();
            current.splice(idx, 1);
            OrionProviders.saveCustomProviders(current);
            openCustomProvidersDialog();
        };
    });
}

function loadPlugins() {
    const pluginUrl = localStorage.getItem('plugin_url');
    if (pluginUrl) {
        const sc = document.createElement('script');
        sc.src = pluginUrl.trim();
        document.body.append(sc);
    }
    const pluginCode = localStorage.getItem('plugin_code');
    if (pluginCode) {
        const scInline = document.createElement('script');
        scInline.textContent = pluginCode.trim();
        document.body.append(scInline);
    }
}

function savePlugin() {
    const urlEl = document.querySelector('#plugin_url');
    const codeEl = document.querySelector('#plugin_code');
    if (codeEl && codeEl.value.trim()) {
        localStorage.setItem('plugin_code', codeEl.value.trim());
    } else {
        localStorage.removeItem('plugin_code');
    }
    if (urlEl && urlEl.value.trim()) {
        localStorage.setItem('plugin_url', urlEl.value.trim());
    } else {
        localStorage.removeItem('plugin_url');
    }
    closeDialogs();
}

function pluginOptions() {
    closeDialogs();
    const esc = OrionSecurity.escapeHtml;
    const escAttr = OrionSecurity.escapeAttr;
    const pluginUrl = localStorage.getItem('plugin_url') || '';
    const pluginCode = localStorage.getItem('plugin_code') || '';
    const cnt = `
        <div>
            <p>Add custom functionality via JavaScript (runs in app context — use only trusted code).</p>
            <input value="${escAttr(pluginUrl)}" placeholder="JavaScript URL" type="url" id="plugin_url">
            <p>and/or code</p>
            <textarea placeholder="JavaScript code" id="plugin_code">${esc(pluginCode)}</textarea>
            <p><button type="button" onclick="savePlugin()">Save Plugin</button></p>
        </div>`;
    createDialog(cnt, 0, 'optionsDialog');
}

function moreOptions(show = 'all') {
    closeDialogs();
    const escAttr = OrionSecurity.escapeAttr;
    const audioEnabled = localStorage.getItem('audio_feature') === '1';
    const ttsProvider = localStorage.getItem('tts_provider') || (localStorage.getItem('elabs_api_key') ? 'elevenlabs' : 'browser');
    const elabsVoice = localStorage.getItem('elabs_voice_id') || 'pFZP5JQG7iQjIQuC4Bku';
    const openaiVoice = localStorage.getItem('openai_tts_voice') || 'alloy';
    const sttProvider = localStorage.getItem('stt_provider') || '';
    const sttLang = localStorage.getItem('stt_language') || '';

    const disableAudioHtml = audioEnabled
        ? `<p><b id="audio_txt_status">TTS active:</b> <button type="button" class="disable_btn" onclick="disableAudioFeature()">Disable Audio</button></p>`
        : `<p><b id="audio_txt_status">TTS disabled:</b> <button type="button" onclick="enableAudioFeature()">Enable Audio</button></p>`;

    const audioOptions = `
        <p><b>Text-to-Speech (TTS) &amp; Speech-to-Text (STT)</b></p>
        <label for="tts_provider_sel">TTS Provider:</label>
        <select id="tts_provider_sel">
            <option value="browser" ${ttsProvider === 'browser' ? 'selected' : ''}>Browser Speech (Free / Offline)</option>
            <option value="elevenlabs" ${ttsProvider === 'elevenlabs' ? 'selected' : ''}>ElevenLabs</option>
            <option value="openai" ${ttsProvider === 'openai' ? 'selected' : ''}>OpenAI TTS (uses OpenAI key)</option>
        </select>
        <div class="pwd_wrap">
            <input id="elabs_key_inp" type="text" class="masked_secret" data-secret-mask="1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="ElevenLabs API Key (if using ElevenLabs)">
            <button type="button" class="toggle_pwd_btn" onclick="togglePasswordField('elabs_key_inp', this)">Show</button>
        </div>
        <input id="elabs_voice_inp" type="text" autocomplete="off" data-lpignore="true" data-form-type="other" value="${escAttr(elabsVoice)}" placeholder="ElevenLabs Voice ID">
        <select id="openai_voice_sel">
            ${['alloy', 'nova', 'shimmer', 'echo', 'onyx', 'fable'].map(v => `<option value="${v}" ${openaiVoice === v ? 'selected' : ''}>OpenAI Voice: ${v}</option>`).join('')}
        </select>
        <label for="stt_provider_sel">STT Provider (Voice Input):</label>
        <select id="stt_provider_sel">
            <option value="" ${sttProvider === '' ? 'selected' : ''}>Auto (Groq &gt; OpenAI &gt; Browser)</option>
            <option value="browser" ${sttProvider === 'browser' ? 'selected' : ''}>Browser Speech Recognition (Free)</option>
            <option value="groq" ${sttProvider === 'groq' ? 'selected' : ''}>Groq Whisper</option>
            <option value="openai" ${sttProvider === 'openai' ? 'selected' : ''}>OpenAI Whisper</option>
        </select>
        <input id="stt_lang_inp" type="text" value="${escAttr(sttLang)}" placeholder="STT Language code (optional, e.g. pt, en)">
        <button type="button" onclick="enableAudioFeature()">Save Speech Settings</button>
        ${disableAudioHtml}`;

    const cseOption = `
        <hr>
        <p><b>RAG: Search With Google</b></p>
        <p>Enable Google <abbr title="Custom Search Engine">CSE</abbr> to let the AI search the web.</p>
        <div class="pwd_wrap">
            <input type="text" id="cse_google_api_key" class="masked_secret" data-secret-mask="1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="Google CSE API Key">
            <button type="button" class="toggle_pwd_btn" onclick="togglePasswordField('cse_google_api_key', this)">Show</button>
        </div>
        <input type="text" id="cse_google_cx_id" autocomplete="off" data-lpignore="true" data-form-type="other" placeholder="Google CX ID">
        <button type="button" onclick="enableGoogleCse()">Activate</button>`;

    const gCseStatus = isGoogleCseActive()
        ? `<button type="button" id="disable_g_cse" class="disable_btn" onclick="disableGoogleCse()">Disable CSE</button>`
        : '';

    const ragOptions = `
        <div><hr>
        <p>For a more efficient RAG configure advanced search</p>
        <button type="button" onclick="ragEndpointDialog()">Advanced</button></div>`;

    const importExportConfigs = `
        <div><hr>
        <p>Import or export settings and saved chats (supports AES-256 encryption).</p>
        <button type="button" onclick="downloadChatHistory()">Export</button>
        <button type="button" onclick="restoreChatHistory()">Import</button></div>`;

    const cnt = show === 'cse'
        ? `<div>${cseOption}${gCseStatus}</div>`
        : `<div>${audioOptions}${cseOption}${gCseStatus}${ragOptions}${importExportConfigs}</div>`;

    createDialog(cnt, 0, 'optionsDialog');
}

function addModelsOptions() {
    closeDialogs();
    const esc = OrionSecurity.escapeHtml;
    const escAttr = OrionSecurity.escapeAttr;
    let providerOptions = '<div><p>Add a new AI model</p><select name="provider"><option disabled="disabled" selected="selected" value="">Select</option>';

    Object.keys(PLATFORM_DATA).forEach(platform => {
        if (platform !== 'ollama') {
            providerOptions += `<option value="${escAttr(platform)}">${esc(PLATFORM_DATA[platform].name)}</option>`;
        }
    });
    providerOptions += '</select></div>';

    let extraModels = {};
    try {
        extraModels = JSON.parse(localStorage.getItem('extra_models') || '{}') || {};
    } catch {
        extraModels = {};
    }

    let removeModels = '';
    const entries = Object.entries(extraModels).filter(([, list]) => Array.isArray(list) && list.length > 0);
    if (entries.length > 0) {
        removeModels = '<div><p>Click a custom model below to remove it:</p><div id="extra_models_list"></div></div>';
    }

    const cnt = `
        <div>${providerOptions}</div>
        <div>
            <input name="new_model" placeholder="Model ID">
            <button type="button" onclick="addNewModel()" class="save_new_model">Add Model</button>
        </div>
        ${removeModels}`;

    createDialog(cnt, 0, 'optionsDialog');

    const listEl = document.getElementById('extra_models_list');
    if (listEl) {
        let uid = 0;
        for (const [provider, models] of entries) {
            const provName = PLATFORM_DATA[provider]?.name || provider;
            models.forEach(m => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'remove_model_btn';
                btn.dataset.uid = String(uid++);
                btn.title = `From ${provName}`;
                btn.textContent = `${m} (${provName}) ×`;
                btn.onclick = () => removeModel(provider, m, btn);
                listEl.appendChild(btn);
            });
        }
    }
}

function removeModel(provider, modelName, btnEl) {
    let extraModels = {};
    try {
        extraModels = JSON.parse(localStorage.getItem('extra_models') || '{}');
    } catch {
        extraModels = {};
    }
    if (Array.isArray(extraModels[provider])) {
        extraModels[provider] = extraModels[provider].filter(item => item !== modelName);
        localStorage.setItem('extra_models', JSON.stringify(extraModels));
    }
    btnEl?.remove();
    OrionProviders.syncPlatformData();
    addWarning(`Model ${OrionSecurity.escapeHtml(modelName)} removed!`, true, 'success_dialog');
}

function addNewModel() {
    const providerSel = document.querySelector('select[name=provider]');
    const newModelInput = document.querySelector('input[name=new_model]');
    const newModel = newModelInput?.value.trim();
    const provider = providerSel?.value.trim().toLowerCase();

    if (!provider || provider === 'select') {
        addWarning('Please select a provider', true, 'fail_dialog');
        return;
    }
    if (!newModel) {
        addWarning('Please enter a Model ID', true, 'fail_dialog');
        return;
    }

    const hasModel = PLATFORM_DATA[provider]?.models?.includes(newModel) ?? false;
    if (hasModel) {
        addWarning(`Model ${OrionSecurity.escapeHtml(newModel)} for ${OrionSecurity.escapeHtml(provider)} already exists!`, true, 'fail_dialog');
        return;
    }

    let extraModels = {};
    try {
        extraModels = JSON.parse(localStorage.getItem('extra_models') || '{}') || {};
    } catch {
        extraModels = {};
    }
    if (!Array.isArray(extraModels[provider])) extraModels[provider] = [];
    extraModels[provider].push(newModel);
    localStorage.setItem('extra_models', JSON.stringify(extraModels));

    chosen_platform = provider;
    model = newModel;
    endpoint = PLATFORM_DATA[provider].endpoint;
    api_key = localStorage.getItem(`${provider}.api_key`) || '';
    localStorage.setItem('selected_model', newModel);
    localStorage.setItem('chosen_platform', provider);
    localStorage.setItem('endpoint', endpoint);

    OrionProviders.syncPlatformData();
    recordModelUsage(provider, newModel, 1);
    updateChatPlaceholder();
    addWarning('New model added successfully!', true, 'success_dialog');
    addModelsOptions();
}

function setYouTubeCaptionApiEndpoint() {
    const ele = document.querySelector('#yt_down_caption_endpoint');
    if (ele) {
        localStorage.setItem('yt_down_caption_endpoint', ele.value.trim());
    }
    closeDialogs();
}

function dialogSetYouTubeCaptionApiEndpoint() {
    const saved = localStorage.getItem('yt_down_caption_endpoint') || '';
    const cnt = `
        <div>
            <p>Configure a YouTube caption extraction API endpoint.</p>
            <input value="${OrionSecurity.escapeAttr(saved)}" id="yt_down_caption_endpoint" name="yt_down_caption_endpoint" placeholder="API Endpoint">
            <button type="button" onclick="setYouTubeCaptionApiEndpoint()">Save</button>
            <p>Share a YouTube URL and the AI will answer based on the video captions.</p>
        </div>
        <div><p>More info: <a target="_blank" rel="noopener" href="https://github.com/EliasPereirah/BrowserChat/tree/master#youtube-caption">YouTube Caption Docs</a></p></div>`;
    createDialog(cnt, 0, 'optionsDialog');
}

function savePrompt(close_dialog = true) {
    document.querySelector('.save_prompt')?.classList.remove('animate');
    const sysPrompt = document.querySelector('textarea.system_prompt')?.value.trim() || '';
    if (sysPrompt.length) {
        const promptNameEl = document.querySelector('#prompt_name');
        if (promptNameEl && promptNameEl.value.trim().length > 0) {
            let userPrompts = [];
            try {
                userPrompts = JSON.parse(localStorage.getItem('user_new_prompts') || '[]') || [];
            } catch {
                userPrompts = [];
            }
            const newPrompt = {
                act: promptNameEl.value.trim(),
                prompt: sysPrompt,
                by_user: true,
                created_time: Date.now()
            };
            userPrompts.unshift(newPrompt);
            all_prompts.unshift(newPrompt);
            localStorage.setItem('user_new_prompts', JSON.stringify(userPrompts));
        }
        localStorage.setItem('system_prompt', sysPrompt);
    } else {
        localStorage.removeItem('system_prompt');
    }

    const picked = getSelectedPickerModel();
    if (picked.platform && picked.model) {
        saveModel({ silent: true });
    }
    if (close_dialog) closeDialogs();
}

function saveModel(options = {}) {
    document.querySelector('.save_model')?.classList.remove('animate');
    const { platform: selectedPlatform, model: selectedModelVal } = getSelectedPickerModel();

    if (!selectedPlatform || !selectedModelVal) {
        addWarning('Please choose a valid model from the list.', true, 'fail_dialog');
        return false;
    }

    model = selectedModelVal;
    chosen_platform = selectedPlatform;
    localStorage.setItem('selected_model', model);
    localStorage.setItem('chosen_platform', chosen_platform);
    OrionProviders.persistProviderModel(chosen_platform, model);
    recordModelUsage(chosen_platform, model, 1);
    window._onModelSaved?.();

    const optKeyEl = document.querySelector('#opt_api_key');
    const inputApiKey = optKeyEl?.value.trim();
    if (inputApiKey) {
        api_key = inputApiKey;
        localStorage.setItem(`${chosen_platform}.api_key`, api_key);
        if (optKeyEl) optKeyEl.value = '';
    } else {
        api_key = localStorage.getItem(`${chosen_platform}.api_key`) || '';
    }

    if (!api_key && chosen_platform === 'ollama') {
        api_key = 'i_love_ollama_'.repeat(3);
        localStorage.setItem(`${chosen_platform}.api_key`, api_key);
    }

    endpoint = PLATFORM_DATA[chosen_platform]?.endpoint || '';
    localStorage.setItem('endpoint', endpoint);

    const platformInfo = document.querySelector('.platform_info');
    if (platformInfo) {
        const pName = PLATFORM_DATA[chosen_platform]?.name || chosen_platform;
        platformInfo.innerHTML = `Active: <b>${OrionSecurity.escapeHtml(model)}</b> from <b>${OrionSecurity.escapeHtml(pName)}</b> <span class="saved_inline_badge">✓ Saved</span>`;
    }
    if (!options.silent && !options.auto) {
        createDialog('Saved with success!', 3);
    }
    updateChatPlaceholder();
    return true;
}

function deletePrompt() {
    const slPrompt = document.querySelector('select[name=prompt]');
    const selectedOpt = slPrompt?.options[slPrompt.selectedIndex];
    const createdTime = selectedOpt?.getAttribute('data-created_time');
    if (!createdTime) return;
    const ts = parseInt(createdTime, 10);
    let userPrompts = [];
    try {
        userPrompts = JSON.parse(localStorage.getItem('user_new_prompts') || '[]') || [];
    } catch {
        userPrompts = [];
    }
    userPrompts = userPrompts.filter(p => p.created_time !== ts);
    localStorage.setItem('user_new_prompts', JSON.stringify(userPrompts));

    const idx = all_prompts.findIndex(p => p.created_time === ts);
    if (idx !== -1) all_prompts.splice(idx, 1);

    selectedOpt.remove();
    const ta = document.querySelector('textarea.system_prompt');
    if (ta) ta.value = '';
    savePrompt();
}

function getOllamaModels() {
    const ollamaEndpoint = PLATFORM_DATA.ollama?.get_models_endpoint;
    if (!ollamaEndpoint) return;
    const startTime = Date.now();
    fetch(ollamaEndpoint)
        .then(r => r.json())
        .then(data => {
            const items = data.data || [];
            const filterTextOnly = OrionProviders.isTextOnlyFilterEnabled();
            let added = false;
            items.forEach(m => {
                if (filterTextOnly && !OrionProviders.isTextGenerationModel(m.id, m, 'ollama')) {
                    return;
                }
                if (!PLATFORM_DATA.ollama.models.includes(m.id)) {
                    PLATFORM_DATA.ollama.models.push(m.id);
                    added = true;
                }
            });
            if (added) {
                window._refreshModelPicker?.();
            }
        })
        .catch(() => {
            if (!is_mobile && Date.now() - startTime < 1200) {
                let gw = parseInt(localStorage.getItem('guide_warnings') || '0', 10) + 1;
                if (gw <= 2) {
                    console.info('Local Ollama CORS check failed; configure OLLAMA_ORIGINS if using Ollama.');
                }
                localStorage.setItem('guide_warnings', String(gw));
            }
        });
}

function disableAudioFeature() {
    const status = document.querySelector('#audio_txt_status');
    if (status) status.innerText = 'Audio is disabled!';
    localStorage.setItem('audio_feature', '0');
    stopCurrentAudio?.();
    addWarning('Audio feature disabled', true);
}

function enableAudioFeature() {
    const status = document.querySelector('#audio_txt_status');
    localStorage.setItem('audio_feature', '1');

    const ttsSel = document.getElementById('tts_provider_sel');
    if (ttsSel) localStorage.setItem('tts_provider', ttsSel.value);

    const elabsKeyEl = document.querySelector('#elabs_key_inp');
    if (elabsKeyEl && elabsKeyEl.value.trim().length > 5) {
        localStorage.setItem('elabs_api_key', elabsKeyEl.value.trim());
    }

    const voiceEl = document.getElementById('elabs_voice_inp');
    if (voiceEl && voiceEl.value.trim()) {
        localStorage.setItem('elabs_voice_id', voiceEl.value.trim());
    }

    const oaVoiceEl = document.getElementById('openai_voice_sel');
    if (oaVoiceEl) {
        localStorage.setItem('openai_tts_voice', oaVoiceEl.value);
    }

    const sttSel = document.getElementById('stt_provider_sel');
    if (sttSel) localStorage.setItem('stt_provider', sttSel.value);

    const sttLangEl = document.getElementById('stt_lang_inp');
    if (sttLangEl) localStorage.setItem('stt_language', sttLangEl.value.trim());

    if (status) status.innerText = 'Audio is enabled!';
    addWarning('Speech settings saved & audio enabled', true, 'success_dialog');
}

function needToolUse(inputText) {
    const lui = String(inputText || '').trim();
    const cmd = (lui.match(/^[a-z]+:/i)?.[0] || '').toLowerCase();
    const cmdList = ['search:', 's:', 'javascript:', 'js:', 'dt:', 'pic:', 'imagine:'];
    if (localStorage.getItem('yt_down_caption_endpoint')) {
        cmdList.push('youtube:', 'yt:');
    }
    if (cmdList.includes(cmd)) return true;
    if (/youtube\.com|youtu\.be/i.test(lui)) {
        const now = Date.now();
        if ((now - last_auto_yt_fn_call) / 1000 > 10 && localStorage.getItem('yt_down_caption_endpoint')) {
            last_auto_yt_fn_call = now;
            return true;
        }
    }
    return false;
}

function whichTool(inputText) {
    const lui = String(inputText || '').trim();
    const cmd = (lui.match(/^[a-z]+:/i)?.[0] || '').toLowerCase();
    if (cmd === 'search:' || cmd === 's:') return 'googleSearch';
    if (cmd === 'javascript:' || cmd === 'js:') return 'javascriptCodeExecution';
    if (cmd === 'youtube:' || cmd === 'yt:') return 'youtubeCaption';
    if (/youtube\.com\/watch|youtu\.be/i.test(lui)) return 'youtubeCaption';
    if (cmd === 'dt:') return 'dt';
    if (cmd) return cmd.replaceAll(':', '');
    return '';
}

function commandManager(input_text) {
    const padded = String(input_text || '').trim() + ' ';
    const arr = padded.match(/^[a-z]+:(.*?)\s/i);
    if (!arr) return false;
    const cmd = arr[0].replace(/:(.*)/, '').toLowerCase();
    const args = arr[1] || '';
    let prompt = special_prompts[cmd] ?? '';
    if (!prompt) return false;
    const stripped = padded.replace(/^[a-z]+:(.*?)\s/i, ' ').trim();
    prompt = prompt.replaceAll('{{USER_INPUT}}', stripped).replaceAll('{{ARG1}}', args);
    return prompt;
}

async function youtubeCaption(data) {
    dispatcher = 'system';
    const ytEndpoint = localStorage.getItem('yt_down_caption_endpoint') || '';
    if (!ytEndpoint) {
        dialogSetYouTubeCaptionApiEndpoint();
        await removeLastMessage();
        enableChat();
        toggleAiGenAnimation(false);
        return false;
    }

    const url = data?.url || '';
    if (!url) addWarning('youtubeCaption() received no URL param');

    let caption = '';
    let videoTitle = '';
    const body = new URLSearchParams();
    body.append('yt_url', url);

    try {
        const res = await fetch(ytEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body
        });
        const json = await res.json();
        caption = json.caption || '';
        videoTitle = json.title || '';
    } catch {
        console.log('Error fetching ' + ytEndpoint);
    }

    if (!caption) {
        addWarning('Could not get subtitles for this video', false);
    } else {
        const lastInput = pre_function_text || last_user_input.replace(/^[a-z]+:(.*?)\s/i, ' ');
        const escTitle = OrionSecurity.escapeHtml(videoTitle);
        const escCaption = OrionSecurity.escapeHtml(caption);
        const cnt = `${lastInput} <details><summary><b>Title</b>: ${escTitle}</summary><br><b>Caption</b>: ${escCaption}</details>`;
        pre_function_text = '';
        const idx = conversations.messages.length - 1;
        if (idx >= 0) {
            conversations.messages[idx].content = cnt;
            const ele = document.querySelector('.message.user:last-of-type') || document.querySelector('.message:nth-last-of-type(1)');
            if (ele) {
                ele.innerHTML = sanitizeAndRenderMarkdown(cnt);
                attachMessageActions(ele, idx, 'user', conversations.messages[idx]);
            }
        }
    }

    setTimeout(loadVideo, 500);
    if (chosen_platform === 'google') {
        await geminiChat();
    } else {
        await streamChat(false);
    }
    toggleAiGenAnimation(false);
    enableChat();
    return true;
}

async function retrieveContentFromUrl(url) {
    if (!url) return false;
    const ragEndpoint = localStorage.getItem('rag_endpoint');
    if (!ragEndpoint) {
        addWarning('No [rag_endpoint] found!');
        return false;
    }
    const urlencoded = new URLSearchParams();
    urlencoded.append('url', url);
    const res = await fetch(ragEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: urlencoded
    });
    return await res.json();
}

function enableGoogleCse() {
    const gKey = document.querySelector('#cse_google_api_key')?.value.trim() || '';
    const gCx = document.querySelector('#cse_google_cx_id')?.value.trim() || '';
    if (gKey && gCx) {
        localStorage.setItem('cse_google_api_key', gKey);
        localStorage.setItem('cse_google_cx_id', gCx);
        closeDialogs();
        addWarning('Google CSE successfully defined!', true, 'success_dialog');
    } else {
        addWarning('Error: API Key and/or CX ID not defined for Google Custom Search', true, 'fail_dialog');
    }
}

function disableGoogleCse() {
    localStorage.removeItem('cse_google_api_key');
    localStorage.removeItem('cse_google_cx_id');
    document.querySelector('#disable_g_cse')?.remove();
    closeDialogs();
}

function isGoogleCseActive() {
    return !!(localStorage.getItem('cse_google_api_key') && localStorage.getItem('cse_google_cx_id'));
}

async function gcseActive() {
    return isGoogleCseActive();
}

async function googleSearch(data) {
    const isCseActive = isGoogleCseActive();
    const ragEndpoint = localStorage.getItem('rag_endpoint');
    if (!isCseActive && !ragEndpoint) {
        const cseOpt = `<p>You need to activate Google CSE to use this feature!</p>
            <p><button type="button" class="more_opt_btn" onclick="moreOptions('cse')">See Options</button></p>
            <p>Once enabled, type <code>s: question</code> or <code>search: question</code>.</p>`;
        addWarning(cseOpt, false, 'dialog_warning');
        toggleAiGenAnimation(false);
        enableChat();
        await removeLastMessage();
        return false;
    }

    const term = data?.term || '';
    if (!term) addWarning('googleSearch() received no search param');

    const gs = new GoogleSearch();
    const results = await gs.search(term);
    let txtResult = '';

    if (results && Array.isArray(results.items)) {
        results.items.forEach(item => {
            txtResult += `\n- **Title**: ${item.title || ''}\n- **Snippet**: ${item.snippet || ''}\n\n`;
        });
    } else if (results && (results.text || Array.isArray(results.snippets))) {
        if (results.text) txtResult += results.text;
        if (Array.isArray(results.snippets)) {
            let spId = 1;
            const snippets = results.snippets.map(s => `<p>${spId++}: ${OrionSecurity.escapeHtml(s)}</p>`).join('');
            txtResult += '\n <b>Snippets</b>: ' + snippets;
        }
    } else {
        if (isCseActive) addWarning('Got no result from Google Search');
        await removeLastMessage();
        toggleAiGenAnimation(false);
        enableChat();
        return false;
    }

    const lastInput = pre_function_text || last_user_input.replace(/^[a-z]+:(.*?)\s/i, ' ');
    pre_function_text = '';
    const escTerm = OrionSecurity.escapeHtml(term);
    const escRes = OrionSecurity.escapeHtml(txtResult);
    const idx = conversations.messages.length - 1;
    if (idx >= 0) {
        const displayCnt = `${lastInput} <details><summary>Search Results [${escTerm}]: </summary>${escRes}</details>`;
        const ele = document.querySelector('.message.user:last-of-type') || document.querySelector('.message:nth-last-of-type(1)');
        if (ele) {
            ele.innerHTML = sanitizeAndRenderMarkdown(displayCnt);
            attachMessageActions(ele, idx, 'user', conversations.messages[idx]);
        }
        conversations.messages[idx].content = `User prompt: ${lastInput}\nrespond based on this context: <details><summary>Search Results [${escTerm}]: </summary>${escRes}</details>`;
    }

    if (chosen_platform === 'google') {
        await geminiChat();
    } else {
        await streamChat(false);
    }
    toggleAiGenAnimation(false);
    enableChat();
    return true;
}

async function toolHandle(toolCall) {
    // Support legacy raw API payloads or normalized { name, args }
    let normalized = toolCall;
    if (!normalized?.name || !('args' in normalized)) {
        normalized = OrionProviders.extractToolCall(toolCall, chosen_platform);
    }
    if (!normalized || !normalized.name) {
        addWarning('A tool was expected, got none.', false);
        toggleAiGenAnimation(false);
        enableChat();
        return false;
    }
    if (!OrionSecurity.isAllowedTool(normalized.name)) {
        addWarning(`Blocked unauthorized tool call: ${OrionSecurity.escapeHtml(normalized.name)}`, false, 'fail_dialog');
        toggleAiGenAnimation(false);
        enableChat();
        return false;
    }
    const fn = window[normalized.name];
    if (typeof fn !== 'function') {
        addWarning(`Tool handler not found: ${OrionSecurity.escapeHtml(normalized.name)}`, false, 'fail_dialog');
        toggleAiGenAnimation(false);
        enableChat();
        return false;
    }
    return await fn(normalized.args || {});
}

function javascriptCodeExecution(obj) {
    toggleAiGenAnimation(false);
    const rawCode = String(obj?.code || '');
    js_code = rawCode;
    original_code = rawCode;
    const escapedCode = OrionSecurity.escapeHtml(rawCode);
    const msg = `The AI wants to execute the following JavaScript in a restricted sandbox:
        <div class="center"><button type="button" class="accept_code_execution" id="accept_js_exec_btn">Accept &amp; Run</button></div>
        <pre class="exclude_btn_group"><code class="javascript language-javascript hljs">${escapedCode}</code></pre>`;
    addWarning(msg, false);
    const acceptBtn = document.getElementById('accept_js_exec_btn');
    if (acceptBtn) {
        acceptBtn.onclick = () => {
            closeDialogs();
            executeJsCode(js_code, original_code);
        };
    }
    highlightElementBlocks(document.getElementById('all_dialogs'));
}

async function executeJsCode(code, realCode = '') {
    js_code = '';
    original_code = '';
    let output = '';
    try {
        output = await jsCodeExecutionSandbox(code);
    } catch (error) {
        output = 'Error: ' + (error?.message || String(error));
    }
    const shownCode = realCode || code;
    chat_textarea.value = `Executed JavaScript code:\n\`\`\`javascript\n${shownCode}\n\`\`\`\nOutput:\n\`\`\`text\n${output}\n\`\`\``;
    enableChat();
    await startChat();
}

function jsCodeExecutionSandbox(code) {
    return new Promise((resolve) => {
        js_code_exec_finished = false;
        js_code_exec_output = '';

        document.querySelector('iframe#sandbox')?.remove();

        const iframe = document.createElement('iframe');
        iframe.id = 'sandbox';
        iframe.style.display = 'none';
        // Strict sandbox: allow-scripts WITHOUT allow-same-origin prevents accessing parent localStorage/DOM!
        iframe.setAttribute('sandbox', 'allow-scripts');
        iframe.src = 'sandbox.html';

        const logs = [];
        const executionId = String(Date.now()) + '_' + Math.random();
        let settled = false;

        function cleanup() {
            window.removeEventListener('message', onMsg);
            clearTimeout(timeoutId);
            iframe.remove();
        }

        function finish(text) {
            if (settled) return;
            settled = true;
            js_code_exec_output = text;
            js_code_exec_finished = true;
            cleanup();
            resolve(text);
        }

        const timeoutId = setTimeout(() => {
            finish(logs.join('\n') + (logs.length ? '\n' : '') + '[Timed out after 15s]');
        }, 15000);

        function onMsg(event) {
            if (event.source !== iframe.contentWindow) return;
            const d = event.data;
            if (!d) return;
            if (d.type === 'log' && Array.isArray(d.args)) {
                logs.push(d.args.map(v => stringifyComplexValue(v)).join(' '));
            } else if (d.type === 'result' && d.executionId === executionId) {
                const resStr = d.result !== undefined ? stringifyComplexValue(d.result) : '';
                const combined = [...logs, ...(resStr ? [resStr] : [])].join('\n');
                finish(combined || 'undefined');
            } else if (d.type === 'error' && d.executionId === executionId) {
                const combined = [...logs, `Error: ${d.error}`].join('\n');
                finish(combined);
            }
        }

        window.addEventListener('message', onMsg);
        iframe.onload = () => {
            iframe.contentWindow.postMessage({ code: String(code), executionId }, '*');
        };
        iframe.onerror = () => finish('Failed to load sandbox iframe.');
        document.body.append(iframe);
    });
}

function reloadPage() {
    document.location.reload();
}

function stringifyComplexValue(value, indent = 0) {
    const indentString = '  '.repeat(indent);
    if (value === null) return 'null';
    if (typeof value === 'undefined') return 'undefined';
    if (typeof value !== 'object') return String(value);
    if (Array.isArray(value)) {
        const els = value.map(item => stringifyComplexValue(item, indent + 1));
        return `[\n${indentString}  ${els.join(`,\n${indentString}  `)}\n${indentString}]`;
    }
    const props = Object.entries(value)
        .map(([k, v]) => `${indentString}  "${k}": ${stringifyComplexValue(v, indent + 1)}`)
        .join(',\n');
    return `{\n${props}\n${indentString}}`;
}

function whatTimeIsIt() {
    const today = new Date();
    return today.toLocaleDateString(navigator.language) + ' ' + today.toLocaleTimeString();
}

function extractVideoId(text) {
    if (!text) return null;
    const match = String(text).match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : null;
}

function loadVideo() {
    const allUserMsgs = document.querySelectorAll('.message.user');
    allUserMsgs.forEach(msgEl => {
        if (msgEl.querySelector('.video-container')) return;
        const videoId = extractVideoId(msgEl.textContent || '');
        if (!videoId) return;
        const videoContainer = document.createElement('div');
        videoContainer.className = 'video-container';
        const videoFrame = document.createElement('iframe');
        videoFrame.id = 'videoFrame';
        videoFrame.src = `https://www.youtube.com/embed/${videoId}`;
        videoFrame.setAttribute('allowfullscreen', 'true');
        videoContainer.append(videoFrame);
        msgEl.prepend(videoContainer);
    });
}

function mediaFull() {
    document.querySelectorAll('.message.user img, .message.bot img.img_output').forEach(media => {
        if (media.dataset.lightboxBound === '1') return;
        media.dataset.lightboxBound = '1';
        media.style.cursor = 'zoom-in';
        media.onclick = () => {
            const esc = OrionSecurity.escapeHtml;
            createDialog(
                `<div class="lightbox_wrap"><img src="${OrionSecurity.escapeAttr(media.src)}" alt="${esc(media.alt || 'Image preview')}"></div>`,
                0,
                'lightbox_dialog'
            );
        };
    });
}

function savePreviewCode(event) {
    const preEl = event.target.closest('pre');
    const chatBox = event.target.closest('.message') || preEl?.parentElement;
    if (!preEl || !chatBox) return;

    const codeEl = preEl.querySelector('code');
    const rawHtml = codeEl?.textContent || '';

    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');

    const cssElements = doc.querySelectorAll('link[rel="stylesheet"]');
    const jsElements = doc.querySelectorAll('script[src]:not([src^="http:"]):not([src^="https:"]):not([src^="//"])');

    const cssBlocks = chatBox.querySelectorAll('code.css, code.language-css');
    cssBlocks.forEach((cssCode, idx) => {
        const targetLink = cssElements[idx];
        if (targetLink) {
            const styleTag = doc.createElement('style');
            styleTag.textContent = cssCode.textContent;
            targetLink.replaceWith(styleTag);
        }
    });

    const jsBlocks = chatBox.querySelectorAll('code.javascript, code.language-javascript, code.js, code.language-js');
    jsBlocks.forEach((jsCode, idx) => {
        const targetScript = jsElements[idx];
        if (targetScript) {
            const scriptTag = doc.createElement('script');
            scriptTag.textContent = jsCode.textContent;
            targetScript.replaceWith(scriptTag);
        }
    });

    const finalHtml = '<!doctype html>\n' + doc.documentElement.outerHTML;
    localStorage.setItem('preview', finalHtml);
    const titleMatch = finalHtml.match(/<title>(.*?)<\/title>/i);
    OrionEnhancements.openArtifactPreview(finalHtml, titleMatch?.[1] || 'HTML Live Preview');
}

function openCommandPalette() {
    closeDialogs();
    const html = `
        <div class="cmd_palette">
            <input type="text" id="cmd_palette_input" placeholder="Type to switch model, apply prompt, or open chat..." autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other">
            <div id="cmd_palette_results" class="cmd_palette_results"></div>
        </div>`;
    createDialog(html, 0, 'optionsDialog cmd_palette_dialog');

    const input = document.getElementById('cmd_palette_input');
    const resultsEl = document.getElementById('cmd_palette_results');

    async function renderItems(query) {
        const q = query.trim().toLowerCase();
        const items = [];

        // Models (sorted by most used available first)
        const modelItems = [];
        for (const [pid, pdata] of Object.entries(PLATFORM_DATA)) {
            for (const m of (pdata.models || [])) {
                const label = `${pdata.name}: ${m}`;
                if (!q || label.toLowerCase().includes(q)) {
                    const usage = getModelUsageEntry(pid, m);
                    modelItems.push({
                        type: 'Model',
                        label,
                        usageCount: usage.count,
                        lastUsed: usage.lastUsed,
                        action: () => {
                            chosen_platform = pid;
                            model = m;
                            endpoint = pdata.endpoint;
                            api_key = localStorage.getItem(`${pid}.api_key`) || (pid === 'ollama' ? 'i_love_ollama' : '');
                            localStorage.setItem('chosen_platform', pid);
                            localStorage.setItem('selected_model', m);
                            localStorage.setItem('endpoint', endpoint);
                            recordModelUsage(pid, m, 1);
                            updateChatPlaceholder();
                            closeDialogs();
                            addWarning(`Switched to ${OrionSecurity.escapeHtml(m)} (${OrionSecurity.escapeHtml(pdata.name)})`, true, 'success_dialog');
                        }
                    });
                }
            }
        }
        modelItems.sort((a, b) => {
            if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
            return b.lastUsed - a.lastUsed;
        });
        items.push(...modelItems);

        // Chats
        const summaries = await OrionDB.listChatSummaries();
        for (const chat of summaries) {
            if (!q || chat.title.toLowerCase().includes(q)) {
                items.push({
                    type: 'Chat',
                    label: chat.title,
                    action: () => {
                        closeDialogs();
                        loadOldConversation(chat.id);
                    }
                });
            }
        }

        // Prompts
        if (typeof all_prompts !== 'undefined') {
            for (const p of all_prompts) {
                if (!q || p.act.toLowerCase().includes(q)) {
                    items.push({
                        type: 'Prompt',
                        label: p.act,
                        action: () => {
                            localStorage.setItem('system_prompt', p.prompt);
                            closeDialogs();
                            addWarning(`System prompt set: ${OrionSecurity.escapeHtml(p.act)}`, true, 'success_dialog');
                        }
                    });
                }
            }
        }

        resultsEl.innerHTML = '';
        items.slice(0, 30).forEach((item, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cmd_palette_item' + (idx === 0 ? ' active' : '');
            const badge = document.createElement('span');
            badge.className = 'cmd_badge';
            badge.textContent = item.type;
            const text = document.createElement('span');
            text.textContent = item.label;
            btn.append(badge, text);
            btn.onclick = item.action;
            resultsEl.appendChild(btn);
        });
    }

    input.oninput = () => renderItems(input.value);
    input.onkeydown = (e) => {
        if (e.key === 'Enter') {
            resultsEl.querySelector('.cmd_palette_item.active')?.click();
        }
    };
    renderItems('');
    setTimeout(() => input.focus(), 50);
}

// Smart Auto-Scroll + Scroll-to-bottom button
const chatMessagesContainer = document.querySelector('#chat-messages');
const scrollBottomBtn = document.getElementById('scroll_bottom_btn');

if (chatMessagesContainer) {
    chatMessagesContainer.addEventListener('scroll', () => {
        const distFromBottom = chatMessagesContainer.scrollHeight - chatMessagesContainer.scrollTop - chatMessagesContainer.clientHeight;
        userScrolledUp = distFromBottom > 80;
        if (scrollBottomBtn) {
            scrollBottomBtn.classList.toggle('ds_none', distFromBottom <= 140);
        }
    });
}
if (scrollBottomBtn && chatMessagesContainer) {
    scrollBottomBtn.onclick = () => {
        userScrolledUp = false;
        chatMessagesContainer.scrollTo({ top: chatMessagesContainer.scrollHeight, behavior: 'smooth' });
    };
}

// Theme Management (normalizes legacy inverted keys cleanly)
function applyTheme(themeValue) {
    const themeToggleBtn = document.querySelector('#theme_toggle');
    const root = document.documentElement;
    if (themeValue === 'light') {
        root.setAttribute('data-theme', 'light');
        if (themeToggleBtn) themeToggleBtn.innerText = 'Dark Mode 🌙';
    } else {
        root.setAttribute('data-theme', 'dark');
        if (themeToggleBtn) themeToggleBtn.innerText = 'Light Mode 🔆';
    }
}

function themeToggle() {
    const root = document.documentElement;
    const current = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    const next = current === 'light' ? 'dark' : 'light';
    localStorage.setItem('orion_theme', next);
    // Keep legacy key compatible for any external plugin
    localStorage.setItem('theme', next === 'dark' ? 'light' : 'dark');
    applyTheme(next);
}

const themeToggleBtn = document.querySelector('#theme_toggle');
if (themeToggleBtn) {
    themeToggleBtn.onclick = () => themeToggle();
}

(function initTheme() {
    const explicitTheme = localStorage.getItem('orion_theme');
    if (explicitTheme === 'light' || explicitTheme === 'dark') {
        applyTheme(explicitTheme);
        return;
    }
    const legacy = localStorage.getItem('theme');
    if (legacy === 'dark') {
        applyTheme('light');
    } else {
        applyTheme('dark');
    }
})();

function updateChatPlaceholder() {
    const textareaChat = document.querySelector('#ta_chat');
    if (!textareaChat) return;
    if (model) {
        const shortName = model.replace(/.*\//, '');
        textareaChat.placeholder = `Ask ${shortName} (type / for commands)`;
    } else {
        textareaChat.placeholder = 'Ask me something (type / for commands)';
    }
}
updateChatPlaceholder();

function loadUserAddedPrompts() {
    try {
        const uPrompt = JSON.parse(localStorage.getItem('user_new_prompts') || '[]');
        if (Array.isArray(uPrompt)) {
            uPrompt.forEach(p => all_prompts.unshift(p));
        }
    } catch (e) {
        console.error(e);
    }
}
loadUserAddedPrompts();

function getEndpoint() {
    return PLATFORM_DATA[chosen_platform]?.endpoint || '';
}

// Keyboard shortcuts
document.addEventListener('keydown', function (e) {
    const activeTag = document.activeElement?.tagName;

    if (e.key === 'Escape') {
        if (document.getElementById('artifact_pane')?.classList.contains('open')) {
            OrionEnhancements.closeArtifactPreview();
        }
        closeDialogs();
        return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCommandPalette();
        return;
    }

    if (e.shiftKey && e.key.toLowerCase() === 't') {
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
            themeToggle();
        }
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'q') {
        newChat();
        e.preventDefault();
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key) {
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
            if (/^[a-zA-Z0-9/]$/.test(e.key)) {
                document.getElementById('ta_chat')?.focus();
            }
        }
    } else if (e.ctrlKey && e.key === 'Delete') {
        const divWrap = Array.from(document.querySelectorAll('.topic_wrap')).find(w =>
            w.querySelector('.topic')?.getAttribute('data-id') === String(chat_id)
        );
        if (divWrap) removeChat(divWrap, chat_id, true);
    }
});

// Hover model tooltip
const startMsg = document.querySelector('.start_msg');
if (startMsg) {
    startMsg.onmouseover = () => {
        startMsg.title = `${model || 'No model'} -> ${chosen_platform || 'No provider'}`;
    };
}

// Online/Offline indicators
function removeOnlineOfflineMessages() {
    document.querySelectorAll('.offline, .online').forEach(el => el.remove());
}
window.addEventListener('online', () => {
    removeOnlineOfflineMessages();
    addWarning('You are online again!', false, 'online');
});
window.addEventListener('offline', () => {
    removeOnlineOfflineMessages();
    addWarning('You are offline!', false, 'offline');
});

// URL params for quick model selection
(function handleUrlParams() {
    const oUrl = new URL(document.URL);
    const urlModel = oUrl.searchParams.get('model')?.trim();
    const urlPlatform = oUrl.searchParams.get('platform')?.trim().toLowerCase();
    if (urlModel && urlPlatform) {
        const cleanModel = urlModel.replace(/[^a-z0-9._:/-]/ig, '').replaceAll('..', '');
        if (PLATFORM_DATA[urlPlatform]) {
            model = cleanModel;
            chosen_platform = urlPlatform;
            endpoint = PLATFORM_DATA[chosen_platform].endpoint;
            api_key = localStorage.getItem(`${chosen_platform}.api_key`) || '';
            localStorage.setItem('selected_model', model);
            localStorage.setItem('chosen_platform', chosen_platform);
            localStorage.setItem('endpoint', endpoint);

            if (!PLATFORM_DATA[chosen_platform].models.includes(model)) {
                let extra = {};
                try {
                    extra = JSON.parse(localStorage.getItem('extra_models') || '{}') || {};
                } catch {
                    extra = {};
                }
                if (!Array.isArray(extra[chosen_platform])) extra[chosen_platform] = [];
                extra[chosen_platform].push(model);
                localStorage.setItem('extra_models', JSON.stringify(extra));
                OrionProviders.syncPlatformData();
                addWarning('New model added successfully!', true, 'success_dialog');
            }
            updateChatPlaceholder();
        } else {
            addWarning(`<p>This provider is not valid!</p><p>Valid providers: ${OrionSecurity.escapeHtml(Object.keys(PLATFORM_DATA).join(', '))}</p>`);
        }
    }
})();

// App Bootstrap
(async function bootstrapApp() {
    await OrionDB.init();

    const hc = localStorage.getItem('hide_conversations');
    const cvns = document.querySelector('.conversations');
    if (cvns) {
        if (hc === '1') {
            cvns.style.display = 'none';
        } else if (!is_mobile) {
            cvns.style.display = 'block';
        }
    }

    await loadOldChatTopics();
    await seedModelUsageFromHistory();

    const pageChatId = decodeURIComponent(document.URL.split('#')[1] || '').trim();
    if (pageChatId) {
        const existing = await OrionDB.getChat(pageChatId);
        if (existing) {
            await loadOldConversation(pageChatId);
        } else {
            const cleanUrl = document.URL.split('?')[0].split('#')[0];
            history.pushState({ url: cleanUrl }, '', cleanUrl);
        }
    } else {
        const cleanUrl = document.URL.split('?')[0].split('#')[0] + '#' + chat_id;
        if (!new URL(document.URL).searchParams.get('model')) {
            history.pushState({ url: cleanUrl }, '', cleanUrl);
        }
    }

    if (!api_key && chosen_platform !== 'ollama') {
        setOptions();
    }

    getOllamaModels();
    loadPlugins();

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => reg.update().catch(() => {}))
            .catch(() => {});
    }
})();
