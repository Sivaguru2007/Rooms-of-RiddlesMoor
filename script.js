/*
  Logic Lab — script.js
  Final version: Fetches questions from a custom online Gist
  and falls back to a built-in list if the fetch fails.
*/

(() => {
  'use strict';

  // safe query helper
  function $id(name) {
    const el = document.getElementById(name);
    if (!el) console.warn(`[LogicLab] Missing element #${name} in DOM.`);
    return el;
  }

  // --- PASTE YOUR GIST URL HERE ---
  // Replace the URL below with the "Raw" URL you copied from your Gist.
  const GIST_URL = 'https://gist.github.com/Sivaguru2007/881688643acc8fc083222e842b11ca1d/raw/0c6767557f932512fb02e02641c3b9afe9c63567/questions.json';


  // DOM Elements
  const startScreen = $id('start-screen');
  const gameScreen = $id('game-screen');
  const resultScreen = $id('result-screen');
  const startBtn = $id('start-btn');
  const difficultyEl = $id('difficulty');
  const countEl = $id('count');
  const highscoreEl = $id('highscore');
  const scoreEl = $id('score');
  const livesEl = $id('lives');
  const timerEl = $id('timer');
  const timerBar = $id('timer-bar');
  const qIndexEl = $id('q-index');
  const questionEl = $id('question');
  const optionsEls = Array.from(document.querySelectorAll('.option'));
  const feedbackEl = $id('feedback');
  const skipBtn = $id('skip-btn');
  const resultTitle = $id('result-title');
  const resultText = $id('result-text');
  const finalScoreEl = $id('final-score');
  const correctCountEl = $id('correct-count');
  const wrongCountEl = $id('wrong-count');
  const playAgainBtn = $id('play-again');
  const toMenuBtn = $id('to-menu');

  if (!startBtn || !questionEl || optionsEls.length === 0) {
    console.error('[LogicLab] Essential DOM elements missing. Aborting script.');
    return;
  }

  // Game state
  let workingSet = [];
  let currentIndex = 0;
  let score = 0;
  let lives = 3;
  let timer = 20;
  let timerInterval = null;
  let correctCount = 0;
  let wrongCount = 0;

  // Game Configuration
  const SCORE_CORRECT = 10;
  const SCORE_WRONG = -5;
  const SCORE_SKIP = -2;
  const START_LIVES = 3;
  const DEFAULT_TIME = 20;

  // --- Fallback Question Pool (used if the online fetch fails) ---
  const questionsPool = [
    { q: "What has an eye, but cannot see?", o: ["A needle", "A storm", "A potato"], a: 0, d: "easy" },
    { q: "I have cities, but no houses. I have mountains, but no trees. I have water, but no fish. What am I?", o: ["A dream", "A map", "A book"], a: 1, d: "medium" },
    { q: "What is full of holes but still holds water?", o: ["A net", "A sieve", "A sponge"], a: 2, d: "easy" },
    { q: "If you drop me, I’m sure to crack, but give me a smile and I’ll always smile back. What am I?", o: ["A mirror", "An egg", "A promise"], a: 0, d: "medium" },
    { q: "What is always in front of you but can’t be seen?", o: ["The air", "The future", "Your nose"], a: 1, d: "hard" },
    { q: "A man looks at a portrait and says, 'Brothers and sisters I have none, but that man's father is my father's son.' Who is in the portrait?", o: ["His son", "Himself", "His father"], a: 0, d: "hard" },
    { q: "What has to be broken before you can use it?", o: ["A promise", "A secret", "An egg"], a: 2, d: "easy" },
    { q: "What gets bigger the more you take away?", o: ["A hole", "A debt", "A memory"], a: 0, d: "medium" },
    { q: "Paul's height is six feet, he's an assistant at a butcher's shop, and wears size 9 shoes. What does he weigh?", o: ["180 pounds", "It's impossible to know", "Meat"], a: 2, d: "hard" },
    { q: "What question can you never answer yes to?", o: ["'Are you asleep yet?'", "'Have you stopped lying?'", "'What is the opposite of no?'"], a: 0, d: "medium" },
    { q: "What comes once in a minute, twice in a moment, but never in a thousand years?", o: ["The letter 'M'", "A leap second", "An opportunity"], a: 0, d: "easy" }
  ];

  // ---------- Online Questions Fetching ----------
  async function fetchQuestions() {
    // Check if the placeholder URL is still there
    if (!GIST_URL || GIST_URL.includes('YOUR_USERNAME')) {
        console.warn('[LogicLab] Gist URL not set. Using fallback questions.');
        return null;
    }
    try {
      const response = await fetch(GIST_URL);
      if (!response.ok) {
        throw new Error(`Network response was not ok: ${response.statusText}`);
      }
      const data = await response.json();
      // Basic validation to ensure it's a non-empty array of objects
      if (Array.isArray(data) && data.length > 0 && typeof data[0] === 'object') {
        return data;
      }
      throw new Error('Fetched data is not in the expected format.');
    } catch (error) {
      console.error('[LogicLab] Failed to fetch questions from Gist:', error);
      return null; // Return null on any error
    }
  }

  // ---------- Utilities ----------
  function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }
  
  function pickQuestions(sourcePool, count, difficulty) {
    let pool;
    if (difficulty === 'easy') pool = sourcePool.filter(q => q.d === 'easy');
    else if (difficulty === 'hard') pool = sourcePool.filter(q => q.d === 'hard');
    else pool = sourcePool.filter(q => q.d === 'medium' || q.d === 'easy');

    if (pool.length < count) pool = sourcePool; // Fallback to full pool if not enough
    return shuffle(pool.slice()).slice(0, count);
  }

  function setHighScoreUI() {
    try {
      const hs = parseInt(localStorage.getItem('logiclab.highscore') || '0', 10);
      if (highscoreEl) highscoreEl.textContent = hs;
    } catch (err) { console.warn('[LogicLab] Could not read highscore.', err); }
  }

  // ---------- Game Flow Functions ----------
  function showScreen(name) {
    [startScreen, gameScreen, resultScreen].forEach(s => {
        if (s) s.classList.remove('active');
    });
    const activeScreen = $id(`${name}-screen`);
    if (activeScreen) activeScreen.classList.add('active');
  }

  async function startGame() {
    const difficulty = difficultyEl ? difficultyEl.value : 'medium';
    const count = countEl ? Math.max(3, Math.min(12, Number(countEl.value) || 7)) : 7;
    
    startBtn.disabled = true;
    startBtn.textContent = 'Loading...';
    
    // Attempt to fetch questions from online source
    let onlineQuestions = await fetchQuestions();
    
    // Use online questions if fetch was successful, otherwise use the fallback pool
    const finalQuestionPool = onlineQuestions || questionsPool;
    if (!onlineQuestions) {
        console.log('[LogicLab] Using fallback questions.');
    } else {
        console.log('[LogicLab] Successfully loaded questions from online source.');
    }

    startBtn.disabled = false;
    startBtn.textContent = 'Start Game';

    // Reset game state
    workingSet = pickQuestions(finalQuestionPool, count, difficulty);
    currentIndex = 0; score = 0; lives = START_LIVES; correctCount = 0; wrongCount = 0;

    if (scoreEl) scoreEl.textContent = score;
    if (livesEl) livesEl.textContent = lives;
    if (feedbackEl) feedbackEl.textContent = '';
    
    showScreen('game');

    if (!workingSet || workingSet.length === 0) {
      console.error('[LogicLab] No questions available to start the game.');
      endGame(false);
      return;
    }
    showQuestion();
  }

  function showQuestion() {
    clearTimer();
    const q = workingSet[currentIndex];
    if (!q) { endGame(false); return; }
    
    if (qIndexEl) qIndexEl.textContent = `Question ${currentIndex + 1} / ${workingSet.length}`;
    if (questionEl) questionEl.textContent = q.q;
    
    const permutation = shuffle([0, 1, 2]);
    q._perm = permutation;
    q._permIndex = permutation.indexOf(q.a);

    optionsEls.forEach((btn, i) => {
        btn.classList.remove('correct','wrong');
        btn.disabled = false;
        btn.textContent = q.o[permutation[i]];
        btn.dataset.index = String(i);
    });

    timer = DEFAULT_TIME;
    if (timerEl) timerEl.textContent = timer;
    if (timerBar) timerBar.style.width = '100%';

    timerInterval = setInterval(() => {
      timer -= 1;
      if (timerEl) timerEl.textContent = timer;
      if (timerBar) timerBar.style.width = `${(timer / DEFAULT_TIME * 100)}%`;
      if (timer <= 0) {
        clearTimer();
        onTimeUp();
      }
    }, 1000);
  }

  function clearTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
  }

  function onTimeUp() {
    feedbackEl.textContent = 'Time is up! -5 points';
    applyWrong();
    proceedNext();
  }

  function applyCorrect() {
    score += SCORE_CORRECT; correctCount++;
    scoreEl.textContent = score;
    feedbackEl.textContent = 'Correct! +10';
  }

  function applyWrong() {
    score += SCORE_WRONG; wrongCount++; lives--;
    scoreEl.textContent = score;
    livesEl.textContent = lives;
    feedbackEl.textContent = 'Wrong! -5';
  }

  function applySkip() {
    score += SCORE_SKIP;
    scoreEl.textContent = score;
    feedbackEl.textContent = 'Skipped. -2 points';
  }

  function proceedNext() {
    optionsEls.forEach(b => { b.disabled = true; });
    setTimeout(() => {
      currentIndex++;
      if (lives <= 0) endGame(false);
      else if (currentIndex >= workingSet.length) {
        const threshold = Math.ceil(workingSet.length * 0.6) * SCORE_CORRECT;
        endGame(score >= threshold);
      } else {
        feedbackEl.textContent = '';
        showQuestion();
      }
    }, 900);
  }

  function onOptionClick(e) {
    clearTimer();
    const chosenButtonIndex = Number(e.currentTarget.dataset.index);
    const q = workingSet[currentIndex];

    if (chosenButtonIndex === q._permIndex) {
      e.currentTarget.classList.add('correct');
      applyCorrect();
    } else {
      e.currentTarget.classList.add('wrong');
      const correctBtn = optionsEls[q._permIndex];
      if (correctBtn) correctBtn.classList.add('correct');
      applyWrong();
    }
    proceedNext();
  }

  function endGame(isVictory) {
    clearTimer();
    showScreen('result');
    finalScoreEl.textContent = score;
    correctCountEl.textContent = correctCount;
    wrongCountEl.textContent = wrongCount;

    if (isVictory) {
      resultTitle.textContent = '🎉 Victory!';
      resultText.textContent = 'Your deductive reasoning is superb!';
    } else {
      resultTitle.textContent = '💀 Defeat';
      resultText.textContent = 'A good effort. Keep practicing your logic.';
    }

    try {
      const prev = parseInt(localStorage.getItem('logiclab.highscore') || '0', 10);
      if (score > prev) {
        localStorage.setItem('logiclab.highscore', String(score));
        setHighScoreUI();
      }
    } catch (err) { console.warn('[LogicLab] Could not save highscore.', err); }
  }

  function init() {
    startBtn.addEventListener('click', startGame);
    optionsEls.forEach(btn => btn.addEventListener('click', onOptionClick));
    skipBtn.addEventListener('click', () => { clearTimer(); applySkip(); proceedNext(); });
    playAgainBtn.addEventListener('click', startGame);
    toMenuBtn.addEventListener('click', () => showScreen('start'));

    setHighScoreUI();
    showScreen('start');

    document.addEventListener('keydown', (e) => {
      if (!gameScreen.classList.contains('active')) return;
      const keyNum = parseInt(e.key, 10);
      if (keyNum >= 1 && keyNum <= 3) {
        const targetBtn = optionsEls[keyNum - 1];
        if (targetBtn && !targetBtn.disabled) targetBtn.click();
      } else if (e.key.toLowerCase() === 's') {
        skipBtn && skipBtn.click();
      }
    });
  }
  
  document.addEventListener('DOMContentLoaded', init);
})();
