
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

const ADMIN_UID = "3ec24639-7bbf-4acc-84a8-b0ce18c75159";
const VIDEO_BUCKET = "videos";
const AIC_WORKER_URL = "https://desivexa-storage.shubumore8.workers.dev";
const THUMB_BUCKET = "thumbnails";
const PAGE_SIZE = 12;

const $ = (id) => document.getElementById(id);

let videos = [];
let currentPage = 1;
let currentUser = null;
let busy = false;
let sessionCheckStarted = false;

const loginPanel = $("loginPanel");
const dashboard = $("dashboard");
const loginMessage = $("loginMessage");
const uploadMessage = $("uploadMessage");
const listMessage = $("listMessage");
const editMessage = $("editMessage");
const previewMessage = $("previewMessage");
const previewDialog = $("previewDialog");
const editDialog = $("editDialog");

function message(element, text = "") {
  if (element) element.textContent = text;
}

function setBusy(button, state, busyText = "Please wait…") {
  if (!button) return;

  if (state) {
    if (!button.disabled) {
      button.dataset.originalText = button.textContent;
    }
    button.textContent = busyText;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
  }
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

const DEFAULT_CATEGORIES = ["Adult","Desi Adult","Indian","Amateur","Professional","Verified Creator","Couples","Solo","MILF","Mature","POV","Roleplay","Cosplay","Romantic","Sensual","Softcore","Hardcore","Compilation","Web Series","Short Clips","Full Length","New Releases","Trending","Popular","Top Rated","Exclusive","Lesbian","Gay","Bisexual","Transgender","Straight","Interracial","Ethnic","Asian","Japanese","Korean","Chinese","Thai","European","American","Latin","Brazilian","Russian","Arab","African","Pakistani","Bangladeshi","Nepali","Sri Lankan","Hindi","English","Tamil","Telugu","Malayalam","Kannada","Bengali","Marathi","Punjabi","Gujarati","Bhojpuri","Urdu","Spanish","French","German","Blonde","Brunette","Redhead","Dark Hair","Curvy","Athletic","Slim","Plus Size","Tattooed","Pierced","Natural","Glamour","Fashion","Fitness","POV Couple","Couple Scenes","Solo Performance","Partner Scenes","Group Scenes","Threesome","Romance Scenes","Story Based","Studio","Home","Outdoor","Indoor"," amateur Series","Creator Channel","Behind the Scenes","Interviews","Bloopers","HD","Full HD","4K","Vertical Video","Landscape Video","Vintage","Classic","Recently Added","Most Viewed","Editor's Picks","Other"];
function parseCategories(value) {
  let items = [];
  if (Array.isArray(value)) items = value;
  else {
    const raw = String(value || "").trim();
    if (!raw) return [];
    try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) items = parsed; else items = raw.split(","); }
    catch (_) { items = raw.split(","); }
  }
  const seen = new Set();
  return items.map(v => String(v).trim()).filter(v => {
    const key = v.toLocaleLowerCase();
    if (!v || seen.has(key)) return false;
    seen.add(key); return true;
  });
}
function getSelectedCategories(containerId, customInputId) {
  const selected = [...($(containerId)?.querySelectorAll('input[type="checkbox"]:checked') || [])].map(input => input.value);
  const custom = String($(customInputId)?.value || "").split(",").map(v => v.trim()).filter(Boolean);
  const seen = new Set();
  return [...selected, ...custom].map(v => v.trim()).filter(v => {
    const key = v.toLocaleLowerCase();
    if (!v || seen.has(key)) return false;
    seen.add(key); return true;
  }).join(", ");
}
function setCategoryChoices(containerId, customInputId, value) {
  const categories = parseCategories(value);
  const container = $(containerId);
  if (!container) return;
  // Remove old dynamically-added tags before loading a different video.
  container.querySelectorAll('label[data-custom-category="true"]').forEach(label => label.remove());
  const knownInputs = [...container.querySelectorAll('input[type="checkbox"]')];
  const known = new Set(knownInputs.map(input => input.value.toLocaleLowerCase()));
  knownInputs.forEach(input => {
    input.checked = categories.some(v => v.toLocaleLowerCase() === input.value.toLocaleLowerCase());
  });
  categories.filter(v => !known.has(v.toLocaleLowerCase())).forEach(value => {
    const label = document.createElement('label');
    label.dataset.customCategory = 'true';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = value;
    checkbox.checked = true;
    label.append(checkbox, document.createTextNode(' ' + value));
    container.appendChild(label);
  });
  // Categories are represented as selected buttons; leave the legacy text field empty.
  if ($(customInputId)) $(customInputId).value = '';
}

