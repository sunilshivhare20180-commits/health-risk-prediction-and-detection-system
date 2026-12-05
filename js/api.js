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
        const error = new Error('Cannot reach the Flask report service. Start the Flask backend and open the app at http://127.0.0.1:5000/; opening index.html directly will not start the scanner.');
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
        ? 'The connected Flask server appears to be out of date and cannot estimate missing inputs. Restart Flask with the current project files, or provide every model input.'
        : this.config.lastBackendIssue
          ? `Flask could not estimate the missing values (${this.config.lastBackendIssue}).`
          : 'The Flask model is required to estimate missing values.';
      const nextStep = backendIsOutdated
        ? ''
        : ' Start Flask or reconnect it, or provide all fields to use the local demonstration rules.';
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
    const conditionName = HealthConditions[conditionId]?.title || 'Health';
    const scoreBand = pred.riskScore >= 65 ? 'higher' : pred.riskScore >= 30 ? 'middle' : 'lower';
    const topFactor = pred.factors[0]?.name || 'the entered readings';
    const outputSource = pred.primaryModel ? `${conditionName} demo model` : 'Local demonstration rules';
    const factorTitle = pred.primaryModel ? 'Model’s highest-ranked input' : 'Most points from demo rules';
    const factorExplanation = pred.primaryModel
      ? `The model ranked **${topFactor}** as more important overall. This ranking comes from training examples; it does not explain this individual result or prove a cause.`
      : `**${topFactor}** received the most points under the app’s hand-written demo rules. These points are not medical measurements or proof of a cause.`;
    const narrative = `The ${outputSource} returned a **${scoreBand} score band (${pred.riskScore} out of 100)**. These bands are internal to this educational app; the score is not a validated estimate of your personal chance of disease. ${factorExplanation}`;
    const nextStep = 'Use the result as a learning aid. If you have concerns about your health or readings, discuss the actual measurements with a qualified clinician.';

    const keyTakeaways = [
      {
        title: factorTitle,
        text: pred.primaryModel
          ? `The model ranked ${topFactor} as more important overall, based on training examples. This does not explain the individual result or prove a cause.`
          : `${topFactor} received the most points under the app’s hand-written demo rules. These points are not medical measurements or proof of a cause.`
      },
      {
        title: 'Suggested next step',
        text: nextStep
      },
      {
        title: 'Top class probability',
        text: pred.primaryModel
          ? `The displayed ${pred.confidence}% is uncalibrated and does not measure diagnostic certainty.`
          : 'Local demonstration rules do not calculate a model class probability.'
      }
    ];

    return {
      narrative,
      keyTakeaways: keyTakeaways,
      disclaimer: 'This educational project uses synthetic demonstration data and is not a validated screening tool or medical diagnosis.'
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
