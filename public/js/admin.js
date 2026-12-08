/* ==========================================================================
   admin.js — admin.html only. Uses the admin-only API (/api/admin/...).
   The server enforces the "admin" role; this page just hides itself from
   everyone else for convenience.
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async () => {
  const userBody = document.getElementById("user-body");
  const storyBody = document.getElementById("story-body");
  if (!userBody || !storyBody) return;

  const me = await requireAdmin();
  if (!me) return;

  async function loadUsers() {
    const { users } = await apiFetch("/admin/users");
    userBody.innerHTML = users
      .map((u) => {
        const isMe = u.id === me.id;
        return `
        <tr data-id="${u.id}">
          <td>${escapeHtml(u.name)}${isMe ? ' <span class="you-tag">You</span>' : ""}</td>
          <td>${escapeHtml(u.email)}</td>
          <td>
            <select data-role ${isMe ? "disabled" : ""}>
              <option value="user" ${u.role === "user" ? "selected" : ""}>user</option>
              <option value="admin" ${u.role === "admin" ? "selected" : ""}>admin</option>
            </select>
          </td>
          <td>${new Date(u.createdAt).toLocaleDateString()}</td>
          <td>${isMe ? "" : '<button type="button" class="btn btn--ghost btn--sm" data-delete-user>Delete</button>'}</td>
        </tr>`;
      })
      .join("");
  }

  async function loadStories() {
    const { stories } = await apiFetch("/admin/stories");
    storyBody.innerHTML = stories.length
      ? stories
          .map(
            (s) => `
        <tr data-id="${s._id}">
          <td>${escapeHtml(s.title)}</td>
          <td>${escapeHtml(s.slug)}</td>
          <td><input type="checkbox" data-active ${s.active ? "checked" : ""} /></td>
          <td><button type="button" class="btn btn--ghost btn--sm" data-delete-story>Delete</button></td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="4" class="empty-row">No stories yet. Run "npm run seed" or import a JSON file.</td></tr>`;
  }

  async function refresh() {
    try {
      await Promise.all([loadUsers(), loadStories()]);
    } catch (err) {
      showToast(err.message, "error", 4000);
    }
  }

  userBody.addEventListener("change", async (e) => {
    const sel = e.target.closest("select[data-role]");
    if (!sel) return;
    const id = sel.closest("tr").dataset.id;
    try {
      await apiFetch(`/admin/users/${id}/role`, { method: "PATCH", body: { role: sel.value } });
      showToast("Role updated.", "success");
    } catch (err) {
      showToast(err.message, "error", 4000);
      refresh();
    }
  });

  userBody.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-delete-user]");
    if (!btn) return;
    if (!confirm("Delete this user and all of their game data?")) return;
    try {
      await apiFetch(`/admin/users/${btn.closest("tr").dataset.id}`, { method: "DELETE" });
      showToast("User deleted.", "info");
      loadUsers();
    } catch (err) {
      showToast(err.message, "error", 4000);
    }
  });

  storyBody.addEventListener("change", async (e) => {
    const box = e.target.closest("input[data-active]");
    if (!box) return;
    try {
      await apiFetch(`/admin/stories/${box.closest("tr").dataset.id}`, {
        method: "PATCH",
        body: { active: box.checked },
      });
      showToast(box.checked ? "Story enabled." : "Story disabled.", "info");
    } catch (err) {
      showToast(err.message, "error", 4000);
      loadStories();
    }
  });

  storyBody.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-delete-story]");
    if (!btn) return;
    if (!confirm("Delete this story?")) return;
    try {
      await apiFetch(`/admin/stories/${btn.closest("tr").dataset.id}`, { method: "DELETE" });
      showToast("Story deleted.", "info");
      loadStories();
    } catch (err) {
      showToast(err.message, "error", 4000);
    }
  });

  /* Multer upload: a .json file of stories (checked for type + size on the server). */
  document.getElementById("btn-import").addEventListener("click", async () => {
    const file = document.getElementById("story-file").files[0];
    if (!file) {
      showToast("Choose a .json file first.", "error", 3000);
      return;
    }
    const form = new FormData();
    form.append("stories", file);
    try {
      const res = await apiFetch("/admin/stories/import", { method: "POST", form });
      showToast(`Imported ${res.imported} stories.`, "success");
      document.getElementById("story-file").value = "";
      loadStories();
    } catch (err) {
      showToast(err.message, "error", 4000);
    }
  });

  refresh();
});
