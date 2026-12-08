/* App.jsx - REACT ROUTER DOM: decides which page to show for each URL.
     /app/login              -> Login page
     /app/signup             -> Signup page
     /app/dashboard          -> Dashboard   (needs login)
     /app/rooms              -> Rooms       (needs login)
     /app/scorecard/:gameId  -> Scorecard   (needs login)
   The game itself (room.html) is still the original vanilla JS page. */
import { Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Rooms from "./pages/Rooms.jsx";
import Scorecard from "./pages/Scorecard.jsx";

function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        {/* Pages that need a logged-in user */}
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/rooms" element={<ProtectedRoute><Rooms /></ProtectedRoute>} />
        <Route path="/scorecard/:gameId" element={<ProtectedRoute><Scorecard /></ProtectedRoute>} />

        {/* Any unknown URL -> dashboard */}
        <Route path="*" element={<Navigate to="/dashboard" />} />
      </Routes>
    </>
  );
}

export default App;
