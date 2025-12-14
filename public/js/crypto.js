// public/js/crypto.js
// 🔐 دوال التشفير العامة (باستخدام IndexedDB لتخزين المفاتيح)
// يتم تعريف المتغيرات والدوال على النطاق العام لتُستخدم من ملف chat.js

console.log("🔐 crypto.js loaded");

// ---- الحالة العامة ----
window.identityKeyPair = null;
window.CURRENT_USERNAME = window.CURRENT_USERNAME || localStorage.getItem("username") || null;

// ---- دوال المساعدة للتحويل بين base64 و ArrayBuffer ----
window.ab2b64 = function(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
};

window.b642ab = function(b64) {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr.buffer;
};

// ---- دوال إنشاء المفاتيح والتشفير باستخدام ECDH / AES-GCM ----
window.generateECDHKeys = async function() {
  return await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey"]
  );
};

// تصدير المفتاح العام بصيغة base64
window.exportPublicKeyBase64 = async function(publicKey) {
  const spki = await crypto.subtle.exportKey("spki", publicKey);
  return ab2b64(spki);
};

// استيراد المفتاح العام من base64
window.importPublicKeyFromBase64 = async function(b64) {
  const spki = b642ab(b64);
  return await crypto.subtle.importKey(
    "spki",
    spki,
    { name: "ECDH", namedCurve: "P-256" },
    true,
    []
  );
};

// اشتقاق مفتاح AES مشترك من المفتاح الخاص والمفتاح العام للطرف الآخر
window.deriveAESKey = async function(privateKey, otherPublicKey) {
  return await crypto.subtle.deriveKey(
    { name: "ECDH", public: otherPublicKey },
    privateKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

// تشفير رسالة نصية باستخدام مفتاح AES
window.encryptMessage = async function(aesKey, plainText) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // توليد IV عشوائي
  const enc = new TextEncoder();
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    enc.encode(plainText)
  );
  return { ciphertext: new Uint8Array(ciphertext), iv };
};

// فك تشفير الرسالة باستخدام مفتاح AES و IV
window.decryptMessage = async function(aesKey, ciphertext, iv) {
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    aesKey,
    ciphertext
  );
  return new TextDecoder().decode(plainBuf);
};

// ---- دوال المساعدة الخاصة بـ IndexedDB لتخزين المفاتيح ----
window.openDB = function(dbName = "e2ee-db", storeName = "keys") {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(storeName)) {
        db.createObjectStore(storeName);
      }
    };
    req.onsuccess = () => resolve({ db: req.result, storeName });
    req.onerror = () => reject(req.error);
  });
};

// حفظ بيانات داخل قاعدة IndexedDB
window.idbPut = async function(key, value) {
  const { db, storeName } = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value, key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
};

// استرجاع بيانات من IndexedDB
window.idbGet = async function(key) {
  const { db, storeName } = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => { db.close(); resolve(req.result); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
};

// حفظ زوج المفاتيح (العام والخاص) داخل IndexedDB
window.saveKeyPairToIDB = async function(keyPair) {
  const privDer = await crypto.subtle.exportKey("pkcs8", keyPair.privateKey);
  const pubSpki = await crypto.subtle.exportKey("spki", keyPair.publicKey);
  await idbPut("privateKey", ab2b64(privDer));
  await idbPut("publicKey", ab2b64(pubSpki));
};

// تحميل واسترجاع المفاتيح من قاعدة IndexedDB
window.loadKeyPairFromIDB = async function() {
  const storedPrivB64 = await idbGet("privateKey");
  const storedPubB64 = await idbGet("publicKey");
  if (!storedPrivB64 || !storedPubB64) return null;

  const privBuf = b642ab(storedPrivB64);
  const publicKey = await importPublicKeyFromBase64(storedPubB64);
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    privBuf,
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey"]
  );
  return { privateKey, publicKey };
};

// ---- تهيئة المفاتيح ورفع المفتاح العام للسيرفر ----
window.initKeys = async function() {
  if (!window.CURRENT_USERNAME) {
    window.CURRENT_USERNAME = prompt("اكتب اسم المستخدم الخاص بك:");
    if (!window.CURRENT_USERNAME) throw new Error("username required");
    localStorage.setItem("username", window.CURRENT_USERNAME);
  }

  const loaded = await loadKeyPairFromIDB();
  if (loaded) {
    window.identityKeyPair = loaded;
    console.log("🔑 تم استرجاع المفاتيح من IndexedDB");
    return;
  }

  window.identityKeyPair = await generateECDHKeys();
  await saveKeyPairToIDB(window.identityKeyPair);
  console.log("🔑 تم إنشاء مفاتيح جديدة وحفظها في IndexedDB");
};

