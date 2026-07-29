"""
Voice bot server — Exotel WebSocket endpoint
"""

import os
import json
import base64
import struct
from dotenv import load_dotenv
from flask import Flask
from flask_sock import Sock
import requests

load_dotenv()

app = Flask(__name__)
sock = Sock(app)

# ======================= CONFIG =======================
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
SARVAM_API_KEY = os.getenv("SARVAM_API_KEY")
DEFAULT_LANGUAGE = os.getenv("DEFAULT_LANGUAGE", "hi-IN")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"

SYSTEM_PROMPT = (
    "You are a helpful voice assistant for Indian users. "
    "Reply in the SAME LANGUAGE as the user's question. "
    "Keep replies SHORT (1-2 sentences) and conversational."
)

# ======================= SARVAM TTS =======================
def text_to_speech(text, language_code="hi-IN", speaker="shubh"):
    """Sarvam AI TTS — returns WAV bytes"""
    url = "https://api.sarvam.ai/text-to-speech"
    payload = {
        "inputs": [text],
        "target_language_code": language_code,
        "speaker": speaker,
        "model": "bulbul:v3"
    }
    headers = {
        "api-subscription-key": SARVAM_API_KEY,
        "Content-Type": "application/json"
    }
    resp = requests.post(url, json=payload, headers=headers, timeout=30)
    resp.raise_for_status()
    audio_b64 = resp.json()["audios"][0]
    return base64.b64decode(audio_b64)

def wav_to_pcm(wav_bytes):
    """Extract PCM from WAV"""
    import io
    import wave
    buf = io.BytesIO(wav_bytes)
    with wave.open(buf, "rb") as wf:
        return wf.readframes(wf.getnframes())

# ======================= GROQ LLM =======================
def get_llm_reply(user_text, history):
    messages = [{"role": "system", "content": SYSTEM_PROMPT}] + history + [
        {"role": "user", "content": user_text}
    ]
    resp = requests.post(
        GROQ_URL,
        headers={
            "Authorization": f"Bearer {GROQ_API_KEY}",
            "Content-Type": "application/json"
        },
        json={
            "model": "llama-3.3-70b-versatile",
            "messages": messages,
            "max_tokens": 100,
            "temperature": 0.6
        },
        timeout=20
    )
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"].strip()

# ======================= SILENCE DETECTION =======================
SILENCE_THRESHOLD = 300
SILENCE_CHUNKS = 6

def is_silent(pcm_bytes):
    if len(pcm_bytes) < 2:
        return True
    samples = struct.unpack("<%dh" % (len(pcm_bytes) // 2), pcm_bytes)
    avg = sum(abs(s) for s in samples) / len(samples)
    return avg < SILENCE_THRESHOLD

# ======================= WEBSOCKET =======================
@sock.route("/media")
def media_socket(ws):
    history = []
    audio_buffer = bytearray()
    silent_count = 0

    print("[call] connected")

    while True:
        raw = ws.receive()
        if raw is None:
            break

        msg = json.loads(raw)
        event = msg.get("event")

        if event == "start":
            print("[call] started")
            continue
        if event == "stop":
            print("[call] ended")
            break
        if event != "media":
            continue

        chunk = base64.b64decode(msg["media"]["payload"])
        audio_buffer.extend(chunk)

        if is_silent(chunk):
            silent_count += 1
        else:
            silent_count = 0

        if silent_count >= SILENCE_CHUNKS and len(audio_buffer) > 4000:
            try:
                # STT — placeholder (Exotel stream se text convert karo)
                user_text = "[STT placeholder — audio to text]"
                print("[user said]", user_text)

                if user_text.strip():
                    reply_text = get_llm_reply(user_text, history)
                    print("[bot reply]", reply_text)

                    history.append({"role": "user", "content": user_text})
                    history.append({"role": "assistant", "content": reply_text})

                    wav_bytes = text_to_speech(reply_text, DEFAULT_LANGUAGE, speaker="shubh")
                    pcm_reply = wav_to_pcm(wav_bytes)

                    ws.send(json.dumps({
                        "event": "media",
                        "media": {"payload": base64.b64encode(pcm_reply).decode()}
                    }))
            except Exception as e:
                print("[error]", e)

            audio_buffer = bytearray()
            silent_count = 0

@app.route("/")
def health():
    return "✅ BHARTNIX Voice Bot is running."

if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)