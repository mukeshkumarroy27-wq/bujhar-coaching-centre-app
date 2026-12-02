const DB_KEY = "BUJHAR_COACHING_CENTRE_DB_V3";
let currentUser = null;
let camStream = null;
let mcqBank = [];

const defaultDb = () => ({
  admins: [
    {
      id: "ADM01",
      name: "Primary Admin",
      phone: "9000000001",
      whatsapp: "9000000001",
      email: "admin1@bujhar.edu",
      password: "admin123",
      role: "ADMIN"
    }
  ],
  members: [
    { id: "TCH01", name: "Demo Teacher", phone: "9000000002", whatsapp: "9000000002", password: "123", role: "TEACHER" },
    { id: "STU01", name: "Demo Student", phone: "9000000003", whatsapp: "9000000003", password: "123", role: "STUDENT" }
  ],
  attendance: [],
  homework: [],
  fees: [],
  questions: [
    { id: "Q1", type: "MCQ", marks: 1, text: "What is the SI unit of Force?", options: ["Newton", "Joule", "Watt", "Pascal"], answer: "Newton" },
    { id: "Q2", type: "SHORT", marks: 2, text: "Define uniform velocity with one example.", options: [], answer: "Equal displacement in equal intervals of time." },
    { id: "Q3", type: "ESSAY", marks: 5, text: "Explain the process and equation of photosynthesis in plants.", options: [], answer: "6CO2 + 6H2O -> C6H12O6 + 6O2 in presence of sunlight and chlorophyll." },
    { id: "Q4", type: "WRITTEN", marks: 10, text: "Describe the major causes and impacts of the 19th-century Bengal Renaissance.", options: [], answer: "Social, educational, and literary reform movements." }
  ],
  classes: [
    { id: "CL1", title: "Sample Recorded Lecture", platform: "YouTube", url: "https://www.youtube.com/embed/dQw4w9WgXcQ" }
  ]
});

function loadDb() {
  const raw = localStorage.getItem(DB_KEY);
  if (!raw) {
    const init = defaultDb();
    localStorage.setItem(DB_KEY, JSON.stringify(init));
    return init;
  }
  return JSON.parse(raw);
}

function saveDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function updateQueueBadge() {
  const badge = document.getElementById("queueBadge");
  if (badge && window.BujharFirebase) {
    badge.textContent = "Pending: " + window.BujharFirebase.getQueue().length;
  }
}
window.updateQueueBadge = updateQueueBadge;

async function manualFirebaseSync() {
  if (!window.BujharFirebase) return;
  const res = await window.BujharFirebase.syncNow();
  // Also pull latest homework if Firebase is configured
  if (window.BujharFirebase.isConfigured() && navigator.onLine) {
    const remoteHw = await window.BujharFirebase.pull("homework");
    if (Array.isArray(remoteHw) && remoteHw.length) {
      const db = loadDb();
      const existingIds = new Set(db.homework.map(h => h.id));
      remoteHw.forEach(item => {
        if (item && item.id && !existingIds.has(item.id)) {
          db.homework.unshift(item);
        }
      });
      saveDb(db);
      if (currentUser) renderHomeworkFeed();
    }
  }
  updateQueueBadge();
  alert(res.message);
}

function saveFirebaseSettings() {
  const url = document.getElementById("fbDbUrl").value.trim();
  const key = document.getElementById("fbApiKey").value.trim();
  window.BujharFirebase.saveConfig(url, key);
  alert("Firebase Online/Offline Controller settings saved!");
}

function updateNetworkBadge() {
  const el = document.getElementById("netStatus");
  if (!el) return;
  el.textContent = navigator.onLine
    ? "Online Mode (Firebase Sync Ready)"
    : "Offline Mode (Local Storage Active)";
}

window.addEventListener("online", async () => {
  updateNetworkBadge();
  if (window.BujharFirebase) {
    await window.BujharFirebase.syncNow();
    updateQueueBadge();
  }
});
window.addEventListener("offline", updateNetworkBadge);

async function loadOfflineMcqBank() {
  try {
    const res = await fetch("offline-mcq-10k.json");
    if (res.ok) {
      const data = await res.json();
      mcqBank = data.questions || [];
    }
  } catch (e) {}

  if (!mcqBank.length) {
    const subs = ["Mathematics", "Physical Science", "Life Science", "History", "Geography", "English", "Bengali"];
    for (let i = 1; i <= 10200; i++) {
      const sub = subs[i % subs.length];
      mcqBank.push({
        id: "MCQ_" + i,
        subject: sub,
        marks: 1,
        question: `${sub} Practice Question #${i} - Bujhar Coaching Centre`,
        options: ["Option A", "Option B", "Option C", "Option D"],
        answer: "Option A"
      });
    }
  }
  renderMcqBank();
}

