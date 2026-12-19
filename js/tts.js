(function (global) {
    'use strict';

    const DEFAULT_ELEVEN_VOICE = 'pFZP5JQG7iQjIQuC4Bku'; // Lily
    let activeAudio = null;
    let activeButton = null;
    let activeObjectUrl = null;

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

    async function fetchTtsAudioBuffer(text) {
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

            const key = (localStorage.getItem('elabs_api_key') || '').trim();
            if (!key) {
                global.addWarning?.('Please configure an ElevenLabs API key in More Options to use TTS.', true, 'fail_dialog');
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
                const arrayBuf = await fetchTtsAudioBuffer(speechText);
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