function filterCategoryChoices(containerId, searchValue) {
  const query = String(searchValue || "").trim().toLocaleLowerCase();
  $(containerId)?.querySelectorAll('label').forEach(label => {
    const text = (label.textContent || "").toLocaleLowerCase();
    label.classList.toggle('category-hidden', Boolean(query) && !text.includes(query));
  });
}
function addOrSelectCategory(containerId, searchInputId, customInputId) {
  const search = $(searchInputId);
  const value = String(search?.value || "").trim().replace(/\s+/g, " ");
  if (!value) { search?.focus(); return; }
  const container = $(containerId);
  if (!container) return;
  let existing = [...container.querySelectorAll('input[type="checkbox"]')].find(input => input.value.toLocaleLowerCase() === value.toLocaleLowerCase());
  if (!existing) {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = value;
    checkbox.checked = true;
    label.append(checkbox, document.createTextNode(' ' + value));
    container.appendChild(label);
    existing = checkbox;
  }
  existing.checked = true;
  // Remove this tag from the legacy free-text field if it was already there.
  const custom = $(customInputId);
  if (custom) custom.value = String(custom.value || '').split(',').map(v => v.trim()).filter(v => v && v.toLocaleLowerCase() !== value.toLocaleLowerCase()).join(', ');
  if (search) { search.value = ''; search.focus(); }
  filterCategoryChoices(containerId, '');
}
function setupCategorySearch(prefix, containerId, customInputId) {
  const searchId = prefix + 'CategorySearch';
  const addId = prefix + 'CategoryAdd';
  const search = $(searchId);
  const add = $(addId);
  if (!search || !add) return;
  search.addEventListener('input', () => filterCategoryChoices(containerId, search.value));
  add.addEventListener('click', () => addOrSelectCategory(containerId, searchId, customInputId));
  search.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addOrSelectCategory(containerId, searchId, customInputId);
    }
  });
}

function safeURL(value) {
  try {
    const url = new URL(String(value || "").trim());
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function fileExtension(file, fallback) {
  const ext = String(file?.name || "").split(".").pop().toLowerCase();
  return /^[a-z0-9]{1,8}$/.test(ext) ? ext : fallback;
}

function objectPathFromURL(value, bucket) {
  if (!value) return "";

  const raw = String(value).trim();

  if (
    !raw.startsWith("http://") &&
    !raw.startsWith("https://") &&
    !raw.startsWith("/")
  ) {
    return raw.replace(/^\/+/, "");
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    return "";
  }

  const markers = [
    `/storage/v1/object/sign/${bucket}/`,
    `/storage/v1/object/public/${bucket}/`,
    `/storage/v1/object/authenticated/${bucket}/`,
    `/storage/v1/object/upload/sign/${bucket}/`
  ];

  for (const marker of markers) {
    const index = url.pathname.indexOf(marker);

    if (index !== -1) {
      const encodedPath = url.pathname.slice(index + marker.length);

      try {
        return encodedPath
          .split("/")
          .map((part) => decodeURIComponent(part))
          .join("/");
      } catch {
        return encodedPath;
      }
    }
  }

  return "";
}

async function getPlayableURL(bucket, storedValue) {
  const value = String(storedValue || "").trim();

  if (!value) {
    throw new Error("Database mein video_url khaali hai.");
  }

  // AIC Worker playback URLs are already public; do not send them to Supabase Storage.
  if (value.startsWith(AIC_WORKER_URL + "/video?")) return safeURL(value);

  const path = objectPathFromURL(value, bucket);

  if (path) {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, 3600);

    if (error) throw new Error("Video URL nahi bana: " + error.message);
    if (!data?.signedUrl) throw new Error("Signed URL return nahi hua.");

    return data.signedUrl;
  }

  const url = safeURL(value);
  if (url) return url;

  throw new Error("Video URL valid nahi hai.");
}

function storagePathForDelete(value, bucket) {
  return objectPathFromURL(value, bucket);
}

function showLogin() {
  loginPanel?.classList.remove("hidden");
  dashboard?.classList.add("hidden");
  $("logoutBtn")?.classList.add("hidden");
}

function showDashboard() {
  loginPanel?.classList.add("hidden");
  dashboard?.classList.remove("hidden");
  $("logoutBtn")?.classList.remove("hidden");
}

function isAdmin(user) {
  return Boolean(user && user.id === ADMIN_UID);
}

async function checkSession() {
  if (sessionCheckStarted) return;
  sessionCheckStarted = true;

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;

    const user = data.session?.user || null;

    if (!user) {
      currentUser = null;
      showLogin();
      return;
    }

    if (!isAdmin(user)) {
      currentUser = null;
      showLogin();
      message(loginMessage, "Is account ko admin access nahi hai.");
      await supabase.auth.signOut();
      return;
    }

    currentUser = user;
    showDashboard();
    await loadVideos();
  } catch (error) {
    currentUser = null;
    showLogin();
    message(loginMessage, "Session error: " + error.message);
  }
}

