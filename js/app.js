/**
 * Application Controller - Multi-Condition Health Risk Platform
 * Manages condition switching, dynamic form rendering, presets, and results.
 */

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});

const FIELD_GUIDANCE = {
  glucose: ['Blood glucose', 'A single reading varies with meals, timing, and testing method. Whether you had fasted matters; compare results with a healthcare professional and the normal range on your lab report.'],
  avgGlucose: ['Average glucose', 'This is the average serum glucose value used by this screening form. It is not the same as a laboratory-confirmed diagnosis.'],
  hba1c: ['HbA1c', 'HbA1c estimates average blood sugar over roughly the previous 2–3 months. A value around 5.7–6.4% is commonly considered above the usual range and 6.5% or higher may meet a diabetes threshold, but diagnosis requires appropriate blood tests and review by a healthcare professional.'],
  creatinine: ['Creatinine', 'Creatinine is a waste product measured in blood. Healthcare professionals consider it with other details to understand how the kidneys are working. The expected range varies between people and laboratories.'],
  bun: ['Blood urea nitrogen (BUN)', 'BUN is a blood-test result related to how the body breaks down protein and clears waste. Food, medicines, hydration, and lab methods can affect it.'],
  totalBilirubin: ['Total bilirubin', 'Bilirubin is a pigment processed by the liver. Many adult labs use a total bilirubin range near 0.2–1.2 mg/dL. A result outside your lab’s range needs interpretation with symptoms and other tests.'],
  directBilirubin: ['Direct bilirubin', 'Direct bilirubin is the portion processed by the liver. Many adult labs use a value at or below about 0.3 mg/dL; ranges vary by laboratory and the whole liver panel matters.'],
  alt: ['ALT', 'ALT is an enzyme found mostly in liver cells. Normal ranges differ between labs and people; a high result alone does not identify the cause.'],
  ast: ['AST', 'AST is an enzyme found in the liver and other tissues. Normal ranges differ between labs; healthcare professionals review it alongside ALT and other results.'],
  bmi: ['Body mass index (BMI)', 'BMI is weight relative to height and is a screening measure, not a direct measure of body fat or an individual diagnosis. Adult categories may not apply equally to every population.'],
  systolic: ['Systolic blood pressure', 'The upper blood-pressure number measures pressure while the heart contracts. One reading does not diagnose high blood pressure; use properly taken repeat readings and ask a healthcare professional for advice.'],
  diastolic: ['Diastolic blood pressure', 'The lower blood-pressure number measures pressure between heartbeats. One reading does not diagnose high blood pressure; use properly taken repeat readings and ask a healthcare professional for advice.'],
  albumin: ['Urine albumin', 'Albumin in urine can be a sign of kidney stress, but results depend on the test and should be reviewed by a healthcare professional.'],
  cholesterol: ['Total cholesterol', 'This is one part of a cholesterol blood test. The rest of the report and your health history may also matter.']
};

