// Відсіює паролі, які вгадуються з першої спроби.
const ROWS = ['01234567890', '09876543210', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1qaz2wsx3edc', 'йцукенгшщзхї', 'фівапролджє', 'ячсмитьбю'];
const COMMON = ['password', 'passw0rd', 'пароль', 'iloveyou', 'admin', 'welcome'];
function weakPassword(password, username = '', email = '') {
  const p = String(password).toLowerCase();
  for (const part of [String(username).toLowerCase(), String(email).toLowerCase().split('@')[0]]) {
    if (part.length >= 3 && p.includes(part)) return 'Пароль не повинен містити логін або пошту';
  }
  // Прибираємо прості ряди, повтори та популярні слова: має лишитися хоча б 4 символи
  let rest = p.replace(/(.)\1{3,}/g, '');
  for (const w of COMMON) rest = rest.split(w).join('');
  for (const row of ROWS) for (let len = row.length; len >= 4; len--) for (let i = 0; i + len <= row.length; i++) rest = rest.split(row.slice(i, i + len)).join('');
  return rest.length < 4 ? 'Занадто простий пароль: не використовуй ряди на кшталт 12345 чи qwerty' : '';
}
module.exports = { weakPassword };