// LOGIN
$("loginForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;

  const button = $("loginBtn");
  busy = true;
  setBusy(button, true, "Logging in…");
  message(loginMessage, "");

  try {
    const email = $("email")?.value.trim();
    const password = $("password")?.value;

    if (!email || !password) {
      throw new Error("Email aur password dono bharo.");
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    if (!isAdmin(data.user)) {
      await supabase.auth.signOut();
      throw new Error("Is account ko Admin access nahi hai.");
    }

    currentUser = data.user;
    showDashboard();
    await loadVideos();
  } catch (error) {
    message(loginMessage, "Login error: " + error.message);
  } finally {
    busy = false;
    setBusy(button, false);
  }
});

// LOGOUT
$("logoutBtn")?.addEventListener("click", async () => {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;

    currentUser = null;
    videos = [];
    showLogin();
    message(loginMessage, "Logout ho gaya.");
  } catch (error) {
    message(loginMessage, "Logout error: " + error.message);
  }
});

// LOAD VIDEOS
async function loadVideos() {
  if (!isAdmin(currentUser)) return;

  message(listMessage, "Videos load ho rahe hain…");
  if ($("videoList")) $("videoList").innerHTML = "";
  if ($("pager")) $("pager").innerHTML = "";

  try {
    const { data, error } = await supabase
      .from("videos")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    videos = data || [];
    const pages = Math.max(1, Math.ceil(filteredVideos().length / PAGE_SIZE));
    currentPage = Math.min(currentPage, pages);

    updateStats();
    renderVideos();

    message(
      listMessage,
      videos.length ? `${videos.length} videos loaded.` : "Abhi koi video nahi mila."
    );
  } catch (error) {
    message(listMessage, "Videos load nahi hue: " + error.message);
  }
}

function updateStats() {
  if ($("totalCount")) {
    $("totalCount").textContent = videos.length;
  }

  if ($("publishedCount")) {
    $("publishedCount").textContent =
      videos.filter((v) => v.published === true).length;
  }

  if ($("hiddenCount")) {
    $("hiddenCount").textContent =
      videos.filter((v) => v.published !== true).length;
  }

  if ($("viewsCount")) {
    $("viewsCount").textContent = videos.reduce(
      (sum, v) => sum + (Number(v.views) || 0),
      0
    );
  }
}

function getApprovalStatus(video) {
  const status = String(video.approval_status || "").toLowerCase();

  if (status === "rejected") return "rejected";
  if (video.published === true) return "approved";
  if (status === "approved") return "approved";

  return "pending";
}

function filteredVideos() {
  const query = ($("searchInput")?.value || "").trim().toLowerCase();
  const filter = $("filterSelect")?.value || "all";

  return videos.filter((video) => {
    const matchesText =
      String(video.title || "").toLowerCase().includes(query) ||
      parseCategories(video.category).join(" ").toLowerCase().includes(query);

    const status = getApprovalStatus(video);

    const matchesStatus =
      filter === "all" ||
      (filter === "published" && video.published === true) ||
      (filter === "pending" &&
        video.published !== true &&
        status !== "rejected") ||
      (filter === "rejected" && status === "rejected") ||
      (filter === "unpublished" && video.published !== true);

    return matchesText && matchesStatus;
  });
}

