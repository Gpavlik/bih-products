let isAudioEnabled = false; // Звук вимкнено за замовчуванням
const GAS_BACKEND_URL = "https://script.google.com/macros/s/AKfycbzprTkjIf_pvCqs4iiaMehYVdFlFfuS0e60gK0QXh7v8DOKpI9WByyDo3A3VoBXzKxWxw/exec";

let roleplayRecognition = null;
let isRoleplayRecording = false;
let isBotSpeaking = false;          // Прапорець: чи говорить зараз лікар (захист від еха)
let shouldAutoRestartMic = false;   // Прапорець для автоперезапуску після відповіді

// Прапорці блокування повторних запитів (анти-даблклік)
let isMentorSending = false;
let isRoleplaySending = false;
let isAuditSending = false;
let isClosingRoleplay = false;
let isRoleplayEnded = false;

// --- ДОПОМІЖНІ ФУНКЦІЇ АВТОРИЗАЦІЇ, БЕЗПЕКИ ТА БЛОКУВАННЯ КНОПОК ---
function getAuthorizedEmail() {
  const email = (localStorage.getItem("allowedEmail") || "").trim().toLowerCase();
  if (!email || email === "unknown" || email === "guest" || !email.includes("@")) {
    return null;
  }
  return email;
}

async function fetchWithTimeout(url, options, timeoutMs = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setButtonLocked(btn, locked, loadingText) {
  if (!btn) return;
  if (locked) {
    if (!btn.dataset.origHtml) {
      btn.dataset.origHtml = btn.innerHTML;
      btn.dataset.origOpacity = btn.style.opacity || "";
      btn.dataset.origCursor = btn.style.cursor || "";
    }
    btn.disabled = true;
    btn.style.opacity = "0.6";
    btn.style.cursor = "not-allowed";
    if (loadingText) btn.textContent = loadingText;
  } else {
    btn.disabled = false;
    btn.style.opacity = btn.dataset.origOpacity || "";
    btn.style.cursor = btn.dataset.origCursor || "";
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
      delete btn.dataset.origOpacity;
      delete btn.dataset.origCursor;
    }
  }
}

function setBihelsiBusy(busy) {
  const sendBtns = document.querySelectorAll(
    '#bihelsiModal button[onclick*="sendToBihelsiModal"], #bihelsiModal .b-ctrl-btn.send'
  );
  sendBtns.forEach(btn => setButtonLocked(btn, busy, "⏳..."));

  const micBtn = document.getElementById("bihelsiMicBtn");
  setButtonLocked(micBtn, busy);

  setBihelsiThinking(busy);
}

function setRoleplayBusy(busy) {
  const sendBtns = document.querySelectorAll(
    '#roleplayChatView button[onclick*="sendRoleplayMessage"], #roleplayChatView .b-ctrl-btn.send'
  );
  sendBtns.forEach(btn => setButtonLocked(btn, busy, "⏳..."));

  const micBtn = document.getElementById("roleplayMicBtn");
  setButtonLocked(micBtn, busy);

  if (busy || !isAuditSending) {
    const endBtns = document.querySelectorAll('#roleplayModal button[onclick*="endRoleplaySession"]');
    endBtns.forEach(btn => setButtonLocked(btn, busy));
  }
}

function setAuditBusy(busy) {
  const endBtns = document.querySelectorAll('#roleplayModal button[onclick*="endRoleplaySession"]');
  endBtns.forEach(btn => setButtonLocked(btn, busy, "⏳ Аналізую..."));

  const sendBtns = document.querySelectorAll(
    '#roleplayChatView button[onclick*="sendRoleplayMessage"], #roleplayChatView .b-ctrl-btn.send'
  );
  sendBtns.forEach(btn => setButtonLocked(btn, busy));

  const micBtn = document.getElementById("roleplayMicBtn");
  setButtonLocked(micBtn, busy);
}

// --- КЕРУВАННЯ МАСКОТОМ ТА ЙОГО МЕНЮ ---
function toggleMascotMenu(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById("mascotMenu");
  if (menu) {
    menu.classList.toggle("active");
  }
}

