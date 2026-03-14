import requests
import os
import base64
from dotenv import load_dotenv

load_dotenv()

hf_key = os.getenv("HF_API_KEY", "")
print(f"HF Key: {hf_key[:10]}...")

models = [
    "black-forest-labs/FLUX.1-schnell",
    "stabilityai/stable-diffusion-2-1",
    "stabilityai/stable-diffusion-xl-base-1.0"
]

for model in models:
    print(f"\nTrying: {model}")
    try:
        res = requests.post(
            f"https://router.huggingface.co/hf-inference/models/{model}",
            headers={
                "Authorization": f"Bearer {hf_key}",
                "Content-Type": "application/json"
            },
            json={"inputs": "sunset over mountains"},
            timeout=60
        )
        print(f"Status: {res.status_code}")
        print(f"Content length: {len(res.content)}")
        if res.status_code == 200 and len(res.content) > 1000:
            print(f"✅ KAAM KAR RAHA HAI: {model}")
            with open("test_image.jpg", "wb") as f:
                f.write(res.content)
            print("Image saved!")
            break
        else:
            print(f"Response: {res.text[:200]}")
    except Exception as e:
        print(f"Error: {e}")
