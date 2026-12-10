const STORAGE_KEY = "ig_analyzer_snapshots_v1";

const RESERVED_PATHS = new Set([
  "explore",
  "accounts",
  "direct",
  "reels",
  "stories",
  "p",
  "reel",
  "tv",
  "about",
  "developer",
  "legal",
  "privacy",
  "terms",
]);

const state = {
  username: "",
  profileUrl: "",
  followers: new Map(), // key: lowercase username -> { username, url, timestamp }
  following: new Map(),
  notFollowingBack: [],
  unfollowed: [],
  newFollowers: [],
  mutuals: [],
  fans: [],
  previousSnapshotDate: null,
  currentSnapshotDate: null,
  activeTab: "notFollowingBack",
  searchQuery: "",
};

// DOM elements
const profileForm = document.getElementById("profileForm");
const profileInput = document.getElementById("profileInput");
const resetDefaultBtn = document.getElementById("resetDefaultBtn");
const badgeUsername = document.getElementById("badgeUsername");
const detectedUsername = document.getElementById("detectedUsername");
const detectedUrl = document.getElementById("detectedUrl");
const profileExternalLink = document.getElementById("profileExternalLink");
const analysisStatusPill = document.getElementById("analysisStatusPill");

const savedProfilesSection = document.getElementById("savedProfilesSection");
const savedProfilesList = document.getElementById("savedProfilesList");
const dropTargetUser = document.getElementById("dropTargetUser");
const resultsProfileTitle = document.getElementById("resultsProfileTitle");
const emptyUserLabel = document.getElementById("emptyUserLabel");

const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const selectFileBtn = document.getElementById("selectFileBtn");
const uploadFeedback = document.getElementById("uploadFeedback");

const resultsSubtitle = document.getElementById("resultsSubtitle");
const historyBanner = document.getElementById("historyBanner");
const followersCount = document.getElementById("followersCount");
const followingCount = document.getElementById("followingCount");
const notFollowingBackCount = document.getElementById("notFollowingBackCount");
const unfollowedCount = document.getElementById("unfollowedCount");
const newFollowersCount = document.getElementById("newFollowersCount");

const tabCountNotFollowingBack = document.getElementById("tabCountNotFollowingBack");
const tabCountUnfollowed = document.getElementById("tabCountUnfollowed");
const tabCountNewFollowers = document.getElementById("tabCountNewFollowers");
const tabCountMutuals = document.getElementById("tabCountMutuals");
const tabCountFans = document.getElementById("tabCountFans");

const searchInput = document.getElementById("searchInput");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const emptyState = document.getElementById("emptyState");
const resultsList = document.getElementById("resultsList");
const tabButtons = document.querySelectorAll(".tab");

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (err) {
    console.warn("No se pudo guardar el historial en localStorage:", err);
  }
}

function serializeAccountMap(map) {
  return Array.from(map.values());
}

function deserializeAccountMap(list) {
  const map = new Map();
  if (!Array.isArray(list)) return map;
  for (const item of list) {
    if (!item?.username) continue;
    map.set(item.username.toLowerCase(), {
      username: item.username,
      url: item.url || `https://www.instagram.com/${item.username}/`,
      timestamp: item.timestamp ?? null,
    });
  }
  return map;
}

/**
 * Extracts and normalizes an Instagram username from a URL, @handle, or raw username.
 */
function parseInstagramProfile(rawInput) {
  const trimmed = (rawInput || "").trim();
  if (!trimmed) return null;

  let candidate = trimmed;

  if (/instagram\.com/i.test(candidate)) {
    const withProtocol = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    try {
      const url = new URL(withProtocol);
      const parts = url.pathname
        .split("/")
        .map((p) => p.trim())
        .filter(Boolean);

      if (parts.length === 0) return null;
      const rawUser = parts[0] === "_u" && parts[1] ? parts[1] : parts[0];
      if (RESERVED_PATHS.has(rawUser.toLowerCase())) return null;
      candidate = rawUser;
    } catch {
      return null;
    }
  }

  candidate = candidate.replace(/^@+/, "").replace(/\/+$/, "").trim();
  if (!/^[a-zA-Z0-9._]{1,30}$/.test(candidate)) {
    return null;
  }

  return {
    username: candidate,
    profileUrl: `https://www.instagram.com/${candidate}/`,
  };
}

function setStatusPill(text, variant) {
  analysisStatusPill.textContent = text;
  analysisStatusPill.className = `status-pill status-${variant}`;
}

function showFeedback(message, type = "info") {
  uploadFeedback.textContent = message;
  uploadFeedback.className = `feedback ${type}`;
}