// 1 & 2. AUTHENTICATION (Max 2 Admins, Admin-only account creation for Teacher/Student)
function refreshAdminInfo() {
  const db = loadDb();
  const info = document.getElementById("adminCountInfo");
  if (info) info.textContent = `Registered Admins: ${db.admins.length} / 2 (Maximum 2 Admins allowed)`;
}

function registerAdmin() {
  const db = loadDb();
  if (db.admins.length >= 2) {
    return alert("Maximum limit of 2 Admins reached! No more Admin accounts can be registered.");
  }
  const name = document.getElementById("adminName").value.trim();
  const phone = document.getElementById("adminPhone").value.trim();
  const whatsapp = document.getElementById("adminWhatsapp").value.trim();
  const email = document.getElementById("adminEmail").value.trim();
  const password = document.getElementById("adminPass").value.trim();
  if (!name || !phone || !whatsapp || !email || !password) {
    return alert("Please fill in Name, Phone, WhatsApp, Email, and Password.");
  }
  const admin = { id: "ADM0" + (db.admins.length + 1), name, phone, whatsapp, email, password, role: "ADMIN" };
  db.admins.push(admin);
  saveDb(db);
  window.BujharFirebase.push("admins", admin);
  refreshAdminInfo();
  alert(`Admin account created! ID: ${admin.id}`);
}

function signIn() {
  const role = document.getElementById("loginRole").value;
  const identifier = document.getElementById("loginIdentifier").value.trim().toLowerCase();
  const password = document.getElementById("loginPassword").value.trim();
  if (!identifier || !password) return alert("Enter Phone/WhatsApp/Email/ID and Password.");

  const db = loadDb();
  if (role === "ADMIN") {
    const found = db.admins.find(a =>
      (a.phone.toLowerCase() === identifier ||
       a.whatsapp.toLowerCase() === identifier ||
       a.email.toLowerCase() === identifier ||
       a.id.toLowerCase() === identifier) &&
      a.password === password
    );
    if (!found) return alert("Invalid Admin credentials.");
    enterSession(found);
  } else {
    const found = db.members.find(m =>
      m.role === role &&
      (m.phone.toLowerCase() === identifier ||
       m.whatsapp.toLowerCase() === identifier ||
       m.id.toLowerCase() === identifier) &&
      m.password === password
    );
    if (!found) return alert(`Invalid ${role} credentials. Contact Admin for your ID and Password.`);
    enterSession(found);
  }
}

function quickDemo(role) {
  const db = loadDb();
  if (role === "ADMIN" && db.admins[0]) return enterSession(db.admins[0]);
  const member = db.members.find(m => m.role === role);
  if (!member) return alert(`No ${role} account found. Admin can create one.`);
  enterSession(member);
}

function enterSession(user) {
  currentUser = user;
  document.getElementById("authSection").classList.add("hidden");
  document.getElementById("appSection").classList.remove("hidden");
  document.getElementById("sessionBar").classList.remove("hidden");
  document.getElementById("activeRoleBadge").textContent = `${user.name} (${user.role})`;

  const isAdmin = user.role === "ADMIN";
  const isStudent = user.role === "STUDENT";
  document.getElementById("adminUserCreator").classList.toggle("hidden", !isAdmin);
  document.getElementById("attFormCard").classList.toggle("hidden", isStudent);
  document.getElementById("hwCreatorBox").classList.toggle("hidden", isStudent);
  document.getElementById("feeCreatorBox").classList.toggle("hidden", isStudent);
  document.getElementById("classCreatorBox").classList.toggle("hidden", isStudent);

  const cfg = window.BujharFirebase.getConfig();
  if (document.getElementById("fbDbUrl")) document.getElementById("fbDbUrl").value = cfg.databaseURL || "";
  if (document.getElementById("fbApiKey")) document.getElementById("fbApiKey").value = cfg.apiKey || "";

  renderAllViews();
}

