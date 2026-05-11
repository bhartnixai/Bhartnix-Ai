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

const LANGS = {
    // Indian Languages
    "hi-IN": "Hindi",
    "mr-IN": "Marathi",
    "ta-IN": "Tamil",
    "gu-IN": "Gujarati",
    "kn-IN": "Kannada",
    "ml-IN": "Malayalam",
    "pa-IN": "Punjabi",
    "or-IN": "Odia",
    "en-IN": "English",
    "sa-IN": "Sanskrit",
    // International Languages
    "ur-IN": "آردو (Urdu)",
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

// ========== WELCOME MESSAGE ==========
function showWelcomeMessage() {
  const messagesDiv = document.getElementById("messages");
  if (!messagesDiv) return;
  const existing = document.getElementById("welcomeMsg");
  if (existing) existing.remove();
  const welcomeDiv = document.createElement("div");
  welcomeDiv.id = "welcomeMsg";
  welcomeDiv.className = "welcome-message";
  welcomeDiv.innerText = "How can I help you today?";
  messagesDiv.appendChild(welcomeDiv);
}

function hideWelcomeMessage() {
  const welcome = document.getElementById("welcomeMsg");
  if (welcome) welcome.remove();
}

// ========== FIX SPACING ==========
function fixSpacing(text) {
  let fixed = text.replace(/([A-Za-z])\s+(?=[A-Za-z])/g, '$1');
  fixed = fixed.replace(/([\u0900-\u097F])\s+(?=[\u0900-\u097F])/g, '$1');
  return fixed;
}

// ========== CHECK IF WEB SEARCH IS NEEDED ==========
function needsWebSearch(message) {
  const msg = message.toLowerCase();

  const noSearchKeywords = [
    'what month', 'current month', 'today date', 'current date',
    'what day', 'day of week',
    'kaun sa mahina', 'mahina', 'aaj ki tarikh', 'kaun sa din'
  ];

  const searchKeywords = [
    'news', 'latest', 'breaking', "today's", 'yesterday',
    'mukhya mantri', 'cm', 'minister', 'election',
    'weather', 'score', 'match', 'result', 'winner',
    'price', 'stock', 'share market',
    'khabar', 'taza', 'mausam', 'chunav'
  ];

  for (const kw of noSearchKeywords) {
    if (msg.includes(kw)) return false;
  }

  for (const kw of searchKeywords) {
    if (msg.includes(kw)) return true;
  }

  return false;
}

// ========== ADD BOT MESSAGE WITH ID (for temporary messages) ==========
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

// ========== INIT ==========
function init() {
  if (!currentUser) {
    window.location.href = '/login';
    return;
  }

  const langSelect = document.getElementById("langSelect");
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

  document.getElementById("chatInput").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendChat();
    }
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
}

// ========== SIDEBAR ==========
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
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
  if (window.innerWidth <= 700) {
    sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
  } else {
    sidebar.classList.add('hidden-sidebar');
  }
}

