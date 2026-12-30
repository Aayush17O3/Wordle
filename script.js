/* =========================================
   SECTION 1: Word List & Game Constants
   ========================================= */
const WORDS = [
  "APPLE", "BRAVE", "CHAIR", "DANCE", "EAGLE", "FLAME", "GRAPE", "HOUSE", "IMAGE", "JUICE",
  "KNIFE", "LEMON", "MAGIC", "NIGHT", "OCEAN", "PLANT", "QUEEN", "RIVER", "SMILE", "TRAIN",
  "UNITY", "VOICE", "WATER", "YOUTH", "ZEBRA", "BEACH", "CLOUD", "DREAM", "EARTH", "FROST",
  "GHOST", "HEART", "IVORY", "JOKER", "KOALA", "LIGHT", "MUSIC", "NOBLE", "ORBIT", "PEACE",
  "QUIET", "ROBOT", "SOLAR", "TIGER", "URBAN", "VIVID", "WORLD", "XENON", "YACHT", "ZESTY",
  "ACTOR", "BLINK", "CRANE", "DELTA", "ELITE", "FIBER", "GLOBE", "HONEY", "INDEX", "JUMBO",
  "KARMA", "LASER", "METAL", "NERVE", "OPTIC", "PIXEL", "QUART", "RADAR", "SCALE", "TEMPO",
  "ULTRA", "VAPOR", "WHEAT", "YIELD", "ZONED", "ALERT", "BOOST", "CRAFT", "DRIFT", "EMBER",
  "FOCUS", "GRAIN", "HYPER", "INPUT", "LOGIC", "MICRO", "NEXUS", "OMEGA", "PRISM", "QUEST",
  "REACT", "SPARK", "TOKEN", "UNIFY", "VALUE", "WIRED", "AUDIO", "BYTES", "CODER", "DEBUG"
];

const KEYBOARD_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "⌫"]
];

const WIN_MESSAGES = ["Genius! 🧠", "Magnificent! ✨", "Impressive! 🔥", "Splendid! 👏", "Great! 🎉", "Phew! 😅"];
const COLOR_PRIORITY = { absent: 1, present: 2, correct: 3 };

const ROWS = 6;
const COLS = 5;

/* =========================================
   SECTION 2: DOM Elements & State
   ========================================= */
const boardEl = document.getElementById("board");
const keyboardEl = document.getElementById("keyboard");
const toastEl = document.getElementById("toast");
const actionBtn = document.getElementById("action-btn");
const themeToggleBtn = document.getElementById("theme-toggle");
const soundToggleBtn = document.getElementById("sound-toggle");
const rootElement = document.documentElement;

const wordValidationCache = new Map(); // Stores already-checked words

let targetWord = "";
let currentRow = 0;
let currentCol = 0;
let guesses = [];
let keyStates = {};
let isGameOver = false;
let isAnimating = false;
let isSoundOn = true;
let toastTimer = null;
let revealTimers = [];
let gameId = 0; // Prevents old API checks from affecting a newly reset game

/* =========================================
   SECTION 3: Theme & Sound Engine
   ========================================= */
function applyTheme(theme) {
  rootElement.setAttribute("data-theme", theme);
  localStorage.setItem("wordle-theme", theme);
  themeToggleBtn.textContent = theme === "dark" ? "☀️" : "🌙";
}

function toggleTheme(event) {
  const next = rootElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  event.currentTarget.blur();
}

applyTheme(localStorage.getItem("wordle-theme") || "light");

let audioCtx = null;

function playTone(freq, duration, type = "sine", delay = 0) {
  if (!isSoundOn) return;
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);

  gain.gain.setValueAtTime(0.1, audioCtx.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + duration);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(audioCtx.currentTime + delay);
  osc.stop(audioCtx.currentTime + delay + duration);
}

function playSound(effect) {
  if (effect === "type")   playTone(440, 0.04, "triangle");
  if (effect === "delete") playTone(280, 0.05, "triangle");
  if (effect === "error")  playTone(170, 0.14, "sawtooth");
  if (effect === "flip")   playTone(350, 0.05, "sine");
  if (effect === "win") {
    playTone(523, 0.12, "sine", 0);
    playTone(659, 0.12, "sine", 0.1);
    playTone(784, 0.25, "sine", 0.2);
  }
  if (effect === "lose") {
    playTone(300, 0.15, "sine", 0);
    playTone(220, 0.28, "sine", 0.15);
  }
}

