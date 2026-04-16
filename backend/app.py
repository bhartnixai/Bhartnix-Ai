import logging
logging.basicConfig(level=logging.INFO)
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from duckduckgo_search import DDGS
import requests
import os
import json
from datetime import datetime, timedelta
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
TOPUP_PRICE = int(os.getenv("TOPUP_PRICE", "29900"))  # ₹299 in paise

FREE_LIMIT = 100
FRONTEND_DIR = os.path.join(os.path.dirname(__file__), '..', 'frontend')

# ====== SUPABASE SETUP ======
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

def sb_headers():
    return {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=representation"
    }

def get_user_by_username(username):
    try:
        res = requests.get(
            f"{SUPABASE_URL}/rest/v1/users?username=eq.{username}&limit=1",
            headers=sb_headers()
        )
        data = res.json()
        return data[0] if isinstance(data, list) and data else None
    except:
        return None

def update_user(username, update_data):
    try:
        res = requests.patch(
            f"{SUPABASE_URL}/rest/v1/users?username=eq.{username}",
            headers=sb_headers(),
            json=update_data
        )
        return res.json()
    except:
        return None

def call_groq(messages_list, max_tokens=1024):
    try:
        res = requests.post(
            f"{GROQ_BASE_URL}/chat/completions",
            headers={
                "Authorization": f"Bearer {GROQ_API_KEY}",
                "Content-Type": "application/json"
            },
            json={
                "model": "llama-3.3-70b-versatile",
                "messages": messages_list,
                "max_tokens": max_tokens,
                "temperature": 0.7
            },
            timeout=60
        )
        if res.status_code != 200:
            logging.error(f"Groq HTTP {res.status_code}: {res.text}")
            return None, f"HTTP {res.status_code}"
        result = res.json()
        if "choices" in result and len(result["choices"]) > 0:
            return result["choices"][0]["message"]["content"], None
        logging.error(f"Groq Bad Response: {result}")
        return None, "No choices"
    except Exception as e:
        logging.error(f"Groq Exception: {str(e)}")
        return None, str(e)

# ====== नया Access Check Function ======
@app.route("/api/check-access", methods=["POST"])
def check_access():
    data = request.json
    username = data.get("username")
    
    user = get_user_by_username(username)
    if not user:
        return jsonify({"allowed": False, "reason": "User not found"})
    
    created_at = user.get("created_at")
    first_month_free_used = user.get("first_month_free_used", False)
    topup_valid_until = user.get("topup_valid_until")
    
    now = datetime.now()
    
    # Case 1: पहले महीने में है
    if not first_month_free_used and created_at:
        try:
            reg_date = datetime.fromisoformat(created_at)
            days_since = (now - reg_date).days
            if days_since <= 30:
                return jsonify({
                    "allowed": True,
                    "plan": "first_month_free",
                    "daysLeft": 30 - days_since
                })
            else:
                update_user(username, {"first_month_free_used": True})
        except:
            pass
    
    # Case 2: Top-up के बाद 3 महीने फ्री
    if topup_valid_until:
        try:
            valid_until = datetime.fromisoformat(topup_valid_until)
            if now < valid_until:
                return jsonify({
                    "allowed": True,
                    "plan": "topup_free",
                    "daysLeft": (valid_until - now).days
                })
        except:
            pass
    
    # Case 3: Top-up चाहिए
    return jsonify({
        "allowed": False,
        "needTopup": True,
        "price": 299,
        "durationMonths": 3
    })

# ====== Top-up Order Create ======
@app.route("/api/create-topup-order", methods=["POST"])
def create_topup_order():
    try:
        data = request.json
        username = data.get("username")
        client = razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_SECRET))
        order = client.order.create({
            "amount": TOPUP_PRICE,
            "currency": "INR",
            "receipt": f"topup_{username}_{int(time.time())}",
            "notes": {"username": username, "type": "topup"}
        })
        return jsonify({"order_id": order["id"], "amount": TOPUP_PRICE, "key": RAZORPAY_KEY_ID})
    except Exception as e:
        return jsonify({"error": str(e)})

# ====== Top-up Verify ======
@app.route("/api/verify-topup", methods=["POST"])
def verify_topup():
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
        
        user = get_user_by_username(username)
        if user:
            expiry_date = datetime.now() + timedelta(days=90)  # 3 महीने
            update_user(username, {
                "topup_valid_until": expiry_date.isoformat(),
                "topup_payment_status": True,
                "first_month_free_used": True
            })
            return jsonify({"success": True, "message": "Top-up active!", "expiry": expiry_date.isoformat()})
        return jsonify({"error": "User not found"})
    except Exception as e:
        return jsonify({"error": "Payment verification failed: " + str(e)})

# ====== FRONTEND SERVE ======
@app.route("/")
def landing():
    return send_from_directory(FRONTEND_DIR, 'landing.html')

@app.route("/chat")
def chat_interface():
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
    
    existing = get_user_by_username(email.split("@")[0])
    if existing:
        return jsonify({
            "success": True,
            "username": existing["username"],
            "name": existing.get("name", name),
            "is_premium": existing.get("is_premium", False)
        })
    
    username = email.split("@")[0]
    base_username = username
    count = 1
    while get_user_by_username(username):
        username = f"{base_username}{count}"
        count += 1
    
    new_user = {
        "username": username,
        "name": name,
        "email": email,
        "google_id": google_id,
        "is_google": True,
        "is_premium": False,
        "created_at": datetime.now().isoformat(),
        "first_month_free_used": False,
        "topup_valid_until": None,
        "topup_payment_status": False,
        "chat_history": []
    }
    try:
        res = requests.post(
            f"{SUPABASE_URL}/rest/v1/users",
            headers=sb_headers(),
            json=new_user
        )
        return jsonify({"success": True, "username": username, "name": name})
    except:
        return jsonify({"success": False, "message": "Registration failed"})

