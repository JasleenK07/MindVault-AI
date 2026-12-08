/* Navbar.jsx - COMPONENT + FRAGMENT + CONTEXT.
   Shown on every React page. It reads the user from UserContext
   (no props needed), so it can show "Hey, Riya" and the Logout button. */
import { useContext } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { UserContext } from "../context/UserContext.jsx";

function Navbar() {
  const { user, logout } = useContext(UserContext);
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <nav className="navbar">
      <div className="container">
        <Link className="brand" to="/dashboard">
          <span className="vault-dial"></span>MindVault <span className="sub">AI</span>
        </Link>

        {user ? (
          // Fragment <>...</> : groups two elements without adding an extra <div>
          <>
            <ul className="nav-links">
              <li><NavLink to="/dashboard">Dashboard</NavLink></li>
              <li><NavLink to="/rooms">Rooms</NavLink></li>
              {/* These two pages are still the original HTML pages */}
              <li><a href="/leaderboard.html">Leaderboard</a></li>
              <li><a href="/profile.html">Profile</a></li>
              {user.role === "admin" && <li><a href="/admin.html">Admin</a></li>}
            </ul>
            <div className="nav-actions">
              <span className="nav-user">Hey, <strong>{user.name.split(" ")[0]}</strong></span>
              <button className="btn btn--ghost btn--sm" onClick={handleLogout}>Logout</button>
            </div>
          </>
        ) : (
          <div className="nav-actions">
            <NavLink className="btn btn--ghost btn--sm" to="/login">Log In</NavLink>
            <NavLink className="btn btn--primary btn--sm" to="/signup">Sign Up</NavLink>
          </div>
        )}
      </div>
    </nav>
  );
}

export default Navbar;
