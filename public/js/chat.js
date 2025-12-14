// public/js/chat.js (واجهة الشات — تعتمد على دوال crypto.js)
console.log("✅ chat.js loaded");

// ====== socket & state ======
const socket = io(); // uses same origin
let selectedUser = null;
const currentUserData = JSON.parse(localStorage.getItem("currentUser")) || null;
let messageInput, chatBox;

// set CURRENT_USERNAME from stored currentUser (or from localStorage username)
if (currentUserData && currentUserData.username) {
  window.CURRENT_USERNAME = currentUserData.username;
  localStorage.setItem("username", window.CURRENT_USERNAME);
}
if (!window.CURRENT_USERNAME) {
  // will be prompted by initKeys when needed
}

// قائمة المستخدمين المتصلة
let onlineUsersList = [];

const token = currentUserData?.token || localStorage.getItem("token") || null;

// If we already know the user, register with socket (server expects 'register')
if (currentUserData && currentUserData.username) {
  socket.emit("register", currentUserData.username);
}

socket.on("connect", () => {
  console.log("🟢 Connected to Socket.io server");
  // ensure keys and upload public key
  ensureKeysReady({ socket, upload: true }).catch(err => console.warn("ensureKeysReady error:", err));
});
socket.on("connect_error", (err) => console.error("🔴 Connection failed:", err));

// استقبال تحديث قائمة الأونلاين وتحديث الواجهة
socket.on("onlineUsers", (users) => {
  onlineUsersList = (users || []).filter(u => u.username !== window.CURRENT_USERNAME);
  const usersList = document.getElementById("usersList");
  if (!usersList) return;
  usersList.innerHTML =
    (onlineUsersList.length
      ? onlineUsersList.map(u => `
      <div class="user-item" data-user='${JSON.stringify(u)}'>
        💬 ${u.username}
      </div>`).join("")
      : `<div class="user-item">لا يوجد مستخدمين حالياً</div>`);
  document.querySelectorAll(".user-item").forEach((item) => {
    item.addEventListener("click", () => {
      const user = JSON.parse(item.dataset.user);
      startPrivateChat(user);
    });
  });
});

// ====== عرض رسالة في الدوم ======
function addMessage(msg) {
  // normalize sender/content/time fields (msg may come decrypted or be a plain object)
  const sender = msg.sender || msg.from || msg.sender_username || msg.username || "unknown";
  const content = msg.content || msg.text || msg.message || msg.plain || "[no content]";
  const time = msg.time || msg.created_at || msg.timeSent || "";

  const messageElement = document.createElement("div");
  messageElement.classList.add("msg");
  messageElement.classList.add(sender === window.CURRENT_USERNAME ? "me" : "other");
  messageElement.innerHTML = `
    <div class="sender">${sender}</div>
    <div class="text">${content}</div>
    <div class="time">${time}</div>
  `;
  chatBox.appendChild(messageElement);
  chatBox.scrollTop = chatBox.scrollHeight;
}

// ====== إرسال رسالة خاصة أو عامة (يستخدم sendEncryptedMessage من crypto.js) ======
async function sendMessage() {
  const text = messageInput.value.trim();
  if (!text) return;

  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  if (selectedUser) {
    // رسالة خاصة مشفّرة للمستخدم الواحد
    try {
      const payload = await window.sendEncryptedMessage(selectedUser.username, text);
      // payload has { to, from, content, iv, time }
      console.log(">>> emitting encrypted payload to server:", payload);
      socket.emit("sendMessage", payload);
      // show plaintext locally (we display plaintext since sender has the plaintext)
      addMessage({ sender: window.CURRENT_USERNAME, content: text, time, private: true, receiver: selectedUser.username });
    } catch (err) {
      console.error("Failed to send encrypted private msg:", err);
      alert("فشل إرسال الرسالة الخاصة المشفّرة.");
    }
  } else {
    // رسالة عامة => نُشفّرها لكل مستخدم أونلاين
    if (onlineUsersList.length === 0) {
      addMessage({ sender: window.CURRENT_USERNAME, content: text, time, private: false, receiver: null });
      messageInput.value = "";
      return;
    }

    addMessage({ sender: window.CURRENT_USERNAME, content: text, time, private: false, receiver: null });

    const sendPromises = onlineUsersList.map(async (u) => {
      try {
        const payload = await window.sendEncryptedMessage(u.username, text);
        console.log(`>>> emitting encrypted broadcast payload to ${u.username}:`, payload);
        socket.emit("sendMessage", payload);
      } catch (err) {
        console.warn(`Failed to send encrypted broadcast to ${u.username}:`, err);
      }
    });

    await Promise.all(sendPromises);
  }

  messageInput.value = "";
}