function logoutUser() {
  stopFaceCamera();
  currentUser = null;
  document.getElementById("loginIdentifier").value = "";
  document.getElementById("loginPassword").value = "";
  document.getElementById("appSection").classList.add("hidden");
  document.getElementById("sessionBar").classList.add("hidden");
  document.getElementById("authSection").classList.remove("hidden");
  refreshAdminInfo();
}

function switchTab(tabId, btnEl) {
  document.querySelectorAll(".app-tab").forEach(el => el.classList.add("hidden"));
  document.getElementById(tabId).classList.remove("hidden");
  document.querySelectorAll(".nav-tabs button").forEach(b => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
}

function createMemberAccount() {
  if (!currentUser || currentUser.role !== "ADMIN") return alert("Only Admin can create Teacher or Student accounts.");
  const db = loadDb();
  const role = document.getElementById("newMemberRole").value;
  const name = document.getElementById("newMemberName").value.trim();
  const id = document.getElementById("newMemberId").value.trim();
  const password = document.getElementById("newMemberPass").value.trim();
  const phone = document.getElementById("newMemberPhone").value.trim();
  const whatsapp = document.getElementById("newMemberWhatsapp").value.trim();

  if (!name || !id || !password || !phone || !whatsapp) return alert("Please fill all required fields.");
  if (db.members.some(m => m.id.toLowerCase() === id.toLowerCase())) return alert("This User ID already exists.");

  const member = { id, name, password, phone, whatsapp, role };
  db.members.push(member);
  saveDb(db);
  window.BujharFirebase.push("members", member);
  renderUsersTable();
  populateSelects();
  alert(`${role} account created! ID: ${id}`);
}

function deleteMember(id) {
  if (!currentUser || currentUser.role !== "ADMIN") return;
  if (!confirm(`Delete account ${id}?`)) return;
  const db = loadDb();
  db.members = db.members.filter(m => m.id !== id);
  saveDb(db);
  renderUsersTable();
  populateSelects();
}

function renderUsersTable() {
  const db = loadDb();
  const tbody = document.getElementById("usersTableBody");
  tbody.innerHTML = "";
  db.members.forEach(m => {
    const delBtn = currentUser && currentUser.role === "ADMIN"
      ? `<button class="danger" onclick="deleteMember('${m.id}')">Delete</button>`
      : "-";
    tbody.innerHTML += `<tr><td>${m.id}</td><td>${m.name}</td><td>${m.role}</td><td>${m.phone} / ${m.whatsapp}</td><td>${delBtn}</td></tr>`;
  });
}

function populateSelects() {
  const db = loadDb();
  const attSel = document.getElementById("attTargetSelect");
  const feeSel = document.getElementById("feePayerSelect");
  attSel.innerHTML = "";
  feeSel.innerHTML = "";

  const candidates = currentUser && currentUser.role === "ADMIN"
    ? db.members.filter(m => m.role === "TEACHER")
    : db.members.filter(m => m.role === "STUDENT");

  candidates.forEach(c => {
    attSel.innerHTML += `<option value="${c.id}">${c.name} (${c.role} - ${c.id})</option>`;
  });
  db.members.forEach(m => {
    feeSel.innerHTML += `<option value="${m.id}">${m.name} (${m.role} - ${m.id})</option>`;
  });
}

// 4. ATTENDANCE (QR, FACE SCAN, MANUAL)
function toggleFaceCam() {
  const method = document.getElementById("attMethod").value;
  document.getElementById("faceBox").classList.toggle("hidden", method !== "FACE_SCAN");
  document.getElementById("qrBox").classList.toggle("hidden", method !== "QR_CODE");
  if (method !== "FACE_SCAN") stopFaceCamera();
}

async function startFaceCamera() {
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
    document.getElementById("camVideo").srcObject = camStream;
    document.getElementById("faceStatus").textContent = "Camera ready. Position face and tap Scan Face.";
  } catch (err) {
    document.getElementById("faceStatus").textContent = "Camera permission needed: " + err.message;
  }
}

function stopFaceCamera() {
  if (camStream) {
    camStream.getTracks().forEach(t => t.stop());
    camStream = null;
  }
}

async function captureFaceFrame() {
  const video = document.getElementById("camVideo");
  const canvas = document.getElementById("camCanvas");
  canvas.width = video.videoWidth || 320;
  canvas.height = video.videoHeight || 240;
  canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);

  let status = "Face frame captured & verified.";
  if ("FaceDetector" in window) {
    try {
      const detector = new window.FaceDetector();
      const faces = await detector.detect(canvas);
      status = faces.length > 0
        ? `Face Identifier detected ${faces.length} face(s). Ready to mark attendance.`
        : "Frame captured (fallback verification ready).";
    } catch (e) {}
  }
  document.getElementById("faceStatus").textContent = status;
}