// ========== LIMIT STATUS ==========
async function loadLimitStatus() {
  try {
    const res = await fetch(`${API}/check-limit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    const data = await res.json();
    totalMessages = data.total_messages || 0;
    isPremium = data.is_premium || false;
    updateLimitBar(totalMessages, isPremium);
  } catch (e) {
    console.error("Failed to load limit status:", e);
  }
}

function updateLimitBar(total, premium) {
  const bar = document.getElementById("limitBar");
  if (!bar) return;
  if (premium) {
    bar.innerHTML = `<span style="color: #3dd68c;">⭐ Premium Account</span>`;
    return;
  }
  const remaining = Math.max(0, FREE_LIMIT - total);
  const pct = Math.min(100, (total / FREE_LIMIT) * 100);
  const color = pct >= 90 ? "#e05c5c" : pct >= 70 ? "#f7a94f" : "#3dd68c";
  bar.innerHTML = `
    <div style="font-size:0.7rem;color:#7a8499;margin-bottom:4px">
      ${remaining} messages remaining (${total}/${FREE_LIMIT})
    </div>
    <div style="background:#1e2535;border-radius:4px;height:4px;overflow:hidden">
      <div style="width:${pct}%;height:100%;background:${color};border-radius:4px;transition:width 0.3s"></div>
    </div>
  `;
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
          ⭐ Buy Premium for Unlimited Chat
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

// ========== PAYMENT ==========
async function showPayment() {
  const btn = document.querySelector('[onclick="showPayment()"]');
  if (btn) btn.disabled = true;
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

// ========== TEXT TO SPEECH ==========
function speakText(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const cleanText = text
    .replace(/BHARTNIX AI/gi, 'Bhartnix A I')
    .replace(/BHARTNIX/gi, 'Bhartnix')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/#{1,6}\s/g, '')
    .trim();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  utterance.rate = isMobile ? 0.85 : 1.2;
  utterance.pitch = isMobile ? 0.95 : 1.1;
  utterance.lang = selectedLang || 'en-IN';

  function setVoiceAndSpeak() {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) {
      setTimeout(setVoiceAndSpeak, 100);
      return;
    }
    let chosenVoice;
    if (selectedLang === 'hi-IN') {
      chosenVoice = voices.find(v => v.name === 'Microsoft Kalpana - Hindi (India)');
    } else {
      chosenVoice = voices.find(v => v.name === 'Google UK English Female')
                 || voices.find(v => v.lang === 'en-IN' || v.lang === 'en-GB' || v.lang === 'en-US');
    }
    if (!chosenVoice) {
      chosenVoice = voices.find(v => v.name.includes('Zira') || v.name.includes('Female'));
    }
    if (chosenVoice) utterance.voice = chosenVoice;
    window.speechSynthesis.speak(utterance);
  }
  setTimeout(setVoiceAndSpeak, 50);
}

// ========== PLUS MENU ==========
function togglePlusMenu() {
  const menu = document.getElementById("plusMenu");
  menu.style.display = menu.style.display === "block" ? "none" : "block";
}

function triggerFileUpload() {
  document.getElementById("plusMenu").style.display = "none";
  document.getElementById("fileInput").click();
}

// ========== FILE UPLOAD ==========
function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const isImage = file.type.startsWith("image/");
  const reader = new FileReader();
  reader.onload = (e) => {
    const data = e.target.result;
    attachedFile = isImage
      ? { type: 'image', name: file.name, data, dataType: file.type }
      : { type: 'file', name: file.name, data, dataType: file.type };
    const oldPreview = document.getElementById("attachPreview");
    if (oldPreview) oldPreview.remove();
    showAttachPreview();
  };
  if (isImage) reader.readAsDataURL(file);
  else reader.readAsText(file);
  event.target.value = "";
}

function showAttachPreview() {
  let preview = document.getElementById("attachPreview");
  if (!preview) {
    preview = document.createElement("div");
    preview.id = "attachPreview";
    const inputArea = document.querySelector(".input-area");
    inputArea.insertBefore(preview, inputArea.firstChild);
  }
  preview.innerHTML = attachedFile.type === 'image'
    ? `<img src="${attachedFile.data}" style="height:32px;width:32px;border-radius:6px;object-fit:cover;">
       <span>Image attached</span>
       <button onclick="window.removeAttach()">✕</button>`
    : `<span>📄 File attached</span>
       <button onclick="window.removeAttach()">✕</button>`;
  preview.style.display = "flex";
  document.getElementById("chatInput").placeholder = "Ask about the attached file...";
}

function removeAttach() {
  attachedFile = null;
  const preview = document.getElementById("attachPreview");
  if (preview) preview.remove();
  document.getElementById("chatInput").placeholder = "Type here...";
}
window.removeAttach = removeAttach;

// ========== MODE SWITCHER ==========
function switchMode(mode) {
  currentMode = mode;
  document.querySelectorAll(".tool-btn").forEach(btn => btn.classList.remove("active"));
  const activeBtn = document.getElementById(`btn-${mode}`);
  if (activeBtn) activeBtn.classList.add("active");

  const chatPanel = document.getElementById("panel-chat");
  if (chatPanel) chatPanel.style.display = mode === "chat" ? "flex" : "none";

  ["panel-translate", "panel-transliterate", "panel-image", "panel-guru"].forEach(p => {
    const el = document.getElementById(p);
    if (el) el.classList.add("hidden");
  });

  if (mode !== "chat") {
    const target = document.getElementById(`panel-${mode}`);
    if (target) target.classList.remove("hidden");
  }

  const sidebar = document.getElementById("sidebar");
  const mainContainer = document.querySelector(".main");
  if (mode === "image") {
    if (sidebar) sidebar.style.display = "none";
    if (mainContainer) mainContainer.style.gap = "0";
  } else {
    if (sidebar && window.innerWidth > 700 && !sidebar.classList.contains('hidden-sidebar')) {
      sidebar.style.display = "flex";
    } else if (sidebar && window.innerWidth <= 700) {
      sidebar.style.display = "flex";
    }
    if (mainContainer) mainContainer.style.gap = "1px";
    if (mode === "guru") {
      const guruInput = document.getElementById('guruInput');
      if (guruInput) setTimeout(() => guruInput.focus(), 100);
    }
  }
}

// ========== IMAGE GENERATION (in chat) ==========
async function generateImageAndShow(prompt) {
  const typing = addTyping();
  try {
    const res = await fetch(`${API}/generate-image`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, username: currentUser })
    });
    const data = await res.json();
    typing.remove();
    if (data.error) {
      addBotMessage("❌ " + data.error);
      return;
    }
    const messagesDiv = document.getElementById("messages");
    const div = document.createElement("div");
    div.className = "message bot";

    const imgSrc = data.image
      ? `data:image/jpeg;base64,${data.image}`
      : data.image_url || null;

    if (imgSrc) {
      div.innerHTML = `
        <div>
          <div class="msg-bubble">
            <p style="margin-bottom:8px">🎨 <b>${escapeHtml(prompt)}</b></p>
            <img src="${imgSrc}"
                 style="max-width:300px;max-height:300px;border-radius:12px;display:block;cursor:pointer;"
                 onclick="window.open(this.src, '_blank')"
                 onerror="this.style.display='none'">
          </div>
        </div>
      `;
      messagesDiv.appendChild(div);
      scrollDown();
    } else {
      addBotMessage("Image could not be generated. Please try again.");
    }
  } catch (e) {
    typing.remove();
    addBotMessage("Image server error: " + e.message);
    console.error(e);
  }
}

// ========== MAIN SEND CHAT ==========
async function sendChat() {
  const input = document.getElementById("chatInput");
  const originalMessage = input.value.trim();

  hideWelcomeMessage();

  // Handle file attachment
  if (attachedFile) {
    const typing = addTyping();
    const sendBtn = document.getElementById("sendBtn");
    sendBtn.disabled = true;
    try {
      const res = await fetch(`${API}/analyze-file`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: attachedFile.data,
          filename: attachedFile.name,
          message: originalMessage || "Analyze this file",
          username: currentUser,
          file_type: attachedFile.type
        })
      });
      const data = await res.json();
      typing.remove();
      sendBtn.disabled = false;

      if (data.error === "LIMIT_REACHED") {
        showLimitReached();
        removeAttach();
        return;
      }
      if (data.reply) {
        const userMsg = originalMessage ? `🖼️ Image\n\n${originalMessage}` : `🖼️ Image`;
        addUserMessage(userMsg);
        addBotMessage(data.reply);
        await saveChat(`[File: ${attachedFile.name}] ${originalMessage || "File analysis"}`, data.reply);
        await loadLimitStatus();
      } else {
        addBotMessage("File could not be analyzed. Please try again.");
      }
      removeAttach();
      input.value = "";
      return;
    } catch (err) {
      typing.remove();
      sendBtn.disabled = false;
      addBotMessage("File analysis server error: " + err.message);
      console.error(err);
      input.value = "";
      removeAttach();
      return;
    }
  }

  if (!originalMessage) return;

  const fixedMessage = fixSpacing(originalMessage);
  input.value = "";
  addUserMessage(originalMessage);

  let searchMsgId = null;
  if (needsWebSearch(originalMessage)) {
    searchMsgId = addBotMessageWithId("🔍 Searching the web for latest information...");
  }

  const typing = addTyping();

  // Language instruction — same language mein reply kare
  const langInstruction = `IMPORTANT: Reply strictly in the same language the user used. If user wrote in English, reply in English only. If user wrote in Hindi, reply in Hindi only. Do not mix languages.\n\nUser message: `;

  try {
    const res = await fetch(`${API}/gemini/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: langInstruction + fixedMessage,
        history: chatHistory,
        username: currentUser
      })
    });
    const data = await res.json();

    if (searchMsgId) removeMessageById(searchMsgId);
    typing.remove();

    if (data.error === "LIMIT_REACHED") {
      showLimitReached();
      return;
    }
    if (!data.reply) {
      addBotMessage("No response received. Please try again.");
      return;
    }

    addBotMessage(data.reply);
    chatHistory.push({ role: "user", content: fixedMessage });
    chatHistory.push({ role: "assistant", content: data.reply });

    await saveChat(fixedMessage, data.reply);
    await loadLimitStatus();

  } catch (err) {
    if (searchMsgId) removeMessageById(searchMsgId);
    typing.remove();
    addBotMessage("Could not connect to the server. Please check your connection.");
    console.error(err);
  }
}

