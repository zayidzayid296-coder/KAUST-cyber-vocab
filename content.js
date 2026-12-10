(() => {
  if (document.getElementById("kvw-window")) return;

  const CHAPTERS = ["CP1", "CP2", "CP3", "CP4", "CP5", "CP6", "CP7", "CP8"];
  let currentChapter = "CP1";
  let quizMode = false;
  let vocabData = {
    CP1: [], CP2: [], CP3: [], CP4: [],
    CP5: [], CP6: [], CP7: [], CP8: []
  };

  const toggleBtn = document.createElement("button");
  toggleBtn.id = "kvw-toggle-btn";
  toggleBtn.textContent = "📘 قاموس KAUST";
  document.body.appendChild(toggleBtn);

  const quickGrabBtn = document.createElement("button");
  quickGrabBtn.id = "kvw-quick-grab";
  quickGrabBtn.textContent = "+ ترجم وأضف";
  document.body.appendChild(quickGrabBtn);

  const win = document.createElement("div");
  win.id = "kvw-window";
  win.classList.add("kvw-hidden");
  win.innerHTML = `
    <div id="kvw-header">
      <span>🛡️ مصطلحات KAUST (<span id="kvw-active-label">CP1</span>)</span>
      <div class="kvw-head-btns">
        <button id="kvw-open-site-btn" title="فتح الموقع الكامل والكويزات" style="background:#0284c7;color:#fff;font-weight:bold;">🌐 الموقع الكامل</button>
        <button id="kvw-close-btn" title="تصغير">✕</button>
      </div>
    </div>
    <div id="kvw-chapters"></div>
    <div id="kvw-input-area">
      <input id="kvw-word-input" type="text" placeholder="Paste English word/term..." />
      <button id="kvw-add-btn">ترجم</button>
    </div>
    <div id="kvw-toolbar">
      <span id="kvw-count">0 كلمة</span>
      <button id="kvw-quiz-btn">👁️ إخفاء المعنى</button>
    </div>
    <div id="kvw-table-wrap">
      <table id="kvw-table">
        <thead>
          <tr>
            <th style="text-align:left;">English</th>
            <th>الترجمة</th>
            <th style="width:28px;"></th>
          </tr>
        </thead>
        <tbody id="kvw-tbody"></tbody>
      </table>
    </div>
  `;
  document.body.appendChild(win);

  const chaptersBar = win.querySelector("#kvw-chapters");
  const wordInput = win.querySelector("#kvw-word-input");
  const addBtn = win.querySelector("#kvw-add-btn");
  const tbody = win.querySelector("#kvw-tbody");
  const countLabel = win.querySelector("#kvw-count");
  const activeLabel = win.querySelector("#kvw-active-label");
  const quizBtn = win.querySelector("#kvw-quiz-btn");

  CHAPTERS.forEach((cp) => {
    const btn = document.createElement("button");
    btn.className = "kvw-chap-btn" + (cp === currentChapter ? " active" : "");
    btn.textContent = cp;
    btn.onclick = () => {
      currentChapter = cp;
      activeLabel.textContent = cp;
      document.querySelectorAll(".kvw-chap-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderTable();
    };
    chaptersBar.appendChild(btn);
  });

  function loadFromStorage() {
    chrome.storage.local.get(["kaustVocab"], (res) => {
      if (res.kaustVocab) {
        vocabData = { ...vocabData, ...res.kaustVocab };
      }
      renderTable();
    });
  }
  loadFromStorage();

  // تحديث تلقائي إذا عدلت الكلمات من الموقع الكامل
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.kaustVocab && changes.kaustVocab.newValue) {
      vocabData = { ...vocabData, ...changes.kaustVocab.newValue };
      renderTable();
    }
  });

  function saveData() {
    chrome.storage.local.set({ kaustVocab: vocabData });
  }

  async function translateText(text) {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|ar`;
      const response = await fetch(url);
      const data = await response.json();
      if (data?.responseData?.translatedText) {
        return data.responseData.translatedText;
      }
    } catch (e) {
      console.error("Translation error:", e);
    }
    return "تعذرت الترجمة (اضغط للتعديل)";
  }

  async function addWord(rawText) {
    const word = rawText.trim();
    if (!word) return;

    addBtn.disabled = true;
    addBtn.textContent = "...";

    const translation = await translateText(word);
    vocabData[currentChapter].unshift({
      en: word,
      ar: translation
    });

    saveData();
    renderTable();
    wordInput.value = "";
    addBtn.disabled = false;
    addBtn.textContent = "ترجم";
  }

  function renderTable() {
    const list = vocabData[currentChapter] || [];
    countLabel.textContent = `${list.length} كلمة في ${currentChapter}`;
    tbody.innerHTML = "";

    list.forEach((item, index) => {
      const tr = document.createElement("tr");

      const tdEn = document.createElement("td");
      tdEn.className = "kvw-en";
      tdEn.textContent = item.en;

      const tdAr = document.createElement("td");
      tdAr.className = "kvw-ar" + (quizMode ? " blurred" : "");
      tdAr.textContent = item.ar;
      tdAr.title = "اضغط لتعديل الترجمة أو كشفها";
      tdAr.onclick = () => {
        if (quizMode && !tdAr.classList.contains("revealed")) {
          tdAr.classList.add("revealed");
          return;
        }
        const edited = prompt(`تعديل ترجمة "${item.en}":`, item.ar);
        if (edited !== null && edited.trim() !== "") {
          vocabData[currentChapter][index].ar = edited.trim();
          saveData();
          renderTable();
        }
      };

      const tdDel = document.createElement("td");
      const delBtn = document.createElement("button");
      delBtn.className = "kvw-del-btn";
      delBtn.textContent = "🗑";
      delBtn.onclick = () => {
        vocabData[currentChapter].splice(index, 1);
        saveData();
        renderTable();
      };
      tdDel.appendChild(delBtn);

      tr.appendChild(tdEn);
      tr.appendChild(tdAr);
      tr.appendChild(tdDel);
      tbody.appendChild(tr);
    });
  }

  toggleBtn.onclick = () => win.classList.toggle("kvw-hidden");
  win.querySelector("#kvw-close-btn").onclick = () => win.classList.add("kvw-hidden");

  // فتح صفحة الموقع الكامل في تبويب جديد
  win.querySelector("#kvw-open-site-btn").onclick = () => {
    window.open(chrome.runtime.getURL("dashboard.html"), "_blank");
  };

  addBtn.onclick = () => addWord(wordInput.value);
  wordInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addWord(wordInput.value);
  });

  quizBtn.onclick = () => {
    quizMode = !quizMode;
    quizBtn.textContent = quizMode ? "👁️ إظهار الكل" : "👁️ إخفاء المعنى";
    renderTable();
  };

  let selectedText = "";
  document.addEventListener("mouseup", (e) => {
    if (win.contains(e.target) || e.target === quickGrabBtn) return;
    const sel = window.getSelection().toString().trim();
    if (sel && sel.length > 1 && sel.length < 80 && /[a-zA-Z]/.test(sel)) {
      selectedText = sel;
      quickGrabBtn.style.left = `${Math.min(e.clientX + 10, window.innerWidth - 110)}px`;
      quickGrabBtn.style.top = `${Math.max(e.clientY - 35, 10)}px`;
      quickGrabBtn.style.display = "block";
    } else {
      quickGrabBtn.style.display = "none";
    }
  });

  quickGrabBtn.onclick = () => {
    quickGrabBtn.style.display = "none";
    win.classList.remove("kvw-hidden");
    addWord(selectedText);
  };

  const header = win.querySelector("#kvw-header");
  let isDragging = false, offsetX = 0, offsetY = 0;
  header.addEventListener("mousedown", (e) => {
    if (e.target.tagName === "BUTTON") return;
    isDragging = true;
    const rect = win.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    win.style.bottom = "auto";
    win.style.right = "auto";
    win.style.left = `${rect.left}px`;
    win.style.top = `${rect.top}px`;
  });
  document.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    win.style.left = `${e.clientX - offsetX}px`;
    win.style.top = `${e.clientY - offsetY}px`;
  });
  document.addEventListener("mouseup", () => {
    isDragging = false;
  });
})();