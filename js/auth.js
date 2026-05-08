// Demo only — SHA-256 ללא salt ו-localStorage לא מתאים לפרודקשן.

async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

const Auth = {
  async register(username, password) {
    username = username.trim();
    if (username.length < 3) {
      throw new Error('שם משתמש חייב להכיל לפחות 3 תווים');
    }
    if (password.length < 4) {
      throw new Error('סיסמה חייבת להכיל לפחות 4 תווים');
    }
    if (Storage.userExists(username)) {
      throw new Error('שם המשתמש כבר תפוס');
    }
    const hash = await hashPassword(password);
    Storage.saveUser(username, hash);
    Storage.setCurrentUser(username);
    return username;
  },

  async login(username, password) {
    username = username.trim();
    const users = Storage.getUsers();
    const user = users[username];
    if (!user) {
      throw new Error('שם משתמש או סיסמה שגויים');
    }
    const hash = await hashPassword(password);
    if (hash !== user.passwordHash) {
      throw new Error('שם משתמש או סיסמה שגויים');
    }
    Storage.setCurrentUser(username);
    return username;
  },

  logout() {
    Storage.clearCurrentUser();
  },

  requireAuth() {
    const user = Storage.getCurrentUser();
    if (!user) {
      window.location.href = 'index.html';
      return null;
    }
    return user;
  },

  redirectIfAuthenticated() {
    if (Storage.getCurrentUser()) {
      window.location.href = 'game.html';
    }
  }
};