function mascotAction(action) {
  const menu = document.getElementById("mascotMenu");
  if (menu) menu.classList.remove("active");

  switch (action) {
    case 'speech':
      const speechBtn = document.getElementById("speechToggleBtn");
      if (speechBtn) speechBtn.click();
      else if (typeof startSpeech === "function") startSpeech();
      break;
    case 'campaign':
      const camp = document.getElementById("campaign");
      if (camp && camp.href && camp.href !== "#" && !camp.href.endsWith("#")) {
        window.open(camp.href, '_blank');
      } else {
        alert("Кампейн для цього продукту відсутній.");
      }
      break;
    case 'video':
      if (typeof openMediaListModal === "function") {
        openMediaListModal('video');
      }
      break;
    case 'presentation':
      if (typeof openMediaListModal === "function") {
        openMediaListModal('presentation');
      }
      break;
    case 'instruction':
      const inst = document.getElementById("instruction");
      if (inst && inst.href && inst.href !== "#" && !inst.href.endsWith("#")) {
        window.open(inst.href, '_blank');
      } else {
        alert("Інструкція для цього продукту відсутня.");
      }
      break;
    case 'competitor':
      const comp = document.getElementById("competitor");
      if (comp && comp.href && comp.href !== "#" && !comp.href.endsWith("#")) {
        window.open(comp.href, '_blank');
      } else {
        alert("Інформація про конкурентів відсутня.");
      }
      break;
    case 'test':
      const testBtn = document.getElementById("test");
      if (testBtn) testBtn.click();
      break;
    case 'portfolio':
      window.location.href = "./portfolio.html";
      break;
    default:
      console.warn("Невідома дія маскота:", action);
  }
}

// Автоматичне закриття меню Бі-хелсі при кліку поза віджетом
document.addEventListener("click", (e) => {
  const widget = document.getElementById("pharmaMascot");
  const menu = document.getElementById("mascotMenu");
  if (widget && menu && !widget.contains(e.target)) {
    menu.classList.remove("active");
  }
});

function setBihelsiThinking(isThinking) {
  const mascot = document.getElementById("pharmaMascot");
  const mascotStatus = document.querySelector(".mascot-status");
  if (!mascot) return;

  if (isThinking) {
    mascot.classList.add("speaking");
    if (mascotStatus) mascotStatus.textContent = "Біхелсі думає над порадою...";
  } else {
    mascot.classList.remove("speaking");
    if (mascotStatus) mascotStatus.textContent = "Натисни на мене для вибору дії";
  }
}

function toggleBihelsiModal() {
  const modal = document.getElementById("bihelsiModal");
  modal.classList.toggle("active");
}

function toggleBihelsiAudio() {
  isAudioEnabled = !isAudioEnabled;
  const audioBtn = document.getElementById("bihelsiAudioBtn");

  if (audioBtn) {
    audioBtn.textContent = isAudioEnabled ? "🔊 Увімкнено" : "🔇 Вимкнено";
    audioBtn.style.backgroundColor = isAudioEnabled ? "#dcfce7" : "#f1f5f9";
    audioBtn.style.color = isAudioEnabled ? "#166534" : "#475569";
  }

  if (!isAudioEnabled && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

// Менторський чат
async function sendToBihelsiModal() {
  if (isMentorSending) return;

  const userEmail = getAuthorizedEmail();
  if (!userEmail) {
    alert("Сесія авторизації відсутня. Увійдіть у систему заново.");
    return;
  }

  const textarea = document.getElementById("bihelsiUserInput");
  const historyEl = document.getElementById("bihelsiChatHistory");
  const text = textarea.value.trim();

  if (!text) return;

  isMentorSending = true;
  setBihelsiBusy(true);

  historyEl.innerHTML += `<div class="b-msg user">${escapeHtml(text)}</div>`;
  textarea.value = "";
  historyEl.scrollTop = historyEl.scrollHeight;

  const loadingId = "load_" + Date.now();
  historyEl.innerHTML += `<div id="${loadingId}" class="b-msg bot">⏳ Біхелсі аналізує ситуацію...</div>`;
  historyEl.scrollTop = historyEl.scrollHeight;

  const urlParams = new URLSearchParams(window.location.search);
  const currentFilename = urlParams.get('id') || "argisDuo.html";

  try {
    const response = await fetchWithTimeout(GAS_BACKEND_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        message: text,
        productFilename: currentFilename,
        mode: "mentor",
        email: userEmail
      })
    }, 45000);

    const data = await response.json();
    document.getElementById(loadingId)?.remove();

    if (data.success && data.reply) {
      historyEl.innerHTML += `<div class="b-msg bot">${data.reply}</div>`;
      historyEl.scrollTop = historyEl.scrollHeight;

      if (isAudioEnabled) {
        speakBihelsiReply(data.reply);
      }
    } else {
      historyEl.innerHTML += `<div class="b-msg bot">Ой, сталася халепа: ${data.error}</div>`;
      if (!textarea.value.trim()) textarea.value = text;
    }
  } catch (err) {
    document.getElementById(loadingId)?.remove();
    console.error(err);
    if (!textarea.value.trim()) textarea.value = text;
    alert(err.name === "AbortError"
      ? "Сервер довго не відповідає. Спробуй надіслати ще раз."
      : "Помилка зв'язку з бекендом.");
  } finally {
    isMentorSending = false;
    setBihelsiBusy(false);
  }
}

