'use strict';

/* ===== Minimal Markdown renderer ===== */
function renderMarkdown(text) {
  let html = text
    // Code blocks
    .replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) =>
      `<pre><code class="lang-${lang}">${escHtml(code.trim())}</code></pre>`)
    // Inline code
    .replace(/`([^`]+)`/g, (_, c) => `<code>${escHtml(c)}</code>`)
    // Bold
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    // Italic
    .replace(/_(.+?)_/g, '<em>$1</em>')
    // H1-H3
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm,  '<h2>$1</h2>')
    .replace(/^# (.+)$/gm,   '<h1>$1</h1>')
    // Unordered list
    .replace(/^\s*[-*] (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>')
    // Links
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    // Line breaks → <br> (skip if inside a block element)
    .replace(/\n{2,}/g, '</p><p>')
    .replace(/\n/g, '<br>');

  return `<p>${html}</p>`;
}

function escHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ===== State ===== */
const conversationHistory = []; // [{role, content}]

/* ===== DOM references ===== */
const messagesEl  = document.getElementById('messages');
const inputForm   = document.getElementById('input-form');
const userInput   = document.getElementById('user-input');
const sendBtn     = document.getElementById('send-btn');
const docList     = document.getElementById('doc-list');
const docCount    = document.getElementById('doc-count');
const dropZone    = document.getElementById('drop-zone');
const fileInput   = document.getElementById('file-input');
const uploadStatus = document.getElementById('upload-status');
const clearChatBtn = document.getElementById('clear-chat');

/* ===== Document list ===== */
async function loadDocuments() {
  try {
    const res = await fetch('/api/documents');
    const docs = await res.json();
    renderDocList(docs);
  } catch { /* silent */ }
}

function renderDocList(docs) {
  docCount.textContent = docs.length;
  docList.innerHTML = '';
  for (const doc of docs) {
    const li = document.createElement('li');
    li.className = 'doc-item';
    li.innerHTML = `
      <span class="doc-name" title="${escHtml(doc.name)}">${escHtml(doc.name)}</span>
      <span class="doc-chunks">${doc.chunks} chunks</span>
      <button class="del-btn" title="삭제" data-name="${escHtml(doc.name)}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M18 6L6 18M6 6l12 12"/>
        </svg>
      </button>`;
    docList.appendChild(li);
  }
}

docList.addEventListener('click', async (e) => {
  const btn = e.target.closest('.del-btn');
  if (!btn) return;
  const name = btn.dataset.name;
  await fetch(`/api/documents/${encodeURIComponent(name)}`, { method: 'DELETE' });
  loadDocuments();
});

/* ===== File upload ===== */
function showUploadStatus(msg, type) {
  uploadStatus.textContent = msg;
  uploadStatus.className = `upload-status ${type}`;
  uploadStatus.classList.remove('hidden');
  setTimeout(() => uploadStatus.classList.add('hidden'), 4000);
}

async function uploadFile(file) {
  const label = document.getElementById('drop-label');
  label.textContent = `업로드 중… ${file.name}`;

  const form = new FormData();
  form.append('file', file);

  try {
    const res = await fetch('/api/documents/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '업로드 실패');
    showUploadStatus(data.message, 'success');
    loadDocuments();
  } catch (err) {
    showUploadStatus(err.message, 'error');
  } finally {
    label.textContent = 'PDF / TXT 파일을 끌어다 놓거나 클릭';
    fileInput.value = '';
  }
}

fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) uploadFile(fileInput.files[0]);
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) uploadFile(file);
});

/* ===== Chat ===== */
function removeWelcome() {
  const w = messagesEl.querySelector('.welcome');
  if (w) w.remove();
}

function appendMessage(role, content) {
  const div = document.createElement('div');
  div.className = `message ${role}`;

  const initial = role === 'user' ? 'You' : 'AI';
  div.innerHTML = `
    <div class="avatar">${initial}</div>
    <div class="bubble">${role === 'user' ? escHtml(content) : content}</div>`;

  messagesEl.appendChild(div);
  scrollToBottom();
  return div.querySelector('.bubble');
}

function appendTypingIndicator() {
  const div = document.createElement('div');
  div.className = 'message ai';
  div.id = 'typing-indicator';
  div.innerHTML = `
    <div class="avatar">AI</div>
    <div class="bubble">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    </div>`;
  messagesEl.appendChild(div);
  scrollToBottom();
}

function removeTypingIndicator() {
  const el = document.getElementById('typing-indicator');
  if (el) el.remove();
}

function scrollToBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function sendMessage(text) {
  removeWelcome();
  appendMessage('user', text);

  sendBtn.disabled = true;
  appendTypingIndicator();

  let accumulatedText = '';
  let aiBubble = null;

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        history: conversationHistory.slice(-10),
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || 'Server error');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop(); // Keep incomplete line

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const raw = line.slice(6).trim();
        if (!raw) continue;

        let payload;
        try { payload = JSON.parse(raw); } catch { continue; }

        if (payload.type === 'token') {
          if (!aiBubble) {
            removeTypingIndicator();
            aiBubble = appendMessage('ai', '');
          }
          accumulatedText += payload.text;
          aiBubble.innerHTML = renderMarkdown(accumulatedText);
          scrollToBottom();
        } else if (payload.type === 'sources' && payload.sources.length) {
          const srcDiv = document.createElement('div');
          srcDiv.className = 'sources';
          srcDiv.innerHTML = '참조: ' + payload.sources
            .map(s => `<span class="source-tag">${escHtml(s)}</span>`)
            .join('');
          aiBubble?.appendChild(srcDiv);
          scrollToBottom();
        } else if (payload.type === 'error') {
          throw new Error(payload.error);
        }
      }
    }
  } catch (err) {
    removeTypingIndicator();
    if (!aiBubble) aiBubble = appendMessage('ai', '');
    aiBubble.innerHTML = `<span style="color:#ef4444">오류: ${escHtml(err.message)}</span>`;
  } finally {
    sendBtn.disabled = false;
    userInput.focus();
  }

  // Update conversation history
  conversationHistory.push({ role: 'user', content: text });
  if (accumulatedText) {
    conversationHistory.push({ role: 'assistant', content: accumulatedText });
  }
}

/* ===== Form submit ===== */
inputForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = userInput.value.trim();
  if (!text || sendBtn.disabled) return;
  userInput.value = '';
  autoResize();
  sendMessage(text);
});

userInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    inputForm.dispatchEvent(new Event('submit'));
  }
});

/* Auto-resize textarea */
function autoResize() {
  userInput.style.height = 'auto';
  userInput.style.height = Math.min(userInput.scrollHeight, 140) + 'px';
}
userInput.addEventListener('input', autoResize);

/* ===== Clear chat ===== */
clearChatBtn.addEventListener('click', () => {
  conversationHistory.length = 0;
  messagesEl.innerHTML = `
    <div class="welcome">
      <h2>안녕하세요!</h2>
      <p>문서를 업로드하고 질문해 보세요.<br/>문서 없이도 일반 질문에 답할 수 있습니다.</p>
    </div>`;
});

/* ===== Init ===== */
loadDocuments();
userInput.focus();
