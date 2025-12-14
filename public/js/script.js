console.log("✅ script.js loaded");

// =====================================
// 🟢 التسجيل
// =====================================
const registerForm = document.getElementById("registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", async e => {
    e.preventDefault();
    const username = document.getElementById("newUsername").value.trim();
    const password = document.getElementById("newPassword").value.trim();
    if (!username || !password) return alert("⚠️ يرجى إدخال جميع البيانات");

    try {
      const res = await fetch("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "حدث خطأ أثناء التسجيل");

      localStorage.setItem("token", data.token);
      localStorage.setItem("currentUser", JSON.stringify({ username }));

      alert("✅ تم التسجيل بنجاح!");
      window.location.href = "dashboard.html";
    } catch (err) { alert("❌ " + err.message); }
  });
}

// =====================================
// 🔵 تسجيل الدخول
// =====================================
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async e => {
    e.preventDefault();
    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value.trim();
    if (!username || !password) return alert("⚠️ أدخل البيانات كاملة");

    try {
      const res = await fetch("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "بيانات غير صحيحة");

      localStorage.setItem("token", data.token);
      localStorage.setItem("currentUser", JSON.stringify({ username }));

      window.location.href = "dashboard.html";
    } catch (err) { alert("❌ " + err.message); }
  });
}