function hideFeedback() {
  uploadFeedback.className = "feedback hidden";
  uploadFeedback.textContent = "";
}

function extractUsernameFromHref(href) {
  if (!href) return null;
  const parsed = parseInstagramProfile(href);
  return parsed ? parsed.username : null;
}

function addAccountToMap(targetMap, rawUsername, timestamp = null) {
  if (!rawUsername) return;
  const clean = rawUsername.replace(/^@+/, "").trim();
  if (!clean || RESERVED_PATHS.has(clean.toLowerCase())) return;
  const key = clean.toLowerCase();
  if (!targetMap.has(key)) {
    targetMap.set(key, {
      username: clean,
      url: `https://www.instagram.com/${clean}/`,
      timestamp: typeof timestamp === "number" && timestamp > 0 ? timestamp : null,
    });
  }
}

function parseJsonEntries(data, targetMap) {
  let items = [];
  if (Array.isArray(data)) {
    items = data;
  } else if (data && typeof data === "object") {
    if (Array.isArray(data.relationships_following)) {
      items = data.relationships_following;
    } else if (Array.isArray(data.relationships_followers)) {
      items = data.relationships_followers;
    } else {
      for (const val of Object.values(data)) {
        if (Array.isArray(val)) {
          items = items.concat(val);
        }
      }
    }
  }

  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const stringData = Array.isArray(item.string_list_data) ? item.string_list_data[0] : null;
    const timestamp = stringData?.timestamp ?? item.timestamp ?? null;

    let username = null;
    if (stringData?.value && typeof stringData.value === "string") {
      username = stringData.value.trim();
    } else if (item.title && typeof item.title === "string") {
      username = item.title.trim();
    } else if (stringData?.href) {
      username = extractUsernameFromHref(stringData.href);
    }

    if (username) {
      addAccountToMap(targetMap, username, timestamp);
    }
  }
}

function parseHtmlEntries(htmlText, targetMap) {
  const doc = new DOMParser().parseFromString(htmlText, "text/html");
  const links = doc.querySelectorAll('a[href*="instagram.com"]');
  for (const link of links) {
    const href = link.getAttribute("href") || "";
    const fromHref = extractUsernameFromHref(href);
    const fromText = (link.textContent || "").trim();
    const username = fromHref || (parseInstagramProfile(fromText)?.username ?? null);
    if (username) {
      addAccountToMap(targetMap, username, null);
    }
  }
}

function classifyExportFile(filePath) {
  const name = filePath.split("/").pop().toLowerCase();
  if (/^followers(_\d+)?\.(json|html|htm)$/.test(name)) {
    return "followers";
  }
  if (/^following(_\d+)?\.(json|html|htm)$/.test(name)) {
    return "following";
  }
  return null;
}

function computeComparison(prevFollowersMap = null) {
  const notFollowingBack = [];
  const mutuals = [];
  const fans = [];
  const unfollowed = [];
  const newFollowers = [];

  for (const [key, account] of state.following.entries()) {
    if (state.followers.has(key)) {
      mutuals.push(account);
    } else {
      notFollowingBack.push(account);
    }
  }

  for (const [key, account] of state.followers.entries()) {
    if (!state.following.has(key)) {
      fans.push(account);
    }
  }

  if (prevFollowersMap && prevFollowersMap.size > 0) {
    for (const [key, oldAcc] of prevFollowersMap.entries()) {
      if (!state.followers.has(key)) {
        unfollowed.push(oldAcc);
      }
    }
    for (const [key, curAcc] of state.followers.entries()) {
      if (!prevFollowersMap.has(key)) {
        newFollowers.push(curAcc);
      }
    }
  }

  const byUsername = (a, b) => a.username.localeCompare(b.username, "es", { sensitivity: "base" });
  state.notFollowingBack = notFollowingBack.sort(byUsername);
  state.mutuals = mutuals.sort(byUsername);
  state.fans = fans.sort(byUsername);
  state.unfollowed = unfollowed.sort(byUsername);
  state.newFollowers = newFollowers.sort(byUsername);
}

function clearActiveResults() {
  state.followers.clear();
  state.following.clear();
  state.notFollowingBack = [];
  state.unfollowed = [];
  state.newFollowers = [];
  state.mutuals = [];
  state.fans = [];
  state.previousSnapshotDate = null;
  state.currentSnapshotDate = null;
}

