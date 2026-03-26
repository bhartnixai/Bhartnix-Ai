from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from duckduckgo_search import DDGS
import requests
import os
import json
from datetime import datetime, timedelta
import re
import time
import urllib.parse
import random
import base64
from dotenv import load_dotenv
import razorpay

load_dotenv()

app = Flask(__name__)
CORS(app)

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
SARVAM_API_KEY = os.getenv("SARVAM_API_KEY")
GROQ_BASE_URL = "https://api.groq.com/openai/v1"
SARVAM_BASE_URL = "https://api.sarvam.ai"

RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID")
RAZORPAY_SECRET = os.getenv("RAZORPAY_SECRET")
PREMIUM_PRICE = int(os.getenv("PREMIUM_PRICE", "9900"))

DB_FILE = "users.json"
FREE_LIMIT = 100
FRONTEND_DIR = os.path.join(os.path.dirname(__file__), '..', 'frontend')

def load_users():
    if os.path.exists(DB_FILE):
        with open(DB_FILE, "r") as f:
            return json.load(f)
    return {}

def save_users(data):
    with open(DB_FILE, "w") as f:
        json.dump(data, f, indent=4)

def get_total_messages(user_data):
    total = 0
    for session in user_data.get("chat_history", []):
        if isinstance(session, dict) and "messages" in session:
            total += len(session["messages"])
    return total

def check_limit(username):
    users = load_users()
    if username not in users:
        return False, 0
    user = users[username]
    if user.get("is_premium", False):
        expiry = user.get("premium_expiry")
        if expiry:
            try:
                if datetime.now() > datetime.fromisoformat(expiry):
                    users[username]["is_premium"] = False
                    save_users(users)
                    total = get_total_messages(user)
                    return total >= FREE_LIMIT, total
            except:
                pass
        return False, get_total_messages(user)
    total = get_total_messages(user)
    return total >= FREE_LIMIT, total

# ====== FRONTEND SERVE KARO ======
@app.route("/")
def index():
    return send_from_directory(FRONTEND_DIR, 'index.html')

@app.route("/login")
def login_page():
    return send_from_directory(FRONTEND_DIR, 'login.html')

@app.route("/admin")
def admin_page():
    return send_from_directory(FRONTEND_DIR, 'admin.html')

@app.route("/<path:filename>")
def static_files(filename):
    return send_from_directory(FRONTEND_DIR, filename)

# ====== GOOGLE LOGIN ======
@app.route("/api/google-login", methods=["POST"])
def google_login():
    data = request.json
    email = data.get("email", "").strip().lower()
    name = data.get("name", "").strip()
    google_id = data.get("google_id", "")

    if not email:
        return jsonify({"success": False, "message": "Email nahi mila!"})

    users = load_users()

    for username, u in users.items():
        if u.get("email") == email:
            total = get_total_messages(u)
            return jsonify({
                "success": True,
                "username": username,
                "name": u.get("name", name),
                "is_premium": u.get("is_premium", False),
                "total_messages": total,
                "limit": FREE_LIMIT
            })

    username = email.split("@")[0]
    base_username = username
    count = 1
    while username in users:
        username = f"{base_username}{count}"
        count += 1

    users[username] = {
        "name": name,
        "email": email,
        "password": "",
        "google_id": google_id,
        "is_google": True,
        "is_premium": False,
        "created_at": datetime.now().isoformat(),
        "chat_history": []
    }
    save_users(users)
    return jsonify({
        "success": True,
        "username": username,
        "name": name,
        "is_premium": False,
        "total_messages": 0,
        "limit": FREE_LIMIT
    })

@app.route("/api/check-limit", methods=["POST"])
def check_limit_route():
    data = request.json
    username = data.get("username")
    limited, total = check_limit(username)
    users = load_users()
    user = users.get(username, {})
    is_premium = user.get("is_premium", False)
    expiry = user.get("premium_expiry", None)
    return jsonify({
        "limited": limited,
        "total_messages": total,
        "limit": FREE_LIMIT,
        "is_premium": is_premium,
        "premium_expiry": expiry,
        "remaining": max(0, FREE_LIMIT - total) if not is_premium else 999999
    })

