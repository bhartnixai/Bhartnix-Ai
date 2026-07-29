import os
import base64
import requests
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("SARVAM_API_KEY")
VOICE_ID = "shubh"  # 🔥 YEH VOICE BULBUL V3 KE SAATH KAM KARTI HAI

url = "https://api.sarvam.ai/text-to-speech"

payload = {
    "inputs": ["abhinandan kal tera hindi ka exam hai kal tu pass ho jayega"],
    "target_language_code": "hi-IN",
    "speaker": VOICE_ID,
    "model": "bulbul:v3"
}

headers = {
    "api-subscription-key": API_KEY,
    "Content-Type": "application/json"
}

try:
    response = requests.post(url, json=payload, headers=headers, timeout=30)
    print("Status Code:", response.status_code)
    
    if response.status_code == 200:
        data = response.json()
        audio_b64 = data["audios"][0]
        audio_bytes = base64.b64decode(audio_b64)
        with open("papa_voice.wav", "wb") as f:
            f.write(audio_bytes)
        print("✅ Suno — 'papa_voice.wav' play karo")
    else:
        print("Response:", response.text)
        print("❌ API Error")
        
except Exception as e:
    print("❌ Error:", e)