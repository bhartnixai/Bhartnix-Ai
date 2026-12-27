let history = [];

const API = "https://bhartnix-ai-1.onrender.com/api";
const FREE_LIMIT = 100;

let currentMode = "chat";
let chatHistory = [];
let selectedLang = "en-IN";
let currentUser = localStorage.getItem('user');
let sessionId = "session_" + Date.now();
let attachedFile = null;
let lastInputWasMic = false;
let totalMessages = 0;
let isPremium = false;

let currentGeneratedImage = null;

const COPY_ICON = "https://uploads.onecompiler.io/43nytgtsf/1796405180782/copy-button-icon.webp";

const LANGS = {
    // ===== SARVAM 22 INDIAN LANGUAGES =====
    "hi-IN": "हिन्दी (Hindi)",
    "bho-IN": "भोजपुरी (Bhojpuri)",
    "bn-IN": "বাংলা (Bengali)",
    "te-IN": "తెలుగు (Telugu)",
    "mr-IN": "मराठी (Marathi)",
    "ta-IN": "தமிழ் (Tamil)",
    "gu-IN": "ગુજરાતી (Gujarati)",
    "kn-IN": "ಕನ್ನಡ (Kannada)",
    "ml-IN": "മലയാളം (Malayalam)",
    "pa-IN": "ਪੰਜਾਬੀ (Punjabi)",
    "or-IN": "ଓଡ଼ିଆ (Odia)",
    "as-IN": "অসমীয়া (Assamese)",
    "brx-IN": "बर' (Bodo)",
    "doi-IN": "डोगरी (Dogri)",
    "kok-IN": "कोंकणी (Konkani)",
    "ks-IN": "कश्मीरी (Kashmiri)",
    "mai-IN": "मैथिली (Maithili)",
    "mni-IN": "মৈতৈ (Manipuri)",
    "ne-IN": "नेपाली (Nepali)",
    "sa-IN": "संस्कृत (Sanskrit)",
    "sat-IN": "ᱥᱟᱱᱛᱟᱲᱤ (Santali)",
    "sd-IN": "سنڌي (Sindhi)",
    "ur-IN": "اردو (Urdu)",
    "en-IN": "English (India)",
    
    // ===== INTERNATIONAL LANGUAGES =====
    "zh-CN": "中文 (Chinese)",
    "ru-RU": "Русский (Russian)",
    "es-ES": "Español (Spanish)",
    "fr-FR": "Français (French)",
    "de-DE": "Deutsch (German)",
    "ja-JP": "日本語 (Japanese)",
    "ko-KR": "한국어 (Korean)",
    "ar-SA": "العربية (Arabic)",
    "pt-PT": "Português (Portuguese)",
    "it-IT": "Italiano (Italian)",
    "nl-NL": "Nederlands (Dutch)",
    "tr-TR": "Türkçe (Turkish)",
    "vi-VN": "Tiếng Việt (Vietnamese)",
    "th-TH": "ไทย (Thai)"
};

// ==================== VIDEO GENERATION PANEL ====================
let currentGeneratedVideo = null;
const AGNES_API_KEY = "sk-Wll4Cb223CsQcBqm4LXCpNDAFaHLTInOuItOA8saEBIkMlZR";

async function generateVideo() {
    const input = document.getElementById('videoInput');
    const prompt = input.value.trim();
    const resultBox = document.getElementById('videoResult');
    const saveBtn = document.getElementById('saveVideoBtn');
    
    if (!prompt) {
        resultBox.innerHTML = '⚠️ Please enter a prompt first!';
        return;
    }
    
    resultBox.innerHTML = `<div class="typing-indicator"><span></span><span></span><span></span></div><p style="margin-top:8px;font-size:0.75rem;color:var(--text-muted);">Generating video... (may take 1-2 minutes)</p>`;
    saveBtn.style.display = 'none';
    
    try {
        const response = await fetch(`${API}/generate-video`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt })
        });
        
        const data = await response.json();
        
        if (data.video_url) {
            currentGeneratedVideo = data.video_url;
            resultBox.innerHTML = `
                <video controls autoplay loop style="max-width:100%; max-height:400px; border-radius:12px; box-shadow:0 4px 12px rgba(0,0,0,0.2);">
                    <source src="${data.video_url}" type="video/mp4">
                    Your browser does not support the video tag.
                </video>
            `;
            saveBtn.style.display = 'block';
        } else {
            resultBox.innerHTML = `❌ Error: ${data.error || 'Failed to generate video'}`;
        }
    } catch (error) {
        console.error('Video generation error:', error);
        resultBox.innerHTML = `❌ Error: ${error.message || 'Failed to generate video'}`;
    }
}

function saveGeneratedVideo() {
    if (!currentGeneratedVideo) {
        alert('No video to save! Generate a video first.');
        return;
    }
    const link = document.createElement('a');
    link.href = currentGeneratedVideo;
    link.download = `bhartnix_ai_video_${Date.now()}.mp4`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function showWelcomeMessage() {
  const messagesDiv = document.getElementById("messages");
  if (!messagesDiv) return;
  const existing = document.getElementById("welcomeMsg");
  if (existing) existing.remove();
  const welcomeDiv = document.createElement("div");
  welcomeDiv.id = "welcomeMsg";
  welcomeDiv.className = "welcome-message";
  welcomeDiv.innerHTML = `
    <div class="welcome-text">Hello! How can I help you today? 😊</div>
    <div class="welcome-icons">
      <button class="welcome-icon-btn" title="New chat" onclick="newChat()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
      </button>
      <button class="welcome-icon-btn" title="Attach file or image" onclick="triggerFileUpload()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
      </button>
    </div>
  `;
  messagesDiv.appendChild(welcomeDiv);
}

function hideWelcomeMessage() {
  const welcome = document.getElementById("welcomeMsg");
  if (welcome) welcome.remove();
}

function fixSpacing(text) {
  // Sirf extra spaces collapse karo, new lines ko preserve karo
  return text.replace(/[ \t]{2,}/g, ' ').trim();
}

function needsWebSearch(message) {
  const msg = message.toLowerCase();
  const noSearchKeywords = ['what month', 'current month', 'today date', 'current date', 'what day', 'day of week', 'kaun sa mahina', 'mahina', 'aaj ki tarikh', 'kaun sa din'];
  const searchKeywords = ['news', 'latest', 'breaking', "today's", 'yesterday', 'mukhya mantri', ' cm ', 'minister', 'election', 'weather', 'match score', 'live score', 'cricket score', 'match result', 'winner', 'stock price', 'share price', 'share market', 'khabar', 'taza khabar', 'mausam', 'chunav'];

  for (const kw of noSearchKeywords) if (msg.includes(kw)) return false;
  for (const kw of searchKeywords) if (msg.includes(kw)) return true;
  return false;
}

function addBotMessageWithId(text) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  const id = "msg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6);
  div.id = id;
  div.innerHTML = `<div class="msg-bubble">${formatText(text)}</div>`;
  messagesDiv.appendChild(div);
  scrollDown();
  if (lastInputWasMic) {
    lastInputWasMic = false;
    speakText(text);
  }
  return id;
}

function removeMessageById(id) {
  const msg = document.getElementById(id);
  if (msg) msg.remove();
}

