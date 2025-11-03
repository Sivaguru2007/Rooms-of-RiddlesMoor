/*
  Logic Lab — script.js
  Complete version with online question fetching from Open Trivia Database API.
*/

(() => {
  'use strict';

  // safe query helper
  function $id(name) {
    const el = document.getElementById(name);
    if (!el) console.warn(`[LogicLab] Missing element #${name} in DOM.`);
    return el;
  }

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

  // Early exit if essential DOM is missing
  if (!startBtn || !questionEl || optionsEls.length === 0) {
    console.error('[LogicLab] Essential DOM elements missing. Aborting script.');
    return;
  }

  // Game state variables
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
  const DEFAULT_TIME = 20; // seconds

  // ---------- Online Questions Fetching ----------

  // Fetches questions from the Open Trivia Database API
  async function fetchQuestions(count, difficulty) {
    // The API uses 'easy', 'medium', 'hard'. We'll map our 'medium' to 'medium' and 'easy' to 'easy'.
    const apiDifficulty = (difficulty === 'hard') ? 'hard' : 'medium';
    // Category 18 is "Science: Computers" which fits the logic theme well.
    const url = `https://opentdb.com/api.php?amount=${count}&category=18&difficulty=${apiDifficulty}&type=multiple`;

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Network response was not ok: ${response.statusText}`);
      }
      const data = await response.json();
      if (data.results && data.results.length > 0) {
        return adaptApiData(data.results);
      }
      console.warn('[LogicLab] API returned no questions for the settings.');
      return []; // Return empty if API has no results
    } catch (error) {
      console.error('[LogicLab] Failed to fetch questions:', error);
      return null; // Return null on network or fetch error
    }
  }

  // Adapts the API data to our game's internal format
  function adaptApiData(apiQuestions) {
    return apiQuestions.map(apiQ => {
      const options = [...apiQ.incorrect_answers];
      // Insert the correct answer at a random position
      const correctIndex = Math.floor(Math.random() * (options.length + 1));
      options.splice(correctIndex, 0, apiQ.correct_answer);

      // Return the question object in the format our game expects
      return {
        q: decodeHtmlEntities(apiQ.question),
        o: options.map(opt => decodeHtmlEntities(opt)),
        a: correctIndex, // The index of the correct answer in the new shuffled array
        d: apiQ.difficulty
      };
    });
  }

  // Utility to decode HTML entities (e.g., &quot; becomes ")
  function decodeHtmlEntities(text) {
    const textarea = document.createElement('textarea');
    textarea.innerHTML = text;
    return textarea.value;
  }

  // ---------- Utilities ----------

  function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  function setHighScoreUI() {
    try {
      const hs = parseInt(localStorage.getItem('logiclab.highscore') || '0', 10);
      if (highscoreEl) highscoreEl.textContent = hs;
    } catch (err) {
      console.warn('[LogicLab] Could not read highscore from localStorage.', err);
    }
  }

  // ---------- Game Flow Functions ----------

  function showScreen(name) {
    if (startScreen) startScreen.classList.toggle('active', name === 'start');
    if (gameScreen) gameScreen.classList.toggle('active', name === 'game');
    if (resultScreen) resultScreen.classList.toggle('active', name === 'result');
  }

  async function startGame() {
    const difficulty = difficultyEl ? difficultyEl.value : 'medium';
    const count = countEl ? Math.max(3, Math.min(12, Number(countEl.value) || 7)) : 7;

    // --- UI Update for Loading State ---
    if (startBtn) {
      startBtn.disabled = true;
      startBtn.textContent = 'Loading...';
    }
    if (feedbackEl) feedbackEl.textContent = '';


    // --- Fetch questions from the API ---
    const fetchedQuestions = await fetchQuestions(count, difficulty);

    // --- Reset UI after fetching is complete ---
    if (startBtn) {
      startBtn.disabled = false;
      startBtn.textContent = 'Start Game';
    }

    if (!fetchedQuestions) {
      // Handle fetch error by showing a message on the start screen
      const startCardFeedback = startScreen.querySelector('.tagline');
      if(startCardFeedback) startCardFeedback.textContent = 'Failed to load questions. Check connection and try again.';
      showScreen('start');
      return;
    }

    // Reset game state
    workingSet = fetchedQuestions;
    currentIndex = 0;
    score = 0;
    lives = START_LIVES;
    correctCount = 0;
    wrongCount = 0;

    if (scoreEl) scoreEl.textContent = score;
    if (livesEl) livesEl.textContent = lives;
    
    showScreen('game');

    if (!workingSet || workingSet.length === 0) {
      console.error('[LogicLab] No questions available to start the game.');
      endGame(false); // End game immediately if something went wrong
      return;
    }

    showQuestion();
  }

  function showQuestion() {
    clearTimer();

    const q = workingSet[currentIndex];
    if (!q) {
      console.error('[LogicLab] Tried to show question but it was undefined at index', currentIndex);
      endGame(false);
      return;
    }
    
    if (qIndexEl) qIndexEl.textContent = `Question ${currentIndex + 1} / ${workingSet.length}`;
    if (questionEl) questionEl.textContent = q.q;

    // The adapting function already shuffles, so we just display them.
    // However, to keep the game logic consistent, we will add a second shuffle of the already-shuffled options.
    // This ensures no two games will have the same option order, even if the API returned them in a fixed order.
    const permutation = shuffle([0, 1, 2, 3]); // API gives 4 options
    q._perm = permutation;
    q._permIndex = permutation.indexOf(q.a);

    // Adjust for potentially fewer than 4 options if API changes
    const numOptions = q.o.length;

    optionsEls.forEach((btn, i) => {
      if (i < numOptions) {
        btn.style.display = 'block'; // Show the button
        btn.classList.remove('correct','wrong');
        btn.disabled = false;
        btn.textContent = (q.o && q.o[permutation[i]] !== undefined) ? q.o[permutation[i]] : '---';
        btn.dataset.index = String(permutation[i]); // Store original correct index
      } else {
        btn.style.display = 'none'; // Hide unused buttons
      }
    });

    // timer init
    timer = DEFAULT_TIME;
    if (timerEl) timerEl.textContent = timer;
    if (timerBar) timerBar.style.width = '100%';

    timerInterval = setInterval(() => {
      timer -= 1;
      if (timer < 0) timer = 0;
      if (timerEl) timerEl.textContent = timer;
      if (timerBar) timerBar.style.width = `${(timer / DEFAULT_TIME * 100)}%`;
      if (timer === 0) {
        clearTimer();
        onTimeUp();
      }
    }, 1000);
  }

  function clearTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function onTimeUp() {
    if (feedbackEl) feedbackEl.textContent = 'Time is up! -5 points';
    applyWrong();
    proceedNext();
  }

  function applyCorrect() {
    score += SCORE_CORRECT;
    correctCount += 1;
    if (scoreEl) scoreEl.textContent = score;
    if (feedbackEl) feedbackEl.textContent = 'Correct! +10';
  }

  function applyWrong() {
    score += SCORE_WRONG;
    wrongCount += 1;
    lives -= 1;
    if (scoreEl) scoreEl.textContent = score;
    if (livesEl) livesEl.textContent = lives;
    if (feedbackEl) feedbackEl.textContent = 'Wrong! -5';
  }

  function applySkip() {
    score += SCORE_SKIP;
    if (scoreEl) scoreEl.textContent = score;
    if (feedbackEl) feedbackEl.textContent = 'Skipped. -2 points';
  }

  function disableOptions(flag) {
    optionsEls.forEach(b => { b.disabled = flag; });
  }

  function proceedNext() {
    disableOptions(true);
    setTimeout(() => {
      currentIndex++;
      if (lives <= 0) {
        endGame(false);
      } else if (currentIndex >= workingSet.length) {
        const threshold = Math.ceil(workingSet.length * 0.6) * SCORE_CORRECT;
        endGame(score >= threshold);
      } else {
        if (feedbackEl) feedbackEl.textContent = '';
        showQuestion();
      }
    }, 900); // Increased delay slightly to allow user to see result
  }

  function onOptionClick(e) {
    clearTimer();
    const chosenIndex = Number(e.currentTarget.dataset.index);
    const q = workingSet[currentIndex];

    if (chosenIndex === q.a) { // Compare with original correct index
      e.currentTarget.classList.add('correct');
      applyCorrect();
    } else {
      e.currentTarget.classList.add('wrong');
      // Find and highlight the correct button
      const correctBtn = optionsEls.find(btn => Number(btn.dataset.index) === q.a);
      if (correctBtn) correctBtn.classList.add('correct');
      applyWrong();
    }

    proceedNext();
  }

  function onSkip() {
    clearTimer();
    applySkip();
    proceedNext();
  }

  function endGame(isVictory) {
    clearTimer();
    showScreen('result');
    if (finalScoreEl) finalScoreEl.textContent = score;
    if (correctCountEl) correctCountEl.textContent = correctCount;
    if (wrongCountEl) wrongCountEl.textContent = wrongCount;

    if (isVictory) {
      if (resultTitle) resultTitle.textContent = '🎉 Victory!';
      if (resultText) resultText.textContent = 'Your deductive reasoning is superb!';
    } else {
      if (resultTitle) resultTitle.textContent = '💀 Defeat';
      if (resultText) resultText.textContent = 'A good effort. Keep practicing your logic.';
    }

    // Save high score
    try {
      const prev = parseInt(localStorage.getItem('logiclab.highscore') || '0', 10);
      if (score > prev) {
        localStorage.setItem('logiclab.highscore', String(score));
        setHighScoreUI(); // Update UI immediately
      }
    } catch (err) {
      console.warn('[LogicLab] Could not save highscore.', err);
    }
  }

  // ---------- Initialization ----------
  function init() {
    try {
      startBtn.addEventListener('click', startGame);
      optionsEls.forEach(btn => btn.addEventListener('click', onOptionClick));
      skipBtn.addEventListener('click', onSkip);
      playAgainBtn.addEventListener('click', startGame);
      toMenuBtn.addEventListener('click', () => {
        // Reset tagline text when going to menu
        const startCardFeedback = startScreen.querySelector('.tagline');
        if(startCardFeedback) startCardFeedback.textContent = 'Solve puzzles. Deduce. Win.';
        showScreen('start');
      });

      setHighScoreUI();
      showScreen('start');

      // Keyboard accessibility
      document.addEventListener('keydown', (e) => {
        if (!gameScreen.classList.contains('active')) return;
        const keyNum = parseInt(e.key, 10);
        if (keyNum >= 1 && keyNum <= 4) {
          const targetBtn = optionsEls[keyNum - 1];
          if (targetBtn && !targetBtn.disabled && targetBtn.style.display !== 'none') {
            targetBtn.click();
          }
        } else if (e.key.toLowerCase() === 's') {
          skipBtn && skipBtn.click();
        }
      });

    } catch (err) {
      console.error('[LogicLab] Initialization error:', err);
      document.body.innerHTML = '<div style="color:white; text-align:center; padding: 40px;">An unexpected error occurred. Please refresh the page.</div>';
    }
  }

  // Start the application once the DOM is fully loaded
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(init, 1);
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }

})();