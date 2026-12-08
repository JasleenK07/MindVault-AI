/* vite.config.js - settings for Vite (the tool that runs and builds our React app).
   - plugin-react: uses Babel to turn our JSX into normal JavaScript.
   - base "/app/": the React app lives at http://localhost:5000/app/ after "npm run build".
   - proxy: while developing (port 5173) every request for the backend (/api),
     uploaded avatars and the OLD vanilla pages (room.html, css, js) is sent to
     Express on port 5000. Because of this both run on the same origin, so the
     JWT saved by React in localStorage is also seen by room.html (the game). */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const BACKEND = "http://localhost:5000";

export default defineConfig({
  plugins: [react()],
  base: "/app/",
  server: {
    port: 5173,
    open: "/app/",
    fs: { allow: [".."] }, // we import the existing CSS from ../public/css
    proxy: {
      "/api": BACKEND,
      "/uploads": BACKEND,
      "/css": BACKEND,
      "/js": BACKEND,
      "^/[a-z]+\\.html": BACKEND, // room.html, result.html, leaderboard.html ...
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
