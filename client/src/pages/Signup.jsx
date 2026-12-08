/* Signup.jsx - FORMS, EVENT HANDLING, CONTROLLED COMPONENTS.
   All four inputs live in ONE state object: form = { name, email, password, confirm }.
   One handleChange() updates whichever input was typed in (using its "name").
   On submit we call POST /api/auth/register (bcrypt hashing happens on the server). */
import { useState, useContext } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { apiFetch } from "../api.js";
import { UserContext } from "../context/UserContext.jsx";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Signup() {
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);

  const { user } = useContext(UserContext);
  const navigate = useNavigate();

  if (user) return <Navigate to="/dashboard" />;

  // One change handler for all inputs: e.target.name tells us which field changed
  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function showError(text) {
    setIsError(true);
    setMessage(text);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const { name, email, password, confirm } = form;

    // Same checks as the old auth.js (the server checks again with express-validator)
    if (!name.trim() || !email.trim() || !password || !confirm) return showError("All fields are required.");
    if (!EMAIL_RE.test(email.trim())) return showError("Enter a valid email address.");
    if (password.length < 6) return showError("Password must be at least 6 characters.");
    if (password !== confirm) return showError("Passwords do not match.");

    setLoading(true);
    try {
      await apiFetch("/auth/register", {
        method: "POST",
        body: { name: name.trim(), email: email.trim(), password },
      });
      setIsError(false);
      setMessage("Account created. Redirecting to login…");
      setTimeout(() => navigate("/login"), 1000);
    } catch (err) {
      showError(err.message); // e.g. "An account with this email already exists."
    } finally {
      setLoading(false);
    }
  }

  // Live password hint - changes on every key press because it reads the state
  const digits = form.password.replace(/[^0-9]/g, "").length;
  let hint = "";
  if (form.password) {
    hint = form.password.length >= 8 && digits > 0
      ? "Good — that's a solid password."
      : `${form.password.length}/8 characters, ${digits} digit(s). Aim for 8+ with a number.`;
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-card__head">
          <span className="vault-dial"></span>
          <h1>Create Your Account</h1>
          <p>Register to enter the vault network.</p>
        </div>

        {message && (
          <div className={"form-message " + (isError ? "form-message--error" : "form-message--success")}>
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="name">Full Name</label>
            <input type="text" id="name" name="name" autoComplete="name" value={form.name} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input type="email" id="email" name="email" autoComplete="email" value={form.email} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input type="password" id="password" name="password" autoComplete="new-password" value={form.password} onChange={handleChange} />
            {hint && <small className="password-hint">{hint}</small>}
          </div>
          <div className="field">
            <label htmlFor="confirm">Confirm Password</label>
            <input type="password" id="confirm" name="confirm" autoComplete="new-password" value={form.confirm} onChange={handleChange} />
          </div>
          <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
            {loading ? "Creating account…" : "Create Account"}
          </button>
        </form>

        <div className="auth-card__foot">
          Already have an account? <Link to="/login">Log In</Link>
        </div>
      </div>
    </div>
  );
}

export default Signup;