# ====== CHAT ======
@app.route("/api/gemini/chat", methods=["POST"])
def chat():
    data = request.json
    message = data.get("message", "")
    username = data.get("username", "")
    history = data.get("history", [])
    
    messages = [{
        "role": "system",
        "content": """Aap BHARTNIX AI hain. Aapko BHARTNIX TEAM ne banaya hai. Aapke creator aur owner SIDDHARTH KUMAR hain (15 saal ke young developer). Aap Indian AI assistant ho jo 12+ Indian languages mein baat kar sakte ho. User jis language mein poochhe usi language mein jawab do. Short, friendly aur helpful raho."""
    }]
    for h in history:
        if isinstance(h, dict) and "role" in h and "content" in h:
            messages.append({"role": h["role"], "content": h["content"]})
    messages.append({"role": "user", "content": message})
    reply, error = call_groq(messages)
    if error:
        return jsonify({"reply": f"Groq Error: {error}"})
    return jsonify({"reply": reply})

# ====== SAVE CHAT ======
@app.route("/api/save-chat", methods=["POST"])
def save_chat():
    data = request.json
    username = data.get("username")
    session_id = data.get("session_id", "default")
    
    user = get_user_by_username(username)
    if not user:
        return jsonify({"success": False})
    
    chat_history = user.get("chat_history", [])
    if isinstance(chat_history, str):
        try:
            chat_history = json.loads(chat_history)
        except:
            chat_history = []
    if not isinstance(chat_history, list):
        chat_history = []
    
    session = None
    for s in chat_history:
        if isinstance(s, dict) and s.get("session_id") == session_id:
            session = s
            break
    
    new_msg = {
        "message": data.get("message", ""),
        "response": data.get("response", ""),
        "timestamp": datetime.now().isoformat()
    }
    
    if session:
        session["messages"].append(new_msg)
    else:
        chat_history.append({
            "session_id": session_id,
            "started_at": datetime.now().isoformat(),
            "messages": [new_msg]
        })
    
    update_user(username, {"chat_history": chat_history})
    return jsonify({"success": True})

# ====== HISTORY ======
@app.route("/api/history/<username>")
def history(username):
    user = get_user_by_username(username)
    if user:
        chat_history = user.get("chat_history", [])
        if isinstance(chat_history, str):
            try:
                chat_history = json.loads(chat_history)
            except:
                chat_history = []
        if not isinstance(chat_history, list):
            chat_history = []
        sessions = [h for h in chat_history if isinstance(h, dict) and "session_id" in h]
        return jsonify({"history": sessions})
    return jsonify({"history": []})

# ====== DELETE HISTORY ======
@app.route("/api/delete-history", methods=["POST"])
def delete_history():
    data = request.json
    username = data.get("username")
    user = get_user_by_username(username)
    if not user:
        return jsonify({"success": False, "message": "User not found"})
    update_user(username, {"chat_history": []})
    return jsonify({"success": True, "message": "History deleted"})

# ====== IMAGE GENERATION ======
@app.route("/api/generate-image", methods=["POST"])
def generate_image():
    data = request.json
    prompt = data.get("prompt", "")
    if not prompt:
        return jsonify({"error": "Prompt is required"})
    try:
        CLOUDFLARE_TOKEN = os.getenv("CLOUDFLARE_API_TOKEN")
        CLOUDFLARE_ACCOUNT_ID = os.getenv("CLOUDFLARE_ACCOUNT_ID")
        url = f"https://api.cloudflare.com/client/v4/accounts/{CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-1-schnell"
        headers = {
            "Authorization": f"Bearer {CLOUDFLARE_TOKEN}",
            "Content-Type": "application/json"
        }
        payload = {"prompt": prompt, "width": 1024, "height": 1024, "steps": 8}
        response = requests.post(url, headers=headers, json=payload, timeout=60)
        result = response.json()
        if result.get("success"):
            image_base64 = result.get("result", {}).get("image")
            return jsonify({"image": image_base64, "prompt": prompt})
        else:
            error_msg = result.get("errors", [{}])[0].get("message", "Generation failed")
            return jsonify({"error": error_msg})
    except Exception as e:
        logging.error(f"Cloudflare AI error: {str(e)}")
        return jsonify({"error": str(e)})

# ====== FILE ANALYZE ======
@app.route("/api/analyze-file", methods=["POST"])
def analyze_file():
    data = request.json
    file_text = data.get("text", "")
    filename = data.get("filename", "file")
    user_message = data.get("message", "Is file ka analysis karo")
    username = data.get("username", "")
    messages = [
        {"role": "system", "content": "Aap BHARTNIX AI hain. File ka analysis karo. Hindi ya English mein jawab do."},
        {"role": "user", "content": f"File: {filename}\n\nContent:\n{file_text[:3000]}\n\nSawal: {user_message}"}
    ]
    reply, error = call_groq(messages)
    if reply:
        return jsonify({"reply": reply})
    else:
        return jsonify({"reply": "File analyze nahi ho payi! Dobara try karo."})

# ====== TRANSLATE ======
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

# ====== TRANSLITERATE ======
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

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 10000))
    app.run(host="0.0.0.0", port=port)