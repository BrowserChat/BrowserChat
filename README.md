# BrowserChat
BrowserChat is a free and open-source web-based chat interface that simplifies interactions with various generative AI providers.

It provides a unified platform for chatting and exploring multiple large language models (LLMs), including:

- 🌐 OpenAI (GPTs and beyond)
- 🌌 Google (Gemini models)
- 🟡 Anthropic (Claude models)
- 🐳 DeepSeek - Rivaling OpenAI’s frontier models
- 🦄 Ollama – Open-source tool for running LLMs locally (Your own AI galaxy!)
- 🎯 Cohere (Command's models)
- 🚀 Groq Inc. – Optimized for fast inference (open source models) ⚡️
- ⚡️ Cerebras – Also optimized for fast inference 🚀
- ♾️ OpenRouter - Gateway to all LLMs
- ☁️ Together AI - The AI Acceleration Cloud
- 📡 Deep Infra - Scalable AI backbone
- 🔥 Hyperbolic - The Open Access AI Cloud


## Chat Interface Screenshot
![BrowserChat Screenshot](imgs/screenshot_dark_theme.jpg "BrowserChat Screenshot - Dark Theme")


With BrowserChat, you can easily navigate and assess the strengths and limitations of different AI models through an intuitive,
user-friendly interface.

## Key Features

- 🖥️ [Browser](https://eliaspereirah.github.io/BrowserChat/) - No need to download anything ⚡️
- ✅ Code Execution (Execute code with Google Gemini)
- 🗣️ TTS - Realistic text-to-speech using ElevenLabs
- 🎙️ STT - Speech-to-Text using Groq/Whisper ️
- 🔄 Seamless integration with multiple AI models
- ✨ Clean and responsive web interface 🌐
- 🌈 Syntax highlighting for code snippets 🖌️
- ⬇️ One-click download for AI-generated code outputs
- 🎛️ Customizable system prompts to tailor responses 🛠️
- 🌐 Special command for quick and easy language translation tasks
- 📁 Upload a variety of documents (text, PDF, images, video) to Google Gemini for analysis and processing
- 🔎 [File Search](https://ai.google.dev/gemini-api/docs/file-search) The Gemini API enables Retrieval Augmented Generation ("RAG") through the File Search tool
- 🧠 Awesome Prompts 150+ awesome prompts most of them from [Awesome ChatGPT Prompts](https://github.com/f/awesome-chatgpt-prompts) to select with one click.

###### \### Help the project by giving a star. \###

## Changes

1. BrowserChat now includes only one model per provider, which makes the interface more streamlined; however, you can add as many models as you like via the interface.



## API Key Management

Your API keys are stored locally  and requests are sent directly to the official provider's API
(OpenAI, Anthropic, Google, Groq, Cerebras) without routing through any external proxy.


### API Keys
Some companies offer free API access. Check their terms and conditions before you get started.
- **Google Gemini:** [Get your Gemini API key](https://aistudio.google.com/app/apikey) - 🟢 free
- **Cerebras:** [Get your Cerebras API key](https://cloud.cerebras.ai/platform/) - 🟢 free
- **Cohere:** [Get your Cohere API key](https://dashboard.cohere.com/api-keys) - 🟢 free
- **Groq:** [Get your Groq API key](https://console.groq.com/keys) - 🟢 free
- **Together AI:** 🟢 Free for deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free  [Get your Together AI API key](https://api.together.ai/settings/api-keys)
- **OpenAI:** [OpenAI key](https://platform.openai.com/api-keys)
- **Anthropic:** [Anthropic API key](https://console.anthropic.com/settings/keys)
- **DeepSeek:** [DeepSeek API Key](https://platform.deepseek.com/api_keys)
- **Hyperbolic:** [Hyperbolic API Key](https://app.hyperbolic.xyz/settings#api-key) 

### Live Code Preview for HTML/CSS/JS

BrowserChat can now render HTML, CSS, and JavaScript code snippets directly within the chat interface.
![Live Code Preview Screenshot](imgs/screenshot_code_preview.jpg "Live Code Preview Screenshot")

When the AI generates a code block containing these languages, a "Preview" button will appear, allowing you to instantly
see the visual result without having to download the code.


# Special Commands
Use special commands to perform an action quickly and easily.

### Image generation with Google Gemini

- `pic: image of a dog having fun on the beach`
- `imagine: image of a cat playing with a basket`

Both commands above are equivalent, by using "imagine:" or "pic" you will be sending your prompt to the Google Gemini image generation model. 
It will only work when the currently active model is any of Google Gemini.

###  Grounding with Google Search 
- `g: what's the main news today`

The Grounding with `Google Search` feature in the Gemini API can be used to improve the accuracy and recency of the model's 
responses, essentially an internal RAG within the Gemini API itself.

You can now use this feature when using any Gemini 2.0 model, whether flash or pro, simply by typing `g: + your prompt.`

### File Search
- `fs: What does my files say about philanthropy?`

File Search is a feature of the Google Gemini API that allows you to index your own files and use them as context for Gemini.

### Deep Thinking
- ``dt: Explain quantum entanglement``

Claude 3.7 Sonnet is a hybrid model capable of "standard thinking" and "extended thinking".

When you want to use this model's **d**eep **t**hinking, simply type ``dt: + your prompt``.

The same command will work for Gemini models with optional "thinking mode" support like gemini-2.5-flash-preview-04-17


This will give you easy control in switching between the two modes.


### Translation
- ``t:spanish Hello everyone!``

**Translate:** Translate text with ease using special command.
- To translate "Hello everyone!" into Spanish, use: `translate:spanish Hello everyone!` or its short form `t:spanish Hello everyone!`.
- AI will automatically detect the source language, requiring only the target language specification.


### Keyboard shortcut.
- Press `Ctrl + Q` to close the current chat and start a new one.
- Press `Shift + T` on your keyboard to switch between the dark and light theme modes.
### Execution of JavaScript code in the user's browser.
Please perform this functionality with caution and always check code before accepting execution.
- Example: `javascript: How Many R's in 'Strawberry'?` or `js: How Many R's in 'Strawberry'?`
- This will allow the AI to generate JavaScript code that will run in your browser.
### Executing Python code in a remote environment
- When using Google Gemini you can ask it to execute codes directly in Google's own remote environment. For now only
  Python codes are executed. The code and output will be returned.
- Command example: `py: Run a python code to write "tseb eht sI noirO" in the inverse order`
- Another example: `py: The United States has a population of 342,524,968, of which 480,000 die annually due to tobacco use. 
What percentage is that?`

# Current Date
An LLM has no way of knowing the current date unless you provide it. To do this, you can add "Today: {{date}}" 
to your system prompt, and this will pass the current date to the LLM every time you send it any message.


# Some Observations
### About images/videos/PDFs 
When you upload an image, video, or PDF to BrowserChat, it isn’t stored locally.
You’ll need to re-upload it each time you want the AI to use it as context. 
Otherwise, asking about it may cause the AI to hallucinate. 

The upside is better token efficiency.

### Select AI model via URL
Example: https://eliaspereirah.github.io/BrowserChat/?model=gpt-6.3-astra&platform=OpenAI will select the `gpt-6.3-astra` model for the `OpenAI` platform.

This way, you can save the URL in your bookmarks, making it easier to switch between models for different types of tasks.


### Few-Shot prompting

You can edit or remove parts of a conversation. 

This is also very useful for applying the Few-Shot prompting technique, guiding how the AI should respond if the 
system prompt is not sufficient.
First, interact with the AI, and the edit option will appear right below the response. 

From then on, you can edit the conversation and add new examples as you wish.


# How to Run

If you prefer, you can use BrowserChat via GitHub Pages, this is the easiest way and there's no need to download or clone this repository.

Just visit https://eliaspereirah.github.io/BrowserChat/

## Run locally

If you want to run BrowserChat locally first clone this repository.

You can clone it by running the following command in your terminal:

```bash
git clone https://github.com/EliasPereirah/BrowserChat.git
```
Or download the zip file from the repository by clicking on the green button "Code" and then [Download ZIP](https://github.com/EliasPereirah/BrowserChat/archive/refs/heads/master.zip).

After downloading, just open the folder and click on index.html if you don't have a server.
If you do, just access the directory where the project was saved, eg: http://localhost/BrowserChat/. It's that simple.



###### \### Help the project by giving a star. \###