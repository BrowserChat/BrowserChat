(function (global) {
    'use strict';

    let stream = null;
    let mediaRecorder = null;
    let audioChunks = [];
    let shouldTranscribeOnStop = true;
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

    async function recordVoice() {
        const cfg = global.getSttConfig ? global.getSttConfig() : { groqKey: '' };
        if (!cfg.groqKey) {
            global.addWarning?.('Please configure a Groq API key in Options or More Options to use voice input (Whisper).', true, 'fail_dialog');
            global.toggleBtnOptions?.();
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

    function isRecording() {
        return Boolean(stream || (mediaRecorder && mediaRecorder.state === 'recording'));
    }

    function stopRecorder(transcribe = true) {
        shouldTranscribeOnStop = transcribe;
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
        if (!transcribe) {
            global.toggleBtnOptions?.();
        }
    }

    document.addEventListener('click', (e) => {
        if (e.target?.closest?.('#cancel_rec_btn')) {
            e.preventDefault();
            stopRecorder(false);
        }
    });

    global.recordVoice = recordVoice;
    global.stopRecorder = stopRecorder;
    global.isRecording = isRecording;
    global.toggleRecAnimation = toggleRecAnimation;
})(window);
