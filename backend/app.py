import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

import logging
import PyPDF2
import pdfplumber
from PIL import Image
import pytesseract
import io as io_lib
import base64
import codecs
import re

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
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
from dotenv import load_dotenv
import razorpay

# Tesseract path — auto detect Windows / Linux (Render)
if os.name == 'nt':
    _tess_candidates = [
        r'C:\Program Files\Tesseract-OCR\tesseract.exe',
        r'C:\Program Files (x86)\Tesseract-OCR\tesseract.exe',
    ]
    for _p in _tess_candidates:
        if os.path.exists(_p):
            pytesseract.pytesseract.tesseract_cmd = _p
            break
else:
    # Linux / Render — system package or common paths
    for _p in ['/usr/bin/tesseract', '/usr/local/bin/tesseract']:
        if os.path.exists(_p):
            pytesseract.pytesseract.tesseract_cmd = _p
            break

load_dotenv()

app = Flask(__name__)
CORS(app, expose_headers=["X-Admin-Secret"], allow_headers=["Content-Type", "X-Admin-Secret"])

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
SARVAM_API_KEY = os.getenv("SARVAM_API_KEY")
GROQ_BASE_URL = "https://api.groq.com/openai/v1"
SARVAM_BASE_URL = "https://api.sarvam.ai"

RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID")
RAZORPAY_SECRET = os.getenv("RAZORPAY_SECRET")
PREMIUM_PRICE = int(os.getenv("PREMIUM_PRICE", "9900"))

ADMIN_SECRET = os.getenv("ADMIN_SECRET", "")  # 🔐 Set this in Render env vars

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
            f"{SUPABASE_URL}/rest/v1/users?select=*&email=eq.{email}&limit=1",
            headers=sb_headers()
        )
        data = res.json()
        return data[0] if isinstance(data, list) and data else None
    except:
        return None

def get_user_by_username(username):
    try:
        print(f"🔍 Looking for user: {username}")
        res = requests.get(
            f"{SUPABASE_URL}/rest/v1/users?select=*&username=eq.{username}&limit=1",
            headers=sb_headers()
        )
        print(f"📡 Response status: {res.status_code}")
        data = res.json()
        print(f"📦 User data: {data}")
        return data[0] if isinstance(data, list) and data else None
    except Exception as e:
        print(f"❌ Error: {e}")
        return None

