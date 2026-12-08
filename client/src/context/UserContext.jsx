/* UserContext.jsx - CONTEXT API for the logged-in user.

   Without Context we would have to pass "user" as a prop from App to every
   page, then to Navbar, then to its children... (props drilling).
   With Context: UserProvider keeps the user ONCE, and any component can get
   it with   const { user } = useContext(UserContext);   */
import { createContext, useState, useEffect } from "react";
import { apiFetch, getToken, getSavedUser, saveSession, clearSession } from "../api.js";

export const UserContext = createContext(null);

export function UserProvider({ children }) {
  // Start with the user saved in localStorage (so a refresh does not log you out)
  const [user, setUser] = useState(getSavedUser());
  const [checking, setChecking] = useState(true); // true while we ask the server

  // useEffect + API call: when the app opens, ask the server "is this token still valid?"
  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    apiFetch("/auth/me") // protected route -> needs the JWT
      .then((data) => {
        saveSession(data.user);
        setUser(data.user);
      })
      .catch(() => {
        clearSession();
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, []); // [] = run only once, when the app starts

  function login(newUser, token) {
    saveSession(newUser, token);
    setUser(newUser);
  }

  function logout() {
    clearSession();
    sessionStorage.clear(); // same as the old logout() in app.js
    setUser(null);
  }

  return (
    <UserContext.Provider value={{ user, checking, login, logout }}>
      {children}
    </UserContext.Provider>
  );
}
