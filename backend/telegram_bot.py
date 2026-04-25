import requests
from flask import Flask, request

app = Flask(__name__)

# 🔥 अपना Telegram Bot Token यहाँ डालो
BOT_TOKEN = "8546569224:AAG6MQpo_KtDFfAryAbbyj58VmfhbEBkwSo"
TELEGRAM_API_URL = f"https://api.telegram.org/bot{BOT_TOKEN}"

# 🔥 तुम्हारा BHARTNIX AI API
BHARTNIX_API_URL = "https://bhartnix-ai-1.onrender.com/api/gemini/chat"

@app.route(f"/webhook/{BOT_TOKEN}", methods=["POST"])
def webhook():
    data = request.get_json()
    
    if "message" in data and "text" in data["message"]:
        chat_id = data["message"]["chat"]["id"]
        user_message = data["message"]["text"]
        
        if user_message == "/start":
            send_message(chat_id, "🤖 Namaste! Main BHARTNIX AI hoon. Mujhe kuch bhi pooch sakte ho!")
            return "OK", 200
        
        ai_reply = get_ai_reply(user_message)
        send_message(chat_id, ai_reply)
    
    return "OK", 200

def get_ai_reply(message):
    try:
        payload = {
            "message": message,
            "username": "telegram_user",
            "history": []
        }
        response = requests.post(BHARTNIX_API_URL, json=payload, timeout=30)
        
        if response.status_code == 200:
            data = response.json()
            return data.get("reply", "Maafi, main samajh nahi paaya.")
        else:
            return f"Error: AI service unavailable (Status {response.status_code})"
    except Exception as e:
        return f"Connection error: {str(e)}"

def send_message(chat_id, text):
    url = f"{TELEGRAM_API_URL}/sendMessage"
    payload = {"chat_id": chat_id, "text": text}
    try:
        requests.post(url, json=payload, timeout=10)
    except Exception as e:
        print(f"Failed to send message: {e}")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5002)