// RENDER VIDEO CARDS
function renderVideos() {
  const list = $("videoList");
  const pager = $("pager");
  if (!list || !pager) return;

  const filtered = filteredVideos();
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  currentPage = Math.max(1, Math.min(currentPage, pages));

  const start = (currentPage - 1) * PAGE_SIZE;
  const pageVideos = filtered.slice(start, start + PAGE_SIZE);

  if (!pageVideos.length) {
    list.innerHTML = "";
    message(listMessage, "Is search/filter mein koi video nahi mila.");
  } else {
    message(listMessage, `${filtered.length} videos mile.`);
  }

  list.innerHTML = pageVideos.map((video) => {
    const thumbnail = safeURL(video.thumbnail_url);
    const published = video.published === true;
    const status = getApprovalStatus(video);
    const id = escapeHTML(video.id);
    const statusLabel = {
      approved: "Approved",
      pending: "Pending approval",
      rejected: "Rejected"
    }[status];

    const statusClass = {
      approved: "live",
      pending: "pending",
      rejected: "rejected"
    }[status];

    return `
      <article class="video-card">
        ${
          thumbnail
            ? `<img class="thumb" src="${escapeHTML(thumbnail)}" alt="Thumbnail" loading="lazy">`
            : `<div class="thumb"></div>`
        }

        <div class="card-body">
          <div class="video-title">${escapeHTML(video.title || "Untitled")}</div>
          <div class="meta">Category: ${escapeHTML(video.category || "Uncategorized")}</div>
          <div class="meta">Views: ${Number(video.views) || 0}</div>
          <div class="meta">ID: ${escapeHTML(video.id || "")}</div>
          <div class="meta">Created: ${escapeHTML(video.created_at || "Unknown")}</div>

          <span class="status ${statusClass}">${statusLabel}</span>
          <div class="meta">Website status: ${published ? "Published" : "Not published"}</div>

          <div class="actions">
            <button type="button" data-action="preview" data-id="${id}">Preview</button>
            <button type="button" class="secondary" data-action="share" data-id="${id}">Share</button>
            <button type="button" class="secondary" data-action="edit" data-id="${id}">Edit</button>
            <button type="button" class="approve" data-action="approve" data-id="${id}">Approve</button>
            <button type="button" class="danger" data-action="reject" data-id="${id}">Reject</button>
            <button type="button" class="secondary" data-action="toggle" data-id="${id}">
              ${published ? "Unpublish" : "Publish"}
            </button>
            <button type="button" class="danger" data-action="delete" data-id="${id}">Delete</button>
          </div>
        </div>
      </article>`;
  }).join("");

  pager.innerHTML = `
    <button class="secondary" type="button" data-page="${currentPage - 1}"
      ${currentPage <= 1 ? "disabled" : ""}>Previous</button>
    <span>Page ${currentPage} / ${pages}</span>
    <button class="secondary" type="button" data-page="${currentPage + 1}"
      ${currentPage >= pages ? "disabled" : ""}>Next</button>
  `;
}

// VIDEO BUTTONS
$("videoList")?.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || busy) return;

  const video = videos.find((v) => String(v.id) === button.dataset.id);
  if (!video) return;

  switch (button.dataset.action) {
    case "preview":
      await openPreview(video);
      break;
    case "share":
      await shareAdminVideo(video);
      break;
    case "edit":
      openEdit(video);
      break;
    case "approve":
      await setApprovalStatus(video, "approved", button);
      break;
    case "reject":
      await setApprovalStatus(video, "rejected", button);
      break;
    case "toggle":
      await togglePublished(video, button);
      break;
    case "delete":
      await deleteVideo(video, button);
      break;
  }
});

$("pager")?.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-page]");
  if (!button || button.disabled) return;

  currentPage = Number(button.dataset.page);
  renderVideos();
});

$("searchInput")?.addEventListener("input", () => {
  currentPage = 1;
  renderVideos();
});

$("filterSelect")?.addEventListener("change", () => {
  currentPage = 1;
  renderVideos();
});

$("refreshBtn")?.addEventListener("click", () => loadVideos());

// SHARE VIDEO FROM ADMIN
async function shareAdminVideo(video) {
  if (!isAdmin(currentUser)) return;
  if (video.published !== true) {
    alert("Ye video abhi publish nahi hai. Pehle Publish/Approve karo, phir share karo.");
    return;
  }

  const shareURL = new URL("video.html?id=" + encodeURIComponent(video.id), window.location.href).href;
  // Copy only the direct URL. Do not open Android's share sheet with the video title/text.
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareURL);
      alert("Sirf video ka link copy ho gaya. Ab WhatsApp ya kahin bhi paste karke share karo.");
    } else {
      window.prompt("Sirf video link copy karein:", shareURL);
    }
  } catch (error) {
    console.error("Admin video link copy failed:", error);
    window.prompt("Sirf video link copy karein:", shareURL);
  }
}
// VIDEO PREVIEW
async function openPreview(video) {
  const player = $("previewVideo");
  if (!player || !previewDialog) return;

  player.pause();
  player.removeAttribute("src");
  player.load();

  $("previewTitle").textContent = video.title || "Video preview";
  message(previewMessage, "Video URL taiyar ho raha hai…");
  previewDialog.showModal();

  try {
    const playableURL = await getPlayableURL(VIDEO_BUCKET, video.video_url);

    player.onerror = () => {
      message(
        previewMessage,
        "Video play nahi hui. Storage access, file format aur URL check karo."
      );
    };

    player.src = playableURL;
    player.load();
    message(previewMessage, "Play button dabakar video dekho.");
  } catch (error) {
    message(previewMessage, "Preview error: " + error.message);
  }
}

function stopPreview() {
  const player = $("previewVideo");

  if (player) {
    player.pause();
    player.removeAttribute("src");
    player.load();
  }
}

$("closePreviewBtn")?.addEventListener("click", () => {
  stopPreview();
  previewDialog?.close();
});

previewDialog?.addEventListener("close", stopPreview);

// EDIT VIDEO
function openEdit(video) {
  if (!editDialog) return;

  $("editId").value = video.id;
  $("editTitle").value = video.title || "";
  setCategoryChoices("editCategoryChoices", "editCategoryCustom", video.category || "");
  $("editDescription").value = video.description || "";

  message(editMessage, "");
  editDialog.showModal();
}