function toggleBihelsiVoice() {
  if (isMentorSending) return;

  if (!getAuthorizedEmail()) {
    alert("Сесія авторизації відсутня. Увійдіть у систему заново.");
    return;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    alert("Твій браузер не підтримує голосове введення.");
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = 'uk-UA';
  recognition.interimResults = false;

  const micBtn = document.getElementById("bihelsiMicBtn");
  if (micBtn) micBtn.textContent = "🔴 Слухаю...";

  recognition.onresult = (event) => {
    const speechResult = event.results[0][0].transcript;
    document.getElementById("bihelsiUserInput").value = speechResult;
    if (micBtn) micBtn.textContent = "🎙️ Голос";
    sendToBihelsiModal();
  };

  recognition.onerror = () => {
    if (micBtn) micBtn.textContent = "🎙️ Голос";
  };

  recognition.onend = () => {
    if (micBtn && micBtn.textContent === "🔴 Слухаю...") {
      micBtn.textContent = "🎙️ Голос";
    }
  };

  recognition.start();
}

function speakBihelsiReply(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const cleanText = text.replace(/[*#_]/g, '');
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = 'uk-UA';
  utterance.rate = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const ukVoice = voices.find(v => v.lang.includes('uk') || v.lang.includes('UA'));
  if (ukVoice) utterance.voice = ukVoice;

  window.speechSynthesis.speak(utterance);
}

// --- ТРЕНАЖЕР ВІЗИТІВ ІЗ ЛІКАРЕМ ---
const TABLE_CSV_URL = "https://docs.google.com/spreadsheets/d/1iByJ39N4FSG8E9a-3_1WkiGXEFZHe5VP3h4xa-B_xTY/export?format=csv";

function toggleRoleplayModal() {
  const modal = document.getElementById("roleplayModal");
  if (!modal.classList.contains("active") && !getAuthorizedEmail()) {
    alert("Щоб користуватися тренажером, спочатку увійдіть у систему.");
    return;
  }

  modal.classList.toggle("active");

  if (modal.classList.contains("active")) {
    loadVisitDataDirectly();
  }
}

async function loadVisitDataDirectly() {
  const urlParams = new URLSearchParams(window.location.search);
  const currentFilename = urlParams.get('id') || "argisDuo.html";
  const specialtySelect = document.getElementById("doctorSpecialty");
  const pathologySelect = document.getElementById("doctorPathology");

  try {
    const response = await fetch(TABLE_CSV_URL);
    const csvText = await response.text();
    const rows = parseCSV(csvText);
    const headers = rows[0];
    const fileColIdx = headers.indexOf("filename");
    const visitColIdx = headers.indexOf("visit");

    let productVisitRaw = null;
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][fileColIdx] && rows[i][fileColIdx].trim() === currentFilename.trim()) {
        productVisitRaw = rows[i][visitColIdx];
        break;
      }
    }

    if (productVisitRaw) {
      const visitData = JSON.parse(productVisitRaw);

      specialtySelect.innerHTML = '<option value="">Оберіть спеціальність лікаря...</option>';
      if (visitData.specialists) {
        visitData.specialists.forEach(spec => {
          specialtySelect.innerHTML += `<option value="${spec.specialty}">🩺 ${spec.specialty}</option>`;
        });
      }

      pathologySelect.innerHTML = '<option value="">Оберіть тему візиту...</option>';
      if (visitData.scripts) {
        visitData.scripts.forEach(script => {
          pathologySelect.innerHTML += `<option value="${script.title}">📋 ${script.title}</option>`;
        });
      }
    }
  } catch (err) {
    console.error("Помилка завантаження даних візиту:", err);
    specialtySelect.innerHTML = '<option value="Терапевт">🩺 Терапевт</option>';
    pathologySelect.innerHTML = '<option value="Загальна консультація">📋 Загальна консультація</option>';
  }
}