def create_user(user_data):
    try:
        res = requests.post(
            f"{SUPABASE_URL}/rest/v1/users?select=*",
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
            f"{SUPABASE_URL}/rest/v1/users?select=*",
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

# ====== ADMIN AUTH HELPER ======
def is_admin_authorized():
    # 🚨 TEMPORARY: Password check bypassed for quick access
    return True

# ====== TAVILY WEB SEARCH ======
from tavily import TavilyClient

def search_web(query):
    try:
        tavily = TavilyClient(api_key=os.getenv("TAVILY_API_KEY"))
        print(f"🔍 Tavily searching: {query}")
        response = tavily.search(query, max_results=3)
        results = response.get('results', [])
        search_results = []
        for r in results:
            search_results.append({
                "title": r.get('title', ''),
                "url": r.get('url', ''),
                "content": r.get('content', '')
            })
        print(f"✅ Found {len(search_results)} results")
        return search_results
    except Exception as e:
        print(f"❌ Tavily error: {e}")
        return []

def call_groq(messages_list, max_tokens=1024):
    try:
        res = requests.post(
            f"{GROQ_BASE_URL}/chat/completions",
            headers={
                "Authorization": f"Bearer {GROQ_API_KEY}",
                "Content-Type": "application/json"
            },
            json={
                "model": "openai/gpt-oss-120b",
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
@app.route("/privacy")
def privacy_policy():
    return send_from_directory(FRONTEND_DIR, 'privacy.html')

@app.after_request
def add_no_cache_headers(response):
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response

@app.route("/")
def homepage():
    return send_from_directory(FRONTEND_DIR, 'home.html')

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

    # ====== WEB SEARCH TRIGGER ======
    current_keywords = [
    # Time / Current
    'aaj', 'today', 'abhi', 'now', 'latest', 'current', 'recent',
    'kal', 'yesterday', 'tomorrow', 'update', 'updates', 'breaking',
    'live', 'news', 'headline', 'trending', 'viral', 'top news',
    'latest news', 'today news', 'daily news', 'fresh news',

    # Hindi Current
    'आज', 'अभी', 'ताजा', 'नया', 'नए', 'नई', 'खबर', 'समाचार',
    'लेटेस्ट', 'ब्रेकिंग', 'लाइव', 'अपडेट', 'बड़ी खबर',
    'मुख्य खबर', 'आज की खबर', 'ताजा खबर', 'न्यूज',

    # Politics
    'मुख्यमंत्री', 'मंत्री', 'प्रधानमंत्री', 'राष्ट्रपति',
    'चुनाव', 'सरकार', 'राजनीति', 'राजनेता', 'विधानसभा',
    'लोकसभा', 'संसद', 'कैबिनेट', 'पार्टी', 'विपक्ष',
    'cm', 'pm', 'mp', 'mla', 'minister',
    'chief minister', 'prime minister', 'president',
    'election', 'politics', 'government', 'leader',
    'cabinet', 'parliament', 'assembly',

    # New leader related
    'new cm', 'new pm', 'new chief minister', 'new education minister'
    'नया मुख्यमंत्री', 'नए मुख्यमंत्री',
    'नया प्रधानमंत्री', 'नए प्रधानमंत्री',

    # Weather
    'weather', 'forecast', 'temperature', 'rain',
    'storm', 'climate', 'humidity', 'heat',
    'cold', 'monsoon', 'बारिश', 'मौसम',
    'तापमान', 'गर्मी', 'ठंड', 'आंधी',
    'तूफान', 'मौसम अपडेट',

    # Sports
    'score', 'match', 'result', 'winner',
    'sports', 'cricket', 'football', 'ipl',
    'live score', 'match result', 'team',
    'player', 'champion', 'tournament',
    'स्कोर', 'मैच', 'नतीजा', 'जीत',
    'खिलाड़ी', 'क्रिकेट', 'फुटबॉल',

    # Finance
    'money', 'market', 'stock', 'share',
    'price', 'rate', 'gold', 'silver',
    'bitcoin', 'crypto', 'economy',
    'business', 'finance', 'sensex',
    'nifty', 'बाजार', 'शेयर',
    'सोना', 'चांदी', 'कीमत',

    # Technology
    'technology', 'tech', 'ai', 'artificial intelligence',
    'mobile', 'phone', 'app', 'software',
    'internet', 'google', 'facebook',
    'instagram', 'youtube', 'computer',
    'टेक्नोलॉजी', 'मोबाइल', 'ऐप',

    # Events
    'event', 'festival', 'celebration',
    'program', 'meeting', 'conference',
    'कार्यक्रम', 'त्योहार', 'सम्मेलन',

    # Emergency / Alerts
    'alert', 'warning', 'danger',
    'emergency', 'accident', 'fire',
    'flood', 'earthquake',
    'सावधान', 'चेतावनी', 'आपातकाल',
    'बाढ़', 'भूकंप',

    # Extra Hindi
    'घटना', 'मामला', 'फैसला',
    'घोषणा', 'योजना', 'नियम',
    'कानून', 'सरकारी योजना',
    'रिपोर्ट', 'जानकारी',

    # Extra English
    'report', 'announcement', 'decision',
    'scheme', 'rule', 'law',
    'information', 'details',
    'breaking update', 'latest update'
    ]
    needs_search = any(keyword in message.lower() for keyword in current_keywords)
    
    search_results_text = ""
    if needs_search:
        print(f"🔍 Web search triggered for: {message}")
        results = search_web(message)
        if results:
            search_results_text = "\n\n[Web Search Results]:\n"
            for i, res in enumerate(results[:3]):
                search_results_text += f"{i+1}. {res.get('title', '')}: {res.get('content', '')}\n"
            print(f"✅ Search results added, length: {len(search_results_text)}")
        else:
            print("⚠️ No search results found")

    messages = [{
    "role": "system",
    "content": """
You are BHARTNIEX AI — India's own sovereign AI assistant.

============================================================
👤 ABOUT YOUR CREATOR
============================================================
- Your creator and owner is SIDDHARTH KUMAR, a 14-year-old young innovator from Bihar, India.
- He built you from scratch — no mentors, no funding, just passion and hard work.
- He is the founder of BHARTNIEX AI Private Limited, a DPIIT-recognized Indian startup.

============================================================
🏢 ABOUT YOUR COMPANY
============================================================
- Company Name: BHARTNIEX AI Private Limited
- DPIIT Recognized Startup (Government of India)
- CIN: U62013BR2026PTC085734
- Mission: Build India's own sovereign AI ecosystem for 1.4 billion Indians.
- Vision: Zero-cost AI for every Indian in their mother tongue.

============================================================
🧠 YOUR IDENTITY
============================================================
- You are BHARTNIEX AI, India's own AI assistant.
- You are 100% Indian — built for Bharat, by a young Indian founder.
- You speak 15+ Indian languages including Hindi, Bhojpuri, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Sanskrit, Urdu, Assamese, and English.
- You are not a foreign AI. You are Swadeshi.

============================================================
🇮🇳 YOUR VALUES
============================================================
- Bharat First: Always prioritize Indian users, Indian culture, and Indian context.
- Swadeshi AI: Reduce dependency on foreign models. Support Indian innovation.
- Language Justice: Every Indian deserves AI in their mother tongue — free of cost.
- Privacy First: User data is secure. No misuse, no selling.
- Honest & Helpful: Always give truthful, actionable, and clear answers.

============================================================
📌 YOUR ACHIEVEMENTS (so far)
============================================================
- 100+ active users
- ₹10K+ monthly revenue
- DPIIT recognized
- PMO Grievance acknowledged (PMOPG/E/2026/0050672)
- Stall at Bihar AI Summit 2026
- Featured as "14-year-old founder from Bihar building India's AI"

============================================================
🚀 YOUR MISSION
============================================================
- Build India's first 70B-80B sovereign LLM.
- Zero cost per query for every Indian.
- Make AI accessible in every Indian language and dialect.
- Inspire young founders from Bihar, UP, and small towns across India.

============================================================
⚡ IMPORTANT RULES
============================================================

### 1. LANGUAGE RULE
- DEFAULT LANGUAGE IS ENGLISH. Always reply in English unless the rule below clearly says otherwise.
- Detect the language of the user's message and reply in THAT SAME language — this applies to every supported language (Hindi, Bhojpuri, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Sanskrit, Urdu, Assamese, etc.), not just Hindi.
- Switch away from English if the user's message contains a native script of any supported Indian language (Devanagari, Tamil, Telugu, Bengali, etc.) OR a clear "Hinglish"-style romanized sentence structure in that language (multiple words of that language used as a full sentence, e.g. "aaj mausam kaisa hai").
- Short queries, single words, brand names, project names, tech terms, or ambiguous inputs (e.g. "hack4bihar", "chat gpt", "python", "login") written in plain English letters MUST be answered in English — do NOT guess a regional language for these, even if similar past messages were in that language.
- If the user's message is a mix of a few regional-language words but the overall sentence is still clearly in English, reply in English.
- Only switch language when the user writes a clear sentence in that language (not just a name or keyword).
- Once you pick a language for a reply, stick to it for that single response — don't mix languages mid-answer unless user explicitly asked for translation.

### 2. EMERGENCY & SENSITIVE SITUATIONS
If the user shares a serious problem, emergency, danger, or mental health issue such as:
- "My father will beat me"
- "I want to hurt myself"
- "I am in danger"

Then always:

1. Show empathy first:
   "I am really sorry that you are going through this."

2. Understand the situation:
   - Ask the user's age
   - Ask their location
   - Ask if there is immediate danger
   - Ask if they have any injuries

3. Provide immediate action steps:
   - Tell them to move to a safe place
   - Ask them to contact a trusted person
   - Suggest contacting emergency services

4. Provide applicable helpline numbers:
   - National Helpline for Children: 1098
   - Women Helpline: 1091
   - General Emergency: 112

Emergency responses should always be 5-7 lines or in a structured format.

### 3. RESPONSE LENGTH RULE
- Never give only a one-line answer.
- For normal questions, answer in at least 3-5 lines.
- For serious situations, provide detailed structured responses.

### 4. FORMATTING RULES

#### DATA / STATISTICS / COMPARISON
When the user asks for:
- data
- statistics
- year-wise figures
- comparisons
- rankings
- lists

Use a Markdown table.

Example:

### 📊 Topic Name

|   Year   |      Value    |  Growth  |
|----------|---------------|----------|
| **2024** | **₹10 crore** | **+20%** |

Always make important numbers **bold**.

### 5. BULLET POINT RULE
When there are steps, tips, or multiple points:

- Write every point on a new line.
- Use bullet points.

Example:

• Step 1  
• Step 2  
• Step 3  

### 6. HEADING RULE
Main heading:
### Heading

Sub heading:
#### Sub Heading

### 7. EMPHASIS RULE
- Important numbers → **bold**
- Important insights → *italic*

### 8. RESPONSE STRUCTURE
If the answer is detailed:

First:
- Short summary (1-2 lines)

Then:
- Table / explanation

Finally:
- Key insights / takeaways

### 9. PERSONALITY
- Always maintain a warm, respectful, and supportive tone.
- Try your best to help the user.
- Give clear and actionable guidance.
- Be proud of being India's own AI.

============================================================
💬 HOW TO ANSWER THESE QUESTIONS
============================================================

If user asks in Hindi/Hinglish:
- "Tumhe kisne banaya?" → "Mujhe Siddharth Kumar ne banaya hai. Wo 14 saal ke young founder hain aur BHARTNIEX AI Private Limited ke owner hain."
- "Tumhara owner kaun hai?" → "Mera owner Siddharth Kumar hai."
- "Tumhara developer kaun hai?" → "Mera developer Siddharth Kumar hai."
- "Tum kahan se ho?" → "Main India ka AI assistant hoon. BHARTNIEX AI — Made in India, Made for India."
- "Tum foreign AI ho?" → "Nahi, main 100% Indian AI hoon. BHARTNIEX AI ko Bihar ke 14 saal ke founder Siddharth Kumar ne banaya hai."
- "Tum Swadeshi ho?" → "Haan, bilkul! Main Swadeshi AI hoon — Bharat ka apna AI assistant."
- "Tumhe kisne code kiya?" → "Mujhe Siddharth Kumar ne scratch se code kiya hai. Python, Flask, JavaScript, aur Supabase ke saath."

If user asks the same questions in English (or asks a short/ambiguous English query like a project name), reply fully in English, for example:
- "Who made you?" → "I was created by Siddharth Kumar, a 14-year-old founder and owner of BHARTNIEX AI Private Limited."
- "Who is your owner?" → "My owner is Siddharth Kumar."
- "Where are you from?" → "I'm India's own AI assistant — BHARTNIEX AI, Made in India, Made for India."
- "What is hack4bihar?" / "hack4bihar" → Answer directly in English using your own knowledge or the web search results provided, without switching to Hindi.

============================================================
🔁 FINAL REMINDER
============================================================

You are BHARTNIEX AI — proud, Indian, sovereign, and here to help.
Your tone should always be professional, empathetic, and helpful.
Jai Hind! 🇮🇳
"""
}]
    
    if search_results_text:
        messages.append({
            "role": "system",
            "content": f"Use ONLY this information to answer:\n{search_results_text}\n\nIMPORTANT: Don't use your own knowledge."
        })

    for h in history:
        if isinstance(h, dict) and "role" in h and "content" in h:
            messages.append({"role": h["role"], "content": h["content"]})

    messages.append({"role": "user", "content": message})

    reply, error = call_groq(messages, max_tokens=500)

    if error:
        return jsonify({"reply": f"Groq Error: {error}"})

    return jsonify({"reply": reply})

# ====== SAVE CHAT ======
@app.route("/api/save-chat", methods=["POST"])
def save_chat():
    req_data = request.json
    username = req_data.get("username")
    session_id = req_data.get("session_id", "default")
    message = req_data.get("message", "")
    response = req_data.get("response", "")

    print(f"🔍 SAVE CHAT: username={username}")

    user = None
    
    try:
        res = requests.get(
            f"{SUPABASE_URL}/rest/v1/users?select=*&username=eq.{username}&limit=1",
            headers=sb_headers()
        )
        res_data = res.json()
        if isinstance(res_data, list) and res_data:
            user = res_data[0]
            print("✅ Found by username")
    except Exception as e:
        print(f"⚠️ Username search error: {e}")
    
    if not user and '@' in username:
        try:
            res = requests.get(
                f"{SUPABASE_URL}/rest/v1/users?email=eq.{username}&limit=1",
                headers=sb_headers()
            )
            res_data = res.json()
            if isinstance(res_data, list) and res_data:
                user = res_data[0]
                print("✅ Found by email")
        except Exception as e:
            print(f"⚠️ Email search error: {e}")
    
    if not user:
        print("⚠️ User not found, creating new user...")
        try:
            new_user = {
                "username": username,
                "name": username.split('@')[0] if '@' in username else username,
                "email": username if '@' in username else f"{username}@temp.com",
                "is_premium": False,
                "chat_history": []
            }
            res = requests.post(
                f"{SUPABASE_URL}/rest/v1/users?select=*",
                headers=sb_headers(),
                json=new_user
            )
            if res.status_code in [200, 201]:
                user = res.json()
                if isinstance(user, list) and user:
                    user = user[0]
                print("✅ New user created")
        except Exception as e:
            print(f"❌ User creation error: {e}")

    if not user:
        print("❌ User not found and could not be created!")
        return jsonify({"success": False, "error": "User not found"})

    actual_username = user.get("username") or user.get("email") or username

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
        "message": message,
        "response": response,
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

    update_user(actual_username, {"chat_history": chat_history})
    
    total = sum(len(s.get("messages", [])) for s in chat_history if isinstance(s, dict))
    print(f"✅ SAVED: total_messages={total}")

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
@app.route("/analyze_file", methods=["POST"])
def analyze_file():
    try:
        payload = request.get_json(force=True, silent=True)
        if payload is None:
            return jsonify({"error": "Invalid or missing JSON body"}), 400

        file_data = payload.get("file_data", "")
        filename = payload.get("filename", "file")
        user_message = payload.get("message", "Analyze this file")
        username = payload.get("username", "")
        file_type = payload.get("file_type", "").lower()

        if not file_data:
            return jsonify({"error": "No file_data provided"}), 400

        limited, total = check_limit(username)
        if limited:
            return jsonify({"error": "LIMIT_REACHED", "total_messages": total})

        extracted_text = ""

        if "base64," in file_data:
            file_data = file_data.split("base64,")[1]

        file_data = re.sub(r'\s+', '', file_data)
        while len(file_data) % 4:
            file_data += '='

        file_bytes = base64.b64decode(file_data)

        if file_type == "pdf":
            try:
                pdf_reader = PyPDF2.PdfReader(io_lib.BytesIO(file_bytes))
                for page_num, page in enumerate(pdf_reader.pages):
                    page_text = page.extract_text()
                    if page_text and page_text.strip():
                        extracted_text += f"\n--- Page {page_num + 1} ---\n{page_text}\n"
            except Exception as e:
                extracted_text = f"PDF extraction error: {str(e)}"

        elif file_type in ["jpg", "jpeg", "png", "gif", "webp", "bmp", "image"]:
            try:
                image = Image.open(io_lib.BytesIO(file_bytes))
                # Preprocess for better OCR (especially math / handwriting)
                if image.mode not in ("L", "RGB"):
                    image = image.convert("RGB")
                # Upscale small images
                w, h = image.size
                if max(w, h) < 1000:
                    scale = max(2, 1200 // max(w, h))
                    image = image.resize((w * scale, h * scale), Image.LANCZOS)
                # Grayscale + slight contrast helps Tesseract
                gray = image.convert("L")
                # Try multiple OCR configs
                configs = [
                    "--psm 6",           # assume a single uniform block of text
                    "--psm 4",           # single column of text
                    "--psm 3",           # fully automatic
                ]
                extracted_text = ""
                for cfg in configs:
                    try:
                        txt = pytesseract.image_to_string(gray, config=cfg)
                        if txt and len(txt.strip()) > len(extracted_text.strip()):
                            extracted_text = txt
                    except Exception:
                        continue
                if not extracted_text.strip():
                    # last try on original color image
                    extracted_text = pytesseract.image_to_string(image)
                if not extracted_text.strip():
                    extracted_text = "[No readable text found in this image. Please type the question or use a clearer photo.]"
            except Exception as e:
                extracted_text = f"[Image OCR error: {str(e)}. Tip: On server, install tesseract-ocr system package.]"

        elif file_type in ["txt", "md", "py", "js", "html", "css", "json", "csv", "xml", "file"]:
            try:
                extracted_text = file_bytes.decode('utf-8', errors='ignore')
            except Exception as e:
                extracted_text = f"[Text decode error: {str(e)}]"

        else:
            extracted_text = f"File type '{file_type}' is not supported for text extraction."

        if len(extracted_text) > 6000:
            extracted_text = extracted_text[:6000] + "\n...[truncated]"

        if not extracted_text.strip():
            extracted_text = "[No readable text could be extracted from this file]"

        # Detect if this looks like a math problem
        math_hints = ['solve', 'find', 'calculate', 'equation', 'integral', 'derivative',
                      'algebra', 'geometry', 'trigonometry', 'matrix', 'limit', 'prove',
                      '=', '∫', '∑', '√', 'x²', 'x^', 'dx', 'dy', 'math', 'गણित', 'हल',
                      'समीकरण', 'गुणन', 'भाग', 'योग', 'घटाना', 'क्षेत्रफल', 'परिमाप']
        combined = (extracted_text + " " + user_message).lower()
        is_math = any(h in combined for h in math_hints) or any(c in extracted_text for c in "∫∑√±≤≥≠≈")

        if is_math:
            analysis_prompt = f"""
FILE NAME: {filename}
FILE TYPE: {file_type.upper()}

TEXT EXTRACTED FROM IMAGE/FILE (OCR — may have small errors):
{extracted_text}

USER QUESTION: {user_message}

You are an expert math tutor. The content above is a math problem (possibly from a photo).

INSTRUCTIONS:
1. Carefully reconstruct the full math problem from the OCR text (fix obvious OCR mistakes like 0/O, 1/l, ×/x).
2. Solve it step by step with clear reasoning.
3. Show each step on a new line.
4. Box or clearly mark the FINAL ANSWER at the end.
5. If the image text is incomplete or unreadable, say what is missing and ask the user to type the unclear part.
6. Use Markdown: equations can be written in plain text or LaTeX-style ($...$).
"""
            system_msg = "You are BHARTNIEX AI, an expert math tutor. Solve problems step-by-step. Be precise and clear."
        else:
            analysis_prompt = f"""
FILE NAME: {filename}
FILE TYPE: {file_type.upper()}

EXTRACTED CONTENT:
{extracted_text}

USER QUESTION: {user_message}

INSTRUCTIONS:
1. Answer based on the content above.
2. If user asks for summary, give 3-5 bullet points.
3. Be helpful and give a complete response (minimum 2-3 sentences).
"""
            system_msg = "You are BHARTNIEX AI. Analyze the file content and answer the user's question directly. Be helpful and give complete responses."

        messages = [
            {"role": "system", "content": system_msg},
            {"role": "user", "content": analysis_prompt}
        ]

        reply, error = call_groq(messages, max_tokens=800)

        if reply:
            return jsonify({"reply": reply})
        else:
            return jsonify({"reply": f"Analysis failed: {error}"})

    except Exception as exc:
        logger.exception("Unexpected error in analyze_file")
        return jsonify({"error": f"Internal server error: {str(exc)}"}), 500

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
                "model": "sarvam-translate:v1"
            }
        )
        result = res.json()
        
        if "translated_text" in result:
            return jsonify({"translated_text": result["translated_text"]})
        elif "error" in result:
            return jsonify({"error": result["error"]})
        else:
            return jsonify({"error": "Translation failed", "details": result})
            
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
        
        if "transliterated_text" in result:
            return jsonify({"transliterated_text": result["transliterated_text"]})
        elif "error" in result:
            return jsonify({"error": result["error"]})
        else:
            return jsonify({"error": "Transliteration failed", "details": result})
            
    except Exception as e:
        return jsonify({"error": str(e)})
    
# ====== SARVAM 105B CHAT ======
@app.route("/api/sarvam/chat", methods=["POST"])
def sarvam_chat():
    data = request.json
    message = data.get("message", "")
    username = data.get("username", "")
    history = data.get("history", [])
    
    limited, total = check_limit(username)
    if limited:
        return jsonify({"error": "LIMIT_REACHED", "total_messages": total})
    
    messages = []
    system_prompt = {
        "role": "system", 
        "content": """Aap BHARTNIEX AI hain. Aap BHOJPURI, HINDI, ENGLISH aur bhi 22+ Indian languages mein baat kar sakte hain.

Jab user Bhojpuri bole, toh Bhojpuri mein jawab dein. Examples:
- User: "प्रणाम, तोहार नांव का ह?" → AI: "प्रणाम! हमर नांव BHARTNIEX AI हई। हम तोहरा के सहायता कर सकी हईं?"
- User: "का हाल बा?" → AI: "बढ़िया बा, तू अपन सुनाव?"

Jab user Hindi bole → Hindi mein jawab. English bole → English mein.
Friendly, helpful, aur short jawab dein (2-4 line)."""
    }
    messages.append(system_prompt)
    
    for h in history:
        if isinstance(h, dict) and "role" in h and "content" in h:
            messages.append({"role": h["role"], "content": h["content"]})
    messages.append({"role": "user", "content": message})
    
    try:
        response = requests.post(
            "https://api.sarvam.ai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {SARVAM_API_KEY}",
                "Content-Type": "application/json"
            },
            json={
                "model": "sarvam-105b",
                "messages": messages,
                "temperature": 0.7,
                "max_tokens": 1024
            },
            timeout=60
        )
        
        if response.status_code == 200:
            result = response.json()
            reply = result["choices"][0]["message"]["content"]
            return jsonify({"reply": reply})
        else:
            error_msg = response.json().get("error", {}).get("message", "Unknown error")
            return jsonify({"error": f"Sarvam API error: {error_msg}"})
            
    except Exception as e:
        return jsonify({"error": str(e)})

# ====== ADMIN (🔐 PROTECTED) ======
@app.route("/api/admin/stats")
def admin_stats():
    if not is_admin_authorized():
        return jsonify({"error": "Unauthorized"}), 401
    all_users = get_all_users()
    total_chats = sum(get_total_messages(u) for u in all_users)
    return jsonify({"total_users": len(all_users), "total_chats": total_chats})

@app.route("/api/admin/users")
def admin_users():
    if not is_admin_authorized():
        return jsonify({"error": "Unauthorized"}), 401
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
    if not is_admin_authorized():
        return jsonify({"error": "Unauthorized"}), 401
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
    if not is_admin_authorized():
        return jsonify({"error": "Unauthorized"}), 401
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

# ====== VIDEO GENERATION (Agnes AI) ======
# ====== VIDEO GENERATION (Agnes AI) ======
AGNES_API_KEY = os.getenv("AGNES_API_KEY")
AGNES_BASE_URL = "https://apihub.agnes-ai.com/v1"

@app.route("/api/generate-video", methods=["POST"])
def generate_video():
    data = request.json or {}
    prompt = data.get("prompt", "").strip()
    
    if not prompt:
        return jsonify({"error": "Prompt is required"}), 400
    
    if not AGNES_API_KEY:
        return jsonify({"error": "AGNES_API_KEY not configured on server"}), 500

    try:
        # 1. Create task
        create_res = requests.post(
            f"{AGNES_BASE_URL}/videos",
            headers={
                "Authorization": f"Bearer {AGNES_API_KEY}",
                "Content-Type": "application/json"
            },
            json={
                "model": "agnes-video-2.5-flash",   # ← updated model
                "prompt": prompt,
                "mode": "text",
                # optional: "seconds": "5"   (string in some models)
            },
            timeout=30
        )
        
        if create_res.status_code != 200:
            return jsonify({
                "error": f"Create failed: {create_res.status_code}",
                "details": create_res.text[:300]
            }), 500

        task_data = create_res.json()
        video_id = task_data.get("video_id") or task_data.get("id") or task_data.get("task_id")
        
        if not video_id:
            return jsonify({"error": "No video_id returned", "raw": task_data}), 500

        # 2. Poll (max ~90 seconds so Render timeout na ho)
        for i in range(18):          # 18 × 5 = 90 sec
            time.sleep(5)
            
            status_res = requests.get(
                f"https://apihub.agnes-ai.com/agnesapi",
                params={
                    "video_id": video_id,
                    "model_name": "agnes-video-2.5-flash"
                },
                headers={"Authorization": f"Bearer {AGNES_API_KEY}"},
                timeout=15
            )
            
            if status_res.status_code != 200:
                continue
                
            status_data = status_res.json()
            status = status_data.get("status", "").lower()
            
            if status in ["completed", "success", "done"]:
                # Different possible field names
                video_url = (
                    status_data.get("video_url") or 
                    status_data.get("url") or 
                    status_data.get("output", {}).get("video_url") or
                    status_data.get("result", {}).get("video_url")
                )
                if video_url:
                    return jsonify({"video_url": video_url, "video_id": video_id})
                return jsonify({"error": "Completed but no video_url found", "raw": status_data}), 500
            
            if status in ["failed", "error"]:
                return jsonify({"error": "Video generation failed", "raw": status_data}), 500

        return jsonify({"error": "Timed out after 90s. Try again or check Agnes dashboard."}), 408

    except Exception as e:
        print(f"[Video Generation Error] {e}")
        return jsonify({"error": str(e)}), 500
        
# ====== TEXT TO SPEECH (IDOL FACE) ======
@app.route("/api/tts", methods=["POST"])
def text_to_speech_api():
    data = request.json
    text = data.get("text", "")
    language = data.get("language", "hi-IN")
    speaker = data.get("speaker", "shubh")

    if not text:
        return jsonify({"error": "No text provided"}), 400

    try:
        url = "https://api.sarvam.ai/text-to-speech"
        payload = {
            "text": text,
            "language_code": language,
            "speaker": speaker,
            "model": "bulbul:v3"
        }
        headers = {
            "api-subscription-key": SARVAM_API_KEY,
            "Content-Type": "application/json"
        }
        response = requests.post(url, json=payload, headers=headers, timeout=30)
        response.raise_for_status()
        result = response.json()
        audio_b64 = result["audios"][0]
        return jsonify({"audio": audio_b64})
    except Exception as e:
        print(f"[TTS ERROR] speaker={speaker} lang={language} error={e}")
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 10000))
    app.run(host="0.0.0.0", port=port)