function init() {
  if (!currentUser) {
    window.location.href = '/login';
    return;
  }
  
  // 🔥 FIX: Use consistent sessionId from localStorage
  let savedSession = localStorage.getItem('sessionId');
  if (savedSession) {
    sessionId = savedSession;
  } else {
    sessionId = "session_" + Date.now();
    localStorage.setItem('sessionId', sessionId);
  }

  const langSelect = document.getElementById("langSelect");
  if (langSelect) {
    for (const [code, name] of Object.entries(LANGS)) {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = name;
      if (code === "en-IN") opt.selected = true;
      langSelect.appendChild(opt);
    }
    langSelect.addEventListener("change", () => {
      selectedLang = langSelect.value;
      const el1 = document.getElementById("translateTarget");
      const el2 = document.getElementById("translitTarget");
      if (el1) el1.value = selectedLang;
      if (el2) el2.value = selectedLang;
    });
  }

  document.getElementById("chatInput").addEventListener("keydown", e => {
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth <= 700;
    if (e.key === "Enter" && !e.shiftKey && !isMobile) {
      e.preventDefault();
      sendChat();
    }
    // 📱 Mobile pe Enter dabane se sirf newline aayega, message send nahi hoga
  });

  document.addEventListener("click", e => {
    const menu = document.getElementById("plusMenu");
    if (menu && !e.target.closest(".plus-wrapper")) {
      menu.style.display = "none";
    }
  });

  loadLimitStatus();
  showWelcomeMessage();

  if (currentMode === "image") {
    const sidebar = document.getElementById("sidebar");
    if (sidebar) sidebar.style.display = "none";
  }

  // Guru Input Enter key
  const guruInput = document.getElementById('guruInput');
  if (guruInput) {
    guruInput.addEventListener('keypress', (e) => {
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth <= 700;
      if (e.key === 'Enter' && !e.shiftKey && !isMobile) {
        e.preventDefault();
        sendGuruWithVideo();
      }
    });
  }

  // Ideal Avatar Input Enter key
  const avatarInput = document.getElementById('avatarInput');
  if (avatarInput) {
    avatarInput.addEventListener('keypress', (e) => {
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth <= 700;
      if (e.key === 'Enter' && !e.shiftKey && !isMobile) {
        e.preventDefault();
        sendAvatarWithVideo();
      }
    });
  }

  // AUTO-RESIZE TEXTAREA
  const chatInput = document.getElementById("chatInput");
  if (chatInput) {
    chatInput.addEventListener("input", function() {
      this.style.height = "auto";
      this.style.height = Math.min(this.scrollHeight, 150) + "px";
    });
  }
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (!sidebar) return;
  // Always clear leftover inline display so class can control visibility
  sidebar.style.display = "";
  if (window.innerWidth <= 700) {
    sidebar.classList.toggle('open');
    if (overlay) overlay.classList.toggle('open');
  } else {
    sidebar.classList.toggle('hidden-sidebar');
  }
}

function openSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (!sidebar) return;
  sidebar.style.display = "";
  if (window.innerWidth <= 700) {
    sidebar.classList.add('open');
    if (overlay) overlay.classList.add('open');
  } else {
    sidebar.classList.remove('hidden-sidebar');
  }
}

function closeSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (!sidebar) return;
  if (window.innerWidth <= 700) {
    sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
  } else {
    // On desktop, closeSidebar from mobile overlay shouldn't force-hide
    // Only hide if user is on mobile
  }
}

async function loadLimitStatus() {
  try {
    console.log("🔍 Fetching limit for user:", currentUser);
    
    const res = await fetch(`${API}/check-limit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    
    const data = await res.json();
    console.log("✅ LoadLimit Data:", data);
    
    // ✅ Force update variables
    totalMessages = data.total_messages || 0;
    isPremium = data.is_premium || false;
    
    // Hide upgrade button if user is premium
const upgradeBtn = document.querySelector('.upgrade-btn');
if (upgradeBtn && isPremium) {
    upgradeBtn.style.display = 'none';
}
    // ✅ DIRECT DOM UPDATE (No function call)
    const bar = document.getElementById("limitBar");
    if (!bar) {
      console.error("❌ limitBar not found!");
      return;
    }
    
    // ✅ Clear and set
    bar.innerHTML = "";
    bar.style.cssText = `
      display: block !important;
      visibility: visible !important;
      min-height: 44px !important;
      padding: 8px 14px !important;
      margin: 4px 0 !important;
      border-radius: 10px !important;
      background: #ffffff !important;
      border: 1px solid #dce6f8 !important;
      box-shadow: 0 1px 4px rgba(0,0,0,0.04) !important;
      font-family: 'Inter', sans-serif !important;
    `;
    
    if (isPremium) {
      bar.innerHTML = `<span style="color: #1a1a1a; font-weight: 700; font-size: 0.9rem;">💎 Premium Account</span>`;
      return;
    }
    
    const remaining = Math.max(0, FREE_LIMIT - totalMessages);
    const pct = Math.min(100, (totalMessages / FREE_LIMIT) * 100);
    const color = "#1a1a1a";
    
    bar.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.7rem; color:#7a8499; margin-bottom:4px;">
        <span style="color:#555;"> ${remaining} messages remaining</span>
        <span style="font-weight:600; color:#1a1a1a;">${totalMessages}/${FREE_LIMIT}</span>
      </div>
      <div style="background:#1e2535; border-radius:4px; height:4px; overflow:hidden;">
        <div style="width:${pct}%; height:100%; background:${color}; border-radius:4px; transition:width 0.5s ease;"></div>
      </div>
    `;
    
  } catch (e) {
    console.error("❌ Failed to load limit status:", e);
  }
}

function updateLimitBar(total, premium) {
  const bar = document.getElementById("limitBar");
  if (!bar) {
    console.error("❌ limitBar element not found!");
    return;
  }

  if (premium) {
    bar.innerHTML = `<span style="color:#1a1a1a; font-weight:700; font-size:0.9rem;">💎 Premium Account</span>`;
    return;
  }

  const remaining = Math.max(0, FREE_LIMIT - total);
  bar.innerHTML = `<span>${remaining} messages remaining</span>`;
}

function showLimitReached() {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  div.innerHTML = `
    <div>
      <div class="msg-bubble" style="border:1px solid #e05c5c;background:#1a0f0f;">
        <p style="color:#e05c5c;font-size:1rem;margin-bottom:8px">🚫 Free limit reached!</p>
        <p style="font-size:0.85rem;color:#e8eaf0">You have used all <b>${FREE_LIMIT} free messages</b>.</p>
        <button onclick="showPayment()" style="margin-top:12px;background:linear-gradient(90deg,#4f8ef7,#3dd68c);border:none;color:#fff;padding:10px 20px;border-radius:8px;cursor:pointer;font-size:0.85rem;font-weight:bold">
           Buy Premium for Unlimited Chat
        </button>
      </div>
    </div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
  document.getElementById("chatInput").disabled = true;
  document.getElementById("chatInput").placeholder = "🚫 Limit reached!";
  document.getElementById("sendBtn").disabled = true;
}

async function showPayment() {
  // Button disable logic ab openUpgradeModal mein handle ho rahi hai
  try {
    const res = await fetch(`${API}/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    const order = await res.json();
    if (order.error) {
      addBotMessage("Payment could not be started: " + order.error);
      return;
    }
    const options = {
      key: order.key,
      amount: order.amount,
      currency: "INR",
      name: "BHARTNIX AI",
      description: "Premium Plan — Unlimited Chat",
      order_id: order.order_id,
      handler: async function (response) {
        const verifyRes = await fetch(`${API}/verify-payment`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: currentUser,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          })
        });
        const verifyData = await verifyRes.json();
        if (verifyData.success) {
          isPremium = true;
          totalMessages = 0;
          updateLimitBar(0, true);
          document.getElementById("chatInput").disabled = false;
          document.getElementById("chatInput").placeholder = "Type here...";
          document.getElementById("sendBtn").disabled = false;
          addBotMessage("✅ **Premium Activated!** Enjoy unlimited chat.");
        } else {
          addBotMessage("❌ Payment not verified! Please contact support: 7549878837");
        }
      },
      prefill: { name: currentUser, email: localStorage.getItem('email') || "" },
      theme: { color: "#4f8ef7" }
    };
    const rzp = new Razorpay(options);
    rzp.open();
  } catch (e) {
    addBotMessage("Payment error: " + e.message);
  }
}

