(function () {
  var $ = function (selector) { return document.querySelector(selector); };
  var panel = $('#space-chat-panel');
  var toggle = $('#space-chat-toggle');
  var messagesEl = $('#space-chat-messages');
  var form = $('#space-chat-form');
  var input = $('#space-chat-input');
  var sendButton = $('#space-chat-send');
  var welcome = $('.space-chat-welcome');
  var history = [];
  var busy = false;
  var endpoint = 'https://absolute-zero-space-chat.absolutezerospace.workers.dev';

  function scrollToLatest() { messagesEl.scrollTop = messagesEl.scrollHeight; }
  function scrollMessageToTop(row) {
    requestAnimationFrame(function () {
      var containerTop = messagesEl.getBoundingClientRect().top;
      var messageTop = row.getBoundingClientRect().top;
      messagesEl.scrollTo({ top: Math.max(0, messagesEl.scrollTop + messageTop - containerTop - 8), behavior: 'smooth' });
    });
  }
  function makeAvatar() {
    var avatar = document.createElement('span');
    avatar.className = 'space-chat-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    var logo = document.createElement('img');
    logo.src = 'assets/dark-chat-logo.png';
    logo.alt = '';
    avatar.appendChild(logo);
    return avatar;
  }
  function setOpen(open) {
    panel.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', String(!open));
    toggle.setAttribute('aria-expanded', String(open));
    if (open) setTimeout(function () { input.focus(); }, 120);
  }
  function appendMessage(role, text, isError, pinToTop) {
    var row = document.createElement('div');
    row.className = 'space-chat-msg ' + role + (isError ? ' error' : '');
    if (role !== 'user') row.appendChild(makeAvatar());
    var bubble = document.createElement('div');
    bubble.className = 'space-chat-bubble';
    bubble.textContent = text;
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    if (pinToTop) scrollMessageToTop(row);
    else scrollToLatest();
    return row;
  }
  function setBusy(value) {
    busy = value;
    sendButton.disabled = value;
    input.disabled = value;
  }
  function addThinking() {
    var row = document.createElement('div');
    row.className = 'space-chat-msg assistant';
    row.setAttribute('aria-label', 'Space AI is thinking');
    var avatar = makeAvatar();
    var bubble = document.createElement('div');
    bubble.className = 'space-chat-bubble';
    bubble.innerHTML = '<span class="space-chat-thinking" aria-hidden="true"><i></i><i></i><i></i></span>';
    row.appendChild(avatar);
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    scrollToLatest();
    return row;
  }
  async function sendQuestion(raw) {
    var question = raw.trim();
    if (!question || busy) return;
    if (question.length > 1200) question = question.slice(0, 1200);
    input.value = '';
    input.style.height = '40px';
    welcome.hidden = true;
    appendMessage('user', question);
    history.push({ role: 'user', content: question });
    if (history.length > 8) history = history.slice(-8);
    setBusy(true);
    var thinking = addThinking();
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 35000);
    try {
      var response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history }),
        signal: controller.signal
      });
      var data = await response.json().catch(function () { return {}; });
      if (!response.ok) throw new Error(data.error || 'The space AI could not answer just now. Please try again.');
      var answer = typeof data.reply === 'string' ? data.reply : '';
      if (!answer.trim()) throw new Error('The AI backend returned an empty answer. Please try again.');
      thinking.remove();
      history.push({ role: 'assistant', content: answer });
      if (history.length > 8) history = history.slice(-8);
      appendMessage('assistant', answer, false, true);
    } catch (error) {
      thinking.remove();
      if (history.length && history[history.length - 1].role === 'user') history.pop();
      var message = error && error.name === 'AbortError'
        ? 'That answer took too long. Try a shorter question.'
        : (error && error.message) || 'Could not reach the space AI. Check the backend URL and try again.';
      appendMessage('assistant', message, true, true);
    } finally {
      clearTimeout(timeout);
      setBusy(false);
      input.focus();
    }
  }

  toggle.addEventListener('click', function () { setOpen(!panel.classList.contains('open')); });
  $('#space-chat-close').addEventListener('click', function () { setOpen(false); });
  $('#space-chat-clear').addEventListener('click', function () {
    history = [];
    messagesEl.querySelectorAll('.space-chat-msg').forEach(function (message) { message.remove(); });
    welcome.hidden = false;
    scrollToLatest();
  });
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    sendQuestion(input.value);
  });
  input.addEventListener('input', function () {
    input.style.height = '40px';
    input.style.height = Math.min(input.scrollHeight, 116) + 'px';
  });
  input.addEventListener('keydown', function (event) {
    event.stopPropagation();
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendQuestion(input.value);
    }
  });
  messagesEl.addEventListener('click', function (event) {
    var suggestion = event.target.closest('.space-chat-suggestion');
    if (suggestion) sendQuestion(suggestion.textContent);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && panel.classList.contains('open')) setOpen(false);
  });
})();
