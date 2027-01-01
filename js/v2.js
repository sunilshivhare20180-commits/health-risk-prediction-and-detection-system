/**
 * HealthPulse AI 2.0 Frontend Controller
 * Manages Dashboard, 8 AI Health Specialists, Streaming AI Doctor Chat,
 * Voice Assistant (STT + TTS), local medical report analysis,
 * Conversation History, and User Profile/Settings.
 */

const HealthPulseV2 = {
  specialists: [],
  aiStatus: null,
  activeSpecialistId: 'general_physician',
  activeConversationId: null,
  activeMessages: [],
  lastUserMessage: '',
  isSending: false,
  profile: null,
  recognition: null,
  isListening: false,
  voiceRecognition: null,
  voiceIsListening: false,
  lastSpokenText: '',

  init() {
    this.bindEvents();
    this.populateVoices();
    if ('speechSynthesis' in window && window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = () => this.populateVoices();
    }
    this.loadSpecialists();
    this.loadDashboard();
    this.injectMlExplainButton();
  },

  escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  getLocalConversations() {
    try {
      const value = JSON.parse(localStorage.getItem('healthpulse_conversations') || '[]');
      return Array.isArray(value) ? value : [];
    } catch (_) {
      return [];
    }
  },

  saveLocalConversations(conversations) {
    localStorage.setItem('healthpulse_conversations', JSON.stringify(
      conversations.slice(0, 100)
    ));
  },

  getLocalReports() {
    try {
      const value = JSON.parse(localStorage.getItem('healthpulse_reports') || '[]');
      return Array.isArray(value) ? value : [];
    } catch (_) {
      return [];
    }
  },

  saveLocalReports(reports) {
    localStorage.setItem('healthpulse_reports', JSON.stringify(reports.slice(0, 30)));
  },

  ensureLocalConversation() {
    if (!this.activeConversationId) {
      this.activeConversationId = `CONV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    }
    const conversations = this.getLocalConversations();
    let conversation = conversations.find(c => c.conversation_id === this.activeConversationId);
    if (!conversation) {
      conversation = {
        conversation_id: this.activeConversationId,
        specialist_id: this.activeSpecialistId,
        title: 'AI consultation',
        urgency: 'routine',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        messages: [],
      };
      conversations.unshift(conversation);
    }
    conversation.specialist_id = this.activeSpecialistId;
    conversation.updated_at = new Date().toISOString();
    conversation.messages = this.activeMessages;
    conversation.message_count = this.activeMessages.length;
    this.saveLocalConversations(conversations);
    return conversation;
  },

  renderMarkdownSafe(raw) {
    let html = this.escapeHtml(raw);
    html = html.replace(/^###\s+(.*)$/gm, '<h3>$1</h3>');
    html = html.replace(/^####\s+(.*)$/gm, '<h4>$1</h4>');
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/^\-\s+(.*)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>\n?)+/g, m => `<ul>${m}</ul>`);
    html = html.replace(/^\d+\.\s+(.*)$/gm, '<li>$1</li>');
    html = html.replace(/\n{2,}/g, '<br><br>');
    html = html.replace(/\n/g, '<br>');
    return html;
  },

  async apiJson(path, options = {}) {
    const res = await fetch(path, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (HTTP ${res.status})`);
    }
    return data;
  },

  switchToTab(tab) {
    if (window.App && typeof window.App.switchTab === 'function') {
      window.App.switchTab(tab);
    }
    if (tab === 'dashboard') this.loadDashboard();
    if (tab === 'specialists') this.loadSpecialists();
    if (tab === 'ai-doctor') this.loadChatSidebarConversations();
    if (tab === 'reports') this.loadReports();
    if (tab === 'conversations') this.loadAllConversationsPage();
    if (tab === 'profile') this.loadProfile();
  },

  bindEvents() {
    // Re-fetch tab data when main nav buttons are clicked
    document.addEventListener('click', (e) => {
      const navBtn = e.target.closest('[data-tab], [data-jump-tab]');
      if (!navBtn) return;
      const tab = navBtn.getAttribute('data-tab') || navBtn.getAttribute('data-jump-tab');
      if (tab === 'dashboard') this.loadDashboard();
      if (tab === 'specialists') this.loadSpecialists();
      if (tab === 'ai-doctor') this.loadChatSidebarConversations();
      if (tab === 'reports') this.loadReports();
      if (tab === 'conversations') this.loadAllConversationsPage();
      if (tab === 'profile') this.loadProfile();
    });

    // Chat composer
    const form = document.getElementById('v2-chat-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.sendChatMessage();
      });
    }
    const input = document.getElementById('v2-chat-input');
    if (input) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.sendChatMessage();
        }
      });
    }
    const specSelect = document.getElementById('v2-chat-specialist-select');
    if (specSelect) {
      specSelect.addEventListener('change', () => this.selectSpecialist(specSelect.value));
    }
    const newConvBtn = document.getElementById('v2-btn-new-conv');
    if (newConvBtn) newConvBtn.addEventListener('click', () => this.startNewConversation());
    const clearConvBtn = document.getElementById('v2-btn-clear-conv');
    if (clearConvBtn) clearConvBtn.addEventListener('click', () => this.clearCurrentSpecialistConversations());
    const regenBtn = document.getElementById('v2-btn-regen');
    if (regenBtn) regenBtn.addEventListener('click', () => this.regenerateLastReply());
    const micBtn = document.getElementById('v2-chat-mic-btn');
    if (micBtn) micBtn.addEventListener('click', () => this.toggleChatMic());

    // Voice studio
    const voiceOrb = document.getElementById('v2-voice-orb');
    if (voiceOrb) voiceOrb.addEventListener('click', () => this.toggleVoiceStudioMic());
    const voiceSend = document.getElementById('v2-voice-send-btn');
    if (voiceSend) voiceSend.addEventListener('click', () => this.sendVoicePrompt());
    const voicePlay = document.getElementById('v2-voice-play-btn');
    if (voicePlay) voicePlay.addEventListener('click', () => this.speakText(this.lastSpokenText));
    const voicePause = document.getElementById('v2-voice-pause-btn');
    if (voicePause) voicePause.addEventListener('click', () => this.togglePauseSpeech());
    const voiceStop = document.getElementById('v2-voice-stop-btn');
    if (voiceStop) voiceStop.addEventListener('click', () => this.stopSpeech());

    // Reports upload
    const reportForm = document.getElementById('v2-report-upload-form');
    if (reportForm) {
      reportForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.uploadReport();
      });
    }

    // Conversations history filter
    const histFilter = document.getElementById('v2-conv-history-filter');
    if (histFilter) histFilter.addEventListener('change', () => this.loadAllConversationsPage());
    const histClearAll = document.getElementById('v2-btn-clear-all-convs');
    if (histClearAll) histClearAll.addEventListener('click', () => this.clearAllConversations());

    // Profile & settings
    const profileForm = document.getElementById('v2-profile-form');
    if (profileForm) {
      profileForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveProfile();
      });
    }
    const clearBtn = document.getElementById('v2-clear-local-preferences');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        localStorage.removeItem('healthpulse_preferences');
        profileForm.reset();
        const statusEl = document.getElementById('v2-profile-status');
        if (statusEl) statusEl.textContent = 'Local preferences cleared.';
      });
    }
  },

  updateAiModeBadge(status) {
    this.aiStatus = status;
    document.querySelectorAll('.v2-ai-mode-pill').forEach((pill) => {
      const isLive = status && status.configured;
      pill.classList.toggle('live', Boolean(isLive));
      pill.innerHTML = `<span class="v2-ai-mode-dot"></span>${isLive
        ? `Live AI · ${this.escapeHtml(status.model)}`
        : 'Offline Demo Mode · Add AI_API_KEY for Live AI'}`;
    });
  },

  async loadSpecialists() {
    try {
      const data = await this.apiJson('/api/v2/specialists');
      this.specialists = data.specialists || [];
      this.updateAiModeBadge(data.aiStatus);
      this.renderSpecialistsGrid();
      this.populateSpecialistSelects();
      this.updateActiveSpecialistHeader();
    } catch (err) {
      console.warn('Could not load specialists:', err);
    }
  },

  populateSpecialistSelects() {
    const selects = [
      document.getElementById('v2-chat-specialist-select'),
      document.getElementById('v2-voice-specialist-select'),
    ];
    selects.forEach((sel) => {
      if (!sel) return;
      const current = sel.value || this.activeSpecialistId;
      sel.innerHTML = this.specialists.map(s =>
        `<option value="${this.escapeHtml(s.id)}">${this.escapeHtml(s.icon)} ${this.escapeHtml(s.shortName)}</option>`
      ).join('');
      if (this.specialists.some(s => s.id === current)) sel.value = current;
    });

    const histSel = document.getElementById('v2-conv-history-filter');
    if (histSel) {
      const current = histSel.value;
      histSel.innerHTML = `<option value="">All Specialists</option>` + this.specialists.map(s =>
        `<option value="${this.escapeHtml(s.id)}">${this.escapeHtml(s.icon)} ${this.escapeHtml(s.shortName)}</option>`
      ).join('');
      histSel.value = current;
    }
  },

  renderSpecialistsGrid() {
    const grid = document.getElementById('v2-specialists-grid');
    if (!grid) return;
    grid.innerHTML = this.specialists.map(s => `
      <article class="v2-spec-card" style="--spec-accent: ${this.escapeHtml(s.accent)}">
        <div class="v2-spec-top">
          <div class="v2-spec-icon" aria-hidden="true">${this.escapeHtml(s.icon)}</div>
          <span class="v2-spec-badge">${this.escapeHtml(s.badge)}</span>
        </div>
        <h3>${this.escapeHtml(s.name)}</h3>
        <p>${this.escapeHtml(s.description)}</p>
        <ul class="v2-spec-caps">
          ${(s.capabilities || []).map(c => `<li>${this.escapeHtml(c)}</li>`).join('')}
        </ul>
        <button type="button" class="v2-spec-cta" data-start-specialist="${this.escapeHtml(s.id)}">
          Start Consultation →
        </button>
      </article>
    `).join('');

    grid.querySelectorAll('[data-start-specialist]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const specId = btn.getAttribute('data-start-specialist');
        this.selectSpecialist(specId);
        this.switchToTab('ai-doctor');
      });
    });

    // Quick-launch strip on dashboard
    const dashGrid = document.getElementById('v2-dash-specialists');
    if (dashGrid) {
      dashGrid.innerHTML = this.specialists.slice(0, 4).map(s => `
        <button type="button" class="v2-activity-item" style="cursor:pointer;text-align:left;width:100%" data-dash-spec="${this.escapeHtml(s.id)}">
          <div>
            <strong>${this.escapeHtml(s.icon)} ${this.escapeHtml(s.shortName)}</strong>
            <small>${this.escapeHtml(s.badge)}</small>
          </div>
          <span style="color:var(--v2-teal);font-weight:700">→</span>
        </button>
      `).join('');
      dashGrid.querySelectorAll('[data-dash-spec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectSpecialist(btn.getAttribute('data-dash-spec'));
          this.switchToTab('ai-doctor');
        });
      });
    }
  },

  async loadDashboard() {
    try {
      const data = await this.apiJson('/api/v2/dashboard');
      this.updateAiModeBadge(data.aiStatus);
      const nameEl = document.getElementById('v2-dash-welcome');
      if (nameEl) nameEl.textContent = 'Welcome';
      const stats = data.stats || {};
      const conversations = this.getLocalConversations();
      const reports = this.getLocalReports();
      const assessments = window.HealthAPI?.getHistory?.() || [];
      const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = String(val ?? 0); };
      setText('v2-stat-specialists', stats.specialistCount ?? 8);
      setText('v2-stat-convs', conversations.length);
      setText('v2-stat-assessments', assessments.length);
      setText('v2-stat-reports', reports.length);

      const convList = document.getElementById('v2-dash-recent-convs');
      if (convList) {
        const convs = conversations;
        convList.innerHTML = convs.length
          ? convs.slice(0, 4).map(c => `
            <li class="v2-activity-item">
              <div>
                <strong>${this.escapeHtml(c.title)}</strong>
                <small>${this.escapeHtml(c.specialist_id.replace(/_/g, ' '))} · ${c.message_count || 0} msgs</small>
              </div>
              <button type="button" class="v2-link-btn" data-open-conv="${this.escapeHtml(c.conversation_id)}" data-open-spec="${this.escapeHtml(c.specialist_id)}">Open</button>
            </li>`).join('')
          : '<li class="v2-empty-inline">No AI conversations yet. Start one with AI Doctor.</li>';
        convList.querySelectorAll('[data-open-conv]').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.openConversation(btn.getAttribute('data-open-conv'), btn.getAttribute('data-open-spec'));
          });
        });
      }

      const assessList = document.getElementById('v2-dash-recent-assessments');
      if (assessList) {
        const items = assessments;
        assessList.innerHTML = items.length
          ? items.slice(0, 4).map(a => `
            <li class="v2-activity-item">
              <div>
                <strong>${this.escapeHtml(a.conditionTitle || a.condition_title || 'Health assessment')}</strong>
                <small>${this.escapeHtml(a.createdAt || a.created_at || '')} · ${this.escapeHtml(a.riskLevel || a.risk_level || '')}</small>
              </div>
              <span class="v2-urgency-badge ${Number(a.riskScore ?? a.risk_score) >= 65 ? 'urgent' : 'routine'}">${a.riskScore ?? a.risk_score}/100</span>
            </li>`).join('')
          : '<li class="v2-empty-inline">No ML risk assessments saved yet.</li>';
      }

      const reportList = document.getElementById('v2-dash-recent-reports');
      if (reportList) {
        const reps = reports;
        reportList.innerHTML = reps.length
          ? reps.slice(0, 4).map(r => `
            <li class="v2-activity-item">
              <div>
                <strong>${this.escapeHtml(r.filename)}</strong>
                <small>${Math.max(1, Math.round((r.file_size || 0) / 1024))} KB</small>
              </div>
              <button type="button" class="v2-link-btn" data-jump-tab="reports">View</button>
            </li>`).join('')
          : '<li class="v2-empty-inline">No medical reports uploaded yet.</li>';
      }
    } catch (err) {
      console.warn('Dashboard load failed:', err);
    }
  },

  selectSpecialist(specId) {
    if (!this.specialists.some(s => s.id === specId)) return;
    this.activeSpecialistId = specId;
    this.activeConversationId = null;
    this.activeMessages = [];
    this.lastUserMessage = '';
    const sel = document.getElementById('v2-chat-specialist-select');
    if (sel) sel.value = specId;
    this.updateActiveSpecialistHeader();
    this.renderChatMessages();
    this.loadChatSidebarConversations();
  },

  updateActiveSpecialistHeader() {
    const spec = this.specialists.find(s => s.id === this.activeSpecialistId);
    if (!spec) return;
    const icon = document.getElementById('v2-chat-spec-icon');
    const name = document.getElementById('v2-chat-spec-name');
    const badge = document.getElementById('v2-chat-spec-badge');
    const promptsBar = document.getElementById('v2-prompts-bar');
    if (icon) icon.textContent = spec.icon;
    if (name) name.textContent = spec.name;
    if (badge) badge.textContent = spec.badge;
    if (promptsBar) {
      promptsBar.innerHTML = (spec.suggestedPrompts || []).map(p =>
        `<button type="button" class="v2-prompt-chip" data-prompt="${this.escapeHtml(p)}">${this.escapeHtml(p)}</button>`
      ).join('');
      promptsBar.querySelectorAll('[data-prompt]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const inp = document.getElementById('v2-chat-input');
          if (inp) {
            inp.value = chip.getAttribute('data-prompt');
            inp.focus();
          }
        });
      });
    }
  },

  startNewConversation() {
    this.activeConversationId = null;
    this.activeMessages = [];
    this.lastUserMessage = '';
    this.hideSafetyBanner();
    this.renderChatMessages();
    const inp = document.getElementById('v2-chat-input');
    if (inp) inp.focus();
  },

  async loadChatSidebarConversations() {
    const list = document.getElementById('v2-chat-conv-list');
    if (!list) return;
    const convs = this.getLocalConversations().filter(
      c => c.specialist_id === this.activeSpecialistId
    );
    list.innerHTML = convs.length
      ? convs.map(c => `
        <li>
          <button type="button" class="v2-conv-item ${c.conversation_id === this.activeConversationId ? 'active' : ''}"
            data-cid="${this.escapeHtml(c.conversation_id)}">
            ${this.escapeHtml(c.title)}
            <small>${c.message_count || c.messages?.length || 0} messages · ${this.escapeHtml(c.urgency || 'routine')}</small>
          </button>
        </li>`).join('')
      : '<li class="v2-empty-inline">No local chats for this specialist.</li>';
    list.querySelectorAll('[data-cid]').forEach((btn) => {
      btn.addEventListener('click', () => this.openConversation(btn.getAttribute('data-cid'), this.activeSpecialistId));
    });
  },

  async openConversation(conversationId, specialistId) {
    if (specialistId && specialistId !== this.activeSpecialistId) {
      this.activeSpecialistId = specialistId;
      const sel = document.getElementById('v2-chat-specialist-select');
      if (sel) sel.value = specialistId;
      this.updateActiveSpecialistHeader();
    }
    const conversation = this.getLocalConversations().find(c => c.conversation_id === conversationId);
    if (!conversation) {
      alert('This local conversation is no longer available.');
      return;
    }
    this.activeConversationId = conversationId;
    this.activeMessages = conversation.messages || [];
    this.hideSafetyBanner();
    this.renderChatMessages();
    this.switchToTab('ai-doctor');
    this.loadChatSidebarConversations();
  },

  async clearCurrentSpecialistConversations() {
    if (!confirm('Clear all locally saved conversations for this specialist?')) return;
    const remaining = this.getLocalConversations().filter(
      c => c.specialist_id !== this.activeSpecialistId
    );
    this.saveLocalConversations(remaining);
    this.startNewConversation();
    this.loadChatSidebarConversations();
  },

  showSafetyBanner(text, urgency) {
    const banner = document.getElementById('v2-safety-banner');
    if (!banner) return;
    if (!text) {
      banner.hidden = true;
      return;
    }
    banner.textContent = `⚠️ ${text}`;
    banner.className = `v2-safety-banner ${urgency === 'urgent' ? 'urgent' : ''}`;
    banner.hidden = false;
  },

  hideSafetyBanner() {
    const banner = document.getElementById('v2-safety-banner');
    if (banner) banner.hidden = true;
  },

  renderChatMessages() {
    const container = document.getElementById('v2-chat-messages');
    if (!container) return;
    const spec = this.specialists.find(s => s.id === this.activeSpecialistId);
    if (!this.activeMessages.length) {
      container.innerHTML = `
        <div class="v2-msg assistant">
          <strong>${this.escapeHtml(spec ? `${spec.icon} ${spec.name}` : 'HealthPulse AI')}</strong><br>
          Hello! Describe your symptoms, questions, or health goals naturally. I will ask helpful follow-up questions before summarizing.<br><br>
          <em>Educational only — not a medical diagnosis. In an emergency, call 911 or your local emergency number.</em>
        </div>`;
      return;
    }

    container.innerHTML = this.activeMessages.map((m, idx) => {
      const time = m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
      if (m.role === 'user') {
        return `<div class="v2-msg user">${this.escapeHtml(m.content)}<div class="v2-msg-meta"><span>${time}</span></div></div>`;
      }
      const badge = m.urgency ? `<span class="v2-urgency-badge ${this.escapeHtml(m.urgency)}">${this.escapeHtml(m.urgency.replace('_', ' '))}</span>` : '';
      const modeLabel = m.mode === 'live_ai' ? 'Live AI' : (m.mode === 'safety_override' ? 'Safety Notice' : 'Offline Demo');
      return `
        <div class="v2-msg assistant" data-msg-idx="${idx}">
          ${this.renderMarkdownSafe(m.content)}
          <div class="v2-msg-meta">
            <span>${badge} ${modeLabel} ${time ? `· ${time}` : ''}</span>
            <span class="v2-msg-actions">
              <button type="button" class="v2-msg-action-btn" data-copy-idx="${idx}" title="Copy response">Copy</button>
              <button type="button" class="v2-msg-action-btn" data-speak-idx="${idx}" title="Read aloud">🔊 Listen</button>
              <button type="button" class="v2-msg-action-btn" data-stop-speak="1" title="Stop speaking">⏹</button>
            </span>
          </div>
        </div>`;
    }).join('');

    container.querySelectorAll('[data-copy-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = this.activeMessages[Number(btn.getAttribute('data-copy-idx'))];
        if (msg && navigator.clipboard) {
          navigator.clipboard.writeText(msg.content).then(() => {
            btn.textContent = 'Copied!';
            setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
          });
        }
      });
    });
    container.querySelectorAll('[data-speak-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = this.activeMessages[Number(btn.getAttribute('data-speak-idx'))];
        if (msg) this.speakText(msg.content);
      });
    });
    container.querySelectorAll('[data-stop-speak]').forEach((btn) => {
      btn.addEventListener('click', () => this.stopSpeech());
    });
    container.scrollTop = container.scrollHeight;
  },

  async sendChatMessage(overrideText = null) {
    if (this.isSending) return;
    const inp = document.getElementById('v2-chat-input');
    const message = (overrideText !== null ? overrideText : (inp?.value || '')).trim();
    if (!message) return;
    if (overrideText === null && inp) inp.value = '';

    this.isSending = true;
    this.lastUserMessage = message;
    this.activeMessages.push({ role: 'user', content: message, created_at: new Date().toISOString() });
    this.ensureLocalConversation();
    this.renderChatMessages();

    const container = document.getElementById('v2-chat-messages');
    const typingEl = document.createElement('div');
    typingEl.className = 'v2-msg assistant';
    typingEl.id = 'v2-typing-bubble';
    typingEl.innerHTML = `<div class="v2-typing-dots" aria-label="AI is typing"><span></span><span></span><span></span></div>`;
    if (container) {
      container.appendChild(typingEl);
      container.scrollTop = container.scrollHeight;
    }

    try {
      const response = await fetch('/api/v2/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          specialistId: this.activeSpecialistId,
          conversationId: this.activeConversationId,
          message,
        }),
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `AI request failed (HTTP ${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let assembled = '';
      let finalResult = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const evt of events) {
          if (!evt.startsWith('data: ')) continue;
          const payload = JSON.parse(evt.slice(6));
          if (payload.delta) {
            assembled += payload.delta;
            typingEl.innerHTML = this.renderMarkdownSafe(assembled);
            if (container) container.scrollTop = container.scrollHeight;
          }
          if (payload.done && payload.result) {
            finalResult = payload.result;
          }
        }
      }

      if (finalResult) {
        this.showSafetyBanner(finalResult.safetyBanner, finalResult.urgency);
        this.activeMessages.push({
          role: 'assistant',
          content: finalResult.reply,
          urgency: finalResult.urgency,
          mode: finalResult.mode,
          created_at: new Date().toISOString(),
        });
        this.lastSpokenText = finalResult.reply;
        const conversation = this.ensureLocalConversation();
        if (conversation.title === 'AI consultation' && message) {
          conversation.title = message.slice(0, 55) + (message.length > 55 ? '...' : '');
          const conversations = this.getLocalConversations();
          this.saveLocalConversations(conversations);
        }
      }
      this.renderChatMessages();
      this.loadChatSidebarConversations();
    } catch (err) {
      typingEl.remove();
      this.activeMessages.push({
        role: 'assistant',
        content: `Sorry, I could not complete that request: ${err.message}`,
        urgency: 'routine',
        mode: 'error',
        created_at: new Date().toISOString(),
      });
      this.ensureLocalConversation();
      this.renderChatMessages();
    } finally {
      this.isSending = false;
    }
  },

  regenerateLastReply() {
    if (!this.lastUserMessage || this.isSending) return;
    if (this.activeMessages.length && this.activeMessages[this.activeMessages.length - 1].role === 'assistant') {
      this.activeMessages.pop();
    }
    this.sendChatMessage(this.lastUserMessage);
  },

  // ---------------- VOICE ASSISTANT (STT + TTS) ----------------
  populateVoices() {
    if (!('speechSynthesis' in window)) return;
    const sel = document.getElementById('v2-voice-select');
    if (!sel) return;
    const voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en') || v.default);
    const current = sel.value;
    sel.innerHTML = voices.map(v =>
      `<option value="${this.escapeHtml(v.name)}">${this.escapeHtml(v.name)} (${this.escapeHtml(v.lang)})</option>`
    ).join('') || '<option value="">Default Browser Voice</option>';
    if (current) sel.value = current;
  },

  speakText(rawText) {
    if (!rawText || !('speechSynthesis' in window)) {
      alert('Text-to-speech is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const plain = rawText.replace(/[#*_`]/g, '').replace(/\n+/g, '. ');
    const utter = new SpeechSynthesisUtterance(plain);
    const sel = document.getElementById('v2-voice-select');
    if (sel && sel.value) {
      const match = window.speechSynthesis.getVoices().find(v => v.name === sel.value);
      if (match) utter.voice = match;
    }
    const orb = document.getElementById('v2-voice-orb');
    const stateEl = document.getElementById('v2-voice-state');
    utter.onstart = () => {
      if (orb) orb.classList.add('speaking');
      if (stateEl) stateEl.textContent = 'Speaking response…';
    };
    utter.onend = () => {
      if (orb) orb.classList.remove('speaking');
      if (stateEl) stateEl.textContent = 'Tap the microphone to speak again';
    };
    window.speechSynthesis.speak(utter);
  },

  togglePauseSpeech() {
    if (!('speechSynthesis' in window)) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    } else if (window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
    }
  },

  stopSpeech() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    const orb = document.getElementById('v2-voice-orb');
    const stateEl = document.getElementById('v2-voice-state');
    if (orb) orb.classList.remove('speaking');
    if (stateEl) stateEl.textContent = 'Speech stopped. Tap the microphone to talk.';
  },

  getSpeechRecognitionCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  },

  toggleChatMic() {
    const Ctor = this.getSpeechRecognitionCtor();
    const btn = document.getElementById('v2-chat-mic-btn');
    const inp = document.getElementById('v2-chat-input');
    if (!Ctor) {
      alert('Speech recognition is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    if (this.isListening && this.recognition) {
      this.recognition.stop();
      return;
    }
    this.recognition = new Ctor();
    this.recognition.lang = 'en-US';
    this.recognition.interimResults = true;
    this.recognition.onstart = () => {
      this.isListening = true;
      if (btn) btn.classList.add('recording');
    };
    this.recognition.onresult = (event) => {
      const transcript = Array.from(event.results).map(r => r[0].transcript).join(' ');
      if (inp) inp.value = transcript;
    };
    this.recognition.onerror = (event) => {
      alert(`Microphone error: ${event.error || 'permission denied'}`);
    };
    this.recognition.onend = () => {
      this.isListening = false;
      if (btn) btn.classList.remove('recording');
    };
    this.recognition.start();
  },

  toggleVoiceStudioMic() {
    const Ctor = this.getSpeechRecognitionCtor();
    const orb = document.getElementById('v2-voice-orb');
    const stateEl = document.getElementById('v2-voice-state');
    const transcriptEl = document.getElementById('v2-voice-transcript');
    if (!Ctor) {
      if (stateEl) stateEl.textContent = 'Voice input is not supported in this browser. Type your message below.';
      return;
    }
    if (this.voiceIsListening && this.voiceRecognition) {
      this.voiceRecognition.stop();
      return;
    }
    this.stopSpeech();
    this.voiceRecognition = new Ctor();
    this.voiceRecognition.lang = 'en-US';
    this.voiceRecognition.interimResults = true;
    this.voiceRecognition.onstart = () => {
      this.voiceIsListening = true;
      if (orb) orb.classList.add('listening');
      if (stateEl) stateEl.textContent = 'Listening… speak naturally, then tap again or click Send.';
    };
    this.voiceRecognition.onresult = (event) => {
      const text = Array.from(event.results).map(r => r[0].transcript).join(' ');
      if (transcriptEl) transcriptEl.value = text;
    };
    this.voiceRecognition.onerror = (event) => {
      if (stateEl) stateEl.textContent = `Microphone error: ${event.error || 'Please allow microphone access.'}`;
    };
    this.voiceRecognition.onend = () => {
      this.voiceIsListening = false;
      if (orb) orb.classList.remove('listening');
      if (stateEl && transcriptEl?.value.trim()) {
        stateEl.textContent = 'Review or edit your text below, then press Send & Speak Reply.';
      }
    };
    this.voiceRecognition.start();
  },

  async sendVoicePrompt() {
    const transcriptEl = document.getElementById('v2-voice-transcript');
    const specSel = document.getElementById('v2-voice-specialist-select');
    const replyBox = document.getElementById('v2-voice-reply');
    const stateEl = document.getElementById('v2-voice-state');
    const message = (transcriptEl?.value || '').trim();
    if (!message) {
      if (stateEl) stateEl.textContent = 'Speak or type a message first.';
      return;
    }
    const specId = specSel?.value || 'general_physician';
    if (stateEl) stateEl.textContent = 'Thinking…';
    try {
      const res = await this.apiJson('/api/v2/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ specialistId: specId, message }),
      });
      this.lastSpokenText = res.reply;
      if (replyBox) {
        replyBox.hidden = false;
        replyBox.innerHTML = `<div style="margin-bottom:8px"><span class="v2-urgency-badge ${this.escapeHtml(res.urgency)}">${this.escapeHtml(res.urgency)}</span></div>${this.renderMarkdownSafe(res.reply)}`;
      }
      this.speakText(res.reply);
    } catch (err) {
      if (stateEl) stateEl.textContent = err.message;
    }
  },

  // ---------------- MEDICAL REPORTS VAULT ----------------
  async loadReports() {
    const grid = document.getElementById('v2-reports-list');
    if (!grid) return;
    const reports = this.getLocalReports();
    grid.innerHTML = reports.length
      ? reports.map(r => `
        <article class="v2-card">
          <div class="v2-card-header">
            <h3>📄 ${this.escapeHtml(r.filename)}</h3>
            <span class="v2-spec-badge">${Math.max(1, Math.round((r.file_size || 0) / 1024))} KB</span>
          </div>
          <p style="font-size:0.84rem;color:var(--v2-muted);margin:0 0 12px">${this.escapeHtml(r.summary || 'Stored locally in this browser for this session.')}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm btn-primary" data-explain-report="${this.escapeHtml(r.report_id)}">Explain with AI</button>
            <button type="button" class="btn btn-sm btn-secondary" data-delete-report="${this.escapeHtml(r.report_id)}">Delete</button>
          </div>
        </article>`).join('')
      : '<p class="v2-empty-inline">No local medical reports uploaded yet.</p>';
    grid.querySelectorAll('[data-explain-report]').forEach((btn) => {
      btn.addEventListener('click', () => this.explainReport(btn.getAttribute('data-explain-report')));
    });
    grid.querySelectorAll('[data-delete-report]').forEach((btn) => {
      btn.addEventListener('click', () => this.deleteReport(btn.getAttribute('data-delete-report')));
    });
  },

  async uploadReport() {
    const fileInput = document.getElementById('v2-report-file-input');
    const statusEl = document.getElementById('v2-report-upload-status');
    const file = fileInput?.files?.[0];
    if (!file) {
      if (statusEl) statusEl.textContent = 'Select a PDF, JPG, or PNG file first.';
      return;
    }
    const fd = new FormData();
    fd.append('file', file);
    if (statusEl) statusEl.textContent = 'Validating and processing locally…';
    try {
      const data = await this.apiJson('/api/v2/reports', { method: 'POST', body: fd });
      const reports = this.getLocalReports();
      reports.unshift({
        ...(data.report || {}),
        extracted_text: data.report?.extracted_text || '',
      });
      this.saveLocalReports(reports);
      if (statusEl) statusEl.textContent = 'Report processed. Metadata and extracted text are stored locally in this browser.';
      if (fileInput) fileInput.value = '';
      this.loadReports();
    } catch (err) {
      if (statusEl) statusEl.textContent = err.message;
    }
  },

  async explainReport(reportId) {
    const report = this.getLocalReports().find(r => r.report_id === reportId);
    const box = document.getElementById('v2-report-explanation-box');
    if (box) {
      box.hidden = false;
      box.innerHTML = 'Analyzing report with AI Medical Report Explainer…';
    }
    try {
      const res = await this.apiJson(`/api/v2/reports/${encodeURIComponent(reportId)}/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: report?.extracted_text || '',
          filename: report?.filename || 'report.pdf',
        }),
      });
      if (box) box.innerHTML = `<h3>AI Report Explanation: ${this.escapeHtml(res.filename)}</h3>${this.renderMarkdownSafe(res.reply)}`;
    } catch (err) {
      if (box) box.textContent = err.message;
    }
  },

  async deleteReport(reportId) {
    if (!confirm('Delete this local medical report record?')) return;
    const remaining = this.getLocalReports().filter(r => r.report_id !== reportId);
    this.saveLocalReports(remaining);
    this.loadReports();
  },

  // ---------------- CONVERSATION HISTORY PAGE ----------------
  async loadAllConversationsPage() {
    const list = document.getElementById('v2-conv-history-list');
    const filter = document.getElementById('v2-conv-history-filter')?.value || '';
    if (!list) return;
    let convs = this.getLocalConversations();
    if (filter) convs = convs.filter(c => c.specialist_id === filter);
    list.innerHTML = convs.length
      ? convs.map(c => `
        <li class="v2-activity-item">
          <div>
            <strong>${this.escapeHtml(c.title)}</strong>
            <small>${this.escapeHtml(c.specialist_id.replace(/_/g, ' '))} · ${c.message_count || c.messages?.length || 0} messages · <span class="v2-urgency-badge ${this.escapeHtml(c.urgency || 'routine')}">${this.escapeHtml(c.urgency || 'routine')}</span></small>
          </div>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-sm btn-primary" data-resume-conv="${this.escapeHtml(c.conversation_id)}" data-resume-spec="${this.escapeHtml(c.specialist_id)}">Resume</button>
            <button type="button" class="btn btn-sm btn-secondary" data-del-conv="${this.escapeHtml(c.conversation_id)}">Delete</button>
          </div>
        </li>`).join('')
      : '<li class="v2-empty-inline">No local conversations found.</li>';
    list.querySelectorAll('[data-resume-conv]').forEach((btn) => {
      btn.addEventListener('click', () => this.openConversation(btn.getAttribute('data-resume-conv'), btn.getAttribute('data-resume-spec')));
    });
    list.querySelectorAll('[data-del-conv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const conversationId = btn.getAttribute('data-del-conv');
        this.saveLocalConversations(
          this.getLocalConversations().filter(c => c.conversation_id !== conversationId)
        );
        this.loadAllConversationsPage();
      });
    });
  },

  async clearAllConversations() {
    if (!confirm('Delete ALL locally saved AI conversations?')) return;
    this.saveLocalConversations([]);
    this.startNewConversation();
    this.loadAllConversationsPage();
  },

  // ---------------- PROFILE & SETTINGS ----------------
  async loadProfile() {
    let p = {};
    try {
      p = JSON.parse(localStorage.getItem('healthpulse_preferences') || '{}');
    } catch (_) {}
    this.profile = p;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    setVal('v2-prof-age', p.age_group);
    setVal('v2-prof-sex', p.sex);
    setVal('v2-prof-allergies', p.allergies);
    setVal('v2-prof-diet', p.dietary_preference);
    const saveChk = document.getElementById('v2-prof-save-convs');
    if (saveChk) saveChk.checked = Boolean(p.save_conversations);
  },

  async saveProfile() {
    const statusEl = document.getElementById('v2-profile-status');
    const preferences = {
      age_group: document.getElementById('v2-prof-age')?.value || '',
      sex: document.getElementById('v2-prof-sex')?.value || '',
      allergies: document.getElementById('v2-prof-allergies')?.value || '',
      dietary_preference: document.getElementById('v2-prof-diet')?.value || '',
      save_conversations: Boolean(document.getElementById('v2-prof-save-convs')?.checked),
    };
    localStorage.setItem('healthpulse_preferences', JSON.stringify(preferences));
    this.profile = preferences;
    if (statusEl) statusEl.textContent = 'Preferences saved locally.';
  },

  // ---------------- ML RESULT -> AI DOCTOR BRIDGE ----------------
  injectMlExplainButton() {
    const resultsCard = document.querySelector('.results-next-step-card');
    if (!resultsCard || document.getElementById('v2-btn-ask-ai-ml')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'v2-btn-ask-ai-ml';
    btn.className = 'btn btn-primary';
    btn.textContent = 'Ask AI Doctor to Explain';
    btn.addEventListener('click', () => {
      const pred = window.App?.currentPrediction;
      if (!pred) return;
      const top = (pred.factors || []).slice(0, 3).map(f => f.name).join(', ');
      const prompt = `My ML screening demo gave a score of ${pred.riskScore}/100 (${pred.riskLevel}) for ${pred.title}. Top weighted inputs: ${top || 'general inputs'}. Please explain what this means in simple terms without diagnosing.`;
      this.selectSpecialist('general_physician');
      this.switchToTab('ai-doctor');
      this.sendChatMessage(prompt);
    });
    resultsCard.appendChild(btn);
  },
};

document.addEventListener('DOMContentLoaded', () => {
  HealthPulseV2.init();
});
window.HealthPulseV2 = HealthPulseV2;