const App = {
  currentCondition: 'heart',
  currentAssessmentCondition: null,
  currentGuideCondition: 'heart',
  currentData: null,
  whatIfBaselineData: null,
  currentPrediction: null,
  currentExplanation: null,
  isSubmitting: false,
  backendModeTouched: false,
  init() {
    this.setupTheme();
    this.renderConditionCards();
    this.renderHealthGuide();
    this.selectCondition('heart');
    this.setupTabs();
    this.setupBackendToggle();
    this.setupHistoryActions();
    this.setupPrintActions();
    this.setupWhatIfSimulator();
    this.setupReportUpload();
    this.setupGeminiKeyModal();
    this.setupVoiceAssistant();
    this.setupPWAInstall();
    this.setupAuthSession();
    this.checkScannerStatus();
    this.renderHistory();
  },


  /**
   * Render the 6 condition cards at the top of the assessment view
   */
  renderConditionCards() {
    const container = document.getElementById('condition-selector-grid');
    if (!container) return;

    const conditionKeys = Object.keys(HealthConditions);
    container.innerHTML = conditionKeys.map(key => {
      const c = HealthConditions[key];
      return `
        <button type="button" class="condition-card ${key === this.currentCondition ? 'active' : ''}" data-condition="${c.id}" aria-pressed="${key === this.currentCondition}" style="--accent: ${c.themeColor}">
          <div class="condition-card-header">
            <span class="condition-icon-badge">${c.icon}</span>
            <span class="condition-dept-tag">${c.badge}</span>
          </div>
          <h3 class="condition-card-title">${c.title}</h3>
          <p class="condition-card-desc">${c.summary}</p>
          <div class="condition-card-footer">
            <span class="select-btn-text">Choose this topic →</span>
          </div>
        </button>
      `;
    }).join('');

    // Attach click listeners to cards
    container.querySelectorAll('.condition-card').forEach(card => {
      card.addEventListener('click', () => {
        const condId = card.getAttribute('data-condition');
        this.selectCondition(condId);
      });
    });
  },

  /**
   * Select condition and build the custom form
   */
  selectCondition(conditionId) {
    if (!HealthConditions[conditionId]) return;
    const prefillStatus = document.getElementById('comorbidity-prefill-status');
    if (prefillStatus) prefillStatus.hidden = true;
    this.clearAssessmentFeedback();
    this.currentCondition = conditionId;
    const cond = HealthConditions[conditionId];
    this.clearFormValidation(document.getElementById('dynamic-health-form'));

    // Update active state on condition cards
    document.querySelectorAll('.condition-card').forEach(card => {
      const selected = card.getAttribute('data-condition') === conditionId;
      card.classList.toggle('active', selected);
      card.setAttribute('aria-pressed', String(selected));
    });

    // Update Form Header Banner
    const formIcon = document.getElementById('current-cond-icon');
    const formTitle = document.getElementById('current-cond-title');
    const formDesc = document.getElementById('current-cond-desc');
    const formBadge = document.getElementById('current-cond-badge');

    if (formIcon) formIcon.textContent = cond.icon;
    if (formTitle) formTitle.textContent = cond.title;
    if (formDesc) formDesc.textContent = cond.description;
    if (formBadge) {
      formBadge.textContent = cond.badge;
      formBadge.style.backgroundColor = `${cond.themeColor}20`;
      formBadge.style.color = cond.themeColor;
      formBadge.style.borderColor = `${cond.themeColor}40`;
    }

    // Render condition-specific presets buttons
    this.renderPresets(cond);

    // Build dynamic form fields
    this.renderFormFields(cond);

    // Setup live calculation badges
    this.setupDynamicFieldWatchers();
  },

  /**
   * Render Demo Presets tailored to this condition
   */
  renderPresets(cond) {
    const container = document.getElementById('preset-buttons-container');
    if (!container) return;

    container.innerHTML = `
      <button type="button" class="btn-preset" data-preset="healthy">
        <span class="preset-dot healthy"></span> Example answers A (lower demo score)
      </button>
      <button type="button" class="btn-preset" data-preset="high_risk">
        <span class="preset-dot high"></span> Example answers B (higher demo score)
      </button>
    `;

    container.querySelectorAll('.btn-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        const presetType = btn.getAttribute('data-preset');
        const data = cond.presets[presetType];
        if (data) {
          this.populateForm(data);
          btn.classList.add('active');
          const demoNote = document.getElementById('preset-demo-feedback');
          if (demoNote) demoNote.textContent = `${btn.textContent.trim()} loaded. These are made-up answers. Review and edit every value before continuing.`;
          setTimeout(() => btn.classList.remove('active'), 400);
        }
      });
    });
  },

  /**
   * Populate inputs with dataset values
   */
  populateForm(data) {
    Object.keys(data).forEach(key => {
      const input = document.getElementById(`field-${key}`);
      if (input) {
        input.value = data[key];
      }
    });
    this.clearFormValidation(document.getElementById('dynamic-health-form'));
    this.clearAssessmentFeedback();
    this.triggerCalculators();
  },

  /**
   * Dynamically generate input fields for chosen condition
   */
  renderFormFields(cond) {
    const container = document.getElementById('dynamic-fields-grid');
    if (!container) return;

    const groups = [
      { id: 'about', title: 'About you', description: 'Share only what you know.', fields: cond.fields.filter(field => ['age', 'gender'].includes(field.id)) },
      { id: 'measurements', title: 'Numbers from your records', description: 'Enter a number only if you can find it on your own report.', fields: cond.fields.filter(field => !['age', 'gender'].includes(field.id) && field.type === 'number') },
      { id: 'history', title: 'Questions about your health and habits', description: 'Choose an answer if you know it, or leave it as “Skip”.', fields: cond.fields.filter(field => !['age', 'gender'].includes(field.id) && field.type !== 'number') }
    ].filter(group => group.fields.length);

    const renderField = f => {
      const helperId = `field-help-text-${f.id}`;
      const errorId = `field-error-${f.id}`;
      const guidance = FIELD_GUIDANCE[f.id];
      const helperText = f.type === 'select'
        ? [f.hint || 'Choose the option that best matches your own information.', 'Optional — choose “Skip” if unknown.'].filter(Boolean).join(' · ')
        : [f.default !== undefined ? `Example: ${f.default}${f.unit ? ` ${f.unit}` : ''} (demo value)` : '', f.hint || '', 'Optional — leave blank if unknown.'].filter(Boolean).join(' · ');

      if (f.type === 'select') {
        const optionsHtml = f.options.map(opt => `<option value="${opt.value}">${opt.label}</option>`).join('');
        return `
          <div class="form-group ${f.fullWidth ? 'full-width' : ''}">
            <label class="form-label" for="field-${f.id}">${f.label}</label>
            <select id="field-${f.id}" class="form-select" data-field-id="${f.id}" aria-describedby="${helperId} ${errorId}">
              <option value="" selected>Skip — unknown / not available</option>
              ${optionsHtml}
            </select>
            <p class="field-helper" id="${helperId}">${helperText}</p>
            <p class="field-error" id="${errorId}" hidden></p>
            ${guidance ? `
              <details class="field-help">
                <summary>What does this mean?</summary>
                <p><strong>${guidance[0]}:</strong> ${guidance[1]}</p>
                <p class="field-help-note">General information only. Use the normal range printed with your own lab result.</p>
              </details>
            ` : ''}
          </div>
        `;
      }

      return `
        <div class="form-group ${f.fullWidth ? 'full-width' : ''}">
          <label class="form-label" for="field-${f.id}">${f.label}${f.unit ? `<span class="label-hint">${f.unit}</span>` : ''}</label>
          <div class="input-wrapper">
            <input type="${f.type || 'number'}"
                   id="field-${f.id}"
                   class="form-input"
                   data-field-id="${f.id}"
                   ${f.min !== undefined ? `min="${f.min}"` : ''}
                   ${f.max !== undefined ? `max="${f.max}"` : ''}
                   step="${f.step !== undefined ? f.step : 'any'}"
                   placeholder="${f.default !== undefined ? `e.g. ${f.default}` : 'Enter a value'}"
                   aria-describedby="${helperId} ${errorId}">
            ${f.unit ? `<span class="input-unit">${f.unit}</span>` : ''}
          </div>
          <p class="field-helper" id="${helperId}">${helperText}</p>
          <p class="field-error" id="${errorId}" hidden></p>
          ${guidance ? `
            <details class="field-help">
              <summary>What does this mean?</summary>
              <p><strong>${guidance[0]}:</strong> ${guidance[1]}</p>
              <p class="field-help-note">General information only. Use the normal range printed with your own lab result.</p>
            </details>
          ` : ''}
          <div id="badge-live-${f.id}" class="calc-badge" style="display: none;"></div>
        </div>
      `;
    };

    container.innerHTML = groups.map(group => `
      <section class="form-section-group" aria-labelledby="form-group-${group.id}-title">
        <div class="form-section-heading">
          <h4 id="form-group-${group.id}-title">${group.title}</h4>
          <p>${group.description}</p>
        </div>
        <div class="form-section-fields">${group.fields.map(renderField).join('')}</div>
      </section>
    `).join('');
  },

  /**
   * Live calculators for BMI, BP, glucose, creatinine
   */
  setupDynamicFieldWatchers() {
    const fields = ['height', 'weight', 'systolic', 'diastolic', 'glucose', 'avgGlucose', 'hba1c', 'cholesterol', 'creatinine', 'bun', 'totalBilirubin', 'directBilirubin', 'alt', 'ast', 'heartRate', 'bmi'];
    fields.forEach(fid => {
      const el = document.getElementById(`field-${fid}`);
      if (el) {
        el.addEventListener('input', () => this.triggerCalculators());
      }
    });

    const form = document.getElementById('dynamic-health-form');
    if (form && !form.dataset.autofillWatcherAttached) {
      form.dataset.autofillWatcherAttached = 'true';
      const handleUserFieldEdit = (e) => {
        const input = e.target;
        if (input && (input.classList.contains('field-auto-filled') || input.dataset.autoFilledValue)) {
          input.classList.remove('field-auto-filled');
          const badge = input.closest('.form-group')?.querySelector('.auto-filled-badge');
          if (badge) {
            badge.textContent = 'Edited by you';
            badge.classList.add('badge-edited');
          }
        }
      };
      form.addEventListener('input', handleUserFieldEdit);
      form.addEventListener('change', handleUserFieldEdit);
    }

    this.triggerCalculators();
  },


  triggerCalculators() {
    const setBadge = (id, text, cls) => {
      const badge = document.getElementById(`badge-live-${id}`);
      if (!badge) return;
      if (text) {
        badge.textContent = text;
        badge.className = `calc-badge ${cls}`;
        badge.style.display = 'inline-flex';
      } else {
        badge.textContent = '';
        badge.className = 'calc-badge';
        badge.style.display = 'none';
      }
    };

    // 1. Live BMI (from height & weight)
    const hEl = document.getElementById('field-height');
    const wEl = document.getElementById('field-weight');
    if (hEl && wEl) {
      const h = parseFloat(hEl.value);
      const w = parseFloat(wEl.value);
      const badge = document.getElementById('badge-live-weight');
      if (badge && hEl.value.trim() !== '' && wEl.value.trim() !== ''
          && hEl.validity.valid && wEl.validity.valid && h > 60 && w > 20) {
        const bmi = parseFloat((w / ((h/100) * (h/100))).toFixed(1));
        let cat = 'Normal weight';
        let cls = 'badge-normal';
        if (bmi >= 30) { cat = 'Obese'; cls = 'badge-danger'; }
        else if (bmi >= 25) { cat = 'Overweight'; cls = 'badge-warning'; }
        else if (bmi < 18.5) { cat = 'Underweight'; cls = 'badge-warning'; }

        badge.textContent = `Calculated BMI: ${bmi} kg/m² (${cat})`;
        badge.className = `calc-badge ${cls}`;
        badge.style.display = 'inline-flex';
      } else if (badge) {
        badge.textContent = '';
        badge.className = 'calc-badge';
        badge.style.display = 'none';
      }
    }

    // 1b. Direct BMI (if field exists directly in form, e.g. stroke)
    const bmiDirectEl = document.getElementById('field-bmi');
    if (bmiDirectEl) {
      if (bmiDirectEl.value.trim() !== '') {
        const val = parseFloat(bmiDirectEl.value);
        if (Number.isFinite(val) && val >= 10 && val <= 80) {
          if (val >= 30) setBadge('bmi', `Obese (≥30 kg/m²)`, 'badge-danger');
          else if (val >= 25) setBadge('bmi', `Overweight (25–29.9 kg/m²)`, 'badge-warning');
          else if (val >= 18.5) setBadge('bmi', `Normal weight (18.5–24.9 kg/m²)`, 'badge-normal');
          else setBadge('bmi', `Underweight (<18.5 kg/m²)`, 'badge-warning');
        } else setBadge('bmi', null);
      } else setBadge('bmi', null);
    }

    // 2. Live BP
    const sysEl = document.getElementById('field-systolic');
    const diaEl = document.getElementById('field-diastolic');
    if (sysEl) {
      const sys = parseInt(sysEl.value, 10);
      const dia = diaEl ? parseInt(diaEl.value, 10) : NaN;
      const badge = document.getElementById('badge-live-systolic') || document.getElementById('badge-live-diastolic');
      const completeReading = Boolean(diaEl)
        && sysEl.value.trim() !== ''
        && sysEl.validity.valid
        && diaEl.value.trim() !== ''
        && diaEl.validity.valid;
      if (badge && completeReading && sys > 60 && Number.isFinite(dia)) {
        let label = 'Normal BP (<120/80)';
        let cls = 'badge-normal';
        if (sys >= 140 || dia >= 90) { label = 'Stage 2 Hypertension (≥140/90)'; cls = 'badge-danger'; }
        else if (sys >= 130 || dia >= 80) { label = 'Stage 1 Hypertension (130–139 or 80–89)'; cls = 'badge-warning'; }
        else if (sys >= 120) { label = 'Elevated BP (120–129/<80)'; cls = 'badge-warning'; }

        badge.textContent = label;
        badge.className = `calc-badge ${cls}`;
        badge.style.display = 'inline-flex';
      } else if (badge) {
        badge.textContent = '';
        badge.className = 'calc-badge';
        badge.style.display = 'none';
      }
    }

    // 3. Glucose & Avg Glucose
    ['glucose', 'avgGlucose'].forEach(gid => {
      const gEl = document.getElementById(`field-${gid}`);
      if (gEl && gEl.value.trim() !== '') {
        const val = parseFloat(gEl.value);
        if (Number.isFinite(val) && val >= 30) {
          if (val >= 126) setBadge(gid, `Elevated / Diabetes threshold (≥126 mg/dL)`, 'badge-danger');
          else if (val >= 100) setBadge(gid, `Impaired fasting / Prediabetes range (100–125 mg/dL)`, 'badge-warning');
          else if (val >= 70) setBadge(gid, `Desirable fasting range (<100 mg/dL)`, 'badge-normal');
          else setBadge(gid, `Low glucose (<70 mg/dL)`, 'badge-warning');
        } else setBadge(gid, null);
      } else {
        setBadge(gid, null);
      }
    });

    // 4. HbA1c
    const a1cEl = document.getElementById('field-hba1c');
    if (a1cEl && a1cEl.value.trim() !== '') {
      const val = parseFloat(a1cEl.value);
      if (Number.isFinite(val) && val >= 3) {
        if (val >= 6.5) setBadge('hba1c', `Elevated / Diabetes threshold (≥6.5%)`, 'badge-danger');
        else if (val >= 5.7) setBadge('hba1c', `Prediabetes range (5.7–6.4%)`, 'badge-warning');
        else setBadge('hba1c', `Desirable range (<5.7%)`, 'badge-normal');
      } else setBadge('hba1c', null);
    } else {
      setBadge('hba1c', null);
    }

    // 5. Total Serum Cholesterol
    const cholEl = document.getElementById('field-cholesterol');
    if (cholEl && cholEl.value.trim() !== '') {
      const val = parseFloat(cholEl.value);
      if (Number.isFinite(val) && val > 50) {
        if (val >= 240) setBadge('cholesterol', `High total cholesterol (≥240 mg/dL)`, 'badge-danger');
        else if (val >= 200) setBadge('cholesterol', `Borderline high (200–239 mg/dL)`, 'badge-warning');
        else setBadge('cholesterol', `Desirable total cholesterol (<200 mg/dL)`, 'badge-normal');
      } else setBadge('cholesterol', null);
    } else {
      setBadge('cholesterol', null);
    }

    // 6. Serum Creatinine
    const creatEl = document.getElementById('field-creatinine');
    if (creatEl && creatEl.value.trim() !== '') {
      const val = parseFloat(creatEl.value);
      if (Number.isFinite(val) && val > 0.1) {
        if (val > 1.3) setBadge('creatinine', `Elevated (>1.3 mg/dL)`, 'badge-danger');
        else if (val >= 0.6) setBadge('creatinine', `Typical adult reference range (0.6–1.3 mg/dL)`, 'badge-normal');
        else setBadge('creatinine', `Below typical adult range (<0.6 mg/dL)`, 'badge-warning');
      } else setBadge('creatinine', null);
    } else {
      setBadge('creatinine', null);
    }

    // 7. Blood Urea Nitrogen (BUN)
    const bunEl = document.getElementById('field-bun');
    if (bunEl && bunEl.value.trim() !== '') {
      const val = parseFloat(bunEl.value);
      if (Number.isFinite(val) && val > 1) {
        if (val > 20) setBadge('bun', `Elevated (>20 mg/dL)`, 'badge-danger');
        else if (val >= 7) setBadge('bun', `Typical adult reference range (7–20 mg/dL)`, 'badge-normal');
        else setBadge('bun', `Below typical range (<7 mg/dL)`, 'badge-warning');
      } else setBadge('bun', null);
    } else {
      setBadge('bun', null);
    }

    // 8. Total Bilirubin
    const tbEl = document.getElementById('field-totalBilirubin');
    if (tbEl && tbEl.value.trim() !== '') {
      const val = parseFloat(tbEl.value);
      if (Number.isFinite(val) && val >= 0.1) {
        if (val > 1.2) setBadge('totalBilirubin', `Elevated (>1.2 mg/dL)`, 'badge-danger');
        else setBadge('totalBilirubin', `Typical adult reference range (0.2–1.2 mg/dL)`, 'badge-normal');
      } else setBadge('totalBilirubin', null);
    } else {
      setBadge('totalBilirubin', null);
    }

    // 9. Direct Bilirubin
    const dbEl = document.getElementById('field-directBilirubin');
    if (dbEl && dbEl.value.trim() !== '') {
      const val = parseFloat(dbEl.value);
      if (Number.isFinite(val) && val >= 0) {
        if (val > 0.3) setBadge('directBilirubin', `Elevated (>0.3 mg/dL)`, 'badge-danger');
        else setBadge('directBilirubin', `Typical adult reference range (≤0.3 mg/dL)`, 'badge-normal');
      } else setBadge('directBilirubin', null);
    } else {
      setBadge('directBilirubin', null);
    }

    // 10. ALT & AST
    const altEl = document.getElementById('field-alt');
    if (altEl && altEl.value.trim() !== '') {
      const val = parseFloat(altEl.value);
      if (Number.isFinite(val) && val > 1) {
        if (val > 56) setBadge('alt', `Elevated (>56 U/L)`, 'badge-danger');
        else setBadge('alt', `Typical reference range (7–56 U/L)`, 'badge-normal');
      } else setBadge('alt', null);
    } else {
      setBadge('alt', null);
    }

    const astEl = document.getElementById('field-ast');
    if (astEl && astEl.value.trim() !== '') {
      const val = parseFloat(astEl.value);
      if (Number.isFinite(val) && val > 1) {
        if (val > 40) setBadge('ast', `Elevated (>40 U/L)`, 'badge-danger');
        else setBadge('ast', `Typical reference range (10–40 U/L)`, 'badge-normal');
      } else setBadge('ast', null);
    } else {
      setBadge('ast', null);
    }

    // 11. Pulse / Heart Rate
    const hrEl = document.getElementById('field-heartRate');
    if (hrEl && hrEl.value.trim() !== '') {
      const val = parseFloat(hrEl.value);
      if (Number.isFinite(val) && val > 30) {
        if (val > 100) setBadge('heartRate', `Elevated resting rate (>100 bpm)`, 'badge-warning');
        else if (val >= 60) setBadge('heartRate', `Normal resting pulse (60–100 bpm)`, 'badge-normal');
        else setBadge('heartRate', `Low resting pulse (<60 bpm)`, 'badge-warning');
      } else setBadge('heartRate', null);
    } else {
      setBadge('heartRate', null);
    }
  },

  /**
   * Tab Navigation
   */
  setupTabs() {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
      item.addEventListener('click', () => {
        const tab = item.getAttribute('data-tab');
        this.switchTab(tab);
      });
    });

    document.querySelectorAll('[data-jump-tab]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const conditionId = btn.getAttribute('data-select-condition');
        if (conditionId && window.HealthConditions && window.HealthConditions[conditionId]) {
          this.selectCondition(conditionId);
        }
        const tab = btn.getAttribute('data-jump-tab');
        this.switchTab(tab);
      });
    });
    document.addEventListener('click', event => {
      const guideLink = event.target.closest('[data-open-guide]');
      if (guideLink) {
        this.openGuide(guideLink.getAttribute('data-open-guide'));
      }
    });

    // Form submission
    const form = document.getElementById('dynamic-health-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.submitAssessment();
      });
      form.addEventListener('input', event => this.clearFieldValidation(event.target));
      form.addEventListener('change', event => this.clearFieldValidation(event.target));
      form.addEventListener('input', () => this.clearAssessmentFeedback());
      form.addEventListener('change', () => this.clearAssessmentFeedback());
    }

    // Clear inputs button
    const btnReset = document.getElementById('btn-reset-form');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        form.reset();
        this.clearFormValidation(form);
        this.clearAssessmentFeedback();
        const demoNote = document.getElementById('preset-demo-feedback');
        if (demoNote) demoNote.textContent = 'Sample values cleared. Enter your own readings or load an optional fictional example.';
        this.triggerCalculators();
      });
    }
  },

  switchTab(tabId) {
    document.querySelectorAll('.nav-item').forEach(el => {
      const isActive = el.getAttribute('data-tab') === tabId;
      el.classList.toggle('active', isActive);
      if (isActive) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });

    document.querySelectorAll('.tab-pane').forEach(pane => {
      const isActive = pane.id === `${tabId}-pane`;
      pane.classList.toggle('active', isActive);
      pane.hidden = !isActive;
    });

    if (tabId === 'history') {
      this.renderHistory();
    }
    if (tabId === 'results') {
      window.HealthCharts?.refreshVisibleThemeCharts?.();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
    const activePane = document.getElementById(`${tabId}-pane`);
    const activeHeading = activePane?.getAttribute('aria-labelledby');
    if (activeHeading) document.getElementById(activeHeading)?.focus({ preventScroll: true });
  },

  clearFieldValidation(field) {
    if (!field || !field.matches('[data-field-id]')) return;
    const form = document.getElementById('dynamic-health-form');
    const message = document.getElementById('form-validation-message');
    if (!form || !message || message.hidden) {
      field.removeAttribute('aria-invalid');
      const fieldError = document.getElementById(`field-error-${field.dataset.fieldId}`);
      if (fieldError) {
        fieldError.hidden = true;
        fieldError.textContent = '';
      }
      return;
    }
    this.updateFormValidation(form, false);
  },

  clearFormValidation(form) {
    if (!form) return;
    form.querySelectorAll('[data-field-id]').forEach(field => {
      field.removeAttribute('aria-invalid');
      const fieldError = document.getElementById(`field-error-${field.dataset.fieldId}`);
      if (fieldError) {
        fieldError.hidden = true;
        fieldError.textContent = '';
      }
    });
    const message = document.getElementById('form-validation-message');
    if (message) {
      message.hidden = true;
      message.replaceChildren();
    }
  },

  clearAssessmentFeedback() {
    const feedback = document.getElementById('assessment-feedback');
    if (feedback) {
      feedback.hidden = true;
      feedback.textContent = '';
    }
  },

  updateFormValidation(form, focusFirstInvalid = false) {
    const fields = Array.from(form.querySelectorAll('[data-field-id]'));
    const invalidFields = fields.filter(field => !field.validity.valid);
    const message = document.getElementById('form-validation-message');
    const summaryTitle = document.createElement('strong');

    fields.forEach(field => {
      const error = document.getElementById(`field-error-${field.dataset.fieldId}`);
      const label = HealthConditions[this.currentCondition]?.fields.find(item => item.id === field.dataset.fieldId)?.label
        || form.querySelector(`label[for="${field.id}"]`)?.textContent.trim()
        || 'This field';
      if (field.validity.valid) {
        field.removeAttribute('aria-invalid');
        if (error) {
          error.hidden = true;
          error.textContent = '';
        }
      } else {
        field.setAttribute('aria-invalid', 'true');
        if (error) {
          error.textContent = field.validationMessage;
          error.hidden = false;
        }
      }
      field.dataset.accessibleLabel = label;
    });

    if (!message) return invalidFields.length === 0;
    if (invalidFields.length === 0) {
      message.hidden = true;
      message.replaceChildren();
      return true;
    }

    summaryTitle.textContent = `Please review ${invalidFields.length} field${invalidFields.length === 1 ? '' : 's'}:`;
    const list = document.createElement('ul');
    invalidFields.forEach(field => {
      const item = document.createElement('li');
      item.textContent = `${field.dataset.accessibleLabel}: ${field.validationMessage}`;
      list.appendChild(item);
    });
    message.replaceChildren(summaryTitle, list);
    message.hidden = false;
    if (focusFirstInvalid) invalidFields[0].focus();
    return false;
  },

  validateAssessmentForm(form) {
    if (!this.updateFormValidation(form, true)) return false;

    const condition = HealthConditions[this.currentCondition];
    const hasDirectModelInput = condition.fields.some(field => (
      !['height', 'weight'].includes(field.id)
      && document.getElementById(`field-${field.id}`)?.value.trim() !== ''
    ));
    const hasHeight = document.getElementById('field-height')?.value.trim() !== '';
    const hasWeight = document.getElementById('field-weight')?.value.trim() !== '';
    if (hasDirectModelInput || (this.currentCondition === 'diabetes' && hasHeight && hasWeight)) {
      return true;
    }

    const message = document.getElementById('form-validation-message');
    if (message) {
    message.textContent = this.currentCondition === 'diabetes' && (hasHeight || hasWeight)
      ? 'To work out body mass index (BMI), enter both height and weight. Or leave them blank and enter another blood-sugar reading or answer you know.'
      : 'Please enter at least one answer or reading you know. You can leave everything else blank.';
      message.hidden = false;
      message.focus();
    }
    return false;
  },

  /**
   * Process Form Data & Run Prediction
   */
  async submitAssessment() {
    if (this.isSubmitting) return;

    const form = document.getElementById('dynamic-health-form');
    if (!form || !this.validateAssessmentForm(form)) return;

    const cond = HealthConditions[this.currentCondition];
    const formData = {};

    cond.fields.forEach(f => {
      const el = document.getElementById(`field-${f.id}`);
      if (el && el.value.trim() !== '') {
        formData[f.id] = f.type === 'number' ? Number(el.value) : el.value;
      }
    });

    this.isSubmitting = true;
    this.clearAssessmentFeedback();
    const submitButton = document.getElementById('btn-submit-assessment');
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.setAttribute('aria-busy', 'true');
    }
    this.showLoadingOverlay(true, `Preparing the ${cond.title} demonstration…`);

    try {
      const pred = await HealthAPI.predictRisk(this.currentCondition, formData);
      this.showLoadingOverlay(true, 'Preparing a plain-language summary…');
      const explanation = await HealthAPI.generateAIExplanation(this.currentCondition, formData, pred);

      this.currentData = formData;
      this.currentAssessmentCondition = this.currentCondition;
      this.currentPrediction = pred;
      this.currentExplanation = explanation;

      this.renderResults(this.currentCondition, formData, pred);
      this.renderExplanation(this.currentCondition, pred, explanation);

      this.showLoadingOverlay(false);
      this.switchTab('results');
    } catch (err) {
      console.error('Prediction failed:', err);
      const feedback = document.getElementById('assessment-feedback');
      if (feedback) {
        feedback.textContent = `The assessment could not be completed. ${err.message || 'Check your readings and try again.'} Your entries are still here.`;
        feedback.hidden = false;
        feedback.focus();
      }
    } finally {
      this.isSubmitting = false;
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.removeAttribute('aria-busy');
      }
      this.showLoadingOverlay(false);
    }
  },

  showLoadingOverlay(show, message = 'Preparing your demo result…') {
    const overlay = document.getElementById('loading-overlay');
    const text = document.getElementById('loading-step-text');
    const form = document.getElementById('dynamic-health-form');
    if (text) text.textContent = message;
    if (form) {
      if (show) form.setAttribute('aria-busy', 'true');
      else form.removeAttribute('aria-busy');
    }
    if (overlay) {
      overlay.classList.toggle('active', show);
      overlay.setAttribute('aria-hidden', String(!show));
    }
  },

  /**
   * Render Results Screen
   */
  getDemoBandLabel(prediction) {
    const labels = {
      'High Risk': 'Higher demo score',
      'Moderate Risk': 'Middle demo score',
      'Low Risk': 'Lower demo score',
      'Higher demo score': 'Higher demo score',
      'Middle demo score': 'Middle demo score',
      'Lower demo score': 'Lower demo score'
    };
    return labels[prediction?.riskLevel]
      || (Number(prediction?.riskScore) >= 65 ? 'Higher demo score'
        : Number(prediction?.riskScore) >= 30 ? 'Middle demo score' : 'Lower demo score');
  },

  renderResults(conditionId, data, pred) {
    const factorChartTitle = document.getElementById('factor-chart-title');
    const factorChartDescription = document.getElementById('factor-chart-description');
    const factorChartUnit = document.getElementById('factor-chart-unit');
    const factorProfileDescription = document.getElementById('factor-profile-description');
    if (factorChartTitle) factorChartTitle.textContent = 'Which answers got the most points?';
    if (factorChartDescription) factorChartDescription.textContent = pred.primaryModel
      ? 'Longer bars mean the example system generally gives that answer more weight. This does not show what caused your score or what your answers mean medically.'
      : 'Longer bars mean the demo gave that answer more points. This is not a measure of your health.';
    if (factorProfileDescription) factorProfileDescription.textContent = pred.primaryModel
      ? 'This chart shows how much weight the example system generally gives to each answer. It does not measure your health.'
      : 'This chart shows which answers the demo gave points to. These points do not measure your health.';
    if (factorChartUnit) factorChartUnit.textContent = 'Demo points';
    const nextStep = document.getElementById('results-next-step-text');
    if (nextStep) {
      nextStep.textContent = 'This demo cannot assess your health. If you have symptoms or concerns about your readings, discuss them with a healthcare professional.';
    }
    const note = document.getElementById('results-data-note');
    if (note) {
      if (this.setBackendPredictionStatus) {
        this.setBackendPredictionStatus(Boolean(HealthAPI.config.lastBackendIssue));
      }
      const backendNotice = HealthAPI.config.lastBackendIssue
        ? 'The example model was unavailable, so the app used its simple demo scoring instead. This score is not a medical result or your chance of having an illness. A low score cannot rule out a health problem or emergency.'
        : pred.primaryModel && pred.probabilityCalibrated !== true
          ? 'This site is using an older example model whose scores have not been adjusted using validation data. The number is not your chance of having an illness. Please ask the site owner to update the model. A low score cannot rule out a health problem or emergency.'
        : 'This example model was trained using made-up data. Its score is not a medical result or your chance of having an illness. A low score cannot rule out a health problem or emergency. Get urgent medical help for severe or sudden symptoms.';
      note.textContent = HealthAPI.config.lastHistoryIssue
        ? `${backendNotice} ${HealthAPI.config.lastHistoryIssue}`
        : backendNotice;
      if (Array.isArray(pred.imputedInputs) && pred.imputedInputs.length) {
        const supplied = Number.isFinite(pred.providedInputCount) ? pred.providedInputCount : 'some';
        const total = Number.isFinite(pred.totalModelInputs) ? pred.totalModelInputs : 'all';
        const conditionFields = HealthConditions[conditionId]?.fields || [];
        const missingLabels = pred.imputedInputs.map(fieldId => (
          conditionFields.find(field => field.id === fieldId)?.label
          || String(fieldId).replace(/([a-z])([A-Z])/g, '$1 $2')
        ));
        note.textContent += ` You entered ${supplied} of ${total} requested details. The app filled in missing details using its example data: ${missingLabels.join(', ')}. This makes the demo result even less useful.`;
      } else if (Array.isArray(pred.imputedInputs) && pred.imputedInputs.length === 0
          && Number.isFinite(pred.totalModelInputs)) {
        note.textContent += ` You entered all ${pred.totalModelInputs} requested details.`;
      }
    }

    // Summary of details used by the demo.
    const chipsContainer = document.getElementById('biomarkers-chips-container');
    if (chipsContainer) {
      const readableFactorNames = {
        'Blood Pressure': 'Blood pressure',
        'Serum Cholesterol': 'Total cholesterol',
        'Chest Pain Pattern': 'Chest pain or discomfort',
        'ECG ST Depression': 'ECG exercise-test reading',
        'Cardiac History & Smoking': 'Heart history and smoking',
        'Age Factor': 'Age',
        'Fasting Blood Sugar': 'Fasting blood sugar',
        'HbA1c Glycation': 'HbA1c (average blood sugar test)',
        'Body Mass Index (BMI)': 'Body mass index (BMI)',
        'Polyuria & Polydipsia Signs': 'Thirst and urination',
        'Genetics & Sedentary Routine': 'Activity and family history',
        'Systolic Blood Pressure': 'Top blood pressure number',
        'Diastolic Blood Pressure': 'Bottom blood pressure number',
        'Dietary Sodium Intake': 'Salty and packaged foods',
        'Stress & Sleep Deficit': 'Stress and sleep',
        'Pulse & Family Trait': 'Resting pulse and family history',
        'Age Risk Factor': 'Age',
        'Hypertension History': 'High blood pressure history',
        'Cardiac Arrhythmia / CAD': 'Heart disease or irregular heartbeat',
        'Serum Glucose': 'Blood sugar',
        'Smoking & BMI': 'Smoking and body size',
        'Neurological Warning Signs (TIA)': 'Sudden numbness, weakness, or speech trouble',
        'Serum Creatinine': 'Creatinine (blood test)',
        'Blood Urea Nitrogen (BUN)': 'Blood urea nitrogen (BUN)',
        'Urine Protein Leakage': 'Protein in urine',
        'Systolic Glomerular Pressure': 'Top blood pressure number',
        'Peripheral Edema & Diabetes': 'Swelling and diabetes history',
        'Total Bilirubin': 'Total bilirubin (blood test)',
        'ALT & AST Transaminases': 'ALT and AST (liver blood tests)',
        'Alcohol Exposure': 'Alcohol use',
        'Hepatic Symptoms / Jaundice': 'Yellow skin or eyes and other symptoms'
      };
      const chips = pred.factors.map(factor => {
        const chip = document.createElement('article');
        chip.className = 'biomarker-chip';
        const label = document.createElement('div');
        label.className = 'chip-label';
        const conditionFields = HealthConditions[conditionId]?.fields || [];
        const readableName = conditionFields.find(field => field.id === factor.name)?.label
          || readableFactorNames[factor.name]
          || factor.name;
        label.textContent = readableName;
        const value = document.createElement('div');
        value.className = 'chip-value';
        value.textContent = factor.value;
        const guideButton = document.createElement('button');
        guideButton.type = 'button';
        guideButton.className = 'factor-guide-link';
        guideButton.dataset.openGuide = conditionId;
        guideButton.textContent = 'Learn about this topic →';
        chip.append(label, value, guideButton);
        return chip;
      });
      chipsContainer.replaceChildren(...chips);
    }

    // ── Hero Score Card ──────────────────────────────────────────────
    const heroCard = document.getElementById('result-score-hero');
    const heroNumber = document.getElementById('hero-score-number');
    const heroBand = document.getElementById('hero-score-band');
    const heroIcon = document.getElementById('hero-score-icon');
    const heroCondName = document.getElementById('hero-score-condition-name');
    const heroRingFill = document.getElementById('hero-ring-fill');
    const heroRingLabel = document.getElementById('hero-ring-label');
    if (heroCard) {
      const cond = HealthConditions[conditionId];
      const score = Number.isFinite(Number(pred.riskScore)) ? Math.round(Number(pred.riskScore)) : 0;
      const rawLevel = pred.riskLevel || '';
      const bandClass = rawLevel.toLowerCase().includes('high') ? 'band-high'
        : rawLevel.toLowerCase().includes('moderate') ? 'band-moderate' : 'band-low';
      const bandText = rawLevel.toLowerCase().includes('high') ? 'Higher demo score'
        : rawLevel.toLowerCase().includes('moderate') ? 'Middle demo score' : 'Lower demo score';
      const ringColor = bandClass === 'band-high' ? '#ef4444'
        : bandClass === 'band-moderate' ? '#f59e0b' : '#22c55e';
      const circumference = 314; // 2 * pi * 50
      const offset = circumference - (score / 100) * circumference;

      if (heroIcon) heroIcon.textContent = cond?.icon || '🩺';
      if (heroCondName) heroCondName.textContent = cond?.title || 'Assessment';
      if (heroNumber) {
        heroNumber.textContent = String(score);
        heroNumber.style.color = ringColor;
      }
      if (heroBand) {
        heroBand.textContent = bandText;
        heroBand.className = `hero-score-band-badge ${bandClass}`;
      }
      if (heroRingFill) {
        heroRingFill.style.stroke = ringColor;
        heroRingFill.style.strokeDashoffset = String(offset);
      }
      if (heroRingLabel) heroRingLabel.textContent = String(score);
      heroCard.hidden = false;
    }

    // Unhide all print buttons now that we have results
    document.querySelectorAll('.btn-print-report').forEach(b => { b.hidden = false; });

    // Render Charts
    HealthCharts.renderFactorsChart(pred.factors, conditionId, Boolean(pred.primaryModel), data);
    this.renderComorbidityWatch(conditionId, data);

    // Setup and render the local rule-based What-If demo.
    this.initWhatIfForAssessment(conditionId, data);
  },

  openGuide(conditionId) {
    const validCondition = HealthConditions[conditionId] ? conditionId : 'heart';
    this.currentGuideCondition = validCondition;
    document.querySelectorAll('.guide-pill').forEach(button => {
      const selected = button.getAttribute('data-guide-condition') === validCondition;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    document.querySelectorAll('.guide-panel').forEach(panel => {
      panel.classList.toggle('active', panel.id === `guide-panel-${validCondition}`);
    });
    this.switchTab('guide');
  },

  renderComorbidityWatch(conditionId, data) {
    const card = document.getElementById('comorbidity-watch-card');
    const grid = document.getElementById('comorbidity-watch-grid');
    const summary = document.getElementById('comorbidity-watch-summary');
    if (!card || !grid) return;

    const relatedAreas = {
      diabetes: [
        ['kidney', 'Persistent high blood sugar is associated with kidney health risks over time. This form does not estimate kidney function.'],
        ['heart', 'Some factors linked with diabetes may also relate to heart and blood vessel health. This is not a heart-risk estimate.']
      ],
      heart: [
        ['hypertension', 'Blood pressure is important to monitor for heart and blood vessel health.'],
        ['stroke', 'Some factors linked with heart and blood vessel health also matter for stroke prevention. This does not estimate stroke risk.']
      ],
      hypertension: [
        ['kidney', 'Ongoing high blood pressure can affect kidney health; a healthcare professional can review this separately.'],
        ['heart', 'Blood pressure is one factor considered when checking heart and blood vessel health.'],
        ['stroke', 'Blood pressure is an important factor in stroke prevention and should be interpreted with repeat readings.']
      ],
      stroke: [
        ['heart', 'Some factors related to heart and blood vessel health also matter for stroke prevention. This does not calculate heart risk.'],
        ['hypertension', 'Blood pressure is an important factor to monitor when discussing stroke prevention.']
      ],
      kidney: [
        ['hypertension', 'Kidney health and blood pressure can affect each other; this card does not infer a cause.'],
        ['heart', 'Kidney and heart health may share some risk factors; a healthcare professional can review both.']
      ],
      liver: [
        ['diabetes', 'Some liver and metabolic health factors can overlap; this card does not infer diabetes.'],
        ['heart', 'Some blood-sugar-related factors also matter for heart and blood vessel health; consider a separate check if appropriate.']
      ]
    };
    const links = relatedAreas[conditionId] || [];
    if (!links.length) {
      card.hidden = true;
      return;
    }
    const condition = HealthConditions[conditionId];
    const glucose = Number(data.glucose);
    const hba1c = Number(data.hba1c);
    const highBloodSugar = conditionId === 'diabetes'
      && ((Number.isFinite(glucose) && glucose >= 126) || (Number.isFinite(hba1c) && hba1c >= 6.5));
    const systolic = Number(data.systolic);
    const diastolic = Number(data.diastolic);
    const elevatedPressure = ['heart', 'hypertension', 'kidney'].includes(conditionId)
      && ((Number.isFinite(systolic) && systolic >= 130) || (Number.isFinite(diastolic) && diastolic >= 80));

    if (summary) {
      if (highBloodSugar) {
        const reading = Number.isFinite(glucose) && glucose >= 126
          ? `fasting glucose ${glucose} mg/dL`
          : `HbA1c ${hba1c}%`;
        summary.textContent = `Your recorded ${reading} is above a level commonly used to decide whether more checks may be needed. Ongoing high blood sugar can affect kidney and heart health over time; this does not show that either condition is present.`;
      } else if (elevatedPressure) {
        summary.textContent = `Your recorded blood pressure (${data.systolic}/${data.diastolic} mmHg) is above common screening levels. Persistent high readings can be relevant to kidney, heart, and stroke prevention; a single screening is not a diagnosis.`;
      } else {
        summary.textContent = `After your ${condition.title} assessment, these related health areas may be worth discussing. No additional condition has been inferred from this result.`;
      }
    }

    const elements = links.map(([targetId, reason]) => {
      const target = HealthConditions[targetId];
      if (!target) return null;
      const item = document.createElement('article');
      item.className = 'comorbidity-item-card';
      const top = document.createElement('div');
      top.className = 'comorbidity-item-top';
      const name = document.createElement('span');
      name.className = 'comorbidity-cond-name';
      name.textContent = `${target.icon} ${target.title}`;
      const badge = document.createElement('span');
      badge.className = 'comorbidity-level-badge moderate';
      badge.textContent = 'Related area';
      top.append(name, badge);
      const description = document.createElement('p');
      description.className = 'comorbidity-reason-text';
      description.textContent = reason;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'comorbidity-btn-preview';
      button.textContent = `Preview ${target.title} screening →`;
      button.addEventListener('click', () => this.openComorbidityPreview(targetId));
      item.append(top, description, button);
      return item;
    }).filter(Boolean);
    grid.replaceChildren(...elements);
    card.hidden = false;
  },

  openComorbidityPreview(targetConditionId) {
    const sourceCondition = HealthConditions[this.currentAssessmentCondition];
    const sourceData = this.currentData || {};
    const targetCondition = HealthConditions[targetConditionId];
    if (!sourceCondition || !targetCondition) return;

    this.selectCondition(targetConditionId);
    let copied = 0;
    targetCondition.fields.forEach(targetField => {
      const sourceField = sourceCondition.fields.find(field => field.id === targetField.id
        && field.type === targetField.type);
      const value = sourceData[targetField.id];
      const input = document.getElementById(`field-${targetField.id}`);
      if (!sourceField || value === undefined || !input) return;
      if (targetField.type === 'number') {
        const number = Number(value);
        if (!Number.isFinite(number)
          || (targetField.min !== undefined && number < targetField.min)
          || (targetField.max !== undefined && number > targetField.max)) return;
        input.value = String(number);
      } else if (targetField.options.some(option => option.value === value)) {
        input.value = value;
      } else {
        return;
      }
      copied += 1;
    });

    const status = document.getElementById('comorbidity-prefill-status');
    if (status) {
      status.textContent = copied
        ? `${copied} matching value${copied === 1 ? '' : 's'} carried over from your previous form. Complete and review the remaining fields before running a separate screening.`
        : 'No directly matching readings were carried over. Complete this separate screening using your own results.';
      status.hidden = false;
    }
    this.triggerCalculators();
    this.switchTab('assessment');
    document.getElementById('dynamic-health-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  /**
   * Return general next steps that do not treat demo scores as personal medical advice.
   */
  getGeneralGuidance() {
    return {
      diet: [
        'This demo cannot tell you what to eat. Food needs differ from person to person, so ask a healthcare professional before making major changes.'
      ],
      lifestyle: [
        'This demo cannot recommend an exercise plan for you. Ask a healthcare professional what is safe if you have symptoms or concerns.'
      ],
      monitoring: [
        'Show your actual readings and reports to a healthcare professional, who can explain them in context and tell you whether any test should be repeated.',
        'Do not start, stop, or change medicines or treatment because of a demo score.'
      ]
    };
  },

  /**
   * Render the explanation and general next steps.
   */
  renderExplanation(conditionId, pred, aiResult) {
    const cond = HealthConditions[conditionId];
    document.getElementById('expl-condition-icon').textContent = cond.icon;
    document.getElementById('expl-condition-title').textContent = `${cond.title}: understand this demo`;

    const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);

    // Narrative text with markdown bold conversion
    const narrativeEl = document.getElementById('ai-narrative-text');
    if (narrativeEl && typeof aiResult?.narrative === 'string') {
      const formatted = escapeHtml(aiResult.narrative).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      narrativeEl.innerHTML = `<p>${formatted}</p>`;
    }

    // Key insights cards
    const insightsContainer = document.getElementById('ai-insights-grid');
    if (insightsContainer && aiResult.keyTakeaways) {
      insightsContainer.innerHTML = aiResult.keyTakeaways.map(item => `
        <div class="insight-box">
          <div class="insight-title"><span style="color: ${cond.themeColor};">🔹</span> ${escapeHtml(item.title)}</div>
          <div class="insight-desc">${escapeHtml(item.text)}</div>
        </div>
      `).join('');
    }

    const guidance = this.getGeneralGuidance();
    const dietList = document.getElementById('rec-dietary-list');
    const lifeList = document.getElementById('rec-lifestyle-list');
    const monitorList = document.getElementById('rec-monitoring-list');

    if (dietList) {
      dietList.innerHTML = guidance.diet.map(r => `
        <li class="rec-item"><span class="rec-icon">🥗</span><span>${r}</span></li>
      `).join('');
    }

    if (lifeList) {
      lifeList.innerHTML = guidance.lifestyle.map(r => `
        <li class="rec-item"><span class="rec-icon">🏃</span><span>${r}</span></li>
      `).join('');
    }

    if (monitorList) {
      monitorList.innerHTML = guidance.monitoring.map(r => `
        <li class="rec-item"><span class="rec-icon">📋</span><span>${r}</span></li>
      `).join('');
    }
  },

  renderPrintableReport() {
    const report = document.getElementById('print-report');
    const condition = HealthConditions[this.currentAssessmentCondition];
    const prediction = this.currentPrediction;
    const explanation = this.currentExplanation;

    if (!report || !condition || !prediction || !this.currentData || !explanation) {
      return false;
    }

    const makeElement = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const addList = (parent, items) => {
      const list = makeElement('ul', 'print-list');
      items.forEach(item => list.appendChild(makeElement('li', '', item)));
      parent.appendChild(list);
    };
    const addSection = (title, content) => {
      const section = makeElement('section', 'print-report-section');
      section.appendChild(makeElement('h2', '', title));
      section.appendChild(content);
      report.appendChild(section);
    };

    report.replaceChildren();

    const header = makeElement('header', 'print-report-header');
    const brand = makeElement('div', 'print-report-brand');
    brand.appendChild(makeElement('span', 'print-report-mark', 'HP'));
    const brandText = makeElement('div');
    brandText.appendChild(makeElement('strong', '', 'HealthPulse AI'));
    brandText.appendChild(makeElement('span', '', 'Personal Health Assessment Summary'));
    brand.appendChild(brandText);
    header.appendChild(brand);
    const generatedAt = new Date();
    header.appendChild(makeElement('time', 'print-report-date', `Generated: ${generatedAt.toLocaleString()}`));
    report.appendChild(header);

    const title = makeElement('div', 'print-report-title');
    title.appendChild(makeElement('p', 'print-report-eyebrow', 'EDUCATIONAL SCREENING REPORT'));
    title.appendChild(makeElement('h1', '', `${condition.title} Advice Sheet`));
    title.appendChild(makeElement('p', 'print-report-subtitle', 'A copy of this educational app’s demonstration output and general guidance.'));
    const assessmentDate = document.getElementById('print-assessment-date')?.value;
    if (assessmentDate) {
      const parsedDate = new Date(`${assessmentDate}T00:00:00`);
      title.appendChild(makeElement('p', 'print-assessment-date-value', `Assessment date: ${parsedDate.toLocaleDateString()}`));
    }
    report.appendChild(title);

    const summary = makeElement('section', 'print-risk-summary');
    const scoreBlock = makeElement('div', 'print-score-block');
    scoreBlock.appendChild(makeElement('span', 'print-report-label', 'Demonstration score'));
    scoreBlock.appendChild(makeElement('strong', 'print-report-score', `${prediction.riskScore} / 100`));
    scoreBlock.appendChild(makeElement('span', 'print-report-risk-level', this.getDemoBandLabel(prediction)));
    summary.appendChild(scoreBlock);
    const summaryDetails = makeElement('div', 'print-summary-details');
    summaryDetails.appendChild(makeElement('p', '', `Assessment: ${condition.title}`));
    summaryDetails.appendChild(makeElement('p', '', prediction.primaryModel
      ? `Example-system percentage: ${prediction.confidence}%. This is not your chance of having an illness.`
      : 'The simple demo score does not calculate a percentage chance of illness.'));
    if (prediction.factors && prediction.factors.length) {
      const largestInputLabel = prediction.primaryModel ? 'Detail the example system gave most weight to' : 'Detail given the most demo points';
      summaryDetails.appendChild(makeElement('p', '', `${largestInputLabel}: ${prediction.factors[0].name} (${prediction.factors[0].value}); this is not a proven cause.`));
    }
    const meter = makeElement('div', 'print-meter');
    const meterLabel = makeElement('span', 'print-report-label', 'Demonstration score meter');
    const meterTrack = makeElement('div', 'print-meter-track');
    const meterFill = makeElement('div', 'print-meter-fill');
    meterFill.style.width = `${Math.max(0, Math.min(100, Number(prediction.riskScore) || 0))}%`;
    meterFill.style.backgroundColor = prediction.badgeClass === 'high' ? '#dc3d4a'
      : prediction.badgeClass === 'moderate' ? '#d58a12' : '#119a6a';
    meterTrack.appendChild(meterFill);
    meter.append(meterLabel, meterTrack);
    summaryDetails.appendChild(meter);
    summary.appendChild(summaryDetails);
    report.appendChild(summary);

    const inputs = makeElement('div', 'print-input-grid');
    condition.fields.forEach(field => {
      const value = this.currentData[field.id];
      const option = field.options && field.options.find(item => item.value === value);
      const valueText = option ? option.label : `${value}${field.unit ? ` ${field.unit}` : ''}`;
      const item = makeElement('div', 'print-input-item');
      item.appendChild(makeElement('span', 'print-report-label', field.label));
      item.appendChild(makeElement('strong', '', valueText));
      inputs.appendChild(item);
    });
    addSection('Details provided', inputs);

    if (prediction.factors && prediction.factors.length) {
      const topFactors = makeElement('div', 'print-findings-grid');
      prediction.factors.slice(0, 3).forEach(factor => {
        const item = makeElement('article', 'print-finding');
        item.appendChild(makeElement('strong', '', factor.name));
        item.appendChild(makeElement('p', '', prediction.primaryModel
          ? `Your answer: ${factor.value} · ${factor.contribution} demo points. This does not show the effect of your answer on your health.`
          : `Your answer: ${factor.value} · ${factor.contribution} demo points. These are not medical measurements.`));
        topFactors.appendChild(item);
      });
      addSection('Details with the most demo points', topFactors);
    }

    if (window.HealthCharts?.factorProfileChartInstance?.toBase64Image) {
      try {
        const chartImgSrc = window.HealthCharts.factorProfileChartInstance.toBase64Image();
        if (chartImgSrc && chartImgSrc.startsWith('data:image/')) {
          const chartWrapper = makeElement('div', 'print-chart-snapshot');
          const img = document.createElement('img');
          img.src = chartImgSrc;
          img.alt = `${condition.title} factor point pattern radar chart`;
          img.style.maxWidth = '340px';
          img.style.height = 'auto';
          img.style.display = 'block';
          img.style.margin = '0 auto';
          chartWrapper.appendChild(img);
          addSection('Visual factor profile snapshot', chartWrapper);
        }
      } catch (_err) {
        // Ignore if chart canvas is unavailable
      }
    }

    const narrative = makeElement('p', 'print-narrative',
      (explanation.narrative || '').replace(/\*\*(.*?)\*\*/g, '$1'));
    addSection('Health Advisor summary', narrative);

    if (explanation.keyTakeaways && explanation.keyTakeaways.length) {
      const findings = makeElement('div', 'print-findings-grid');
      explanation.keyTakeaways.forEach(item => {
        const finding = makeElement('div', 'print-finding');
        finding.appendChild(makeElement('strong', '', item.title));
        finding.appendChild(makeElement('p', '', item.text));
        findings.appendChild(finding);
      });
      addSection('Key findings', findings);
    }

    const recommendations = this.getGeneralGuidance();
    [
      ['Food and drink', recommendations.diet],
      ['Everyday habits and movement', recommendations.lifestyle],
      ['Questions to discuss with a healthcare professional', recommendations.monitoring]
    ].forEach(([heading, items]) => {
      if (items && items.length) {
        const content = makeElement('div', 'print-recommendation');
        addList(content, items);
        addSection(heading, content);
      }
    });

    const notes = makeElement('div', 'print-writing-lines');
    for (let line = 0; line < 4; line += 1) {
      notes.appendChild(makeElement('div', 'print-writing-line'));
    }
    addSection('Notes for your healthcare professional', notes);

    const questions = makeElement('ol', 'doctor-questions-list');
    [
      `How should I interpret my ${prediction.factors?.[0]?.name || 'screening'} result in the context of my health history?`,
      'Should any of these readings or laboratory tests be repeated or confirmed?',
      'What follow-up, monitoring targets, or symptoms should I discuss with you?'
    ].forEach(question => questions.appendChild(makeElement('li', '', question)));
    addSection('Questions to ask a healthcare professional', questions);

    const sigBlock = makeElement('div', 'print-slip-signature-block');
    const sigCol1 = makeElement('div', 'print-sig-col');
    sigCol1.appendChild(makeElement('div', 'print-sig-line'));
    sigCol1.appendChild(makeElement('span', 'print-sig-label', 'Reviewed by / stamp'));
    const sigCol2 = makeElement('div', 'print-sig-col');
    sigCol2.appendChild(makeElement('div', 'print-sig-line'));
    sigCol2.appendChild(makeElement('span', 'print-sig-label', 'Date & Verification'));
    sigBlock.append(sigCol1, sigCol2);
    report.appendChild(sigBlock);

    const disclaimer = makeElement('footer', 'print-report-disclaimer');
    disclaimer.appendChild(makeElement('strong', '', 'Important: educational information only · Inputs are not independently verified'));
    disclaimer.appendChild(makeElement('p', '', explanation.disclaimer ||
      'This educational model output is not a diagnosis or a substitute for professional medical advice. Consult a qualified healthcare professional about symptoms or health concerns.'));
    disclaimer.appendChild(makeElement('p', '', `Summary generated ${generatedAt.toLocaleString()}. Check these values against the original reports with a healthcare professional.`));
    report.appendChild(disclaimer);

    return true;
  },

  /**
   * Render the educational health guide for all six conditions
   */
  renderHealthGuide() {
    const pillContainer = document.getElementById('guide-pills-container');
    const panelsContainer = document.getElementById('guide-panels-container');

    if (!pillContainer || !panelsContainer || !window.HealthGuideData) {
      return;
    }

    const guideData = window.HealthGuideData;
    this.currentGuideCondition = guideData[0].id;

    pillContainer.innerHTML = guideData.map(item => `
      <button type="button" class="guide-pill ${item.id === this.currentGuideCondition ? 'active' : ''}" data-guide-condition="${item.id}" aria-pressed="${item.id === this.currentGuideCondition}" style="--pill-color: ${item.color}">
        <span>${item.icon}</span>
        <span>${item.name}</span>
      </button>
    `).join('');

    panelsContainer.innerHTML = guideData.map((item, index) => `
      <div class="guide-panel ${index === 0 ? 'active' : ''}" id="guide-panel-${item.id}">
        <div class="guide-overview-card" style="--guide-accent: ${item.color};">
          <div class="guide-big-icon">${item.icon}</div>
          <div class="guide-overview-text">
            <span class="guide-tagline">${item.tagline}</span>
            <h3>${item.name}</h3>
            <p>${item.overview}</p>
          </div>
        </div>

        <div class="guide-signs-grid">
          <div class="guide-signs-card info">
            <div class="guide-signs-header">
              <span class="guide-signs-icon">ℹ️</span>
              <span class="guide-signs-title">Key facts</span>
            </div>
            <ul class="guide-signs-list">
              ${item.keyFacts.map(point => `
                <li class="guide-sign-item">
                  <span class="guide-sign-bullet">ℹ️</span>
                  <span>${point}</span>
                </li>
              `).join('')}
            </ul>
          </div>

          <div class="guide-signs-card warn">
            <div class="guide-signs-header">
              <span class="guide-signs-icon">⚠️</span>
              <span class="guide-signs-title">Possible symptoms</span>
            </div>
            <ul class="guide-signs-list">
              ${item.warningSigns.map(sign => `
                <li class="guide-sign-item">
                  <span class="guide-sign-bullet">${sign.icon}</span>
                  <span>${sign.text}</span>
                </li>
              `).join('')}
            </ul>
          </div>

          <div class="guide-signs-card danger">
            <div class="guide-signs-header">
              <span class="guide-signs-icon">🚨</span>
              <span class="guide-signs-title">Danger Signs</span>
            </div>
            <ul class="guide-signs-list">
              ${item.dangerSigns.map(sign => `
                <li class="guide-sign-item">
                  <span class="guide-sign-bullet">${sign.icon}</span>
                  <span>${sign.text}</span>
                </li>
              `).join('')}
            </ul>
          </div>
        </div>

        <div class="guide-risk-factors-section">
          <div class="guide-section-heading">Common Risk Factors</div>
          <div class="guide-risk-factors-grid">
            ${item.riskFactors.map(factor => `
              <div class="guide-risk-factor-chip" style="--guide-accent: ${item.color};">
                <div class="guide-rf-icon">${factor.icon}</div>
                <div class="guide-rf-copy">
                  <div class="guide-rf-label">${factor.label}</div>
                  <div class="guide-rf-desc">${factor.desc}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="guide-bottom-row">
          <div class="guide-did-you-know">
            <div class="guide-section-heading">Practical next steps</div>
            <ul>
              ${item.practicalAdvice.map(advice => `
                <li>
                  <strong>${advice.title}</strong>
                  <span>${advice.text}</span>
                </li>
              `).join('')}
            </ul>
          </div>

          <div class="guide-when-doctor">
            <div class="guide-section-heading">When to seek care</div>
            <div class="guide-doctor-icon">🩺</div>
            <div class="guide-doctor-text">${item.whenToSeeDoctor}</div>
          </div>
        </div>

        <p class="guide-medical-note">General education, not a diagnosis or personal treatment plan. This website cannot examine you or determine whether a symptom is safe. For severe or rapidly worsening symptoms, contact emergency services.</p>
        <div class="guide-sources">
          <strong>Learn more from trusted sources:</strong>
          ${item.sources.map(source => `<a href="${source.url}" target="_blank" rel="noopener noreferrer">${source.label}</a>`).join('')}
        </div>

        <div class="guide-cta-bar" style="--guide-accent: ${item.color};">
          <div class="guide-cta-text">
            <h4>Explore the ${item.name.toLowerCase()} demo</h4>
            <p>Enter readings or load fictional sample values to see how this educational interface works.</p>
          </div>
          <button type="button" class="btn-cta-white" data-jump-tab="assessment" data-select-condition="${item.id}">Open assessment →</button>
        </div>
      </div>
    `).join('');

    pillContainer.querySelectorAll('.guide-pill').forEach(button => {
      button.addEventListener('click', () => {
        const conditionId = button.getAttribute('data-guide-condition');
        this.currentGuideCondition = conditionId;

        pillContainer.querySelectorAll('.guide-pill').forEach(el => {
          const selected = el.getAttribute('data-guide-condition') === conditionId;
          el.classList.toggle('active', selected);
          el.setAttribute('aria-pressed', String(selected));
        });

        panelsContainer.querySelectorAll('.guide-panel').forEach(panel => {
          panel.classList.toggle('active', panel.id === `guide-panel-${conditionId}`);
        });
      });
    });

    panelsContainer.querySelectorAll('[data-jump-tab]').forEach(button => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        const conditionId = button.getAttribute('data-select-condition');
        if (conditionId && window.HealthConditions && window.HealthConditions[conditionId]) {
          this.selectCondition(conditionId);
        }
        const targetTab = button.getAttribute('data-jump-tab');
        this.switchTab(targetTab);
      });
    });
  },

  /**
   * History Log Table
   */
  renderHistory() {
    const allRecords = HealthAPI.getHistory();
    const tableBody = document.getElementById('history-table-body');
    const emptyState = document.getElementById('history-empty-state');
    const storageMessage = document.getElementById('history-storage-message');
    if (storageMessage) {
      const issues = [
        HealthAPI.config.lastHistoryIssue,
        HealthAPI.config.lastHistoryReadIssue,
        HealthAPI.config.lastServerHistoryIssue
      ].filter(Boolean);
      storageMessage.textContent = issues.join(' ');
      storageMessage.hidden = issues.length === 0;
    }
    if (!tableBody) return;

    const filter = document.getElementById('history-condition-filter');
    const conditionId = filter ? filter.value : 'all';
    const list = conditionId === 'all'
      ? allRecords
      : allRecords.filter(record => record.conditionId === conditionId);
    this.renderHistoryTrend(list, conditionId);

    if (allRecords.length === 0 || list.length === 0) {
      tableBody.replaceChildren();
      if (emptyState) {
        emptyState.style.display = 'block';
        emptyState.querySelector('p').textContent = allRecords.length === 0
          ? 'No records yet. Run an assessment to save your first entry.'
          : 'No saved assessments match this condition.';
      }
      return;
    }

    if (emptyState) emptyState.style.display = 'none';
    const rows = list.map((item, index) => {
      const row = document.createElement('tr');
      const idCell = document.createElement('td');
      const idValue = document.createElement('strong');
      idCell.dataset.label = 'Record';
      idValue.textContent = String(index + 1);
      idCell.appendChild(idValue);

      const dateCell = document.createElement('td');
      dateCell.dataset.label = 'Date and time';
      dateCell.textContent = item.date || '—';

      const conditionCell = document.createElement('td');
      conditionCell.dataset.label = 'Condition';
      const conditionName = document.createElement('strong');
      conditionName.textContent = `${item.icon || '🩺'} ${item.conditionTitle || 'Health assessment'}`;
      conditionCell.appendChild(conditionName);

      const scoreCell = document.createElement('td');
      scoreCell.dataset.label = 'Demo score';
      const score = item.score;
      scoreCell.textContent = score !== null
        && score !== undefined
        && score !== ''
        && Number.isFinite(Number(score))
        ? `${score} / 100`
        : '—';

      const riskCell = document.createElement('td');
      riskCell.dataset.label = 'Score band';
      const badge = document.createElement('span');
      const scoreNum = Number(item.score);
      const derivedBadgeClass = ['low', 'moderate', 'high'].includes(item.badgeClass)
        ? item.badgeClass
        : (scoreNum >= 65 ? 'high' : scoreNum >= 30 ? 'moderate' : 'low');
      badge.className = `risk-level-badge ${derivedBadgeClass}`;
      const savedBandLabels = {
        'High Risk': 'Higher demo score',
        'Moderate Risk': 'Middle demo score',
        'Low Risk': 'Lower demo score',
        'Higher demo score': 'Higher demo score',
        'Middle demo score': 'Middle demo score',
        'Lower demo score': 'Lower demo score'
      };
      badge.textContent = savedBandLabels[item.level]
        || (derivedBadgeClass === 'high' ? 'Higher demo score' : derivedBadgeClass === 'moderate' ? 'Middle demo score' : 'Lower demo score');
      riskCell.appendChild(badge);

      const detailsCell = document.createElement('td');
      detailsCell.dataset.label = 'Entered readings';
      if (item.input && typeof item.input === 'object') {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        const values = document.createElement('dl');
        values.className = 'history-reading-list';
        const fields = HealthConditions[item.conditionId]?.fields || [];
        const savedFields = fields.filter(field => (
          Object.hasOwn(item.input, field.id)
          && item.input[field.id] !== undefined
          && item.input[field.id] !== null
          && item.input[field.id] !== ''
        ));
        if (savedFields.length === 0) {
          detailsCell.textContent = 'No readings were saved with this record.';
        } else {
          summary.textContent = `Show ${savedFields.length} saved reading${savedFields.length === 1 ? '' : 's'}`;
          savedFields.forEach(field => {
            const term = document.createElement('dt');
            term.textContent = field.label;
            const definition = document.createElement('dd');
            const option = field.options?.find(candidate => candidate.value === item.input[field.id]);
            definition.textContent = `${option ? option.label : item.input[field.id]}${!option && field.unit ? ` ${field.unit}` : ''}`;
            values.append(term, definition);
          });
          details.append(summary, values);
          detailsCell.appendChild(details);
        }
      } else {
        detailsCell.textContent = 'Not saved for this older record';
      }

      const actionCell = document.createElement('td');
      actionCell.dataset.label = 'Action';
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'btn btn-sm btn-secondary history-delete-button';
      deleteButton.dataset.deleteHistoryId = item.id || '';
      deleteButton.textContent = 'Delete';
      deleteButton.setAttribute('aria-label', `Delete record ${index + 1}`);
      actionCell.appendChild(deleteButton);

      row.append(idCell, dateCell, conditionCell, scoreCell, riskCell, detailsCell, actionCell);
      return row;
    });
    tableBody.replaceChildren(...rows);
  },

  setupHistoryActions() {
    const filter = document.getElementById('history-condition-filter');
    if (filter) {
      const options = [
        new Option('All conditions', 'all'),
        ...Object.values(HealthConditions).map(condition => new Option(condition.title, condition.id))
      ];
      filter.replaceChildren(...options);
      filter.addEventListener('change', () => this.renderHistory());
    }

    const tableBody = document.getElementById('history-table-body');
    if (tableBody) {
      tableBody.addEventListener('click', async event => {
        const button = event.target.closest('[data-delete-history-id]');
        if (!button) return;
        const recordId = button.dataset.deleteHistoryId;
        if (!recordId) return;
        const record = HealthAPI.getHistory().find(item => item.id === recordId);
        const scope = record?.serverRecordId
          ? 'this browser and its saved copy on the website'
          : 'this browser';
        const legacyNotice = record && !record.serverRecordId
          ? ' Older server records without a link are removed with Clear All.'
          : '';
        if (!window.confirm(`Delete this saved assessment from ${scope}?${legacyNotice}`)) return;
        try {
          await HealthAPI.deleteHistoryRecord(recordId);
          this.renderHistory();
        } catch (err) {
          this.renderHistory();
          window.alert(err.message || HealthAPI.config.lastHistoryIssue || 'This assessment could not be deleted.');
        }
      });
    }

    const exportButton = document.getElementById('btn-export-history');
    if (exportButton) {
      exportButton.addEventListener('click', () => this.exportHistory());
    }

    const btn = document.getElementById('btn-clear-history');
    if (btn) {
      btn.addEventListener('click', async () => {
        const prompt = HealthAPI.config.serverHistoryAvailable === false
          ? 'Delete all saved results from this browser? This cannot be undone.'
          : 'Delete all saved results from this browser and the website? This cannot be undone.';
        if (!window.confirm(prompt)) return;
        await HealthAPI.clearHistory();
        this.renderHistory();
        const issues = [HealthAPI.config.lastHistoryIssue, HealthAPI.config.lastServerHistoryIssue].filter(Boolean);
        if (issues.length) window.alert(issues.join(' '));
      });
    }
  },

  renderHistoryTrend(records, conditionId) {
    const title = document.getElementById('history-trend-title');
    const count = document.getElementById('history-record-count');
    const empty = document.getElementById('history-trend-empty');
    const hasSelectedCondition = conditionId !== 'all';
    const conditionTitle = conditionId === 'all'
      ? 'All conditions'
      : HealthConditions[conditionId]?.title || 'Selected condition';
    if (title) {
      title.textContent = hasSelectedCondition
        ? `📈 ${conditionTitle} demo score history`
        : '📈 Select a condition to compare demo scores';
    }
    if (count) count.textContent = `${records.length} saved assessment${records.length === 1 ? '' : 's'}`;
    if (empty) {
      empty.textContent = !hasSelectedCondition
        ? 'Demo scores from different conditions are not directly comparable. Choose one condition to view its trend.'
        : 'Run more than one assessment for this condition to see a comparison trend.';
      empty.hidden = hasSelectedCondition && records.length > 1;
    }
    if (window.HealthCharts) {
      HealthCharts.renderHistoryTrend(hasSelectedCondition ? records : []);
    }
  },

  exportHistory() {
    const filter = document.getElementById('history-condition-filter');
    const conditionId = filter ? filter.value : 'all';
    const records = HealthAPI.getHistory().filter(record => conditionId === 'all' || record.conditionId === conditionId);
    if (records.length === 0) {
      window.alert('There are no saved assessments to export for this selection.');
      return;
    }

    const blob = new Blob([JSON.stringify({
      exportedAt: new Date().toISOString(),
      educationalNotice: 'These are educational model demo scores, not diagnoses or proof of health change.',
      records
    }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `healthpulse-assessments-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  setupBackendToggle() {
    const btn = document.getElementById('backend-toggle-btn');
    const text = document.getElementById('backend-status-text');
    const dot = document.getElementById('backend-status-dot');
    if (!btn) return;

    let backendConnected = false;
    let availableModels = 0;
    let supportsPartialInputImputation = false;
    let predictionUnavailable = false;
    const updateStatus = (checking = false) => {
      if (checking) {
        text.textContent = 'Checking result options…';
        dot.className = 'status-dot simulated';
      } else if (this.backendModeTouched && !HealthAPI.config.useBackend) {
        text.textContent = 'Using simple demo score';
        dot.className = 'status-dot simulated';
      } else if (HealthAPI.config.useBackend && predictionUnavailable) {
        text.textContent = 'Using simple demo score';
        dot.className = 'status-dot simulated';
      } else if (backendConnected && availableModels === 0) {
        text.textContent = 'Using simple demo score';
        dot.className = 'status-dot simulated';
      } else if (HealthAPI.config.useBackend && backendConnected && availableModels > 0
          && !supportsPartialInputImputation) {
        text.textContent = 'Using simple demo score';
        dot.className = 'status-dot simulated';
      } else if (HealthAPI.config.useBackend && backendConnected && availableModels > 0) {
        text.textContent = 'Using trained demo score';
        dot.className = 'status-dot';
      } else if (!backendConnected && !this.backendModeTouched) {
        text.textContent = 'Using simple demo score';
        dot.className = 'status-dot simulated';
      } else if (HealthAPI.config.useBackend) {
        text.textContent = 'Using simple demo score';
        dot.className = 'status-dot simulated';
      } else {
        text.textContent = 'Using simple demo score';
        dot.className = 'status-dot simulated';
      }
      btn.setAttribute('aria-pressed', String(HealthAPI.config.useBackend));
      if (checking) {
        btn.title = 'The site has two ways to make a demo score. Both use made-up examples and neither gives medical advice.';
      } else if (HealthAPI.config.useBackend && predictionUnavailable) {
        btn.title = 'This result used a simple demo score because the trained demo was unavailable.';
      } else if (HealthAPI.config.useBackend && backendConnected && availableModels > 0
          && !supportsPartialInputImputation) {
        btn.title = 'The trained demo needs an updated website service to use missing answers.';
      } else if (HealthAPI.config.useBackend && backendConnected && availableModels > 0) {
        btn.title = 'Click to switch to the simple demo score. The other demo uses made-up examples.';
      } else if (backendConnected) {
        btn.title = 'The trained demo is unavailable. The simple demo score is still available.';
      } else if (HealthAPI.config.useBackend) {
        btn.title = 'The trained demo is unavailable. The simple demo score is still available.';
      } else {
        btn.title = 'Click to switch to the other demo score. It uses made-up examples.';
      }
    };
    this.setBackendPredictionStatus = unavailable => {
      predictionUnavailable = Boolean(unavailable);
      updateStatus();
    };

    const markOffline = (titleMessage = '') => {
      backendConnected = false;
      if (!this.backendModeTouched) {
        HealthAPI.setBackendMode(false);
      }
      if (titleMessage) btn.title = titleMessage;
      updateStatus();
    };

    const checkBackendHealth = () => {
      if (!navigator.onLine) {
        markOffline();
        return;
      }

      updateStatus(true);
      HealthAPI.request('/health', {})
        .then(res => {
          if (!res.ok) throw new Error(`Flask health check returned HTTP ${res.status}.`);
          return res.json();
        })
        .then(data => {
          backendConnected = true;
          availableModels = Array.isArray(data.loaded_conditions) ? data.loaded_conditions.length : 0;
          supportsPartialInputImputation = data.capabilities?.partial_input_imputation === true;
          if (typeof data.capabilities?.server_history === 'boolean') {
            HealthAPI.config.serverHistoryAvailable = data.capabilities.server_history;
          }
          if (!this.backendModeTouched) {
            HealthAPI.setBackendMode(availableModels > 0);
          }
          updateStatus();
        })
        .catch(() => {
          markOffline('The simple demo score works without the website service. Start it to use the trained demo.');
        });
    };

    // Check backend health asynchronously on startup and react to mobile network changes
    checkBackendHealth();
    window.addEventListener('online', () => checkBackendHealth());
    window.addEventListener('offline', () => markOffline());

    btn.addEventListener('click', () => {
      this.backendModeTouched = true;
      const next = !HealthAPI.config.useBackend;
      HealthAPI.setBackendMode(next);
      updateStatus();
    });
  },

  setupPrintActions() {
    document.querySelectorAll('.btn-print-report').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!this.renderPrintableReport()) {
          window.alert('Run an assessment first to create your educational summary.');
          return;
        }
        const originalTitle = document.title;
        const conditionTitle = HealthConditions[this.currentAssessmentCondition]?.title || 'Health';
        document.title = `HealthPulse_${conditionTitle.replace(/[^a-z0-9]+/gi, '_')}_Educational_Summary`;
        window.addEventListener('afterprint', () => {
          document.title = originalTitle;
        }, { once: true });
        window.print();
      });
    });
  },

  /* ==========================================================================
   * 1. THEME CONTROLLER (Dark / Light Mode)
   * ========================================================================== */
  setupTheme() {
    let savedTheme = null;
    try {
      savedTheme = localStorage.getItem('pbl_theme');
    } catch (error) {
      console.warn('Theme preference could not be read from browser storage.', error);
    }
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)');
    this.hasSavedThemePreference = savedTheme === 'dark' || savedTheme === 'light';
    const initialTheme = this.hasSavedThemePreference
      ? savedTheme
      : (prefersDark?.matches ? 'dark' : 'light');
    this.setTheme(initialTheme, false);

    const toggleBtn = document.getElementById('theme-toggle-btn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme') || 'light';
        const next = current === 'dark' ? 'light' : 'dark';
        this.setTheme(next);
      });
    }
    prefersDark?.addEventListener?.('change', event => {
      if (!this.hasSavedThemePreference) {
        this.setTheme(event.matches ? 'dark' : 'light', false);
      }
    });
  },

  setTheme(theme, persist = true) {
    if (theme !== 'dark' && theme !== 'light') return;
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
    if (persist) {
      this.hasSavedThemePreference = true;
      try {
        localStorage.setItem('pbl_theme', theme);
      } catch (error) {
        console.warn('Theme preference could not be saved in browser storage.', error);
      }
    }
    const icon = document.getElementById('theme-toggle-icon');
    if (icon) {
      icon.textContent = theme === 'dark' ? '☀️' : '🌙';
    }
    const toggleBtn = document.getElementById('theme-toggle-btn');
    if (toggleBtn) {
      const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
      toggleBtn.setAttribute('title', label);
      toggleBtn.setAttribute('aria-label', label);
      toggleBtn.setAttribute('aria-pressed', String(theme === 'dark'));
    }
    window.HealthCharts?.refreshVisibleThemeCharts?.();
  },

  /* ==========================================================================
   * 2. INPUT SCENARIO COMPARISON
   * ========================================================================== */
  getWhatIfFieldIds(conditionId) {
    const fieldsByCondition = {
      heart: ['age', 'systolic', 'diastolic', 'cholesterol', 'chestPain', 'stDepression', 'exerciseAngina', 'smoking', 'familyHistory'],
      diabetes: ['height', 'weight', 'glucose', 'hba1c', 'symptoms', 'activity', 'familyHistory'],
      hypertension: ['systolic', 'diastolic', 'saltIntake', 'stress', 'sleepHours', 'heartRate', 'familyHistory'],
      stroke: ['age', 'hypertension', 'heartDisease', 'avgGlucose', 'bmi', 'smoking', 'numbness'],
      kidney: ['creatinine', 'bun', 'albumin', 'systolic', 'edema', 'hasDiabetes'],
      liver: ['totalBilirubin', 'alt', 'ast', 'alcohol', 'jaundice']
    };
    return fieldsByCondition[conditionId] || [];
  },

  formatWhatIfValue(field, value) {
    if (field?.type === 'select') {
      return field.options?.find(option => String(option.value) === String(value))?.label || String(value);
    }
    const number = Number(value);
    const formatted = Number.isFinite(number)
      ? (Number.isInteger(number) ? String(number) : String(Number(number.toFixed(2))))
      : String(value);
    return field?.unit ? `${formatted} ${field.unit}` : formatted;
  },

  setupWhatIfSimulator() {
    const toggleButton = document.getElementById('what-if-header-toggle');
    const toggleLabel = document.getElementById('what-if-toggle-label');
    const content = document.getElementById('what-if-content');
    const resetButton = document.getElementById('btn-what-if-reset');

    if (toggleButton && content && toggleButton.dataset.bound !== 'true') {
      toggleButton.dataset.bound = 'true';
      toggleButton.addEventListener('click', () => {
        const open = content.hidden;
        content.hidden = !open;
        toggleButton.setAttribute('aria-expanded', String(open));
        toggleButton.setAttribute('aria-label', open ? 'Close input scenario tool' : 'Open input scenario tool');
        if (toggleLabel) toggleLabel.textContent = open ? 'Hide input changes' : 'Explore input changes';
      });
    }

    if (resetButton && resetButton.dataset.bound !== 'true') {
      resetButton.dataset.bound = 'true';
      resetButton.addEventListener('click', () => this.resetWhatIfSimulator());
    }
  },

  initWhatIfForAssessment(conditionId, baselineData) {
    const controlsContainer = document.getElementById('what-if-controls');
    const content = document.getElementById('what-if-content');
    const toggleButton = document.getElementById('what-if-header-toggle');
    const toggleLabel = document.getElementById('what-if-toggle-label');
    const resetButton = document.getElementById('btn-what-if-reset');
    if (!controlsContainer || !HealthRules || !HealthConditions[conditionId]) return;

    this.currentAssessmentCondition = conditionId;
    this.whatIfBaselineData = { ...baselineData };
    if (content) content.hidden = true;
    if (toggleButton) {
      toggleButton.disabled = false;
      toggleButton.setAttribute('aria-expanded', 'false');
      toggleButton.setAttribute('aria-label', 'Open input scenario tool');
    }
    if (resetButton) resetButton.disabled = false;
    if (toggleLabel) toggleLabel.textContent = 'Explore input changes';

    this.renderWhatIfControls(conditionId, this.whatIfBaselineData);
    this.updateWhatIfSimulation(conditionId, this.whatIfBaselineData);
  },

  renderWhatIfControls(conditionId, baselineData) {
    const container = document.getElementById('what-if-controls');
    const condition = HealthConditions[conditionId];
    if (!container || !condition) return;

    container.replaceChildren();
    const scenarioIds = new Set(this.getWhatIfFieldIds(conditionId));
    const fields = condition.fields.filter(field => scenarioIds.has(field.id));
    fields.forEach(field => {
      const baselineValue = baselineData[field.id];
      const card = document.createElement('div');
      card.className = 'what-if-control-group';

      const header = document.createElement('div');
      header.className = 'what-if-control-header';
      const label = document.createElement('label');
      label.className = 'what-if-control-label';
      label.htmlFor = `what-if-field-${field.id}`;
      label.textContent = field.label;
      const value = document.createElement('output');
      value.className = 'what-if-control-val';
      value.id = `what-if-value-${field.id}`;
      header.append(label, value);

      const submitted = document.createElement('p');
      submitted.className = 'what-if-control-original';
      submitted.id = `what-if-baseline-${field.id}`;
      submitted.textContent = `Submitted: ${this.formatWhatIfValue(field, baselineValue)}`;

      let input;
      if (field.type === 'select') {
        input = document.createElement('select');
        input.className = 'what-if-select';
        field.options.forEach(option => {
          const optionElement = document.createElement('option');
          optionElement.value = option.value;
          optionElement.textContent = option.label;
          input.appendChild(optionElement);
        });
        input.value = String(baselineValue);
      } else {
        input = document.createElement('input');
        input.type = 'range';
        input.className = 'what-if-slider';
        input.min = field.min;
        input.max = field.max;
        input.step = field.step || 1;
        input.value = baselineValue;
      }
      input.id = `what-if-field-${field.id}`;
      input.dataset.scenarioField = field.id;
      input.setAttribute('aria-describedby', submitted.id);
      input.setAttribute('aria-label', `${field.label}, hypothetical scenario value`);
      value.textContent = `Scenario: ${this.formatWhatIfValue(field, baselineValue)}`;

      const update = () => this.updateWhatIfSimulation(conditionId, baselineData);
      input.addEventListener(field.type === 'select' ? 'change' : 'input', update);
      card.append(header, submitted, input);
      container.appendChild(card);
    });

    if (fields.length === 0) {
      const message = document.createElement('p');
      message.className = 'what-if-empty';
      message.textContent = 'There are no supported local-rule inputs for this assessment.';
      container.appendChild(message);
    }
  },

  updateWhatIfSimulation(conditionId, baselineData) {
    if (!baselineData || !HealthRules || !HealthConditions[conditionId]) return;

    const condition = HealthConditions[conditionId];
    const fieldsById = new Map(condition.fields.map(field => [field.id, field]));
    const scenarioData = { ...baselineData };
    const changedInputs = [];
    document.querySelectorAll('#what-if-controls [data-scenario-field]').forEach(input => {
      const fieldId = input.dataset.scenarioField;
      const field = fieldsById.get(fieldId);
      if (!field) return;
      const value = field.type === 'number' ? Number(input.value) : input.value;
      scenarioData[fieldId] = value;

      const output = document.getElementById(`what-if-value-${fieldId}`);
      if (output) output.textContent = `Scenario: ${this.formatWhatIfValue(field, value)}`;
      if (String(value) !== String(baselineData[fieldId])) {
        changedInputs.push({ field, baseline: baselineData[fieldId], value });
      }
    });

    const baselineResult = HealthRules.evaluateCondition(conditionId, baselineData);
    const scenarioResult = HealthRules.evaluateCondition(conditionId, scenarioData);
    const scoreChange = scenarioResult.riskScore - baselineResult.riskScore;
    const originalScoreEl = document.getElementById('what-if-orig-score');
    const scenarioScoreEl = document.getElementById('what-if-sim-score');
    const deltaBadge = document.getElementById('what-if-delta-badge');
    const summary = document.getElementById('what-if-summary-text');
    const changeList = document.getElementById('what-if-change-list');
    const factorList = document.getElementById('what-if-factor-list');

    if (originalScoreEl) {
      originalScoreEl.textContent = `${baselineResult.riskScore} / 100`;
      originalScoreEl.className = 'what-if-score-num current';
    }
    if (scenarioScoreEl) {
      scenarioScoreEl.textContent = `${scenarioResult.riskScore} / 100`;
      scenarioScoreEl.className = 'what-if-score-num simulated';
    }

    if (deltaBadge) {
      if (changedInputs.length === 0) {
        deltaBadge.textContent = 'No scenario changes';
      } else if (scoreChange < 0) {
        deltaBadge.textContent = `Demo score: ${Math.abs(scoreChange)} points lower`;
      } else if (scoreChange > 0) {
        deltaBadge.textContent = `Demo score: ${scoreChange} points higher`;
      } else {
        deltaBadge.textContent = 'Demo score unchanged';
      }
      deltaBadge.className = 'what-if-delta-badge';
    }

    if (summary) {
      summary.textContent = changedInputs.length === 0
        ? "Change an input to compare it with your submitted values. The result uses only this app's local demonstration rules."
        : "This score is recalculated from the edited inputs using this app's local demonstration rules. It is not a prediction of a health outcome or the effect of an intervention.";
    }

    if (changeList) {
      changeList.replaceChildren();
      if (changedInputs.length === 0) {
        const item = document.createElement('li');
        item.textContent = 'No inputs changed.';
        changeList.appendChild(item);
      } else {
        changedInputs.forEach(change => {
          const item = document.createElement('li');
          item.textContent = `${change.field.label}: ${this.formatWhatIfValue(change.field, change.baseline)} -> ${this.formatWhatIfValue(change.field, change.value)}`;
          changeList.appendChild(item);
        });
      }
    }

    if (factorList) {
      factorList.replaceChildren();
      const baselineContributions = new Map((baselineResult.factors || []).map(factor => [factor.name, Number(factor.contribution) || 0]));
      const changedFactors = (scenarioResult.factors || [])
        .map(factor => ({
          name: factor.name,
          difference: (Number(factor.contribution) || 0) - (baselineContributions.get(factor.name) || 0)
        }))
        .filter(factor => factor.difference !== 0);
      if (changedFactors.length === 0) {
        const item = document.createElement('li');
        item.textContent = changedInputs.length === 0
          ? 'Adjust an input to see which rule points change.'
          : 'These values did not cross a point band in the local rules.';
        factorList.appendChild(item);
      } else {
        changedFactors.forEach(factor => {
          const item = document.createElement('li');
          const amount = Math.abs(factor.difference);
          const direction = factor.difference < 0 ? 'fewer' : 'more';
          item.textContent = `${factor.name}: ${amount} ${amount === 1 ? 'point' : 'points'} ${direction}`;
          factorList.appendChild(item);
        });
      }
    }
  },

  resetWhatIfSimulator() {
    if (!this.currentAssessmentCondition || !this.whatIfBaselineData) return;
    this.renderWhatIfControls(this.currentAssessmentCondition, this.whatIfBaselineData);
    this.updateWhatIfSimulation(this.currentAssessmentCondition, this.whatIfBaselineData);
  },

  /* ==========================================================================
   * 4. MEDICAL REPORT UPLOAD & EXTRACTION CONTROLLER
   * ========================================================================== */
  clearAutoFilledFields() {
    document.querySelectorAll('.field-auto-filled').forEach(input => {
      if (input.value === input.dataset.autoFilledValue) {
        input.value = input.dataset.autoFilledPrevious || '';
      }
      delete input.dataset.autoFilledValue;
      delete input.dataset.autoFilledPrevious;
      input.classList.remove('field-auto-filled', 'field-highlight-extracted');
      input.closest('.form-group')?.querySelector('.auto-filled-badge')?.remove();
    });
  },

  setupReportUpload() {
    const dropzone = document.getElementById('report-dropzone');
    const fileInput = document.getElementById('report-file-input');
    const browseBtn = document.getElementById('btn-browse-report');
    const clearBtn = document.getElementById('btn-close-upload');

    if (!dropzone || !fileInput) return;

    // 1. File picker triggers
    dropzone.addEventListener('click', (e) => {
      if (e.target === fileInput || browseBtn?.contains(e.target)) return;
      fileInput.click();
    });

    if (browseBtn) {
      browseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
      });
    }

    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) {
        this.processUploadedReport(fileInput.files[0]);
      }
    });

    // 2. Drag & Drop events
    ['dragenter', 'dragover'].forEach(eventName => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('dragover');
      });
    });

    dropzone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      if (dt && dt.files && dt.files[0]) {
        this.processUploadedReport(dt.files[0]);
      }
    });

    // 3. Clear button
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this.clearUploadedReport();
      });
    }

    // 4. Sample Report Buttons
    document.querySelectorAll('.btn-sample-report').forEach(btn => {
      btn.addEventListener('click', () => {
        const sampleKey = btn.getAttribute('data-sample');
        this.loadSampleReport(sampleKey);
      });
    });
  },

  async checkScannerStatus() {
    const statusEl = document.getElementById('scanner-connection-status');
    const dotEl = document.getElementById('modal-status-dot');
    const modalTextEl = document.getElementById('modal-gemini-status-text');
    const configureButton = document.getElementById('btn-open-gemini-modal');
    const offlineBanner = document.getElementById('scanner-offline-banner');
    const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
    if (configureButton) configureButton.hidden = !isLocalHost;

    try {
      const status = await HealthAPI.getGeminiStatus();
      if (offlineBanner) offlineBanner.hidden = true;
      if (statusEl) {
        statusEl.textContent = status.configured
        ? 'Report reader is ready.'
        : isLocalHost
          ? 'Report reading needs a Google AI key. Set it up here to use this feature.'
          : 'Report reading is not set up yet. Please contact the website owner.';
        statusEl.dataset.state = status.configured ? 'ready' : 'warning';
      }
      if (dotEl) dotEl.className = `status-dot ${status.configured ? 'active' : 'warning'}`;
      if (modalTextEl) {
        modalTextEl.textContent = status.configured
          ? 'A Google AI key is set up for this run.'
          : 'No Google AI key is set up.';
      }
    } catch (_error) {
      if (offlineBanner) offlineBanner.hidden = false;
      if (statusEl) {
        statusEl.textContent = 'The report reader is not running. Start the website service to use it.';
        statusEl.dataset.state = 'offline';
      }
      if (dotEl) dotEl.className = 'status-dot';
      if (modalTextEl) modalTextEl.textContent = 'The website service is not available.';
    }
  },


  /* ==========================================================================
   * VOICE-ASSISTED CLINICAL FORM INPUT (Web Speech API)
   * ========================================================================== */
  normalizeSpokenNumbers(text) {
    if (!text || typeof text !== 'string') return '';
    let s = text.toLowerCase()
      .replace(/(\d+)\s*[\/|\\]\s*(\d+)/g, '$1 over $2')
      .replace(/\b(point|dot)\b/g, '.');

    const small = {
      zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
      ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
      seventeen: 17, eighteen: 18, nineteen: 19
    };
    const tens = {
      twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90
    };

    // 1. Compound tens + small: "eighty five" -> 85
    for (const [tName, tVal] of Object.entries(tens)) {
      for (const [sName, sVal] of Object.entries(small)) {
        if (sVal < 10) {
          s = s.replace(new RegExp(`\\b${tName}\\s+${sName}\\b`, 'g'), String(tVal + sVal));
        }
      }
    }

    // 2. "one twenty" / "one hundred twenty" -> 120
    for (const [tName, tVal] of Object.entries(tens)) {
      s = s.replace(new RegExp(`\\bone\\s+(?:hundred\\s+)?${tName}\\b`, 'g'), String(100 + tVal));
    }

    // 3. "one hundred ten" / "one hundred and ten" -> 110
    for (const [sName, sVal] of Object.entries(small)) {
      s = s.replace(new RegExp(`\\bone\\s+hundred\\s+(?:and\\s+)?${sName}\\b`, 'g'), String(100 + sVal));
    }

    // 4. Standalone tens: "eighty" -> 80
    for (const [tName, tVal] of Object.entries(tens)) {
      s = s.replace(new RegExp(`\\b${tName}\\b`, 'g'), String(tVal));
    }

    // 5. Standalone small: "five" -> 5
    for (const [sName, sVal] of Object.entries(small)) {
      s = s.replace(new RegExp(`\\b${sName}\\b`, 'g'), String(sVal));
    }

    // 6. Re-stitch decimals like "5 . 8" -> "5.8"
    s = s.replace(/(\d+)\s*\.\s*(\d+)/g, '$1.$2');

    return s;
  },

  setupVoiceAssistant() {
    const voiceBtn = document.getElementById('btn-voice-input');
    const panel = document.getElementById('voice-listening-panel');
    const stopBtn = document.getElementById('btn-voice-stop');
    const applyBtn = document.getElementById('btn-voice-apply');
    const liveText = document.getElementById('voice-live-text');
    const chipsEl = document.getElementById('voice-detected-chips');
    const heading = document.getElementById('voice-status-heading');
    const manualInput = document.getElementById('voice-manual-input');
    const manualApplyBtn = document.getElementById('btn-voice-manual-apply');
    if (!voiceBtn) return;

    // Manual test input handler (works anywhere, anytime, without microphone requirements)
    const handleManualSubmit = () => {
      const text = (manualInput?.value || '').trim();
      if (!text) return;
      this.handleVoiceTranscript(text);
    };
    manualApplyBtn?.addEventListener('click', handleManualSubmit);
    manualInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleManualSubmit();
      }
    });

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const isFileProtocol = window.location.protocol === 'file:';

    let recognition = null;
    let isListening = false;
    let latestTranscript = '';
    let lastProcessedTranscript = '';

    const stopListening = (applyCurrent = false) => {
      if (recognition && isListening) {
        try { recognition.stop(); } catch (_) {}
      }
      isListening = false;
      voiceBtn.classList.remove('listening');
      if (applyCurrent && latestTranscript && latestTranscript !== lastProcessedTranscript) {
        lastProcessedTranscript = latestTranscript;
        this.handleVoiceTranscript(latestTranscript);
      }
    };

    stopBtn?.addEventListener('click', () => {
      stopListening(false);
      if (panel) panel.hidden = true;
    });

    applyBtn?.addEventListener('click', () => {
      stopListening(true);
    });

    voiceBtn.addEventListener('click', () => {
      if (isListening) {
        stopListening(true);
        return;
      }

      if (panel) panel.hidden = false;

      // Handle browsers without SpeechRecognition or opened via file://
      if (!SpeechRecognition) {
        if (heading) heading.textContent = 'Voice input is not available here';
        if (liveText) liveText.textContent = 'Your browser does not support voice input. You can type or paste your readings below instead.';
        manualInput?.focus();
        return;
      }

      if (isFileProtocol) {
        if (heading) heading.textContent = 'Open the website to use voice input';
        if (liveText) liveText.textContent = 'Voice input is not available when the site is opened directly as a file. Open the site through its local service to use the microphone, or type your readings below.';
        manualInput?.focus();
        return;
      }

      try {
        recognition = new SpeechRecognition();
        // Android Chrome duplicates previous phrases in continuous mode; single-utterance mode is reliable on Android
        const isAndroid = /Android/i.test(navigator.userAgent || '');
        recognition.continuous = !isAndroid;
        recognition.interimResults = true;
        recognition.lang = 'en-US';
        latestTranscript = '';

        recognition.onstart = () => {
          isListening = true;
          voiceBtn.classList.add('listening');
          if (heading) heading.textContent = 'Listening hands-free… (Click "Apply Now" or pause when finished)';
          if (liveText) liveText.textContent = 'Speak numbers clearly, e.g. "Systolic 130, Diastolic 85, Fasting sugar 110, Non-smoker"';
          if (chipsEl) chipsEl.hidden = true;
        };

        recognition.onresult = (event) => {
          let full = '';
          for (let i = 0; i < event.results.length; ++i) {
            full += event.results[i][0].transcript + ' ';
          }
          latestTranscript = full.trim();
          if (liveText) liveText.textContent = `"${latestTranscript}"`;
          if (manualInput) manualInput.value = latestTranscript;
        };

        recognition.onerror = (event) => {
          console.warn('Speech recognition notice:', event.error);
          if (heading) heading.textContent = 'Voice capture paused';
          if (liveText) {
            liveText.textContent = event.error === 'not-allowed'
              ? 'Microphone permission was not granted. Please click the camera/mic icon in your browser address bar to allow microphone access.'
              : `Voice capture stopped (${event.error}). You can test using the text box below.`;
          }
          stopListening(false);
        };

        recognition.onend = () => {
          isListening = false;
          voiceBtn.classList.remove('listening');
          // If speech was captured and not yet processed, parse and fill now!
          if (latestTranscript && latestTranscript !== lastProcessedTranscript) {
            lastProcessedTranscript = latestTranscript;
            this.handleVoiceTranscript(latestTranscript);
          }
        };

        recognition.start();
      } catch (err) {
        console.error('Failed to start speech recognition:', err);
        if (heading) heading.textContent = 'Speech recognition error';
        if (liveText) liveText.textContent = 'Could not access speech recognition service. You can test your spoken phrase using the box below.';
        manualInput?.focus();
      }
    });
  },

  handleVoiceTranscript(transcript) {
    const cond = HealthConditions[this.currentCondition];
    if (!cond) return;

    const heading = document.getElementById('voice-status-heading');
    const chipsEl = document.getElementById('voice-detected-chips');
    const rawNormalized = this.normalizeSpokenNumbers(transcript);
    const t = rawNormalized.toLowerCase();
    const extracted = {};

    // 1. Blood Pressure: "120 over 80", "130/85", "systolic 130 diastolic 85"
    const slashBp = t.match(/\b(\d{2,3})\s*(?:over|\/|by)\s*(\d{2,3})\b/);
    if (slashBp) {
      extracted.systolic = Number(slashBp[1]);
      extracted.diastolic = Number(slashBp[2]);
    } else {
      const sysMatch = t.match(/(?:systolic|upper(?: reading)?|sys)\s*(?:is|:)?\s*(\d{2,3})\b/);
      if (sysMatch) extracted.systolic = Number(sysMatch[1]);
      const diaMatch = t.match(/(?:diastolic|lower(?: reading)?|dia)\s*(?:is|:)?\s*(\d{2,3})\b/);
      if (diaMatch) extracted.diastolic = Number(diaMatch[1]);
    }

    // 2. Glucose / Fasting Sugar
    const glucMatch = t.match(/(?:fasting\s+(?:blood\s+)?sugar|blood\s*sugar|glucose|fbs|sugar|avg\s*glucose|average\s*glucose)\s*(?:is|:)?\s*(\d{2,3})\b/);
    if (glucMatch) {
      const gVal = Number(glucMatch[1]);
      if (cond.fields.some(f => f.id === 'glucose')) extracted.glucose = gVal;
      else if (cond.fields.some(f => f.id === 'avgGlucose')) extracted.avgGlucose = gVal;
    }

    // 3. HbA1c
    const a1cMatch = t.match(/(?:hba1c|a1c|glycated(?: hemoglobin)?)\s*(?:is|:)?\s*(\d+(?:\.\d+)?)\b/);
    if (a1cMatch) extracted.hba1c = Number(a1cMatch[1]);

    // 4. Cholesterol
    const cholMatch = t.match(/(?:cholesterol|serum cholesterol|total cholesterol)\s*(?:is|:)?\s*(\d{2,3})\b/);
    if (cholMatch) extracted.cholesterol = Number(cholMatch[1]);

    // 5. Heart Rate / Pulse
    const hrMatch = t.match(/(?:heart rate|pulse(?: rate)?|resting pulse)\s*(?:is|:)?\s*(\d{2,3})\b/);
    if (hrMatch) {
      const val = Number(hrMatch[1]);
      if (cond.fields.some(f => f.id === 'heartRate')) extracted.heartRate = val;
      else if (cond.fields.some(f => f.id === 'maxHeartRate')) extracted.maxHeartRate = val;
    }

    // 6. Age
    const ageMatch = t.match(/(?:age\s*(?:is|:)?\s*(\d{1,3})|(\d{1,3})\s*years?\s*old)\b/);
    if (ageMatch) extracted.age = Number(ageMatch[1] || ageMatch[2]);

    // 7. Height & Weight
    const hMatch = t.match(/(?:height\s*(?:is|:)?\s*(\d{2,3})|(\d{2,3})\s*(?:cm|centimeters))\b/);
    if (hMatch) extracted.height = Number(hMatch[1] || hMatch[2]);
    const wMatch = t.match(/(?:weight\s*(?:is|:)?\s*(\d{2,3}(?:\.\d+)?)|(\d{2,3}(?:\.\d+)?)\s*(?:kg|kilos|kilograms))\b/);
    if (wMatch) extracted.weight = Number(wMatch[1] || wMatch[2]);

    // 8. Creatinine & BUN
    const creatMatch = t.match(/(?:creatinine|serum creatinine)\s*(?:is|:)?\s*(\d+(?:\.\d+)?)\b/);
    if (creatMatch) extracted.creatinine = Number(creatMatch[1]);
    const bunMatch = t.match(/(?:bun|urea|blood urea nitrogen)\s*(?:is|:)?\s*(\d{1,3})\b/);
    if (bunMatch) extracted.bun = Number(bunMatch[1]);

    // 9. Bilirubin (total & direct)
    const tbMatch = t.match(/(?:total bilirubin|bilirubin)\s*(?:is|:)?\s*(\d+(?:\.\d+)?)\b/);
    if (tbMatch) extracted.totalBilirubin = Number(tbMatch[1]);
    const dbMatch = t.match(/(?:direct bilirubin)\s*(?:is|:)?\s*(\d+(?:\.\d+)?)\b/);
    if (dbMatch) extracted.directBilirubin = Number(dbMatch[1]);

    // 10. ALT & AST
    const altMatch = t.match(/(?:alt|sgpt)\s*(?:is|:)?\s*(\d{1,3})\b/);
    if (altMatch) extracted.alt = Number(altMatch[1]);
    const astMatch = t.match(/(?:ast|sgot)\s*(?:is|:)?\s*(\d{1,3})\b/);
    if (astMatch) extracted.ast = Number(astMatch[1]);

    // 11. Sleep
    const sleepMatch = t.match(/(?:sleep(?: hours)?)\s*(?:is|:)?\s*(\d+(?:\.\d+)?)\b/);
    if (sleepMatch) extracted.sleepHours = Number(sleepMatch[1]);

    // 12. Smoking
    if (t.includes('non-smoker') || t.includes('never smoked') || t.includes('non smoker') || t.includes('do not smoke')) {
      extracted.smoking = 'never';
    } else if (t.includes('former smoker') || t.includes('quit smoking')) {
      extracted.smoking = 'former';
    } else if (t.includes('current smoker') || t.includes('active smoker') || t.includes('i smoke') || t.includes('smoker')) {
      extracted.smoking = 'current';
    }

    // 13. Gender
    if (t.includes('female') || t.includes('woman')) extracted.gender = 'female';
    else if (t.includes('male') || t.includes('man')) extracted.gender = 'male';

    // 14. Family history
    if (t.includes('family history') || t.includes('parents had')) {
      if (t.includes('no family history') || t.includes('no direct relatives')) extracted.familyHistory = 'no';
      else extracted.familyHistory = 'yes';
    }

    // Populate matching fields for the active condition
    let filledCount = 0;
    const filledLabels = [];

    cond.fields.forEach(field => {
      if (extracted[field.id] !== undefined) {
        const val = extracted[field.id];
        const input = document.getElementById(`field-${field.id}`);
        if (!input) return;

        if (field.type === 'number') {
          if (field.min !== undefined && val < field.min) return;
          if (field.max !== undefined && val > field.max) return;
          input.value = String(val);
        } else if (field.type === 'select') {
          if (!field.options.some(opt => opt.value === val)) return;
          input.value = String(val);
        }

        input.classList.add('field-auto-filled');
        input.dataset.autoFilledValue = String(val);

        const group = input.closest('.form-group');
        let badge = group?.querySelector('.auto-filled-badge');
        if (!badge && group) {
          badge = document.createElement('span');
          badge.className = 'auto-filled-badge';
          badge.textContent = 'Voice filled';
          group.appendChild(badge);
        } else if (badge) {
          badge.textContent = 'Voice filled';
          badge.classList.remove('badge-edited');
        }

        filledCount++;
        filledLabels.push(`${field.label}: ${val}${field.unit ? ' ' + field.unit : ''}`);
      }
    });

    if (filledCount > 0) {
      this.triggerCalculators();
      if (heading) heading.textContent = `✅ Filled ${filledCount} reading${filledCount > 1 ? 's' : ''} by voice`;
      if (chipsEl) {
        chipsEl.textContent = `Applied: ${filledLabels.join(' • ')}`;
        chipsEl.hidden = false;
      }
      const demoNote = document.getElementById('preset-demo-feedback');
      if (demoNote) {
        demoNote.textContent = `🎙️ ${filledCount} field${filledCount > 1 ? 's' : ''} auto-filled from voice input. Review your values before submitting.`;
      }
    } else {
      if (heading) heading.textContent = 'No matching readings recognized';
      if (chipsEl) {
        chipsEl.textContent = 'Try phrases like "Systolic 130, Diastolic 85, Fasting sugar 110, Age 45"';
        chipsEl.hidden = false;
      }
    }
  },
  setupGeminiKeyModal() {
    const backdrop = document.getElementById('gemini-modal-backdrop');
    const openBtn = document.getElementById('btn-open-gemini-modal');
    const closeBtn = document.getElementById('btn-close-gemini-modal');
    const form = document.getElementById('gemini-key-form');
    const keyInput = document.getElementById('input-gemini-key');
    const toggleBtn = document.getElementById('btn-toggle-key');
    const resetBtn = document.getElementById('btn-clear-gemini-key');
    const feedback = document.getElementById('gemini-key-feedback');

    if (!backdrop || !openBtn) return;

    const closeModal = () => {
      backdrop.hidden = true;
      if (feedback) feedback.hidden = true;
      openBtn.focus();
    };

    openBtn.addEventListener('click', () => {
      backdrop.hidden = false;
      this.checkScannerStatus();
      keyInput?.focus();
    });
    closeBtn?.addEventListener('click', closeModal);
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !backdrop.hidden) closeModal();
    });

    toggleBtn?.addEventListener('click', () => {
      if (!keyInput) return;
      const reveal = keyInput.type === 'password';
      keyInput.type = reveal ? 'text' : 'password';
      toggleBtn.setAttribute('aria-pressed', String(reveal));
      toggleBtn.textContent = reveal ? 'Hide' : 'Show';
    });

    const showFeedback = (message, kind) => {
      if (!feedback) return;
      feedback.textContent = message;
      feedback.className = `gemini-key-feedback ${kind}`;
      feedback.hidden = false;
    };

    form?.addEventListener('submit', async event => {
      event.preventDefault();
      const key = keyInput?.value.trim() || '';
      if (!key) {
        showFeedback('Enter your Google AI key first.', 'error');
        keyInput?.focus();
        return;
      }
      const submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        const status = await HealthAPI.setGeminiKey(key);
        if (keyInput) keyInput.value = '';
        showFeedback(status.configured
          ? 'Your key is being used for this run. It is not saved in this browser or in the project files.'
          : 'No key is set up.', 'success');
        await this.checkScannerStatus();
      } catch (error) {
        showFeedback(error.message || 'The key could not be saved for this run.', 'error');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    resetBtn?.addEventListener('click', async () => {
      resetBtn.disabled = true;
      try {
        const status = await HealthAPI.setGeminiKey('');
        if (keyInput) keyInput.value = '';
        showFeedback(status.configured
          ? 'Using the key already set up for the website.'
          : 'The key was removed. Report reading is not set up.', 'success');
        await this.checkScannerStatus();
      } catch (error) {
        showFeedback(error.message || 'The key could not be removed.', 'error');
      } finally {
        resetBtn.disabled = false;
      }
    });
  },

  async processUploadedReport(file) {
    if (!window.ReportParser) return;

    const statusCard = document.getElementById('upload-status-card');
    const filenameEl = document.getElementById('upload-filename');
    const filesizeEl = document.getElementById('upload-filesize');
    const iconEl = document.getElementById('upload-file-icon');
    const progressBox = document.getElementById('upload-progress-box');
    const progressFill = document.getElementById('upload-progress-fill');
    const progressText = document.getElementById('upload-progress-text');
    const resultsBox = document.getElementById('upload-results-box');

    if (!statusCard) return;

    this.clearAutoFilledFields();
    const backendHelp = document.getElementById('upload-backend-help');
    if (backendHelp) backendHelp.hidden = true;

    // Show status card
    statusCard.hidden = false;
    if (resultsBox) resultsBox.hidden = true;
    if (progressBox) progressBox.hidden = false;

    // Set file meta
    if (filenameEl) filenameEl.textContent = file.name;
    const sizeKb = Math.round(file.size / 1024);
    if (filesizeEl) filesizeEl.textContent = `${sizeKb > 0 ? sizeKb : '< 1'} KB • ${file.type || 'Document'}`;

    const ext = file.name.split('.').pop().toLowerCase();
    if (iconEl) {
      iconEl.textContent = ext === 'pdf' ? '📕' : ['jpg', 'jpeg', 'png'].includes(ext) ? '🖼️' : '📄';
    }

    const acceptedTypes = ['pdf', 'jpg', 'jpeg', 'png', 'txt'];
    let uploadError = '';
    if (!acceptedTypes.includes(ext)) {
      uploadError = 'Unsupported file type. Please choose a PDF, JPG, PNG, or TXT report.';
    } else if (file.size > 8 * 1024 * 1024) {
      uploadError = 'This file is larger than the 8 MB scanner limit. Choose a smaller file.';
    } else if (file.size === 0) {
      uploadError = 'This file is empty. Choose a readable report.';
    }
    if (uploadError) {
      if (progressBox) progressBox.hidden = true;
      if (resultsBox) resultsBox.hidden = false;
      const summary = document.getElementById('upload-results-summary');
      if (summary) summary.textContent = uploadError;
      const chips = document.getElementById('extracted-chips-grid');
      if (chips) chips.replaceChildren();
      const notice = document.getElementById('upload-notice');
      if (notice) notice.hidden = true;
      const fileInput = document.getElementById('report-file-input');
      if (fileInput) fileInput.value = '';
      return;
    }

    if (progressFill) progressFill.style.width = '15%';
    if (progressText) {
      progressText.textContent = ['jpg', 'jpeg', 'png', 'pdf'].includes(ext)
        ? 'Reading the text in your file…'
        : 'Looking for readings in your file…';
    }
    try {
      const result = await ReportParser.processFile(file);
      if (progressFill) progressFill.style.width = '100%';
      if (progressBox) progressBox.hidden = true;
      this.displayExtractionResults(result);
    } catch (error) {
      if (progressBox) progressBox.hidden = true;
      if (resultsBox) resultsBox.hidden = false;
      const summary = document.getElementById('upload-results-summary');
      const chips = document.getElementById('extracted-chips-grid');
      if (summary) summary.textContent = error.message || 'The report could not be processed.';
      if (chips) chips.replaceChildren();
      const missing = document.getElementById('upload-missing-fields');
      if (missing) missing.hidden = true;
      const notice = document.getElementById('upload-notice');
      if (notice) notice.hidden = true;
      if (backendHelp) backendHelp.hidden = error.code !== 'BACKEND_UNAVAILABLE';
    }
    const fileInput = document.getElementById('report-file-input');
    if (fileInput) fileInput.value = '';
  },

  loadSampleReport(sampleKey) {
    if (!window.ReportParser || !ReportParser.SAMPLE_REPORTS[sampleKey]) return;

    this.clearAutoFilledFields();
    const sample = ReportParser.SAMPLE_REPORTS[sampleKey];
    const statusCard = document.getElementById('upload-status-card');
    const filenameEl = document.getElementById('upload-filename');
    const filesizeEl = document.getElementById('upload-filesize');
    const iconEl = document.getElementById('upload-file-icon');
    const progressBox = document.getElementById('upload-progress-box');
    const progressFill = document.getElementById('upload-progress-fill');
    const progressText = document.getElementById('upload-progress-text');
    const resultsBox = document.getElementById('upload-results-box');

    if (statusCard) statusCard.hidden = false;
    if (resultsBox) resultsBox.hidden = true;
    if (progressBox) progressBox.hidden = false;

    if (filenameEl) filenameEl.textContent = sample.filename;
    if (filesizeEl) filesizeEl.textContent = 'Sample Test Document • 185 KB';
    if (iconEl) iconEl.textContent = '📕';

    if (progressFill) progressFill.style.width = '50%';
    if (progressText)     progressText.textContent = `Opening the ${sample.title} example…`;

    setTimeout(() => {
      if (progressFill) progressFill.style.width = '100%';
      setTimeout(() => {
        if (progressBox) progressBox.hidden = true;
        const result = ReportParser.parseClinicalText(sample.text);
        this.displayExtractionResults({
          ...result,
          filename: sample.filename
        });
      }, 150);
    }, 220);
  },

  displayExtractionResults(result) {
    const resultsBox = document.getElementById('upload-results-box');
    const summaryEl = document.getElementById('upload-results-summary');
    const chipsContainer = document.getElementById('extracted-chips-grid');
    const missingEl = document.getElementById('upload-missing-fields');
    const noticeEl = document.getElementById('upload-notice');

    if (!resultsBox || !summaryEl || !chipsContainer) return;

    const cond = HealthConditions[this.currentCondition];
    const condFieldIds = new Set(cond.fields.map(f => f.id));

    // Filter matches that are applicable to current condition or general demographics
    const matchingFields = Object.keys(result.extracted || {}).filter(k => condFieldIds.has(k));
    const allMatches = result.matches || [];

    if (result.status === 'not_medical' || result.is_medical_report === false) {
      summaryEl.textContent = `🚫 No readings were copied. ${result.message || 'This does not look like a health report, so the form was not changed.'}`;
      chipsContainer.replaceChildren();
      if (missingEl) {
        missingEl.hidden = false;
        missingEl.innerHTML = `
          <div class="missing-fields-header">
            <strong>You can enter your own information below for ${cond.title}:</strong>
            <span>Choose a question to jump to it:</span>
          </div>
          <div class="missing-fields-chips">
            ${cond.fields.map(field => `<button type="button" class="missing-field-chip" data-target="field-${field.id}">${field.label} &darr;</button>`).join('')}
          </div>
        `;
        missingEl.querySelectorAll('.missing-field-chip').forEach(btn => {
          btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const targetEl = document.getElementById(targetId);
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
              targetEl.focus();
              targetEl.classList.remove('field-highlight-focus');
              void targetEl.offsetWidth;
              targetEl.classList.add('field-highlight-focus');
              setTimeout(() => targetEl.classList.remove('field-highlight-focus'), 1200);
            }
          });
        });
      }
      if (noticeEl) noticeEl.hidden = true;
      resultsBox.hidden = false;
      return;
    }

    // Auto-fill matching form inputs for current condition ONLY
    matchingFields.forEach(fieldId => {
      const input = document.getElementById(`field-${fieldId}`);
      if (input) {
        input.dataset.autoFilledPrevious = input.value;
        input.value = result.extracted[fieldId];
        input.dataset.autoFilledValue = String(result.extracted[fieldId]);
        input.classList.remove('field-highlight-extracted');
        input.classList.add('field-highlight-extracted');
        input.classList.add('field-auto-filled');
        const label = input.closest('.form-group')?.querySelector('.form-label');
        if (label && !label.querySelector('.auto-filled-badge')) {
          const badge = document.createElement('span');
          badge.className = 'auto-filled-badge';
          badge.textContent = '✓ Auto-filled';
          label.appendChild(badge);
        }
      }
    });

    // Recalculate dynamic badges (BMI, BP)
    this.triggerCalculators();
    this.clearFormValidation(document.getElementById('dynamic-health-form'));

    // Render extracted chips
    const reviewWarning = result.reviewWarning ? ` ${result.reviewWarning}` : '';
    summaryEl.textContent = matchingFields.length
      ? `✅ Found ${matchingFields.length} value${matchingFields.length === 1 ? '' : 's'} for ${cond.title}. Check each one against your report; nothing is submitted automatically.${reviewWarning}`
      : `No readings could be copied for this topic. You can enter any information you know below.${reviewWarning}`;

    chipsContainer.replaceChildren(...allMatches.filter(m => condFieldIds.has(m.fieldId)).map(m => {
      const chip = document.createElement('div');
      chip.className = 'extracted-chip';
      const label = cond.fields.find(field => field.id === m.fieldId)?.label || m.fieldId;
      const heading = document.createElement('strong');
      heading.textContent = `${label}: ${m.value}${m.unit ? ` ${m.unit}` : ''}`;
      chip.appendChild(heading);
      if (m.evidence) {
        const evidence = document.createElement('small');
        evidence.className = 'extracted-evidence';
        evidence.textContent = `Document text: “${m.evidence}”`;
        chip.appendChild(evidence);
      }
      return chip;
    }));

    // Missing fields: show list of fields NOT found so user can enter manually
    const missingIds = result.missing || cond.fields.map(field => field.id).filter(id => !matchingFields.includes(id));
    if (missingEl) {
      missingEl.hidden = missingIds.length === 0;
      if (missingIds.length > 0) {
        missingEl.innerHTML = `
          <div class="missing-fields-header">
            <strong>⚠️ The following ${missingIds.length} field${missingIds.length > 1 ? 's were' : ' was'} not found in the report:</strong>
            <span>Click any missing field to jump directly to it:</span>
          </div>
          <div class="missing-fields-chips">
            ${missingIds.map(id => {
              const field = cond.fields.find(f => f.id === id);
              const label = field ? field.label : id;
              return `<button type="button" class="missing-field-chip" data-target="field-${id}">${label} &darr;</button>`;
            }).join('')}
          </div>
        `;
        missingEl.querySelectorAll('.missing-field-chip').forEach(btn => {
          btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const targetEl = document.getElementById(targetId);
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
              targetEl.focus();
              targetEl.classList.remove('field-highlight-focus');
              void targetEl.offsetWidth;
              targetEl.classList.add('field-highlight-focus');
              setTimeout(() => targetEl.classList.remove('field-highlight-focus'), 1200);
            }
          });
        });
      } else {
        missingEl.textContent = '';
      }
    }
    if (noticeEl) {
      noticeEl.textContent = result.reviewWarning
        || 'Detected values are editable. Review each value against the original report before running the assessment.';
      noticeEl.hidden = matchingFields.length === 0;
    }

    resultsBox.hidden = false;
  },

  // ── PWA Install Prompt ─────────────────────────────────────────────────────
  setupPWAInstall() {
    let deferredPrompt = null;
    const installBtn = document.getElementById('btn-install-pwa');
    if (!installBtn) return;

    // Browser fires this when the app meets PWA install criteria
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();          // suppress default mini-infobar
      deferredPrompt = e;
      installBtn.hidden = false;   // reveal our custom button
    });

    // User clicks the install button
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        installBtn.hidden = true;
      }
      deferredPrompt = null;
    });

    // Hide button once app is installed
    window.addEventListener('appinstalled', () => {
      installBtn.hidden = true;
      deferredPrompt = null;
    });

    // Register Service Worker for offline caching
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js', { scope: '/' })
          .then(reg => console.log('[PWA] Service Worker registered:', reg.scope))
          .catch(err => console.warn('[PWA] Service Worker registration failed:', err));
      });
    }
  },

  setupAuthSession() {
    const logoutBtn = document.getElementById('btn-logout');
    if (!logoutBtn) return;

    logoutBtn.addEventListener('click', async () => {
      logoutBtn.disabled = true;
      try {
        await fetch('/api/auth/logout', { method: 'POST' });
      } finally {
        window.location.assign('/login');
      }
    });
  },

  clearUploadedReport() {
    const statusCard = document.getElementById('upload-status-card');
    const fileInput = document.getElementById('report-file-input');
    const resultsBox = document.getElementById('upload-results-box');

    this.clearAutoFilledFields();
    if (statusCard) statusCard.hidden = true;
    if (resultsBox) resultsBox.hidden = true;
    if (fileInput) fileInput.value = '';
  }
};


window.App = App;