function loadProfileFromHistory(username) {
  clearActiveResults();

  if (!username) {
    setStatusPill("Esperando perfil", "ready");
    renderResults();
    return;
  }

  const store = loadStore();
  const record = store[username.toLowerCase()];

  if (!record || !record.latest) {
    setStatusPill("Listo para analizar", "ready");
    renderResults();
    return;
  }

  state.followers = deserializeAccountMap(record.latest.followers);
  state.following = deserializeAccountMap(record.latest.following);
  state.currentSnapshotDate = record.latest.savedAt;
  state.previousSnapshotDate = record.previous?.savedAt ?? null;

  const prevFollowersMap = record.previous ? deserializeAccountMap(record.previous.followers) : null;
  computeComparison(prevFollowersMap);
  setStatusPill("Historial cargado", "done");
  renderResults();
}

function saveProfileSnapshot(followersMap, followingMap) {
  const effectiveUsername = state.username || "perfil_actual";
  const store = loadStore();
  const key = effectiveUsername.toLowerCase();
  const existing = store[key];

  const newSnapshot = {
    savedAt: new Date().toISOString(),
    followers: serializeAccountMap(followersMap),
    following: serializeAccountMap(followingMap),
  };

  store[key] = {
    username: effectiveUsername,
    previous: existing?.latest ?? null,
    latest: newSnapshot,
  };

  saveStore(store);
  state.previousSnapshotDate = store[key].previous?.savedAt ?? null;
  state.currentSnapshotDate = newSnapshot.savedAt;

  return store[key].previous ? deserializeAccountMap(store[key].previous.followers) : null;
}

function renderSavedProfilesChips() {
  const store = loadStore();
  const entries = Object.values(store);

  if (entries.length === 0) {
    savedProfilesSection.classList.add("hidden");
    savedProfilesList.innerHTML = "";
    return;
  }

  savedProfilesSection.classList.remove("hidden");
  savedProfilesList.innerHTML = "";

  for (const entry of entries) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "profile-chip";
    if (state.username && entry.username.toLowerCase() === state.username.toLowerCase()) {
      btn.classList.add("active");
    }
    const count = entry.latest?.followers?.length ?? 0;
    btn.textContent = `@${entry.username} (${count})`;
    btn.addEventListener("click", () => {
      const profile = {
        username: entry.username,
        profileUrl: `https://www.instagram.com/${entry.username}/`,
      };
      profileInput.value = profile.profileUrl;
      updateProfileUI(profile, true);
      hideFeedback();
    });
    savedProfilesList.appendChild(btn);
  }
}

function updateProfileUI(profile, loadSaved = true) {
  if (!profile) {
    state.username = "";
    state.profileUrl = "";
    badgeUsername.textContent = "Sin perfil";
    detectedUsername.textContent = "Ninguno";
    detectedUrl.textContent = "Introduce un enlace o @usuario arriba";
    detectedUrl.href = "https://www.instagram.com/";
    profileExternalLink.href = "https://www.instagram.com/";
    dropTargetUser.textContent = "";
    resultsProfileTitle.textContent = "";
    emptyUserLabel.textContent = "";
    document.title = "Instagram Unfollowers Analyzer";
  } else {
    state.username = profile.username;
    state.profileUrl = profile.profileUrl;
    badgeUsername.textContent = `@${profile.username}`;
    detectedUsername.textContent = `@${profile.username}`;
    detectedUrl.textContent = profile.profileUrl;
    detectedUrl.href = profile.profileUrl;
    profileExternalLink.href = profile.profileUrl;
    dropTargetUser.textContent = `de @${profile.username}`;
    resultsProfileTitle.textContent = `para @${profile.username}`;
    emptyUserLabel.textContent = `@${profile.username}`;
    document.title = `Instagram Unfollowers — @${profile.username}`;
  }

  if (loadSaved) {
    loadProfileFromHistory(state.username);
  }
  renderSavedProfilesChips();
}

