class GeminiFileSearchApiClient {
    static API_BASE_URL = 'https://generativelanguage.googleapis.com';
    static API_VERSION = 'v1beta';

    constructor(apiKey) {
        if (!apiKey) throw new Error('An API key is required.');
        this.apiKey = apiKey;
    }

    async createStore(displayName) {
        const url = `${GeminiFileSearchApiClient.API_BASE_URL}/${GeminiFileSearchApiClient.API_VERSION}/fileSearchStores?key=${encodeURIComponent(this.apiKey)}`;
        return this._makeRequest(url, 'POST', { displayName });
    }

    async listStores() {
        const url = `${GeminiFileSearchApiClient.API_BASE_URL}/${GeminiFileSearchApiClient.API_VERSION}/fileSearchStores?key=${encodeURIComponent(this.apiKey)}`;
        return this._makeRequest(url, 'GET');
    }

    async deleteStore(storeName, force = true) {
        const url = `${GeminiFileSearchApiClient.API_BASE_URL}/${GeminiFileSearchApiClient.API_VERSION}/${storeName}?key=${encodeURIComponent(this.apiKey)}&force=${force}`;
        return this._makeRequest(url, 'DELETE');
    }

    async listDocumentsInStore(storeName) {
        const url = `${GeminiFileSearchApiClient.API_BASE_URL}/${GeminiFileSearchApiClient.API_VERSION}/${storeName}/documents?key=${encodeURIComponent(this.apiKey)}`;
        return this._makeRequest(url, 'GET');
    }

    async deleteDocumentInStore(documentName, force = true) {
        const url = `${GeminiFileSearchApiClient.API_BASE_URL}/${GeminiFileSearchApiClient.API_VERSION}/${documentName}?key=${encodeURIComponent(this.apiKey)}&force=${force}`;
        return this._makeRequest(url, 'DELETE');
    }

    _inferMimeType(fileObject) {
        if (fileObject.type) return fileObject.type;
        const ext = (fileObject.name || '').split('.').pop().toLowerCase();
        const map = {
            pdf: 'application/pdf',
            txt: 'text/plain',
            md: 'text/markdown',
            markdown: 'text/markdown',
            csv: 'text/csv',
            json: 'application/json',
            html: 'text/html',
            htm: 'text/html',
            xml: 'text/xml',
            js: 'text/javascript',
            py: 'text/x-python',
            docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            doc: 'application/msword',
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        };
        return map[ext] || 'text/plain';
    }

    async uploadFileToStore(storeName, fileObject) {
        if (!(fileObject instanceof File)) throw new Error('Invalid File object.');

        const fileSize = fileObject.size;
        const mimeType = this._inferMimeType(fileObject);

        const startUrl = `${GeminiFileSearchApiClient.API_BASE_URL}/upload/${GeminiFileSearchApiClient.API_VERSION}/${storeName}:uploadToFileSearchStore?key=${encodeURIComponent(this.apiKey)}`;

        const startResponse = await fetch(startUrl, {
            method: 'POST',
            headers: {
                'X-Goog-Upload-Protocol': 'resumable',
                'X-Goog-Upload-Command': 'start',
                'X-Goog-Upload-Header-Content-Length': fileSize.toString(),
                'X-Goog-Upload-Header-Content-Type': mimeType,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                displayName: fileObject.name,
                mimeType: mimeType
            })
        });

        if (!startResponse.ok) {
            let detail = `Upload start failed (${startResponse.status})`;
            try {
                const err = await startResponse.json();
                detail = err?.error?.message || detail;
            } catch {
                // ignore
            }
            throw new Error(detail);
        }

        const uploadUrl = startResponse.headers.get('x-goog-upload-url');
        if (!uploadUrl) throw new Error('Missing x-goog-upload-url header from Gemini API.');

        const uploadResponse = await fetch(uploadUrl, {
            method: 'POST',
            headers: {
                'X-Goog-Upload-Offset': '0',
                'X-Goog-Upload-Command': 'upload, finalize'
            },
            body: fileObject
        });

        const uploadText = await uploadResponse.text();
        const operation = uploadText ? JSON.parse(uploadText) : {};
        if (!uploadResponse.ok) {
            throw new Error(operation?.error?.message || `Upload bytes failed (${uploadResponse.status})`);
        }

