import asyncio
import base64
import uuid
from io import BytesIO

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from openai import AsyncOpenAI

load_dotenv()

app = FastAPI()
client = AsyncOpenAI()

chats: dict[str, list[dict]] = {}

SYSTEM_PROMPT = """You are having a voice conversation through audio notes, like WhatsApp voice messages.
Your responses will be converted to speech, so:
- Be conversational and natural, as if talking to a friend
- Keep responses concise but warm
- Use a casual, friendly tone
- Avoid formal language, bullet points, or lists
- Speak as you would in a real voice conversation"""

GPT_MODEL = "gpt-4o"
WHISPER_MODEL = "whisper-1"
TTS_MODEL = "tts-1"
TTS_VOICE = "alloy"


async def transcribe_audio(audio_data: bytes) -> str:
    audio_file = BytesIO(audio_data)
    audio_file.name = "audio.webm"
    transcript = await client.audio.transcriptions.create(
        model=WHISPER_MODEL,
        file=audio_file,
    )
    return transcript.text


async def generate_response(chat_id: str, user_message: str) -> str:
    if chat_id not in chats:
        raise HTTPException(status_code=404, detail="Chat not found")
    conversation_history = chats[chat_id]
    conversation_history.append({"role": "user", "content": user_message})
    response = await client.chat.completions.create(
        model=GPT_MODEL,
        messages=conversation_history,
    )
    assistant_message = response.choices[0].message.content
    conversation_history.append({"role": "assistant", "content": assistant_message})
    return assistant_message


async def generate_tts(text: str) -> bytes:
    response = await client.audio.speech.create(
        model=TTS_MODEL,
        voice=TTS_VOICE,
        input=text,
    )
    return response.content


async def generate_tldr(text: str) -> str:
    response = await client.chat.completions.create(
        model=GPT_MODEL,
        messages=[
            {
                "role": "system",
                "content": "Generate a concise TL;DR summary of the following text. "
                "Preserve the stylistic tone of the original - if it's playful/casual, "
                "keep that tone. If formal, stay formal. Not a dry extraction, "
                "but a faithful compression in 1-2 sentences.",
            },
            {"role": "user", "content": text},
        ],
    )
    return response.choices[0].message.content


@app.post("/chats")
async def create_chat():
    chat_id = str(uuid.uuid4())
    chats[chat_id] = [{"role": "system", "content": SYSTEM_PROMPT}]
    return JSONResponse({"chat_id": chat_id})


@app.post("/chat")
async def chat(audio: UploadFile = File(...), chat_id: str = Form(...)):
    try:
        audio_data = await audio.read()
        user_text = await transcribe_audio(audio_data)
        assistant_text = await generate_response(chat_id, user_text)
        tts_task = generate_tts(assistant_text)
        tldr_task = generate_tldr(assistant_text)
        tts_audio, tldr = await asyncio.gather(tts_task, tldr_task)
        audio_base64 = base64.b64encode(tts_audio).decode("utf-8")
        return JSONResponse({"audio": audio_base64, "tldr": tldr})
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


app.mount("/", StaticFiles(directory="static", html=True), name="static")
