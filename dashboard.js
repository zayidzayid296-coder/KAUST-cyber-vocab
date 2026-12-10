(() => {
  const CHAPTERS = ["CP1", "CP2", "CP3", "CP4", "CP5", "CP6", "CP7", "CP8"];
  let currentChapter = "CP1";
  let vocabData = {
    CP1: [], CP2: [], CP3: [], CP4: [],
    CP5: [], CP6: [], CP7: [], CP8: []
  };

  const chaptersBar = document.getElementById("chapters-bar");
  const tbody = document.getElementById("vocab-tbody");
  const wordInput = document.getElementById("new-word-input");
  const addBtn = document.getElementById("new-add-btn");
  const listSection = document.getElementById("list-section");
  const quizSection = document.getElementById("quiz-section");
  const tabListBtn = document.getElementById("tab-list-btn");
  const tabQuizBtn = document.getElementById("tab-quiz-btn");
  const quizBody = document.getElementById("quiz-body");

  function renderChapters() {
    chaptersBar.innerHTML = "";
    CHAPTERS.forEach((cp) => {
      const count = (vocabData[cp] || []).length;
      const btn = document.createElement("button");
      btn.className = "chap-tab" + (cp === currentChapter ? " active" : "");
      btn.textContent = `${cp} (${count})`;
      btn.onclick = () => {
        currentChapter = cp;
        renderChapters();
        renderTable();
        if (!quizSection.classList.contains("hidden")) startQuiz();
      };
      chaptersBar.appendChild(btn);
    });
  }

  function loadData() {
    chrome.storage.local.get(["kaustVocab"], (res) => {
      if (res.kaustVocab) {
        vocabData = { ...vocabData, ...res.kaustVocab };
      }
      renderChapters();
      renderTable();
    });
  }

  // مزامنة فورية إذا أضفت كلمة من النافذة العائمة في أي تبويب آخر
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.kaustVocab && changes.kaustVocab.newValue) {
      vocabData = { ...vocabData, ...changes.kaustVocab.newValue };
      renderChapters();
      renderTable();
    }
  });

  function saveData() {
    chrome.storage.local.set({ kaustVocab: vocabData });
  }

  async function translateText(text) {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|ar`;
      const res = await fetch(url);
      const data = await res.json();
      if (data?.responseData?.translatedText) return data.responseData.translatedText;
    } catch (e) {
      console.error(e);
    }
    return "تعذرت الترجمة (اضغط للتعديل)";
  }

  async function addWord() {
    const word = wordInput.value.trim();
    if (!word) return;
    addBtn.disabled = true;
    addBtn.textContent = "جاري الترجمة...";
    const ar = await translateText(word);
    vocabData[currentChapter].unshift({ en: word, ar });
    saveData();
    renderChapters();
    renderTable();
    wordInput.value = "";
    addBtn.disabled = false;
    addBtn.textContent = "ترجم وأضف";
  }

  function renderTable() {
    const list = vocabData[currentChapter] || [];
    tbody.innerHTML = "";
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="3" style="text-align:center;color:#64748b;padding:24px;">لا توجد كلمات في ${currentChapter} بعد. انسخ أي كلمة من الإضافة العائمة وستظهر هنا تلقائياً!</td></tr>`;
      return;
    }
    list.forEach((item, index) => {
      const tr = document.createElement("tr");

      const tdEn = document.createElement("td");
      tdEn.className = "en-cell";
      tdEn.textContent = item.en;

      const tdAr = document.createElement("td");
      tdAr.className = "ar-cell";
      tdAr.textContent = item.ar;
      tdAr.onclick = () => {
        const edited = prompt(`تعديل معنى "${item.en}":`, item.ar);
        if (edited !== null && edited.trim() !== "") {
          vocabData[currentChapter][index].ar = edited.trim();
          saveData();
          renderTable();
        }
      };

      const tdDel = document.createElement("td");
      const delBtn = document.createElement("button");
      delBtn.className = "del-btn";
      delBtn.textContent = "🗑";
      delBtn.onclick = () => {
        vocabData[currentChapter].splice(index, 1);
        saveData();
        renderChapters();
        renderTable();
      };
      tdDel.appendChild(delBtn);

      tr.appendChild(tdEn);
      tr.appendChild(tdAr);
      tr.appendChild(tdDel);
      tbody.appendChild(tr);
    });
  }

  // نظام الكويز التفاعلي
  let quizQuestions = [];
  let qIndex = 0;
  let score = 0;

  function shuffle(arr) {
    return [...arr].sort(() => Math.random() - 0.5);
  }

  function startQuiz() {
    const scope = document.getElementById("quiz-scope").value;
    let pool = [];
    if (scope === "current") {
      pool = [...(vocabData[currentChapter] || [])];
    } else {
      CHAPTERS.forEach((cp) => {
        pool.push(...(vocabData[cp] || []));
      });
    }

    if (pool.length < 4) {
      quizBody.innerHTML = `<p style="color:#f59e0b;font-size:16px;">تحتاج على الأقل إلى <strong>4 كلمات</strong> لبدء اختبار اختيار من متعدد (المتوفر حالياً: ${pool.length}). أضف كلمات أكثر ثم ابدأ الاختبار!</p>`;
      return;
    }

    quizQuestions = shuffle(pool);
    qIndex = 0;
    score = 0;
    showQuestion();
  }

  function showQuestion() {
    if (qIndex >= quizQuestions.length) {
      const percent = Math.round((score / quizQuestions.length) * 100);
      quizBody.innerHTML = `
        <h2 style="color:#10b981;">انتهى الاختبار! 🎉</h2>
        <p style="font-size:20px;">نتيجتك: <strong>${score} من ${quizQuestions.length}</strong> (${percent}%)</p>
        <button id="retry-quiz-btn" class="btn-primary">إعادة الاختبار مرة أخرى</button>
      `;
      document.getElementById("retry-quiz-btn").onclick = startQuiz;
      return;
    }

    const direction = document.getElementById("quiz-direction").value;
    const currentItem = quizQuestions[qIndex];

    // تجميع خيارات خاطئة من كل الشباتر لتنويع البدائل
    let allWords = [];
    CHAPTERS.forEach((cp) => allWords.push(...(vocabData[cp] || [])));

    const promptText = direction === "en-to-ar" ? currentItem.en : currentItem.ar;
    const correctAnswer = direction === "en-to-ar" ? currentItem.ar : currentItem.en;

    const distractors = shuffle(
      allWords
        .map((w) => (direction === "en-to-ar" ? w.ar : w.en))
        .filter((val) => val && val !== correctAnswer)
    );
    const uniqueDistractors = [...new Set(distractors)].slice(0, 3);
    const choices = shuffle([correctAnswer, ...uniqueDistractors]);

    quizBody.innerHTML = `
      <div class="quiz-progress">السؤال ${qIndex + 1} من ${quizQuestions.length} | النقاط: ${score}</div>
      <div class="quiz-prompt" style="direction:${direction === "en-to-ar" ? "ltr" : "rtl"};">${promptText}</div>
      <div class="options-grid" id="options-grid"></div>
    `;

    const grid = document.getElementById("options-grid");
    choices.forEach((choice) => {
      const btn = document.createElement("button");
      btn.className = "option-btn";
      btn.style.direction = direction === "en-to-ar" ? "rtl" : "ltr";
      btn.textContent = choice;
      btn.onclick = () => {
        const allBtns = grid.querySelectorAll("button");
        allBtns.forEach((b) => (b.disabled = true));
        if (choice === correctAnswer) {
          btn.classList.add("correct");
          score++;
        } else {
          btn.classList.add("wrong");
          allBtns.forEach((b) => {
            if (b.textContent === correctAnswer) b.classList.add("correct");
          });
        }
        setTimeout(() => {
          qIndex++;
          showQuestion();
        }, 950);
      };
      grid.appendChild(btn);
    });
  }

  tabListBtn.onclick = () => {
    tabListBtn.classList.add("active");
    tabQuizBtn.classList.remove("active");
    listSection.classList.remove("hidden");
    quizSection.classList.add("hidden");
  };

  tabQuizBtn.onclick = () => {
    tabQuizBtn.classList.add("active");
    tabListBtn.classList.remove("active");
    quizSection.classList.remove("hidden");
    listSection.classList.add("hidden");
    startQuiz();
  };

  document.getElementById("start-quiz-btn").onclick = startQuiz;
  document.getElementById("quiz-direction").onchange = startQuiz;
  document.getElementById("quiz-scope").onchange = startQuiz;

  addBtn.onclick = addWord;
  wordInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addWord();
  });

  document.getElementById("export-csv-btn").onclick = () => {
    let csv = "\uFEFFChapter,English,Arabic\n";
    CHAPTERS.forEach((cp) => {
      (vocabData[cp] || []).forEach((item) => {
        csv += `"${cp}","${item.en.replace(/"/g, '""')}","${item.ar.replace(/"/g, '""')}"\n`;
      });
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "KAUST_Cyber_Vocab.csv";
    link.click();
  };

  loadData();
})();