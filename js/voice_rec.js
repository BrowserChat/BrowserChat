(function (global) {
    'use strict';

    let stream = null;
    let mediaRecorder = null;
    let audioChunks = [];
    let shouldTranscribeOnStop = true;
    let speechRecognition = null;
    let recordingMime = 'audio/webm';

    function pickSupportedMimeType() {
        if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
            return '';
        }
        const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
        return candidates.find(t => MediaRecorder.isTypeSupported(t)) || '';
    }

    function toggleRecAnimation(display = '') {
        const recAnimation = document.querySelector('.recording-animation');
        if (!recAnimation) return;
        if (display) {
            recAnimation.style.display = display;
        } else {
            recAnimation.style.display = recAnimation.style.display === 'flex' ? 'none' : 'flex';
        }
    }

    function startBrowserSpeechRecognition() {
        const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition;
        if (!SpeechRec) {
            global.addWarning?.('Browser Speech Recognition is not supported. Configure Groq or OpenAI key for Whisper.', false, 'fail_dialog');
            global.toggleBtnOptions?.();
            return;
        }
        speechRecognition = new SpeechRec();
        speechRecognition.lang = localStorage.getItem('stt_language') || navigator.language || 'en-US';
        speechRecognition.interimResults = true;
        speechRecognition.continuous = true;

        const ta = document.querySelector('#ta_chat');
        let finalTranscript = '';

        speechRecognition.onresult = (event) => {
            let interim = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const transcript = event.results[i][0].transcript;
                if (event.results[i].isFinal) {
                    finalTranscript += transcript + ' ';
                } else {
                    interim += transcript;
                }
            }
            if (ta) {
                ta.value = (finalTranscript + interim).trim();
                global.toggleBtnOptions?.();
            }
        };

        speechRecognition.onerror = (event) => {
            console.error('SpeechRecognition error:', event.error);
            if (event.error !== 'aborted') {
                global.addWarning?.('Speech recognition error: ' + event.error, true, 'fail_dialog');
            }
            stopRecorder(false);
        };

        speechRecognition.onend = () => {
            toggleRecAnimation('none');
            speechRecognition = null;
            if (ta && ta.value.trim() && shouldTranscribeOnStop) {
                global.startChat?.();
            }
            global.toggleBtnOptions?.();
        };

        shouldTranscribeOnStop = true;
        speechRecognition.start();
        toggleRecAnimation('flex');
    }

    async function recordVoice() {
        const cfg = global.getSttConfig ? global.getSttConfig() : { provider: 'browser', groqKey: '', openaiKey: '' };
        if (cfg.provider === 'browser' && !cfg.groqKey && !cfg.openaiKey) {
            startBrowserSpeechRecognition();
            return;
        }
        if (cfg.provider === 'browser') {
            startBrowserSpeechRecognition();
            return;
        }

        if (stream) return;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const chosenMime = pickSupportedMimeType();
            recordingMime = chosenMime || 'audio/webm';
            mediaRecorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
            audioChunks = [];
            shouldTranscribeOnStop = true;

            mediaRecorder.ondataavailable = (event) => {
                if (event.data && event.data.size > 0) {
                    audioChunks.push(event.data);
                }
            };

            mediaRecorder.onstop = () => {
                const chunks = audioChunks;
                audioChunks = [];
                if (!shouldTranscribeOnStop || chunks.length === 0) return;
                const mime = mediaRecorder?.mimeType || recordingMime;
                const blob = new Blob(chunks, { type: mime });
                const ext = mime.includes('mp4') ? 'm4a' : (mime.includes('ogg') ? 'ogg' : 'webm');
                global.transcribeAudioFromRecording?.(blob, `recording.${ext}`);
            };

            mediaRecorder.start();
            toggleRecAnimation('flex');
        } catch (err) {
            console.error('Microphone error:', err);
            global.addWarning?.('Microphone access denied or unavailable.', true, 'fail_dialog');
            stopRecorder(false);
        }
    }

    function stopRecorder(transcribe = true) {
        shouldTranscribeOnStop = transcribe;
        if (speechRecognition) {
            try {
                speechRecognition.stop();
            } catch {
                // ignore
            }
        }
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            try {
                mediaRecorder.stop();
            } catch {
                // ignore
            }
        }
        if (stream && stream.getTracks) {
            stream.getTracks().forEach(track => track.stop());
        }
        stream = null;
        toggleRecAnimation('none');
    }

    global.recordVoice = recordVoice;
    global.stopRecorder = stopRecorder;
    global.toggleRecAnimation = toggleRecAnimation;
})(window);
