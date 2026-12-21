/**
 * Visualization controller for point breakdowns and assessment history.
 */

const HealthCharts = {
  factorProfileChartInstance: null,
  factorPointsChartInstance: null,
  historyChartInstance: null,
  lastFactorsChartArgs: null,
  lastHistoryRecords: null,

  /**
   * Render the point profile, ranked point bars, and an accessible reference guide.
   */
  renderFactorsChart(factorsList, conditionId, isModel = false, assessmentData = {}) {
    const profileCanvas = document.getElementById('factorProfileChart');
    const canvas = document.getElementById('factorPointsChart');
    const profileFallback = document.getElementById('factor-profile-fallback');
    const fallback = document.getElementById('factor-chart-fallback');
    const referenceGrid = document.getElementById('factor-reference-grid');
    if (!referenceGrid) return;
    this.lastFactorsChartArgs = { factorsList, conditionId, isModel, assessmentData };

    const conditionFields = typeof HealthConditions !== 'undefined'
      ? HealthConditions[conditionId]?.fields || []
      : [];
    const normalize = value => String(value || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
    const conditionGuides = window.HealthReferenceGuides?.[conditionId] || {};
    const guideAliases = {
      heart: {
        cholesterol: 'serumcholesterol', chestpain: 'chestpainpattern', chestpaintype: 'chestpainpattern', cp: 'chestpainpattern',
        stdepression: 'ecgstdepression', oldpeak: 'ecgstdepression',
        systolic: 'bloodpressure', diastolic: 'bloodpressure', smoking: 'smokinghabit',
        exerciseangina: 'exerciseangina', familyhistory: 'familyhistory'
      },
      diabetes: {
        glucose: 'fastingbloodsugar', hba1c: 'hba1cglycation', bmi: 'bodymassindexbmi',
        symptoms: 'polyuriaandpolydipsiasigns', activity: 'geneticsandsedentaryroutine', familyhistory: 'familyhistory'
      },
      hypertension: {
        systolic: 'systolicbloodpressure', diastolic: 'diastolicbloodpressure', heartrate: 'restingpulserate',
        saltintake: 'dietarysodiumintake', stress: 'stresslevel', sleephours: 'sleepduration', familyhistory: 'familyhistory'
      },
      stroke: {
        age: 'ageriskfactor', hypertension: 'hypertensionhistory', heartdisease: 'cardiacarrhythmiacad',
        avgglucose: 'serumglucose', glucose: 'serumglucose', bmi: 'bodymassindex', smoking: 'smokingstatus', numbness: 'neurologicalwarningsignstia'
      },
      kidney: {
        creatinine: 'serumcreatinine', bun: 'bloodureanitrogenbun', albumin: 'urineproteinleakage',
        systolic: 'systolicglomerularpressure', edema: 'peripheraledema', hasdiabetes: 'diabeteshistory'
      },
      liver: {
        totalbilirubin: 'totalbilirubin', directbilirubin: 'directbilirubin', alt: 'altasttransaminases', ast: 'altasttransaminases',
        alcohol: 'alcoholexposure', jaundice: 'hepaticsymptomsjaundice'
      }
    }[conditionId] || {};
    const findGuide = normalizedName => {
      const guideKey = guideAliases[normalizedName] || normalizedName;
      if (conditionGuides[guideKey]) return conditionGuides[guideKey];
      return Object.values(conditionGuides).find(guide =>
        guide.inputIds?.some(id => normalize(id) === normalizedName)
      );
    };
    const formatInputValue = id => {
      let rawValue = assessmentData?.[id];
      if ((rawValue === undefined || rawValue === null || rawValue === '') && id === 'bmi'
        && assessmentData?.height && assessmentData?.weight) {
        rawValue = (Number(assessmentData.weight) / ((Number(assessmentData.height) / 100) ** 2)).toFixed(1);
      }
      if (rawValue === undefined || rawValue === null || rawValue === '') return null;
      const field = conditionFields.find(candidate => candidate.id === id)
        || (id === 'bmi' ? { label: 'Body Mass Index (BMI)', unit: 'kg/m²' } : null);
      const option = field?.options?.find(candidate => normalize(candidate.value) === normalize(rawValue));
      const value = option?.label || String(rawValue);
      const hasUnit = field?.unit && /^-?\d+(\.\d+)?$/.test(String(rawValue));
      return `${field?.label || id}: ${hasUnit ? `${value} ${field.unit}` : value}`;
    };
    const fieldAliases = {
      bmi: { label: 'Body Mass Index (BMI)', unit: 'kg/m²' }
    };
    const fieldIdAliases = {
      bodymassindexbmi: ['bmi'],
      agefactor: ['age'],
      ageriskfactor: ['age'],
      agemetric: ['age'],
      serumcholesterol: ['cholesterol'],
      chestpainpattern: ['chestpain'],
      ecgstdepression: ['stdepression'],
      fastingbloodsugar: ['glucose', 'avgglucose'],
      serumglucose: ['avgglucose', 'glucose'],
      hba1cglycation: ['hba1c'],
      systolicglomerularpressure: ['systolic'],
      bloodureanitrogenbun: ['bun'],
      urineproteinleakage: ['albumin'],
      hypertensionhistory: ['hypertension'],
      alcoholexposure: ['alcohol'],
      hepaticsymptomsjaundice: ['jaundice']
    };
    const readableFactorNames = {
      cardiachistorysmoking: 'Heart history and smoking',
      polyuriaandpolydipsiasigns: 'Thirst and urination',
      geneticsandsedentaryroutine: 'Activity and family history',
      dietarysodiumintake: 'Salty and packaged foods',
      stressandsleepdeficit: 'Stress and sleep',
      pulsefamilytrait: 'Resting pulse and family history',
      cardiacarrhythmiacad: 'Heart disease or irregular heartbeat',
      smokingbmi: 'Smoking and body size',
      neurologicalwarningsignstia: 'Sudden numbness, weakness, or speech trouble',
      urineproteinleakage: 'Protein in urine',
      systolicglomerularpressure: 'Top blood pressure number',
      peripheraledemadiabetes: 'Swelling and diabetes history',
      altasttransaminases: 'ALT and AST (liver blood tests)',
      alcoholexposure: 'Alcohol use',
      hepaticsymptomsjaundice: 'Yellow skin or eyes and other symptoms',
      ecgstdepression: 'ECG exercise-test reading'
    };
    const items = (Array.isArray(factorsList) ? factorsList : [])
      .filter(item => item && typeof item === 'object' && item.name)
      .map(item => {
        const originalName = String(item.name);
        const normalizedName = normalize(originalName);
        const field = conditionFields.find(candidate => normalize(candidate.id) === normalizedName)
          || conditionFields.find(candidate => fieldIdAliases[normalizedName]?.includes(normalize(candidate.id)))
          || fieldAliases[normalizedName]
          || (normalizedName.includes('bmi') ? fieldAliases.bmi : undefined);
        const rawValue = item.value === undefined || item.value === null || item.value === ''
          ? 'Not provided'
          : String(item.value);
        const option = field?.options?.find(candidate => normalize(candidate.value) === normalize(rawValue));
        const valueWithUnit = field?.unit && /^-?\d+(\.\d+)?$/.test(rawValue)
          ? `${rawValue} ${field.unit}`
          : rawValue;
        const guide = findGuide(normalizedName);
        const inputIds = guide?.inputIds || (field?.id ? [field.id] : fieldIdAliases[normalizedName] || []);
        const answerParts = inputIds.map(formatInputValue).filter(Boolean);

        return {
          name: field?.label || readableFactorNames[normalizedName] || originalName,
          value: answerParts.length ? answerParts.join('; ') : option?.label || valueWithUnit,
          points: Number(item.contribution),
          guide,
          pointRule: typeof item.pointRule === 'string' ? item.pointRule : ''
        };
      })
      .filter(item => Number.isFinite(item.points) && item.points >= 0)
      .sort((a, b) => b.points - a.points)
      .slice(0, 6);

    referenceGrid.replaceChildren();
    if (!items.length) {
      const emptyMessage = document.createElement('p');
      emptyMessage.className = 'factor-reference-empty';
      emptyMessage.textContent = 'Details for this demo are not available.';
      referenceGrid.appendChild(emptyMessage);
    }
    items.forEach((item, index) => {
      const card = document.createElement('article');
      card.className = 'factor-reference-item';
      const heading = document.createElement('div');
      heading.className = 'factor-reference-item-header';
      const title = document.createElement('div');
      const rank = document.createElement('p');
      rank.className = 'factor-reference-rank';
      rank.textContent = `Point item ${index + 1}`;
      const name = document.createElement('h4');
      name.id = `factor-reference-name-${index + 1}`;
      name.textContent = item.name;
      title.append(rank, name);
      const pointsBadge = document.createElement('span');
      pointsBadge.className = 'factor-reference-points';
      pointsBadge.textContent = `${item.points} ${item.points === 1 ? 'point' : 'points'}`;
      heading.append(title, pointsBadge);
      card.setAttribute('aria-labelledby', name.id);

      const answerBlock = document.createElement('div');
      answerBlock.className = 'factor-reference-answer';
      const answerLabel = document.createElement('span');
      answerLabel.textContent = 'Your answer';
      const answer = document.createElement('strong');
      answer.textContent = item.value;
      answerBlock.append(answerLabel, answer);

      const referenceBlock = document.createElement('div');
      referenceBlock.className = 'factor-reference-section';
      const referenceTitle = document.createElement('h5');
      referenceTitle.textContent = 'General health information';
      const referenceText = document.createElement('p');
      referenceText.textContent = item.guide?.text
        || 'There is no single numeric reference for this category. Its points are specific to this app.';
      referenceBlock.append(referenceTitle, referenceText);
      if (item.guide?.source?.url && item.guide?.source?.label) {
        const sourceLink = document.createElement('a');
        sourceLink.className = 'factor-reference-source';
        sourceLink.href = item.guide.source.url;
        sourceLink.target = '_blank';
        sourceLink.rel = 'noopener noreferrer';
        sourceLink.textContent = `Source: ${item.guide.source.label}`;
        referenceBlock.appendChild(sourceLink);
      }

      const pointsBlock = document.createElement('div');
      pointsBlock.className = 'factor-reference-section factor-reference-scoring';
      const pointsTitle = document.createElement('h5');
      pointsTitle.textContent = 'What the demo points mean';
      const pointsText = document.createElement('p');
      pointsText.textContent = isModel
        ? 'The example system assigns points based on patterns in made-up examples. This does not show what your answers mean for your health.'
        : 'The demo assigns points to some answers using simple made-up rules. These points are not medical measurements or a health rating.';
      pointsBlock.append(pointsTitle, pointsText);
      card.append(heading, answerBlock, referenceBlock, pointsBlock);
      referenceGrid.appendChild(card);
    });

    if (this.factorPointsChartInstance) {
      this.factorPointsChartInstance.destroy();
      this.factorPointsChartInstance = null;
    }
    if (this.factorProfileChartInstance) {
      this.factorProfileChartInstance.destroy();
      this.factorProfileChartInstance = null;
    }

    if (!items.length) {
      if (canvas) canvas.hidden = true;
      if (profileCanvas) profileCanvas.hidden = true;
      if (profileFallback) {
        profileFallback.hidden = false;
        profileFallback.textContent = 'The demo point details are not available.';
      }
      if (fallback) {
        fallback.hidden = false;
        fallback.textContent = 'The demo point details are not available.';
      }
      return;
    }

    if (typeof Chart === 'undefined' || !canvas || !profileCanvas) {
      if (canvas) canvas.hidden = true;
      if (profileCanvas) profileCanvas.hidden = true;
      if (profileFallback) {
        profileFallback.hidden = false;
        profileFallback.textContent = 'The charts could not load. The guide below still explains the demo points.';
      }
      if (fallback) {
        fallback.hidden = false;
        fallback.textContent = 'The charts could not load. See the guide below for an explanation of the demo points.';
      }
      return;
    }

    profileCanvas.hidden = false;
    canvas.hidden = false;
    if (profileFallback) profileFallback.hidden = true;
    if (fallback) fallback.hidden = true;

    const points = items.map(item => item.points);
    const largestPoints = Math.max(...points, 1);
    const axisMax = largestPoints + Math.max(3, Math.ceil(largestPoints * 0.24));
    const profileMax = Math.max(5, Math.ceil(largestPoints / 5) * 5);
    const profileStep = Math.max(1, Math.ceil(profileMax / 4));
    const wrapProfileLabel = name => {
      const words = name.split(/\s+/);
      const lines = [];
      let line = '';
      words.forEach(word => {
        if (line && line.length + word.length + 1 > 15) {
          lines.push(line);
          line = word;
        } else {
          line = line ? `${line} ${word}` : word;
        }
      });
      if (line) lines.push(line);
      return lines;
    };
    const wrapLabel = (name, rank) => {
      const words = name.split(/\s+/);
      const lines = [];
      let line = `${String(rank + 1).padStart(2, '0')}.`;
      words.forEach(word => {
        if (line.length + word.length + 1 > 24 && line !== `${String(rank + 1).padStart(2, '0')}.`) {
          lines.push(line);
          line = word;
        } else {
          line = `${line} ${word}`;
        }
      });
      if (line) lines.push(line);
      return lines;
    };
    const labels = items.map((item, index) => wrapLabel(item.name, index));
    const styles = getComputedStyle(document.documentElement);
    const textColor = styles.getPropertyValue('--text-sub').trim() || '#394a66';
    const mutedColor = styles.getPropertyValue('--text-muted').trim() || '#60718c';
    const primaryColor = styles.getPropertyValue('--primary').trim() || '#4965e8';
    const context = canvas.getContext('2d');
    const gradient = context.createLinearGradient(0, 0, canvas.clientWidth || 700, 0);
    gradient.addColorStop(0, primaryColor);
    gradient.addColorStop(1, '#19a5b8');
    const pointLabels = {
      id: 'factor-point-labels',
      afterDatasetsDraw(chart) {
        const chartContext = chart.ctx;
        const bars = chart.getDatasetMeta(0).data;
        chartContext.save();
        chartContext.font = '600 11px Inter, sans-serif';
        chartContext.fillStyle = textColor;
        chartContext.textAlign = 'left';
        chartContext.textBaseline = 'middle';
        bars.forEach((bar, index) => {
          chartContext.fillText(`${points[index]} pts`, bar.x + 8, bar.y);
        });
        chartContext.restore();
      }
    };
    const maxLabel = isModel
      ? 'Example-system points based on patterns in sample data'
      : 'Points added by the app’s hand-written demonstration rules';
    profileCanvas.setAttribute('aria-label', `Radar chart showing the demo points assigned to the top ${items.length} inputs. A point farther from the centre means more points. ${maxLabel}.`);
    canvas.setAttribute('aria-label', `Horizontal bar chart ranking the top ${items.length} inputs by ${maxLabel}. Point values and entered answers are also available in the table below.`);

    this.factorProfileChartInstance = new Chart(profileCanvas.getContext('2d'), {
      type: 'radar',
      data: {
        labels: items.map(item => wrapProfileLabel(item.name)),
        datasets: [{
          label: 'Demo points',
          data: points,
          backgroundColor: 'rgba(73, 101, 232, 0.15)',
          borderColor: primaryColor,
          pointBackgroundColor: '#19a5b8',
          pointBorderColor: '#ffffff',
          pointHoverBackgroundColor: '#ffffff',
          pointHoverBorderColor: primaryColor,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 350 },
        layout: { padding: { top: 12, right: 18, bottom: 8, left: 18 } },
        scales: {
          r: {
            beginAtZero: true,
            min: 0,
            max: profileMax,
            ticks: {
              stepSize: profileStep,
              color: mutedColor,
              backdropColor: 'transparent',
              showLabelBackdrop: false,
              font: { family: 'Inter', size: 9 },
              callback: value => `${value}`
            },
            grid: { color: 'rgba(148, 163, 184, 0.22)' },
            angleLines: { color: 'rgba(148, 163, 184, 0.2)' },
            pointLabels: {
              color: textColor,
              padding: 7,
              font: { family: 'Inter', size: 10, weight: '600' }
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            callbacks: {
              title: contextItems => items[contextItems[0].dataIndex]?.name || '',
              label: contextItem => `${contextItem.raw} demo points`,
              afterLabel: contextItem => `Your answer: ${items[contextItem.dataIndex]?.value || 'Not provided'}`
            }
          }
        }
      }
    });

    this.factorPointsChartInstance = new Chart(context, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Demo points',
          data: points,
          backgroundColor: gradient,
          hoverBackgroundColor: '#2589bc',
          borderRadius: 7,
          borderSkipped: false,
          barThickness: 20,
          maxBarThickness: 24
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 350 },
        layout: { padding: { right: 48, left: 2 } },
        scales: {
          x: {
            beginAtZero: true,
            max: axisMax,
            grid: { color: 'rgba(148, 163, 184, 0.17)', drawBorder: false },
            border: { display: false },
            ticks: {
              color: mutedColor,
              font: { family: 'Inter', size: 11 },
              precision: 0,
              callback: value => value
            },
            title: {
              display: true,
              text: 'Demo points',
              color: mutedColor,
              font: { family: 'Inter', size: 11, weight: '600' }
            }
          },
          y: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: textColor,
              padding: 10,
              font: { family: 'Inter', size: 11, weight: '600' }
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            callbacks: {
              title: contextItems => items[contextItems[0].dataIndex]?.name || '',
              label: contextItem => `${contextItem.raw} demo points`,
              afterLabel: contextItem => `Your answer: ${items[contextItem.dataIndex]?.value || 'Not provided'}`
            }
          }
        }
      },
      plugins: [pointLabels]
    });
  },

  renderHistoryTrend(records) {
    const canvas = document.getElementById('historyTrendChart');
    if (!canvas) return;
    this.lastHistoryRecords = Array.isArray(records) ? [...records] : [];

    if (this.historyChartInstance) {
      this.historyChartInstance.destroy();
      this.historyChartInstance = null;
    }
    if (typeof Chart === 'undefined') return;

    const sortedRecords = records
      .map(record => ({
        record,
        date: new Date(record.assessedAt || record.date)
      }))
      .filter(item => Number.isFinite(item.date.getTime()) && Number.isFinite(Number(item.record.score)))
      .sort((a, b) => a.date - b.date);
    if (sortedRecords.length === 0) return;

    const context = canvas.getContext('2d');
    const styles = getComputedStyle(document.documentElement);
    const textColor = styles.getPropertyValue('--text-sub').trim() || '#394a66';
    const mutedColor = styles.getPropertyValue('--text-muted').trim() || '#60718c';
    const primaryColor = styles.getPropertyValue('--primary').trim() || '#4965e8';
    const gridColor = styles.getPropertyValue('--border').trim() || '#dce4f0';
    this.historyChartInstance = new Chart(context, {
      type: 'line',
      data: {
        labels: sortedRecords.map(item => item.date.toLocaleDateString()),
        datasets: [{
          label: 'Saved demonstration score (0-100)',
          data: sortedRecords.map(item => Number(item.record.score)),
          borderColor: primaryColor,
          backgroundColor: `${primaryColor}24`,
          pointBackgroundColor: primaryColor,
          pointBorderColor: styles.getPropertyValue('--bg-card').trim() || '#fff',
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5,
          fill: true,
          tension: 0.25
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        scales: {
          y: {
            min: 0,
            max: 100,
            ticks: { color: mutedColor, callback: value => `${value}` },
            title: { display: true, text: 'Demonstration score', color: textColor },
            grid: { color: gridColor }
          },
          x: {
            ticks: { color: mutedColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
            grid: { color: gridColor }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: context => {
                const storedLevel = sortedRecords[context.dataIndex].record.level;
                const scoreBand = {
                  'High Risk': 'Higher demo score',
                  'Moderate Risk': 'Middle demo score',
                  'Low Risk': 'Lower demo score'
                }[storedLevel] || storedLevel || 'Demo score';
                return `${context.raw} / 100 — ${scoreBand}`;
              }
            }
          }
        }
      }
    });
  },

  refreshVisibleThemeCharts() {
    const factorCanvas = document.getElementById('factorPointsChart');
    if (factorCanvas?.getClientRects().length && this.lastFactorsChartArgs) {
      const { factorsList, conditionId, isModel, assessmentData } = this.lastFactorsChartArgs;
      this.renderFactorsChart(factorsList, conditionId, isModel, assessmentData);
    }

    const historyCanvas = document.getElementById('historyTrendChart');
    if (historyCanvas?.getClientRects().length && this.lastHistoryRecords) {
      this.renderHistoryTrend(this.lastHistoryRecords);
    }
  }
};

window.HealthCharts = HealthCharts;