function speakText(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const cleanText = text.replace(/BHARTNIX AI/gi, 'Bhartnix A I').replace(/BHARTNIX/gi, 'Bhartnix').replace(/\*\*/g, '').replace(/\*/g, '').replace(/#{1,6}\s/g, '').trim();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  utterance.rate = isMobile ? 0.85 : 1.2;
  utterance.pitch = isMobile ? 0.95 : 1.1;
  utterance.lang = selectedLang || 'en-IN';

  function setVoiceAndSpeak() {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) { setTimeout(setVoiceAndSpeak, 100); return; }
    let chosenVoice;
    if (selectedLang === 'hi-IN') {
      chosenVoice = voices.find(v => v.name === 'Microsoft Kalpana - Hindi (India)');
    } else {
      chosenVoice = voices.find(v => v.name === 'Google UK English Female') || voices.find(v => v.lang === 'en-IN' || v.lang === 'en-GB' || v.lang === 'en-US');
    }
    if (!chosenVoice) chosenVoice = voices.find(v => v.name.includes('Zira') || v.name.includes('Female'));
    if (chosenVoice) utterance.voice = chosenVoice;
    window.speechSynthesis.speak(utterance);
  }
  setTimeout(setVoiceAndSpeak, 50);
}

function togglePlusMenu() {
  const menu = document.getElementById("plusMenu");
  menu.style.display = menu.style.display === "block" ? "none" : "block";
}

function triggerFileUpload() {
  document.getElementById("plusMenu").style.display = "none";
  document.getElementById("fileInput").click();
}

function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const isImage = file.type.startsWith("image/");
  const isPDF = file.type === "application/pdf";
  const reader = new FileReader();
  reader.onload = (e) => {
    const data = e.target.result;
    if (isImage) {
      attachedFile = { type: 'image', name: file.name, data, dataType: file.type };
    } else if (isPDF) {
      attachedFile = { type: 'pdf', name: file.name, data, dataType: file.type };
    } else {
      attachedFile = { type: 'file', name: file.name, data, dataType: file.type };
    }
    // 🔥 FIX: pehle poora #attachPreview DOM se remove ho jata tha,
    // isliye showAttachPreview() ko wahi element dobara nahi milta tha
    // aur preview kabhi dikhta hi nahi tha. Ab hum sirf innerHTML update karte hain.
    showAttachPreview();
  };
  if (isImage || isPDF) reader.readAsDataURL(file);
  else reader.readAsText(file);
  event.target.value = "";
}

function showAttachPreview() {
  const preview = document.getElementById("attachPreview");
  if (!preview) return;
  preview.innerHTML = attachedFile.type === 'image'
    ? `<img src="${attachedFile.data}" style="height:26px;width:26px;border-radius:5px;object-fit:cover;"><span>Image attached</span><button onclick="window.removeAttach()">✕</button>`
    : `<span>📄 ${escapeHtml(attachedFile.name)}</span><button onclick="window.removeAttach()">✕</button>`;
  preview.style.display = "flex";
  document.getElementById("chatInput").placeholder = "Ask about the attached file...";
}

function removeAttach() {
  attachedFile = null;
  const preview = document.getElementById("attachPreview");
  if (preview) { preview.style.display = "none"; preview.innerHTML = ""; }
  document.getElementById("chatInput").placeholder = "Type here...";
}
window.removeAttach = removeAttach;

function switchMode(mode) {
  currentMode = mode;
  document.querySelectorAll(".tool-btn").forEach(btn => btn.classList.remove("active"));
  const activeBtn = document.getElementById(`btn-${mode}`);
  if (activeBtn) activeBtn.classList.add("active");

  // Sab panels ko hide karo
  const allPanels = ["panel-chat", "panel-translate", "panel-transliterate", "panel-image", "panel-video", "panel-guru"];
  allPanels.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.style.display = "none";
      el.classList.add("hidden");
    }
  });

  // Sirf selected panel ko show karo
  if (mode === "chat") {
    const chatPanel = document.getElementById("panel-chat");
    if (chatPanel) {
      chatPanel.style.display = "flex";
      chatPanel.classList.remove("hidden");
    }
  } else {
    const target = document.getElementById(`panel-${mode}`);
    if (target) {
      target.style.display = "flex";
      target.classList.remove("hidden");
    }
  }

  // Sidebar: never force-hide with inline style (breaks toggle).
  // User controls sidebar via the hamburger button only.
  const sidebar = document.getElementById("sidebar");
  const mainContainer = document.querySelector(".main");

  if (sidebar) {
    // Clear any leftover inline display from old image-mode logic
    sidebar.style.display = "";
  }
  if (mainContainer) mainContainer.style.gap = "";

  if (mode === "guru") {
    const guruInput = document.getElementById("guruInput");
    if (guruInput) setTimeout(() => guruInput.focus(), 100);
  }
}

async function generateImageAndShow(prompt) {
  const typing = addTyping();
  try {
    const res = await fetch(`${API}/generate-image`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, username: currentUser }) });
    const data = await res.json();
    typing.remove();
    if (data.error) { addBotMessage("❌ " + data.error); return; }
    const messagesDiv = document.getElementById("messages");
    const div = document.createElement("div");
    div.className = "message bot";
    const imgSrc = data.image ? `data:image/jpeg;base64,${data.image}` : data.image_url || null;
    if (imgSrc) {
      div.innerHTML = `<div><div class="msg-bubble"><p style="margin-bottom:8px">🎨 <b>${escapeHtml(prompt)}</b></p><img src="${imgSrc}" style="max-width:300px;max-height:300px;border-radius:12px;display:block;cursor:pointer;" onclick="window.open(this.src, '_blank')" onerror="this.style.display='none'"></div></div>`;
      messagesDiv.appendChild(div);
      scrollDown();
    } else { addBotMessage("Image could not be generated. Please try again."); }
  } catch (e) { typing.remove(); addBotMessage("Image server error: " + e.message); console.error(e); }
}

