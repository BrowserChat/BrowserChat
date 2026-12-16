(function (global) {
    'use strict';

    const BASE_PLATFORM_DATA = {
        openai: {
            models: ['gpt-6.1-terra'],
            name: 'OpenAI',
            get_models_endpoint: 'https://api.openai.com/v1/models',
            endpoint: 'https://api.openai.com/v1/chat/completions'
        },
        google: {
            models: ['gemini-3.8-flash'],
            name: 'Google',
            get_models_endpoint: 'https://generativelanguage.googleapis.com/v1beta/models?key={{api_key}}',
            endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/{{model}}:{{gen_mode}}?key={{api_key}}'
        },
        anthropic: {
            models: ['claude-fable-5-1'],
            name: 'Anthropic',
            get_models_endpoint: 'https://api.anthropic.com/v1/models',
            endpoint: 'https://api.anthropic.com/v1/messages'
        },
        openrouter: {
            models: ['deepseek/deepseek-v4.1-flash-1017'],
            name: 'OpenRouter',
            get_models_endpoint: 'https://openrouter.ai/api/v1/models',
            endpoint: 'https://openrouter.ai/api/v1/chat/completions'
        },
        meta: {
            models: ['muse-spark-1.3-contributor'],
            name: 'Meta AI',
            endpoint: 'https://api.meta.ai/v1/chat/completions'
        },
        groq: {
            models: ['qwen/qwen3.8-27b'],
            name: 'Groq',
            get_models_endpoint: 'https://api.groq.com/openai/v1/models',
            endpoint: 'https://api.groq.com/openai/v1/chat/completions'
        },
        cerebras: {
            models: ['gpt-oss-120b'],
            name: 'Cerebras',
            get_models_endpoint: 'https://api.cerebras.ai/v1/models',
            endpoint: 'https://api.cerebras.ai/v1/chat/completions'
        },
        deepseek: {
            models: ['deepseek-v4-pro'],
            name: 'DeepSeek',
            get_models_endpoint: 'https://api.deepseek.com/models',
            endpoint: 'https://api.deepseek.com/chat/completions'
        },
        cohere: {
            models: ['command-a-plus-05-2026'],
            name: 'Cohere',
            get_models_endpoint: 'https://api.cohere.com/v1/models',
            endpoint: 'https://api.cohere.com/v2/chat'
        },
        hyperbolic: {
            models: ['deepseek-ai/DeepSeek-V3-0324'],
            name: 'Hyperbolic',
            get_models_endpoint: 'https://api.hyperbolic.xyz/v1/models',
            endpoint: 'https://api.hyperbolic.xyz/v1/chat/completions'
        },
        xai: {
            models: ['grok-4-latest'],
            name: 'xAI',
            get_models_endpoint: 'https://api.x.ai/v1/models',
            endpoint: 'https://api.x.ai/v1/chat/completions'
        },
        together: {
            models: ['MiniMaxAI/MiniMax-M3'],
            name: 'Together AI',
            get_models_endpoint: 'https://api.together.xyz/v1/models',
            endpoint: 'https://api.together.xyz/v1/chat/completions'
        },
        deepinfra: {
            models: ['zai-org/GLM-5.3-Flash'],
            name: 'Deep Infra',
            get_models_endpoint: 'https://api.deepinfra.com/v1/openai/models',
            endpoint: 'https://api.deepinfra.com/v1/openai/chat/completions'
        },
        ollama: {
            models: [],
            name: 'Ollama',
            get_models_endpoint: 'http://localhost:11434/v1/models',
            endpoint: 'http://localhost:11434/v1/chat/completions'
        }
    };

    const PLATFORM_DATA = {};

    function getCustomProviders() {
        try {
            const raw = localStorage.getItem('custom_providers');
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    function saveCustomProviders(list) {
        localStorage.setItem('custom_providers', JSON.stringify(list));
        syncPlatformData();
    }

    function isTextOnlyFilterEnabled() {
        return true;
    }

    const NON_TEXT_MODEL_PATTERNS = [
        // Speech, transcription, TTS, realtime audio, music
        /(^|[\/_-])whisper([\/_.:-]|\d|$)/i,
        /(^|[\/_-])(tts|stt|transcribe|transcription)([\/_.:-]|\d|$)/i,
        /(^|[\/_-])(realtime|native-audio|live-audio)([\/_.:-]|\d|$)/i,
        /(gpt|gemini)-.*-audio([\/_.:-]|$)/i,
        /(^|[\/_-])(kokoro|bark|musicgen|lyria|orpheus|chatterbox|parler-tts|f5-tts|fish-speech|playai-tts|sesame-csm)([\/_.:-]|\d|$)/i,
        // Video generation
        /(^|[\/_-])(veo|sora|kling|luma|hunyuan-video|cogvideo)([\/_.:-]|\d|$)/i,
        /(^|[\/_-])wan2\.[0-9]/i,
        // Embeddings, rerankers, moderation, safety guards, legacy completions
        /(^|[\/_-])(embed|embedding|embeddings|text-embedding|gemini-embedding|nomic-embed|mxbai-embed|snowflake-arctic-embed|all-minilm|rerank|reranker|moderation|omni-moderation|text-moderation|llama-guard|prompt-guard|shieldgemma)([\/_.:-]|\d|$)/i,
        /(^|\/)(bge-|e5-|gte-)/i,
        /^(babbage|davinci|curie|ada)(-\d+)?$|^text-(davinci|curie|babbage|ada|similarity|search)-|^code-(davinci|cushman|search)-|^aqa$/i
    ];

    const IMAGE_MODEL_PATTERNS = [
        /(^|[\/_-])(dall-e|gpt-image|chatgpt-image|imagen|flux|sdxl|sd3|stable-diffusion|midjourney|ideogram|recraft|kandinsky|kolors|animatediff|dreamshaper|juggernaut|realvis)([\/_.:-]|\d|$)/i,
        /image-generation|image-preview|grok-.*image|grok-imagine|gemini-.*-image/i
    ];

    /**
     * Checks whether a fetched model is a text-generation / chat model using
     * provider API metadata (when present) and known non-text model ID patterns.
     * Image models are kept for Google Gemini (which natively supports image output in chat).
     */
    function isTextGenerationModel(modelId, meta, platformId) {
        const id = String(modelId || '').trim();
        if (!id) return false;
        const allowImageModels = platformId === 'google';

        if (meta && typeof meta === 'object') {
            if (platformId === 'google' && Array.isArray(meta.supportedGenerationMethods)) {
                if (!meta.supportedGenerationMethods.includes('generateContent')) {
                    return false;
                }
            }

            if (Array.isArray(meta.endpoints) && meta.endpoints.length > 0) {
                if (!meta.endpoints.includes('chat')) {
                    return false;
                }
            }

            if (typeof meta.type === 'string') {
                const t = meta.type.toLowerCase().trim();
                const nonTextTypes = [
                    'embedding', 'embeddings', 'rerank', 'moderation',
                    'audio', 'video', 'tts', 'stt', 'transcribe', 'speech', 'music'
                ];
                if (!allowImageModels) nonTextTypes.push('image');
                if (nonTextTypes.includes(t)) {
                    return false;
                }
            }

            if (typeof meta.task === 'string') {
                const task = meta.task.toLowerCase();
                if (/embed|audio|tts|stt|transcri|speech|video|rerank|moderat/.test(task)) {
                    return false;
                }
                if (!allowImageModels && /image/.test(task)) {
                    return false;
                }
            }

            const outModalities = Array.isArray(meta.architecture?.output_modalities)
                ? meta.architecture.output_modalities
                : (Array.isArray(meta.output_modalities) ? meta.output_modalities : null);
            if (outModalities && outModalities.length > 0) {
                const normalizedOut = outModalities.map(x => String(x).toLowerCase());
                if (!normalizedOut.includes('text') && !(allowImageModels && normalizedOut.includes('image'))) {
                    return false;
                }
            } else if (typeof meta.architecture?.modality === 'string' && meta.architecture.modality.includes('->')) {
                const outSide = meta.architecture.modality.split('->').pop().toLowerCase();
                if (!outSide.includes('text') && !(allowImageModels && outSide.includes('image'))) {
                    return false;
                }
            }

            const inModalities = Array.isArray(meta.architecture?.input_modalities)
                ? meta.architecture.input_modalities.map(x => String(x).toLowerCase())
                : null;
            if (inModalities && inModalities.length > 0 && !inModalities.includes('text') && !inModalities.includes('image')) {
                return false;
            }
        }

        if (NON_TEXT_MODEL_PATTERNS.some(re => re.test(id))) {
            return false;
        }
        if (!allowImageModels && IMAGE_MODEL_PATTERNS.some(re => re.test(id))) {
            return false;
        }
        return true;
    }

    function syncPlatformData() {
        for (const k of Object.keys(PLATFORM_DATA)) {
            delete PLATFORM_DATA[k];
        }
        for (const [id, info] of Object.entries(BASE_PLATFORM_DATA)) {
            PLATFORM_DATA[id] = {
                ...info,
                models: [...info.models]
            };
        }

        // Merge custom OpenAI-compatible providers
        for (const cp of getCustomProviders()) {
            if (!cp || !cp.id || !cp.endpoint) continue;
            PLATFORM_DATA[cp.id] = {
                name: cp.name || cp.id,
                endpoint: cp.endpoint,
                get_models_endpoint: cp.models_endpoint || '',
                models: cp.default_model ? [cp.default_model] : [],
                isCustom: true,
                customHeaders: cp.headers || {}
            };
        }

        // One-time cleanup of legacy fetched_models_cache (keep only active selected model if needed)
        try {
            if (localStorage.getItem('fetched_models_cache') !== null) {
                const activePlatform = localStorage.getItem('chosen_platform') || '';
                const activeModel = localStorage.getItem('selected_model') || '';
                if (
                    activePlatform &&
                    activeModel &&
                    PLATFORM_DATA[activePlatform] &&
                    !PLATFORM_DATA[activePlatform].models.includes(activeModel)
                ) {
                    const extra = JSON.parse(localStorage.getItem('extra_models') || '{}') || {};
                    if (!Array.isArray(extra[activePlatform])) extra[activePlatform] = [];
                    if (!extra[activePlatform].includes(activeModel)) {
                        extra[activePlatform].push(activeModel);
                        localStorage.setItem('extra_models', JSON.stringify(extra));
                    }
                }
                localStorage.removeItem('fetched_models_cache');
            }
        } catch {
            // ignore
        }

        // Merge user extra_models
        try {
            const extraModels = JSON.parse(localStorage.getItem('extra_models') || '{}');
            for (const [provider, models] of Object.entries(extraModels)) {
                if (PLATFORM_DATA[provider] && Array.isArray(models)) {
                    for (const m of models) {
                        if (!PLATFORM_DATA[provider].models.includes(m)) {
                            PLATFORM_DATA[provider].models.push(m);
                        }
                    }
                }
            }
        } catch {
            // ignore
        }

        return PLATFORM_DATA;
    }

    syncPlatformData();

    function persistProviderModel(platformId, modelId) {
        const pid = String(platformId || '').trim();
        const mid = String(modelId || '').trim();
        if (!pid || !mid || !PLATFORM_DATA[pid]) return false;
        if (PLATFORM_DATA[pid].models.includes(mid)) return false;

        let extraModels = {};
        try {
            extraModels = JSON.parse(localStorage.getItem('extra_models') || '{}') || {};
        } catch {
            extraModels = {};
        }
        if (!Array.isArray(extraModels[pid])) extraModels[pid] = [];
        if (!extraModels[pid].includes(mid)) {
            extraModels[pid].push(mid);
            localStorage.setItem('extra_models', JSON.stringify(extraModels));
        }
        syncPlatformData();
        return true;
    }

    function getGenerationParams() {
        try {
            const raw = localStorage.getItem('generation_params');
            const parsed = raw ? JSON.parse(raw) : {};
            return {
                temperature: parsed.temperature ?? '',
                top_p: parsed.top_p ?? '',
                max_tokens: parsed.max_tokens ?? '',
                reasoning_effort: parsed.reasoning_effort ?? ''
            };
        } catch {
            return { temperature: '', top_p: '', max_tokens: '', reasoning_effort: '' };
        }
    }

    function saveGenerationParams(params) {
        const clean = {
            temperature: params.temperature !== '' && params.temperature !== null && !isNaN(Number(params.temperature))
                ? Number(params.temperature) : '',
            top_p: params.top_p !== '' && params.top_p !== null && !isNaN(Number(params.top_p))
                ? Number(params.top_p) : '',
            max_tokens: params.max_tokens !== '' && params.max_tokens !== null && !isNaN(Number(params.max_tokens))
                ? parseInt(params.max_tokens, 10) : '',
            reasoning_effort: params.reasoning_effort || ''
        };
        localStorage.setItem('generation_params', JSON.stringify(clean));
        return clean;
    }

    function getModelCreatedTimestamp(meta) {
        if (!meta || typeof meta !== 'object') return 0;
        const raw = meta.created ?? meta.created_at ?? meta.createdAt ?? meta.modified_at ?? meta.release_date;
        if (raw === undefined || raw === null || raw === '') return 0;

        if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
            return raw < 1e12 ? raw * 1000 : raw;
        }
        const str = String(raw).trim();
        if (/^\d+(\.\d+)?$/.test(str)) {
            const num = Number(str);
            if (Number.isFinite(num) && num > 0) {
                return num < 1e12 ? num * 1000 : num;
            }
        }
        const parsed = Date.parse(str);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }

    async function fetchProviderModels(platformId, apiKeyOverride, options = {}) {
        const info = PLATFORM_DATA[platformId];
        if (!info || !info.get_models_endpoint) {
            throw new Error(`Model listing is not configured for ${info?.name || platformId}.`);
        }

        const key = (apiKeyOverride || localStorage.getItem(`${platformId}.api_key`) || '').trim();
        let url = info.get_models_endpoint;
        const headers = {};

        if (platformId === 'google') {
            if (!key) throw new Error('Google API key required to fetch models.');
            url = url.replace('{{api_key}}', encodeURIComponent(key));
        } else if (platformId === 'anthropic') {
            if (!key) throw new Error('Anthropic API key required to fetch models.');
            headers['x-api-key'] = key;
            headers['anthropic-version'] = '2023-06-01';
            headers['anthropic-dangerous-direct-browser-access'] = 'true';
        } else if (platformId !== 'ollama') {
            if (key) {
                headers['Authorization'] = `Bearer ${key}`;
            }
        }

        if (info.customHeaders && typeof info.customHeaders === 'object') {
            Object.assign(headers, info.customHeaders);
        }

        const res = await fetch(url, { method: 'GET', headers });
        if (!res.ok) {
            let detail = `HTTP ${res.status}`;
            try {
                const errJson = await res.json();
                detail = errJson?.error?.message || errJson?.message || detail;
            } catch {
                // ignore
            }
            throw new Error(detail);
        }

        const payload = await res.json();
        let entries = [];

        if (platformId === 'google' && Array.isArray(payload.models)) {
            entries = payload.models
                .map(m => ({
                    id: String(m.name || '').replace(/^models\//, '').trim(),
                    meta: m
                }))
                .filter(item => item.id);
        } else if (platformId === 'cohere' && Array.isArray(payload.models)) {
            entries = payload.models
                .map(m => ({ id: String(m.name || '').trim(), meta: m }))
                .filter(item => item.id);
        } else if (Array.isArray(payload)) {
            entries = payload
                .map(m => ({ id: String(m.id || m.name || '').trim(), meta: m }))
                .filter(item => item.id);
        } else if (Array.isArray(payload.data)) {
            entries = payload.data
                .map(m => ({ id: String(m.id || m.name || '').trim(), meta: m }))
                .filter(item => item.id);
        }

        const uniqueById = new Map();
        for (const item of entries) {
            if (!uniqueById.has(item.id)) {
                uniqueById.set(item.id, item.meta);
            }
        }

        const totalCount = uniqueById.size;
        if (totalCount === 0) {
            throw new Error('Provider returned no models.');
        }

        const textOnly = options.textOnly !== undefined
            ? Boolean(options.textOnly)
            : isTextOnlyFilterEnabled();

        const filteredEntries = Array.from(uniqueById.entries()).filter(([id, meta]) => {
            if (!textOnly) return true;
            return isTextGenerationModel(id, meta, platformId);
        });

        const sortedEntries = filteredEntries
            .map(([id, meta]) => ({ id, createdMs: getModelCreatedTimestamp(meta) }))
            .sort((a, b) => {
                if (b.createdMs !== a.createdMs) return b.createdMs - a.createdMs;
                return a.id.localeCompare(b.id);
            });

        const ids = sortedEntries.map(item => item.id);
        if (ids.length === 0) {
            throw new Error('No supported models found from provider.');
        }

        const createdMap = {};
        for (const item of sortedEntries) {
            if (item.createdMs > 0) {
                createdMap[item.id] = item.createdMs;
            }
        }

        // Return fetched models transiently without persisting all of them
        ids.totalCount = totalCount;
        ids.filteredOutCount = totalCount - ids.length;
        ids.createdMap = createdMap;
        return ids;
    }

    function buildGeminiPayload({
        model,
        messages,
        systemPrompt,
        fileUri,
        mimeType,
        fileSearchStoreId,
        lastUserInput,
        cmdPrompt,
        toolName,
        needsTool,
        toolsList,
        genParams,
        stripCommandFn
    }) {
        let geminiModel = model;
        let withStream = true;

        const allParts = messages.map((msg, idx) => {
            const role = msg.role === 'assistant' ? 'model' : msg.role;
            let text = String(msg.content || '').replace(/<img[^>]*>/g, ' ').trim();
            if (idx === messages.length - 1 && cmdPrompt) {
                text = cmdPrompt;
            } else if (msg.role === 'user' && stripCommandFn) {
                // Keep full content for older turns unless command prefix
                text = text || ' ';
            }
            return {
                role,
                parts: [{ text: text || ' ' }]
            };
        });

        if (fileUri && allParts.length > 0) {
            allParts[allParts.length - 1].parts.push({
                file_data: {
                    mime_type: mimeType || 'application/octet-stream',
                    file_uri: fileUri
                }
            });
        }

        const data = {
            contents: allParts,
            safetySettings: [
                { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
                { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
                { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
                { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
            ],
            generationConfig: {}
        };

        if (systemPrompt) {
            data.systemInstruction = {
                role: 'user',
                parts: [{ text: systemPrompt }]
            };
        }

        if (genParams) {
            if (genParams.temperature !== '') data.generationConfig.temperature = genParams.temperature;
            if (genParams.top_p !== '') data.generationConfig.topP = genParams.top_p;
            if (genParams.max_tokens !== '') data.generationConfig.maxOutputTokens = genParams.max_tokens;
        }

        if (toolName === 'dt') {
            data.generationConfig.thinkingConfig = { thinkingBudget: 8000 };
        } else if (genParams?.reasoning_effort) {
            const budgetMap = { low: 1024, medium: 4096, high: 16384 };
            if (budgetMap[genParams.reasoning_effort]) {
                data.generationConfig.thinkingConfig = { thinkingBudget: budgetMap[genParams.reasoning_effort] };
            }
        }

        if (toolName === 'pic' || toolName === 'imagine') {
            geminiModel = 'gemini-3.1-flash-image-preview';
        }

        if (geminiModel.includes('image')) {
            withStream = false;
            delete data.systemInstruction;
            data.generationConfig.responseModalities = ['IMAGE', 'TEXT'];
        }

        if (needsTool && toolName && toolsList?.google_compatible?.[toolName]) {
            withStream = false;
            data.tools = [toolsList.google_compatible[toolName]];
            data.toolConfig = {
                functionCallingConfig: { mode: 'ANY' }
            };
        }

        if (!data.tools) {
            if (/^py:|^python:/i.test(lastUserInput)) {
                data.tools = [{ code_execution: {} }];
            } else if (/^g:/i.test(lastUserInput)) {
                data.tools = [{ google_search: {} }];
            } else if (messages.some(m => m.role === 'user' && /^fs:/i.test(m.content || ''))) {
                if (fileSearchStoreId) {
                    withStream = false;
                    const stores = Array.isArray(fileSearchStoreId) ? fileSearchStoreId : [fileSearchStoreId];
                    data.tools = [{ file_search: { file_search_store_names: stores } }];
                }
            }
        }

        return { data, geminiModel, withStream };
    }

    function buildStreamPayload({
        platformId,
        model,
        messages,
        systemPrompt,
        attachment,
        lastUserInput,
        cmdPrompt,
        allowToolUse,
        needsTool,
        toolName,
        toolsList,
        genParams,
        stripCommandFn
    }) {
        const allParts = [];

        if (systemPrompt && platformId !== 'anthropic' && !cmdPrompt) {
            allParts.push({ role: 'system', content: systemPrompt });
        }

        messages.forEach((part, idx) => {
            const isLast = idx === messages.length - 1;
            let cnt = String(part.content || '');
            if (isLast && cmdPrompt) {
                cnt = cmdPrompt;
            } else if (part.role === 'user' && stripCommandFn) {
                cnt = stripCommandFn(cnt) || cnt;
            }

            if (platformId === 'anthropic') {
                allParts.push({
                    role: part.role,
                    content: [{ type: 'text', text: cnt }]
                });
            } else if (platformId === 'cohere') {
                allParts.push({ role: part.role, content: cnt });
            } else {
                allParts.push({ role: part.role, content: cnt });
            }
        });

        // Attach pending binary attachment to the last user message
        if (attachment && attachment.base64String && allParts.length > 0) {
            const lastMsg = allParts[allParts.length - 1];
            if (lastMsg.role === 'user') {
                const mime = attachment.mimeType || '';
                const b64Payload = attachment.base64String.includes(',')
                    ? attachment.base64String.split(',')[1]
                    : attachment.base64String;
                const textVal = typeof lastMsg.content === 'string'
                    ? lastMsg.content
                    : (lastMsg.content?.[0]?.text || '');

                if (platformId === 'anthropic') {
                    if (mime.startsWith('image/')) {
                        lastMsg.content = [
                            {
                                type: 'image',
                                source: { type: 'base64', media_type: mime, data: b64Payload }
                            },
                            { type: 'text', text: textVal }
                        ];
                    } else if (mime === 'application/pdf') {
                        lastMsg.content = [
                            {
                                type: 'document',
                                source: { type: 'base64', media_type: 'application/pdf', data: b64Payload }
                            },
                            { type: 'text', text: textVal }
                        ];
                    }
                } else if (mime.startsWith('image/')) {
                    lastMsg.content = [
                        { type: 'text', text: textVal },
                        { type: 'image_url', image_url: { url: attachment.base64String } }
                    ];
                }
            }
        }

        const data = {
            model,
            stream: true,
            messages: allParts
        };

        if (genParams) {
            if (genParams.temperature !== '') data.temperature = genParams.temperature;
            if (genParams.top_p !== '') data.top_p = genParams.top_p;
            if (genParams.max_tokens !== '') data.max_tokens = genParams.max_tokens;
        }

        if (platformId === 'anthropic') {
            if (!data.max_tokens) data.max_tokens = 8192;
            if (systemPrompt) {
                data.system = systemPrompt;
            }
            if (toolName === 'dt' || genParams?.reasoning_effort) {
                const budgetMap = { low: 1024, medium: 2048, high: 8192 };
                const budget = toolName === 'dt' ? 4096 : (budgetMap[genParams.reasoning_effort] || 2048);
                if (/claude-(3-7|sonnet-4|opus-4|haiku-4|fable)/i.test(model) || toolName === 'dt') {
                    data.thinking = { type: 'enabled', budget_tokens: budget };
                }
            }
        } else if (genParams?.reasoning_effort && ['openai', 'openrouter', 'groq', 'xai'].includes(platformId)) {
            data.reasoning_effort = genParams.reasoning_effort;
        }

        let activeTool = null;
        if (allowToolUse && needsTool && toolName) {
            let compat = 'openai_compatible';
            if (platformId === 'anthropic') compat = 'anthropic_compatible';
            else if (platformId === 'cohere') compat = 'cohere_compatible';

            activeTool = toolsList?.[compat]?.[toolName] || null;
            if (activeTool) {
                data.stream = false;
                data.tools = [activeTool];
                if (platformId === 'anthropic') {
                    // Anthropic rejects forced tool_choice while extended thinking is enabled
                    delete data.thinking;
                    data.tool_choice = { type: 'tool', name: toolName };
                } else if (platformId !== 'cohere') {
                    data.tool_choice = 'required';
                    if (platformId === 'openai') {
                        // OpenAI /v1/chat/completions requires reasoning_effort='none' for function tools on reasoning models
                        data.reasoning_effort = 'none';
                    } else {
                        delete data.reasoning_effort;
                    }
                }
            }
        }

        if (platformId === 'groq' && /deepseek-r1/i.test(model)) {
            data.reasoning_format = 'parsed';
        }

        return { data, activeTool };
    }

    function buildHeaders(platformId, apiKey) {
        if (platformId === 'ollama') {
            return { 'Content-Type': 'application/json' };
        }
        const headers = {
            'Content-Type': 'application/json'
        };
        if (platformId === 'anthropic') {
            headers['x-api-key'] = apiKey || '';
            headers['anthropic-version'] = '2023-06-01';
            headers['anthropic-dangerous-direct-browser-access'] = 'true';
        } else if (platformId === 'azure') {
            headers['api-key'] = apiKey || '';
        } else {
            headers['Authorization'] = `Bearer ${apiKey || ''}`;
        }

        const customHeaders = PLATFORM_DATA[platformId]?.customHeaders;
        if (customHeaders && typeof customHeaders === 'object') {
            Object.assign(headers, customHeaders);
        }
        return headers;
    }

    class SSEStreamParser {
        constructor(platformId) {
            this.platformId = platformId;
            this.decoder = new TextDecoder('utf-8');
            this.buffer = '';
            this.currentEvent = '';
            this.story = '';
            this.reasoning = '';
            this.groundingHtml = '';
            this.finishReasons = [];
            this.inlineImages = [];
        }

        pushChunk(uint8Array) {
            const text = this.decoder.decode(uint8Array, { stream: true });
            this.buffer += text;
            const lines = this.buffer.split(/\r?\n/);
            this.buffer = lines.pop() ?? '';
            for (const line of lines) {
                this._processLine(line);
            }
        }

        flush() {
            const tail = this.decoder.decode();
            if (tail) this.buffer += tail;
            if (this.buffer.trim()) {
                this._processLine(this.buffer);
            }
            this.buffer = '';
        }

        _processLine(rawLine) {
            const line = rawLine.trim();
            if (!line) {
                this.currentEvent = '';
                return;
            }
            if (line.startsWith('event:')) {
                this.currentEvent = line.slice(6).trim();
                return;
            }
            if (!line.startsWith('data:')) {
                return;
            }
            const payloadStr = line.slice(5).trim();
            if (!payloadStr || payloadStr === '[DONE]') {
                return;
            }
            let jsonData;
            try {
                jsonData = JSON.parse(payloadStr);
            } catch {
                return;
            }
            this._handleJson(jsonData);
        }

        _handleJson(jsonData) {
            if (this.platformId === 'google') {
                this._handleGemini(jsonData);
                return;
            }
            if (this.platformId === 'anthropic') {
                if (this.currentEvent === 'content_block_delta' || jsonData.type === 'content_block_delta') {
                    if (jsonData.delta?.text) this.story += jsonData.delta.text;
                    if (jsonData.delta?.thinking) this.reasoning += jsonData.delta.thinking;
                }
                return;
            }
            if (this.platformId === 'cohere') {
                if (jsonData.delta?.message?.content?.text) {
                    this.story += jsonData.delta.message.content.text;
                }
                return;
            }
            const delta = jsonData.choices?.[0]?.delta;
            if (delta) {
                if (delta.content) this.story += delta.content;
                if (delta.reasoning_content) this.reasoning += delta.reasoning_content;
                if (delta.reasoning) this.reasoning += delta.reasoning;
            }
        }

        _handleGemini(jsonData) {
            const candidate = jsonData.candidates?.[0];
            if (!candidate) return;
            const parts = candidate.content?.parts || [];
            for (const part of parts) {
                if (part.thought && part.text) {
                    this.reasoning += part.text;
                } else if (part.text) {
                    this.story += part.text;
                }
                if (part.executableCode?.code) {
                    const lang = String(part.executableCode.language || 'python').toLowerCase();
                    const escaped = global.OrionSecurity
                        ? global.OrionSecurity.escapeHtml(part.executableCode.code)
                        : part.executableCode.code;
                    this.story += `\n<pre><code class="${lang} language-${lang} hljs code_execution">${escaped}</code></pre>\n`;
                }
                if (part.codeExecutionResult?.output) {
                    const outcome = global.OrionSecurity
                        ? global.OrionSecurity.escapeAttr(part.codeExecutionResult.outcome || '')
                        : (part.codeExecutionResult.outcome || '');
                    const outText = global.OrionSecurity
                        ? global.OrionSecurity.escapeHtml(part.codeExecutionResult.output).replaceAll('\n', '<br>')
                        : part.codeExecutionResult.output.replaceAll('\n', '<br>');
                    this.story += `\n<div class="code_outcome ${outcome}">${outText}</div>\n`;
                }
                if (part.inlineData?.data && part.inlineData?.mimeType) {
                    if (/^image\//i.test(part.inlineData.mimeType)) {
                        this.story += `<img class="img_output" src="data:${part.inlineData.mimeType};base64,${part.inlineData.data}" alt="Generated image">`;
                    }
                }
            }

            const searchRendered = candidate.groundingMetadata?.searchEntryPoint?.renderedContent;
            if (searchRendered) {
                this.groundingHtml = searchRendered
                    .replaceAll('class="container', 'class="g_container')
                    .replaceAll('.container', '.g_container');
            }

            if (candidate.finishReason && candidate.finishReason !== 'STOP') {
                this.finishReasons.push(candidate.finishReason);
            }
        }
    }

    function extractNonStreamResponse(jsonData, platformId) {
        let text = '';
        let reasoning = '';

        if (platformId === 'google') {
            const candidate = jsonData?.candidates?.[0];
            const parts = candidate?.content?.parts || [];
            for (const part of parts) {
                if (part.thought && part.text) {
                    reasoning += part.text;
                } else if (part.text) {
                    text += part.text;
                }
                if (part.inlineData?.data && part.inlineData?.mimeType) {
                    text += `<img class="img_output" src="data:${part.inlineData.mimeType};base64,${part.inlineData.data}" alt="Generated image">`;
                }
            }
            return { text, reasoning, finishReason: candidate?.finishReason || '' };
        }

        if (platformId === 'anthropic') {
            for (const block of (jsonData?.content || [])) {
                if (block.type === 'thinking' && block.thinking) {
                    reasoning += block.thinking;
                } else if (block.type === 'text' && block.text) {
                    text += block.text;
                }
            }
            return { text, reasoning, finishReason: jsonData?.stop_reason || '' };
        }

        if (platformId === 'cohere') {
            for (const block of (jsonData?.message?.content || [])) {
                if (block.text) text += block.text;
            }
            return { text, reasoning, finishReason: jsonData?.finish_reason || '' };
        }

        const msg = jsonData?.choices?.[0]?.message;
        if (msg?.content) text += msg.content;
        if (msg?.reasoning_content) reasoning += msg.reasoning_content;
        if (msg?.reasoning) reasoning += msg.reasoning;
        return { text, reasoning, finishReason: jsonData?.choices?.[0]?.finish_reason || '' };
    }

    function extractToolCall(jsonData, platformId) {
        if (!jsonData) return null;

        if (platformId === 'google') {
            const parts = jsonData.candidates?.[0]?.content?.parts || [];
            const fnPart = parts.find(p => p.functionCall);
            if (fnPart?.functionCall) {
                return { name: fnPart.functionCall.name, args: fnPart.functionCall.args || {} };
            }
            // Direct functionCall object passed in
            if (jsonData.name && jsonData.args) {
                return { name: jsonData.name, args: jsonData.args };
            }
            return null;
        }

        if (platformId === 'anthropic') {
            const toolBlock = (jsonData.content || []).find(b => b.type === 'tool_use');
            if (toolBlock) {
                return { name: toolBlock.name, args: toolBlock.input || {} };
            }
            return null;
        }

        if (platformId === 'cohere') {
            const fn = jsonData.message?.tool_calls?.[0]?.function;
            if (fn) {
                const args = typeof fn.arguments === 'string' ? JSON.parse(fn.arguments) : (fn.arguments || {});
                return { name: fn.name, args };
            }
            return null;
        }

        const fn = jsonData.choices?.[0]?.message?.tool_calls?.[0]?.function;
        if (fn) {
            const args = typeof fn.arguments === 'string' ? JSON.parse(fn.arguments) : (fn.arguments || {});
            return { name: fn.name, args };
        }
        return null;
    }

    global.PLATFORM_DATA = PLATFORM_DATA;
    global.OrionProviders = {
        BASE_PLATFORM_DATA,
        PLATFORM_DATA,
        syncPlatformData,
        persistProviderModel,
        isTextGenerationModel,
        isTextOnlyFilterEnabled,
        getCustomProviders,
        saveCustomProviders,
        getGenerationParams,
        saveGenerationParams,
        fetchProviderModels,
        buildGeminiPayload,
        buildStreamPayload,
        buildHeaders,
        SSEStreamParser,
        extractNonStreamResponse,
        extractToolCall
    };
})(window);