function startRoleplaySession() {
  if (!getAuthorizedEmail()) {
    alert("Щоб почати візит, спочатку увійдіть у систему під своїм email.");
    return;
  }

  const specialty = document.getElementById("doctorSpecialty").value;
  const pathology = document.getElementById("doctorPathology").value;
  const mood = document.getElementById("doctorMood").value;

  if (!specialty || !pathology) {
    alert("Будь ласка, оберіть спеціальність та тему візиту!");
    return;
  }

  // Скидаємо всі стани блокування для нової сесії
  isRoleplaySending = false;
  isAuditSending = false;
  isClosingRoleplay = false;
  isRoleplayEnded = false;
  setRoleplayBusy(false);
  setAuditBusy(false);

  const inputArea = document.querySelector("#roleplayChatView .bihelsi-input-area");
  if (inputArea) inputArea.style.display = "flex";

  document.getElementById("roleplaySetupView").style.display = "none";
  document.getElementById("roleplayChatView").style.display = "flex";

  const historyEl = document.getElementById("roleplayChatHistory");
  let welcomeText = `[Візит розпочато]. Ви зайшли в кабінет до лікаря (${specialty}). Початковий настрій: ${mood}. Тема: "${pathology}". Ваша перша репліка?`;

  let initialCode = "friendly";
  if (mood === "Лояльний") initialCode = "interested";
  else if (mood === "Негативний" || mood === "Розлючений") initialCode = "angry";
  else if (mood === "Скептичний") initialCode = "skeptical";

  appendDoctorMessage(welcomeText, mood, initialCode, historyEl);
}

