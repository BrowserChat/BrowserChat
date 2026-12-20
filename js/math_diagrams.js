(function (global) {
    'use strict';

    let katexLoaded = false;
    let katexPromise = null;
    let mermaidLoaded = false;
    let mermaidPromise = null;

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src;
            s.async = true;
            s.onload = resolve;
            s.onerror = () => reject(new Error(`Failed to load ${src}`));
            document.head.appendChild(s);
        });
    }

    function loadCss(href) {
        if (document.querySelector(`link[href="${href}"]`)) return;
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = href;
        document.head.appendChild(l);
    }

    async function ensureKatex() {
        if (katexLoaded && global.renderMathInElement) return true;
        if (!navigator.onLine) return false;
        if (!katexPromise) {
            katexPromise = (async () => {
                try {
                    loadCss('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css');
                    await loadScript('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js');
                    await loadScript('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js');
                    katexLoaded = Boolean(global.renderMathInElement);
                    return katexLoaded;
                } catch {
                    return false;
                }
            })();
        }
        return katexPromise;
    }

    async function ensureMermaid() {
        if (mermaidLoaded && global.mermaid) return true;
        if (!navigator.onLine) return false;
        if (!mermaidPromise) {
            mermaidPromise = (async () => {
                try {
                    await loadScript('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js');
                    if (global.mermaid) {
                        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                        global.mermaid.initialize({
                            startOnLoad: false,
                            theme: isDark ? 'dark' : 'default',
                            securityLevel: 'strict'
                        });
                        mermaidLoaded = true;
                    }
                    return mermaidLoaded;
                } catch {
                    return false;
                }
            })();
        }
        return mermaidPromise;
    }

    async function enhanceMessageContainer(container) {
        if (!container) return;

        // 1. Math (KaTeX)
        const text = container.textContent || '';
        if (/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/.test(text)) {
            const ok = await ensureKatex();
            if (ok && global.renderMathInElement) {
                try {
                    global.renderMathInElement(container, {
                        delimiters: [
                            { left: '$$', right: '$$', display: true },
                            { left: '\\[', right: '\\]', display: true },
                            { left: '$', right: '$', display: false },
                            { left: '\\(', right: '\\)', display: false }
                        ],
                        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'],
                        throwOnError: false
                    });
                } catch {
                    // ignore malformed math
                }
            }
        }

        // 2. Mermaid diagrams
        const mermaidBlocks = container.querySelectorAll('pre code.language-mermaid, pre code.mermaid');
        if (mermaidBlocks.length > 0) {
            const ok = await ensureMermaid();
            if (ok && global.mermaid) {
                for (let i = 0; i < mermaidBlocks.length; i++) {
                    const codeEl = mermaidBlocks[i];
                    const pre = codeEl.closest('pre');
                    if (!pre || pre.dataset.mermaidRendered === '1') continue;
                    const diagramSource = codeEl.textContent || '';
                    try {
                        const id = 'orion_mermaid_' + Date.now() + '_' + i + '_' + Math.floor(Math.random() * 1000);
                        const { svg } = await global.mermaid.render(id, diagramSource);
                        const wrapper = document.createElement('div');
                        wrapper.className = 'mermaid_diagram_wrapper';
                        wrapper.innerHTML = svg;
                        pre.dataset.mermaidRendered = '1';
                        pre.after(wrapper);
                    } catch {
                        // Keep original code block if diagram syntax invalid
                    }
                }
            }
        }
    }

    function injectPreviewNavGuard(htmlDoc) {
        const guardScript = `<script>
(function(){
  document.addEventListener('click', function(e){
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if(!a) return;
    var href = (a.getAttribute('href') || '').trim();
    if(!href || href.charAt(0) === '#'){
      e.preventDefault();
      var id = href.slice(1);
      if(!id){ window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      try { id = decodeURIComponent(id); } catch(_) {}
      var target = document.getElementById(id) || document.getElementsByName(id)[0];
      if(target) target.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if(!/^(https?:|mailto:|tel:)/i.test(href)){
      e.preventDefault();
      return;
    }
    if(!a.getAttribute('target')) a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  }, true);
  document.addEventListener('submit', function(e){
    var form = e.target;
    if(!form) return;
    var action = (form.getAttribute('action') || '').trim();
    if(!action || !/^https?:/i.test(action)) e.preventDefault();
  }, true);
})();
${'<'}/script>`;
        if (/<\/body>(?![\s\S]*<\/body>)/i.test(htmlDoc)) {
            return htmlDoc.replace(/<\/body>(?![\s\S]*<\/body>)/i, guardScript + '</body>');
        }
        return htmlDoc + guardScript;
    }

    // Inline Artifacts Split-View
    function openArtifactPreview(htmlDoc, title = 'Live Preview') {
        document.getElementById('artifact_pane')?.remove();
        const container = document.querySelector('.container');
        if (!container) return;

        const pane = document.createElement('aside');
        pane.id = 'artifact_pane';
        pane.className = 'artifact_pane open';
        pane.innerHTML = `
            <div class="artifact_header">
                <span class="artifact_title"></span>
                <div class="artifact_actions">
                    <button type="button" id="artifact_tab_preview" class="active save_btn">Preview</button>
                    <button type="button" id="artifact_tab_source" class="save_btn">Source</button>
                    <button type="button" id="artifact_newtab" class="save_btn">New Tab</button>
                    <button type="button" id="artifact_download" class="save_btn">Download</button>
                    <button type="button" id="artifact_close" class="save_btn" aria-label="Close preview">×</button>
                </div>
            </div>
            <div class="artifact_body">
                <iframe id="artifact_iframe" sandbox="allow-scripts allow-forms allow-modals allow-popups"></iframe>
                <pre id="artifact_source" class="ds_none"><code></code></pre>
            </div>`;
        container.classList.add('has_artifact');
        container.appendChild(pane);

        document.getElementById('artifact_close').onclick = closeArtifactPreview;
        document.getElementById('artifact_tab_preview').onclick = () => {
            document.getElementById('artifact_iframe').classList.remove('ds_none');
            document.getElementById('artifact_source').classList.add('ds_none');
            document.getElementById('artifact_tab_preview').classList.add('active');
            document.getElementById('artifact_tab_source').classList.remove('active');
        };
        document.getElementById('artifact_tab_source').onclick = () => {
            document.getElementById('artifact_iframe').classList.add('ds_none');
            document.getElementById('artifact_source').classList.remove('ds_none');
            document.getElementById('artifact_tab_source').classList.add('active');
            document.getElementById('artifact_tab_preview').classList.remove('active');
        };

        pane.querySelector('.artifact_title').textContent = title;
        const iframe = document.getElementById('artifact_iframe');
        iframe.srcdoc = injectPreviewNavGuard(htmlDoc);

        const sourceCode = pane.querySelector('#artifact_source code');
        sourceCode.textContent = htmlDoc;

        document.getElementById('artifact_newtab').onclick = () => {
            localStorage.setItem('preview', htmlDoc);
            window.open('labs/preview', '_blank', 'noopener');
        };

        document.getElementById('artifact_download').onclick = () => {
            const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'orion_artifact.html';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        };
    }

    function closeArtifactPreview() {
        const pane = document.getElementById('artifact_pane');
        const container = document.querySelector('.container');
        if (pane) pane.remove();
        if (container) container.classList.remove('has_artifact');
    }

    function renderMarkdownWithMath(rawText, mdConverter) {
        const text = String(rawText || '');
        if (!mdConverter) return text;

        const codeTokens = [];
        const mathTokens = [];

        // 1. Temporarily protect fenced & inline code blocks from math extraction
        let protectedText = text.replace(/(```[\s\S]*?```|`[^`\n]+`)/g, (m) => {
            const id = codeTokens.length;
            codeTokens.push(m);
            return `ORIONCODETOKEN${id}END`;
        });

        // 2. Protect display & inline LaTeX math from Showdown escaping/emphasis
        protectedText = protectedText.replace(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g, (m) => {
            const id = mathTokens.length;
            mathTokens.push(m);
            return `ORIONMATHTOKEN${id}END`;
        });

        protectedText = protectedText.replace(/(^|[^\\$])\$(?!\s)([^$\n]*?\S)\$(?!\d)/g, (full, prefix, inner) => {
            // Avoid matching plain currency amounts like "$50 and $100"
            if (/^\d+([.,]\d+)?$/.test(inner.trim())) return full;
            const id = mathTokens.length;
            mathTokens.push(`$${inner}$`);
            return `${prefix}ORIONMATHTOKEN${id}END`;
        });

        // 3. Restore code tokens before Markdown conversion
        protectedText = protectedText.replace(/ORIONCODETOKEN(\d+)END/g, (_, idx) => codeTokens[Number(idx)] ?? '');

        // 4. Convert Markdown -> HTML and sanitize
        let html = mdConverter.makeHtml(protectedText);
        if (global.OrionSecurity?.sanitizeHtml) {
            html = global.OrionSecurity.sanitizeHtml(html);
        }

        // 5. Restore protected math blocks HTML-escaped for KaTeX auto-render
        const esc = global.OrionSecurity?.escapeHtml || ((s) => s);
        html = html.replace(/ORIONMATHTOKEN(\d+)END/g, (_, idx) => esc(mathTokens[Number(idx)] ?? ''));

        return html;
    }

    global.OrionEnhancements = {
        enhanceMessageContainer,
        openArtifactPreview,
        closeArtifactPreview,
        renderMarkdownWithMath
    };
})(window);