async function processUploadedFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  hideFeedback();
  setStatusPill("Procesando archivos...", "ready");
  const label = state.username ? `@${state.username}` : "tu cuenta";
  showFeedback(`Analizando exportación oficial para ${label}...`, "info");

  const nextFollowers = new Map();
  const nextFollowing = new Map();
  let matchedFollowersFiles = 0;
  let matchedFollowingFiles = 0;

  try {
    for (const file of files) {
      const lowerName = file.name.toLowerCase();

      if (lowerName.endsWith(".zip")) {
        if (typeof JSZip === "undefined") {
          throw new Error("No se pudo cargar JSZip en el navegador. Verifica tu conexión o sube los archivos JSON/HTML sueltos.");
        }
        const zip = await JSZip.loadAsync(file);
        const entries = Object.values(zip.files).filter((entry) => !entry.dir);

        for (const entry of entries) {
          const kind = classifyExportFile(entry.name);
          if (!kind) continue;

          const content = await entry.async("string");
          const targetMap = kind === "followers" ? nextFollowers : nextFollowing;
          if (entry.name.toLowerCase().endsWith(".json")) {
            parseJsonEntries(JSON.parse(content), targetMap);
          } else {
            parseHtmlEntries(content, targetMap);
          }

          if (kind === "followers") matchedFollowersFiles++;
          else matchedFollowingFiles++;
        }
      } else {
        const kind = classifyExportFile(file.name);
        if (!kind) continue;
        const content = await file.text();
        const targetMap = kind === "followers" ? nextFollowers : nextFollowing;
        if (lowerName.endsWith(".json")) {
          parseJsonEntries(JSON.parse(content), targetMap);
        } else {
          parseHtmlEntries(content, targetMap);
        }
        if (kind === "followers") matchedFollowersFiles++;
        else matchedFollowingFiles++;
      }
    }

    if (matchedFollowersFiles === 0 || matchedFollowingFiles === 0) {
      setStatusPill("Faltan archivos de exportación", "error");
      showFeedback(
        `No se encontraron ambas listas requeridas (detectados: ${matchedFollowersFiles} archivo(s) de seguidores, ${matchedFollowingFiles} archivo(s) de seguidos). Exporta "Seguidores y seguidos" desde Instagram.`,
        "error"
      );
      return;
    }

    state.followers = nextFollowers;
    state.following = nextFollowing;

    const prevFollowersMap = saveProfileSnapshot(nextFollowers, nextFollowing);
    computeComparison(prevFollowersMap);
    renderSavedProfilesChips();
    renderResults();

    setStatusPill("Análisis completado", "done");
    const unfollowedMsg = prevFollowersMap
      ? ` | ${state.unfollowed.length} te dejaron de seguir desde el análisis anterior.`
      : " | Primer snapshot guardado: la próxima vez que subas una exportación verás quién te dejó de seguir.";
    showFeedback(
      `Listo para ${label}: ${state.followers.size} seguidores, ${state.following.size} seguidos, ${state.notFollowingBack.length} no te siguen de vuelta${unfollowedMsg}`,
      "success"
    );
  } catch (err) {
    console.error(err);
    setStatusPill("Error al procesar", "error");
    showFeedback(`Error al leer los archivos: ${err.message}`, "error");
  }
}

function formatTimestamp(ts) {
  if (!ts) return "Enlace directo verificado";
  const date = new Date(ts * 1000);
  if (Number.isNaN(date.getTime())) return "Enlace directo verificado";
  return `Desde ${date.toLocaleDateString("es-ES")}`;
}

function formatDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
}