async function sendRoleplayMessage() {
  if (isRoleplaySending || isAuditSending || isRoleplayEnded) return;

  const userEmail = getAuthorizedEmail();
  if (!userEmail) {
    alert("Сесія авторизації відсутня. Увійдіть у систему заново.");
    return;
  }

  const textarea = document.getElementById("roleplayUserInput");
  const historyEl = document.getElementById("roleplayChatHistory");
  const text = textarea.value.trim();
  if (!text) return;

  // Миттєво блокуємо повторні кліки / Enter / голосове "sent"
  isRoleplaySending = true;
  setRoleplayBusy(true);

  if (isRoleplayRecording && roleplayRecognition) {
    try { roleplayRecognition.stop(); } catch (e) {}
    isRoleplayRecording = false;
    shouldAutoRestartMic = true;

    const micBtn = document.getElementById("roleplayMicBtn");
    if (micBtn) {
      micBtn.textContent = "⏳ Лікар думає...";
      micBtn.style.backgroundColor = "#fef08a";
    }
  } else {
    shouldAutoRestartMic = false;
  }

  historyEl.innerHTML += `<div class="b-msg user">${escapeHtml(text)}</div>`;
  textarea.value = "";
  historyEl.scrollTop = historyEl.scrollHeight;

  const loadingId = "load_" + Date.now();
  historyEl.innerHTML += `<div id="${loadingId}" class="b-msg bot">⏳ Лікар обмірковує відповідь...</div>`;
  historyEl.scrollTop = historyEl.scrollHeight;

  const urlParams = new URLSearchParams(window.location.search);
  const currentFilename = urlParams.get('id') || "argisDuo.html";
  const specialty = document.getElementById("doctorSpecialty").value;
  const pathology = document.getElementById("doctorPathology").value;
  const mood = document.getElementById("doctorMood").value;

  try {
    const response = await fetchWithTimeout(GAS_BACKEND_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        message: text,
        productFilename: currentFilename,
        mode: "doctor_roleplay",
        specialty: specialty,
        pathology: pathology,
        mood: mood,
        email: userEmail
      })
    }, 45000);

    const data = await response.json();
    document.getElementById(loadingId)?.remove();

    if (data.success && (data.reply || data.currentMood)) {
      let replyText = data.reply || "";
      let currentMood = data.currentMood || "Дружній";
      let emotionCode = data.emotionCode || "friendly";

      if (typeof replyText === "string" && replyText.trim().startsWith("{")) {
        try {
          let cleanJsonStr = replyText.trim().replace(/^```json/, "").replace(/```$/, "").trim();
          const parsedJson = JSON.parse(cleanJsonStr);
          replyText = parsedJson.reply || replyText;
          currentMood = parsedJson.currentMood || currentMood;
          emotionCode = parsedJson.emotionCode || emotionCode;
        } catch (e) {
          console.warn("Помилка парсингу JSON:", e);
        }
      }

      appendDoctorMessage(replyText, currentMood, emotionCode, historyEl);

      if (emotionCode === "angry") {
        isRoleplayEnded = true;
        shouldAutoRestartMic = false;
        speakRoleplayReply(replyText);

        historyEl.innerHTML += `
          <div style="background: #fee2e2; border: 2px solid #ef4444; color: #991b1b; padding: 12px 16px; border-radius: 8px; margin: 16px 0; text-align: center; font-weight: 600;">
            🚪❌ Візит завершено: Вас вигнали з кабінету!
          </div>
        `;
        historyEl.scrollTop = historyEl.scrollHeight;
        const inputArea = document.querySelector("#roleplayChatView .bihelsi-input-area");
        if (inputArea) inputArea.style.display = "none";
        setTimeout(() => { endRoleplaySession(); }, 1500);
        return;
      }

      // Знімаємо прапорець перед озвучкою, щоб автоперезапуск мікрофона після TTS спрацював штатно
      isRoleplaySending = false;
      speakRoleplayReply(replyText);

    } else {
      historyEl.innerHTML += `<div class="b-msg bot">Помилка: ${data.error || "Невідома помилка"}</div>`;
      if (!textarea.value.trim()) textarea.value = text;
      resetMicBtnState();
    }
  } catch (err) {
    document.getElementById(loadingId)?.remove();
    console.error(err);
    if (!textarea.value.trim()) textarea.value = text;
    alert(err.name === "AbortError"
      ? "Сервер довго не відповідає. Спробуй надіслати репліку ще раз."
      : "Помилка зв'язку з бекендом.");
    resetMicBtnState();
  } finally {
    isRoleplaySending = false;
    if (!isRoleplayEnded) {
      setRoleplayBusy(false);
    }
  }
}

function resetMicBtnState() {
  shouldAutoRestartMic = false;
  const micBtn = document.getElementById("roleplayMicBtn");
  if (micBtn) {
    micBtn.textContent = "🎙️ Голос";
    micBtn.style.backgroundColor = "";
  }
}

function getEmotionImage(emotionCode) {
  switch (emotionCode) {
    case "friendly": return "doctor_friendly.png";
    case "interested": return "doctor_interested.png";
    case "skeptical": return "doctor_skeptical.png";
    case "funny": return "doctor_funny.png";
    case "angry": return "doctor_angry.png";
    default: return "doctor_skeptical.png";
  }
}