$("cancelEditBtn")?.addEventListener("click", () => editDialog?.close());

$("editForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;

  const button = $("saveEditBtn");
  busy = true;
  setBusy(button, true, "Saving…");
  message(editMessage, "");

  try {
    const id = $("editId").value;
    const changes = {
      title: $("editTitle").value.trim(),
      category: getSelectedCategories("editCategoryChoices", "editCategoryCustom"),
      description: $("editDescription").value.trim()
    };

    if (!changes.title || !changes.category) {
      throw new Error("Title aur category bharna zaroori hai.");
    }

    const { data, error } = await supabase
      .from("videos")
      .update(changes)
      .eq("id", id)
      .select("id");

    if (error) throw error;
    if (!data?.length) {
      throw new Error("Video update nahi hui. Permissions check karo.");
    }

    editDialog.close();
    await loadVideos();
  } catch (error) {
    message(editMessage, "Save error: " + error.message);
  } finally {
    busy = false;
    setBusy(button, false);
  }
});

// APPROVE / REJECT
async function setApprovalStatus(video, status, button) {
  if (busy || !isAdmin(currentUser)) return;

  if (status === "rejected") {
    const confirmed = confirm(
      `"${video.title || "Video"}" ko reject karna hai? Video publish nahi rahegi.`
    );
    if (!confirmed) return;
  }

  busy = true;
  setBusy(button, true, "Saving…");

  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;
    if (!isAdmin(sessionData.session?.user)) {
      throw new Error("Admin session valid nahi hai. Dobara login karo.");
    }

    const updates = {
      approval_status: status,
      published: status === "approved"
    };

    const { data, error } = await supabase
      .from("videos")
      .update(updates)
      .eq("id", video.id)
      .select("id, published, approval_status");

    if (error) throw error;
    if (!data?.length) {
      throw new Error(
        "Status save nahi hua. Supabase UPDATE policy check karo."
      );
    }

    const saved = data[0];

    if (
      saved.approval_status !== status ||
      saved.published !== (status === "approved")
    ) {
      throw new Error("Database mein status expected value se match nahi hua.");
    }

    await loadVideos();

    alert(
      status === "approved"
        ? "Video approve aur publish ho gayi!"
        : "Video reject ho gayi aur unpublished hai."
    );
  } catch (error) {
    console.error("Approval status error:", error);
    alert("Status error: " + error.message);
  } finally {
    busy = false;
    setBusy(button, false);
  }
}

// PUBLISH / UNPUBLISH
async function togglePublished(video, button) {
  if (busy || !isAdmin(currentUser)) return;

  const nextPublished = video.published !== true;

  if (
    nextPublished &&
    getApprovalStatus(video) === "rejected"
  ) {
    alert("Rejected video ko pehle Approve karo.");
    return;
  }

  busy = true;
  setBusy(button, true, "Updating…");

  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;
    if (!isAdmin(sessionData.session?.user)) {
      throw new Error("Admin session valid nahi hai. Dobara login karo.");
    }

    const updates = {
      published: nextPublished,
      approval_status: nextPublished ? "approved" : "pending"
    };

    const { data, error } = await supabase
      .from("videos")
      .update(updates)
      .eq("id", video.id)
      .select("id, published, approval_status");

    if (error) throw error;
    if (!data?.length) {
      throw new Error("Update save nahi hua. Permissions check karo.");
    }

    await loadVideos();

    alert(nextPublished
      ? "Video successfully published!"
      : "Video unpublished ho gayi.");
  } catch (error) {
    alert("Publish error: " + error.message);
  } finally {
    busy = false;
    setBusy(button, false);
  }
}