// Detect Bhojpuri language
function detectBhojpuri(text) {
    const bhojpuriWords = ['बा', 'ह', 'कइसे', 'तोहार', 'हमर', 'नइखे', 'जाइब', 'प्रणाम', 'का', 'रहल', 'बा?', 'हई', 'सकी', 'हईं', 'का हाल'];
    let score = 0;
    for (let word of bhojpuriWords) {
        if (text.includes(word)) score++;
    }
    return score >= 2;
}

async function sendChat() {
  const input = document.getElementById("chatInput");
  const originalMessage = input.value; // .trim() hatao — new lines preserve karne ke liye
  hideWelcomeMessage();

  if (attachedFile) {
    const typing = addTyping();
    const sendBtn = document.getElementById("sendBtn");
    sendBtn.disabled = true;
    try {
      const res = await fetch(`/analyze_file`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          file_data: attachedFile.data,
          filename: attachedFile.name,
          message: originalMessage || "Analyze this file",
          username: currentUser,
          file_type: attachedFile.type
        })
      });
      const data = await res.json();
      typing.remove();
      sendBtn.disabled = false;
      if (data.error === "LIMIT_REACHED") { showLimitReached(); removeAttach(); return; }
      if (data.reply) {
        const fileLabel = attachedFile.type === 'image'
          ? `🖼️ Image${originalMessage ? '\n\n' + originalMessage : ''}`
          : `📄 ${attachedFile.name}${originalMessage ? '\n\n' + originalMessage : ''}`;
        addUserMessage(fileLabel);
        addBotMessage(data.reply);
        await saveChat(`[File: ${attachedFile.name}] ${originalMessage || "File analysis"}`, data.reply);
        await loadLimitStatus();
      } else { addBotMessage("File could not be analyzed. Please try again."); }
      removeAttach();
      input.value = "";
      input.style.height = "auto";
      return;
    } catch (err) { typing.remove(); sendBtn.disabled = false; addBotMessage("File analysis server error: " + err.message); console.error(err); input.value = ""; input.style.height = "auto"; removeAttach(); return; }
  }

  // 🔥 FIX: Trim only, preserve new lines
  if (!originalMessage.trim()) return;
  
  // Sirf extra spaces collapse karo, new lines ko preserve karo
  let fixedMessage = originalMessage.replace(/\n+/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
  
  // Reset input
  input.value = "";
  input.style.height = "auto";
  
  // Always show cleaned single-line message (no accidental newlines)
  addUserMessage(fixedMessage);

  // Detect Bhojpuri language
  const isBhojpuri = detectBhojpuri(fixedMessage);

  let searchMsgId = null;
  if (needsWebSearch(originalMessage) && !isBhojpuri) { 
    searchMsgId = addBotMessageWithId("🔍 Searching the web for latest information..."); 
  }

  const typing = addTyping();
  const langInstruction = `IMPORTANT: Detect the language of the user's message below and reply in THAT SAME language — this applies to Hindi, Bhojpuri, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Urdu, Assamese, or any other Indian language, not just Hindi. If the message is written in a native script (Devanagari, Tamil, Telugu, Gujarati, etc.) or a clear romanized sentence in that language, reply in that same language and script. Default reply language is ENGLISH only when the message is in English, or is a short phrase, single word, name, or ambiguous term written in plain English letters (e.g. "hack4bihar", "chat gpt"). Do not mix languages.\n\nUser message: `;

  try {
    let res;
    if (isBhojpuri) {
      // Use Sarvam 105B for Bhojpuri
      res = await fetch(`/api/sarvam/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: langInstruction + fixedMessage,
          history: chatHistory,
          username: currentUser,
          session_id: sessionId
        })
      });
    } else {
      // Use existing Groq endpoint for other languages
      res = await fetch(`${API}/gemini/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          message: langInstruction + fixedMessage, 
          history: chatHistory, 
          username: currentUser,
          session_id: sessionId
        })
      });
    }
    
    const data = await res.json();
    if (searchMsgId) removeMessageById(searchMsgId);
    typing.remove();
    if (data.error === "LIMIT_REACHED") { showLimitReached(); return; }
    if (!data.reply) { addBotMessage("No response received. Please try again."); return; }
    addBotMessage(data.reply);
    chatHistory.push({ role: "user", content: fixedMessage });
    chatHistory.push({ role: "assistant", content: data.reply });
    if (chatHistory.length > 40) chatHistory = chatHistory.slice(-40);
    await saveChat(fixedMessage, data.reply);
    await loadLimitStatus();
  } catch (err) { 
    if (searchMsgId) removeMessageById(searchMsgId); 
    typing.remove(); 
    addBotMessage("Could not connect to the server. Please check your connection."); 
    console.error(err); 
    // After await saveChat(fixedMessage, data.reply);
    await loadLimitStatus();  // 🔥 Yeh already hai, but ensure it's called
    // 🔥 EXTRA: Force update after 500ms
    setTimeout(() => {
    loadLimitStatus();
    }, 500);
  }
}