        // Poll indexing operation briefly so the document appears immediately after upload
        if (operation && operation.name && !operation.done) {
            const opUrl = `${GeminiFileSearchApiClient.API_BASE_URL}/${GeminiFileSearchApiClient.API_VERSION}/${operation.name}?key=${encodeURIComponent(this.apiKey)}`;
            const deadline = Date.now() + 30000;
            while (Date.now() < deadline) {
                await new Promise(r => setTimeout(r, 1500));
                try {
                    const opRes = await this._makeRequest(opUrl, 'GET');
                    if (opRes.error) throw new Error(opRes.error.message || 'Indexing failed');
                    if (opRes.done) return opRes;
                } catch (err) {
                    if (err.message && !err.message.startsWith('HTTP')) throw err;
                    break;
                }
            }
        }

        return operation;
    }

    async generateContent(prompt, storeNames, model = 'gemini-2.5-flash') {
        const url = `${GeminiFileSearchApiClient.API_BASE_URL}/${GeminiFileSearchApiClient.API_VERSION}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
        const payload = {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            tools: [{ file_search: { file_search_store_names: Array.isArray(storeNames) ? storeNames : [storeNames] } }]
        };
        return this._makeRequest(url, 'POST', payload);
    }

    async _makeRequest(url, method, data = null) {
        const config = { method, headers: { 'Content-Type': 'application/json' } };
        if (data) config.body = JSON.stringify(data);

        const response = await fetch(url, config);
        const text = await response.text();
        const json = text ? JSON.parse(text) : {};
        if (!response.ok) throw new Error(json.error?.message || `HTTP ${response.status}`);
        return json;
    }
}

(function (global) {
    'use strict';

    async function openFileSearchManager() {
        const esc = global.OrionSecurity ? global.OrionSecurity.escapeHtml : (s) => String(s);
        const geminiApiKey = (localStorage.getItem('google.api_key') || '').trim();
        const activeStoreId = localStorage.getItem('file_search_store_id') || '';

        const html = `
            <div class="fs_manager">
                <h3>Gemini File Search Manager (RAG)</h3>
                <p>Use indexed stores with <code>fs: your question</code> on any Gemini model.</p>
                <div class="fs_section">
                    <label for="file_search_tool">Active Store:</label>
                    <div class="fs_row">
                        <select id="file_search_tool" name="file_search_tool"></select>
                        <button type="button" id="fs_save_btn">Use Selected</button>
                        <button type="button" id="fs_delete_store_btn" class="disable_btn">Delete Store</button>
                    </div>
                </div>
                <div class="fs_section">
                    <label for="fs_new_store_name">Create New Store:</label>
                    <div class="fs_row">
                        <input type="text" id="fs_new_store_name" placeholder="Store display name">
                        <button type="button" id="fs_create_store_btn">Create Store</button>
                    </div>
                </div>
                <div class="fs_section">
                    <label for="fs_upload_file">Upload Document to Selected Store:</label>
                    <div class="fs_row">
                        <input type="file" id="fs_upload_file">
                        <button type="button" id="fs_upload_btn">Upload</button>
                    </div>
                </div>
                <div class="fs_section">
                    <strong>Documents in Selected Store:</strong>
                    <div id="fs_docs_list" class="fs_docs_list">Select a store to view documents.</div>
                </div>
            </div>`;

        global.closeDialogs?.();
        global.createDialog?.(html, 0, 'optionsDialog');

        if (!geminiApiKey) {
            global.addWarning?.('No Google Gemini API key configured yet.', false);
            return;
        }

        const client = new GeminiFileSearchApiClient(geminiApiKey);
        const selectEl = document.getElementById('file_search_tool');
        const docsListEl = document.getElementById('fs_docs_list');

        async function refreshDocuments(storeName) {
            if (!docsListEl) return;
            if (!storeName) {
                docsListEl.textContent = 'No store selected.';
                return;
            }
            docsListEl.textContent = 'Loading documents...';
            try {
                const res = await client.listDocumentsInStore(storeName);
                const docs = res.documents || [];
                if (docs.length === 0) {
                    docsListEl.textContent = 'No documents in this store yet.';
                    return;
                }
                docsListEl.innerHTML = '';
                docs.forEach(doc => {
                    const row = document.createElement('div');
                    row.className = 'fs_doc_row';
                    const nameSpan = document.createElement('span');
                    nameSpan.textContent = doc.displayName || doc.name;
                    const delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    delBtn.className = 'disable_btn';
                    delBtn.textContent = 'Remove';
                    delBtn.onclick = async () => {
                        try {
                            await client.deleteDocumentInStore(doc.name);
                            global.addWarning?.('Document removed.', true, 'success_dialog');
                            await refreshDocuments(storeName);
                        } catch (err) {
                            global.addWarning?.('Failed to remove document: ' + err.message, false, 'fail_dialog');
                        }
                    };
                    row.append(nameSpan, delBtn);
                    docsListEl.appendChild(row);
                });
            } catch (err) {
                docsListEl.textContent = 'Could not load documents: ' + err.message;
            }
        }

        async function refreshStores(selectStoreName) {
            if (!selectEl) return;
            selectEl.innerHTML = '<option value="">Loading...</option>';
            try {
                const res = await client.listStores();
                const stores = res.fileSearchStores || [];
                selectEl.innerHTML = '';
                if (stores.length === 0) {
                    selectEl.innerHTML = '<option value="">No stores found — create one below</option>';
                    await refreshDocuments('');
                    return;
                }
                stores.forEach(s => {
                    const opt = document.createElement('option');
                    opt.value = s.name;
                    opt.textContent = s.displayName || s.name;
                    if ((selectStoreName && s.name === selectStoreName) || (!selectStoreName && s.name === activeStoreId)) {
                        opt.selected = true;
                    }
                    selectEl.appendChild(opt);
                });
                await refreshDocuments(selectEl.value);
            } catch (err) {
                selectEl.innerHTML = '<option value="">Error loading stores</option>';
                global.addWarning?.('Error listing File Search stores: ' + esc(err.message), false, 'fail_dialog');
            }
        }

        selectEl.onchange = () => refreshDocuments(selectEl.value);

        document.getElementById('fs_save_btn').onclick = () => {
            const val = selectEl.value.trim();
            if (val) {
                localStorage.setItem('file_search_store_id', val);
                global.file_search_store_id = val;
                global.addWarning?.('File Search store selected!', true, 'success_dialog');
            }
            global.closeDialogs?.();
        };

        document.getElementById('fs_create_store_btn').onclick = async () => {
            const nameInput = document.getElementById('fs_new_store_name');
            const name = nameInput?.value.trim();
            if (!name) return;
            try {
                const created = await client.createStore(name);
                if (nameInput) nameInput.value = '';
                localStorage.setItem('file_search_store_id', created.name);
                global.file_search_store_id = created.name;
                global.addWarning?.(`Store "${esc(name)}" created!`, true, 'success_dialog');
                await refreshStores(created.name);
            } catch (err) {
                global.addWarning?.('Create store failed: ' + esc(err.message), false, 'fail_dialog');
            }
        };

        document.getElementById('fs_delete_store_btn').onclick = async () => {
            const storeName = selectEl.value;
            if (!storeName) return;
            if (!confirm('Delete this File Search store and all its indexed documents?')) return;
            try {
                await client.deleteStore(storeName, true);
                if (localStorage.getItem('file_search_store_id') === storeName) {
                    localStorage.removeItem('file_search_store_id');
                    global.file_search_store_id = '';
                }
                global.addWarning?.('Store deleted.', true, 'success_dialog');
                await refreshStores('');
            } catch (err) {
                global.addWarning?.('Delete store failed: ' + esc(err.message), false, 'fail_dialog');
            }
        };

        document.getElementById('fs_upload_btn').onclick = async () => {
            const storeName = selectEl.value;
            const fileInput = document.getElementById('fs_upload_file');
            const file = fileInput?.files?.[0];
            if (!storeName || !file) {
                global.addWarning?.('Select a store and a file first.', true, 'fail_dialog');
                return;
            }
            try {
                global.addWarning?.(`Uploading ${esc(file.name)}...`, true);
                await client.uploadFileToStore(storeName, file);
                if (fileInput) fileInput.value = '';
                global.addWarning?.('File indexed successfully!', true, 'success_dialog');
                await refreshDocuments(storeName);
            } catch (err) {
                global.addWarning?.('Upload failed: ' + esc(err.message), false, 'fail_dialog');
            }
        };

        await refreshStores(activeStoreId);
    }

    global.GeminiFileSearchApiClient = GeminiFileSearchApiClient;
    global.dialogFileSearchTool = openFileSearchManager;
})(window);