// DELETE VIDEO
async function deleteVideo(video, button) {
  if (busy || !isAdmin(currentUser)) return;

  if (!confirm(
    `"${video.title || "is video"}" ko permanently delete karna hai? Ye action undo nahi hoga.`
  )) return;

  busy = true;
  setBusy(button, true, "Deleting…");

  try {
    const storedVideoURL = String(video.video_url || "");
    const isAICVideo = storedVideoURL.startsWith(AIC_WORKER_URL + "/video?");
    if (isAICVideo) {
      const key = new URL(storedVideoURL).searchParams.get("key");
      if (!key) throw new Error("AIC video key nahi mila; database record safe rakha gaya.");
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) throw new Error("Admin session token nahi mila. Dobara login karo.");
      const deleteResponse = await fetch(`${AIC_WORKER_URL}/delete?key=${encodeURIComponent(key)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const deleteResult = await deleteResponse.json().catch(() => ({}));
      if (!deleteResponse.ok || !deleteResult.success) {
        throw new Error(deleteResult.error || `AIC video delete failed (${deleteResponse.status}). Database record safe rakha gaya.`);
      }
    } else {
      const videoPath = storagePathForDelete(storedVideoURL, VIDEO_BUCKET);
      if (videoPath) {
        const { error: storageError } = await supabase.storage
          .from(VIDEO_BUCKET)
          .remove([videoPath]);
        if (storageError) throw storageError;
      }
    }

    const { data, error } = await supabase
      .from("videos")
      .delete()
      .eq("id", video.id)
      .select("id");

    if (error) throw error;
    if (!data?.length) {
      throw new Error("Video file delete ho gayi, lekin database record delete nahi hua. Refresh karke check karo.");
    }

    const thumbPath = storagePathForDelete(video.thumbnail_url, THUMB_BUCKET);

    if (thumbPath) {
      const { error: thumbError } = await supabase.storage
        .from(THUMB_BUCKET)
        .remove([thumbPath]);

      if (thumbError) {
        console.warn("Thumbnail remove nahi hui:", thumbError.message);
      }
    }

    await loadVideos();
    alert("Video database se delete ho gayi.");
  } catch (error) {
    alert("Delete error: " + error.message);
  } finally {
    busy = false;
    setBusy(button, false);
  }
}

// STORAGE UPLOAD
async function uploadToBucket(bucket, file, folder) {
  const fallback = bucket === VIDEO_BUCKET ? "mp4" : "jpg";
  const ext = fileExtension(file, fallback);
  const path = `${folder}/${crypto.randomUUID()}-${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type || undefined
    });

  if (error) throw error;

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);

  return {
    path,
    publicUrl: data?.publicUrl || ""
  };
}

let adminGeneratedThumbnailFiles = [];
let adminGeneratedThumbnailURLs = [];
let adminSelectedThumbnail = null;
let adminThumbnailToken = 0;

function clearAdminThumbnailOptions() {
  adminGeneratedThumbnailURLs.forEach(url => URL.revokeObjectURL(url));
  adminGeneratedThumbnailURLs = [];
  adminGeneratedThumbnailFiles = [];
  adminSelectedThumbnail = null;
  const container = $("adminThumbnailOptions");
  if (container) container.innerHTML = "";
}
function showAdminThumbnailStatus(text) {
  const el = $("adminThumbnailStatus");
  if (el) el.textContent = text;
}
function selectAdminThumbnail(index) {
  adminSelectedThumbnail = adminGeneratedThumbnailFiles[index] || null;
  [...($("adminThumbnailOptions")?.querySelectorAll(".thumb-option") || [])].forEach((button, i) => {
    button.classList.toggle("selected", i === index);
    button.setAttribute("aria-pressed", i === index ? "true" : "false");
  });
  if (adminSelectedThumbnail) showAdminThumbnailStatus(`Automatic thumbnail ${index + 1} selected.`);
}
async function generateVideoThumbnails(file) {
  const video = document.createElement("video");
  const objectUrl = URL.createObjectURL(file);
  video.preload = "auto"; video.muted = true; video.playsInline = true;
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Video frames load nahi hue. MP4 try karo.")), 30000);
      video.onloadedmetadata = () => { clearTimeout(timeout); resolve(); };
      video.onerror = () => { clearTimeout(timeout); reject(new Error("Browser video format read nahi kar paaya. MP4 try karo.")); };
      video.src = objectUrl; video.load();
    });
    if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth || !video.videoHeight) {
      throw new Error("Video ki details read nahi ho paayi.");
    }
    const fractions = [0.08, 0.2, 0.32, 0.45, 0.58, 0.72, 0.88];
    const scale = Math.min(1, 640 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Thumbnail canvas available nahi hai.");
    const files = [];
    for (let i = 0; i < fractions.length; i++) {
      const time = Math.max(0, Math.min(video.duration - 0.08, video.duration * fractions[i]));
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Video frame seek nahi ho paaya.")), 12000);
        video.onseeked = () => { clearTimeout(timeout); resolve(); };
        try { video.currentTime = time; } catch (error) { clearTimeout(timeout); reject(error); }
      });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.86));
      if (!blob) throw new Error("Thumbnail image create nahi hui.");
      files.push(new File([blob], `thumbnail-option-${i + 1}.jpg`, { type: "image/jpeg" }));
    }
    return files;
  } finally {
    video.pause(); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(objectUrl);
  }
}
async function createAdminThumbnailOptions(file) {
  const token = ++adminThumbnailToken;
  clearAdminThumbnailOptions();
  if (!file) { showAdminThumbnailStatus(""); return; }
  showAdminThumbnailStatus("Video se 7 thumbnail options ban rahe hain…");
  try {
    const files = await generateVideoThumbnails(file);
    if (token !== adminThumbnailToken) return;
    adminGeneratedThumbnailFiles = files;
    const container = $("adminThumbnailOptions");
    files.forEach((thumb, index) => {
      const url = URL.createObjectURL(thumb);
      adminGeneratedThumbnailURLs.push(url);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "thumb-option";
      button.innerHTML = `<img src="${url}" alt="Thumbnail option ${index + 1}"><span>Option ${index + 1}</span>`;
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => selectAdminThumbnail(index));
      container.appendChild(button);
    });
    selectAdminThumbnail(0);
    showAdminThumbnailStatus("7 options ready. Apni pasand ka option select karo.");
  } catch (error) {
    if (token === adminThumbnailToken) showAdminThumbnailStatus(error.message || "Automatic thumbnails nahi ban paaye.");
  }
}
$("videoFile")?.addEventListener("change", () => {
  if ($("thumbnailFile")) $("thumbnailFile").value = "";
  createAdminThumbnailOptions($("videoFile").files?.[0]);
});
$("thumbnailFile")?.addEventListener("change", () => {
  if ($("thumbnailFile").files?.[0]) showAdminThumbnailStatus("Custom thumbnail selected. Ye automatic option ko replace karega.");
  else if (adminSelectedThumbnail) showAdminThumbnailStatus("Automatic thumbnail selected.");
});

