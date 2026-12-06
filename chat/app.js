(function () {
  "use strict";

  const SESSION_KEY = "carr2vipChatSession";
  const DEMO_KEY = "carr2vipChatDemo";
  const GENERAL_ROOM = "general";

  const isFirebaseConfigured =
    typeof FIREBASE_CONFIG === "object" &&
    FIREBASE_CONFIG.apiKey !== "VOTRE_API_KEY" &&
    FIREBASE_CONFIG.databaseURL.indexOf("VOTRE_PROJET") === -1;

  let database = null;
  let currentUser = null;
  let currentRoom = GENERAL_ROOM;
  let messagesRef = null;

  const el = {};
  ["login-screen", "chat-screen", "login-form", "pseudo", "phone", "role",
   "connection-status", "connection-mode", "current-room-name", "room-select",
   "new-room-button", "logout-button", "messages", "presence-list",
   "message-form", "message-input"].forEach(function (id) {
    const key = id.replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); });
    el[key] = document.getElementById(id);
  });

  function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = String(value == null ? "" : value);
    return div.innerHTML;
  }

  function formatTime(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }

  function formatDay(ts) {
    return new Date(ts).toLocaleDateString("fr-FR", {
      weekday: "long", day: "numeric", month: "long"
    });
  }

  function sanitizeRoomId(name) {
    return name.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  }

  function appendMessageDom(msg) {
    if (msg.system) {
      const div = document.createElement("div");
      div.className = "message system";
      div.textContent = msg.text;
      el.messages.appendChild(div);
      return;
    }

    const mine = currentUser && msg.uid === currentUser.uid;
    const div = document.createElement("div");
    div.className = "message" + (mine ? " mine" : "");
    div.innerHTML =
      '<span class="meta">' + escapeHtml(msg.name) + " · " + formatTime(msg.ts) + "</span>" +
      '<span class="text">' + escapeHtml(msg.text) + "</span>";
    el.messages.appendChild(div);
  }

  function scrollToBottom() {
    el.messages.scrollTop = el.messages.scrollHeight;
  }

  function renderMessages(list) {
    el.messages.innerHTML = "";
    let lastDay = "";
    list.forEach(function (msg) {
      const day = formatDay(msg.ts);
      if (day !== lastDay) {
        appendMessageDom({ system: true, text: "— " + day + " —" });
        lastDay = day;
      }
      appendMessageDom(msg);
    });
    if (!list.length) {
      appendMessageDom({ system: true, text: "Aucun message pour l'instant. Lancez la conversation !" });
    }
    scrollToBottom();
  }

  function setStatus(text, offline) {
    el.connectionStatus.textContent = text;
    el.connectionStatus.className = "status" + (offline ? " offline" : "");
  }

  function initFirebase(callback) {
    if (!isFirebaseConfigured) return;
    try {
      firebase.initializeApp(FIREBASE_CONFIG);
      database = firebase.database();
      database.ref(".info/connected").once("value", function (snap) {
        callback(!!snap.val());
      }, function () {
        callback(false);
      });
    } catch (err) {
      console.error("Firebase indisponible :", err);
      callback(false);
    }
  }

  function newUid() {
    return "u_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function saveSession() {
    localStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
  }

  function loadSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch (e) {
      return null;
    }
  }

  function enterChat(user, online) {
    currentUser = user;
    saveSession();
    el.loginScreen.classList.add("hidden");
    el.chatScreen.classList.remove("hidden");
    el.connectionMode.textContent = online
      ? "Connecté en temps réel"
      : "Mode démo (hors ligne) — configurez Firebase pour discuter à distance";

    if (online) {
      el.roomSelect.classList.remove("hidden");
      el.newRoomButton.classList.remove("hidden");
      attachPresence();
      loadRoomsAndMessages();
      const userRef = database.ref("users/" + user.uid);
      userRef.onDisconnect().remove();
      userRef.set({ name: user.name, role: user.role, phone: user.phone || "" });
    } else {
      el.roomSelect.classList.add("hidden");
      el.newRoomButton.classList.add("hidden");
      currentRoom = GENERAL_ROOM;
      el.currentRoomName.textContent = "Salon général (démo)";
      renderMessages(loadDemoMessages());
    }
  }

  function attachPresence() {
    const listRef = database.ref("users");
    listRef.on("value", function (snap) {
      const users = snap.val() || {};
      const entries = Object.keys(users).map(function (uid) {
        return { uid: uid, name: users[uid].name || "Anonyme", role: users[uid].role || "" };
      });
      entries.sort(function (a, b) { return a.name.localeCompare(b.name, "fr"); });
      el.presenceList.innerHTML = entries.map(function (u) {
        return "<li><span class='dot'></span>" + escapeHtml(u.name) +
          " <small>" + escapeHtml(u.role) + "</small></li>";
      }).join("");
    });
  }

  function loadRoomsAndMessages() {
    database.ref("rooms").on("value", function (snap) {
      const rooms = snap.val() || {};
      const names = Object.keys(rooms).map(function (id) {
        return { id: id, label: rooms[id].name || id };
      });
      if (!rooms[GENERAL_ROOM]) {
        names.push({ id: GENERAL_ROOM, label: "Salon général" });
      }
      names.sort(function (a, b) {
        if (a.id === GENERAL_ROOM) return -1;
        if (b.id === GENERAL_ROOM) return 1;
        return a.label.localeCompare(b.label, "fr");
      });
      el.roomSelect.innerHTML = names.map(function (r) {
        return "<option value='" + escapeHtml(r.id) + "'>" + escapeHtml(r.label) + "</option>";
      }).join("");
      if (!names.some(function (r) { return r.id === currentRoom; })) {
        currentRoom = GENERAL_ROOM;
      }
      el.roomSelect.value = currentRoom;
    });

    bindMessages();
  }

  function bindMessages() {
    if (messagesRef) messagesRef.off();
    messagesRef = database.ref("messages/" + currentRoom).limitToLast(200);
    const list = [];
    el.messages.innerHTML = "";
    messagesRef.on("child_added", function (snap) {
      const msg = snap.val();
      if (!msg) return;
      list.push(msg);
      appendMessageDom(msg);
      scrollToBottom();
    });
    el.currentRoomName.textContent =
      el.roomSelect.selectedOptions && el.roomSelect.selectedOptions[0]
        ? el.roomSelect.selectedOptions[0].textContent
        : currentRoom;
  }

  function loadDemoMessages() {
    try {
      return JSON.parse(localStorage.getItem(DEMO_KEY)) || [];
    } catch (e) {
      return [];
    }
  }

  function saveDemoMessages(list) {
    localStorage.setItem(DEMO_KEY, JSON.stringify(list.slice(-200)));
  }

  function sendMessage(text) {
    const msg = {
      uid: currentUser.uid,
      name: currentUser.name,
      text: text,
      ts: Date.now()
    };

    if (database) {
      database.ref("messages/" + currentRoom).push(msg);
    } else {
      const list = loadDemoMessages();
      list.push(msg);
      saveDemoMessages(list);
      renderMessages(list);
    }
  }

  function leave() {
    if (database && currentUser) {
      database.ref("users/" + currentUser.uid).remove();
      if (messagesRef) messagesRef.off();
      if (database) {
        database.ref("rooms").off();
        database.ref("users").off();
      }
    }
    currentUser = null;
    messagesRef = null;
    localStorage.removeItem(SESSION_KEY);
    el.chatScreen.classList.add("hidden");
    el.loginScreen.classList.remove("hidden");
    el.presenceList.innerHTML = "";
  }

  el.loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    const name = el.pseudo.value.trim();
    if (!name) {
      setStatus("Veuillez saisir votre nom.", true);
      return;
    }
    const user = {
      uid: newUid(),
      name: name,
      phone: el.phone.value.trim(),
      role: el.role.value
    };

    setStatus("Connexion…");
    initFirebase(function (online) {
      enterChat(user, online);
    });
  });

  el.messageForm.addEventListener("submit", function (e) {
    e.preventDefault();
    const text = el.messageInput.value.trim();
    if (!text || !currentUser) return;
    sendMessage(text);
    el.messageInput.value = "";
  });

  el.roomSelect.addEventListener("change", function () {
    currentRoom = el.roomSelect.value;
    bindMessages();
  });

  el.newRoomButton.addEventListener("click", function () {
    if (!database) return;
    const name = prompt("Nom du nouveau salon (ex : Bien Cotonou) :");
    if (!name) return;
    const id = sanitizeRoomId(name);
    if (!id) return;
    database.ref("rooms/" + id).set({ name: name.trim(), createdAt: Date.now() });
    currentRoom = id;
    el.roomSelect.value = id;
    bindMessages();
  });

  el.logoutButton.addEventListener("click", leave);

  window.addEventListener("beforeunload", function () {
    if (database && currentUser) {
      database.ref("users/" + currentUser.uid).remove();
    }
  });

  const saved = loadSession();
  if (saved && saved.name) {
    setStatus("Reconnexion…");
    initFirebase(function (online) {
      enterChat(saved, online);
    });
  }
})();