async function saveChat(message, response) {
  try {
    console.log("🔍 Saving chat:", { username: currentUser, session_id: sessionId, message: message.substring(0, 20) });
    const res = await fetch(`${API}/save-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: currentUser,
        session_id: sessionId,
        message: message,
        response: response
      })
    });
    const data = await res.json();
    console.log("✅ Save chat response:", data);
  } catch (e) {
    console.error("❌ Failed to save chat:", e);
  }
}

function addUserMessage(text) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message user";
  div.innerHTML = `
    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
      <div class="msg-bubble">${escapeHtml(text)}</div>
      <button onclick="copyText(this, '${escapeHtml(text).replace(/'/g, "\\'")}')" style="background:transparent; border:none; cursor:pointer; display:flex; align-items:center; gap:4px; opacity:0.6; padding:0; font-size:0.7rem; color:#64748b; transition:0.2s;" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.6'">
        <img src="${COPY_ICON}" style="width:14px; height:14px; object-fit:contain;"> Copy
      </button>
    </div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
}

function escapeHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

function formatText(text) {
  // 🔥 FIX: pehle poora text escape ho jata tha, fir code block ke andar wala
  // content DOBARA escape hota tha (double-escaping) — isliye "<" jaisi cheezein
  // "&amp;lt;" ban jati thi aur browser me literal "&lt;" text dikhta tha.
  // Ab hum pehle raw code blocks nikaal ke placeholder rakhte hain,
  // baaki text ko escape karte hain, aur aakhir me code blocks wapas jod dete hain.
  const codeBlocks = [];
  const codeBlockRegex = /```(\w*)\n([\s\S]*?)```/g;

  let withPlaceholders = text.replace(codeBlockRegex, function(match, lang, code) {
    let cleanCode = code.trim();
    let language = (lang || 'plaintext').toLowerCase();
    let runBtn = '';
    if (language === 'html' || language === 'htm') {
      runBtn = `<button class="run-code-btn" onclick="runHtmlCode(this)">▶ Run</button>`;
    }
    const html = `<div class="code-block-wrapper"><div class="code-header"><span class="code-lang">${language.toUpperCase()}</span><div class="code-header-actions"><button class="copy-code-btn" onclick="copyCode(this)">Copy</button>${runBtn}</div></div><pre><code class="language-${language}">${escapeHtml(cleanCode)}</code></pre></div>`;
    codeBlocks.push(html);
    return `\u0000CODEBLOCK${codeBlocks.length - 1}\u0000`;
  });

  let formatted = escapeHtml(withPlaceholders);
  formatted = formatted.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  formatted = formatted.replace(/\n\n/g, '<br><br>');
  formatted = formatted.replace(/\n/g, '<br>');
  formatted = formatted.replace(/\u0000CODEBLOCK(\d+)\u0000/g, function(match, i) {
    return codeBlocks[Number(i)];
  });
  return formatted;
}

function copyCode(btn) {
  const wrapper = btn.closest('.code-block-wrapper');
  const codeBlock = wrapper.querySelector('pre code');
  const text = codeBlock.innerText;
  navigator.clipboard.writeText(text).then(() => { const originalText = btn.innerHTML; btn.innerHTML = '✅ Copied!'; setTimeout(() => { btn.innerHTML = originalText; }, 2000); }).catch(() => { btn.innerHTML = '❌ Failed'; setTimeout(() => { btn.innerHTML = '📋 Copy'; }, 2000); });
}

function addBotMessage(text) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  div.innerHTML = `
    <div style="display:flex; flex-direction:column; align-items:flex-start; gap:4px;">
      <div class="msg-bubble">${formatText(text)}</div>
      <button onclick="copyText(this, '${escapeHtml(text).replace(/'/g, "\\'").replace(/\n/g, "\\n")}')" style="background:transparent; border:none; cursor:pointer; display:flex; align-items:center; gap:4px; opacity:0.6; padding:0; font-size:0.7rem; color:#64748b; transition:0.2s;" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.6'">
        <img src="${COPY_ICON}" style="width:14px; height:14px; object-fit:contain;"> Copy
      </button>
    </div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
  if (lastInputWasMic) { lastInputWasMic = false; speakText(text); }
}

function addTyping() {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  div.innerHTML = `<div class="typing-indicator"><span></span><span></span><span></span></div>`;
  messagesDiv.appendChild(div);
  scrollDown();
  return div;
}

function scrollDown() { const messagesDiv = document.getElementById("messages"); messagesDiv.scrollTop = messagesDiv.scrollHeight; }

function logout() { localStorage.removeItem('user'); localStorage.removeItem('email'); window.location.href = '/login'; }

function newChat() {
  chatHistory = [];
  sessionId = "session_" + Date.now();
  localStorage.setItem('sessionId', sessionId);  // 🔥 ADD THIS
  document.getElementById("messages").innerHTML = "";
  attachedFile = null;
  lastInputWasMic = false;
  window.speechSynthesis.cancel();
  // 🔥 FIX: preview ko DOM se remove nahi karna — sirf hide + clear karna,
  // warna is element ke gayab hone ke baad future attachments kabhi show nahi honge
  const preview = document.getElementById("attachPreview");
  if (preview) { preview.style.display = "none"; preview.innerHTML = ""; }
  const chatInput = document.getElementById("chatInput");
  chatInput.disabled = false;
  chatInput.placeholder = "Type here...";
  document.getElementById("sendBtn").disabled = false;
  showWelcomeMessage();
  switchMode("chat");
}

async function showHistory() {
  try {
    console.log("📜 Fetching history for:", currentUser);
    const res = await fetch(`${API}/history/${currentUser}`);
    const data = await res.json();
    console.log("✅ History Response:", data);
    
    const modal = document.getElementById('historyModal');
    const content = document.getElementById('historyContent');
    
    if (!data.history || data.history.length === 0) {
      content.innerHTML = '<p style="color:#7a8499;text-align:center;padding:20px;">📭 No history found.</p>';
      modal.style.display = 'flex';
      return;
    }
    
    let html = '';
    // Show latest first
    const sessions = data.history.reverse();
    window._historyData = sessions;  // ✅ FIX: loadSession ke liye zaroori
    sessions.forEach((session, index) => {
      const firstMsg = session.messages[0]?.message || 'No messages';
      const count = session.messages.length;
      const preview = firstMsg.substring(0, 60);
      const ellipsis = firstMsg.length > 60 ? '...' : '';
      html += `
        <div onclick="loadSession(${index})" 
             style="margin-bottom:12px;padding:14px;background:#1e2535;border:1px solid #2a3347;border-radius:10px;cursor:pointer;transition:0.2s;"
             onmouseover="this.style.borderColor='#4f8ef7'" 
             onmouseout="this.style.borderColor='#2a3347'">
          <p style="color:#4f8ef7;font-size:0.8rem;"><b>💬 ${count} messages</b></p>
          <p style="margin-top:4px;font-size:0.75rem;color:#e8eaf0;"><b>👤</b> ${preview}${ellipsis}</p>
          <small style="color:#7a8499;font-size:0.65rem;">${session.started_at || 'Unknown date'}</small>
        </div>
      `;
    });
    
    content.innerHTML = html;
    modal.style.display = 'flex';
    
  } catch (e) {
    console.error("❌ History error:", e);
    alert('History could not be loaded.');
  }
}

function loadSession(index) {
  const session = window._historyData[index];
  document.getElementById('historyModal').style.display = 'none';
  document.getElementById("messages").innerHTML = "";
  chatHistory = [];
  session.messages.forEach(m => { addUserMessage(m.message); addBotMessage(m.response); chatHistory.push({ role: "user", content: m.message }); chatHistory.push({ role: "assistant", content: m.response }); });
  hideWelcomeMessage();
  switchMode("chat");
}

async function deleteAllHistory() {
  if (!confirm(" All history will be permanently deleted. Are you sure?")) return;
  try {
    const res = await fetch(`${API}/delete-history`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: currentUser }) });
    const data = await res.json();
    if (data.success) { alert("✅ All history deleted successfully!"); document.getElementById('historyModal').style.display = 'none'; newChat(); }
    else { alert("❌ Delete failed: " + (data.message || "Unknown error")); }
  } catch (e) { alert("❌ Error: " + e.message); }
}

function saveGeneratedImage() {
  if (!currentGeneratedImage) { alert("No image to save! Please generate an image first."); return; }
  if (currentGeneratedImage.startsWith('data:') || currentGeneratedImage.includes('base64')) { const link = document.createElement('a'); link.href = currentGeneratedImage; link.download = `bhartnix_ai_${Date.now()}.png`; link.click(); }
  else if (currentGeneratedImage.startsWith('http')) { fetch(currentGeneratedImage).then(res => res.blob()).then(blob => { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `bhartnix_ai_${Date.now()}.png`; link.click(); URL.revokeObjectURL(url); }).catch(() => alert("❌ Could not save image. Right-click the image to save it.")); }
  else { alert("❌ Cannot save this image format."); }
}

async function runTranslate() {
  const input = document.getElementById("translateInput").value.trim();
  const source = document.getElementById("translateSource").value;
  const target = document.getElementById("translateTarget").value;
  const resultBox = document.getElementById("translateResult");
  if (!input) return;
  resultBox.textContent = "Translating...";
  try {
    const res = await fetch(`${API}/sarvam/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input, source, target })
    });
    const data = await res.json();
    let result = data.translated_text || data.translation || data.output || data.text;
    if (!result && data.error) {
      result = typeof data.error === "object"
        ? (data.error.message || data.error.code || JSON.stringify(data.error))
        : data.error;
    }
    resultBox.textContent = result || "No result";
    resultBox.className = "result-box hindi";
  } catch (e) {
    resultBox.textContent = "Error: " + e.message;
  }
}

