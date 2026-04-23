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

# ====== WEB SEARCH FUNCTION ======
from duckduckgo_search import DDGS
def search_web(query):
    """Search the web using DuckDuckGo (free, no API key needed)"""
    try:
        with DDGS() as ddgs:
            results = list(ddgs.text(query, max_results=3))
            search_results = []
            for r in results:
                search_results.append({
                    "title": r.get('title', ''),
                    "url": r.get('href', ''),
                    "content": r.get('body', '')
                })
            return search_results
    except Exception as e:
        print(f"Search error: {e}")
        return []

# ====== OLLAMA WEB SEARCH ======
try:
    import ollama
    OLLAMA_AVAILABLE = True
except ImportError:
    OLLAMA_AVAILABLE = False
    print("Warning: ollama library not installed. Web search will use DuckDuckGo fallback.")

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

OLLAMA_API_KEY = os.getenv("OLLAMA_API_KEY")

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

def get_user_by_email(email):
    try:
        res = requests.get(
            f"{SUPABASE_URL}/rest/v1/users?email=eq.{email}&limit=1",
            headers=sb_headers()
        )
        data = res.json()
        return data[0] if isinstance(data, list) and data else None
    except:
        return None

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

def create_user(user_data):
    try:
        res = requests.post(
            f"{SUPABASE_URL}/rest/v1/users",
            headers=sb_headers(),
            json=user_data
        )
        return res.json()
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

def get_all_users():
    try:
        res = requests.get(
            f"{SUPABASE_URL}/rest/v1/users",
            headers=sb_headers()
        )
        data = res.json()
        return data if isinstance(data, list) else []
    except:
        return []

def get_total_messages(user):
    total = 0
    chat_history = user.get("chat_history", [])
    if isinstance(chat_history, str):
        try:
            chat_history = json.loads(chat_history)
        except:
            return 0
    if not isinstance(chat_history, list):
        return 0
    for session in chat_history:
        if isinstance(session, dict) and "messages" in session:
            total += len(session["messages"])
    return total

def check_limit(username):
    user = get_user_by_username(username)
    if not user:
        return False, 0
    if user.get("is_premium", False):
        expiry = user.get("premium_expiry")
        if expiry:
            try:
                if datetime.now() > datetime.fromisoformat(expiry):
                    update_user(username, {"is_premium": False})
                    total = get_total_messages(user)
                    return total >= FREE_LIMIT, total
            except:
                pass
        return False, get_total_messages(user)
    total = get_total_messages(user)
    return total >= FREE_LIMIT, total

