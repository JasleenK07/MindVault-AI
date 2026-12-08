/* ==========================================================================
   auth.js — signup + login form handling only.
   Session helpers (requireAuth, logout, etc.) live in app.js since
   they're shared by every page, not just these two forms.
   ========================================================================== */

function showMessage(el, text, type) {
  el.textContent = text;
  el.className = "form-message " + (type === "error" ? "form-message--error" : "form-message--success");
  el.hidden = false;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* classic for loop: scan a string and count digit characters */
function countDigits(str) {
  let count = 0;
  for (let i = 0; i < str.length; i++) {
    if (str[i] >= "0" && str[i] <= "9") count++;
  }
  return count;
}

/* function expression (assigned to a const) rather than a declaration */
const isStrongPassword = function (pwd) {
  return pwd.length >= 8 && countDigits(pwd) > 0;
};

/* Live strength note under the signup password field. Purely advisory —
   it never blocks submission, it just uses createElement + DOM
   traversal to insert one small hint element the first time it's needed. */
function attachPasswordStrengthHint(inputEl) {
  inputEl.addEventListener("keyup", (event) => {
    let hintEl = inputEl.parentElement.querySelector(".password-hint");
    if (!hintEl) {
      hintEl = document.createElement("small");
      hintEl.className = "password-hint";
      inputEl.insertAdjacentElement("afterend", hintEl);
    }
    const pwd = event.target.value;
    if (!pwd) {
      hintEl.textContent = "";
      return;
    }
    hintEl.textContent = isStrongPassword(pwd)
      ? "Good — that's a solid password."
      : `${pwd.length}/8 characters, ${countDigits(pwd)} digit(s). Aim for 8+ with a number.`;
  });
}

function initSignupForm() {
  redirectIfLoggedIn();
  const form = document.getElementById("signup-form");
  const msg = document.getElementById("form-message");
  if (!form) return;

  const passwordInput = document.getElementById("password");
  attachPasswordStrengthHint(passwordInput);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const confirm = document.getElementById("confirm").value;

    if (!name || !email || !password || !confirm) {
      showMessage(msg, "All fields are required.", "error");
      return;
    }
    if (!EMAIL_RE.test(email)) {
      showMessage(msg, "Enter a valid email address.", "error");
      return;
    }
    if (password.length < 6) {
      showMessage(msg, "Password must be at least 6 characters.", "error");
      return;
    }
    if (password !== confirm) {
      showMessage(msg, "Passwords do not match.", "error");
      return;
    }

    const result = await registerUser({ name, email, password }); // POST /api/auth/register
    if (!result.ok) {
      showMessage(msg, result.error, "error");
      return;
    }

    showMessage(msg, "Account created. Redirecting to login…", "success");
    showToast(`Welcome to MindVault, ${name.split(" ")[0]}.`, "success");
    form.reset();
    setTimeout(() => (window.location.href = "login.html"), 1000);
  });
}

function initLoginForm() {
  redirectIfLoggedIn();
  const form = document.getElementById("login-form");
  const msg = document.getElementById("form-message");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !password) {
      showMessage(msg, "Enter your email and password.", "error");
      return;
    }

    const result = await validateLogin(email, password); // POST /api/auth/login
    if (!result.ok) {
      showMessage(msg, result.error, "error");
      return;
    }

    setCurrentUser(result.user, result.token); // store the JWT + profile
    showMessage(msg, "Welcome back. Entering the vault…", "success");
    showToast("Logged in successfully.", "success");
    setTimeout(() => (window.location.href = "dashboard.html"), 600);
  });
}

/* Auto-start whichever form exists on the page (replaces the old inline
   <script>initLoginForm();</script> tags, which a Content-Security-Policy blocks). */
document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("signup-form")) initSignupForm();
  if (document.getElementById("login-form")) initLoginForm();
});