// استقبال رسائل عامة ومشفّرة (newMessage) أو incomingMessage (مباشر)
socket.on("newMessage", async (msg) => {
  // إذا الرسالة مشفّرة وموجهة لك أو غير موجهة (عام) فـ onIncomingMessage يتعامل معها
  if (msg.content && msg.iv && (msg.to === window.CURRENT_USERNAME || !msg.to)) {
    console.log("<<< newMessage (encrypted?) received:", msg);
    await window.onIncomingMessage(msg, addMessage);
  } else {
    if (!msg.private || (msg.sender === window.CURRENT_USERNAME || msg.receiver === window.CURRENT_USERNAME)) {
      addMessage(msg);
    }
  }
});

socket.on("incomingMessage", async (payload) => {
  console.log("<<< incoming raw payload:", payload);
  if (payload) {
    await window.onIncomingMessage(payload, addMessage);
  }
});

// ==== init UI ====
async function initChat() {
  chatBox = document.getElementById("chatBox");
  const sendBtn = document.getElementById("sendBtn");
  messageInput = document.getElementById("messageInput");
  const logoutBtn = document.getElementById("logoutBtn");
  const currentUserSpan = document.getElementById("currentUser");

  // if currentUserData saved in localStorage, use it; else redirect to login page
  if (!currentUserData && !localStorage.getItem("username")) return window.location.href = "index.html";

  if (currentUserSpan) currentUserSpan.textContent = `👋 ${localStorage.getItem("username")}`;

  // load message history for this user (sent or received)
  try {
    if (!window.CURRENT_USERNAME) {
      console.warn("No username available for loading history");
    } else {
      const headers = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      // endpoint: GET /api/messages/user/:username
      const res = await fetch(`/api/messages/user/${encodeURIComponent(window.CURRENT_USERNAME)}`, { headers });
      if (!res.ok) {
        console.warn("History fetch returned", res.status, "falling back to /api/messages");
        // fallback to older endpoint if server has it
        const fallback = await fetch("/api/messages");
        const fallbackData = await fallback.json();
        fallbackData.forEach(addMessage);
      } else {
        const rows = await res.json();
        // rows are DB rows: { sender_username, recipient_username, ciphertext, iv, created_at, ... }
        for (const r of rows) {
          // transform to the shape expected by onIncomingMessage: { from, content, iv, time }
          const shaped = {
            from: r.sender_username,
            content: r.ciphertext || r.content,
            iv: r.iv || r.iv_base64,
            time: new Date(r.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          };
          // decrypt & display
          try {
            await window.onIncomingMessage(shaped, addMessage);
          } catch (err) {
            console.warn("Failed to decrypt/display history row:", err);
            // show a placeholder if decryption fails
            addMessage({ sender: shaped.from, content: "[رسالة مشفرة - فشل فك التشفير]", time: shaped.time });
          }
        }
      }
    }
  } catch (err) {
    console.error("❌ Error loading messages:", err);
  }

  sendBtn.addEventListener("click", sendMessage);
  messageInput.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } });

  logoutBtn.addEventListener("click", () => { localStorage.removeItem("currentUser"); localStorage.removeItem("username"); window.location.href = "index.html"; });
}

function startPrivateChat(user) {
  selectedUser = user;
  document.getElementById("chatTitle").textContent = `💬 محادثة خاصة مع ${user.username}`;
  chatBox.innerHTML = "";
}

document.addEventListener("DOMContentLoaded", async () => {
  try {
    await ensureKeysReady({ socket, upload: true });
  } catch (err) {
    console.warn("initKeys failed:", err);
  }
  initChat();
});