// Resumable multipart upload: 10 MiB parts stay below Cloudflare Free's 100 MB request limit.
function xhrUploadPart(url, blob, accessToken, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(event.loaded);
    };
    xhr.onload = () => {
      let result = {};
      try { result = JSON.parse(xhr.responseText || "{}"); } catch (_) {}
      if (xhr.status >= 200 && xhr.status < 300 && result.success && result.etag) {
        resolve({ partNumber: result.partNumber, etag: result.etag });
      } else {
        reject(new Error(result.error || `Multipart part upload failed (${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error: chunk upload connection toot gaya."));
    xhr.onabort = () => reject(new Error("Chunk upload cancel ho gaya."));
    xhr.ontimeout = () => reject(new Error("Chunk upload timeout."));
    xhr.timeout = 0;
    xhr.send(blob);
  });
}

async function uploadVideoToAIC(file, accessToken, onProgress) {
  const PART_SIZE = 10 * 1024 * 1024;
  const CONCURRENCY = 3;
  const totalParts = Math.ceil(file.size / PART_SIZE);
  let uploadId = "";
  let key = "";
  const loadedByPart = new Array(totalParts).fill(0);
  const completedParts = new Array(totalParts);
  const startedAt = Date.now();

  const report = () => {
    const loaded = loadedByPart.reduce((sum, value) => sum + value, 0);
    const percent = Math.min(100, Math.round((loaded / file.size) * 100));
    const elapsed = Math.max(1, (Date.now() - startedAt) / 1000);
    const speed = loaded / 1024 / 1024 / elapsed;
    const remaining = loaded > 0 ? Math.ceil((file.size - loaded) / (loaded / elapsed)) : 0;
    onProgress(`Video upload: ${percent}% • ${(loaded / 1024 / 1024).toFixed(1)} / ${(file.size / 1024 / 1024).toFixed(1)} MB • ${speed.toFixed(2)} MB/s • lagbhag ${remaining}s baaki`);
  };

  const api = async (endpoint, options = {}) => {
    const response = await fetch(`${AIC_WORKER_URL}${endpoint}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || `AIC multipart request failed (${response.status}).`);
    }
    return data;
  };

  try {
    const created = await api(`/multipart/create?filename=${encodeURIComponent(file.name || "video.mp4")}`, {
      method: "POST"
    });
    uploadId = created.uploadId;
    key = created.key;
    if (!uploadId || !key) throw new Error("Storage ne multipart upload ID return nahi kiya.");

    let nextPart = 0;
    const uploadWorker = async () => {
      while (true) {
        const index = nextPart++;
        if (index >= totalParts) return;
        const partNumber = index + 1;
        const start = index * PART_SIZE;
        const end = Math.min(start + PART_SIZE, file.size);
        const blob = file.slice(start, end);
        const partURL = `${AIC_WORKER_URL}/multipart/part?key=${encodeURIComponent(key)}&uploadId=${encodeURIComponent(uploadId)}&partNumber=${partNumber}`;

        let lastError;
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            const part = await xhrUploadPart(partURL, blob, accessToken, loaded => {
              loadedByPart[index] = loaded;
              report();
            });
            loadedByPart[index] = blob.size;
            completedParts[index] = part;
            report();
            lastError = null;
            break;
          } catch (error) {
            lastError = error;
            loadedByPart[index] = 0;
            report();
            if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 700 * attempt));
          }
        }
        if (lastError) throw new Error(`Part ${partNumber}/${totalParts} fail hua: ${lastError.message}`);
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, totalParts) }, uploadWorker));
    onProgress("Saare chunks upload ho gaye. Video finalize ho rahi hai…");

    const completed = await api("/multipart/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, uploadId, parts: completedParts })
    });

    onProgress("Video storage mein successfully save ho gayi.");
    return completed;
  } catch (error) {
    if (uploadId && key) {
      try {
        await fetch(`${AIC_WORKER_URL}/multipart/abort?key=${encodeURIComponent(key)}&uploadId=${encodeURIComponent(uploadId)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${accessToken}` }
        });
      } catch (abortError) {
        console.warn("Multipart abort failed:", abortError);
      }
    }
    throw error;
  }
}

