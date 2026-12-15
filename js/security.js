(function (global) {
    'use strict';

    const ALLOWED_TOOLS = new Set([
        'googleSearch',
        'youtubeCaption',
        'javascriptCodeExecution'
    ]);

    const BLOCKED_TAGS = new Set([
        'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'APPLET',
        'BASE', 'META', 'LINK', 'FORM', 'TEXTAREA', 'SELECT',
        'OPTION', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'MATH'
    ]);

    // Safe subset of SVG tags/attrs if needed later, or keep SVG blocked in untrusted markdown HTML
    // (Mermaid renders trusted SVG directly into a dedicated container after sanitization of source).

    const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'blob:']);
    const SAFE_MEDIA_DATA_RE = /^data:(image\/(png|jpe?g|gif|webp|bmp|ico)|audio\/(mpeg|mp3|wav|ogg|webm|aac)|video\/(mp4|webm|ogg));base64,[a-z0-9+/=\s]+$/i;

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escapeAttr(str) {
        return escapeHtml(str);
    }

    function isSafeUrl(rawUrl, allowMediaData) {
        if (!rawUrl) return false;
        const trimmed = String(rawUrl).trim();
        if (!trimmed) return false;
        // Disallow control characters and obfuscated schemes
        const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '');
        if (/^(javascript|vbscript|file):/i.test(normalized)) {
            return false;
        }
        if (/^data:/i.test(normalized)) {
            return Boolean(allowMediaData && SAFE_MEDIA_DATA_RE.test(trimmed));
        }
        if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
            return true;
        }
        try {
            const parsed = new URL(trimmed, 'https://example.invalid');
            return SAFE_URL_PROTOCOLS.has(parsed.protocol);
        } catch {
            return false;
        }
    }

    function sanitizeNode(node, doc) {
        const children = Array.from(node.childNodes);
        for (const child of children) {
            if (child.nodeType === Node.COMMENT_NODE) {
                child.remove();
                continue;
            }
            if (child.nodeType !== Node.ELEMENT_NODE) {
                continue;
            }

            const tag = child.tagName.toUpperCase();

            // Allow trusted YouTube embed iframes only
            if (tag === 'IFRAME') {
                const src = child.getAttribute('src') || '';
                const isYt = /^https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\/[a-zA-Z0-9_-]{11}(\?.*)?$/.test(src);
                if (!isYt) {
                    child.remove();
                    continue;
                }
                for (const attr of Array.from(child.attributes)) {
                    if (!['src', 'id', 'class', 'title', 'allowfullscreen', 'loading', 'referrerpolicy'].includes(attr.name.toLowerCase())) {
                        child.removeAttribute(attr.name);
                    }
                }
                child.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
                continue;
            }

            if (BLOCKED_TAGS.has(tag)) {
                child.remove();
                continue;
            }

            if (tag === 'INPUT') {
                const type = (child.getAttribute('type') || '').toLowerCase();
                if (type !== 'checkbox') {
                    child.remove();
                    continue;
                }
                child.setAttribute('disabled', 'disabled');
            }

            // Clean attributes
            for (const attr of Array.from(child.attributes)) {
                const name = attr.name.toLowerCase();
                const val = attr.value;

                if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction' || name === 'style' && /expression\s*\(|javascript:|url\s*\(/i.test(val)) {
                    child.removeAttribute(attr.name);
                    continue;
                }

                if (name === 'href' || name === 'xlink:href') {
                    if (!isSafeUrl(val, false)) {
                        child.removeAttribute(attr.name);
                    }
                    continue;
                }

                if (name === 'src' || name === 'poster') {
                    const allowMedia = tag === 'IMG' || tag === 'AUDIO' || tag === 'VIDEO' || tag === 'SOURCE';
                    if (!isSafeUrl(val, allowMedia)) {
                        child.removeAttribute(attr.name);
                    }
                    continue;
                }

                // Prevent DOM clobbering of global window properties via id/name
                if (name === 'id' || name === 'name') {
                    if (['window', 'document', 'location', 'localStorage', 'Orion', 'PLATFORM_DATA'].includes(val)) {
                        child.removeAttribute(attr.name);
                    }
                }
            }

            if (tag === 'A') {
                child.setAttribute('target', '_blank');
                child.setAttribute('rel', 'noopener noreferrer');
            }

            sanitizeNode(child, doc);
        }
    }

    function sanitizeHtml(dirtyHtml) {
        if (dirtyHtml === null || dirtyHtml === undefined) return '';
        const str = String(dirtyHtml);
        if (!str) return '';

        // If external DOMPurify is available, still run our YouTube/link policies or let DOMPurify clean first
        const parser = new DOMParser();
        const doc = parser.parseFromString(str, 'text/html');
        sanitizeNode(doc.body, doc);
        return doc.body.innerHTML;
    }

    function isAllowedTool(name) {
        return typeof name === 'string' && ALLOWED_TOOLS.has(name);
    }

    // Web Crypto AES-GCM + PBKDF2 backup encryption
    function bytesToBase64(bytes) {
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(binary);
    }

    function base64ToBytes(b64) {
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    }

    async function deriveAesKey(password, salt, usage) {
        const enc = new TextEncoder();
        const keyMaterial = await crypto.subtle.importKey(
            'raw',
            enc.encode(password),
            'PBKDF2',
            false,
            ['deriveKey']
        );
        return crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: salt,
                iterations: 200000,
                hash: 'SHA-256'
            },
            keyMaterial,
            { name: 'AES-GCM', length: 256 },
            false,
            usage
        );
    }

    async function encryptBackupData(dataObj, password) {
        if (!crypto?.subtle) {
            throw new Error('Web Crypto API is unavailable in this context (requires HTTPS or localhost).');
        }
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await deriveAesKey(password, salt, ['encrypt']);
        const encoded = new TextEncoder().encode(JSON.stringify(dataObj));
        const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

        return {
            orion_encrypted_backup: true,
            version: 1,
            kdf: 'PBKDF2-SHA256',
            iterations: 200000,
            cipher: 'AES-GCM',
            salt: bytesToBase64(salt),
            iv: bytesToBase64(iv),
            data: bytesToBase64(new Uint8Array(ciphertext))
        };
    }

    async function decryptBackupData(envelope, password) {
        if (!crypto?.subtle) {
            throw new Error('Web Crypto API is unavailable in this context (requires HTTPS or localhost).');
        }
        const salt = base64ToBytes(envelope.salt);
        const iv = base64ToBytes(envelope.iv);
        const ciphertext = base64ToBytes(envelope.data);
        const key = await deriveAesKey(password, salt, ['decrypt']);
        const plainBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
        const decoded = new TextDecoder().decode(plainBuffer);
        return JSON.parse(decoded);
    }

    global.OrionSecurity = {
        ALLOWED_TOOLS,
        escapeHtml,
        escapeAttr,
        sanitizeHtml,
        isAllowedTool,
        isSafeUrl,
        encryptBackupData,
        decryptBackupData
    };
})(window);
