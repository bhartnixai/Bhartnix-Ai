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
let isPremium = false;  // Premium status from backend

// Access Status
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

// Combined function to check both access and premium status
async function checkAccessAndPremium() {
  try {
    // Get premium status from /api/check-limit
    const limitRes = await fetch(`${API}/check-limit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    const limitData = await limitRes.json();
    isPremium = limitData.is_premium || false;
    
    // Get access status from /api/check-access
    const accessRes = await fetch(`${API}/check-access`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    const accessData = await accessRes.json();
    accessStatus = accessData;
    
    updateAccessUI();
  } catch (e) {
    console.error("Check failed:", e);
  }
}

function updateAccessUI() {
  const bar = document.getElementById("limitBar");
  if (!bar) return;
  
  // Case 1: Premium User
  if (isPremium === true) {
    bar.innerHTML = `
      <div style="background:linear-gradient(135deg, #1a2a3a, #0d1c2a); border-radius:16px; padding:12px; text-align:center; border:1px solid gold;">
        <span style="color:gold; font-size:1rem;">👑 PREMIUM MEMBER</span>
        <div style="color:#ccc; font-size:0.7rem; margin-top:4px;">✓ Unlimited Chats</div>
        <div style="color:#ccc; font-size:0.7rem;">✓ Priority Support</div>
      </div>
    `;
    // Enable chat
    document.getElementById("chatInput").disabled = false;
    document.getElementById("sendBtn").disabled = false;
    return;
  }
  
  // Case 2: First Month FREE (New user)
  if (accessStatus.allowed && accessStatus.plan === "first_month_free") {
    bar.innerHTML = `
      <div style="background:linear-gradient(135deg, #005eff, #3dd68c); border-radius:16px; padding:12px; text-align:center; color:white;">
        <span style="font-size:1rem;">🎉 1 MONTH FREE!</span>
        <div style="font-size:0.7rem; margin-top:4px;">${accessStatus.daysLeft} days remaining</div>
        <div style="font-size:0.65rem; margin-top:2px;">After that ₹299 → 3 months FREE</div>
      </div>
    `;
    document.getElementById("chatInput").disabled = false;
    document.getElementById("sendBtn").disabled = false;
    return;
  }
  
  // Case 3: Top-up Active (Paid ₹299)
  if (accessStatus.allowed && accessStatus.plan === "topup_free") {
    bar.innerHTML = `
      <div style="background:linear-gradient(135deg, #1a3a2a, #0d2a1a); border-radius:16px; padding:12px; text-align:center; border:1px solid #3dd68c;">
        <span style="color:#3dd68c; font-size:1rem;">✅ TOP-UP ACTIVE</span>
        <div style="color:#ccc; font-size:0.7rem; margin-top:4px;">${accessStatus.daysLeft} days remaining</div>
        <div style="color:#aaa; font-size:0.65rem;">Paid ₹299 → 3 months FREE</div>
      </div>
    `;
    document.getElementById("chatInput").disabled = false;
    document.getElementById("sendBtn").disabled = false;
    return;
  }
  
  // Case 4: Trial Expired – Need Top-up
  if (accessStatus.needTopup) {
    bar.innerHTML = `
      <div style="background:#2a1a1a; border-radius:16px; padding:12px; text-align:center; border:1px solid #e05c5c;">
        <span style="color:#e05c5c; font-size:1rem;">⚠️ Trial Expired</span>
        <div style="font-size:0.7rem; margin-top:4px;">Pay ₹299 → 3 months FREE</div>
        <button onclick="showTopupDialog()" style="margin-top:8px; width:100%; background:#005eff; color:white; border:none; border-radius:8px; padding:6px; cursor:pointer;">
          🔥 Top-up Now (₹299)
        </button>
      </div>
    `;
    document.getElementById("chatInput").disabled = true;
    document.getElementById("sendBtn").disabled = true;
    return;
  }
  
  // Fallback
  bar.innerHTML = `<div style="background:#1e2535; border-radius:16px; padding:12px; text-align:center;">Loading...</div>`;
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
          addBotMessage("✅ Top-up successful! You have 3 months FREE access.");
          checkAccessAndPremium();
        } else {
          addBotMessage("Payment verification failed. Contact support.");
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
  // Access check
  if (!accessStatus.allowed && !isPremium) {
    if (accessStatus.needTopup) {
      showTopupDialog();
    } else {
      addBotMessage("You don't have access. Please check your plan.");
    }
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
      if (data.reply) {
        addUserMessage(message ? `🖼️ Image\n\n${message}` : `🖼️ Image`);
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
      } else {
        addBotMessage("File not analyzed! try again.");
      }
      removeAttach();
      input.value = "";
      return;
    } catch (err) {
      typing.remove();
      sendBtn.disabled = false;
      addBotMessage("File analysis server error! " + err.message);
      input.value = "";
      removeAttach();
      return;
    }
  }
  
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
    if (!data.reply) {
      addBotMessage("No response received.");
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
  } catch (err) {
    typing.remove();
    addBotMessage("Could not connect to the server");
    console.error(err);
  }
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
  const chatInput = document.getElementById("chatInput");
  chatInput.disabled = false;
  chatInput.placeholder = "Type here";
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
    if (!data.history || data.history.length === 0) {
      html = '<p style="color:#7a8499; text-align:center;">Koi history nahi mili!</p>';
    } else {
      window._historyData = data.history.reverse();
      window._historyData.forEach((session, i) => {
        const firstMsg = session.messages[0];
        const count = session.messages.length;
        html += `<div onclick="loadSession(${i})" style="margin-bottom:12px;padding:12px;background:#1e2535;border:1px solid #2a3347;border-radius:8px;cursor:pointer;">
          <p style="color:#4f8ef7;"><b>💬 ${count} messages</b></p>
          <p>${firstMsg.message.substring(0, 60)}${firstMsg.message.length > 60 ? '...' : ''}</p>
          <small style="color:#7a8499;">${session.started_at}</small>
        </div>`;
      });
    }
    document.getElementById('historyContent').innerHTML = html;
    document.getElementById('historyModal').style.display = 'flex';
  } catch (e) {
    alert('History did not load');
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
    chatHistory.push({ role: "assistant", content: m.response });
  });
  switchMode("chat");
}

async function deleteAllHistory() {
  if (!confirm("⚠️ Saari history delete ho jayegi! Confirm karo?")) return;
  try {
    const res = await fetch(`${API}/delete-history`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser })
    });
    const data = await res.json();
    if (data.success) {
      alert("✅ All history deleted!");
      document.getElementById('historyModal').style.display = 'none';
      newChat();
    } else {
      alert("❌ Delete failed: " + (data.message || "Unknown error"));
    }
  } catch (e) {
    alert("❌ Error: " + e.message);
  }
}

function saveGeneratedImage() {
  if (!currentGeneratedImage) {
    alert("No image to save! Generate an image first.");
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
      .catch(() => alert("❌ Image save nahi hui! Right-click karke save karo."));
  } else {
    alert("❌ Cannot save this image format.");
  }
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
  } catch (e) {
    resultBox.textContent = "Error: " + e.message;
  }
}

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

async function runImageGen() {
  const input = document.getElementById("imageInput");
  const prompt = input.value.trim();
  const saveBtn = document.getElementById("saveImageBtn");
  if (saveBtn) saveBtn.style.display = "none";
  currentGeneratedImage = null;
  if (!prompt) {
    const resultBox = document.getElementById("imageResult");
    resultBox.innerHTML = "⚠️ Type first!";
    resultBox.style.color = "#e05c5c";
    setTimeout(() => {
      resultBox.innerHTML = "🖼️ Image will appear here";
      resultBox.style.color = "";
    }, 2000);
    return;
  }
  const resultBox = document.getElementById("imageResult");
  resultBox.innerHTML = `<div style="text-align:center"><div class="typing-indicator" style="margin:0 auto"><span></span><span></span><span></span></div><p style="margin-top:8px;">Generating image...</p></div>`;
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
    if (data.image) {
      currentGeneratedImage = `data:image/jpeg;base64,${data.image}`;
      resultBox.innerHTML = `<div style="text-align:center"><img src="${currentGeneratedImage}" style="max-width:100%; max-height:300px; border-radius:12px; cursor:pointer;" onclick="window.open(this.src, '_blank')"><p>✨ Click image to enlarge</p></div>`;
      if (saveBtn) saveBtn.style.display = "flex";
    } else if (data.image_url) {
      currentGeneratedImage = data.image_url;
      resultBox.innerHTML = `<div style="text-align:center"><img src="${currentGeneratedImage}" style="max-width:100%; max-height:300px; border-radius:12px; cursor:pointer;" onclick="window.open(this.src, '_blank')" onerror="this.style.display='none'; this.nextElementSibling.style.display='block'"><p style="display:none;">❌ Image not loaded</p><p>✨ Click image to enlarge</p></div>`;
      if (saveBtn) saveBtn.style.display = "flex";
    } else {
      resultBox.innerHTML = "❌ Image not generated. Try again!";
    }
    input.value = "";
  } catch (e) {
    resultBox.innerHTML = `❌ Server error: ${e.message}`;
  }
}

let isTranslateRecording = false;
let translateRecognition = null;

function toggleTranslateMic() {
  if (isTranslateRecording) stopTranslateMic();
  else startTranslateMic();
}

function startTranslateMic() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    alert("Your browser doesn't support voice input! Use Chrome.");
    return;
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  translateRecognition = new SpeechRecognition();
  const sourceLang = document.getElementById("translateSource").value;
  translateRecognition.lang = sourceLang || 'hi-IN';
  translateRecognition.continuous = false;
  translateRecognition.interimResults = false;
  translateRecognition.onstart = () => {
    isTranslateRecording = true;
    const btn = document.getElementById("micBtnTranslate");
    if (btn) {
      btn.style.background = "#e05c5c";
      btn.style.color = "white";
      btn.textContent = "⏹️";
    }
  };
  translateRecognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    document.getElementById("translateInput").value = transcript;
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
  if (btn) {
    btn.style.background = "";
    btn.style.color = "";
    btn.textContent = "၊၊||၊";
  }
  if (translateRecognition) {
    translateRecognition.stop();
    translateRecognition = null;
  }
}

let isTransliterateRecording = false;
let transliterateRecognition = null;

function toggleTransliterateMic() {
  if (isTransliterateRecording) stopTransliterateMic();
  else startTransliterateMic();
}

function startTransliterateMic() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    alert("Your browser doesn't support voice input! Use Chrome.");
    return;
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  transliterateRecognition = new SpeechRecognition();
  const sourceLang = document.getElementById("translitSource").value;
  transliterateRecognition.lang = sourceLang || 'hi-IN';
  transliterateRecognition.continuous = false;
  transliterateRecognition.interimResults = false;
  transliterateRecognition.onstart = () => {
    isTransliterateRecording = true;
    const btn = document.getElementById("micBtnTransliterate");
    if (btn) {
      btn.style.background = "#e05c5c";
      btn.style.color = "white";
      btn.textContent = "⏹️";
    }
  };
  transliterateRecognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    document.getElementById("translitInput").value = transcript;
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
  if (btn) {
    btn.style.background = "";
    btn.style.color = "";
    btn.textContent = "၊၊||၊";
  }
  if (transliterateRecognition) {
    transliterateRecognition.stop();
    transliterateRecognition = null;
  }
}

window.onload = init;