// ADMIN VIDEO UPLOAD
$("uploadForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;

  if (!isAdmin(currentUser)) {
    message(uploadMessage, "Pehle admin login karo.");
    return;
  }

  const button = $("uploadBtn");
  const videoFile = $("videoFile")?.files?.[0];
  const thumbnailFile = $("thumbnailFile")?.files?.[0];

  if (!videoFile) {
    message(uploadMessage, "Pehle video file select karo.");
    return;
  }

  busy = true;
  setBusy(button, true, "Uploading…");
  message(uploadMessage, "Upload shuru ho raha hai…");

  let uploadedVideoPath = "";
  let uploadedThumbPath = "";

  try {
    const title = $("videoTitle").value.trim();
    const category = getSelectedCategories("uploadCategoryChoices", "videoCategoryCustom");
    const description = $("videoDescription").value.trim();
    const published = $("publishNow").checked;

    if (!title || !category) {
      throw new Error("Title aur category zaroori hain.");
    }

    message(uploadMessage, "Video file upload ho rahi hai…");

    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) throw new Error("Admin session token nahi mila. Dobara login karo.");

    const uploadedVideo = await uploadVideoToAIC(videoFile, accessToken, (progressText) => {
      message(uploadMessage, progressText);
    });
    uploadedVideoPath = uploadedVideo.key;

    let thumbnailURL = null;
    let thumbnailToUpload = thumbnailFile || adminSelectedThumbnail;
    if (!thumbnailToUpload) {
      throw new Error("Video select karke 7 thumbnail options mein se ek choose karo, ya custom thumbnail upload karo.");
    }
    message(uploadMessage, "Thumbnail upload ho raha hai…");
    const uploadedThumb = await uploadToBucket(THUMB_BUCKET, thumbnailToUpload, "uploads");
    uploadedThumbPath = uploadedThumb.path;
    thumbnailURL = uploadedThumb.publicUrl || uploadedThumb.path;

    const row = {
      user_id: currentUser.id,
      title,
      category,
      description,
      video_url: uploadedVideo.playbackUrl,
      thumbnail_url: thumbnailURL,
      published,
      approval_status: published ? "approved" : "pending",
      views: 0
    };

    const { error } = await supabase.from("videos").insert(row);
    if (error) throw error;

    $("uploadForm").reset();
    clearAdminThumbnailOptions();
    adminThumbnailToken++;
    showAdminThumbnailStatus("");

    message(
      uploadMessage,
      published
        ? "Video upload aur publish ho gayi."
        : "Video upload ho gayi; approval pending hai."
    );

    await loadVideos();
  } catch (error) {
    message(uploadMessage, "Upload error: " + error.message);

    if (uploadedVideoPath) {
      try {
        const { data: cleanupSession } = await supabase.auth.getSession();
        const cleanupToken = cleanupSession.session?.access_token;
        if (cleanupToken) {
          await fetch(`${AIC_WORKER_URL}/delete?key=${encodeURIComponent(uploadedVideoPath)}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${cleanupToken}` }
          });
        }
      } catch (cleanupError) {
        console.warn("AIC upload cleanup failed:", cleanupError);
      }
    }

    if (uploadedThumbPath) {
      await supabase.storage.from(THUMB_BUCKET).remove([uploadedThumbPath]);
    }
  } finally {
    busy = false;
    setBusy(button, false);
  }
});

// Searchable multi-category controls: select existing tags or add any custom tag.
setupCategorySearch("upload", "uploadCategoryChoices", "videoCategoryCustom");
setupCategorySearch("edit", "editCategoryChoices", "editCategoryCustom");

// AUTH STATE
supabase.auth.onAuthStateChange((event, session) => {
  if (event === "INITIAL_SESSION") return;

  const user = session?.user || null;

  if (!user) {
    currentUser = null;
    videos = [];
    showLogin();
    return;
  }

  if (!isAdmin(user)) {
    currentUser = null;
    showLogin();
    return;
  }

  currentUser = user;
  showDashboard();

  if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
    loadVideos();
  }
});

// INITIAL SESSION CHECK
checkSession();