function renderResults() {
  const hasData = state.followers.size > 0 || state.following.size > 0;
  const hasPrevious = Boolean(state.previousSnapshotDate);
  const label = state.username ? `@${state.username}` : "tu cuenta";

  followersCount.textContent = hasData ? state.followers.size.toLocaleString("es-ES") : "—";
  followingCount.textContent = hasData ? state.following.size.toLocaleString("es-ES") : "—";
  notFollowingBackCount.textContent = hasData ? state.notFollowingBack.length.toLocaleString("es-ES") : "—";
  unfollowedCount.textContent = hasData ? (hasPrevious ? state.unfollowed.length.toLocaleString("es-ES") : "0*") : "—";
  newFollowersCount.textContent = hasData ? (hasPrevious ? state.newFollowers.length.toLocaleString("es-ES") : "0*") : "—";

  tabCountNotFollowingBack.textContent = state.notFollowingBack.length;
  tabCountUnfollowed.textContent = state.unfollowed.length;
  tabCountNewFollowers.textContent = state.newFollowers.length;
  tabCountMutuals.textContent = state.mutuals.length;
  tabCountFans.textContent = state.fans.length;

  searchInput.disabled = !hasData;
  exportCsvBtn.disabled = !hasData;
  clearHistoryBtn.disabled = !hasData;

  if (!hasData) {
    historyBanner.classList.add("hidden");
    emptyState.classList.remove("hidden");
    resultsList.classList.add("hidden");
    resultsList.innerHTML = "";
    resultsSubtitle.textContent = state.username
      ? `Esperando exportación oficial de @${state.username}...`
      : "Introduce tu perfil y sube tu exportación oficial para analizar...";
    return;
  }

  resultsSubtitle.textContent = `Último análisis de ${label}: ${formatDateTime(state.currentSnapshotDate)}`;

  historyBanner.classList.remove("hidden");
  if (hasPrevious) {
    historyBanner.textContent = `Comparando tu análisis actual (${formatDateTime(state.currentSnapshotDate)}) contra el anterior (${formatDateTime(state.previousSnapshotDate)}): ${state.unfollowed.length} cuenta(s) te dejaron de seguir y ${state.newFollowers.length} nueva(s) te siguen.`;
  } else {
    historyBanner.textContent = `Primer registro guardado para ${label} (${formatDateTime(state.currentSnapshotDate)}). Para ver quién te deja de seguir con el tiempo, vuelve a subir una nueva exportación oficial más adelante.`;
  }

  emptyState.classList.add("hidden");
  resultsList.classList.remove("hidden");

  const activeList = state[state.activeTab] || [];
  const query = state.searchQuery.trim().toLowerCase().replace(/^@+/, "");
  const filtered = query
    ? activeList.filter((item) => item.username.toLowerCase().includes(query))
    : activeList;

  if (filtered.length === 0) {
    const emptyMsg =
      !hasPrevious && (state.activeTab === "unfollowed" || state.activeTab === "newFollowers")
        ? "Esta pestaña compara el análisis actual con uno anterior. Sube una nueva exportación en el futuro para detectar bajas y nuevos seguidores."
        : "No hay cuentas en esta categoría.";
    resultsList.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;"><p class="muted">${emptyMsg}</p></div>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const account of filtered) {
    const card = document.createElement("div");
    card.className = "user-item";

    const meta = document.createElement("div");
    meta.className = "user-meta";

    const handle = document.createElement("span");
    handle.className = "user-handle";
    handle.textContent = `@${account.username}`;

    const date = document.createElement("span");
    date.className = "user-date";
    date.textContent = formatTimestamp(account.timestamp);

    meta.append(handle, date);

    const link = document.createElement("a");
    link.className = "user-link";
    link.href = account.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Ver perfil ↗";

    card.append(meta, link);
    fragment.appendChild(card);
  }

  resultsList.innerHTML = "";
  resultsList.appendChild(fragment);
}

function exportActiveListToCsv() {
  const activeList = state[state.activeTab] || [];
  if (activeList.length === 0) return;

  const headers = ["username", "profile_url", "timestamp_iso"];
  const rows = activeList.map((item) => {
    const iso = item.timestamp ? new Date(item.timestamp * 1000).toISOString() : "";
    return [`"${item.username}"`, `"${item.url}"`, `"${iso}"`].join(",");
  });

  const csvContent = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `${state.username || "instagram"}_${state.activeTab}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Event Listeners
profileForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const parsed = parseInstagramProfile(profileInput.value);
  if (!parsed) {
    setStatusPill("Enlace o usuario inválido", "error");
    showFeedback("Introduce un enlace válido de Instagram (ej. https://www.instagram.com/tu_usuario/) o un @usuario.", "error");
    return;
  }
  updateProfileUI(parsed, true);
  hideFeedback();
});

profileInput.addEventListener("input", () => {
  const val = profileInput.value.trim();
  if (!val) {
    updateProfileUI(null, true);
    hideFeedback();
    return;
  }
  const parsed = parseInstagramProfile(val);
  if (parsed) {
    updateProfileUI(parsed, true);
  }
});

resetDefaultBtn.addEventListener("click", () => {
  profileInput.value = "";
  updateProfileUI(null, true);
  hideFeedback();
});

selectFileBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});

dropZone.addEventListener("click", () => fileInput.click());
dropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragover");
});

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  if (e.dataTransfer?.files?.length) {
    processUploadedFiles(e.dataTransfer.files);
  }
});

fileInput.addEventListener("change", (e) => {
  if (e.target.files?.length) {
    processUploadedFiles(e.target.files);
    fileInput.value = "";
  }
});

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    tabButtons.forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");
    state.activeTab = btn.dataset.tab;
    renderResults();
  });
});

searchInput.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderResults();
});

exportCsvBtn.addEventListener("click", exportActiveListToCsv);

clearHistoryBtn.addEventListener("click", () => {
  const store = loadStore();
  const key = (state.username || "perfil_actual").toLowerCase();
  delete store[key];
  saveStore(store);
  state.searchQuery = "";
  searchInput.value = "";
  hideFeedback();
  loadProfileFromHistory(state.username);
  renderSavedProfilesChips();
});

// Initialize neutral state on load (no prefilled personal username)
updateProfileUI(null, true);