// رفع المفتاح العام للسيرفر لتخزينه
window.uploadPublicKey = async function() {
  if (!window.identityKeyPair) throw new Error("identityKeyPair not ready");
  const pubSpkiB64 = await exportPublicKeyBase64(window.identityKeyPair.publicKey);

  const endpoints = ["/api/uploadKey", "/api/saveUserKey"];
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: window.CURRENT_USERNAME,
          publicKeyBase64: pubSpkiB64,
        }),
      });
      if (res.ok) {
        console.log(`📤 تم رفع المفتاح العام إلى ${ep}`);
        return;
      } else {
        console.warn(`رفع المفتاح إلى ${ep} أرجع الحالة ${res.status}`);
      }
    } catch (err) {
      console.warn(`فشل رفع المفتاح إلى ${ep}:`, err);
    }
  }
  console.warn("تعذر رفع المفتاح العام إلى الخادم (تمت تجربة جميع النقاط).");
};

// ---- التأكد من جاهزية المفاتيح قبل الإرسال ----
window.ensureKeysReady = async function({ socket = null, upload = true } = {}) {
  if (!window.identityKeyPair) {
    await initKeys();
    if (upload) {
      await uploadPublicKey().catch(err => console.warn("خطأ أثناء رفع المفتاح العام:", err));
    }
    if (socket && socket.connected) {
      socket.emit("register", window.CURRENT_USERNAME);
    }
  } else {
    if (socket && socket.connected) {
      socket.emit("register", window.CURRENT_USERNAME);
    }
  }
};

// إرسال رسالة مشفرة بأمان بعد التأكد من وجود المفاتيح
window.sendEncryptedMessageSafe = async function(toUsername, plainText, opts = {}) {
  try {
    await ensureKeysReady(opts);
    return await sendEncryptedMessage(toUsername, plainText);
  } catch (err) {
    console.error("sendEncryptedMessageSafe error:", err);
    throw err; 
  }
};

// ---- إرسال رسالة مشفرة (إنشاء البيانات المطلوبة وإرجاعها) ----
window.sendEncryptedMessage = async function(toUsername, plainText) {
  const res = await fetch(`/api/userKey/${encodeURIComponent(toUsername)}`);
  if (!res.ok) throw new Error("فشل في جلب المفتاح العام للمستلم");
  const { publicKeyBase64 } = await res.json();
  const receiverPub = await importPublicKeyFromBase64(publicKeyBase64);

  const aesKey = await deriveAESKey(window.identityKeyPair.privateKey, receiverPub);

  const { ciphertext, iv } = await encryptMessage(aesKey, plainText);

  const payload = {
    to: toUsername,
    from: window.CURRENT_USERNAME,
    content: ab2b64(ciphertext.buffer),
    iv: ab2b64(iv.buffer),
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };

  // إرجاع الرسالة (ليتم إرسالها من chat.js)
  return payload;
};

// ---- استقبال رسالة مشفرة وفك تشفيرها وعرضها ----
window.onIncomingMessage = async function(msg, displayFn) {
  try {
    if (!msg.content || !msg.iv) {
      // رسالة غير مشفرة
      if (typeof displayFn === "function") displayFn(msg);
      return;
    }

    const res = await fetch(`/api/userKey/${encodeURIComponent(msg.from)}`);
    if (!res.ok) throw new Error("فشل في جلب المفتاح العام للمرسل");
    const { publicKeyBase64 } = await res.json();
    const senderPub = await importPublicKeyFromBase64(publicKeyBase64);

    const aesKey = await deriveAESKey(window.identityKeyPair.privateKey, senderPub);

    const ciphertextBuf = b642ab(msg.content);
    const ivBuf = b642ab(msg.iv);

    const plainText = await decryptMessage(
      aesKey,
      new Uint8Array(ciphertextBuf),
      new Uint8Array(ivBuf)
    );

    if (typeof displayFn === "function") {
      displayFn({
        sender: msg.from,
        content: plainText,
        time: msg.time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        private: true,
        receiver: window.CURRENT_USERNAME
      });
    }
  } catch (err) {
    console.error("فشل في فك تشفير/عرض الرسالة المستلمة:", err);
    if (typeof displayFn === "function") {
      displayFn({
        sender: msg.from || "unknown",
        content: "[رسالة مشفرة - فشل فك التشفير]",
        time: msg.time || ""
      });
    }
  }
};