async function runTransliterate() {
  const input = document.getElementById("translitInput").value.trim();
  const source = document.getElementById("translitSource").value;
  const target = document.getElementById("translitTarget").value;
  const resultBox = document.getElementById("translitResult");
  if (!input) return;
  resultBox.textContent = "Processing...";
  try {
    const res = await fetch(`${API}/sarvam/transliterate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input, source, target })
    });
    const data = await res.json();
    let result = data.transliterated_text || data.transliteration || data.output || data.text;
    if (!result && data.error) {
      result = typeof data.error === "object"
        ? (data.error.message || data.error.code || JSON.stringify(data.error))
        : data.error;
    }
    resultBox.textContent = result || "No result";
    resultBox.className = "result-box hindi";
  } catch (e) {
    resultBox.textContent = "Error: " + e.message;
  }
}

let isRecording = false;
let recognition = null;

function toggleMic() { if (isRecording) stopMic(); else startMic(); }

function startMic() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) { alert("Your browser does not support voice input. Please use Chrome."); return; }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.lang = selectedLang || 'en-IN';
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.onstart = () => { isRecording = true; document.getElementById("micBtn").classList.add("recording"); document.getElementById("micBtn").textContent = "⏹️"; };
  recognition.onresult = (event) => { const transcript = event.results[0][0].transcript; document.getElementById("chatInput").value = transcript; stopMic(); lastInputWasMic = true; sendChat(); };
  recognition.onerror = (event) => { if (event.error === "no-speech") return; stopMic(); addBotMessage("Microphone error: " + event.error); };
  recognition.onend = () => { stopMic(); };
  recognition.start();
}

function stopMic() { isRecording = false; const btn = document.getElementById("micBtn"); if (btn) { btn.classList.remove("recording"); btn.textContent = "🎙️"; } if (recognition) { recognition.stop(); recognition = null; } }

let isTranslateRecording = false;
let translateRecognition = null;
function toggleTranslateMic() { if (isTranslateRecording) stopTranslateMic(); else startTranslateMic(); }
function startTranslateMic() { if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) { alert("Your browser does not support voice input. Please use Chrome."); return; } const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition; translateRecognition = new SpeechRecognition(); translateRecognition.lang = document.getElementById("translateSource").value || 'en-IN'; translateRecognition.continuous = false; translateRecognition.interimResults = false; translateRecognition.onstart = () => { isTranslateRecording = true; const btn = document.getElementById("micBtnTranslate"); if (btn) { btn.style.background = "#e05c5c"; btn.style.color = "white"; btn.textContent = "⏹️"; } }; translateRecognition.onresult = (event) => { document.getElementById("translateInput").value = event.results[0][0].transcript; stopTranslateMic(); setTimeout(() => runTranslate(), 100); }; translateRecognition.onerror = (event) => { console.error("Translate mic error:", event.error); stopTranslateMic(); }; translateRecognition.onend = () => { stopTranslateMic(); }; translateRecognition.start(); }
function stopTranslateMic() { isTranslateRecording = false; const btn = document.getElementById("micBtnTranslate"); if (btn) { btn.style.background = ""; btn.style.color = ""; btn.textContent = "🎙️"; } if (translateRecognition) { translateRecognition.stop(); translateRecognition = null; } }

let isTransliterateRecording = false;
let transliterateRecognition = null;
function toggleTransliterateMic() { if (isTransliterateRecording) stopTransliterateMic(); else startTransliterateMic(); }
function startTransliterateMic() { if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) { alert("Your browser does not support voice input. Please use Chrome."); return; } const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition; transliterateRecognition = new SpeechRecognition(); transliterateRecognition.lang = document.getElementById("translitSource").value || 'en-IN'; transliterateRecognition.continuous = false; transliterateRecognition.interimResults = false; transliterateRecognition.onstart = () => { isTransliterateRecording = true; const btn = document.getElementById("micBtnTransliterate"); if (btn) { btn.style.background = "#e05c5c"; btn.style.color = "white"; btn.textContent = "⏹️"; } }; transliterateRecognition.onresult = (event) => { document.getElementById("translitInput").value = event.results[0][0].transcript; stopTransliterateMic(); setTimeout(() => runTransliterate(), 100); }; transliterateRecognition.onerror = (event) => { console.error("Transliterate mic error:", event.error); stopTransliterateMic(); }; transliterateRecognition.onend = () => { stopTransliterateMic(); }; transliterateRecognition.start(); }
function stopTransliterateMic() { isTransliterateRecording = false; const btn = document.getElementById("micBtnTransliterate"); if (btn) { btn.style.background = ""; btn.style.color = ""; btn.textContent = "🎙️"; } if (transliterateRecognition) { transliterateRecognition.stop(); transliterateRecognition = null; } }

async function runImageGen() {
  const input = document.getElementById("imageInput");
  const prompt = input.value.trim();
  const saveBtn = document.getElementById("saveImageBtn");
  if (saveBtn) saveBtn.style.display = "none";
  currentGeneratedImage = null;
  const resultBox = document.getElementById("imageResult");
  if (!prompt) { resultBox.innerHTML = "⚠️ Please enter a prompt first!"; resultBox.style.color = "#e05c5c"; setTimeout(() => { resultBox.innerHTML = "🖼️ Your image will appear here"; resultBox.style.color = ""; }, 2000); return; }
  resultBox.innerHTML = `<div style="text-align:center"><div class="typing-indicator" style="margin:0 auto"><span></span><span></span><span></span></div><p style="margin-top:8px;font-size:0.75rem;color:#7a8499">Generating image...</p></div>`;
  try {
    const res = await fetch(`${API}/generate-image`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, username: currentUser }) });
    const data = await res.json();
    if (data.error) { resultBox.innerHTML = `❌ ${data.error}`; return; }
    const imgSrc = data.image ? `data:image/jpeg;base64,${data.image}` : data.image_url || null;
    if (imgSrc) {
      currentGeneratedImage = imgSrc;
      resultBox.innerHTML = `<div style="text-align:center"><p style="margin-bottom:8px;font-size:0.8rem;color:#4f8ef7"><b>${escapeHtml(prompt)}</b></p><img src="${imgSrc}" style="max-width:100%;max-height:300px;border-radius:12px;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.2)" onclick="window.open(this.src, '_blank')" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><p style="display:none;color:#e05c5c;margin-top:8px">❌ Image failed to load. <a href="${imgSrc}" target="_blank" style="color:#4f8ef7">Click here</a></p><p style="margin-top:6px;font-size:0.65rem;color:#7a8499">✨ Click image to enlarge</p></div>`;
      if (saveBtn) saveBtn.style.display = "flex";
    } else { resultBox.innerHTML = "❌ Image could not be generated. Please try again."; }
    input.value = "";
  } catch (e) { resultBox.innerHTML = `❌ Server error: ${e.message}`; console.error(e); }
}

// ==================== GURU MODE (Teacher) ====================
let guruHistory = [];
let guruMicRecognition = null;
let guruMicActive = false;
let guruVideoPlaying = false;

async function sendGuruWithVideo() {
  const input = document.getElementById('guruInput');
  const question = input.value.trim();
  if (!question) return;
  input.value = '';
  showGuruVideoMode(true);
  const statusSpan = document.getElementById('guruStatusText');
  if (statusSpan) statusSpan.innerText = 'Guru is speaking...';
  try {
    const res = await fetch(`${API}/gemini/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: question,
        system_prompt: `You are a wise, inspiring teacher. Respond short, warm, motivating (2-3 sentences). Start with "My dear student,". Reply in simple English or Hinglish.`,
        history: guruHistory,
        username: currentUser
      })
    });
    const data = await res.json();
    const reply = data.reply || "My dear student, please try again.";
    guruHistory.push({ role: "user", content: question });
    guruHistory.push({ role: "assistant", content: reply });
    if (guruHistory.length > 20) guruHistory = guruHistory.slice(-20);
    speakGuruVideo(reply);
  } catch (e) {
    console.error(e);
    speakGuruVideo("My dear student, there's a connection issue. Please try again.");
  }
}