function appendDoctorMessage(text, moodText, emotionCode, historyEl) {
  const fileName = getEmotionImage(emotionCode);

  const msgHtml = `
    <div style="display: flex; align-items: flex-start; gap: 14px; margin-bottom: 16px; max-width: 95%;">
      <div style="text-align: center; flex-shrink: 0;">
        <img src="./images2/emoji/${fileName}" alt="${moodText}" width="90" height="90" style="border-radius: 50%; object-fit: cover; border: 3px solid #22c55e; box-shadow: 0 4px 10px rgba(0,0,0,0.15);" />
        <div style="font-size: 11px; color: #1e293b; margin-top: 4px; font-weight: 700; background: #f1f5f9; padding: 2px 6px; border-radius: 6px;">${moodText}</div>
      </div>
      <div class="b-msg bot" style="margin: 0; flex: 1; font-size: 15px; padding: 14px 18px;">
        🎭 <b>Лікар:</b> ${text}
      </div>
    </div>
  `;

  historyEl.innerHTML += msgHtml;
  historyEl.scrollTop = historyEl.scrollHeight;
}

async function endRoleplaySession() {
  if (isAuditSending || isRoleplaySending) return;

  const historyEl = document.getElementById("roleplayChatHistory");
  const messages = historyEl.querySelectorAll(".b-msg");

  if (messages.length > 1) {
    const userEmail = getAuthorizedEmail();
    if (!userEmail) {
      alert("Сесія авторизації відсутня. Увійдіть у систему заново.");
      return;
    }

    isAuditSending = true;
    shouldAutoRestartMic = false;
    stopRoleplayVoice();
    setAuditBusy(true);

    let fullDialogue = "";
    messages.forEach(msg => {
      fullDialogue += msg.textContent + "\n";
    });

    historyEl.innerHTML += `<div class="b-msg bot" id="auditLoading" style="border-left: 4px solid #2563eb; background: #eff6ff;">📊 Експерт-аудитор аналізує ваш візит за чек-листом успішної угоди...</div>`;
    historyEl.scrollTop = historyEl.scrollHeight;

    const urlParams = new URLSearchParams(window.location.search);
    const currentFilename = urlParams.get('id') || "argisDuo.html";
    const currentAssignmentId = urlParams.get('assignmentId') || localStorage.getItem("currentAssignmentId") || "";
    const specialty = document.getElementById("doctorSpecialty")?.value || "Не вказано";
    const pathology = document.getElementById("doctorPathology")?.value || "Не вказано";

    try {
      const response = await fetchWithTimeout(GAS_BACKEND_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          message: "Ось історія мого візиту з лікарем, зроби повний аудит за чек-листом успішної угоди:\n" + fullDialogue,
          productFilename: currentFilename,
          mode: "audit",
          specialty: specialty,
          pathology: pathology,
          assignmentId: currentAssignmentId,
          email: userEmail
        })
      }, 60000);

      const data = await response.json();
      document.getElementById("auditLoading")?.remove();

      if (data.success && data.reply) {
        isRoleplayEnded = true;
        historyEl.innerHTML += `<div class="b-msg bot" style="border-left: 4px solid #2563eb; background: #eff6ff;">📋 <b>Зворотний зв'язок бізнес-тренера:</b>\n\n${data.reply}</div>`;
        historyEl.scrollTop = historyEl.scrollHeight;

        const inputArea = document.querySelector("#roleplayChatView .bihelsi-input-area");
        if (inputArea) {
          inputArea.style.display = "flex";
          inputArea.innerHTML = `<button onclick="closeRoleplayModalFinal()" class="b-ctrl-btn send" style="width:100%; justify-content:center;">✅ Ознайоми(вся/лась) із порадами, закінчити візит</button>`;
        }
        return;
      }
    } catch (err) {
      document.getElementById("auditLoading")?.remove();
      console.error("Помилка отримання аудиту:", err);
    } finally {
      isAuditSending = false;
      if (!isRoleplayEnded) {
        setAuditBusy(false);
      }
    }
  }

  closeRoleplayModalFinal();
}

async function closeRoleplayModalFinal() {
  if (isClosingRoleplay) return;
  isClosingRoleplay = true;

  const closeBtns = document.querySelectorAll('#roleplayModal button[onclick*="closeRoleplayModalFinal"]');
  closeBtns.forEach(btn => setButtonLocked(btn, true, "⏳ Завершую..."));

  const urlParams = new URLSearchParams(window.location.search);
  const currentFilename = urlParams.get('id') || "argisDuo.html";
  const userEmail = getAuthorizedEmail();

  if (userEmail) {
    try {
      await fetchWithTimeout(GAS_BACKEND_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          message: "reset",
          productFilename: currentFilename,
          mode: "doctor_roleplay",
          email: userEmail
        })
      }, 10000);
    } catch (err) {
      console.error("Помилка авто-скидання сесії:", err);
    }
  }

  stopRoleplayVoice();
  releaseWakeLock();
  document.getElementById("roleplayChatView").style.display = "none";
  document.getElementById("roleplaySetupView").style.display = "flex";
  document.getElementById("roleplayModal").classList.remove("active");
  location.reload();
}

