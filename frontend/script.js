let history = [];

const API = "https://bhartnix-ai-1.onrender.com/api";
const FREE_LIMIT = 100;

let currentMode = "chat";
let chatHistory = [];
let selectedLang = "hi-IN";
let currentUser = localStorage.getItem('user');
let sessionId = "session_" + Date.now();
let attachedFile = null;
let lastInputWasMic = false;
let totalMessages = 0;
let isPremium = false;

const LANGS = {
  "hi-IN": "Hindi",
  "bn-IN": "Bengali",
  "te-IN": "Telugu",
  "mr-IN": "Marathi",
  "ta-IN": "Tamil",
  "gu-IN": "Gujarati",
  "kn-IN": "Kannada",
  "ml-IN": "Malayalam",
  "pa-IN": "Punjabi",
  "or-IN": "Odia",
  "en-IN": "English",
  "sa-IN": "Sanskrit"
};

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
  document.addEventListener("click", e => {
    const menu = document.getElementById("plusMenu");
    if (menu && !e.target.closest(".plus-wrapper")) {
      menu.style.display = "none";
    }
  });
  loadLimitStatus();
  addBotMessage("Namaste! Main **BHARTNIX AI** hun 🙏");
}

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
  } catch (e) {}
}

function updateLimitBar(total, premium) {
  const bar = document.getElementById("limitBar");
  if (!bar) return;
  if (premium) {
    bar.innerHTML = `<span style="color:#000000">⭐ Premium User</span>`;
    return;
  }
  const remaining = Math.max(0, FREE_LIMIT - total);
  const pct = Math.min(100, (total / FREE_LIMIT) * 100);
  const color = pct >= 90 ? "#e05c5c" : pct >= 70 ? "#f7a94f" : "#3dd68c";
  bar.innerHTML = `
    <div style="font-size:0.7rem;color:#7a8499;margin-bottom:4px">
      💬 ${remaining} messages remaining (${total}/${FREE_LIMIT})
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
        <p style="color:#e05c5c;font-size:1rem;margin-bottom:8px">🚫 Free Limit Khatam!</p>
        <p style="font-size:0.85rem;color:#e8eaf0">Aapne <b>${FREE_LIMIT} free messages</b> use kar liye hain.</p>
        <p style="font-size:0.82rem;color:#7a8499;margin-top:6px">Premium plan lo aur unlimited chat karo!</p>
        <button onclick="showPayment()" style="margin-top:12px;background:linear-gradient(90deg,#4f8ef7,#3dd68c);border:none;color:#fff;padding:10px 20px;border-radius:8px;cursor:pointer;font-size:0.85rem;font-weight:bold">
          ⭐ Premium Lo — Unlimited Chat
        </button>
      </div>
    </div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
  document.getElementById("chatInput").disabled = true;
  document.getElementById("chatInput").placeholder = "🚫 Limit khatam — Premium lo!";
  document.getElementById("sendBtn").disabled = true;
}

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
      addBotMessage("Payment shuru nahi ho paya: " + order.error);
      return;
    }

    const options = {
      key: order.key,
      amount: order.amount,
      currency: "INR",
      name: "BHARTNIX AI",
      description: "Premium Plan — Unlimited Chat",
      order_id: order.order_id,
      handler: async function(response) {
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
          document.getElementById("chatInput").placeholder = "Type here";
          document.getElementById("sendBtn").disabled = false;
          addBotMessage("🎉 **Premium Active!** Ab unlimited chat karo!");
        } else {
          addBotMessage("Payment verify nahi hui! Support se contact karo.");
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

// === TEXT TO SPEECH ===
function speakText(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const cleanText = text
    .replace(/\*\*/g, '').replace(/\*/g, '').replace(/#{1,6}\s/g, '')
    .trim();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.rate = 1.3;
  utterance.pitch = 1.1;
  utterance.lang = selectedLang || 'hi-IN';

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
      chosenVoice = voices.find(v => v.name === 'Google UK English Female');
    }
    if (!chosenVoice) {
      chosenVoice = voices.find(v => v.name.includes('Zira') || v.name.includes('Kalpana') || v.name.includes('Female'));
    }
    if (chosenVoice) utterance.voice = chosenVoice;
    window.speechSynthesis.speak(utterance);
  }

  setVoiceAndSpeak();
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
  const reader = new FileReader();
  reader.onload = (e) => {
    const data = e.target.result;
    attachedFile = isImage
      ? { type: 'image', name: file.name, data: data, dataType: file.type }
      : { type: 'file', name: file.name, data: data, dataType: file.type };
    showAttachPreview();
  };
  if (isImage) reader.readAsDataURL(file);
  else reader.readAsText(file);
  event.target.value = "";
}

function showAttachPreview() {
  let preview = document.getElementById("attachPreview");
  
  // Agar preview container nahi hai to banao
  if (!preview) {
    preview = document.createElement("div");
    preview.id = "attachPreview";
    preview.style.cssText = `
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      background: #1e2535;
      border: 1px solid #4f8ef7;
      border-radius: 8px;
      margin-bottom: 8px;
      font-size: 0.85rem;
      color: #e8eaf0;
      flex-wrap: wrap;
    `;
    
    // ✅ Textarea ke UPAR insert karo
    const inputArea = document.querySelector(".input-area");
    inputArea.insertBefore(preview, inputArea.firstChild);
  }
  
  // Preview content set karo
  if (attachedFile.type === 'image') {
    preview.innerHTML = `
      <img src="${attachedFile.data}" style="height:45px; width:45px; border-radius:8px; object-fit:cover;">
      <span>📎 ${attachedFile.name}</span>
      <button onclick="removeAttach()" style="background:#e05c5c; border:none; color:#fff; border-radius:6px; padding:4px 10px; cursor:pointer; font-size:0.7rem;">✕ Remove</button>
    `;
  } else {
    preview.innerHTML = `
      <span>📄 ${attachedFile.name}</span>
      <button onclick="removeAttach()" style="background:#e05c5c; border:none; color:#fff; border-radius:6px; padding:4px 10px; cursor:pointer; font-size:0.7rem;">✕ Remove</button>
    `;
  }
  
  // Textarea placeholder reset
  document.getElementById("chatInput").placeholder = "Type here";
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

// === IMAGE GENERATE ===
async function generateImageAndShow(prompt) {
  const typing = addTyping();
  try {
    const res = await fetch(`${API}/generate-image`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt })
    });
    const data = await res.json();
    typing.remove();
    if (data.image_url) {
      addImageFromUrl(data.image_url, prompt);
    } else if (data.image) {
      addImageMessage(data.image, prompt);
    } else {
      addBotMessage("Image generate nahi hui: " + (data.error || "Unknown error"));
    }
  } catch (e) {
    typing.remove();
    addBotMessage("Image server se connect nahi ho paya!");
  }
}

// === SEND CHAT (WITH FILE HANDLING) ===
async function sendChat() {
  const input = document.getElementById("chatInput");
  const message = input.value.trim();
  
  // ✅ AGAR FILE ATTACHED HAI TO PEHLE FILE ANALYSIS BHEJO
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
          message: message || "Is file ka analysis karo",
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
        const userMsg = message ? `📎 ${attachedFile.name}\n\n${message}` : `📎 ${attachedFile.name}`;
        addUserMessage(userMsg);
        addBotMessage(data.reply);
        
        await fetch(`${API}/save-chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: currentUser,
            session_id: sessionId,
            message: `[File: ${attachedFile.name}] ${message || "File analysis"}`,
            response: data.reply
          })
        });
        
        await loadLimitStatus();
      } else {
        addBotMessage("File analyze nahi ho payi! Dobara try karo.");
      }
      
      removeAttach();
      input.value = "";
      return;
      
    } catch (err) {
      typing.remove();
      sendBtn.disabled = false;
      addBotMessage("File analysis server error! " + err.message);
      console.error(err);
      input.value = "";
      removeAttach();
      return;
    }
  }
  
  // ✅ NORMAL CHAT (JAB KOI FILE NAHI HAI)
  if (!message) return;
  
  input.value = "";
  addUserMessage(message);
  const typing = addTyping();

  try {
    const res = await fetch(`${API}/gemini/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: message,
        history: chatHistory,
        username: currentUser
      })
    });

    const data = await res.json();
    typing.remove();

    if (data.error === "LIMIT_REACHED") {
      showLimitReached();
      return;
    }

    if (!data.reply) {
      addBotMessage("Koi response nahi mila.");
      return;
    }

    addBotMessage(data.reply);
    chatHistory.push({ role: "user", content: message });
    chatHistory.push({ role: "assistant", content: data.reply });

    await fetch(`${API}/save-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: currentUser,
        session_id: sessionId,
        message: message,
        response: data.reply
      })
    });

    await loadLimitStatus();

  } catch (err) {
    typing.remove();
    addBotMessage("Server se connect nahi ho paya!");
    console.error(err);
  }
}

