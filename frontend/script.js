const API = "http://localhost:5000/api";

let currentMode = "chat";
let chatHistory = [];
let selectedLang = "hi-IN";
let currentUser = localStorage.getItem('user');
let sessionId = "session_" + Date.now();

const LANGS = {
  "hi-IN": "Hindi", "bn-IN": "Bengali", "te-IN": "Telugu",
  "mr-IN": "Marathi", "ta-IN": "Tamil", "gu-IN": "Gujarati",
  "kn-IN": "Kannada", "ml-IN": "Malayalam", "pa-IN": "Punjabi",
  "or-IN": "Odia", "en-IN": "English"
};

function init() {
  if (!currentUser) {
    window.location.href = 'login.html';
    return;
  }

  const langSelect = document.getElementById("langSelect");
  for (const [code, name] of Object.entries(LANGS)) {
    const opt = document.createElement("option");
    opt.value = code;
    opt.textContent = name;
    if (code === "hi-IN") opt.selected = true;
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

  addBotMessage("Namaste! Main **BHARTNIX AI** hun 🙏", "BHARTNIX AI");
}

function switchMode(mode) {
  currentMode = mode;
  document.querySelectorAll(".tool-btn").forEach(btn => btn.classList.remove("active"));
  document.getElementById(`btn-${mode}`).classList.add("active");
  document.getElementById("panel-chat").style.display = mode === "chat" ? "flex" : "none";
  ["panel-translate", "panel-transliterate"].forEach(p => {
    const el = document.getElementById(p);
    if (el) el.classList.add("hidden");
  });
  if (mode !== "chat") {
    const target = document.getElementById(`panel-${mode}`);
    if (target) target.classList.remove("hidden");
  }
}

async function sendChat() {
  const chatInput = document.getElementById("chatInput");
  const sendBtn = document.getElementById("sendBtn");
  const msg = chatInput.value.trim();
  if (!msg) return;

  addUserMessage(msg);
  chatInput.value = "";
  sendBtn.disabled = true;

  const typing = addTyping();

  try {
    const res = await fetch(`${API}/gemini/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: msg, history: chatHistory })
    });
    const data = await res.json();
    typing.remove();

    if (data.reply) {
      chatHistory.push({ role: "user", content: msg });
      chatHistory.push({ role: "model", content: data.reply });
      if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
      addBotMessage(data.reply, "BHARTNIX AI");

      fetch(`${API}/save-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: currentUser,
          session_id: sessionId,
          message: msg,
          response: data.reply
        })
      });
    } else {
      addBotMessage("Error: " + (data.error || "Unknown error"), "error");
    }
  } catch (e) {
    typing.remove();
    addBotMessage("Backend se connect nahi ho paya. Flask server chalu hai?", "error");
  }

  sendBtn.disabled = false;
}

function addUserMessage(text) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message user";
  div.innerHTML = `
    <div class="msg-avatar">👤</div>
    <div class="msg-bubble">${escapeHtml(text)}</div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
}

function addBotMessage(text, source = "BHARTNIX AI") {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  const formatted = formatText(text);
  div.innerHTML = `
    <div class="msg-avatar">🤖</div>
    <div>
      <div class="msg-bubble">${formatted}</div>
      <div class="msg-source">${source.toUpperCase()}</div>
      <div class="msg-actions">
        <button class="msg-action-btn" onclick="copyText(\`${escapeAttr(text)}\`)">📋 Copy</button>
      </div>
    </div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
}

function addTyping() {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  div.innerHTML = `
    <div class="msg-avatar">🤖</div>
    <div class="typing-indicator"><span></span><span></span><span></span></div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
  return div;
}

function scrollDown() {
  const messagesDiv = document.getElementById("messages");
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

function formatText(text) {
  return escapeHtml(text)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(s) {
  return String(s).replace(/`/g, "'").replace(/\\/g, "\\\\");
}

function copyText(text) {
  navigator.clipboard.writeText(text);
}

function logout() {
  localStorage.removeItem('user');
  window.location.href = 'login.html';
}

function newChat() {
  chatHistory = [];
  sessionId = "session_" + Date.now();
  document.getElementById("messages").innerHTML = "";
  addBotMessage("Namaste! Main **BHARTNIX AI** hun 🙏", "BHARTNIX AI");
  switchMode("chat");
}

async function showHistory() {
  try {
    const res = await fetch(`${API}/history/${currentUser}`);
    const data = await res.json();
    let html = '<h2 style="margin-bottom:16px;color:#4f8ef7;">📜 Chat History</h2>';
    if (!data.history || data.history.length === 0) {
      html += '<p style="color:#7a8499">Koi history nahi mili!</p>';
    } else {
      window._historyData = data.history.reverse();
      window._historyData.forEach((session, i) => {
        const firstMsg = session.messages[0];
        const count = session.messages.length;
        html += `
          <div onclick="loadSession(${i})"
               style="margin-bottom:12px;padding:12px;background:#1e2535;border:1px solid #2a3347;border-radius:8px;cursor:pointer;"
               onmouseover="this.style.borderColor='#4f8ef7'"
               onmouseout="this.style.borderColor='#2a3347'">
            <p style="color:#4f8ef7;font-size:0.8rem"><b>💬 ${count} messages</b></p>
            <p style="margin-top:4px;font-size:0.75rem;color:#e8eaf0"><b>👤</b> ${firstMsg.message.substring(0, 60)}${firstMsg.message.length > 60 ? '...' : ''}</p>
            <small style="color:#7a8499;font-size:0.65rem">${session.started_at}</small>
          </div>
        `;
      });
    }
    document.getElementById('historyContent').innerHTML = html;
    document.getElementById('historyModal').style.display = 'flex';
  } catch (e) {
    alert('History load nahi hui!');
  }
}

function loadSession(index) {
  const session = window._historyData[index];
  document.getElementById('historyModal').style.display = 'none';
  document.getElementById("messages").innerHTML = "";
  chatHistory = [];
  session.messages.forEach(m => {
    addUserMessage(m.message);
    addBotMessage(m.response, "BHARTNIX AI");
    chatHistory.push({ role: "user", content: m.message });
    chatHistory.push({ role: "model", content: m.response });
  });
  switchMode("chat");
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
    resultBox.textContent = data.translated_text || data.error || "No result";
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
    resultBox.textContent = data.transliterated_text || data.error || "No result";
    resultBox.className = "result-box hindi";
  } catch (e) {
    resultBox.textContent = "Error: " + e.message;
  }
}

window.onload = init;