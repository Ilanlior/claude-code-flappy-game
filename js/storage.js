const KEYS = {
  USERS: 'flappy_users',
  SESSION: 'flappy_session',
  LEADERBOARD: 'flappy_leaderboard'
};

const MAX_LEADERBOARD = 10;

const Storage = {
  getUsers() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.USERS)) || {};
    } catch {
      return {};
    }
  },

  saveUser(username, passwordHash) {
    const users = Storage.getUsers();
    users[username] = {
      passwordHash,
      createdAt: new Date().toISOString()
    };
    localStorage.setItem(KEYS.USERS, JSON.stringify(users));
  },

  userExists(username) {
    return Object.prototype.hasOwnProperty.call(Storage.getUsers(), username);
  },

  getCurrentUser() {
    return localStorage.getItem(KEYS.SESSION);
  },

  setCurrentUser(username) {
    localStorage.setItem(KEYS.SESSION, username);
  },

  clearCurrentUser() {
    localStorage.removeItem(KEYS.SESSION);
  },

  getLeaderboard() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.LEADERBOARD)) || [];
    } catch {
      return [];
    }
  },

  addScore(username, score, difficulty) {
    const board = Storage.getLeaderboard();
    board.push({
      username,
      score,
      difficulty,
      date: new Date().toISOString()
    });
    board.sort((a, b) => b.score - a.score);
    const trimmed = board.slice(0, MAX_LEADERBOARD);
    localStorage.setItem(KEYS.LEADERBOARD, JSON.stringify(trimmed));
    return trimmed;
  },

  getUserHighScore(username) {
    const board = Storage.getLeaderboard();
    const userScores = board.filter(e => e.username === username);
    if (userScores.length === 0) return 0;
    return Math.max(...userScores.map(e => e.score));
  }
};