// ========== SAVE CHAT HELPER ==========
async function saveChat(message, response) {
  try {
    await fetch(`${API}/save-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: currentUser, session_id: sessionId, message, response })
    });
  } catch (e) {
    console.error("Failed to save chat:", e);
  }
}

// ========== MESSAGE HELPERS ==========
function addUserMessage(text) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message user";
  div.innerHTML = `<div class="msg-bubble">${escapeHtml(text)}</div>`;
  messagesDiv.appendChild(div);
  scrollDown();
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// ========== FORMAT TEXT WITH CODE HIGHLIGHTING ==========
function formatText(text) {
  let escaped = escapeHtml(text);

  // Code blocks ```language \n code \n ```
  const codeBlockRegex = /```(\w*)\n([\s\S]*?)```/g;
  let formatted = escaped.replace(codeBlockRegex, function(match, lang, code) {
    let cleanCode = code.trim();
    let language = lang || 'plaintext';
    return `
      <div class="code-block-wrapper">
        <div class="code-header">
          <span class="code-lang">${language.toUpperCase()}</span>
          <button class="copy-code-btn" onclick="copyCode(this)">📋 Copy</button>
        </div>
        <pre><code class="language-${language}">${escapeHtml(cleanCode)}</code></pre>
      </div>
    `;
  });

  // Inline code
  formatted = formatted.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');

  // Bold
  formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  // Line breaks
  formatted = formatted.replace(/\n/g, '<br>');

  return formatted;
}

// ========== COPY CODE ==========
function copyCode(btn) {
  const wrapper = btn.closest('.code-block-wrapper');
  const codeBlock = wrapper.querySelector('pre code');
  const text = codeBlock.innerText;

  navigator.clipboard.writeText(text).then(() => {
    const originalText = btn.innerHTML;
    btn.innerHTML = '✅ Copied!';
    setTimeout(() => { btn.innerHTML = originalText; }, 2000);
  }).catch(() => {
    btn.innerHTML = '❌ Failed';
    setTimeout(() => { btn.innerHTML = '📋 Copy'; }, 2000);
  });
}

// ========== ADD BOT MESSAGE ==========
function addBotMessage(text) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  div.innerHTML = `<div class="msg-bubble">${formatText(text)}</div>`;
  messagesDiv.appendChild(div);
  scrollDown();
  if (lastInputWasMic) {
    lastInputWasMic = false;
    speakText(text);
  }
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

function scrollDown() {
  const messagesDiv = document.getElementById("messages");
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// ========== AUTH ==========
function logout() {
  localStorage.removeItem('user');
  localStorage.removeItem('email');
  window.location.href = '/login';
}

// ========== NEW CHAT ==========
function newChat() {
  chatHistory = [];
  sessionId = "session_" + Date.now();
  document.getElementById("messages").innerHTML = "";
  attachedFile = null;
  lastInputWasMic = false;
  window.speechSynthesis.cancel();
  const preview = document.getElementById("attachPreview");
  if (preview) preview.remove();
  const chatInput = document.getElementById("chatInput");
  chatInput.disabled = false;
  chatInput.placeholder = "Type here...";
  document.getElementById("sendBtn").disabled = false;
  showWelcomeMessage();
  switchMode("chat");
}

// ========== HISTORY ==========
async function showHistory() {
  try {
    const res = await fetch(`${API}/history/${currentUser}`);
    const data = await res.json();
    let html = '';
    if (!data.history || data.history.length === 0) {
      html = '<p style="color:#7a8499;text-align:center;">No history found.</p>';
    } else {
      window._historyData = data.history.reverse();
      window._historyData.forEach((session, i) => {
        const firstMsg = session.messages[0];
        const count = session.messages.length;
        const preview = firstMsg.message.substring(0, 60);
        const ellipsis = firstMsg.message.length > 60 ? '...' : '';
        html += `
          <div onclick="loadSession(${i})"
               style="margin-bottom:12px;padding:12px;background:#1e2535;border:1px solid #2a3347;border-radius:8px;cursor:pointer;"
               onmouseover="this.style.borderColor='#4f8ef7'"
               onmouseout="this.style.borderColor='#2a3347'">
            <p style="color:#4f8ef7;font-size:0.8rem"><b>💬 ${count} messages</b></p>
            <p style="margin-top:4px;font-size:0.75rem;color:#e8eaf0"><b>👤</b> ${preview}${ellipsis}</p>
            <small style="color:#7a8499;font-size:0.65rem">${session.started_at}</small>
          </div>
        `;
      });
    }
    document.getElementById('historyContent').innerHTML = html;
    document.getElementById('historyModal').style.display = 'flex';
  } catch (e) {
    alert('History could not be loaded.');
  }
}

function loadSession(index) {
  const session = window._historyData[index];
  document.getElementById('historyModal').style.display = 'none';
  document.getElementById("messages").innerHTML = "";
  chatHistory = [];
  session.messages.forEach(m => {
    addUserMessage(m.message);
    addBotMessage(m.response);
    chatHistory.push({ role: "user", content: m.message });
    chatHistory.push({ role: "model", content: m.response });
  });
  hideWelcomeMessage();
  switchMode("chat");
}

async function deleteAllHistory() {
  if (!confirm("⚠️ All history will be permanently deleted. Are you sure?")) return;
  try {
    const res = await fetch(`${API}/delete-history`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    const data = await res.json();
    if (data.success) {
      alert("✅ All history deleted successfully!");
      document.getElementById('historyModal').style.display = 'none';
      newChat();
    } else {
      alert("❌ Delete failed: " + (data.message || "Unknown error"));
    }
  } catch (e) {
    alert("❌ Error: " + e.message);
  }
}

// ========== SAVE IMAGE ==========
function saveGeneratedImage() {
  if (!currentGeneratedImage) {
    alert("No image to save! Please generate an image first.");
    return;
  }
  if (currentGeneratedImage.startsWith('data:') || currentGeneratedImage.includes('base64')) {
    const link = document.createElement('a');
    link.href = currentGeneratedImage;
    link.download = `bhartnix_ai_${Date.now()}.png`;
    link.click();
  } else if (currentGeneratedImage.startsWith('http')) {
    fetch(currentGeneratedImage)
      .then(res => res.blob())
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `bhartnix_ai_${Date.now()}.png`;
        link.click();
        URL.revokeObjectURL(url);
      })
      .catch(() => alert("❌ Could not save image. Right-click the image to save it."));
  } else {
    alert("❌ Cannot save this image format.");
  }
}

// ========== TRANSLATE ==========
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
    resultBox.textContent = data.translated_text || data.error || "No result";
    resultBox.className = "result-box hindi";
  } catch (e) {
    resultBox.textContent = "Error: " + e.message;
  }
}

// ========== TRANSLITERATE ==========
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
    resultBox.textContent = data.transliterated_text || data.error || "No result";
    resultBox.className = "result-box hindi";
  } catch (e) {
    resultBox.textContent = "Error: " + e.message;
  }
}

// ========== MIC (CHAT) ==========
let isRecording = false;
let recognition = null;

function toggleMic() {
  if (isRecording) stopMic();
  else startMic();
}

function startMic() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    alert("Your browser does not support voice input. Please use Chrome.");
    return;
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.lang = selectedLang || 'en-IN';
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.onstart = () => {
    isRecording = true;
    document.getElementById("micBtn").classList.add("recording");
    document.getElementById("micBtn").textContent = "⏹️";
  };
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    document.getElementById("chatInput").value = transcript;
    stopMic();
    lastInputWasMic = true;
    sendChat();
  };
  recognition.onerror = (event) => {
    if (event.error === "no-speech") return; // ignore, mic chalta rahe
    stopMic();
    addBotMessage("Microphone error: " + event.error);
  };
  recognition.onend = () => { stopMic(); };
  recognition.start();
}

function stopMic() {
  isRecording = false;
  const btn = document.getElementById("micBtn");
  if (btn) { btn.classList.remove("recording"); btn.textContent = "၊၊||၊"; }
  if (recognition) { recognition.stop(); recognition = null; }
}

// ========== MIC (TRANSLATE) ==========
let isTranslateRecording = false;
let translateRecognition = null;

function toggleTranslateMic() {
  if (isTranslateRecording) stopTranslateMic();
  else startTranslateMic();
}

function startTranslateMic() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    alert("Your browser does not support voice input. Please use Chrome.");
    return;
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  translateRecognition = new SpeechRecognition();
  translateRecognition.lang = document.getElementById("translateSource").value || 'en-IN';
  translateRecognition.continuous = false;
  translateRecognition.interimResults = false;
  translateRecognition.onstart = () => {
    isTranslateRecording = true;
    const btn = document.getElementById("micBtnTranslate");
    if (btn) { btn.style.background = "#e05c5c"; btn.style.color = "white"; btn.textContent = "⏹️"; }
  };
  translateRecognition.onresult = (event) => {
    document.getElementById("translateInput").value = event.results[0][0].transcript;
    stopTranslateMic();
    setTimeout(() => runTranslate(), 100);
  };
  translateRecognition.onerror = (event) => {
    console.error("Translate mic error:", event.error);
    stopTranslateMic();
  };
  translateRecognition.onend = () => { stopTranslateMic(); };
  translateRecognition.start();
}

function stopTranslateMic() {
  isTranslateRecording = false;
  const btn = document.getElementById("micBtnTranslate");
  if (btn) { btn.style.background = ""; btn.style.color = ""; btn.textContent = "၊၊||၊"; }
  if (translateRecognition) { translateRecognition.stop(); translateRecognition = null; }
}

// ========== MIC (TRANSLITERATE) ==========
let isTransliterateRecording = false;
let transliterateRecognition = null;

function toggleTransliterateMic() {
  if (isTransliterateRecording) stopTransliterateMic();
  else startTransliterateMic();
}

function startTransliterateMic() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    alert("Your browser does not support voice input. Please use Chrome.");
    return;
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  transliterateRecognition = new SpeechRecognition();
  transliterateRecognition.lang = document.getElementById("translitSource").value || 'en-IN';
  transliterateRecognition.continuous = false;
  transliterateRecognition.interimResults = false;
  transliterateRecognition.onstart = () => {
    isTransliterateRecording = true;
    const btn = document.getElementById("micBtnTransliterate");
    if (btn) { btn.style.background = "#e05c5c"; btn.style.color = "white"; btn.textContent = "⏹️"; }
  };
  transliterateRecognition.onresult = (event) => {
    document.getElementById("translitInput").value = event.results[0][0].transcript;
    stopTransliterateMic();
    setTimeout(() => runTransliterate(), 100);
  };
  transliterateRecognition.onerror = (event) => {
    console.error("Transliterate mic error:", event.error);
    stopTransliterateMic();
  };
  transliterateRecognition.onend = () => { stopTransliterateMic(); };
  transliterateRecognition.start();
}

function stopTransliterateMic() {
  isTransliterateRecording = false;
  const btn = document.getElementById("micBtnTransliterate");
  if (btn) { btn.style.background = ""; btn.style.color = ""; btn.textContent = "၊၊||၊"; }
  if (transliterateRecognition) { transliterateRecognition.stop(); transliterateRecognition = null; }
}

// ========== IMAGE GENERATION PANEL ==========
async function runImageGen() {
  const input = document.getElementById("imageInput");
  const prompt = input.value.trim();
  const saveBtn = document.getElementById("saveImageBtn");
  if (saveBtn) saveBtn.style.display = "none";
  currentGeneratedImage = null;

  const resultBox = document.getElementById("imageResult");
  if (!prompt) {
    resultBox.innerHTML = "⚠️ Please enter a prompt first!";
    resultBox.style.color = "#e05c5c";
    setTimeout(() => {
      resultBox.innerHTML = "🖼️ Your image will appear here";
      resultBox.style.color = "";
    }, 2000);
    return;
  }

  resultBox.innerHTML = `
    <div style="text-align:center">
      <div class="typing-indicator" style="margin:0 auto">
        <span></span><span></span><span></span>
      </div>
      <p style="margin-top:8px;font-size:0.75rem;color:#7a8499">Generating image...</p>
    </div>
  `;

  try {
    const res = await fetch(`${API}/generate-image`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, username: currentUser })
    });
    const data = await res.json();

    if (data.error) {
      resultBox.innerHTML = `❌ ${data.error}`;
      return;
    }

    const imgSrc = data.image
      ? `data:image/jpeg;base64,${data.image}`
      : data.image_url || null;

    if (imgSrc) {
      currentGeneratedImage = imgSrc;
      resultBox.innerHTML = `
        <div style="text-align:center">
          <p style="margin-bottom:8px;font-size:0.8rem;color:#4f8ef7"><b>${escapeHtml(prompt)}</b></p>
          <img src="${imgSrc}"
               style="max-width:100%;max-height:300px;border-radius:12px;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.2)"
               onclick="window.open(this.src, '_blank')"
               onerror="this.style.display='none';this.nextElementSibling.style.display='block'">
          <p style="display:none;color:#e05c5c;margin-top:8px">
            ❌ Image failed to load. <a href="${imgSrc}" target="_blank" style="color:#4f8ef7">Click here</a>
          </p>
          <p style="margin-top:6px;font-size:0.65rem;color:#7a8499">✨ Click image to enlarge</p>
        </div>
      `;
      if (saveBtn) saveBtn.style.display = "flex";
    } else {
      resultBox.innerHTML = "❌ Image could not be generated. Please try again.";
    }
    input.value = "";
  } catch (e) {
    resultBox.innerHTML = `❌ Server error: ${e.message}`;
    console.error(e);
  }
}

// ==================== GURU MODE — DR. APJ ABDUL KALAM (Voice Only) ====================
let guruHistory = [];
let guruMicRecognition = null;
let guruMicActive = false;

const KALAM_SYSTEM_PROMPT = `You are Dr. APJ Abdul Kalam. Respond exactly as he would — warm, inspiring, humble, wise. Always start with "My dear friend,". Use his famous quotes naturally. Never break character. Keep answers concise but deeply motivating. Speak in English or Hindi (mostly English with Hinglish).`;

async function sendGuru() {
  const input = document.getElementById('guruInput');
  const question = input.value.trim();
  if (!question) return;

  // Clear input and disable during response
  input.value = '';
  setGuruTalking(true);
  const statusSpan = document.getElementById('guruStatusText');
  if (statusSpan) statusSpan.innerText = 'Kalam ji is thinking...';

  try {
    const res = await fetch(`${API}/gemini/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: question,
        system_prompt: KALAM_SYSTEM_PROMPT,
        history: guruHistory,
        username: currentUser
      })
    });
    const data = await res.json();
    const reply = data.reply || "My dear friend, please try again.";

    // Store in history for context
    guruHistory.push({ role: "user", content: question });
    guruHistory.push({ role: "assistant", content: reply });
    if (guruHistory.length > 20) guruHistory = guruHistory.slice(-20);

    // Voice output only — no text on screen
    speakKalam(reply);

  } catch (e) {
    speakKalam("My dear friend, there's a connection issue. Please try again.");
  } finally {
    setGuruTalking(false);
    if (statusSpan) statusSpan.innerText = 'Ready to inspire';
  }
}