let isRoleplayAudioEnabled = false;

function toggleRoleplayAudio() {
  isRoleplayAudioEnabled = !isRoleplayAudioEnabled;
  const audioBtn = document.getElementById("roleplayAudioBtn");
  if (audioBtn) {
    audioBtn.textContent = isRoleplayAudioEnabled ? "🔊 Звук увімкнено" : "🔇 Звук вимкнено";
    audioBtn.style.backgroundColor = isRoleplayAudioEnabled ? "#dcfce7" : "#f1f5f9";
    audioBtn.style.color = isRoleplayAudioEnabled ? "#166534" : "#475569";
  }
  if (!isRoleplayAudioEnabled && window.speechSynthesis) window.speechSynthesis.cancel();
}

// --- ГОЛОСОВЕ КЕРУВАННЯ ТА ЗАХИСТ ВІД ЕХА ---
function toggleRoleplayVoice() {
  if (isRoleplaySending || isAuditSending || isRoleplayEnded) return;

  if (!getAuthorizedEmail()) {
    alert("Сесія авторизації відсутня. Увійдіть у систему заново.");
    return;
  }

  const micBtn = document.getElementById("roleplayMicBtn");

  if (isRoleplayRecording) {
    stopRoleplayVoice();
    shouldAutoRestartMic = false;
    if (micBtn) {
      micBtn.textContent = "🎙️ Голос";
      micBtn.style.backgroundColor = "";
    }
  } else {
    shouldAutoRestartMic = true;
    startRoleplayVoice();
  }
}

function startRoleplayVoice() {
  if (isBotSpeaking || isRoleplaySending || isAuditSending || isRoleplayEnded) return;

  requestWakeLock();

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    alert("Ваш браузер не підтримує голосове введення.");
    return;
  }

  roleplayRecognition = new SpeechRecognition();
  roleplayRecognition.lang = 'uk-UA';
  roleplayRecognition.continuous = true;
  roleplayRecognition.interimResults = true;

  const micBtn = document.getElementById("roleplayMicBtn");
  if (micBtn) {
    micBtn.textContent = "🔴 Слухаю вас...";
    micBtn.style.backgroundColor = "#fee2e2";
  }
  isRoleplayRecording = true;

  const input = document.getElementById("roleplayUserInput");
  let finalTranscript = input.value ? input.value + " " : "";

  roleplayRecognition.onresult = (event) => {
    if (isRoleplaySending || isAuditSending || isRoleplayEnded) return;

    let interimTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; ++i) {
      let chunk = event.results[i][0].transcript;
      let lowerChunk = chunk.toLowerCase().trim().replace(/[.,!?]/g, '');
      let words = lowerChunk.split(/\s+/);
      let lastWord = words[words.length - 1];

      if (event.results[i].isFinal) {
        if (['clear', 'клір', 'кліар', 'кліа'].includes(lastWord)) {
          finalTranscript = "";
          input.value = "";
          return;
        }

        if (['sent', 'send', 'сент', 'сенд'].includes(lastWord)) {
          let cleanText = chunk.replace(/(sent|send|сент|сенд)$/gi, '').trim();
          if (cleanText) finalTranscript += cleanText + ' ';
          input.value = finalTranscript.trim();

          if (input.value) {
            sendRoleplayMessage();
          }
          return;
        }

        finalTranscript += chunk + ' ';
      } else {
        interimTranscript += chunk;
      }
    }

    let lowerInterim = interimTranscript.toLowerCase();
    if (/(clear|клір|кліар)/i.test(lowerInterim)) {
      input.value = "🗑️ [Clear...]";
    } else if (/(sent|send|сент|сенд)/i.test(lowerInterim)) {
      input.value = finalTranscript + "🚀 [Sent...]";
    } else {
      input.value = finalTranscript + interimTranscript;
    }
  };

  roleplayRecognition.onend = () => {
    isRoleplayRecording = false;

    if (shouldAutoRestartMic && !isBotSpeaking && !isRoleplaySending && !isAuditSending && !isRoleplayEnded) {
      try {
        roleplayRecognition.start();
      } catch (e) {}
    } else if (!shouldAutoRestartMic) {
      if (micBtn) {
        micBtn.textContent = "🎙️ Голос";
        micBtn.style.backgroundColor = "";
      }
    }
  };

  roleplayRecognition.onerror = (event) => {
    if (event.error !== 'no-speech') {
      console.warn("Мікрофон: ", event.error);
    }
  };

  try {
    roleplayRecognition.start();
  } catch (e) {
    console.error("Помилка старту розпізнавання:", e);
  }
}

