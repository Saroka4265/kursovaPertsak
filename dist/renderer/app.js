"use strict";
// Код вікна. Тут тільки інтерфейс, усе інше робить main.ts через window.api
const byId = (id) => document.getElementById(id);
const logBox = byId('log');
const logDrawer = byId('log-drawer');
function log(text) {
    const time = new Date().toLocaleTimeString('uk-UA');
    const line = document.createElement('div');
    line.textContent = `[${time}] ${text}`;
    logBox.appendChild(line);
    logBox.scrollTop = logBox.scrollHeight;
}
// Годинник
const clock = byId('clock');
function updateClock() {
    clock.textContent = new Date().toLocaleTimeString('uk-UA');
}
updateClock();
setInterval(updateClock, 1000);
// Тема, запам'ятовуємо в localStorage
document.documentElement.dataset.theme = localStorage.getItem('theme') ?? 'light';
byId('theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
});
byId('btn-log').addEventListener('click', () => (logDrawer.hidden = !logDrawer.hidden));
byId('btn-log-close').addEventListener('click', () => (logDrawer.hidden = true));
byId('btn-ping').addEventListener('click', async () => {
    const v = await window.api.ping();
    log(`Зв'язок працює: Electron ${v.electron}, Node ${v.node}, Chrome ${v.chrome}`);
    logDrawer.hidden = false;
});
// Підключення до Teams
const btnTeams = byId('btn-teams');
const btnTeamsCdp = byId('btn-teams-cdp');
async function connectTeams(mode) {
    logDrawer.hidden = false;
    // поки людина входить в акаунт, кнопки вимкнені
    btnTeams.disabled = btnTeamsCdp.disabled = true;
    try {
        await window.api.connectTeams(mode);
    }
    finally {
        btnTeams.disabled = btnTeamsCdp.disabled = false;
    }
}
btnTeams.addEventListener('click', () => connectTeams('profile'));
btnTeamsCdp.addEventListener('click', () => connectTeams('cdp'));
// Список команд
const teamsList = byId('teams-list');
const teamsEmpty = byId('teams-empty');
// Обрані команди (зірочка). Зберігаємо в localStorage як JSON-масив назв,
// тому вони не зникають після перезапуску програми
function loadFavorites() {
    try {
        return new Set(JSON.parse(localStorage.getItem('favorites') ?? '[]'));
    }
    catch {
        return new Set(); // якщо там щось зіпсоване, починаємо з порожнього
    }
}
const favorites = loadFavorites();
let shownTeams = []; // останній список, щоб перемалювати його після кліку на зірочку
function toggleFavorite(name) {
    if (favorites.has(name))
        favorites.delete(name);
    else
        favorites.add(name);
    localStorage.setItem('favorites', JSON.stringify([...favorites]));
    log(favorites.has(name) ? `Додано в обране: ${name}` : `Прибрано з обраного: ${name}`);
    showTeams(shownTeams);
}
function showTeams(names) {
    shownTeams = names;
    teamsList.replaceChildren();
    teamsList.hidden = names.length === 0;
    teamsEmpty.hidden = names.length > 0;
    if (names.length === 0)
        teamsEmpty.textContent = 'Команд не знайдено (подробиці в журналі)';
    // спочатку обрані, потім усі інші (порядок усередині зберігається як у Teams)
    const ordered = [...names.filter(n => favorites.has(n)), ...names.filter(n => !favorites.has(n))];
    const selected = localStorage.getItem('team');
    for (const name of ordered) {
        const btn = document.createElement('button');
        btn.textContent = name;
        btn.classList.toggle('selected', name === selected);
        btn.classList.toggle('checked', uploadTeams.has(name));
        btn.addEventListener('click', () => {
            // під час розсилки клік ставить або знімає галочку
            if (teamsList.classList.contains('picking')) {
                if (uploadTeams.has(name))
                    uploadTeams.delete(name);
                else
                    uploadTeams.add(name);
                btn.classList.toggle('checked', uploadTeams.has(name));
                uploadCount.textContent = `Обрано класів: ${uploadTeams.size}`;
                return;
            }
            teamsList.querySelectorAll('button').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            localStorage.setItem('team', name);
            log(`Обрано команду: ${name}`);
        });
        // Зірочка. Це span, а не button, щоб на неї не діяли стилі і код кнопок команд
        const isFav = favorites.has(name);
        const star = document.createElement('span');
        star.className = isFav ? 'fav on' : 'fav';
        star.textContent = isFav ? '★' : '☆';
        star.title = isFav ? 'Прибрати з обраного' : 'Додати в обране';
        star.setAttribute('role', 'button');
        star.tabIndex = 0; // щоб можна було натиснути і з клавіатури
        star.addEventListener('click', () => toggleFavorite(name));
        star.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                toggleFavorite(name);
            }
        });
        const item = document.createElement('li');
        item.append(btn, star);
        teamsList.appendChild(item);
    }
    filterTeams();
}
// Пошук по назві
const teamsSearch = byId('teams-search');
function filterTeams() {
    const query = teamsSearch.value.trim().toLowerCase();
    teamsList.querySelectorAll('li').forEach(item => {
        item.hidden = !(item.textContent ?? '').toLowerCase().includes(query);
    });
}
teamsSearch.addEventListener('input', filterTeams);
window.api.onTeams(showTeams);
byId('btn-teams-refresh').addEventListener('click', () => window.api.refreshTeams());
// Розсилка файлу: тут тільки вибір класів і файлу
const uploadTeams = new Set();
const uploadBar = byId('upload-bar');
const uploadCount = byId('upload-count');
const uploadFiles = byId('upload-files');
const btnUploadSend = byId('btn-upload-send');
function setUploadMode(on) {
    uploadBar.hidden = !on;
    teamsList.classList.toggle('picking', on);
    if (!on) {
        uploadTeams.clear();
        teamsList.querySelectorAll('button').forEach(b => b.classList.remove('checked'));
        clearFiles();
    }
    uploadCount.textContent = `Обрано класів: ${uploadTeams.size}`;
}
function showFiles(names) {
    uploadFiles.textContent = names.length ? `${names.length} файл(ів): ${names.join(', ')}` : 'файли не обрано';
    // повний список видно, якщо навести мишку
    uploadFiles.title = names.join('\n');
}
async function clearFiles() {
    await window.api.clearFiles();
    showFiles([]);
}
byId('btn-upload-mode').addEventListener('click', () => setUploadMode(!teamsList.classList.contains('picking')));
byId('btn-upload-cancel').addEventListener('click', () => setUploadMode(false));
byId('btn-pick-file').addEventListener('click', async () => showFiles(await window.api.pickFiles()));
byId('btn-clear-files').addEventListener('click', clearFiles);
btnUploadSend.addEventListener('click', async () => {
    logDrawer.hidden = false;
    btnUploadSend.disabled = true;
    try {
        await window.api.uploadToTeams([...uploadTeams]);
    }
    finally {
        btnUploadSend.disabled = false;
    }
});
byId('btn-exit').addEventListener('click', () => window.close());
// Чат з ШІ
const chatMessages = byId('chat-messages');
const chatInput = byId('chat-input');
const chatSend = byId('chat-send');
// ШІ щоразу отримує всю історію, інакше він не пам'ятає розмову
const chatHistory = [];
function addMessage(text, kind) {
    const msg = document.createElement('div');
    msg.className = kind === 'ai' ? 'msg' : `msg ${kind}`;
    msg.textContent = text;
    chatMessages.appendChild(msg);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return msg;
}
async function sendChat(text) {
    addMessage(text, 'me');
    chatHistory.push({ role: 'user', text });
    chatSend.disabled = true;
    const pending = addMessage('...', 'ai');
    try {
        const answer = await window.api.askAi(chatHistory);
        if (answer.text) {
            pending.textContent = answer.text;
            chatHistory.push({ role: 'model', text: answer.text });
        }
        else {
            pending.className = 'msg error';
            pending.textContent = answer.error ?? 'невідома помилка';
            // прибираємо питання з історії, щоб можна було спитати ще раз
            chatHistory.pop();
        }
    }
    finally {
        chatSend.disabled = false;
        chatInput.focus();
    }
}
byId('chat-form').addEventListener('submit', event => {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text || chatSend.disabled)
        return;
    chatInput.value = '';
    sendChat(text);
});
window.api.onLog(log);
log('Програму запущено');
