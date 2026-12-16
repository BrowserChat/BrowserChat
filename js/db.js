(function (global) {
    'use strict';

    const DB_NAME = 'orionchat_db';
    const DB_VERSION = 1;
    const STORE_CHATS = 'chats';
    const MIGRATION_FLAG = 'orion_idb_migrated_v1';

    let dbInstance = null;
    let useLocalStorageFallback = false;
    let initPromise = null;

    function stripHtmlToPlainText(raw) {
        if (!raw) return '';
        const str = String(raw);
        // Strip <details>...</details> blocks (search results / captions / reasoning) before topic extraction
        const withoutDetails = str.replace(/<details[\s\S]*?<\/details>/gi, ' ');
        const parser = new DOMParser();
        const doc = parser.parseFromString(withoutDetails, 'text/html');
        return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function deriveTitle(chatObj) {
        if (chatObj.title && String(chatObj.title).trim()) {
            return String(chatObj.title).trim();
        }
        const firstUser = (chatObj.messages || []).find(m => m.role === 'user') || chatObj.messages?.[0];
        if (!firstUser || !firstUser.content) return 'New Chat';
        const plain = stripHtmlToPlainText(firstUser.content);
        return plain.substring(0, 80) || 'Attachment Chat';
    }

    function openIndexedDB() {
        return new Promise((resolve, reject) => {
            if (!global.indexedDB) {
                reject(new Error('IndexedDB unavailable'));
                return;
            }
            let settled = false;
            const timer = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    reject(new Error('IndexedDB open timeout'));
                }
            }, 3000);
            const req = global.indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(STORE_CHATS)) {
                    const store = db.createObjectStore(STORE_CHATS, { keyPath: 'id' });
                    store.createIndex('last_interact', 'last_interact', { unique: false });
                }
            };
            req.onsuccess = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(req.result);
            };
            req.onerror = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                reject(req.error || new Error('IndexedDB open error'));
            };
            req.onblocked = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                reject(new Error('IndexedDB open blocked'));
            };
        });
    }

    function txPromise(storeName, mode, fn) {
        return new Promise((resolve, reject) => {
            try {
                const tx = dbInstance.transaction(storeName, mode);
                const store = tx.objectStore(storeName);
                const result = fn(store);
                tx.oncomplete = () => resolve(result?._result ?? result?.result);
                tx.onerror = () => reject(tx.error);
                if (result && typeof result.onsuccess !== 'undefined') {
                    result.onsuccess = (e) => {
                        result._result = e.target.result;
                    };
                }
            } catch (err) {
                reject(err);
            }
        });
    }

    async function migrateFromLocalStorage() {
        if (localStorage.getItem(MIGRATION_FLAG) === '1') return;

        const keysToMigrate = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && /^\d+$/.test(key)) {
                keysToMigrate.push(key);
            }
        }

        for (const key of keysToMigrate) {
            try {
                const raw = localStorage.getItem(key);
                if (!raw) continue;
                const parsed = JSON.parse(raw);
                if (!parsed || !Array.isArray(parsed.messages)) continue;
                const chatRecord = {
                    id: String(key),
                    messages: parsed.messages,
                    title: parsed.title || deriveTitle(parsed),
                    last_interact: Number(parsed.last_interact) || Number(key) || Date.now(),
                    pinned: Boolean(parsed.pinned),
                    model: parsed.model || null,
                    platform: parsed.platform || null,
                    system_prompt: parsed.system_prompt ?? null
                };
                await saveChat(chatRecord);
                localStorage.removeItem(key);
            } catch (err) {
                console.warn('Skipping invalid localStorage chat during migration:', key, err);
            }
        }

        localStorage.setItem(MIGRATION_FLAG, '1');
    }

    async function init() {
        if (initPromise) return initPromise;
        initPromise = (async () => {
            try {
                dbInstance = await openIndexedDB();
                await migrateFromLocalStorage();
            } catch (err) {
                console.warn('IndexedDB unavailable, falling back to localStorage:', err);
                useLocalStorageFallback = true;
            }
        })();
        return initPromise;
    }

    async function getChat(id) {
        await init();
        const key = String(id);
        if (useLocalStorageFallback) {
            const raw = localStorage.getItem(key);
            if (!raw) return null;
            try {
                const parsed = JSON.parse(raw);
                return { id: key, ...parsed };
            } catch {
                return null;
            }
        }
        return await new Promise((resolve, reject) => {
            const tx = dbInstance.transaction(STORE_CHATS, 'readonly');
            const req = tx.objectStore(STORE_CHATS).get(key);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
            tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
        });
    }

    async function saveChat(chatObj) {
        await init();
        const id = String(chatObj.id);
        const record = {
            id,
            messages: Array.isArray(chatObj.messages) ? chatObj.messages : [],
            title: chatObj.title || deriveTitle(chatObj),
            last_interact: Number(chatObj.last_interact) || Number(id) || Date.now(),
            pinned: Boolean(chatObj.pinned),
            model: chatObj.model || null,
            platform: chatObj.platform || null,
            system_prompt: chatObj.system_prompt ?? null
        };

        if (useLocalStorageFallback) {
            localStorage.setItem(id, JSON.stringify(record));
            return record;
        }

        await new Promise((resolve, reject) => {
            const tx = dbInstance.transaction(STORE_CHATS, 'readwrite');
            tx.objectStore(STORE_CHATS).put(record);
            tx.oncomplete = () => resolve(record);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
        });
        return record;
    }

    async function deleteChat(id) {
        await init();
        const key = String(id);
        localStorage.removeItem(key);
        if (useLocalStorageFallback) return;
        await new Promise((resolve, reject) => {
            const tx = dbInstance.transaction(STORE_CHATS, 'readwrite');
            tx.objectStore(STORE_CHATS).delete(key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
        });
    }

    async function getAllChatRecords() {
        await init();
        if (useLocalStorageFallback) {
            const list = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && /^\d+$/.test(key)) {
                    try {
                        const parsed = JSON.parse(localStorage.getItem(key));
                        if (parsed && Array.isArray(parsed.messages) && parsed.messages.length > 0) {
                            list.push({ id: key, ...parsed });
                        }
                    } catch {
                        // ignore corrupted entry
                    }
                }
            }
            return list;
        }
        return await new Promise((resolve, reject) => {
            const tx = dbInstance.transaction(STORE_CHATS, 'readonly');
            const req = tx.objectStore(STORE_CHATS).getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => reject(req.error);
            tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
        });
    }

    async function listChatSummaries() {
        const records = await getAllChatRecords();
        const summaries = records
            .filter(r => Array.isArray(r.messages) && r.messages.length > 0)
            .map(r => ({
                id: String(r.id),
                title: deriveTitle(r),
                last_interact: Number(r.last_interact) || Number(r.id) || 0,
                pinned: Boolean(r.pinned),
                model: r.model || null,
                platform: r.platform || null,
                messageCount: r.messages.length
            }));

        summaries.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return b.last_interact - a.last_interact;
        });

        return summaries;
    }

    function escapeRegExp(string) {
        if (string === null || string === undefined) return '';
        return String(string).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    async function searchChats(rawQuery) {
        const normalized = String(rawQuery || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();

        if (!normalized) return [];

        const tokens = normalized.split(/\s+/).filter(Boolean);
        if (tokens.length === 0) return [];

        const pattern = tokens.map(escapeRegExp).join('|');
        const regex = new RegExp(pattern, 'gi');

        const records = await getAllChatRecords();
        records.sort((a, b) => (Number(b.last_interact) || 0) - (Number(a.last_interact) || 0));

        const results = [];
        records.forEach((chat, idx) => {
            if (!Array.isArray(chat.messages) || chat.messages.length === 0) return;
            let score = 0;
            const title = deriveTitle(chat);
            const normTitle = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const titleMatches = normTitle.match(regex);
            if (titleMatches) {
                score += titleMatches.length * 40;
            }

            let matchedSnippet = '';
            for (const msg of chat.messages) {
                const plain = stripHtmlToPlainText(msg?.content || '');
                const normPlain = plain.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                const matches = normPlain.match(regex);
                if (matches) {
                    score += msg.role === 'user' ? matches.length * 10 + 15 : matches.length;
                    if (!matchedSnippet) {
                        matchedSnippet = plain;
                    }
                }
            }

            if (score > 0) {
                results.push({
                    id: String(chat.id),
                    matches: score,
                    recency: idx,
                    title,
                    snippet: matchedSnippet || title,
                    last_interact: Number(chat.last_interact) || Number(chat.id) || 0
                });
            }
        });

        results.sort((a, b) => {
            if (b.matches !== a.matches) return b.matches - a.matches;
            return a.recency - b.recency;
        });

        return results;
    }

    async function exportAllChats() {
        const records = await getAllChatRecords();
        const out = {};
        for (const r of records) {
            out[String(r.id)] = r;
        }
        return out;
    }

    async function importChats(chatsMap) {
        if (!chatsMap || typeof chatsMap !== 'object') return 0;
        let count = 0;
        const entries = Array.isArray(chatsMap) ? chatsMap : Object.entries(chatsMap);
        if (Array.isArray(chatsMap)) {
            for (const item of entries) {
                if (item && item.id && Array.isArray(item.messages)) {
                    await saveChat(item);
                    count++;
                }
            }
        } else {
            for (const [id, item] of entries) {
                if (item && Array.isArray(item.messages)) {
                    await saveChat({ ...item, id: String(item.id || id) });
                    count++;
                }
            }
        }
        return count;
    }

    global.OrionDB = {
        init,
        getChat,
        saveChat,
        deleteChat,
        listChatSummaries,
        searchChats,
        exportAllChats,
        importChats,
        deriveTitle,
        stripHtmlToPlainText
    };
})(window);
