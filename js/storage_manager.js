(function (global) {
    'use strict';

    const SENSITIVE_PLUGIN_KEYS = ['plugin_code', 'plugin_url'];

    function triggerDownload(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function collectFullBackupPayload() {
        const settings = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            // Skip numeric chat keys (stored in IndexedDB) and transient preview buffer
            if (!key || /^\d+$/.test(key) || key === 'preview') continue;
            settings[key] = localStorage.getItem(key);
        }
        const chats = await global.OrionDB.exportAllChats();
        return {
            orion_backup_version: 2,
            exported_at: new Date().toISOString(),
            settings,
            chats
        };
    }

    async function executeBackupDownload(passphrase) {
        try {
            const payload = await collectFullBackupPayload();
            let finalObject = payload;
            let fileName = `orion_backup_${new Date().toISOString().slice(0, 10)}.json`;

            if (passphrase && passphrase.trim().length > 0) {
                finalObject = await global.OrionSecurity.encryptBackupData(payload, passphrase);
                fileName = `orion_encrypted_backup_${new Date().toISOString().slice(0, 10)}.json`;
                global.addWarning('Encrypted backup created successfully!', true, 'success_dialog');
            } else {
                global.addWarning('Be careful where you save this file, as it contains your API keys and private conversations.', false);
            }

            const blob = new Blob([JSON.stringify(finalObject, null, 2)], { type: 'application/json' });
            triggerDownload(blob, fileName);
            global.closeDialogs?.();
        } catch (err) {
            console.error('Backup export error:', err);
            global.addWarning('Failed to create backup: ' + (err.message || err), false, 'fail_dialog');
        }
    }

    function downloadChatHistory() {
        const html = `
            <div class="backup_dialog">
                <h3>Export Settings &amp; Chats</h3>
                <p>Export all conversations (IndexedDB) and settings/API keys.</p>
                <label for="backup_passphrase">Optional encryption passphrase (AES-256-GCM):</label>
                <input type="text" id="backup_passphrase" class="masked_secret" data-secret-mask="1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="Leave empty for plain JSON">
                <div class="dialog_actions">
                    <button id="btn_export_encrypted" class="btn_primary">Export Backup</button>
                </div>
            </div>`;
        global.createDialog(html, 0, 'optionsDialog');
        setTimeout(() => {
            const btn = document.getElementById('btn_export_encrypted');
            const input = document.getElementById('backup_passphrase');
            if (btn) {
                btn.onclick = () => executeBackupDownload(input?.value || '');
            }
        }, 50);
    }

    async function applyRestoredPayload(parsed, allowPlugins) {
        let importedChats = 0;

        // V2 structured backup
        if (parsed.orion_backup_version >= 2 && parsed.settings && parsed.chats) {
            for (const [k, v] of Object.entries(parsed.settings)) {
                if (SENSITIVE_PLUGIN_KEYS.includes(k) && !allowPlugins) continue;
                if (typeof v === 'string') {
                    localStorage.setItem(k, v);
                }
            }
            importedChats = await global.OrionDB.importChats(parsed.chats);
        } else {
            // Legacy V1 flat localStorage dump
            const legacyChats = {};
            for (const [k, v] of Object.entries(parsed)) {
                if (/^\d+$/.test(k)) {
                    try {
                        const chatObj = typeof v === 'string' ? JSON.parse(v) : v;
                        if (chatObj && Array.isArray(chatObj.messages)) {
                            legacyChats[k] = chatObj;
                        }
                    } catch {
                        // ignore invalid entry
                    }
                } else {
                    if (SENSITIVE_PLUGIN_KEYS.includes(k) && !allowPlugins) continue;
                    if (typeof v === 'string') {
                        localStorage.setItem(k, v);
                    }
                }
            }
            importedChats = await global.OrionDB.importChats(legacyChats);
        }

        global.addWarning(`Backup restored (${importedChats} chats)! Reloading...`, true, 'success_dialog');
        setTimeout(() => {
            global.reloadPage ? global.reloadPage() : location.reload();
        }, 1800);
    }

    function checkHasPlugins(parsed) {
        if (parsed.orion_backup_version >= 2 && parsed.settings) {
            return Boolean(parsed.settings.plugin_code || parsed.settings.plugin_url);
        }
        return Boolean(parsed.plugin_code || parsed.plugin_url);
    }

    function promptDecryptOrImport(parsed) {
        if (parsed && parsed.orion_encrypted_backup) {
            const html = `
                <div class="backup_dialog">
                    <h3>Encrypted Backup Detected</h3>
                    <p>Enter your passphrase to decrypt this backup.</p>
                    <input type="text" id="restore_passphrase" class="masked_secret" data-secret-mask="1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="Passphrase">
                    <div id="restore_plugin_opt" style="display:none;margin:8px 0;">
                        <label><input type="checkbox" id="allow_plugins_cb"> Also import custom JavaScript plugins (only if you trust this file)</label>
                    </div>
                    <div class="dialog_actions">
                        <button id="btn_decrypt_restore">Decrypt &amp; Restore</button>
                    </div>
                </div>`;
            global.createDialog(html, 0, 'optionsDialog');
            setTimeout(() => {
                const btn = document.getElementById('btn_decrypt_restore');
                const input = document.getElementById('restore_passphrase');
                if (btn) {
                    btn.onclick = async () => {
                        try {
                            const decrypted = await global.OrionSecurity.decryptBackupData(parsed, input?.value || '');
                            const hasPlugins = checkHasPlugins(decrypted);
                            if (hasPlugins) {
                                const allow = confirm('This backup contains custom JavaScript plugins (plugin_code/plugin_url). Import them too? Click Cancel to skip plugins safely.');
                                await applyRestoredPayload(decrypted, allow);
                            } else {
                                await applyRestoredPayload(decrypted, false);
                            }
                        } catch (err) {
                            console.error(err);
                            global.addWarning('Wrong passphrase or corrupted encrypted backup.', false, 'fail_dialog');
                        }
                    };
                }
            }, 50);
            return;
        }

        const hasPlugins = checkHasPlugins(parsed);
        let allowPlugins = false;
        if (hasPlugins) {
            allowPlugins = confirm('This backup contains custom JavaScript plugins (plugin_code/plugin_url). Import them too? Click Cancel to restore chats & keys without plugins.');
        }
        applyRestoredPayload(parsed, allowPlugins);
    }

    function restoreChatHistory() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.onchange = function (e) {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function (ev) {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    if (!parsed || typeof parsed !== 'object') {
                        throw new Error('Invalid JSON structure');
                    }
                    promptDecryptOrImport(parsed);
                } catch (error) {
                    console.error('Error parsing JSON file:', error);
                    global.addWarning('Error restoring chat history. Please select a valid JSON backup file.', false, 'fail_dialog');
                }
            };
            reader.readAsText(file);
        };
        input.click();
    }

    async function exportSingleChat(chatId, format = 'md') {
        const chat = await global.OrionDB.getChat(chatId);
        if (!chat || !chat.messages?.length) {
            global.addWarning('Nothing to export in this chat.', true, 'fail_dialog');
            return;
        }
        const safeName = (chat.title || `orion_chat_${chatId}`)
            .replace(/[^a-z0-9_-]+/gi, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 50) || `orion_chat_${chatId}`;

        if (format === 'json') {
            const blob = new Blob([JSON.stringify(chat, null, 2)], { type: 'application/json' });
            triggerDownload(blob, `${safeName}.json`);
            return;
        }

        if (format === 'md') {
            const lines = [`# ${chat.title || 'BrowserChat Conversation'}`, ''];
            if (chat.model) {
                lines.push(`_Model: ${chat.model} (${chat.platform || 'unknown'})_`, '');
            }
            for (const msg of chat.messages) {
                const label = msg.role === 'user' ? 'User' : `Assistant${msg.model ? ` (${msg.model})` : ''}`;
                lines.push(`## ${label}`, '');
                if (msg.reasoning_content) {
                    lines.push('<details><summary>Reasoning</summary>', '', msg.reasoning_content, '', '</details>', '');
                }
                lines.push(msg.content || '', '', '---', '');
            }
            const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
            triggerDownload(blob, `${safeName}.md`);
            return;
        }

        if (format === 'html') {
            const esc = global.OrionSecurity.escapeHtml;
            const bodyParts = chat.messages.map(msg => {
                const roleLabel = msg.role === 'user' ? 'User' : 'Assistant';
                const rendered = global.converter ? global.OrionSecurity.sanitizeHtml(global.converter.makeHtml(msg.content || '')) : `<pre>${esc(msg.content || '')}</pre>`;
                return `<section class="msg ${esc(msg.role)}"><h3>${esc(roleLabel)}</h3><div>${rendered}</div></section>`;
            }).join('\n');

            const htmlDoc = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${esc(chat.title || 'BrowserChat Export')}</title>
<style>
body{font-family:system-ui,-apple-system,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;background:#101218;color:#e4e4e7;line-height:1.6}
.msg{padding:1rem 1.25rem;border-radius:10px;margin-bottom:1rem;border:1px solid #2d3039}
.msg.user{background:#1b1e28}
.msg.assistant{background:#151821}
pre{background:#0b0d12;padding:12px;border-radius:8px;overflow:auto}
code{font-family:ui-monospace,monospace}
</style>
</head>
<body>
<h1>${esc(chat.title || 'BrowserChat Export')}</h1>
${bodyParts}
</body>
</html>`;
            const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
            triggerDownload(blob, `${safeName}.html`);
        }
    }

    global.downloadChatHistory = downloadChatHistory;
    global.restoreChatHistory = restoreChatHistory;
    global.exportSingleChat = exportSingleChat;
})(window);
