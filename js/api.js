/**
 * Multi-Condition API Service & AI Explanation Engine
 * Connects frontend to Flask endpoints, or runs the local rule-based demo.
 */

const HealthAPI = {
  config: {
    useBackend: true, // Default to true now that Flask backend is built
    baseUrl: (() => {
      const { protocol, origin } = window.location;
      return protocol !== 'file:' ? `${origin}/api` : 'http://127.0.0.1:5000/api';
    })(),
    requestTimeoutMs: 8000,
    lastBackendIssue: '',
    lastHistoryIssue: '',
    lastHistoryReadIssue: '',
    lastServerHistoryIssue: '',
    serverHistoryAvailable: null
  },

  setBackendMode(enabled) {
    this.config.useBackend = Boolean(enabled);
    return this.config.useBackend;
  },

  async request(path, options, timeoutMs = this.config.requestTimeoutMs) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      return await fetch(`${this.config.baseUrl}${path}`, {
        ...options,
        signal: controller.signal
      });
    } finally {
      window.clearTimeout(timeoutId);
    }
  },

  async getGeminiStatus() {
    const response = await this.request('/gemini/status', {});
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || `Gemini status request failed (HTTP ${response.status}).`);
    }
    return result;
  },

  async setGeminiKey(key) {
    const response = await this.request('/gemini/key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || `Gemini key update failed (HTTP ${response.status}).`);
    }
    return result;
  },

  async extractReport(file, conditionId) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('condition', conditionId);
    let response;
    try {
      response = await this.request('/extract_report', {
        method: 'POST',
        body: formData
      }, 55000);
    } catch (cause) {
      if (cause.name === 'AbortError') {
        throw new Error('Report scanning timed out. Try a smaller or clearer file.');
      }
      if (cause instanceof TypeError) {
        const error = new Error('The file reader is not connected. If you are running the app on your computer, start it and open http://127.0.0.1:5000/; opening the HTML file directly cannot scan files.');
        error.code = 'BACKEND_UNAVAILABLE';
        throw error;
      }
      throw cause;
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || `Report extraction failed (HTTP ${response.status}).`);
    }
    return result;
  },

  async verifyResponse(responseText, question) {
    this.config.lastBackendIssue = '';
    try {
      const response = await this.request('/verify-response', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ response: responseText, question: question || undefined })
      });
      if (response.status === 401) {
        const err = new Error('Authentication required. Please log in to verify responses.');
        err.code = 'AUTH_REQUIRED';
        throw err;
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || `Verification failed (HTTP ${response.status}).`);
      }
      this.config.lastBackendIssue = '';
      return result;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Verification timed out. Please try again.');
      }
      if (err.code !== 'AUTH_REQUIRED') {
        this.config.lastBackendIssue = err.message || 'Verification service unavailable.';
      }
      throw err;
    }
  },

  /**
   * Run prediction for any selected condition
   * @param {string} conditionId - 'heart' | 'diabetes' | 'hypertension' | 'stroke' | 'kidney' | 'liver'
   * @param {Object} input - Patient clinical readings
   */
  async predictRisk(conditionId, input) {
    this.config.lastBackendIssue = '';
    const condition = HealthConditions[conditionId];
    const hasMissingInputs = condition?.fields.some(field => (
      input[field.id] === undefined || input[field.id] === null || input[field.id] === ''
    )) || false;
    if (this.config.useBackend) {
      try {
        const response = await this.request('/predict', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ condition: conditionId, data: input })
        });
        if (response.ok) {
          const result = await response.json();
          this.saveToHistory(conditionId, input, result);
          return result;
        }
        const body = await response.json().catch(() => ({}));
        this.config.lastBackendIssue = body.error || `Prediction service returned HTTP ${response.status}.`;
        console.warn(`${this.config.lastBackendIssue} Backend prediction is unavailable.`);
      } catch (err) {
        this.config.lastBackendIssue = err.name === 'AbortError'
          ? 'Prediction service timed out.'
          : 'Prediction service could not be reached.';
        console.warn(`${this.config.lastBackendIssue} Backend prediction is unavailable.`, err);
      }
    }

    if (hasMissingInputs) {
      const backendIsOutdated = /missing required value for/i.test(this.config.lastBackendIssue);
      const backendMessage = backendIsOutdated
        ? 'The website service needs an update before it can fill in missing details. Please enter the remaining answers you know, or contact the website owner.'
        : this.config.lastBackendIssue
          ? 'The website could not fill in the answers you left blank. Please enter the remaining details you know, or try again later.'
          : 'The example system is needed to fill in missing answers.';
      const nextStep = backendIsOutdated
        ? ''
        : ' Enter all the requested details to continue with the simple demo score.';
      throw new Error(`${backendMessage}${nextStep}`);
    }

    const result = HealthRules.evaluateCondition(conditionId, input);
    this.saveToHistory(conditionId, input, result);
    return result;
  },

  /**
   * Generate Conversational AI Plain-Language Clinical Explanation
   */
  async generateAIExplanation(conditionId, input, prediction) {
    if (this.config.useBackend && !this.config.lastBackendIssue) {
      try {
        const response = await this.request('/explain', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ condition: conditionId, input: input, prediction: prediction })
        });
        if (response.ok) {
          return await response.json();
        }
        console.warn(`Explanation API returned ${response.status}; using local explanation.`);
      } catch (err) {
        console.warn('Explanation API unavailable; using local explanation:', err);
      }
    }

    return this._generateLocalExplanation(conditionId, input, prediction);
  },

  _generateLocalExplanation(conditionId, input, pred) {
    const scoreBand = pred.riskScore >= 65 ? 'higher' : pred.riskScore >= 30 ? 'middle' : 'lower';
    const factorTitle = 'What the demo gave the most points to';
    const factorExplanation = 'The demo assigns points to some answers. These points do not explain your health or prove a cause.';
    const narrative = `Your demo score is in the **${scoreBand} range (${pred.riskScore} out of 100)**. It shows only how this website's example system scored made-up data; it is not your chance of having an illness. ${factorExplanation}`;
    const nextStep = 'Use this page to learn how the demo works. If you have health concerns or questions about your actual readings, talk with a healthcare professional.';

    const keyTakeaways = [
      {
        title: factorTitle,
        text: factorExplanation
      },
      {
        title: 'Suggested next step',
        text: nextStep
      },
      {
        title: 'About the percentage',
        text: pred.primaryModel
          ? `The ${pred.confidence}% shown is an output from the example system. It is not medical certainty or your chance of having an illness.`
          : 'The simple demo scoring does not calculate a percentage chance of illness.'
      }
    ];

    return {
      narrative,
      keyTakeaways: keyTakeaways,
      disclaimer: 'This learning demo uses made-up example data. It cannot diagnose an illness or replace professional medical advice.'
    };
  },

  saveToHistory(conditionId, input, result) {
    try {
      const existing = JSON.parse(localStorage.getItem('pbl_health_history') || '[]');
      if (!Array.isArray(existing)) {
        throw new TypeError('Saved history is not a valid list.');
      }
      const conditionMeta = HealthConditions[conditionId] || {};
      const createdAt = new Date();
      const entry = {
        id: `REC-${createdAt.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
        serverRecordId: result.serverHistoryStored === true ? result.recordId || null : null,
        assessedAt: createdAt.toISOString(),
        date: createdAt.toLocaleString(),
        conditionId: conditionId,
        conditionTitle: conditionMeta.title || conditionId,
        icon: conditionMeta.icon || '🩺',
        score: result.riskScore,
        level: result.riskLevel,
        badgeClass: result.badgeClass,
        summary: result.factors.slice(0, 2).map(f => `${f.name}: ${f.value}`).join(' | '),
        input: input
      };
      existing.unshift(entry);
      localStorage.setItem('pbl_health_history', JSON.stringify(existing.slice(0, 20)));
      this.config.lastHistoryIssue = '';
      return true;
    } catch (e) {
      this.config.lastHistoryIssue = `The assessment is ready, but its history could not be saved in this browser. ${e.message || 'Check browser storage settings.'}`;
      console.error(this.config.lastHistoryIssue, e);
      return false;
    }
  },

  getHistory() {
    try {
      const history = JSON.parse(localStorage.getItem('pbl_health_history') || '[]');
      if (!Array.isArray(history)) {
        this.config.lastHistoryReadIssue = 'Saved assessment history is not in the expected format. Existing browser data was left unchanged.';
        return [];
      }
      this.config.lastHistoryReadIssue = '';
      return history.filter(item => item && typeof item === 'object');
    } catch (e) {
      this.config.lastHistoryReadIssue = `Assessment history could not be read from browser storage. ${e.message || 'Check browser storage settings.'}`;
      console.warn(this.config.lastHistoryReadIssue, e);
      return [];
    }
  },

  replaceHistory(history) {
    try {
      localStorage.setItem('pbl_health_history', JSON.stringify(history));
      this.config.lastHistoryIssue = '';
    } catch (e) {
      this.config.lastHistoryIssue = `Assessment history could not be updated in browser storage. ${e.message || 'Check browser storage settings.'}`;
      console.error(this.config.lastHistoryIssue, e);
      throw e;
    }
  },

  async deleteHistoryRecord(localRecordId) {
    const history = this.getHistory();
    const record = history.find(item => item.id === localRecordId);
    if (!record) return false;

    if (record.serverRecordId && this.config.serverHistoryAvailable !== false) {
      try {
        const response = await this.request(`/history/${encodeURIComponent(record.serverRecordId)}`, {
          method: 'DELETE'
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.error || `Server history delete failed (HTTP ${response.status}).`);
        }
        this.config.lastServerHistoryIssue = '';
      } catch (e) {
        this.config.lastServerHistoryIssue = `The browser entry was kept because its Flask database record could not be deleted. ${e.message || 'Check that the Flask server is running.'}`;
        throw e;
      }
    }

    this.replaceHistory(history.filter(item => item.id !== localRecordId));
    return true;
  },

  async clearHistory() {
    const result = { localCleared: false, serverCleared: false };
    try {
      localStorage.removeItem('pbl_health_history');
      this.config.lastHistoryIssue = '';
      result.localCleared = true;
    } catch (e) {
      this.config.lastHistoryIssue = `Assessment history could not be cleared from browser storage. ${e.message || 'Check browser storage settings.'}`;
      console.error(this.config.lastHistoryIssue, e);
    }

    if (this.config.serverHistoryAvailable === false) {
      this.config.lastServerHistoryIssue = '';
    } else {
      try {
        const response = await this.request('/history', { method: 'DELETE' });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(body.error || `Server history clear failed (HTTP ${response.status}).`);
        }
        this.config.lastServerHistoryIssue = '';
        result.serverCleared = true;
      } catch (e) {
        this.config.lastServerHistoryIssue = `The Flask SQLite history could not be cleared. ${e.message || 'Check that the Flask server is running.'}`;
      }
    }
    return result;
  }
};
window.HealthAPI = HealthAPI;
