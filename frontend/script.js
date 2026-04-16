// === पूरा fixed script.js – यहाँ से कॉपी शुरू करें ===
let history = [];

const API = "https://bhartnix-ai-1.onrender.com/api";

let currentMode = "chat";
let chatHistory = [];
let selectedLang = "hi-IN";
let currentUser = localStorage.getItem('user');
let sessionId = "session_" + Date.now();
let attachedFile = null;
let lastInputWasMic = false;
let currentGeneratedImage = null;
let isPremium = false;

let accessStatus = {
  allowed: true,
  plan: "first_month_free",
  daysLeft: 30,
  needTopup: false
};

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
  checkAccessAndPremium();
  addBotMessage("How can I help you today");
  
  if (currentMode === "image") {
    const sidebar = document.getElementById("sidebar");
    if (sidebar) sidebar.style.display = "none";
  }
}

async function checkAccessAndPremium() {
  console.log("Checking access for user:", currentUser);
  try {
    const limitRes = await fetch(`${API}/check-limit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    const limitData = await limitRes.json();
    isPremium = limitData.is_premium || false;
    console.log("isPremium:", isPremium);
    
    const accessRes = await fetch(`${API}/check-access`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    const accessData = await accessRes.json();
    accessStatus = accessData;
    console.log("accessStatus:", accessStatus);
    
    updateAccessUI();
  } catch (e) {
    console.error("Check failed:", e);
    const bar = document.getElementById("limitBar");
    if (bar) bar.innerHTML = `<div style="background:#1e2535; border-radius:12px; padding:8px; text-align:center;">⚠️ Error loading plan</div>`;
  }
}

function updateAccessUI() {
  const bar = document.getElementById("limitBar");
  if (!bar) return;
  
  if (isPremium === true) {
    bar.innerHTML = `
      <div style="background:linear-gradient(135deg, #1a2a3a, #0d1c2a); border-radius:16px; padding:12px; text-align:center; border:1px solid gold;">
        <span style="color:gold; font-size:1rem;">👑 PREMIUM MEMBER</span>
        <div style="color:#ccc; font-size:0.7rem;">✓ Unlimited Chats</div>
        <div style="color:#ccc; font-size:0.7rem;">✓ Priority Support</div>
      </div>
    `;
    document.getElementById("chatInput").disabled = false;
    document.getElementById("sendBtn").disabled = false;
    return;
  }
  
  if (accessStatus.allowed && accessStatus.plan === "first_month_free") {
    bar.innerHTML = `
      <div style="background:linear-gradient(135deg, #005eff, #3dd68c); border-radius:16px; padding:12px; text-align:center; color:white;">
        <span style="font-size:1rem;">🎉 1 MONTH FREE!</span>
        <div style="font-size:0.7rem;">${accessStatus.daysLeft} days left</div>
        <div style="font-size:0.65rem;">Then ₹299 → 3 months FREE</div>
      </div>
    `;
    document.getElementById("chatInput").disabled = false;
    document.getElementById("sendBtn").disabled = false;
    return;
  }
  
  if (accessStatus.allowed && accessStatus.plan === "topup_free") {
    bar.innerHTML = `
      <div style="background:linear-gradient(135deg, #1a3a2a, #0d2a1a); border-radius:16px; padding:12px; text-align:center; border:1px solid #3dd68c;">
        <span style="color:#3dd68c;">✅ TOP-UP ACTIVE</span>
        <div style="color:#ccc; font-size:0.7rem;">${accessStatus.daysLeft} days left</div>
        <div style="color:#aaa; font-size:0.65rem;">Paid ₹299 → 3 months FREE</div>
      </div>
    `;
    document.getElementById("chatInput").disabled = false;
    document.getElementById("sendBtn").disabled = false;
    return;
  }
  
  if (accessStatus.needTopup) {
    bar.innerHTML = `
      <div style="background:#2a1a1a; border-radius:16px; padding:12px; text-align:center; border:1px solid #e05c5c;">
        <span style="color:#e05c5c;">⚠️ Trial Expired</span>
        <div style="font-size:0.7rem;">Pay ₹299 → 3 months FREE</div>
        <button onclick="showTopupDialog()" style="margin-top:8px; width:100%; background:#005eff; color:white; border:none; border-radius:8px; padding:6px; cursor:pointer;">
          🔥 Top-up Now (₹299)
        </button>
      </div>
    `;
    document.getElementById("chatInput").disabled = true;
    document.getElementById("sendBtn").disabled = true;
    return;
  }
  
  bar.innerHTML = `<div style="background:#1e2535; border-radius:12px; padding:8px; text-align:center;">Loading...</div>`;
}

function showTopupDialog() {
  if (confirm("आपका पहला महीना FREE खत्म हो गया है।\n\n₹299 का Top-up करके अगले 3 महीने फिर से FREE एक्सेस पाएं।\n\nक्या आप आगे बढ़ना चाहेंगे?")) {
    initiateTopupPayment();
  }
}

async function initiateTopupPayment() {
  try {
    const res = await fetch(`${API}/create-topup-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    const order = await res.json();
    if (order.error) {
      addBotMessage("Payment error: " + order.error);
      return;
    }
    const options = {
      key: order.key,
      amount: order.amount,
      currency: "INR",
      name: "BHARTNIX AI",
      description: "3 Months FREE Top-up",
      order_id: order.order_id,
      handler: async function(response) {
        const verifyRes = await fetch(`${API}/verify-topup`, {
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
          addBotMessage("✅ Top-up successful! 3 months FREE access.");
          checkAccessAndPremium();
        } else {
          addBotMessage("Payment verification failed.");
        }
      },
      prefill: { name: currentUser, email: localStorage.getItem('email') || "" },
      theme: { color: "#005eff" }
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
  const cleanText = text.replace(/\*\*/g, '').replace(/\*/g, '').replace(/#{1,6}\s/g, '').trim();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.rate = 1.3;
  utterance.pitch = 1.1;
  utterance.lang = selectedLang || 'hi-IN';
  function setVoiceAndSpeak() {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) { setTimeout(setVoiceAndSpeak, 100); return; }
    let chosenVoice;
    if (selectedLang === 'hi-IN') chosenVoice = voices.find(v => v.name === 'Microsoft Kalpana - Hindi (India)');
    else chosenVoice = voices.find(v => v.name === 'Google UK English Female');
    if (!chosenVoice) chosenVoice = voices.find(v => v.name.includes('Zira') || v.name.includes('Kalpana') || v.name.includes('Female'));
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
    attachedFile = isImage ? { type: 'image', name: file.name, data: data, dataType: file.type } : { type: 'file', name: file.name, data: data, dataType: file.type };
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
  if (attachedFile.type === 'image') {
    preview.innerHTML = `<img src="${attachedFile.data}" style="height:32px; width:32px; border-radius:6px;"><span> Image</span><button onclick="window.removeAttach()">✕</button>`;
  } else {
    preview.innerHTML = `<span>📄 File</span><button onclick="window.removeAttach()">✕</button>`;
  }
  preview.style.display = "flex";
  document.getElementById("chatInput").placeholder = "Type here";
}

function removeAttach() {
  attachedFile = null;
  const preview = document.getElementById("attachPreview");
  if (preview) preview.remove();
  document.getElementById("chatInput").placeholder = "Type here";
}
window.removeAttach = removeAttach;

function switchMode(mode) {
  currentMode = mode;
  document.querySelectorAll(".tool-btn").forEach(btn => btn.classList.remove("active"));
  document.getElementById(`btn-${mode}`).classList.add("active");
  const chatPanel = document.getElementById("panel-chat");
  if (chatPanel) chatPanel.style.display = mode === "chat" ? "flex" : "none";
  const panels = ["panel-translate", "panel-transliterate", "panel-image"];
  panels.forEach(p => {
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
    if (sidebar && window.innerWidth > 700 && !sidebar.classList.contains('hidden-sidebar')) sidebar.style.display = "flex";
    else if (sidebar && window.innerWidth <= 700) sidebar.style.display = "flex";
    if (mainContainer) mainContainer.style.gap = "1px";
  }
}

async function sendChat() {
  if (!accessStatus.allowed && !isPremium) {
    if (accessStatus.needTopup) showTopupDialog();
    else addBotMessage("Access denied. Please check your plan.");
    return;
  }
  const input = document.getElementById("chatInput");
  const message = input.value.trim();
  if (attachedFile) {
    const typing = addTyping();
    const sendBtn = document.getElementById("sendBtn");
    sendBtn.disabled = true;
    try {
      const res = await fetch(`${API}/analyze-file`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: attachedFile.data, filename: attachedFile.name, message: message || "Analyze file", username: currentUser, file_type: attachedFile.type })
      });
      const data = await res.json();
      typing.remove();
      sendBtn.disabled = false;
      if (data.reply) {
        addUserMessage(message ? `🖼️ Image\n${message}` : `🖼️ Image`);
        addBotMessage(data.reply);
        await fetch(`${API}/save-chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: currentUser, session_id: sessionId, message: `[File] ${message || "Analysis"}`, response: data.reply }) });
      } else addBotMessage("File analysis failed.");
      removeAttach();
      input.value = "";
    } catch (err) {
      typing.remove();
      sendBtn.disabled = false;
      addBotMessage("Error: " + err.message);
    }
    return;
  }
  if (!message) return;
  input.value = "";
  addUserMessage(message);
  const typing = addTyping();
  try {
    const res = await fetch(`${API}/gemini/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history: chatHistory, username: currentUser })
    });
    const data = await res.json();
    typing.remove();
    if (!data.reply) { addBotMessage("No reply"); return; }
    addBotMessage(data.reply);
    chatHistory.push({ role: "user", content: message }, { role: "assistant", content: data.reply });
    await fetch(`${API}/save-chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: currentUser, session_id: sessionId, message, response: data.reply }) });
  } catch (err) {
    typing.remove();
    addBotMessage("Server error.");
  }
}

function addUserMessage(text) {
  const div = document.createElement("div");
  div.className = "message user";
  div.innerHTML = `<div class="msg-bubble">${escapeHtml(text)}</div>`;
  document.getElementById("messages").appendChild(div);
  scrollDown();
}

function addBotMessage(text) {
  const div = document.createElement("div");
  div.className = "message bot";
  div.innerHTML = `<div class="msg-bubble">${formatText(text)}</div>`;
  document.getElementById("messages").appendChild(div);
  scrollDown();
  if (lastInputWasMic) { lastInputWasMic = false; speakText(text); }
}

function addTyping() {
  const div = document.createElement("div");
  div.className = "message bot";
  div.innerHTML = `<div class="typing-indicator"><span></span><span></span><span></span></div>`;
  document.getElementById("messages").appendChild(div);
  scrollDown();
  return div;
}

function scrollDown() {
  const msgDiv = document.getElementById("messages");
  msgDiv.scrollTop = msgDiv.scrollHeight;
}

function formatText(text) {
  return escapeHtml(text).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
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
  document.getElementById("chatInput").disabled = false;
  document.getElementById("chatInput").placeholder = "Type here";
  document.getElementById("sendBtn").disabled = false;
  addBotMessage("How can I help you today");
  switchMode("chat");
  checkAccessAndPremium();
}

async function showHistory() {
  try {
    const res = await fetch(`${API}/history/${currentUser}`);
    const data = await res.json();
    let html = '';
    if (!data.history || data.history.length === 0) html = '<p style="text-align:center;">No history</p>';
    else {
      window._historyData = data.history.reverse();
      window._historyData.forEach((s, i) => {
        const firstMsg = s.messages[0];
        html += `<div onclick="loadSession(${i})" style="margin-bottom:12px;padding:12px;background:#1e2535;border-radius:8px;cursor:pointer;">
          <b>💬 ${s.messages.length} msgs</b><br>${firstMsg.message.substring(0,60)}...<br><small>${s.started_at}</small>
        </div>`;
      });
    }
    document.getElementById('historyContent').innerHTML = html;
    document.getElementById('historyModal').style.display = 'flex';
  } catch(e) { alert('Error loading history'); }
}

function loadSession(idx) {
  const session = window._historyData[idx];
  document.getElementById('historyModal').style.display = 'none';
  document.getElementById("messages").innerHTML = "";
  chatHistory = [];
  session.messages.forEach(m => {
    addUserMessage(m.message);
    addBotMessage(m.response);
    chatHistory.push({ role: "user", content: m.message }, { role: "assistant", content: m.response });
  });
  switchMode("chat");
}

async function deleteAllHistory() {
  if (!confirm("Delete all history?")) return;
  try {
    const res = await fetch(`${API}/delete-history`, { method: "POST", headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: currentUser }) });
    const data = await res.json();
    if (data.success) { alert("Deleted"); document.getElementById('historyModal').style.display = 'none'; newChat(); }
    else alert("Failed");
  } catch(e) { alert("Error"); }
}

function saveGeneratedImage() {
  if (!currentGeneratedImage) { alert("No image"); return; }
  const link = document.createElement('a');
  link.href = currentGeneratedImage;
  link.download = `bhartnix_ai_${Date.now()}.png`;
  link.click();
}

async function runTranslate() {
  const input = document.getElementById("translateInput").value.trim();
  const source = document.getElementById("translateSource").value;
  const target = document.getElementById("translateTarget").value;
  if (!input) return;
  const resultBox = document.getElementById("translateResult");
  resultBox.textContent = "Translating...";
  try {
    const res = await fetch(`${API}/sarvam/translate`, { method: "POST", headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input, source, target }) });
    const data = await res.json();
    resultBox.textContent = data.translated_text || data.error || "Error";
  } catch(e) { resultBox.textContent = "Error"; }
}

async function runTransliterate() {
  const input = document.getElementById("translitInput").value.trim();
  const source = document.getElementById("translitSource").value;
  const target = document.getElementById("translitTarget").value;
  if (!input) return;
  const resultBox = document.getElementById("translitResult");
  resultBox.textContent = "Processing...";
  try {
    const res = await fetch(`${API}/sarvam/transliterate`, { method: "POST", headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input, source, target }) });
    const data = await res.json();
    resultBox.textContent = data.transliterated_text || data.error || "Error";
  } catch(e) { resultBox.textContent = "Error"; }
}

let isRecording = false, recognition = null;
function toggleMic() { isRecording ? stopMic() : startMic(); }
function startMic() {
  if (!('webkitSpeechRecognition' in window)) { alert("Mic not supported"); return; }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.lang = selectedLang || 'hi-IN';
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.onstart = () => {
    isRecording = true;
    const btn = document.getElementById("micBtn");
    btn.classList.add("recording");
    btn.textContent = "⏹️";
  };
  recognition.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    document.getElementById("chatInput").value = transcript;
    stopMic();
    lastInputWasMic = true;
    sendChat();
  };
  recognition.onerror = () => stopMic();
  recognition.onend = () => stopMic();
  recognition.start();
}
function stopMic() {
  isRecording = false;
  const btn = document.getElementById("micBtn");
  if (btn) { btn.classList.remove("recording"); btn.textContent = "၊၊||၊"; }
  if (recognition) { recognition.stop(); recognition = null; }
}

async function runImageGen() {
  const input = document.getElementById("imageInput");
  const prompt = input.value.trim();
  const saveBtn = document.getElementById("saveImageBtn");
  if (saveBtn) saveBtn.style.display = "none";
  currentGeneratedImage = null;
  if (!prompt) {
    const resultBox = document.getElementById("imageResult");
    resultBox.innerHTML = "⚠️ Enter prompt";
    setTimeout(() => resultBox.innerHTML = "Image will appear here", 2000);
    return;
  }
  const resultBox = document.getElementById("imageResult");
  resultBox.innerHTML = `<div class="typing-indicator"><span></span><span></span><span></span></div><p>Generating...</p>`;
  try {
    const res = await fetch(`${API}/generate-image`, { method: "POST", headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, username: currentUser }) });
    const data = await res.json();
    if (data.error) { resultBox.innerHTML = `❌ ${data.error}`; return; }
    if (data.image) {
      currentGeneratedImage = `data:image/jpeg;base64,${data.image}`;
      resultBox.innerHTML = `<img src="${currentGeneratedImage}" style="max-width:100%; max-height:300px; border-radius:12px;" onclick="window.open(this.src)"><p>Click to enlarge</p>`;
      if (saveBtn) saveBtn.style.display = "flex";
    } else if (data.image_url) {
      currentGeneratedImage = data.image_url;
      resultBox.innerHTML = `<img src="${currentGeneratedImage}" style="max-width:100%;" onclick="window.open(this.src)">`;
      if (saveBtn) saveBtn.style.display = "flex";
    } else resultBox.innerHTML = "Failed";
    input.value = "";
  } catch(e) { resultBox.innerHTML = "Server error"; }
}

let isTranslateRecording = false, translateRecognition = null;
function toggleTranslateMic() { isTranslateRecording ? stopTranslateMic() : startTranslateMic(); }
function startTranslateMic() {
  if (!('webkitSpeechRecognition' in window)) { alert("Mic not supported"); return; }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  translateRecognition = new SpeechRecognition();
  translateRecognition.lang = document.getElementById("translateSource").value || 'hi-IN';
  translateRecognition.onstart = () => {
    isTranslateRecording = true;
    const btn = document.getElementById("micBtnTranslate");
    if (btn) { btn.style.background = "#e05c5c"; btn.textContent = "⏹️"; }
  };
  translateRecognition.onresult = (e) => {
    document.getElementById("translateInput").value = e.results[0][0].transcript;
    stopTranslateMic();
    setTimeout(() => runTranslate(), 100);
  };
  translateRecognition.onerror = () => stopTranslateMic();
  translateRecognition.onend = () => stopTranslateMic();
  translateRecognition.start();
}
function stopTranslateMic() {
  isTranslateRecording = false;
  const btn = document.getElementById("micBtnTranslate");
  if (btn) { btn.style.background = ""; btn.textContent = "🎤"; }
  if (translateRecognition) { translateRecognition.stop(); translateRecognition = null; }
}

let isTransliterateRecording = false, transliterateRecognition = null;
function toggleTransliterateMic() { isTransliterateRecording ? stopTransliterateMic() : startTransliterateMic(); }
function startTransliterateMic() {
  if (!('webkitSpeechRecognition' in window)) { alert("Mic not supported"); return; }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  transliterateRecognition = new SpeechRecognition();
  transliterateRecognition.lang = document.getElementById("translitSource").value || 'hi-IN';
  transliterateRecognition.onstart = () => {
    isTransliterateRecording = true;
    const btn = document.getElementById("micBtnTransliterate");
    if (btn) { btn.style.background = "#e05c5c"; btn.textContent = "⏹️"; }
  };
  transliterateRecognition.onresult = (e) => {
    document.getElementById("translitInput").value = e.results[0][0].transcript;
    stopTransliterateMic();
    setTimeout(() => runTransliterate(), 100);
  };
  transliterateRecognition.onerror = () => stopTransliterateMic();
  transliterateRecognition.onend = () => stopTransliterateMic();
  transliterateRecognition.start();
}
function stopTransliterateMic() {
  isTransliterateRecording = false;
  const btn = document.getElementById("micBtnTransliterate");
  if (btn) { btn.style.background = ""; btn.textContent = "🎤"; }
  if (transliterateRecognition) { transliterateRecognition.stop(); transliterateRecognition = null; }
}

window.onload = init;