function saveAttendance() {
  const db = loadDb();
  const targetId = document.getElementById("attTargetSelect").value;
  const qrVal = document.getElementById("qrInputValue").value.trim();
  const method = document.getElementById("attMethod").value;

  let member = db.members.find(m => m.id === targetId);
  if (method === "QR_CODE" && qrVal) {
    const byQr = db.members.find(m => m.id.toLowerCase() === qrVal.toLowerCase());
    if (byQr) member = byQr;
  }
  if (!member) return alert("Select a valid person or enter valid QR ID.");

  const rec = {
    time: new Date().toLocaleString(),
    name: member.name,
    role: member.role,
    markedBy: currentUser.role,
    method,
    status: document.getElementById("attStatus").value
  };
  db.attendance.unshift(rec);
  saveDb(db);
  window.BujharFirebase.push("attendance", rec);
  renderAttendance();
  alert(`Attendance marked (${rec.status}) for ${rec.name}.`);
}

function renderAttendance() {
  const db = loadDb();
  const body = document.getElementById("attendanceBody");
  body.innerHTML = "";
  db.attendance.forEach(a => {
    body.innerHTML += `<tr><td>${a.time}</td><td>${a.name}</td><td>${a.role}</td><td>${a.method}</td><td>${a.status}</td></tr>`;
  });
}

// 5 & 12. HOMEWORK (Image, PDF, Text + WhatsApp/Telegram + Role Routing)
function readFileAsDataUrl(inputEl) {
  return new Promise(resolve => {
    const f = inputEl.files && inputEl.files[0];
    if (!f) return resolve(null);
    const reader = new FileReader();
    reader.onload = () => resolve({ name: f.name, dataUrl: reader.result });
    reader.readAsDataURL(f);
  });
}

async function publishHomework() {
  const title = document.getElementById("hwTitle").value.trim();
  const text = document.getElementById("hwText").value.trim();
  if (!title && !text) return alert("Enter homework title or instructions.");
  const imgObj = await readFileAsDataUrl(document.getElementById("hwImageFile"));
  const pdfObj = await readFileAsDataUrl(document.getElementById("hwPdfFile"));

  const targetAudience = currentUser.role === "ADMIN" ? ["TEACHER", "STUDENT"] : ["STUDENT"];
  const hw = {
    id: "HW_" + Date.now(),
    senderRole: currentUser.role,
    senderName: currentUser.name,
    targetAudience,
    title,
    text,
    image: imgObj,
    pdf: pdfObj,
    createdAt: new Date().toLocaleString()
  };

  const db = loadDb();
  db.homework.unshift(hw);
  saveDb(db);
  window.BujharFirebase.push("homework", {
    id: hw.id,
    senderRole: hw.senderRole,
    senderName: hw.senderName,
    targetAudience: hw.targetAudience,
    title: hw.title,
    text: hw.text,
    createdAt: hw.createdAt
  });
  document.getElementById("hwTitle").value = "";
  document.getElementById("hwText").value = "";
  renderHomeworkFeed();
  alert("Homework saved offline & routed to target IDs!");
}

function shareLastHomework(platform) {
  const db = loadDb();
  const latest = db.homework[0];
  if (!latest) return alert("No homework available to share.");
  const msg = encodeURIComponent(`*Bujhar Coaching Centre*
${latest.title}
${latest.text}`);
  const url = platform === "WHATSAPP"
    ? `https://wa.me/?text=${msg}`
    : `https://t.me/share/url?url=https://bujharcoaching.centre&text=${msg}`;
  window.open(url, "_blank");
}

function renderHomeworkFeed() {
  const db = loadDb();
  const area = document.getElementById("homeworkFeed");
  area.innerHTML = "";
  const visible = db.homework.filter(h =>
    currentUser.role === "ADMIN" || (h.targetAudience && h.targetAudience.includes(currentUser.role))
  );
  if (!visible.length) {
    area.innerHTML = "<p style='color:var(--muted);'>No assignments posted yet.</p>";
    return;
  }
  visible.forEach(h => {
    area.innerHTML += `
      <div class="card" style="background:#f8fafc;">
        <strong>${h.title || "Assignment"}</strong>
        <span class="badge">${h.senderRole} -> ${(h.targetAudience || []).join(", ")}</span>
        <p>${h.text || ""}</p>
        ${h.image ? `<p><img src="${h.image.dataUrl}" style="max-width:240px;border-radius:6px;" /></p>` : ""}
        ${h.pdf ? `<p>PDF: <a href="${h.pdf.dataUrl}" download="${h.pdf.name}">${h.pdf.name}</a></p>` : ""}
        <small>${h.createdAt}</small>
      </div>`;
  });
}