function stopRoleplayVoice() {
  if (roleplayRecognition) {
    try { roleplayRecognition.stop(); } catch (e) {}
  }
  isRoleplayRecording = false;
  releaseWakeLock();
}

function speakRoleplayReply(text) {
  if (!window.speechSynthesis || !isRoleplayAudioEnabled) {
    checkAndResumeMicAfterBot();
    return;
  }

  window.speechSynthesis.cancel();
  isBotSpeaking = true;
  stopRoleplayVoice();

  const cleanText = text.replace(/[*#_]/g, '');
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = 'uk-UA';
  utterance.rate = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const ukVoice = voices.find(v => v.lang.includes('uk') || v.lang.includes('UA'));
  if (ukVoice) utterance.voice = ukVoice;

  utterance.onend = () => {
    isBotSpeaking = false;
    checkAndResumeMicAfterBot();
  };

  utterance.onerror = () => {
    isBotSpeaking = false;
    checkAndResumeMicAfterBot();
  };

  window.speechSynthesis.speak(utterance);
}

function checkAndResumeMicAfterBot() {
  if (shouldAutoRestartMic && !isRoleplayEnded && !isAuditSending) {
    setTimeout(() => {
      if (!isBotSpeaking && !isRoleplayRecording && !isRoleplaySending && !isAuditSending && !isRoleplayEnded) {
        startRoleplayVoice();
      }
    }, 600);
  }
}

function parseCSV(text) {
  let p = '', row = [''], ret = [row], i = 0, r = 0, s = !0, l;
  for (l of text) {
    if (l === '"') {
      if (s && l === p) row[row.length - 1] += '"';
      s = !s;
    } else if (l === ',' && s) {
      row.push('');
    } else if (l === '\r' && s) {
      // пропускаємо
    } else if (l === '\n' && s) {
      row = [''];
      ret.push(row);
    } else {
      row[row.length - 1] += l;
    }
    p = l;
  }
  return ret;
}

document.addEventListener('keydown', function(event) {
  if (event.key === "Enter" && !event.shiftKey) {
    if (document.activeElement.id === "roleplayUserInput") {
      event.preventDefault();
      if (!isRoleplaySending && !isAuditSending && !isRoleplayEnded) {
        sendRoleplayMessage();
      }
    } else if (document.activeElement.id === "bihelsiUserInput") {
      event.preventDefault();
      if (!isMentorSending) {
        sendToBihelsiModal();
      }
    }
  }
});

// --- ЗАХИСТ ВІД ЗАСИНАННЯ ЕКРАНА (Wake Lock API) ---
let wakeLock = null;

async function requestWakeLock() {
  if ('wakeLock' in navigator) {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      console.log('Екран заблоковано від засинання (Wake Lock активний)');
      document.addEventListener('visibilitychange', handleVisibilityChange);
    } catch (err) {
      console.error(`Помилка Wake Lock: ${err.name}, ${err.message}`);
    }
  }
}

function releaseWakeLock() {
  if (wakeLock !== null) {
    wakeLock.release().then(() => {
      wakeLock = null;
      console.log('Екран знову може засинати');
    });
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }
}

async function handleVisibilityChange() {
  if (wakeLock !== null && document.visibilityState === 'visible') {
    await requestWakeLock();
  }
}
