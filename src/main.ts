import './styles/main.css';
import { BOT_PROFILES } from './config/bots';
import { CarId, CARS } from './config/cars';
import { DIFFICULTIES, DIFFICULTY_LIST, DifficultyId } from './config/difficulty';
import { DEFAULT_LAPS, formatTime, GameController, MAX_LAPS, MIN_LAPS, RaceFinishedData } from './game/GameController';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;

const menuOverlay = document.getElementById('menu-overlay') as HTMLElement;
const hudOverlay = document.getElementById('hud-overlay') as HTMLElement;

const carListEl = document.getElementById('car-list') as HTMLElement;
const difficultyListEl = document.getElementById('difficulty-list') as HTMLElement;
const difficultyDescEl = document.getElementById('difficulty-desc') as HTMLElement;
const botListEl = document.getElementById('bot-list') as HTMLElement;
const trackLengthLabel = document.getElementById('track-length-label') as HTMLElement;
const eyebrowLapsLabel = document.getElementById('eyebrow-laps-label') as HTMLElement;
const lapsValueEl = document.getElementById('laps-value') as HTMLElement;
const btnLapsDec = document.getElementById('btn-laps-dec') as HTMLButtonElement;
const btnLapsInc = document.getElementById('btn-laps-inc') as HTMLButtonElement;

const btnStartRace = document.getElementById('btn-start-race') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnTouchToggle = document.getElementById('btn-touch-toggle') as HTMLButtonElement;
const btnLeaderboard = document.getElementById('btn-leaderboard') as HTMLButtonElement;
const btnHudPause = document.getElementById('btn-hud-pause') as HTMLButtonElement;
const btnClearRecords = document.getElementById('btn-clear-records') as HTMLButtonElement;
const touchControlsEl = document.getElementById('touch-controls') as HTMLElement;

// HUD elements
const hudPos = document.getElementById('hud-pos') as HTMLElement;
const hudLap = document.getElementById('hud-lap') as HTMLElement;
const hudLapTime = document.getElementById('hud-lap-time') as HTMLElement;
const hudBestLap = document.getElementById('hud-best-lap') as HTMLElement;
const hudTotalTime = document.getElementById('hud-total-time') as HTMLElement;
const hudSpeed = document.getElementById('hud-speed') as HTMLElement;
const hudCountdown = document.getElementById('hud-countdown') as HTMLElement;
const hudWrongWay = document.getElementById('hud-wrong-way') as HTMLElement;
const badgeBoost = document.getElementById('badge-boost') as HTMLElement;
const badgeDraft = document.getElementById('badge-draft') as HTMLElement;

// Native <dialog> modals
const dialogLeaderboard = document.getElementById('dialog-leaderboard') as HTMLDialogElement;
const dialogPause = document.getElementById('dialog-pause') as HTMLDialogElement;
const dialogResults = document.getElementById('dialog-results') as HTMLDialogElement;

let selectedCarId: CarId = 'valkyrie';
let selectedDifficulty: DifficultyId = 'medium';
let selectedLaps = DEFAULT_LAPS;
let leaderboardDiff: DifficultyId = 'medium';
let touchUiMode: 'auto' | 'on' | 'off' = 'auto';

const game = new GameController(canvas, minimapCanvas, {
  onHudUpdate: (hud) => {
    hudPos.textContent = `${hud.position} / ${hud.totalCars}`;
    hudLap.textContent = `${hud.lap} / ${hud.totalLaps}`;
    hudLapTime.textContent = formatTime(hud.currentLapTime);
    hudBestLap.textContent = formatTime(hud.bestLapTime);
    hudTotalTime.textContent = formatTime(hud.totalRaceTime);
    hudSpeed.textContent = String(hud.speedKmh);

    badgeBoost.classList.toggle('hidden', !hud.boosting);
    badgeDraft.classList.toggle('hidden', !hud.slipstreaming);
    hudWrongWay.classList.toggle('hidden', !hud.wrongWay);

    if (hud.countdownText) {
      hudCountdown.textContent = hud.countdownText;
      hudCountdown.classList.remove('hidden');
    } else {
      hudCountdown.classList.add('hidden');
    }
  },
  onPauseToggle: (paused) => {
    if (paused && !dialogPause.open) {
      dialogPause.showModal();
    } else if (!paused && dialogPause.open) {
      dialogPause.close();
    }
  },
  onRaceFinished: (data) => {
    showResultsDialog(data);
  },
});

trackLengthLabel.textContent = game.getTrackLengthKm();

