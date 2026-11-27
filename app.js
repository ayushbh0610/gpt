const welcome = document.getElementById('welcome');
const messages = document.getElementById('messages');
const form = document.getElementById('composer-form');
const input = document.getElementById('message-input');
const sendButton = document.getElementById('send-button');
const scrollArea = document.getElementById('chat-scroll');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const dialog = document.getElementById('about-dialog');
const hasLocalNotes = Array.isArray(window.FOOTBALL_NOTES) && window.FOOTBALL_NOTES.length > 0;
const stopWords = new Set(['a','about','after','all','also','an','and','are','as','at','be','been','before','but','by','can','did','do','does','for','from','had','has','have','he','her','his','how','i','in','into','is','it','its','me','more','of','on','or','our','the','their','them','there','this','to','was','we','were','what','when','where','which','who','why','with','won','you','your']);

function setStatus(ready) {
  statusDot.classList.toggle('ready', ready);
  statusText.textContent = ready ? 'Local notes ready' : 'Reconnecting';
}

async function checkHealth() {
  if (hasLocalNotes) {
    setStatus(true);
    return;
  }
  try {
    const response = await fetch('/api/health');
    const payload = await response.json();
    setStatus(Boolean(payload.ok));
  } catch {
    setStatus(false);
  }
}

function localAnswer(question) {
  const tokenize = (value) => (value.toLowerCase().match(/[a-z]+|\d{2,4}/g) || []);
  const queryTerms = tokenize(question).filter((term) => !stopWords.has(term));
  if (!queryTerms.length) {
    return { answer: 'Try a question with a football topic, competition, team, or year.', section: 'Try another question' };
  }
  const lowerQuestion = question.toLowerCase();
  const scored = (window.FOOTBALL_NOTES || []).map((note) => {
    const words = tokenize(note.text);
    const counts = new Map();
    words.forEach((word) => counts.set(word, (counts.get(word) || 0) + 1));
    let score = queryTerms.reduce((sum, term) => sum + Math.min(counts.get(term) || 0, 3) * (/^\d+$/.test(term) ? 1.7 : 1), 0);
    if (note.text.toLowerCase().includes(lowerQuestion)) score += 4;
    return { note, score };
  }).filter((result) => result.score > 0).sort((a, b) => b.score - a.score);

  if (!scored.length) {
    return {
      answer: "I couldn't find a close match in these notes. Try asking about the World Cup, FIFA, football rules, European competitions, women's football, or tactics.",
      section: 'No close match',
    };
  }
  const best = scored[0];
  const related = scored.slice(1).find((result) => result.note.text !== best.note.text && result.score >= Math.max(2, best.score * 0.58));
  return {
    answer: best.note.text + (related ? `\n\nRelated note: ${related.note.text}` : ''),
    section: best.note.section,
  };
}

function updateSendButton() {
  const ready = input.value.trim().length > 0;
  sendButton.disabled = !ready;
  sendButton.classList.toggle('ready', ready);
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
}

function scrollToBottom() {
  scrollArea.scrollTop = scrollArea.scrollHeight;
}

function makeMessage({ role, text, section }) {
  const row = document.createElement('div');
  row.className = `message ${role}`;

  if (role === 'assistant') {
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = '✦';
    row.appendChild(avatar);
  }

  const content = document.createElement('div');
  content.className = 'message-content';
  const name = document.createElement('div');
  name.className = 'message-name';
  name.textContent = role === 'assistant' ? 'Pitchside' : 'You';
  content.appendChild(name);

  const body = document.createElement('div');
  body.className = role === 'assistant' ? 'assistant-answer' : 'user-bubble';
  body.textContent = text;
  content.appendChild(body);

  if (role === 'assistant' && section) {
    const source = document.createElement('div');
    source.className = 'source-chip';
    source.textContent = `Football history notes · ${section}`;
    content.appendChild(source);
  }

  row.appendChild(content);
  if (role === 'user') {
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar user-avatar';
    avatar.textContent = 'A';
    row.appendChild(avatar);
  }
  return row;
}

function showTyping() {
  const row = document.createElement('div');
  row.className = 'message assistant';
  row.id = 'typing-row';
  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = '✦';
  const copy = document.createElement('div');
  copy.className = 'typing-row';
  copy.innerHTML = 'Looking through the notes <span class="typing-dots"><i></i><i></i><i></i></span>';
  row.append(avatar, copy);
  messages.appendChild(row);
  scrollToBottom();
}

async function ask(question) {
  const clean = question.trim();
  if (!clean) return;
  welcome.hidden = true;
  messages.appendChild(makeMessage({ role: 'user', text: clean }));
  input.value = '';
  updateSendButton();
  showTyping();
  scrollToBottom();

  try {
    let payload;
    let responseOk = true;
    if (hasLocalNotes) {
      await new Promise((resolve) => setTimeout(resolve, 380));
      payload = localAnswer(clean);
    } else {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: clean }),
      });
      responseOk = response.ok;
      payload = await response.json();
    }
    document.getElementById('typing-row')?.remove();
    if (!responseOk) throw new Error(payload.error || 'Something went wrong.');
    messages.appendChild(makeMessage({ role: 'assistant', text: payload.answer, section: payload.section }));
    setStatus(true);
  } catch (error) {
    document.getElementById('typing-row')?.remove();
    messages.appendChild(makeMessage({ role: 'assistant', text: `I couldn't reach the local notes. ${error.message}`, section: 'Connection issue' }));
    setStatus(false);
  }
  scrollToBottom();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  ask(input.value);
});

input.addEventListener('input', updateSendButton);
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    ask(input.value);
  }
});

document.querySelectorAll('.suggestion-card').forEach((card) => {
  card.addEventListener('click', () => ask(card.dataset.prompt || ''));
});

function newChat() {
  messages.replaceChildren();
  welcome.hidden = false;
  input.value = '';
  updateSendButton();
  input.focus();
  scrollArea.scrollTop = 0;
}

document.getElementById('new-chat').addEventListener('click', (event) => { event.preventDefault(); newChat(); });
document.getElementById('new-chat-button').addEventListener('click', newChat);
document.getElementById('home-nav').addEventListener('click', newChat);
document.getElementById('about-button').addEventListener('click', () => dialog.showModal());
document.getElementById('dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
document.getElementById('menu-button').addEventListener('click', () => document.getElementById('sidebar').classList.toggle('open'));
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    newChat();
  }
});

checkHealth();
updateSendButton();