function toggleSound(event) {
  isSoundOn = !isSoundOn;
  soundToggleBtn.textContent = isSoundOn ? "🔊" : "🔇";
  event.currentTarget.blur();
}

/* =========================================
   SECTION 4: Build Board & On-Screen Keyboard
   ========================================= */
function buildBoard() {
  boardEl.innerHTML = "";
  for (let r = 0; r < ROWS; r++) {
    const rowEl = document.createElement("div");
    rowEl.className = "row";
    rowEl.id = `row-${r}`;

    for (let c = 0; c < COLS; c++) {
      const tile = document.createElement("div");
      tile.className = "tile";
      tile.id = `tile-${r}-${c}`;
      rowEl.appendChild(tile);
    }
    boardEl.appendChild(rowEl);
  }
}

function buildKeyboard() {
  keyboardEl.innerHTML = "";
  KEYBOARD_ROWS.forEach((rowKeys) => {
    const rowEl = document.createElement("div");
    rowEl.className = "key-row";

    rowKeys.forEach((key) => {
      const btn = document.createElement("button");
      btn.textContent = key;
      btn.className = key.length > 1 || key === "⌫" ? "key wide" : "key";
      btn.dataset.key = key;
      btn.addEventListener("click", () => {
        handleInput(key);
        btn.blur();
      });
      rowEl.appendChild(btn);
    });
    keyboardEl.appendChild(rowEl);
  });
}

function showToast(message, duration = 1800) {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.classList.add("show");

  if (duration > 0) {
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), duration);
  }
}

/* =========================================
   SECTION 5: Dictionary Validator (NEW)
   ========================================= */