# ====== WEB SEARCH FUNCTION (Ollama + Fallback) ======
def search_web(query):
    """Search the web using Ollama API (or fallback to DuckDuckGo)"""
    results = []
    
    # Try Ollama first if available
    if OLLAMA_AVAILABLE and OLLAMA_API_KEY:
        try:
            # Set API key for Ollama
            ollama_client = ollama.Client(host='https://api.ollama.com')
            response = ollama_client.web_search(query)
            results = response.get("results", [])
            if results:
                return results[:3]
        except Exception as e:
            logging.error(f"Ollama search error: {e}")
    
    # Fallback to DuckDuckGo
    try:
        with DDGS() as ddgs:
            ddgs_results = list(ddgs.text(query, max_results=3))
            for r in ddgs_results:
                results.append({
                    "title": r.get('title', ''),
                    "url": r.get('href', ''),
                    "content": r.get('body', '')
                })
    except Exception as e:
        logging.error(f"DuckDuckGo search error: {e}")
    
    return results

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

    existing = get_user_by_email(email)
    if existing:
        total = get_total_messages(existing)
        return jsonify({
            "success": True,
            "username": existing["username"],
            "name": existing.get("name", name),
            "is_premium": existing.get("is_premium", False),
            "total_messages": total,
            "limit": FREE_LIMIT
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
        "chat_history": []
    }
    create_user(new_user)

    return jsonify({
        "success": True,
        "username": username,
        "name": name,
        "is_premium": False,
        "total_messages": 0,
        "limit": FREE_LIMIT
    })

# ====== CHECK LIMIT ======
@app.route("/api/check-limit", methods=["POST"])
def check_limit_route():
    data = request.json
    username = data.get("username")
    limited, total = check_limit(username)
    user = get_user_by_username(username) or {}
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

# ====== CHAT WITH WEB SEARCH ======
@app.route("/api/gemini/chat", methods=["POST"])
def chat():
    data = request.json
    message = data.get("message", "")
    username = data.get("username", "")
    history = data.get("history", [])

    limited, total = check_limit(username)
    if limited:
        return jsonify({"error": "LIMIT_REACHED", "total_messages": total})

    # ====== WEB SEARCH ======
    current_keywords = ['aaj', 'today', 'news', 'latest', 'current', 'kal', 'आज', 'कल', 'खबर', 'ताजा', 
                        'mukhya mantri', 'cm', 'minister', 'election', 'weather', 'score', 'match']
    needs_search = any(keyword in message.lower() for keyword in current_keywords)
    
    search_results_text = ""
    if needs_search:
        results = search_web(message)
        if results:
            search_results_text = "\n\n[Web Search Results]:\n"
            for i, res in enumerate(results[:3]):
                search_results_text += f"{i+1}. {res.get('title', '')}: {res.get('content', '')}\n"
    # ====== END WEB SEARCH ======

    messages = [{
        "role": "system",
        "content": """Aap BHARTNIX AI hain. Aapko BHARTNIX TEAM ne banaya hai. Aapke creator aur owner SIDDHARTH KUMAR hain (15 saal ke young developer). Aap Indian AI assistant ho jo 12+ Indian languages mein baat kar sakte ho.

Jab koi aapse poochhe:
- 'Tumhe kisne banaya?' → Jawab: "Mujhe BHARTNIX TEAM ne banaya hai. Mere creator aur owner SIDDHARTH KUMAR hain, jo sirf 15 saal ke hain!"
- 'Tumhara developer kaun hai?' → Jawab: "Mere developer SIDDHARTH KUMAR hain. Unhone BHARTNIX TEAM ke saath milkar mujhe banaya hai."
- 'Tumhara owner kaun hai?' → Jawab: "Mere owner SIDDHARTH KUMAR hain."
- 'Kaun banaya?' → Jawab: "BHARTNIX TEAM ne banaya, leader SIDDHARTH KUMAR (15 saal)!"

User jis language mein poochhe usi language mein jawab do. Short, friendly aur helpful raho."""
    }]
    
    # Add search results if available
    if search_results_text:
        messages.append({
            "role": "system",
            "content": f"Use the following information to answer the user's question. Be accurate:\n{search_results_text}"
        })

    for h in history:
        if isinstance(h, dict) and "role" in h and "content" in h:
            messages.append({
                "role": h["role"],
                "content": h["content"]
            })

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

    total = sum(len(s.get("messages", [])) for s in chat_history if isinstance(s, dict))
    return jsonify({"success": True, "total_messages": total})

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

# ====== IMAGE GENERATE ======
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
        
        payload = {
            "prompt": prompt,
            "width": 1024,
            "height": 1024,
            "steps": 8
        }
        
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

    limited, total = check_limit(username)
    if limited:
        return jsonify({"error": "LIMIT_REACHED", "total_messages": total})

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

# ====== ADMIN ======
@app.route("/api/admin/stats")
def admin_stats():
    all_users = get_all_users()
    total_chats = sum(get_total_messages(u) for u in all_users)
    return jsonify({"total_users": len(all_users), "total_chats": total_chats})

@app.route("/api/admin/users")
def admin_users():
    all_users = get_all_users()
    user_list = []
    for u in all_users:
        user_list.append({
            "username": u.get("username"),
            "name": u.get("name", ""),
            "email": u.get("email", "N/A"),
            "total_messages": get_total_messages(u),
            "is_premium": u.get("is_premium", False),
            "is_google": u.get("is_google", False),
            "premium_expiry": u.get("premium_expiry", None),
            "created_at": u.get("created_at", "N/A")
        })
    return jsonify({"users": user_list})

@app.route("/api/admin/users-detail")
def admin_users_detail():
    all_users = get_all_users()
    user_list = []
    for u in all_users:
        user_list.append({
            "username": u.get("username"),
            "name": u.get("name", ""),
            "email": u.get("email", "N/A"),
            "total_messages": get_total_messages(u),
            "is_premium": u.get("is_premium", False),
            "is_google": u.get("is_google", False),
            "premium_expiry": u.get("premium_expiry", None),
            "created_at": u.get("created_at", "N/A"),
            "chat_history": u.get("chat_history", [])
        })
    return jsonify({"users": user_list})

@app.route("/api/admin/set-premium", methods=["POST"])
def set_premium():
    data = request.json
    username = data.get("username")
    is_premium = data.get("is_premium", True)
    user = get_user_by_username(username)
    if not user:
        return jsonify({"success": False, "message": "User nahi mila!"})
    update = {"is_premium": is_premium}
    if is_premium:
        update["premium_since"] = datetime.now().isoformat()
        update["premium_expiry"] = (datetime.now() + timedelta(days=30)).isoformat()
    else:
        update["premium_expiry"] = None
    update_user(username, update)
    return jsonify({"success": True})

# ====== WEB SEARCH API (Direct endpoint) ======
@app.route("/api/web-search", methods=["POST"])
def web_search_endpoint():
    data = request.json
    query = data.get("query", "")
    results = search_web(query)
    return jsonify({"results": results})

# ====== PAYMENT ======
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
        user = get_user_by_username(username)
        if user:
            expiry_date = datetime.now() + timedelta(days=30)
            update_user(username, {
                "is_premium": True,
                "premium_since": datetime.now().isoformat(),
                "premium_expiry": expiry_date.isoformat()
            })
            return jsonify({"success": True, "message": "Premium active!", "expiry": expiry_date.isoformat()})
        return jsonify({"error": "User not found"})
    except Exception as e:
        return jsonify({"error": "Payment verification failed: " + str(e)})

@app.route("/api/health")
def health():
    return jsonify({"status": "ok"})

@app.route("/api/delete-history", methods=["POST"])
def delete_history():
    data = request.json
    username = data.get("username")
    
    user = get_user_by_username(username)
    if not user:
        return jsonify({"success": False, "message": "User not found"})
    
    update_user(username, {"chat_history": []})
    
    return jsonify({"success": True, "message": "History deleted"})

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 10000))
    app.run(host="0.0.0.0", port=port)