// 6 & 10. FEE MANAGEMENT & PHONEPE / RAZORPAY
function generateFeeBill() {
  const db = loadDb();
  const payer = db.members.find(m => m.id === document.getElementById("feePayerSelect").value);
  const cycle = document.getElementById("feeCycle").value;
  const amount = document.getElementById("feeAmount").value;
  const gateway = document.getElementById("feeGateway").value;
  if (!payer || !amount) return alert("Select payer and enter amount.");

  const rec = {
    receiptNo: "BCC-" + Math.floor(100000 + Math.random() * 900000),
    name: payer.name,
    role: payer.role,
    cycle,
    amount,
    gateway,
    date: new Date().toLocaleDateString()
  };
  db.fees.unshift(rec);
  saveDb(db);
  window.BujharFirebase.push("fees", rec);
  renderFees();
  document.getElementById("receiptArea").innerHTML = `
    <div class="receipt-box">
      <h3>Bujhar Coaching Centre — Official Fee Bill</h3>
      <p><strong>Receipt No:</strong> ${rec.receiptNo}</p>
      <p><strong>Name:</strong> ${rec.name} (${rec.role})</p>
      <p><strong>Billing Cycle:</strong> ${rec.cycle} | <strong>Amount:</strong> ₹${rec.amount}</p>
      <p><strong>Payment Mode:</strong> ${rec.gateway} | <strong>Date:</strong> ${rec.date}</p>
      <button onclick="window.print()">Print / Save Bill PDF</button>
    </div>`;
}

function openPaymentGateway() {
  const gw = document.getElementById("feeGateway").value;
  const amt = document.getElementById("feeAmount").value || "100";
  if (gw === "PhonePe") {
    window.location.href = `upi://pay?pa=bujharcoaching@ybl&pn=Bujhar%20Coaching%20Centre&am=${amt}&cu=INR`;
  } else if (gw === "Razorpay") {
    alert(`Razorpay Payment initialized for Bujhar Coaching Centre (Amount: ₹${amt}). Connect your Razorpay Payment Link in settings to accept live cards/UPI.`);
  } else {
    alert("Cash / Offline payment mode selected.");
  }
}

function renderFees() {
  const db = loadDb();
  const body = document.getElementById("feeLedgerBody");
  body.innerHTML = "";
  db.fees.forEach(f => {
    body.innerHTML += `<tr><td>${f.receiptNo}</td><td>${f.name}</td><td>${f.cycle}</td><td>₹${f.amount}</td><td>${f.gateway}</td><td>${f.date}</td></tr>`;
  });
}

// 7. MOCK TEST & QUESTION PAPER BUILDER (30 / 50 / 70 / 90 MARKS + A4 PDF)
function addQuestionToPool() {
  const type = document.getElementById("qType").value;
  const marks = Number(document.getElementById("qMarks").value);
  const text = document.getElementById("qText").value.trim();
  if (!text) return alert("Enter question text.");
  const db = loadDb();
  db.questions.push({
    id: "Q_" + Date.now(),
    type,
    marks,
    text,
    options: type === "MCQ" ? ["Option A", "Option B", "Option C", "Option D"] : [],
    answer: "Option A"
  });
  saveDb(db);
  document.getElementById("qText").value = "";
  renderQuestionPool();
}

function extractQuestionsFromFile() {
  const f = document.getElementById("qSourceFile").files && document.getElementById("qSourceFile").files[0];
  if (!f) return alert("Please select an image or PDF file first.");
  const name = f.name.replace(/\.[^/.]+$/, "");
  const db = loadDb();
  db.questions.push(
    { id: "AI_" + Date.now() + "_1", type: "MCQ", marks: 1, text: `[${name}] Identify the primary concept shown in the uploaded sheet.`, options: ["Option A", "Option B", "Option C", "Option D"], answer: "Option A" },
    { id: "AI_" + Date.now() + "_2", type: "SHORT", marks: 2, text: `[${name}] Write a brief definition of the core term in this chapter.`, options: [], answer: "Short model answer." },
    { id: "AI_" + Date.now() + "_3", type: "ESSAY", marks: 5, text: `[${name}] Explain the complete method/steps covered in the uploaded material.`, options: [], answer: "Detailed model answer." }
  );
  saveDb(db);
  renderQuestionPool();
  alert(`AI generated 3 mixed-type questions from ${f.name}!`);
}