async function checkEnglishWord(word) {
  // 1. Always accept words in our built-in answer list immediately
  if (WORDS.includes(word)) return "valid";

  // 2. Return cached result if already checked earlier
  if (wordValidationCache.has(word)) {
    return wordValidationCache.get(word) ? "valid" : "invalid";
  }

  // 3. Verify against Free Dictionary API (with 4s timeout)
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${word.toLowerCase()}`,
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);

    if (res.ok) {
      wordValidationCache.set(word, true);
      return "valid";
    }
    if (res.status === 404) {
      wordValidationCache.set(word, false);
      return "invalid";
    }
    return "offline";
  } catch {
    clearTimeout(timeoutId);
    return "offline";
  }
}

/* =========================================
   SECTION 6: Input Handling & Word Evaluation
   ========================================= */
function handleInput(key) {
  if (isGameOver || isAnimating) return;

  if (key === "ENTER") {
    submitGuess();
  } else if (key === "⌫" || key === "BACKSPACE") {
    deleteLetter();
  } else if (/^[A-Z]$/.test(key)) {
    addLetter(key);
  }
}

function addLetter(letter) {
  if (currentCol >= COLS) return;
  guesses[currentRow][currentCol] = letter;

  const tile = document.getElementById(`tile-${currentRow}-${currentCol}`);
  tile.textContent = letter;
  tile.classList.add("filled");
  playSound("type");
  currentCol++;
}

function deleteLetter() {
  if (currentCol <= 0) return;
  currentCol--;
  guesses[currentRow][currentCol] = "";

  const tile = document.getElementById(`tile-${currentRow}-${currentCol}`);
  tile.textContent = "";
  tile.classList.remove("filled");
  playSound("delete");
}

function evaluateGuess(guess, target) {
  const result = Array(COLS).fill("absent");
  const letterCounts = {};

  for (let i = 0; i < COLS; i++) {
    if (guess[i] === target[i]) {
      result[i] = "correct";
    } else {
      letterCounts[target[i]] = (letterCounts[target[i]] || 0) + 1;
    }
  }

  for (let i = 0; i < COLS; i++) {
    if (result[i] === "correct") continue;
    const ch = guess[i];
    if (letterCounts[ch] > 0) {
      result[i] = "present";
      letterCounts[ch]--;
    }
  }

  return result;
}

async function submitGuess() {
  if (currentCol < COLS) {
    shakeRow(currentRow);
    playSound("error");
    showToast("Not enough letters");
    return;
  }

  const guessWord = guesses[currentRow].join("");
  const rowToReveal = currentRow;
  const activeGameId = gameId;

  // Lock input while verifying the word
  isAnimating = true;
  const validation = await checkEnglishWord(guessWord);

  // Stop if player clicked "New Word" while waiting for the API
  if (activeGameId !== gameId) return;

  if (validation === "invalid") {
    isAnimating = false;
    shakeRow(rowToReveal);
    playSound("error");
    showToast("Not a valid English word");
    return;
  }

  if (validation === "offline") {
    showToast("Offline · Word check skipped", 1400);
  }

  const statuses = evaluateGuess(guessWord, targetWord);

  // Reveal tiles one by one with a 3D flip
  statuses.forEach((status, col) => {
    const tile = document.getElementById(`tile-${rowToReveal}-${col}`);

    const t1 = setTimeout(() => {
      tile.classList.add("flip");
      playSound("flip");
    }, col * 240);

    const t2 = setTimeout(() => {
      tile.classList.add(status);
    }, col * 240 + 250);

    revealTimers.push(t1, t2);
  });

  // Finish turn after all 5 tiles complete their flip
  const finishTimer = setTimeout(() => {
    updateKeyboardColors(guessWord, statuses);
    isAnimating = false;

    if (guessWord === targetWord) {
      isGameOver = true;
      celebrateWin(rowToReveal);
      playSound("win");
      showToast(WIN_MESSAGES[rowToReveal], 2800);
      actionBtn.textContent = "Play Again";
      actionBtn.classList.add("play-again");
    } else if (rowToReveal === ROWS - 1) {
      isGameOver = true;
      playSound("lose");
      showToast(`Word was: ${targetWord}`, 0);
      actionBtn.textContent = "Play Again";
      actionBtn.classList.add("play-again");
    } else {
      currentRow++;
      currentCol = 0;
    }
  }, COLS * 240 + 300);

  revealTimers.push(finishTimer);
}

function updateKeyboardColors(guessWord, statuses) {
  for (let i = 0; i < COLS; i++) {
    const letter = guessWord[i];
    const newStatus = statuses[i];
    const currentStatus = keyStates[letter];

    if (!currentStatus || COLOR_PRIORITY[newStatus] > COLOR_PRIORITY[currentStatus]) {
      keyStates[letter] = newStatus;
      const keyBtn = keyboardEl.querySelector(`[data-key="${letter}"]`);
      if (keyBtn) {
        keyBtn.classList.remove("absent", "present", "correct");
        keyBtn.classList.add(newStatus);
      }
    }
  }
}

function shakeRow(rowIdx) {
  const rowEl = document.getElementById(`row-${rowIdx}`);
  rowEl.classList.remove("shake");
  void rowEl.offsetWidth;
  rowEl.classList.add("shake");
}

function celebrateWin(rowIdx) {
  for (let c = 0; c < COLS; c++) {
    const tile = document.getElementById(`tile-${rowIdx}-${c}`);
    const t = setTimeout(() => tile.classList.add("bounce"), c * 90);
    revealTimers.push(t);
  }
}

/* =========================================
   SECTION 7: Start / Reset Game & Events
   ========================================= */
function startNewGame(event) {
  if (event) event.currentTarget.blur();

  gameId++;
  revealTimers.forEach(clearTimeout);
  revealTimers = [];

  let nextWord = targetWord;
  while (nextWord === targetWord) {
    nextWord = WORDS[Math.floor(Math.random() * WORDS.length)];
  }
  targetWord = nextWord;

  currentRow = 0;
  currentCol = 0;
  guesses = Array.from({ length: ROWS }, () => Array(COLS).fill(""));
  keyStates = {};
  isGameOver = false;
  isAnimating = false;

  toastEl.classList.remove("show");
  actionBtn.textContent = "New Word";
  actionBtn.classList.remove("play-again");

  buildBoard();
  buildKeyboard();
}

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key.toUpperCase();
  if (key === "ENTER" || key === "BACKSPACE" || /^[A-Z]$/.test(key)) {
    handleInput(key);
  }
});

actionBtn.addEventListener("click", startNewGame);
themeToggleBtn.addEventListener("click", toggleTheme);
soundToggleBtn.addEventListener("click", toggleSound);

startNewGame();
