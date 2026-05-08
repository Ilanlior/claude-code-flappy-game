(() => {
  const currentUser = Auth.requireAuth();
  if (!currentUser) return;

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const userLabel = document.getElementById('userLabel');
  const scoreLabel = document.getElementById('scoreLabel');
  const highScoreLabel = document.getElementById('highScoreLabel');
  const difficultySelect = document.getElementById('difficulty');
  const logoutBtn = document.getElementById('logoutBtn');
  const soundToggleBtn = document.getElementById('soundToggleBtn');
  const leaderboardBody = document.getElementById('leaderboardBody');

  userLabel.textContent = currentUser;

  const STATE = { MENU: 0, PLAYING: 1, GAME_OVER: 2 };

  const DIFFICULTIES = {
    easy:   { gravity: 0.09, pipeGap: 240, pipeSpeed: 1.4, spawnInterval: 2800, flap: -3.2, maxFall: 3.8, label: 'קל' },
    medium: { gravity: 0.22, pipeGap: 180, pipeSpeed: 2.4, spawnInterval: 2000, flap: -5.0, maxFall: 6.5, label: 'בינוני' },
    hard:   { gravity: 0.38, pipeGap: 140, pipeSpeed: 3.4, spawnInterval: 1600, flap: -6.5, maxFall: 9,   label: 'קשה' }
  };

  const PIPE_WIDTH = 60;
  const GROUND_HEIGHT = 60;
  const BIRD_RADIUS = 16;
  const HIT_RADIUS = 12; // היטבוקס קטן מהציור — סלחני יותר

  let state = STATE.MENU;
  let bird;
  let pipes = [];
  let score = 0;
  let lastSpawn = 0;
  let lastFrame = 0;
  let groundOffset = 0;
  let clouds = [];
  let currentDifficulty = 'medium';
  let frameId = null;
  let savedThisRound = false;

  function resetBird() {
    bird = { x: 100, y: H / 2, velocity: 0, targetVelocity: 0, rotation: 0 };
  }

  function resetGame() {
    resetBird();
    pipes = [];
    score = 0;
    lastSpawn = 0;
    savedThisRound = false;
    scoreLabel.textContent = '0';
  }

  function initClouds() {
    clouds = [];
    for (let i = 0; i < 4; i++) {
      clouds.push({
        x: Math.random() * W,
        y: 40 + Math.random() * 200,
        size: 30 + Math.random() * 30,
        speed: 0.2 + Math.random() * 0.4
      });
    }
  }

  function spawnPipe() {
    const cfg = DIFFICULTIES[currentDifficulty];
    const minTop = 60;
    const maxTop = H - GROUND_HEIGHT - cfg.pipeGap - 60;
    const topHeight = minTop + Math.random() * (maxTop - minTop);
    pipes.push({
      x: W,
      topHeight,
      gap: cfg.pipeGap,
      passed: false
    });
  }

  function flap() {
    if (state === STATE.MENU) {
      startGame();
    } else if (state === STATE.PLAYING) {
      // קפיצה רכה: עדכון יעד; המהירות בפועל מתקרבת אליו בהדרגה ב-update()
      bird.targetVelocity = DIFFICULTIES[currentDifficulty].flap;
      Sounds.playFlap();
    } else if (state === STATE.GAME_OVER) {
      // אם המשתמש לחץ במצב Game Over נחכה ללחיצה על הכפתור — לא מתחילים אוטומטית
    }
  }

  function startGame() {
    resetGame();
    state = STATE.PLAYING;
    // השהייה קצרה לפני שצינורות מתחילים להופיע — זמן להתאקלם
    lastSpawn = performance.now() + 800;
    bird.targetVelocity = DIFFICULTIES[currentDifficulty].flap;
    Sounds.playFlap();
  }

  function gameOver() {
    if (state !== STATE.PLAYING) return;
    state = STATE.GAME_OVER;
    Sounds.playHit();
    if (!savedThisRound) {
      savedThisRound = true;
      Storage.addScore(currentUser, score, DIFFICULTIES[currentDifficulty].label);
      const high = Storage.getUserHighScore(currentUser);
      highScoreLabel.textContent = high;
      renderLeaderboard();
    }
  }

  function checkCollision() {
    if (bird.y + HIT_RADIUS >= H - GROUND_HEIGHT) return true;
    if (bird.y - HIT_RADIUS <= 0) return true;
    for (const p of pipes) {
      const inX = bird.x + HIT_RADIUS > p.x && bird.x - HIT_RADIUS < p.x + PIPE_WIDTH;
      if (!inX) continue;
      const aboveGap = bird.y - HIT_RADIUS < p.topHeight;
      const belowGap = bird.y + HIT_RADIUS > p.topHeight + p.gap;
      if (aboveGap || belowGap) return true;
    }
    return false;
  }

  function update(dt, now) {
    // עננים תמיד זזים
    for (const cloud of clouds) {
      cloud.x -= cloud.speed;
      if (cloud.x < -cloud.size * 2) {
        cloud.x = W + cloud.size;
        cloud.y = 40 + Math.random() * 200;
      }
    }

    if (state !== STATE.PLAYING) return;

    const cfg = DIFFICULTIES[currentDifficulty];
    // הכבידה דוחפת את היעד למטה, והמהירות בפועל מתקרבת ליעד בהדרגה (החלקה)
    bird.targetVelocity = Math.min(bird.targetVelocity + cfg.gravity, cfg.maxFall);
    bird.velocity += (bird.targetVelocity - bird.velocity) * 0.18;
    bird.y += bird.velocity;
    // סיבוב מוחלק עוד יותר — לא קופץ עם המהירות
    const targetRot = Math.max(-0.4, Math.min(1.0, bird.velocity * 0.08));
    bird.rotation += (targetRot - bird.rotation) * 0.2;

    if (now - lastSpawn > cfg.spawnInterval) {
      spawnPipe();
      lastSpawn = now;
    }

    for (const p of pipes) {
      p.x -= cfg.pipeSpeed;
      if (!p.passed && p.x + PIPE_WIDTH < bird.x) {
        p.passed = true;
        score++;
        scoreLabel.textContent = score;
        Sounds.playScore();
      }
    }
    pipes = pipes.filter(p => p.x + PIPE_WIDTH > -10);

    groundOffset = (groundOffset + cfg.pipeSpeed) % 24;

    if (checkCollision()) {
      gameOver();
    }
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#70c5ce');
    grad.addColorStop(1, '#aee1e7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const c of clouds) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.size, 0, Math.PI * 2);
      ctx.arc(c.x + c.size * 0.7, c.y + 5, c.size * 0.8, 0, Math.PI * 2);
      ctx.arc(c.x - c.size * 0.7, c.y + 5, c.size * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPipes() {
    for (const p of pipes) {
      // צינור עליון
      drawPipe(p.x, 0, PIPE_WIDTH, p.topHeight, true);
      // צינור תחתון
      const bottomY = p.topHeight + p.gap;
      drawPipe(p.x, bottomY, PIPE_WIDTH, H - GROUND_HEIGHT - bottomY, false);
    }
  }

  function drawPipe(x, y, w, h, isTop) {
    ctx.fillStyle = '#5cb85c';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#3d8b3d';
    ctx.fillRect(x, y, 4, h);
    ctx.fillRect(x + w - 4, y, 4, h);
    // שפה
    ctx.fillStyle = '#5cb85c';
    const lipH = 24;
    const lipX = x - 4;
    const lipY = isTop ? y + h - lipH : y;
    ctx.fillRect(lipX, lipY, w + 8, lipH);
    ctx.fillStyle = '#3d8b3d';
    ctx.fillRect(lipX, lipY, 4, lipH);
    ctx.fillRect(lipX + w + 4, lipY, 4, lipH);
    ctx.strokeStyle = '#2d6b2d';
    ctx.lineWidth = 2;
    ctx.strokeRect(lipX, lipY, w + 8, lipH);
  }

  function drawGround() {
    const gy = H - GROUND_HEIGHT;
    ctx.fillStyle = '#ded895';
    ctx.fillRect(0, gy, W, GROUND_HEIGHT);
    ctx.fillStyle = '#c9b563';
    ctx.fillRect(0, gy, W, 8);
    // פסים נעים
    ctx.fillStyle = '#b8a04f';
    for (let x = -groundOffset; x < W; x += 24) {
      ctx.fillRect(x, gy + 8, 12, 6);
    }
  }

  function drawBird() {
    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(bird.rotation);

    // גוף
    ctx.fillStyle = '#ffd83d';
    ctx.beginPath();
    ctx.arc(0, 0, BIRD_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c89615';
    ctx.lineWidth = 2;
    ctx.stroke();

    // כנף
    ctx.fillStyle = '#f0c020';
    ctx.beginPath();
    ctx.ellipse(-3, 4, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // עין
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(7, -5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(8, -5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // מקור
    ctx.fillStyle = '#ff8c00';
    ctx.beginPath();
    ctx.moveTo(BIRD_RADIUS - 2, -2);
    ctx.lineTo(BIRD_RADIUS + 8, 0);
    ctx.lineTo(BIRD_RADIUS - 2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawOverlay(text, subtext) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText(text, W / 2, H / 2 - 20);
    if (subtext) {
      ctx.font = '20px sans-serif';
      ctx.fillText(subtext, W / 2, H / 2 + 20);
    }
  }

  function drawScoreOnCanvas() {
    if (state !== STATE.PLAYING) return;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.textAlign = 'center';
    ctx.font = 'bold 48px sans-serif';
    ctx.strokeText(String(score), W / 2, 80);
    ctx.fillText(String(score), W / 2, 80);
  }

  function render() {
    drawBackground();
    drawPipes();
    drawGround();
    drawBird();
    drawScoreOnCanvas();

    if (state === STATE.MENU) {
      drawOverlay('Flappy Bird', 'לחצו Space או על המסך כדי להתחיל');
    } else if (state === STATE.GAME_OVER) {
      const high = Storage.getUserHighScore(currentUser);
      const isNewHigh = score > 0 && score >= high;
      drawOverlay(
        'המשחק נגמר',
        isNewHigh && score === high ? `שיא חדש! ${score}` : `ניקוד: ${score}  |  שיא: ${high}`
      );
      ctx.fillStyle = '#fff';
      ctx.font = '16px sans-serif';
      ctx.fillText('לחצו "שחק שוב" או רווח כדי להתחיל מחדש', W / 2, H / 2 + 70);
    }
  }

  function loop(now) {
    const dt = lastFrame ? now - lastFrame : 16;
    lastFrame = now;
    update(dt, now);
    render();
    frameId = requestAnimationFrame(loop);
  }

  function renderLeaderboard() {
    const board = Storage.getLeaderboard();
    leaderboardBody.innerHTML = '';
    if (board.length === 0) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td colspan="4" class="empty">אין עדיין תוצאות</td>';
      leaderboardBody.appendChild(tr);
      return;
    }
    board.forEach((entry, idx) => {
      const tr = document.createElement('tr');
      if (entry.username === currentUser) tr.classList.add('me');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td>${escapeHtml(entry.username)}</td>
        <td>${entry.score}</td>
        <td>${escapeHtml(entry.difficulty)}</td>
      `;
      leaderboardBody.appendChild(tr);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function handleInput(e) {
    if (e.type === 'keydown') {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        flap();
      }
    } else {
      flap();
    }
  }

  function setupInput() {
    document.addEventListener('keydown', handleInput);
    canvas.addEventListener('mousedown', handleInput);
    canvas.addEventListener('touchstart', e => {
      e.preventDefault();
      flap();
    }, { passive: false });

    document.getElementById('restartBtn').addEventListener('click', () => {
      if (state === STATE.GAME_OVER || state === STATE.MENU) {
        startGame();
      } else {
        // מצב משחק — איפוס
        state = STATE.MENU;
        resetGame();
      }
    });

    difficultySelect.addEventListener('change', () => {
      currentDifficulty = difficultySelect.value;
      if (state === STATE.PLAYING) {
        // נוח יותר לאפס אם משנים באמצע
        state = STATE.MENU;
        resetGame();
      }
    });

    logoutBtn.addEventListener('click', () => {
      Auth.logout();
      window.location.href = 'index.html';
    });

    soundToggleBtn.addEventListener('click', () => {
      const on = Sounds.toggle();
      soundToggleBtn.textContent = on ? '🔊 קול' : '🔇 שקט';
    });
  }

  function init() {
    initClouds();
    resetGame();
    highScoreLabel.textContent = Storage.getUserHighScore(currentUser);
    currentDifficulty = difficultySelect.value;
    renderLeaderboard();
    setupInput();
    frameId = requestAnimationFrame(loop);
  }

  init();
})();