@app.route("/api/gemini/chat", methods=["POST"])
def chat():
    data = request.json
    message = data.get("message")
    username = data.get("username", "")
    history = data.get("history", [])
    limited, total = check_limit(username)
    if limited:
        return jsonify({"error": "LIMIT_REACHED", "total_messages": total})
    try:
        messages = [{"role": "system", "content": "Aap BHARTNIX AI hain — ek Indian AI assistant. IMPORTANT: Agar user Hindi mein likhe toh SIRF Hindi mein jawab do. Agar user English mein likhe toh SIRF English mein jawab do. Jo bhi language user use kare, usi language mein jawab do. Short aur helpful raho. Agar koi pooche ki tumhe kisne banaya — toh batao: 'Mujhe Siddharth Kumar Thakur ne banaya hai. Wo sirf 15 saal ke hain aur India mein rehte hain. Unhone akele hi poora BHARTNIX AI banaya.'"}]
        for h in history:
            role = "user" if h["role"] == "user" else "assistant"
            messages.append({"role": role, "content": h["content"]})
        messages.append({"role": "user", "content": message})
        res = requests.post(
            f"{GROQ_BASE_URL}/chat/completions",
            headers={"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json"},
            json={"model": "llama-3.3-70b-versatile", "messages": messages, "max_tokens": 1024}
        )
        result = res.json()
        reply = result["choices"][0]["message"]["content"]
        return jsonify({"reply": reply})
    except Exception as e:
        return jsonify({"error": str(e)})

@app.route("/api/save-chat", methods=["POST"])
def save_chat():
    data = request.json
    username = data.get("username")
    session_id = data.get("session_id", "default")
    users = load_users()
    if username not in users:
        return jsonify({"success": False})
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
            "timestamp": datetime.now().isoformat()
        })
    else:
        history.append({
            "session_id": session_id,
            "started_at": datetime.now().isoformat(),
            "messages": [{
                "message": data.get("message", ""),
                "response": data.get("response", ""),
                "timestamp": datetime.now().isoformat()
            }]
        })
    users[username]["chat_history"] = history
    save_users(users)
    total = get_total_messages(users[username])
    return jsonify({"success": True, "total_messages": total})

@app.route("/api/history/<username>")
def history(username):
    users = load_users()
    if username in users:
        hist = users[username].get("chat_history", [])
        sessions = [h for h in hist if isinstance(h, dict) and "session_id" in h]
        return jsonify({"history": sessions})
    return jsonify({"history": []})

# ====== IMAGE GENERATE (FIXED) ======
@app.route("/api/generate-image", methods=["POST"])
def generate_image():
    data = request.json
    prompt = data.get("prompt", "")
    try:
        hf_key = os.getenv("HF_API_KEY", "")
        res = requests.post(
            "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
            headers={
                "Authorization": f"Bearer {hf_key}",
                "Content-Type": "application/json"
            },
            json={"inputs": prompt},
            timeout=60
        )
        if res.status_code == 200 and len(res.content) > 1000:
            img_base64 = base64.b64encode(res.content).decode("utf-8")
            return jsonify({"image": img_base64})
        else:
            return jsonify({"error": f"Image nahi bani! Status: {res.status_code}"})
    except Exception as e:
        return jsonify({"error": str(e)})

@app.route("/api/analyze-file", methods=["POST"])
def analyze_file():
    data = request.json
    file_text = data.get("text", "")
    filename = data.get("filename", "file")
    user_message = data.get("message", "Is file ka analysis karo")
    username = data.get("username", "")
    limited, total = check_limit(username)
    if limited:
        return jsonify({"error": "LIMIT_REACHED", "total_messages": total})
    try:
        messages = [
            {"role": "system", "content": "Aap BHARTNIX AI hain. File ka analysis karo. Hindi ya English mein jawab do."},
            {"role": "user", "content": f"File: {filename}\n\nContent:\n{file_text[:3000]}\n\nSawal: {user_message}"}
        ]
        res = requests.post(
            f"{GROQ_BASE_URL}/chat/completions",
            headers={"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json"},
            json={"model": "llama-3.3-70b-versatile", "messages": messages, "max_tokens": 1024}
        )
        result = res.json()
        reply = result["choices"][0]["message"]["content"]
        return jsonify({"reply": reply})
    except Exception as e:
        return jsonify({"error": str(e)})

@app.route("/api/sarvam/translate", methods=["POST"])
def translate():
    data = request.json
    try:
        res = requests.post(
            f"{SARVAM_BASE_URL}/translate",
            headers={"api-subscription-key": SARVAM_API_KEY, "Content-Type": "application/json"},
            json={
                "input": data.get("input"),
                "source_language_code": data.get("source"),
                "target_language_code": data.get("target"),
                "speaker_gender": "Male",
                "mode": "formal",
                "model": "mayura:v1"
            }
        )
        result = res.json()
        return jsonify({"translated_text": result.get("translated_text", "")})
    except Exception as e:
        return jsonify({"error": str(e)})

@app.route("/api/sarvam/transliterate", methods=["POST"])
def transliterate():
    data = request.json
    try:
        res = requests.post(
            f"{SARVAM_BASE_URL}/transliterate",
            headers={"api-subscription-key": SARVAM_API_KEY, "Content-Type": "application/json"},
            json={
                "input": data.get("input"),
                "source_language_code": data.get("source"),
                "target_language_code": data.get("target"),
            }
        )
        result = res.json()
        return jsonify({"transliterated_text": result.get("transliterated_text", "")})
    except Exception as e:
        return jsonify({"error": str(e)})