function speakKalam(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'hi-IN';
  utterance.rate = 0.9;
  utterance.pitch = 1.05;
  utterance.volume = 1;
  
  // Try to find a Hindi/Indian accent voice
  const setVoice = () => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length) {
      const hindiVoice = voices.find(v => v.lang === 'hi-IN' || v.name.includes('Hindi') || v.name.includes('Kalpana'));
      if (hindiVoice) utterance.voice = hindiVoice;
    }
    window.speechSynthesis.speak(utterance);
  };
  setVoice();
  if (window.speechSynthesis.getVoices().length === 0) {
    window.speechSynthesis.onvoiceschanged = setVoice;
  }
}

function setGuruTalking(talking) {
  const ring = document.getElementById('guruRing');
  const micBtn = document.getElementById('guruMicBtn');
  const sendBtn = document.querySelector('#panel-guru .send-btn');
  const textarea = document.getElementById('guruInput');
  
  if (talking) {
    ring?.classList.add('talking');
    if (sendBtn) sendBtn.disabled = true;
    if (textarea) textarea.disabled = true;
    if (micBtn) micBtn.disabled = true;
  } else {
    ring?.classList.remove('talking');
    if (sendBtn) sendBtn.disabled = false;
    if (textarea) textarea.disabled = false;
    if (micBtn) micBtn.disabled = false;
    if (textarea) textarea.focus();
  }
}

