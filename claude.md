# Voice Notes Chat App

## Overview
Build a minimal web app where users record audio notes, send them to an AI, and receive audio note responses. Similar to ChatGPT's audio notes mode but async (latency acceptable).

## Core Flow
1. User clicks record → captures audio via MediaRecorder API
2. User clicks stop → sends audio blob to backend
3. Backend pipeline:
   - Transcribe user audio (Whisper API)
   - Generate text response (GPT, with conversation history for context)
   - **In parallel:** Generate TTS audio (TTS API) + Generate TL;DR of response (GPT)
4. Return to frontend: `{ audio: base64, tldr: string }`
5. Frontend displays audio player with toggleable TL;DR text

## Tech Stack
- **Backend:** Python, FastAPI, OpenAI API (Whisper, GPT, TTS)
- **Frontend:** Vanilla JS, HTML, CSS (no frameworks unless strictly necessary)
- **Single server:** FastAPI serves static files from `/static`
- **Package manager:** uv

## Requirements

### General Principles
- Keep everything simple and minimal
- Prefer fewer files and less abstraction
- No premature optimization
- Only add complexity when strictly necessary

### Environment
- Load `OPENAI_API_KEY` from `.env` file (use `python-dotenv`)
- Add `.env.example` with placeholder

### Backend (`main.py`)
- `POST /chat` — accepts audio blob (multipart/form-data), returns JSON `{ audio: base64, tldr: string }`
- Maintain conversation history in memory (list of messages, reset on server restart)
- Parallelize TTS and TL;DR generation using `asyncio.gather`
- OpenAI API calls: use `openai` Python SDK
- Models: don't hardcode, but start with sensible defaults (gpt-4o, whisper-1, tts-1)
- Minimal error handling: catch API failures, return simple error response

### Frontend (`static/index.html`, `style.css`, `app.js`)
- Chat thread layout (messages stack vertically)
- Each message shows:
  - User: audio player for their recording
  - AI: audio player + toggleable TL;DR text (collapsed by default)
- Recording UI: simple record/stop button with minimal visual feedback (e.g., red dot or "Recording..." text)
- Desktop-first, minimal styling (clean, readable, nothing fancy)
- Conversation context maintained in-session (no localStorage persistence)

### TL;DR Prompt Guidance
The TL;DR should be a concise summary that preserves the stylistic tone of the AI's response. If the response is playful/casual, the TL;DR should reflect that. If formal, keep it formal. Not a dry extraction — a faithful compression.

## File Structure
```
/
├── main.py
├── pyproject.toml
├── .env              # OPENAI_API_KEY=sk-...
├── .env.example      # OPENAI_API_KEY=your-key-here
└── static/
    ├── index.html
    ├── style.css
    └── app.js
```

## Setup & Run
```bash
uv sync
uv run uvicorn main:app --reload
```

## Not In Scope (for now)
- Audio duration limits
- Conversation persistence across refreshes
- Thread reset button
- Streaming/chunked responses
- Mobile responsiveness
- Authentication