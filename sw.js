const CACHE_NAME = 'orionchat-static-v4.0.12';
const STATIC_ASSETS = [
    './',
    './index.html',
    './favicon.png',
    './manifest.json',
    './css/chat.css',
    './css/highlight_js/themes/github-dark-dimmed.css',
    './js/library/showdown@2.1.0.js',
    './js/library/highlight.js',
    './js/security.js',
    './js/db.js',
    './js/md5.js',
    './js/prompts.js',
    './js/tools_list.js',
    './js/providers.js',
    './js/google_cse.js',
    './js/storage_manager.js',
    './js/tts.js',
    './js/stt.js',
    './js/voice_rec.js',
    './js/gemini_file_search.js',
    './js/math_diagrams.js',
    './js/script.js',
    './js/search_chats.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(STATIC_ASSETS).catch(() => {});
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // Never cache cross-origin API calls or localhost Ollama/RAG servers
    if (url.origin !== self.location.origin) {
        return;
    }

    event.respondWith(
        fetch(new Request(req, { cache: 'no-cache' }))
            .then((res) => {
                if (res && res.status === 200) {
                    const clone = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
                }
                return res;
            })
            .catch(() => caches.match(req))
    );
});