async function saveAndUpdateLimit(message, response) {
  try {
    const res = await fetch(`${API}/save-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: currentUser, session_id: sessionId, message, response })
    });
    const data = await res.json();
    if (data.total_messages !== undefined) {
      totalMessages = data.total_messages;
      updateLimitBar(totalMessages, isPremium);
    }
  } catch (e) {}
}

// === MESSAGE DISPLAY FUNCTIONS ===
function addImageFromUrl(url, prompt) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  div.innerHTML = `
    <div>
      <div class="msg-bubble">
        <p style="margin-bottom:8px">🎨 <b>${escapeHtml(prompt)}</b></p>
        <img src="${url}"
             style="max-width:300px;border-radius:10px;display:block;min-height:100px;background:#1e2535;"
             onload="this.style.background=''"
             onerror="this.style.display='none';this.nextElementSibling.style.display='block'">
        <p style="display:none;color:#e05c5c;margin-top:8px">
          ❌ Image load nahi hui!
          <a href="${url}" target="_blank" style="color:#4f8ef7">Yahan click karo</a>
        </p>
      </div>
    </div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
}

function addImageMessage(base64, prompt) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  div.innerHTML = `
    <div>
      <div class="msg-bubble">
        <p style="margin-bottom:8px">🎨 Image banai: <b>${escapeHtml(prompt)}</b></p>
        <img src="data:image/jpeg;base64,${base64}" style="max-width:300px;border-radius:10px;display:block;">
      </div>
    </div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
}

function addUserMessageWithImage(imgData, text) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message user";
  div.innerHTML = `
    <div class="msg-bubble">
      <img src="${imgData}" style="max-width:200px;border-radius:8px;display:block;margin-bottom:6px;">
      <span>${escapeHtml(text)}</span>
    </div>
  `;
  messagesDiv.appendChild(div);
  scrollDown();
}

function addUserMessage(text) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message user";
  div.innerHTML = `<div class="msg-bubble">${escapeHtml(text)}</div>`;
  messagesDiv.appendChild(div);
  scrollDown();
}

function addBotMessage(text) {
  const messagesDiv = document.getElementById("messages");
  const div = document.createElement("div");
  div.className = "message bot";
  const formatted = formatText(text);
  div.innerHTML = `
    <div>
      <div class="msg-bubble">${formatted}</div>
    </div>
  `;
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

function formatText(text) {
  return escapeHtml(text)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function logout() {
  localStorage.removeItem('user');
  localStorage.removeItem('email');
  window.location.href = '/login';
}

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
  chatInput.placeholder = "Type here";
  document.getElementById("sendBtn").disabled = false;
  addBotMessage("Namaste! Main **BHARTNIX AI** hun 🙏");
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
    addBotMessage(m.response);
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
    resultBox.textContent = data.translated_text ? data.translated_text : (data.error || "No result");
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

// === MIC ===
let isRecording = false;
let recognition = null;

function toggleMic() {
  if (isRecording) stopMic();
  else startMic();
}

function startMic() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    alert("Tumhara browser mic support nahi karta! Chrome use karo.");
    return;
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.lang = selectedLang || 'hi-IN';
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
    stopMic();
    addBotMessage("Mic error: " + event.error);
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

window.onload = init;