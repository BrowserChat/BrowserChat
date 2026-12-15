(function (global) {
    'use strict';

    const DEFAULT_ELEVEN_VOICE = 'pFZP5JQG7iQjIQuC4Bku'; // Lily
    let activeAudio = null;
    let activeButton = null;
    let activeObjectUrl = null;

    function getTtsProvider() {
        const stored = localStorage.getItem('tts_provider');
        if (stored) return stored;
        if (localStorage.getItem('elabs_api_key')) return 'elevenlabs';
        return 'browser';
    }

    function cleanTextForSpeech(raw) {
        if (!raw) return '';
        const parser = new DOMParser();
        const doc = parser.parseFromString(String(raw), 'text/html');
        doc.querySelectorAll('details, pre, code, script, style').forEach(el => el.remove());
        return (doc.body.textContent || '')
            .replace(/```[\s\S]*?```/g, ' ')
            .replace(/`[^`]+`/g, ' ')
            .replace(/https?:\/\/\S+/g, '')
            .replace(/[*#_~>]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function stopCurrentAudio() {
        if (global.speechSynthesis) {
            global.speechSynthesis.cancel();
        }
        if (activeAudio) {
            activeAudio.pause();
            activeAudio = null;
        }
        if (activeObjectUrl) {
            URL.revokeObjectURL(activeObjectUrl);
            activeObjectUrl = null;
        }
        if (activeButton) {
            activeButton.classList.add('play_audio_btn');
            activeButton.classList.remove('pause_audio_btn');
            activeButton = null;
        }
    }

    function setBtnPlaying(btn, playing) {
        if (!btn) return;
        if (playing) {
            btn.classList.remove('play_audio_btn');
            btn.classList.add('pause_audio_btn');
        } else {
            btn.classList.add('play_audio_btn');
            btn.classList.remove('pause_audio_btn');
        }
    }

    function speakWithBrowser(text, btn) {
        if (!global.speechSynthesis) {
            global.addWarning?.('Browser Text-to-Speech is not supported in this browser.', true, 'fail_dialog');
            return;
        }
        if (activeButton === btn && global.speechSynthesis.speaking) {
            stopCurrentAudio();
            return;
        }
        stopCurrentAudio();
        const utterance = new SpeechSynthesisUtterance(text);
        const preferredLang = localStorage.getItem('tts_lang') || navigator.language || 'en-US';
        utterance.lang = preferredLang;
        activeButton = btn;
        setBtnPlaying(btn, true);

        utterance.onend = () => {
            setBtnPlaying(btn, false);
            if (activeButton === btn) activeButton = null;
        };
        utterance.onerror = () => {
            setBtnPlaying(btn, false);
            if (activeButton === btn) activeButton = null;
        };
        global.speechSynthesis.speak(utterance);
    }

    async function fetchTtsAudioBuffer(text, provider) {
        if (provider === 'openai') {
            const key = localStorage.getItem('openai.api_key');
            if (!key) throw new Error('OpenAI API key is not configured.');
            const voice = localStorage.getItem('openai_tts_voice') || 'alloy';
            const res = await fetch('https://api.openai.com/v1/audio/speech', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${key}`
                },
                body: JSON.stringify({
                    model: 'gpt-4o-mini-tts',
                    input: text.slice(0, 4096),
                    voice
                })
            });
            if (!res.ok) {
                throw new Error(`OpenAI TTS error (${res.status})`);
            }
            return await res.arrayBuffer();
        }

        // ElevenLabs
        const key = localStorage.getItem('elabs_api_key');
        if (!key) throw new Error('ElevenLabs API key is not configured.');
        const voiceId = localStorage.getItem('elabs_voice_id') || DEFAULT_ELEVEN_VOICE;
        const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xi-api-key': key
            },
            body: JSON.stringify({
                text: text.slice(0, 5000),
                model_id: 'eleven_flash_v2_5',
                voice_settings: { stability: 0.5, similarity_boost: 0.75 }
            })
        });
        if (!res.ok) {
            let errMsg = `ElevenLabs error (${res.status})`;
            try {
                const err = await res.json();
                errMsg = err?.detail?.message || JSON.stringify(err);
            } catch {
                // ignore
            }
            throw new Error(errMsg);
        }
        return await res.arrayBuffer();
    }

    function genAudio(text, div) {
        if (!div) return false;
        const enabled = localStorage.getItem('audio_feature') === '1';
        if (!enabled) return false;

        // Avoid duplicate button on same message element
        if (div.querySelector('.play_audio_btn, .pause_audio_btn')) {
            return true;
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'play_audio_btn';
        btn.setAttribute('aria-label', 'Read aloud');
        btn.title = 'Read aloud';
        div.append(btn);

        let cachedBufferUrl = null;
        let localAudio = null;
        let isLoading = false;

        btn.onclick = async () => {
            const speechText = cleanTextForSpeech(text);
            if (!speechText) {
                global.addWarning?.('No readable text found.', true);
                return;
            }

            const provider = getTtsProvider();
            if (provider === 'browser') {
                speakWithBrowser(speechText, btn);
                return;
            }

            if (localAudio) {
                if (localAudio.paused) {
                    if (activeAudio && activeAudio !== localAudio) stopCurrentAudio();
                    activeAudio = localAudio;
                    activeButton = btn;
                    localAudio.play();
                    setBtnPlaying(btn, true);
                } else {
                    localAudio.pause();
                    setBtnPlaying(btn, false);
                }
                return;
            }

            if (isLoading) return;
            isLoading = true;
            stopCurrentAudio();
            setBtnPlaying(btn, true);

            try {
                const arrayBuf = await fetchTtsAudioBuffer(speechText, provider);
                const blob = new Blob([arrayBuf], { type: 'audio/mpeg' });
                cachedBufferUrl = URL.createObjectURL(blob);
                activeObjectUrl = cachedBufferUrl;
                localAudio = new Audio(cachedBufferUrl);
                localAudio.className = 'eleven_audio';
                activeAudio = localAudio;
                activeButton = btn;

                localAudio.addEventListener('ended', () => {
                    setBtnPlaying(btn, false);
                    if (activeButton === btn) activeButton = null;
                });
                localAudio.addEventListener('pause', () => setBtnPlaying(btn, false));
                localAudio.addEventListener('play', () => setBtnPlaying(btn, true));

                await localAudio.play();
            } catch (error) {
                setBtnPlaying(btn, false);
                global.addWarning?.('Unable to generate audio: ' + (error.message || error), true, 'fail_dialog');
            } finally {
                isLoading = false;
            }
        };

        return true;
    }

    global.genAudio = genAudio;
    global.stopCurrentAudio = stopCurrentAudio;
})(window);