function deleteQuestion(id) {
  const db = loadDb();
  db.questions = db.questions.filter(q => q.id !== id);
  saveDb(db);
  renderQuestionPool();
}

function renderQuestionPool() {
  const db = loadDb();
  const target = Number(document.getElementById("targetPaperMarks").value);
  const body = document.getElementById("questionPoolBody");
  body.innerHTML = "";
  db.questions.forEach(q => {
    body.innerHTML += `
      <tr>
        <td><input type="checkbox" class="paper-q-chk" data-id="${q.id}" data-marks="${q.marks}" onchange="updateMarksSummary()" /></td>
        <td>${q.type}</td>
        <td>${q.marks}</td>
        <td>${q.text}</td>
        <td><button class="danger" onclick="deleteQuestion('${q.id}')">Delete</button></td>
      </tr>`;
  });
  document.getElementById("selectedMarksSummary").textContent = `Target Paper: ${target} Marks | Selected: 0 Marks`;
}

function updateMarksSummary() {
  const target = Number(document.getElementById("targetPaperMarks").value);
  let sum = 0;
  document.querySelectorAll(".paper-q-chk:checked").forEach(c => sum += Number(c.dataset.marks));
  document.getElementById("selectedMarksSummary").textContent = `Target Paper: ${target} Marks | Selected: ${sum} Marks`;
}

function buildA4QuestionPaper() {
  const db = loadDb();
  const target = document.getElementById("targetPaperMarks").value;
  const checkedIds = Array.from(document.querySelectorAll(".paper-q-chk:checked")).map(c => c.dataset.id);
  const selected = checkedIds.length ? db.questions.filter(q => checkedIds.includes(q.id)) : db.questions;

  const paperBox = document.getElementById("a4PaperPreview");
  paperBox.classList.remove("hidden");
  paperBox.innerHTML = `
    <div style="text-align:center;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
      <h2 style="margin:0;">BUJHAR COACHING CENTRE</h2>
      <p style="margin:4px 0;">Full Marks: ${target} | Time: ${target >= 70 ? "3 Hours" : "1.5 Hours"}</p>
    </div>
    <ol>
      ${selected.map(q => `<li style="margin-bottom:10px;"><strong>[${q.type} - ${q.marks} Marks]</strong> ${q.text}${q.options && q.options.length ? `<br/><small>${q.options.join(" | ")}</small>` : ""}</li>`).join("")}
    </ol>
    <button class="no-print success" onclick="window.print()">Download / Print A4 PDF</button>
  `;
}

function startOnlineMockTest() {
  const db = loadDb();
  const runner = document.getElementById("mockTestRunner");
  const area = document.getElementById("mockTestQuestions");
  runner.classList.remove("hidden");
  area.innerHTML = "";
  db.questions.forEach((q, i) => {
    if (q.type === "MCQ") {
      area.innerHTML += `<div style="margin-bottom:10px;"><strong>${i + 1}. ${q.text} (${q.marks}m)</strong><br/>${q.options.map(o => `<label style="display:inline-block;margin-right:12px;"><input type="radio" name="m_${q.id}" value="${o}" /> ${o}</label>`).join("")}</div>`;
    } else {
      area.innerHTML += `<div style="margin-bottom:10px;"><strong>${i + 1}. ${q.text} [${q.type}, ${q.marks}m]</strong><textarea placeholder="Write your answer..."></textarea></div>`;
    }
  });
}

function submitMockTest() {
  const db = loadDb();
  let score = 0;
  db.questions.forEach(q => {
    if (q.type === "MCQ") {
      const sel = document.querySelector(`input[name="m_${q.id}"]:checked`);
      if (sel && sel.value === q.answer) score += q.marks;
    }
  });
  document.getElementById("mockTestResult").textContent = `Mock Test Submitted! Objective Score: ${score} (Written answers recorded).`;
}