function toggleGuruMic() {
  if (guruMicActive) {
    guruMicRecognition?.stop();
    guruMicActive = false;
    document.getElementById('guruMicBtn').style.background = '';
    document.getElementById('guruMicBtn').style.color = '';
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
    btn.style.background = '#ef4444';
    btn.style.color = 'white';
    const statusSpan = document.getElementById('guruStatusText');
    if (statusSpan) statusSpan.innerText = 'Listening...';
  };
  guruMicRecognition.onresult = (e) => {
    const text = e.results[0][0].transcript;
    document.getElementById('guruInput').value = text;
    guruMicRecognition.stop();
    setTimeout(() => sendGuru(), 100);
  };
  guruMicRecognition.onerror = () => {
    guruMicActive = false;
    const btn = document.getElementById('guruMicBtn');
    btn.style.background = '';
    btn.style.color = '';
    const statusSpan = document.getElementById('guruStatusText');
    if (statusSpan) statusSpan.innerText = 'Ready to inspire';
  };
  guruMicRecognition.onend = () => {
    guruMicActive = false;
    const btn = document.getElementById('guruMicBtn');
    btn.style.background = '';
    btn.style.color = '';
    const statusSpan = document.getElementById('guruStatusText');
    if (statusSpan) statusSpan.innerText = 'Ready to inspire';
  };
  guruMicRecognition.start();
}

// Enter key for guru input
document.addEventListener('DOMContentLoaded', () => {
  const guruInput = document.getElementById('guruInput');
  if (guruInput) {
    guruInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendGuru();
      }
    });
  }
});

window.onload = init;