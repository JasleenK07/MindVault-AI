/* ProtectedRoute.jsx - only lets logged-in users see a page.
   Same idea as requireAuth() in the old app.js, but for React Router.
   (The real security is still on the server: protect() checks the JWT.) */
import { useContext } from "react";
import { Navigate } from "react-router-dom";
import { UserContext } from "../context/UserContext.jsx";

function ProtectedRoute({ children }) {
  const { user, checking } = useContext(UserContext);

  if (checking) return <div className="container"><p className="empty-row">Checking your session…</p></div>;
  if (!user) return <Navigate to="/login" />;
  return children;
}

export default ProtectedRoute;
