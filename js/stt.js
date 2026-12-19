(function (global) {
    'use strict';

    let media_file = null;

    function getSttConfig() {
        const groqKey = (localStorage.getItem('groq.api_key') || '').trim();
        const language = (localStorage.getItem('stt_language') || '').trim();
        return { provider: 'groq', groqKey, language };
    }

    async function callWhisperEndpoint(fileOrBlob, filename, cfg) {
        const apiKey = cfg.groqKey;
        if (!apiKey) {
            throw new Error('Please add a valid Groq API key in Options or More Options to use Whisper transcription.');
        }

        const apiUrl = 'https://api.groq.com/openai/v1/audio/transcriptions';
        const model = 'whisper-large-v3-turbo';

        const formData = new FormData();
        formData.append('file', fileOrBlob, filename);
        formData.append('model', model);
        formData.append('response_format', 'json');
        if (cfg.language) {
            formData.append('language', cfg.language);
        }

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${apiKey}` },
            body: formData
        });
        const result = await response.json();
        if (!response.ok || result.error) {
            throw new Error(result.error?.message || JSON.stringify(result));
        }
        return result.text || '';
    }

    async function transcribeAudio() {
        const cfg = getSttConfig();
        const inputEl = document.querySelector('#fileInput');
        const targetFile = media_file || inputEl?.files?.[0];
        if (!targetFile) {
            global.addWarning?.('No audio/video file selected.', true, 'fail_dialog');
            return;
        }

        global.toggleAiGenAnimation?.(true);
        global.toggleAnimation?.();
        global.base64String = '';
        global.mimeType = '';

        try {
            const text = await callWhisperEndpoint(targetFile, targetFile.name || 'media.webm', cfg);
            if (text) {
                const escaped = global.OrionSecurity ? global.OrionSecurity.escapeHtml(text) : text;
                const html = `<b>transcription.txt</b>:<pre><code class="language-text hljs">${escaped}</code></pre>`;
                await global.addConversation?.('assistant', html);
                global.enableCopyForCode?.();
            } else {
                global.addWarning?.('Transcription returned empty text.', true, 'fail_dialog');
            }
        } catch (error) {
            console.error(error);
            global.addWarning?.('Transcription error: ' + (error.message || error), false, 'fail_dialog');
        } finally {
            media_file = null;
            if (inputEl) inputEl.value = '';
            global.toggleAiGenAnimation?.(false);
            global.toggleAnimation?.(true);
            global.removeAttachment?.();
        }
    }

    async function transcribeAudioFromRecording(audioBlob, filename = 'recording.webm') {
        const cfg = getSttConfig();
        if (!audioBlob) return;

        global.toggleAiGenAnimation?.(true);
        try {
            const text = await callWhisperEndpoint(audioBlob, filename, cfg);
            if (text) {
                const ta = document.querySelector('#ta_chat');
                if (ta) {
                    ta.value = text;
                    global.startChat?.();
                }
            }
        } catch (error) {
            console.error(error);
            global.addWarning?.('Voice transcription error: ' + (error.message || error), false, 'fail_dialog');
        } finally {
            global.toggleAiGenAnimation?.(false);
            global.toggleBtnOptions?.();
        }
    }

    function bindFileTranscribePrompt() {
        const inputFile = document.querySelector('#fileInput');
        if (!inputFile || inputFile.dataset.sttBound === '1') return;
        inputFile.dataset.sttBound = '1';

        inputFile.addEventListener('change', () => {
            const file = inputFile.files?.[0];
            if (!file) return;
            const cfg = getSttConfig();
            const mediaKind = (file.type || '').split('/')[0];
            if ((mediaKind === 'audio' || mediaKind === 'video') && cfg.groqKey) {
                media_file = file;
                const safeKind = global.OrionSecurity ? global.OrionSecurity.escapeHtml(mediaKind) : mediaKind;
                const msg = `<p>Audio/video detected (${safeKind}). Transcribe with Whisper?</p>
                    <p><button class="btn_special" onclick="transcribeAudio();closeDialogs();">Yes, Transcribe</button>
                    <button class="btn_special" onclick="closeDialogs();">No, Keep as Attachment</button></p>`;
                global.addWarning?.(msg, false);
            }
        });
    }

    bindFileTranscribePrompt();

    global.transcribeAudio = transcribeAudio;
    global.transcribeAudioFromRecording = transcribeAudioFromRecording;
    global.getSttConfig = getSttConfig;
})(window);
