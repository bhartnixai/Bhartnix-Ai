from flask import Flask, request, jsonify
from flask_cors import CORS
from twilio.rest import Client
import requests
import os
import json
import datetime
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

SARVAM_API_KEY = os.getenv("SARVAM_API_KEY")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN")
TWILIO_SERVICE_SID = os.getenv("TWILIO_SERVICE_SID")
SARVAM_BASE_URL = "https://api.sarvam.ai"
GROQ_BASE_URL = "https://api.groq.com/openai/v1"

DB_FILE = "users.json"

def load_users():
    if os.path.exists(DB_FILE):
        with open(DB_FILE, 'r') as f:
            return json.load(f)
    return {}

def save_users(users):
    with open(DB_FILE, 'w') as f:
        json.dump(users, f, indent=4)

def add_user(username, password):
    users = load_users()
    if username in users:
        return False
    users[username] = {
        "password": password,
        "created_at": datetime.datetime.now().isoformat(),
        "chat_history": []
    }
    save_users(users)
    return True

def check_user(username, password):
    users = load_users()
    return username in users and users[username]["password"] == password

@app.route("/api/signup", methods=["POST"])
def signup():
    data = request.json
    username = data.get("username", "")
    password = data.get("password", "")
    if not username or not password:
        return jsonify({"success": False, "message": "Fill all fields"})
    if add_user(username, password):
        return jsonify({"success": True, "message": "User created"})
    return jsonify({"success": False, "message": "Username already exists"})

@app.route("/api/login", methods=["POST"])
def login():
    data = request.json
    username = data.get("username", "")
    password = data.get("password", "")
    if check_user(username, password):
        return jsonify({"success": True, "message": "Login successful"})
    return jsonify({"success": False, "message": "Invalid credentials"})

@app.route("/api/send-otp", methods=["POST"])
def send_otp():
    data = request.json
    mobile = data.get("mobile", "")
    if len(mobile) != 10:
        return jsonify({"success": False, "message": "Invalid mobile number"})
    try:
        client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
        verification = client.verify.v2.services(TWILIO_SERVICE_SID).verifications.create(
            to=f"+91{mobile}",
            channel="sms"
        )
        print("TWILIO:", verification.status)
        return jsonify({"success": True, "message": "OTP sent!"})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)})

@app.route("/api/verify-otp", methods=["POST"])
def verify_otp():
    data = request.json
    mobile = data.get("mobile", "")
    otp = data.get("otp", "")
    try:
        client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
        result = client.verify.v2.services(TWILIO_SERVICE_SID).verification_checks.create(
            to=f"+91{mobile}",
            code=otp
        )
        print("TWILIO VERIFY:", result.status)
        if result.status == "approved":
            users = load_users()
            if mobile not in users:
                users[mobile] = {
                    "mobile": mobile,
                    "created_at": datetime.datetime.now().isoformat(),
                    "chat_history": []
                }
                save_users(users)
            return jsonify({"success": True, "message": "Login successful"})
        else:
            return jsonify({"success": False, "message": "Wrong OTP"})
    except Exception as e:
        return jsonify({"success": False, "message": str(e)})

@app.route("/api/save-chat", methods=["POST"])
def save_chat():
    data = request.json
    username = data.get("username", "")
    session_id = data.get("session_id", "default")
    users = load_users()
    if username in users:
        history = users[username].get("chat_history", [])
        session = None
        for s in history:
            if isinstance(s, dict) and s.get("session_id") == session_id:
                session = s
                break
        if session:
            session["messages"].append({
                "message": data.get("message", ""),
                "response": data.get("response", ""),
                "timestamp": datetime.datetime.now().isoformat()
            })
        else:
            history.append({
                "session_id": session_id,
                "started_at": datetime.datetime.now().isoformat(),
                "messages": [{
                    "message": data.get("message", ""),
                    "response": data.get("response", ""),
                    "timestamp": datetime.datetime.now().isoformat()
                }]
            })
        users[username]["chat_history"] = history
        save_users(users)
    return jsonify({"success": True})

@app.route("/api/history/<username>", methods=["GET"])
def get_history(username):
    users = load_users()
    if username in users:
        history = users[username].get("chat_history", [])
        sessions = [h for h in history if isinstance(h, dict) and "session_id" in h]
        return jsonify({"history": sessions})
    return jsonify({"history": []})

@app.route("/api/gemini/chat", methods=["POST"])
def groq_chat():
    data = request.json
    user_message = data.get("message", "")
    history = data.get("history", [])
    try:
        messages = [{"role": "system", "content": "Aap BHARTNIX AI hain — ek Indian AI assistant. Aap Hindi aur English dono mein jawab de sakte hain. Short aur helpful jawab do."}]
        for h in history:
            role = "user" if h["role"] == "user" else "assistant"
            messages.append({"role": role, "content": h["content"]})
        messages.append({"role": "user", "content": user_message})
        res = requests.post(
            f"{GROQ_BASE_URL}/chat/completions",
            headers={"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json"},
            json={"model": "llama-3.3-70b-versatile", "messages": messages, "max_tokens": 1024}
        )
        result = res.json()
        print("GROQ RESPONSE:", result)
        if "choices" in result:
            reply = result["choices"][0]["message"]["content"]
        elif "error" in result:
            reply = "Error: " + result["error"].get("message", "Unknown error")
        else:
            reply = "Kuch samajh nahi aaya, dobara poochho!"
        return jsonify({"reply": reply, "source": "BHARTNIX AI"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/sarvam/translate", methods=["POST"])
def sarvam_translate():
    data = request.json
    try:
        res = requests.post(
            f"{SARVAM_BASE_URL}/translate",
            headers={"api-subscription-key": SARVAM_API_KEY, "Content-Type": "application/json"},
            json={
                "input": data.get("input", ""),
                "source_language_code": data.get("source", "en-IN"),
                "target_language_code": data.get("target", "hi-IN"),
                "speaker_gender": "Male",
                "mode": "formal",
                "model": "mayura:v1",
                "enable_preprocessing": True
            }
        )
        return jsonify(res.json())
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/sarvam/transliterate", methods=["POST"])
def sarvam_transliterate():
    data = request.json
    try:
        res = requests.post(
            f"{SARVAM_BASE_URL}/transliterate",
            headers={"api-subscription-key": SARVAM_API_KEY, "Content-Type": "application/json"},
            json={
                "input": data.get("input", ""),
                "source_language_code": data.get("source", "en-IN"),
                "target_language_code": data.get("target", "hi-IN"),
            }
        )
        return jsonify(res.json())
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/admin/stats", methods=["GET"])
def admin_stats():
    users = load_users()
    total_users = len(users)
    total_chats = 0
    for user in users.values():
        history = user.get("chat_history", [])
        for session in history:
            if isinstance(session, dict) and "messages" in session:
                total_chats += len(session["messages"])
    return jsonify({"total_users": total_users, "total_chats": total_chats})

@app.route("/api/admin/users", methods=["GET"])
def admin_users():
    users = load_users()
    user_list = []
    for username, data in users.items():
        total_messages = 0
        history = data.get("chat_history", [])
        for session in history:
            if isinstance(session, dict) and "messages" in session:
                total_messages += len(session["messages"])
        user_list.append({
            "username": username,
            "total_messages": total_messages,
            "created_at": data.get("created_at", "N/A")
        })
    return jsonify({"users": user_list})

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})

if __name__ == "__main__":
    app.run(debug=True, port=5000)