function renderCarSelection(): void {
  carListEl.innerHTML = '';
  for (const car of CARS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `car-card ${car.id === selectedCarId ? 'active' : ''}`;
    btn.style.setProperty('--car-neon', car.neonHex);
    btn.innerHTML = `
      <div class="car-card-top">
        <span class="car-name">${car.name}</span>
        <span class="car-tag">${car.tagline}</span>
      </div>
      <div class="stat-bars">
        <div>
          <span>SPD ${car.stats.speed}</span>
          <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${car.stats.speed}%"></div></div>
        </div>
        <div>
          <span>ACC ${car.stats.acceleration}</span>
          <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${car.stats.acceleration}%"></div></div>
        </div>
        <div>
          <span>HND ${car.stats.handling}</span>
          <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${car.stats.handling}%"></div></div>
        </div>
      </div>
    `;
    btn.addEventListener('click', () => {
      selectedCarId = car.id;
      game.setGarageCar(car.id);
      renderCarSelection();
    });
    carListEl.appendChild(btn);
  }
}

function renderDifficultySelection(): void {
  difficultyListEl.innerHTML = '';
  for (const diff of DIFFICULTY_LIST) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `diff-btn ${diff.id === selectedDifficulty ? 'active' : ''}`;
    btn.textContent = diff.label;
    btn.addEventListener('click', () => {
      selectedDifficulty = diff.id;
      game.setDifficulty(diff.id);
      renderDifficultySelection();
    });
    difficultyListEl.appendChild(btn);
  }
  difficultyDescEl.textContent = DIFFICULTIES[selectedDifficulty].description;
}

function renderBotProfiles(): void {
  botListEl.innerHTML = '';
  for (const bot of BOT_PROFILES) {
    const div = document.createElement('div');
    div.className = 'bot-item';
    div.style.setProperty('--bot-neon', bot.neonHex);
    div.innerHTML = `
      <div class="bot-item-head">
        <span>${bot.name}</span>
        <span class="bot-item-role">${bot.title}</span>
      </div>
      <p class="bot-item-desc">${bot.description}</p>
    `;
    botListEl.appendChild(div);
  }
}

function renderLeaderboard(): void {
  const tabsEl = document.getElementById('leaderboard-tabs') as HTMLElement;
  const summaryEl = document.getElementById('leaderboard-summary') as HTMLElement;
  const tableWrapEl = document.getElementById('leaderboard-table-wrap') as HTMLElement;

  tabsEl.innerHTML = '';
  for (const diff of DIFFICULTY_LIST) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `diff-btn ${diff.id === leaderboardDiff ? 'active' : ''}`;
    btn.textContent = diff.label;
    btn.addEventListener('click', () => {
      leaderboardDiff = diff.id;
      renderLeaderboard();
    });
    tabsEl.appendChild(btn);
  }

  const all = game.storage.loadAll();
  const bucket = all[leaderboardDiff];

  summaryEl.innerHTML = `
    <div class="summary-box"><span>BEST 5-LAP</span><strong>${formatTime(bucket.bestRaceTimeSec)}</strong></div>
    <div class="summary-box"><span>BEST LAP</span><strong>${formatTime(bucket.bestLapTimeSec)}</strong></div>
    <div class="summary-box"><span>WINS</span><strong>${bucket.wins}</strong></div>
    <div class="summary-box"><span>RACES</span><strong>${bucket.racesCompleted}</strong></div>
  `;

  if (bucket.history.length === 0) {
    tableWrapEl.innerHTML = `<p style="color: var(--muted); padding: 1rem 0;">No completed races on ${DIFFICULTIES[leaderboardDiff].label} yet.</p>`;
    return;
  }

  const rows = bucket.history
    .map(
      (r, idx) => `
      <tr>
        <td>#${idx + 1}</td>
        <td>P${r.position}</td>
        <td>${r.carName}</td>
        <td>${formatTime(r.totalTimeSec)}</td>
        <td>${formatTime(r.bestLapSec)}</td>
      </tr>
    `
    )
    .join('');

  tableWrapEl.innerHTML = `
    <table class="neon-table">
      <thead>
        <tr><th>Rank</th><th>Pos</th><th>Car</th><th>Total (5 Laps)</th><th>Best Lap</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function showResultsDialog(data: RaceFinishedData): void {
  const badgesEl = document.getElementById('results-badges') as HTMLElement;
  const tableWrapEl = document.getElementById('results-table-wrap') as HTMLElement;

  const pills: string[] = [];
  if (data.isNewBestRace) pills.push('<span class="record-pill">★ NEW BEST 5-LAP RECORD</span>');
  if (data.isNewBestLap) pills.push('<span class="record-pill">⚡ NEW BEST LAP RECORD</span>');
  badgesEl.innerHTML = pills.join('');

  const rows = data.standings
    .map(
      (s) => `
      <tr style="${s.isPlayer ? 'background: rgba(0, 240, 255, 0.12); font-weight: 700;' : ''}">
        <td>P${s.position}</td>
        <td><span style="color:${s.neonHex}">●</span> ${s.name}${s.personalityLabel ? ` <small style="color:var(--muted)">(${s.personalityLabel})</small>` : ''}</td>
        <td>${s.carName}</td>
        <td>${s.totalTimeSec ? formatTime(s.totalTimeSec) : 'Running'}</td>
        <td>${formatTime(s.bestLapSec)}</td>
      </tr>
    `
    )
    .join('');

  tableWrapEl.innerHTML = `
    <table class="neon-table">
      <thead>
        <tr><th>Pos</th><th>Driver</th><th>Machine</th><th>Total Time</th><th>Best Lap</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  dialogResults.showModal();
}