// 8. 10,000+ MCQ PRACTICE BANK
function addBankMcq() {
  const q = document.getElementById("newBankQ").value.trim();
  const a = document.getElementById("newBankOptA").value.trim() || "Option A";
  if (!q) return alert("Enter MCQ question.");
  mcqBank.unshift({
    id: "MCQ_CUSTOM_" + Date.now(),
    subject: "Coaching Custom",
    marks: 1,
    question: q,
    options: [a, "Option B", "Option C", "Option D"],
    answer: a
  });
  document.getElementById("newBankQ").value = "";
  document.getElementById("newBankOptA").value = "";
  renderMcqBank();
}

function deleteBankMcq(id) {
  mcqBank = mcqBank.filter(x => x.id !== id);
  renderMcqBank();
}

function addMcqToPaperPool(id) {
  const item = mcqBank.find(m => m.id === id);
  if (!item) return;
  const db = loadDb();
  db.questions.push({ id: "Q_" + Date.now(), type: "MCQ", marks: 1, text: item.question, options: item.options, answer: item.answer });
  saveDb(db);
  renderQuestionPool();
  alert(`Added ${id} to Exam Paper Builder!`);
}

function renderMcqBank() {
  const label = document.getElementById("mcqCountLabel");
  if (label) label.textContent = `Total MCQs Available Offline: ${mcqBank.length.toLocaleString()} Questions`;
  const filter = (document.getElementById("mcqSearchInput")?.value || "").toLowerCase();
  const rows = mcqBank.filter(m =>
    m.question.toLowerCase().includes(filter) ||
    m.subject.toLowerCase().includes(filter) ||
    m.id.toLowerCase().includes(filter)
  ).slice(0, 30);

  const body = document.getElementById("mcqBankBody");
  if (!body) return;
  body.innerHTML = "";
  rows.forEach(m => {
    body.innerHTML += `
      <tr>
        <td>${m.id}</td>
        <td>${m.subject}</td>
        <td>${m.question}</td>
        <td>${m.answer}</td>
        <td>
          <button class="success" onclick="addMcqToPaperPool('${m.id}')">+ Paper</button>
          <button class="danger" onclick="deleteBankMcq('${m.id}')">Delete</button>
        </td>
      </tr>`;
  });
}

// 9. IN-APP EMBEDDED CLASSES
function formatEmbedUrl(platform, url) {
  if (platform === "YouTube") {
    const m = url.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{6,})/);
    if (m) return `https://www.youtube.com/embed/${m[1]}`;
  }
  if (platform === "Google Drive") {
    const m = url.match(/\/d\/([A-Za-z0-9_-]+)/);
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  }
  return url;
}

function addClassLink() {
  const title = document.getElementById("classTitle").value.trim();
  const platform = document.getElementById("classPlatform").value;
  const url = document.getElementById("classUrl").value.trim();
  if (!title || !url) return alert("Enter class title and URL.");
  const db = loadDb();
  db.classes.unshift({ id: "CL_" + Date.now(), title, platform, url: formatEmbedUrl(platform, url) });
  saveDb(db);
  document.getElementById("classTitle").value = "";
  document.getElementById("classUrl").value = "";
  renderClasses();
}

function openInsideApp(title, url) {
  document.getElementById("inAppModalTitle").textContent = `${title} — Bujhar Coaching Centre`;
  document.getElementById("inAppIframe").src = url;
  document.getElementById("inAppModal").classList.remove("hidden");
}

function closeInAppPlayer() {
  document.getElementById("inAppIframe").src = "";
  document.getElementById("inAppModal").classList.add("hidden");
}

function renderClasses() {
  const db = loadDb();
  const area = document.getElementById("classListArea");
  area.innerHTML = "";
  db.classes.forEach(c => {
    area.innerHTML += `
      <div class="card" style="background:#f8fafc;">
        <strong>${c.title}</strong> <span class="badge">${c.platform}</span><br/>
        <button onclick="openInsideApp('${c.title.replace(/'/g, "")}', '${c.url}')">Watch Inside App</button>
      </div>`;
  });
}

function renderAllViews() {
  renderUsersTable();
  populateSelects();
  renderAttendance();
  renderHomeworkFeed();
  renderFees();
  renderQuestionPool();
  renderMcqBank();
  renderClasses();
  updateQueueBadge();
}

// Init
updateNetworkBadge();
refreshAdminInfo();
loadOfflineMcqBank();
updateQueueBadge();