// ==================== RELIABLE IDOL VOICE (always "shubh", retries instead of switching voice) ====================
async function speakWithShubhVoice(text, onEnded) {
  const MAX_RETRIES = 2;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(`${API}/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language: "hi-IN", speaker: "shubh" })
      });
      const data = await res.json();
      if (data.audio) {
        const audio = new Audio("data:audio/wav;base64," + data.audio);
        audio.onended = onEnded;
        audio.onerror = onEnded;
        audio.play();
        return; // success — stop retrying
      }
      throw new Error(data.error || "No audio in response");
    } catch (e) {
      console.error(`[shubh voice] attempt ${attempt + 1} failed:`, e);
      if (attempt < MAX_RETRIES) {
        await new Promise(r => setTimeout(r, 800)); // short pause before retry
      }
    }
  }
  // 🔥 All retries failed — do NOT fall back to a different browser voice
  // (that's what caused the "sometimes shubh, sometimes random voice" bug).
  // Better to stay silent than break voice consistency.
  console.error("[shubh voice] all retries failed — staying silent instead of switching voice");
  onEnded();
}

async function speakGuruVideo(text) {
    const statusSpan = document.getElementById('guruStatusText');
    if (statusSpan) statusSpan.innerText = 'Avatar is speaking...';
    await speakWithShubhVoice(text, () => {
      showGuruVideoMode(false);
      if (statusSpan) statusSpan.innerText = 'Ready to Inspire';
    });
}

function showGuruVideoMode(showVideo) {
  const staticImg = document.getElementById('teacherStatic');
  const video = document.getElementById('teacherVideo');
  const statusSpan = document.getElementById('guruStatusText');
  if (showVideo) {
    if (staticImg) staticImg.style.display = 'none';
    if (video) {
      video.style.display = 'block';
      video.playbackRate = 1.0;   // force normal speed
      video.currentTime = 0;
      // 🔥 FIX: loop using 'ended' + 'timeupdate' (some video files have
      // unreliable duration metadata which stops 'ended' from firing
      // reliably) PLUS a watchdog interval as a last-resort safety net in
      // case the video ever gets stuck paused without any event firing.
      const restart = () => {
        video.currentTime = 0;
        const p = video.play();
        if (p && p.catch) p.catch(() => {});
      };
      video.onended = restart;
      video.ontimeupdate = () => {
        if (video.duration && video.currentTime >= video.duration - 0.15) restart();
      };
      if (window._guruLoopWatchdog) clearInterval(window._guruLoopWatchdog);
      window._guruLoopWatchdog = setInterval(() => {
        if (video.style.display !== 'none' && video.paused) restart();
      }, 500);
      const playPromise = video.play();
      if (playPromise && playPromise.catch) playPromise.catch(() => {}); // avoid unhandled rejection if play gets interrupted
    }
    if (statusSpan) statusSpan.innerText = 'Avatar is speaking...';
  } else {
    if (video) {
      video.onended = null;
      video.ontimeupdate = null;   // stop auto-repeat once we intentionally hide it
      video.pause();
      video.currentTime = 0;
      video.style.display = 'none';
    }
    if (window._guruLoopWatchdog) { clearInterval(window._guruLoopWatchdog); window._guruLoopWatchdog = null; }
    if (staticImg) staticImg.style.display = 'block';
    if (statusSpan) statusSpan.innerText = '🟢 Ready to Inspire';
  }
}

function toggleGuruMic() {
  if (guruMicActive) {
    if (guruMicRecognition) guruMicRecognition.stop();
    guruMicActive = false;
    const btn = document.getElementById('guruMicBtn');
    if (btn) { btn.style.background = ''; btn.style.color = ''; }
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { alert('Voice not supported in this browser'); return; }
  guruMicRecognition = new SR();
  guruMicRecognition.lang = 'hi-IN';
  guruMicRecognition.continuous = false;
  guruMicRecognition.interimResults = false;
  guruMicRecognition.onstart = () => {
    guruMicActive = true;
    const btn = document.getElementById('guruMicBtn');
    if (btn) { btn.style.background = '#ef4444'; btn.style.color = 'white'; }
    const statusSpan = document.getElementById('guruStatusText');
    if (statusSpan) statusSpan.innerText = 'Listening...';
  };
  guruMicRecognition.onresult = (e) => {
    const text = e.results[0][0].transcript;
    document.getElementById('guruInput').value = text;
    if (guruMicRecognition) guruMicRecognition.stop();
    setTimeout(() => sendGuruWithVideo(), 100);
  };
  guruMicRecognition.onerror = () => {
    guruMicActive = false;
    const btn = document.getElementById('guruMicBtn');
    if (btn) { btn.style.background = ''; btn.style.color = ''; }
    const statusSpan = document.getElementById('guruStatusText');
    if (statusSpan) statusSpan.innerText = 'Ready to Inspire';
  };
  guruMicRecognition.start();
}

// ==================== IDEAL AVATAR MODE ====================
let AvatarHistory = [];
let AvatarMicRecognition = null;
let AvatarMicActive = false;
let AvatarVideoPlaying = false;

async function sendAvatarWithVideo() {
  const input = document.getElementById('avatarInput');
  const question = input.value.trim();
  if (!question) return;
  input.value = '';
  showVideoMode(true);
  const statusSpan = document.getElementById('avatarStatusText');
  if (statusSpan) statusSpan.innerText = 'Avatar is speaking...';
  try {
    const res = await fetch(`${API}/gemini/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: question,
        system_prompt: `You are a wise, inspiring teacher. Respond short, warm, motivating (2-3 sentences). Start with "My dear student,". Reply in simple English or Hinglish.`,
        history: AvatarHistory,
        username: currentUser
      })
    });
    const data = await res.json();
    const reply = data.reply || "My dear student, please try again.";
    AvatarHistory.push({ role: "user", content: question });
    AvatarHistory.push({ role: "assistant", content: reply });
    if (AvatarHistory.length > 20) AvatarHistory = AvatarHistory.slice(-20);
    speakWithVideo(reply);
  } catch (e) {
    console.error(e);
    speakWithVideo("My dear student, there's a connection issue. Please try again.");
  }
}