function startRaceFlow(): void {
  menuOverlay.classList.add('hidden');
  hudOverlay.classList.remove('hidden');
  game.startRace();
}

function exitToGarageFlow(): void {
  hudOverlay.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  game.returnToGarage();
}

btnStartRace.addEventListener('click', startRaceFlow);
btnHudPause.addEventListener('click', () => game.togglePause());

btnMute.addEventListener('click', () => {
  const muted = game.audio.toggleMute();
  btnMute.textContent = muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
});

function applyTouchUiMode(): void {
  touchControlsEl.classList.remove('force-on', 'force-off');
  if (touchUiMode === 'on') {
    touchControlsEl.classList.add('force-on');
    btnTouchToggle.textContent = '📱 Touch: ON';
  } else if (touchUiMode === 'off') {
    touchControlsEl.classList.add('force-off');
    btnTouchToggle.textContent = '📱 Touch: OFF';
  } else {
    btnTouchToggle.textContent = '📱 Touch: AUTO';
  }
}

btnTouchToggle.addEventListener('click', () => {
  touchUiMode = touchUiMode === 'auto' ? 'on' : touchUiMode === 'on' ? 'off' : 'auto';
  applyTouchUiMode();
});

function bindTouchButton(
  id: string,
  control: 'left' | 'right' | 'gas' | 'brake' | 'drift'
): void {
  const el = document.getElementById(id) as HTMLButtonElement | null;
  if (!el) return;
  const activePointers = new Set<number>();

  const release = (e: PointerEvent) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) {
      el.classList.remove('active');
      game.setTouchControl(control, false);
    }
  };

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    activePointers.add(e.pointerId);
    el.setPointerCapture(e.pointerId);
    el.classList.add('active');
    game.setTouchControl(control, true);
  });
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
}

bindTouchButton('btn-touch-left', 'left');
bindTouchButton('btn-touch-right', 'right');
bindTouchButton('btn-touch-gas', 'gas');
bindTouchButton('btn-touch-brake', 'brake');
bindTouchButton('btn-touch-drift', 'drift');

const btnTouchReset = document.getElementById('btn-touch-reset');
btnTouchReset?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  game.triggerReset();
});

btnLeaderboard.addEventListener('click', () => {
  leaderboardDiff = selectedDifficulty;
  renderLeaderboard();
  dialogLeaderboard.showModal();
});

btnClearRecords.addEventListener('click', () => {
  game.storage.clearAll();
  renderLeaderboard();
});

dialogLeaderboard.addEventListener('close', () => {
  dialogLeaderboard.returnValue = '';
});

dialogPause.addEventListener('close', () => {
  const val = dialogPause.returnValue;
  dialogPause.returnValue = '';
  if (val === 'restart') {
    startRaceFlow();
  } else if (val === 'garage') {
    exitToGarageFlow();
  } else {
    // 'resume' or Esc dismiss
    game.togglePause();
  }
});

dialogResults.addEventListener('close', () => {
  const val = dialogResults.returnValue;
  dialogResults.returnValue = '';
  if (val === 'again') {
    startRaceFlow();
  } else {
    exitToGarageFlow();
  }
});

function renderLapsSelector(): void {
  const unit = selectedLaps === 1 ? 'LAP' : 'LAPS';
  lapsValueEl.textContent = `${selectedLaps} ${selectedLaps === 1 ? 'Lap' : 'Laps'}`;
  eyebrowLapsLabel.textContent = `${selectedLaps} ${unit}`;
  btnStartRace.textContent = `LAUNCH ${selectedLaps}-LAP RACE`;
  btnLapsDec.disabled = selectedLaps <= MIN_LAPS;
  btnLapsInc.disabled = selectedLaps >= MAX_LAPS;
  game.setTotalLaps(selectedLaps);
}

btnLapsDec.addEventListener('click', () => {
  if (selectedLaps > MIN_LAPS) {
    selectedLaps -= 1;
    renderLapsSelector();
  }
});

btnLapsInc.addEventListener('click', () => {
  if (selectedLaps < MAX_LAPS) {
    selectedLaps += 1;
    renderLapsSelector();
  }
});

renderCarSelection();
renderDifficultySelection();
renderLapsSelector();
renderBotProfiles();