@app.route("/api/admin/stats")
def admin_stats():
    users = load_users()
    total_chats = sum(get_total_messages(u) for u in users.values())
    return jsonify({"total_users": len(users), "total_chats": total_chats})

@app.route("/api/admin/users")
def admin_users():
    users = load_users()
    user_list = []
    for username, data in users.items():
        user_list.append({
            "username": username,
            "name": data.get("name", username),
            "email": data.get("email", "N/A"),
            "total_messages": get_total_messages(data),
            "is_premium": data.get("is_premium", False),
            "is_google": data.get("is_google", False),
            "premium_expiry": data.get("premium_expiry", None),
            "created_at": data.get("created_at", "N/A")
        })
    return jsonify({"users": user_list})

@app.route("/api/admin/users-detail")
def admin_users_detail():
    users = load_users()
    user_list = []
    for username, data in users.items():
        user_list.append({
            "username": username,
            "name": data.get("name", username),
            "email": data.get("email", "N/A"),
            "total_messages": get_total_messages(data),
            "is_premium": data.get("is_premium", False),
            "is_google": data.get("is_google", False),
            "premium_expiry": data.get("premium_expiry", None),
            "created_at": data.get("created_at", "N/A"),
            "chat_history": data.get("chat_history", [])
        })
    return jsonify({"users": user_list})

@app.route("/api/admin/set-premium", methods=["POST"])
def set_premium():
    data = request.json
    username = data.get("username")
    is_premium = data.get("is_premium", True)
    users = load_users()
    if username not in users:
        return jsonify({"success": False, "message": "User nahi mila!"})
    users[username]["is_premium"] = is_premium
    if is_premium:
        users[username]["premium_since"] = datetime.now().isoformat()
        users[username]["premium_expiry"] = (datetime.now() + timedelta(days=30)).isoformat()
    else:
        users[username]["premium_expiry"] = None
    save_users(users)
    return jsonify({"success": True})

@app.route("/api/web-search", methods=["POST"])
def web_search():
    data = request.json
    query = data.get("query", "")
    username = data.get("username", "")
    limited, total = check_limit(username)
    if limited:
        return jsonify({"error": "LIMIT_REACHED", "total_messages": total})
    try:
        with DDGS() as ddgs:
            results = list(ddgs.text(query, max_results=3))
        context = ""
        for r in results:
            context += f"Title: {r['title']}\nSummary: {r['body']}\n\n"
        messages = [
            {"role": "system", "content": "Aap BHARTNIX AI hain. Search results ke basis par jawab do. User ki language mein jawab do."},
            {"role": "user", "content": f"Search Results:\n{context}\n\nSawaal: {query}"}
        ]
        res = requests.post(
            f"{GROQ_BASE_URL}/chat/completions",
            headers={"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json"},
            json={"model": "llama-3.3-70b-versatile", "messages": messages, "max_tokens": 1024}
        )
        result = res.json()
        reply = result["choices"][0]["message"]["content"]
        return jsonify({"reply": reply, "searched": True})
    except Exception as e:
        return jsonify({"error": str(e)})

@app.route("/api/create-order", methods=["POST"])
def create_order():
    try:
        data = request.json
        username = data.get("username")
        client = razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_SECRET))
        order = client.order.create({
            "amount": PREMIUM_PRICE,
            "currency": "INR",
            "receipt": f"rcpt_{username}_{int(time.time())}",
            "notes": {"username": username}
        })
        return jsonify({"order_id": order["id"], "amount": PREMIUM_PRICE, "key": RAZORPAY_KEY_ID})
    except Exception as e:
        return jsonify({"error": str(e)})

@app.route("/api/verify-payment", methods=["POST"])
def verify_payment():
    try:
        data = request.json
        username = data.get("username")
        razorpay_order_id = data.get("razorpay_order_id")
        razorpay_payment_id = data.get("razorpay_payment_id")
        razorpay_signature = data.get("razorpay_signature")
        client = razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_SECRET))
        client.utility.verify_payment_signature({
            "razorpay_order_id": razorpay_order_id,
            "razorpay_payment_id": razorpay_payment_id,
            "razorpay_signature": razorpay_signature
        })
        users = load_users()
        if username in users:
            expiry_date = datetime.now() + timedelta(days=30)
            users[username]["is_premium"] = True
            users[username]["premium_since"] = datetime.now().isoformat()
            users[username]["premium_expiry"] = expiry_date.isoformat()
            save_users(users)
            return jsonify({"success": True, "message": "Premium active!", "expiry": expiry_date.isoformat()})
        return jsonify({"error": "User not found"})
    except Exception as e:
        return jsonify({"error": "Payment verification failed: " + str(e)})

@app.route("/api/health")
def health():
    return jsonify({"status": "ok"})

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)

from flask import send_from_directory

@app.route('/robots.txt')
def robots():
    return send_from_directory('.', 'robots.txt')