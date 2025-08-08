// CantoCards App
// Features: Flashcards with TTS, Quiz, and a falling-words Game
// Data: 500 everyday phrases in data/phrases.json

(() => {
  // Elements
  const tabs = document.querySelectorAll('.tab-btn');
  const panels = document.querySelectorAll('.tab-panel');

  const tagFilter = document.getElementById('tagFilter');
  const shuffleFlash = document.getElementById('shuffleFlash');
  const showEnglishFirst = document.getElementById('showEnglishFirst');

  const flashZh = document.getElementById('flash-cantonese');
  const flashJyutping = document.getElementById('flash-jyutping');
  const flashEn = document.getElementById('flash-english');
  const flashDictLink = document.getElementById('flash-dict-link');
  const btnSpeak = document.getElementById('btnSpeak');
  const btnFlip = document.getElementById('btnFlip');
  const btnPrev = document.getElementById('btnPrev');
  const btnNext = document.getElementById('btnNext');
  const btnKnown = document.getElementById('btnKnown');
  const flashIndexEl = document.getElementById('flashIndex');
  const flashTagEl = document.getElementById('flashTag');

  const quizModeSel = document.getElementById('quizMode');
  const quizTagFilter = document.getElementById('quizTagFilter');
  const btnNewQuiz = document.getElementById('btnNewQuiz');
  const quizPrompt = document.getElementById('quizPrompt');
  const quizOptions = document.getElementById('quizOptions');
  const quizSpeak = document.getElementById('quizSpeak');
  const quizShowAnswer = document.getElementById('quizShowAnswer');
  const quizFeedback = document.getElementById('quizFeedback');
  const quizScoreEl = document.getElementById('quizScore');



  const voiceSelect = document.getElementById('voiceSelect');
  const rateRange = document.getElementById('rateRange');
  const pitchRange = document.getElementById('pitchRange');
  const rateVal = document.getElementById('rateVal');
  const pitchVal = document.getElementById('pitchVal');

  // State
  let DATA = [];
  let FILTERED = [];
  let SHUFFLED = [];
  let currentIndex = 0;
  let showEnglishSide = false;
  let knownSet = new Set(JSON.parse(localStorage.getItem('knownSet') || '[]'));

  // Quiz state
  let quizState = {
    current: null,
    options: [],
    correctIndex: -1,
    score: 0,
    total: 0
  };



  // Voice / TTS
  const synth = window.speechSynthesis;
  let voices = [];
  let selectedVoice = null;

  function populateVoices() {
    voices = synth.getVoices();
    voiceSelect.innerHTML = '';
    // Prioritize Cantonese / HK voices
    const preferred = voices
      .map((v, i) => ({ v, i }))
      .sort((a, b) => {
        const score = (x) =>
          (/(yue|zh-HK|zh_TW|Hong Kong|Cantonese|廣東|粵)/i.test(x.v.lang + ' ' + x.v.name) ? 0 : 1);
        return score(a) - score(b);
      });

    preferred.forEach(({ v }, i) => {
      const opt = document.createElement('option');
      opt.value = v.name;
      opt.textContent = `${v.name} (${v.lang})`;
      voiceSelect.appendChild(opt);
    });

    // Set default voice
    const defaultVoice = preferred.find(({ v }) =>
      /(yue|zh-HK|Cantonese|Hong Kong|廣東|粵)/i.test(v.lang + ' ' + v.name)
    ) || preferred[0];

    if (defaultVoice) {
      selectedVoice = defaultVoice.v;
      voiceSelect.value = defaultVoice.v.name;
    }
  }

  if (synth.onvoiceschanged !== undefined) {
    synth.onvoiceschanged = populateVoices;
  }

  function speak(text, isEnglish = false) {
    if (!text) return;
    const utter = new SpeechSynthesisUtterance(text);
    
    if (isEnglish) {
      // For English text, try to use a popular English female voice
      const englishVoices = voices.filter(v => 
        /en/i.test(v.lang) && !/(zh|yue|Cantonese|Hong Kong)/i.test(v.name)
      );
      
      // Prioritize popular female voices
      const preferredVoices = [
        'Samantha', 'Victoria', 'Alex', 'Karen', 'Fiona', 'Tessa',
        'Google UK English Female', 'Google US English Female'
      ];
      
      let englishVoice = englishVoices.find(v => 
        preferredVoices.some(preferred => 
          v.name.toLowerCase().includes(preferred.toLowerCase())
        )
      );
      
      // If no preferred voice found, use the first available English voice
      if (!englishVoice && englishVoices.length > 0) {
        englishVoice = englishVoices[0];
      }
      
      if (englishVoice) {
        utter.voice = englishVoice;
        utter.lang = englishVoice.lang;
      } else {
        // Fallback to default voice
        utter.lang = 'en-US';
      }
    } else {
      // For Cantonese text, use Cantonese voice
      if (!selectedVoice) {
        populateVoices();
      }
      if (selectedVoice) {
        utter.voice = voices.find(v => v.name === selectedVoice.name) || selectedVoice;
      }
      // Try to set Cantonese locale; fallback ok
      utter.lang = (selectedVoice && selectedVoice.lang) || 'zh-HK';
    }
    
    utter.rate = parseFloat(rateRange.value || '1.0');
    utter.pitch = parseFloat(pitchRange.value || '1.0');
    synth.cancel();
    synth.speak(utter);
  }

  voiceSelect.addEventListener('change', () => {
    const v = voices.find(v => v.name === voiceSelect.value);
    if (v) selectedVoice = v;
  });
  rateRange.addEventListener('input', () => (rateVal.textContent = rateRange.value));
  pitchRange.addEventListener('input', () => (pitchVal.textContent = pitchRange.value));

  // Tabs
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabs.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.getAttribute('data-target');
      panels.forEach(p => p.classList.toggle('active', '#' + p.id === target));
    });
  });

  // Data loading
  async function loadData() {
    const res = await fetch('./data/phrases.json');
    DATA = await res.json();
    buildTagFilters();
    applyFilters();
    updateFlashcard();
  }

  function buildTagFilters() {
    const tags = new Set();
    DATA.forEach(item => (item.tags || []).forEach(t => tags.add(t)));
    const fill = (sel) => {
      sel.innerHTML = '<option value="all">All tags</option>';
      Array.from(tags).sort().forEach(t => {
        const opt = document.createElement('option');
        opt.value = t;
        opt.textContent = t;
        sel.appendChild(opt);
      });
    };
    fill(tagFilter);
    fill(quizTagFilter);
  }

  function applyFilters() {
    const tagVal = tagFilter.value;
    FILTERED = DATA.filter(item => tagVal === 'all' || (item.tags || []).includes(tagVal));
    SHUFFLED = shuffleFlash.checked ? shuffle([...FILTERED]) : [...FILTERED];
    currentIndex = 0;
    // Reset to Chinese view when filters are applied
    showEnglishSide = false;
    showEnglishFirst.checked = false;
    updateFlashcard();
  }

  tagFilter.addEventListener('change', applyFilters);
  shuffleFlash.addEventListener('change', applyFilters);
  showEnglishFirst.addEventListener('change', () => {
    showEnglishSide = showEnglishFirst.checked;
    renderFlashSide();
  });

  // Helpers
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // Flashcards
  function updateFlashcard() {
    if (SHUFFLED.length === 0) {
      flashZh.textContent = 'No cards for this tag.';
      flashJyutping.textContent = '';
      flashEn.textContent = 'Try another tag.';
      flashIndexEl.textContent = '0 / 0';
      flashTagEl.textContent = 'tag: —';
      flashDictLink.style.display = 'none';
      return;
    }
    const card = SHUFFLED[currentIndex];
    flashZh.textContent = card.cantonese;
    flashJyutping.textContent = card.jyutping || '';
    flashEn.textContent = card.english;
    flashIndexEl.textContent = `${currentIndex + 1} / ${SHUFFLED.length}`;
    flashTagEl.textContent = `tag: ${(card.tags && card.tags.join(',')) || '—'}`;
    
    // Update dictionary link
    const encodedText = encodeURIComponent(card.cantonese);
    flashDictLink.href = `http://www.cantonese.sheik.co.uk/dictionary/search/?searchtype=1&text=${encodedText}`;
    flashDictLink.style.display = 'block';
    
    renderFlashSide();
    btnKnown.textContent = knownSet.has(card.id) ? '⭐ Known' : '☆ Mark Known';
  }

  function renderFlashSide() {
    if (showEnglishSide) {
      // Show English side: hide Cantonese and Jyutping, show English
      flashZh.style.display = 'none';
      flashJyutping.style.display = 'none';
      flashEn.style.display = 'block';
      flashEn.style.fontWeight = '700';
    } else {
      // Show Cantonese side: show Cantonese and Jyutping, hide English
      flashZh.style.display = 'block';
      flashJyutping.style.display = flashJyutping.textContent ? 'block' : 'none';
      flashEn.style.display = 'none';
      flashZh.style.fontWeight = '700';
    }
  }

  btnSpeak.addEventListener('click', () => {
    const card = SHUFFLED[currentIndex];
    if (showEnglishSide) {
      // When card is flipped (showing English), speak English
      speak(card.english, true);
    } else {
      // When card is not flipped (showing Cantonese), speak Cantonese
      speak(card.cantonese, false);
    }
  });

  btnFlip.addEventListener('click', () => {
    showEnglishSide = !showEnglishSide;
    showEnglishFirst.checked = showEnglishSide;
    renderFlashSide();
  });

  btnPrev.addEventListener('click', () => {
    if (SHUFFLED.length === 0) return;
    currentIndex = (currentIndex - 1 + SHUFFLED.length) % SHUFFLED.length;
    // Reset to Chinese view when navigating
    showEnglishSide = false;
    showEnglishFirst.checked = false;
    updateFlashcard();
  });

  btnNext.addEventListener('click', () => {
    if (SHUFFLED.length === 0) return;
    currentIndex = (currentIndex + 1) % SHUFFLED.length;
    // Reset to Chinese view when navigating
    showEnglishSide = false;
    showEnglishFirst.checked = false;
    updateFlashcard();
  });

  btnKnown.addEventListener('click', () => {
    if (SHUFFLED.length === 0) return;
    const id = SHUFFLED[currentIndex].id;
    if (knownSet.has(id)) {
      knownSet.delete(id);
    } else {
      knownSet.add(id);
    }
    localStorage.setItem('knownSet', JSON.stringify([...knownSet]));
    updateFlashcard();
  });

  // Quiz
  function newQuizQuestion() {
    const tag = quizTagFilter.value;
    const pool = DATA.filter(i => tag === 'all' || (i.tags || []).includes(tag));
    if (pool.length < 4) {
      quizPrompt.textContent = 'Not enough items for quiz in this tag.';
      quizOptions.innerHTML = '';
      return;
    }
    const correct = pool[Math.floor(Math.random() * pool.length)];
    const others = shuffle(pool.filter(i => i.id !== correct.id)).slice(0, 3);
    const opts = shuffle([correct, ...others]);
    quizState.current = correct;
    quizState.options = opts;
    quizState.correctIndex = opts.findIndex(i => i.id === correct.id);

    if (quizModeSel.value === 'en2zh') {
      quizPrompt.textContent = correct.english;
    } else {
      // For Cantonese prompts, show both Chinese and Jyutping
      quizPrompt.innerHTML = `${correct.cantonese}<br><span class="quiz-jyutping">${correct.jyutping || ''}</span>`;
    }

    quizOptions.innerHTML = '';
    opts.forEach((opt, idx) => {
      const btn = document.createElement('button');
      if (quizModeSel.value === 'en2zh') {
        // For Chinese answers, show both Chinese and Jyutping
        btn.innerHTML = `${opt.cantonese}<br><span class="quiz-jyutping">${opt.jyutping || ''}</span>`;
      } else {
        btn.textContent = opt.english;
      }
      
      btn.addEventListener('click', () => {
        // Add click-to-speak functionality
        if (quizModeSel.value === 'en2zh') {
          // English → Cantonese mode: speak Chinese
          speak(opt.cantonese, false);
        } else {
          // Cantonese → English mode: speak English
          speak(opt.english, true);
        }
        // Check the answer
        checkQuiz(idx, btn);
      });
      
      quizOptions.appendChild(btn);
    });
    quizFeedback.textContent = '—';
    
    // Clear any existing timers
    if (quizState.timer) {
      clearTimeout(quizState.timer);
      quizState.timer = null;
    }
  }

  function checkQuiz(index, btnEl) {
    const isCorrect = index === quizState.correctIndex;
    const optionButtons = quizOptions.querySelectorAll('button');
    optionButtons.forEach((b, i) => {
      b.classList.toggle('correct', i === quizState.correctIndex);
      if (i === index && !isCorrect) b.classList.add('wrong');
    });
    quizState.total++;
    quizState.score += isCorrect ? 1 : 0;
    quizScoreEl.textContent = `Score: ${quizState.score}/${quizState.total}`;
    quizFeedback.textContent = isCorrect ? '✅ Correct!' : `❌ Correct: ${
      quizModeSel.value === 'en2zh'
        ? quizState.current.cantonese + ' — ' + quizState.current.english
        : quizState.current.english + ' — ' + quizState.current.cantonese
    }`;
    
    // Auto-load next question after delay
    const delay = isCorrect ? 5000 : 3000; // 45s for correct, 25s for wrong
    quizState.timer = setTimeout(() => {
      newQuizQuestion();
    }, delay);
  }

  btnNewQuiz.addEventListener('click', newQuizQuestion);
  quizTagFilter.addEventListener('change', () => {
    quizState.score = 0; quizState.total = 0;
    quizScoreEl.textContent = 'Score: 0/0';
    newQuizQuestion();
  });
  quizModeSel.addEventListener('change', newQuizQuestion);
  // Add speak button event listener for quiz prompt
  quizSpeak.addEventListener('click', () => {
    if (quizState.current) {
      if (quizModeSel.value === 'en2zh') {
        // English prompt, speak English
        speak(quizState.current.english, true);
      } else {
        // Cantonese prompt, speak Cantonese
        speak(quizState.current.cantonese, false);
      }
    }
  });

  quizShowAnswer.addEventListener('click', () => {
    if (!quizState.current) return;
    quizFeedback.textContent = `${quizState.current.cantonese} — ${quizState.current.english}`;
    
    // Auto-load next question after 45 seconds
    if (quizState.timer) {
      clearTimeout(quizState.timer);
    }
    quizState.timer = setTimeout(() => {
      newQuizQuestion();
    }, 5000);
  });



  // Init
  loadData().then(() => {
    populateVoices();
  });

})();
