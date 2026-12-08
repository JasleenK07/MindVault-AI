/* main.jsx - the starting point of the React app.

   VIRTUAL DOM: createRoot() makes React's own copy of the page in memory
   (the Virtual DOM). When state changes, React builds a new copy, compares it
   with the old one ("diffing") and changes ONLY the parts of the real page
   that are different. Example: our Timer changes every second, but only the
   number on screen is updated - the rest of the page is not touched.

   BABEL: the browser does not understand JSX like <App />. Vite's React
   plugin uses Babel to convert it into normal JavaScript before it runs:
       <App />   becomes   jsx(App, {})   (a plain function call)
*/
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { UserProvider } from "./context/UserContext.jsx";

// We reuse the SAME CSS files as the old HTML pages, so the look does not change.
import "../../public/css/style.css";
import "../../public/css/auth.css";
import "../../public/css/dashboard.css";
import "../../public/css/game.css";
import "./react.css"; // a few small extra styles for the React-only parts

ReactDOM.createRoot(document.getElementById("root")).render(
  // (No <React.StrictMode> here: in development it runs every useEffect twice,
  //  which would call the Trivia API twice and hit its 1-request-per-5-seconds limit.)
  // basename "/app" because the React app is served at /app/...
  <BrowserRouter basename="/app">
    {/* UserProvider = Context API: every page can read the logged-in user */}
    <UserProvider>
      <App />
    </UserProvider>
  </BrowserRouter>
);
