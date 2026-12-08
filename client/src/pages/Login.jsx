/* Login.jsx - FORMS, EVENT HANDLING, CONTROLLED COMPONENTS.
   "Controlled" = React state holds the input value:
       value={email}  ->  the input shows the state
       onChange       ->  every key press updates the state
   On submit we call POST /api/auth/login, save the JWT and go to the dashboard. */
import { useState, useContext } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { apiFetch } from "../api.js";
import { UserContext } from "../context/UserContext.jsx";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);

  const { user, login } = useContext(UserContext);
  const navigate = useNavigate();

  // Already logged in? Go straight to the dashboard (like redirectIfLoggedIn()).
  if (user) return <Navigate to="/dashboard" />;

  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page

    if (!email.trim() || !password) {
      setIsError(true);
      setMessage("Enter your email and password.");
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch("/auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
      });
      login(data.user, data.token); // Context: save user + JWT for the whole app
      navigate("/dashboard");
    } catch (err) {
      setIsError(true);
      setMessage(err.message); // e.g. "Invalid email or password."
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-card__head">
          <span className="vault-dial"></span>
          <h1>Welcome Back</h1>
          <p>Log in to continue your escape.</p>
        </div>

        {message && (
          <div className={"form-message " + (isError ? "form-message--error" : "form-message--success")}>
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              type="email"
              id="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              type="password"
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
            {loading ? "Logging in…" : "Log In"}
          </button>
        </form>

        <div className="auth-card__foot">
          Don't have an account? <Link to="/signup">Sign Up</Link>
        </div>
      </div>
    </div>
  );
}

export default Login;
