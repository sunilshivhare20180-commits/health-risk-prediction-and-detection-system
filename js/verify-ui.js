/**
 * Phase 7 — Verification Dashboard UI.
 * Wires #verify-form to POST /api/verify-response and renders a clear,
 * non-technical report: summary counts, expandable claim cards with evidence
 * and citations, and the corrected response. Handles loading/empty/error/401.
 */
(function () {
  const STATUS_LABEL = {
    SUPPORTED: 'Supported',
    CONTRADICTED: 'Contradicted',
    UNSUPPORTED: 'Unsupported',
    UNVERIFIABLE: 'Unverifiable'
  };

  const STATUS_BADGE_CLASS = {
    SUPPORTED: 'supported',
    CONTRADICTED: 'contradicted',
    UNSUPPORTED: 'unsupported',
    UNVERIFIABLE: 'unverifiable'
  };

  function el(id) { return document.getElementById(id); }

  function setStatus(message, kind) {
    const box = el('verify-status');
    if (!box) return;
    box.hidden = false;
    box.className = 'verify-status' + (kind ? ' ' + kind : '');
    box.textContent = message || '';
  }

  function clearStatus() {
    const box = el('verify-status');
    if (box) { box.hidden = true; box.textContent = ''; box.className = 'verify-status'; }
  }

  function setProgress(percent, text) {
    const bar = el('verify-progress');
    const fill = el('verify-progress-fill');
    const label = el('verify-progress-text');
    if (!bar) return;
    bar.hidden = false;
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    if (label && text) label.textContent = text;
  }

  function hideProgress() {
    const bar = el('verify-progress');
    if (bar) bar.hidden = true;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function citationUrl(citation) {
    const url = citation && (citation.sourceUrl || citation.source_url);
    if (!url || !/^https?:\/\//i.test(url)) return null;
    return url;
  }

  function evidenceItemHtml(evidence) {
    const url = citationUrl(evidence);
    const publisher = evidence.sourcePublisher || evidence.source_publisher || '';
    const pubDate = evidence.publicationDate || evidence.publication_date || '';
    const retrieved = evidence.retrievedAt || evidence.retrieved_at || '';
    const quote = evidence.quote || evidence.passage || evidence.text || '';
    const sourceTitle = evidence.sourceTitle || evidence.source_title || 'Source';
    const metaParts = [publisher, pubDate, retrieved ? `retrieved ${retrieved}` : ''].filter(Boolean);

    let sourceHtml = escapeHtml(sourceTitle);
    if (url) {
      sourceHtml = `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(sourceTitle)}</a>`;
    }
    if (metaParts.length) sourceHtml += ` <span class="verify-evidence-source">— ${escapeHtml(metaParts.join(' · '))}</span>`;

    return (
      '<div class="verify-evidence-item">' +
        '<div class="verify-evidence-source">Evidence</div>' +
        `<div class="verify-evidence-quote">“${escapeHtml(quote)}”</div>` +
        `<div class="verify-evidence-source">${sourceHtml}</div>` +
      '</div>'
    );
  }

  function claimCard(claim, verdict, evidence, citationsByClaim) {
    const status = verdict.status || 'UNVERIFIABLE';
    const label = STATUS_LABEL[status] || status;
    const badgeClass = STATUS_BADGE_CLASS[status] || 'unverifiable';
    const confidence = typeof verdict.confidence === 'number' ? verdict.confidence : 0;
    const claimId = claim.claimId || verdict.claimId || '';
    const claimCitations = (citationsByClaim && citationsByClaim[claimId]) || verdict.citationIds || [];

    const evidenceList = (evidence || []).map(ev => {
      const citation = (claimCitations || []).length
        ? null
        : null;
      return evidenceItemHtml(ev);
    }).join('');

    const reviewFlag = verdict.requiresHumanReview || status !== 'SUPPORTED'
      ? '<div class="verify-human-review">⚠ Requires human review</div>'
      : '';

    return (
      '<details class="verify-claim-card">' +
        '<summary class="verify-claim-header">' +
          '<span class="verify-claim-text">' + escapeHtml(claim.text || '') + '</span>' +
          '<span class="verify-claim-meta">' +
            '<span class="verify-badge ' + badgeClass + '">' + escapeHtml(label) + '</span>' +
            '<span class="verify-confidence">Confidence ' + Math.round(confidence * 100) + '%</span>' +
            '<span class="verify-chevron" aria-hidden="true">▾</span>' +
          '</span>' +
        '</summary>' +
        '<div class="verify-claim-body">' +
          (verdict.explanation ? '<p style="margin:8px 0 0;color:var(--text-muted);font-size:0.9rem">' + escapeHtml(verdict.explanation) + '</p>' : '') +
          '<div class="verify-evidence-list">' + (evidenceList || '<div class="verify-evidence-source">No supporting evidence was available for this claim.</div>') + '</div>' +
          reviewFlag +
        '</div>' +
      '</details>'
    );
  }

  function renderResult(data, originalResponse) {
    const result = el('verify-result');
    if (!result) return;

    const verdicts = data.verificationVerdicts || [];
    const evidence = data.retrievedEvidence || [];
    const citationsByClaim = data.citationsByClaim || {};

    const counts = { SUPPORTED: 0, CONTRADICTED: 0, UNSUPPORTED: 0, UNVERIFIABLE: 0 };
    verdicts.forEach(v => {
      const s = (v.status || 'UNVERIFIABLE').toUpperCase();
      if (counts[s] !== undefined) counts[s] += 1;
    });

    // Original response
    const originalEl = el('verify-original');
    if (originalEl) originalEl.textContent = originalResponse || data.originalResponse || '';

    // Summary cards
    const summary = el('verify-summary');
    if (summary) {
      const overall = data.overallConfidence != null ? Math.round(data.overallConfidence * 100) : 0;
      summary.innerHTML =
        '<div class="verify-summary-card overall">' +
          '<span class="verify-summary-value">' + overall + '%</span>' +
          '<span class="verify-summary-label">Overall confidence (heuristic)</span>' +
        '</div>' +
        '<div class="verify-summary-card supported">' +
          '<span class="verify-summary-value">' + counts.SUPPORTED + '</span>' +
          '<span class="verify-summary-label">Supported claims</span>' +
        '</div>' +
        '<div class="verify-summary-card contradicted">' +
          '<span class="verify-summary-value">' + counts.CONTRADICTED + '</span>' +
          '<span class="verify-summary-label">Contradicted claims</span>' +
        '</div>' +
        '<div class="verify-summary-card unsupported">' +
          '<span class="verify-summary-value">' + counts.UNSUPPORTED + '</span>' +
          '<span class="verify-summary-label">Unsupported claims</span>' +
        '</div>' +
        '<div class="verify-summary-card unverifiable">' +
          '<span class="verify-summary-value">' + counts.UNVERIFIABLE + '</span>' +
          '<span class="verify-summary-label">Unverifiable claims</span>' +
        '</div>';
    }

    // Claim cards
    const claimsContainer = el('verify-claims');
    if (claimsContainer) {
      if (!verdicts.length) {
        claimsContainer.innerHTML = '<div class="verify-empty">No individual claims could be extracted from this response.</div>';
      } else {
        claimsContainer.innerHTML = verdicts.map(v => {
          const claim = (data.extractedClaims || []).find(c => c.claimId === v.claimId) || { text: '', claimId: v.claimId };
          const claimEvidence = evidence.filter(e => e.claimId === v.claimId);
          return claimCard(claim, v, claimEvidence, citationsByClaim);
        }).join('');
      }
    }

    // Corrected response
    const correctedEl = el('verify-corrected');
    if (correctedEl) {
      correctedEl.textContent = data.correctedResponse || data.correctedAnswer || 'No corrected response was generated.';
    }

    result.hidden = false;
  }

  function showEmpty(message) {
    const result = el('verify-result');
    if (result) {
      result.hidden = false;
      result.innerHTML = '<div class="verify-empty">' + escapeHtml(message) + '</div>';
    }
  }

  function showError(message) {
    const result = el('verify-result');
    if (result) {
      result.hidden = false;
      result.innerHTML = '<div class="verify-error">' + escapeHtml(message) + '</div>';
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const input = el('verify-response-input');
    const question = el('verify-question-input');
    const submitBtn = el('verify-submit-btn');
    if (!input) return;

    const responseText = (input.value || '').trim();
    if (!responseText) {
      setStatus('Please paste an AI-generated response to verify.', 'error');
      return;
    }

    clearStatus();
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Verifying…'; }
    setProgress(10, 'Extracting claims…');
    const resultEl = el('verify-result');
    if (resultEl) { resultEl.hidden = true; resultEl.innerHTML = ''; }

    try {
      const data = await window.HealthAPI.verifyResponse(responseText, question ? question.value.trim() : '');
      setProgress(100, 'Done');
      hideProgress();
      renderResult(data, responseText);
    } catch (err) {
      hideProgress();
      if (err.code === 'AUTH_REQUIRED') {
        setStatus('Please log in to verify responses. You will be redirected to the login page.', 'error');
        window.setTimeout(() => { window.location.assign('/login'); }, 1200);
      } else if (err.name === 'AbortError') {
        showError('Verification timed out. Please try again.');
        setStatus('Verification timed out. Your response was not verified.', 'error');
      } else {
        showError(err.message || 'Verification is unavailable right now. The response has not been verified.');
        setStatus('Verification is unavailable. The response has not been verified and should not be treated as fact-checked.', 'error');
      }
    } finally {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Verify response'; }
    }
  }

  function setup() {
    const form = el('verify-form');
    if (form) form.addEventListener('submit', handleSubmit);
    const clearBtn = el('verify-clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        const input = el('verify-response-input');
        const question = el('verify-question-input');
        if (input) input.value = '';
        if (question) question.value = '';
        clearStatus();
        hideProgress();
        const result = el('verify-result');
        if (result) { result.hidden = true; result.innerHTML = ''; }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup);
  } else {
    setup();
  }
})();