async function speakWithVideo(text) {
  const statusSpan = document.getElementById('avatarStatusText');
  if (statusSpan) statusSpan.innerText = 'Avatar is speaking...';
  await speakWithShubhVoice(text, () => {
    showVideoMode(false);
    if (statusSpan) statusSpan.innerText = 'Ready to Inspire';
  });
}

function showVideoMode(showVideo) {
  const staticImg = document.getElementById('teacherStatic');
  const video = document.getElementById('teacherVideo');
  const statusSpan = document.getElementById('avatarStatusText');
  if (showVideo) {
    if (staticImg) staticImg.style.display = 'none';
    if (video) {
      video.style.display = 'block';
      video.playbackRate = 1.0;   // force normal speed
      video.currentTime = 0;
      const restart = () => {
        video.currentTime = 0;
        const p = video.play();
        if (p && p.catch) p.catch(() => {});
      };
      video.onended = restart;
      video.ontimeupdate = () => {
        if (video.duration && video.currentTime >= video.duration - 0.15) restart();
      };
      if (window._avatarLoopWatchdog) clearInterval(window._avatarLoopWatchdog);
      window._avatarLoopWatchdog = setInterval(() => {
        if (video.style.display !== 'none' && video.paused) restart();
      }, 500);
      const playPromise = video.play();
      if (playPromise && playPromise.catch) playPromise.catch(() => {});
    }
    if (statusSpan) statusSpan.innerText = ' Avatar is speaking...';
  } else {
    if (video) {
      video.onended = null;
      video.ontimeupdate = null;
      video.pause();
      video.currentTime = 0;
      video.style.display = 'none';
    }
    if (window._avatarLoopWatchdog) { clearInterval(window._avatarLoopWatchdog); window._avatarLoopWatchdog = null; }
    if (staticImg) staticImg.style.display = 'block';
    if (statusSpan) statusSpan.innerText = '🟢 Ready to Inspire';
  }
}

function toggleAvatarMic() {
  if (AvatarMicActive) {
    AvatarMicRecognition?.stop();
    AvatarMicActive = false;
    const btn = document.getElementById('avatarMicBtn');
    if (btn) { btn.style.background = ''; btn.style.color = ''; }
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { alert('Voice not supported'); return; }
  AvatarMicRecognition = new SR();
  AvatarMicRecognition.lang = 'hi-IN';
  AvatarMicRecognition.continuous = false;
  AvatarMicRecognition.interimResults = false;
  AvatarMicRecognition.onstart = () => {
    AvatarMicActive = true;
    const btn = document.getElementById('avatarMicBtn');
    if (btn) { btn.style.background = '#ef4444'; btn.style.color = 'white'; }
    const statusSpan = document.getElementById('avatarStatusText');
    if (statusSpan) statusSpan.innerText = 'Listening...';
  };
  AvatarMicRecognition.onresult = (e) => {
    const text = e.results[0][0].transcript;
    document.getElementById('avatarInput').value = text;
    AvatarMicRecognition.stop();
    setTimeout(() => sendAvatarWithVideo(), 100);
  };
  AvatarMicRecognition.onerror = () => {
    AvatarMicActive = false;
    const btn = document.getElementById('avatarMicBtn');
    if (btn) { btn.style.background = ''; btn.style.color = ''; }
    const statusSpan = document.getElementById('avatarStatusText');
    if (statusSpan) statusSpan.innerText = 'Ready to Inspire';
  };
  AvatarMicRecognition.start();
}

// ==================== SIDEBAR UPGRADE BUTTON LOGIC (FIXED) ====================
async function openUpgradeModal() {
    // 1. Check if user is logged in
    if (!currentUser) {
        window.location.href = '/login';
        return;
    }

    // 🔥 FIX: Safe check for premium status (handles both string and object in localStorage)
    const storedUser = localStorage.getItem('user');
    let userIsPremium = false;
    if (storedUser && storedUser.startsWith('{')) {
        try {
            userIsPremium = JSON.parse(storedUser).is_premium;
        } catch (e) {
            console.log("JSON Parse error handled:", e);
        }
    }

    if (isPremium || userIsPremium) {
        alert("🎉 Aap pehle se hi Premium member hain! Unlimited chats enjoy karein.");
        return;
    }

    // 3. Hide the upgrade button temporarily (optional)
    const btn = document.querySelector('.upgrade-btn');
    if (btn) {
        btn.innerHTML = "⏳ Loading...";
        btn.disabled = true;
    }

    // 4. Trigger the existing payment logic
    // (Tumhare paas already showPayment() function hai, hum usi ko call kar rahe hain)
    await showPayment();

    // 5. Restore button if payment fails or user closes Razorpay
    if (btn) {
        setTimeout(() => {
            btn.innerHTML = "⚡ Upgrade to Premium";
            btn.disabled = false;
        }, 3000);
    }
}

// ==================== COPY BUTTON LOGIC ====================
function copyText(btn, text) {
  navigator.clipboard.writeText(text).then(() => {
    // Icon ko temporarily green tick banao
    const originalHTML = btn.innerHTML;
    btn.innerHTML = '<span style="color:#10b981; font-size:16px; font-weight:bold;">✔</span>';
    setTimeout(() => {
      btn.innerHTML = originalHTML;
    }, 2000);
  }).catch((err) => {
    console.error("Copy failed: ", err);
  });
}


function toggleUserDetails(e) {
  if (e) e.stopPropagation();
  const dd = document.getElementById("userDropdown");
  if (!dd) return;
  const isOpen = dd.classList.contains("open");
  // close others
  document.querySelectorAll(".user-dropdown.open").forEach(d => d.classList.remove("open"));
  if (!isOpen) {
    // refresh data
    const name = document.getElementById("userName")?.textContent || "User";
    const status = document.getElementById("userStatus")?.textContent || "Signed in";
    const nameEl = document.getElementById("ddUserName");
    const statusEl = document.getElementById("ddUserStatus");
    const msgEl = document.getElementById("ddMsgCount");
    if (nameEl) nameEl.textContent = name;
    if (statusEl) statusEl.textContent = status;
    if (msgEl) {
      if (typeof isPremium !== "undefined" && isPremium) {
        msgEl.textContent = "Premium (Unlimited)";
      } else if (typeof totalMessages !== "undefined") {
        msgEl.textContent = totalMessages + " / " + (typeof FREE_LIMIT !== "undefined" ? FREE_LIMIT : 100);
      } else {
        msgEl.textContent = "—";
      }
    }
    dd.classList.add("open");
  }
}
// close dropdown when clicking outside
document.addEventListener("click", function(e) {
  if (!e.target.closest(".user-row")) {
    document.querySelectorAll(".user-dropdown.open").forEach(d => d.classList.remove("open"));
  }
});


function runHtmlCode(btn) {
  const wrapper = btn.closest(".code-block-wrapper");
  const code = wrapper.querySelector("pre code").innerText;
  const blob = new Blob([code], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

window.onload = init;