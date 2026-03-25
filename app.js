(function () {
  'use strict';

  var STORAGE_KEY = 'bb-budget-v3';
  var MONTH_LIMIT_FORWARD = 12;
  var idCounter = 0;
  var today = new Date();
  var baseMonth = new Date(today.getFullYear(), today.getMonth(), 1);

  var defaultState = {
    version: 3,
    settings: {
      monthlySavingsGoal: 30000,
      incomeTemplates: [
        { id: makeId('tpl'), name: 'NCJ給料' },
        { id: makeId('tpl'), name: 'ボーナス' },
        { id: makeId('tpl'), name: '経費' },
        { id: makeId('tpl'), name: '口座' },
        { id: makeId('tpl'), name: '副業' }
      ],
      fixedExpenseTemplates: [
        { id: makeId('tpl'), name: '家賃', amount: 65477 },
        { id: makeId('tpl'), name: '車', amount: 12760 },
        { id: makeId('tpl'), name: 'PayPay', amount: 15641 },
        { id: makeId('tpl'), name: 'P&M', amount: 0 },
        { id: makeId('tpl'), name: 'AC', amount: 0 }
      ]
    },
    months: {}
  };

  var state = loadState();
  var currentMonthKey = monthKeyFromDate(baseMonth);
  var modalMode = null;

  var els = {
    currentMonthLabel: document.getElementById('currentMonthLabel'),
    prevMonthBtn: document.getElementById('prevMonthBtn'),
    nextMonthBtn: document.getElementById('nextMonthBtn'),
    incomeTotal: document.getElementById('incomeTotal'),
    expenseTotal: document.getElementById('expenseTotal'),
    savingsTotal: document.getElementById('savingsTotal'),
    goalAmount: document.getElementById('goalAmount'),
    fixedExpenseTotal: document.getElementById('fixedExpenseTotal'),
    variableExpenseTotal: document.getElementById('variableExpenseTotal'),
    savingsRate: document.getElementById('savingsRate'),
    incomeList: document.getElementById('incomeList'),
    expenseList: document.getElementById('expenseList'),
    addIncomeBtn: document.getElementById('addIncomeBtn'),
    addExpenseBtn: document.getElementById('addExpenseBtn'),
    monthlyGoalInput: document.getElementById('monthlyGoalInput'),
    monthlyNoteInput: document.getElementById('monthlyNoteInput'),
    resetMonthBtn: document.getElementById('resetMonthBtn'),
    exportBtn: document.getElementById('exportBtn'),
    importBtn: document.getElementById('importBtn'),
    importFileInput: document.getElementById('importFileInput'),
    chartCarousel: document.getElementById('chartCarousel'),
    expenseMixChart: document.getElementById('expenseMixChart'),
    fixedLegend: document.getElementById('fixedLegend'),
    variableLegend: document.getElementById('variableLegend'),
    expenseTrendChart: document.getElementById('expenseTrendChart'),
    savingsRateChart: document.getElementById('savingsRateChart'),
    dotIndicators: Array.prototype.slice.call(document.querySelectorAll('.dot-indicator')),
    entryModal: document.getElementById('entryModal'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    saveModalBtn: document.getElementById('saveModalBtn'),
    modalTitle: document.getElementById('modalTitle'),
    modalNameInput: document.getElementById('modalNameInput'),
    modalAmountInput: document.getElementById('modalAmountInput'),
    modalFixedWrap: document.getElementById('modalFixedWrap'),
    modalFixedInput: document.getElementById('modalFixedInput'),
    modalBackdrop: document.querySelector('.modal-backdrop')
  };

  ensureMonth(currentMonthKey);
  bindEvents();
  renderAll();
  clearOldServiceWorkers();

  function bindEvents() {
    els.prevMonthBtn.addEventListener('click', function () {
      currentMonthKey = shiftMonthKey(currentMonthKey, -1);
      ensureMonth(currentMonthKey);
      renderAll();
    });

    els.nextMonthBtn.addEventListener('click', function () {
      if (!canMoveMonth(1)) return;
      currentMonthKey = shiftMonthKey(currentMonthKey, 1);
      ensureMonth(currentMonthKey);
      renderAll();
    });

    els.addIncomeBtn.addEventListener('click', function () {
      openModal('income');
    });

    els.addExpenseBtn.addEventListener('click', function () {
      openModal('expense');
    });

    els.closeModalBtn.addEventListener('click', closeModal);
    els.modalBackdrop.addEventListener('click', closeModal);
    els.saveModalBtn.addEventListener('click', saveModalEntry);

    els.monthlyGoalInput.addEventListener('input', function (event) {
      state.settings.monthlySavingsGoal = sanitizeAmount(event.target.value);
      saveState();
      renderSummaryAndCharts();
    });

    els.monthlyNoteInput.addEventListener('input', function (event) {
      getCurrentMonth().note = event.target.value || '';
      saveState();
    });

    els.resetMonthBtn.addEventListener('click', function () {
      if (!window.confirm('今月の入力内容をリセットしますか？')) return;
      state.months[currentMonthKey] = makeMonthDataFromTemplates();
      saveState();
      renderAll();
    });

    els.exportBtn.addEventListener('click', exportJson);
    els.importBtn.addEventListener('click', function () { els.importFileInput.click(); });
    els.importFileInput.addEventListener('change', importJson);
    els.chartCarousel.addEventListener('scroll', updateCarouselDots, { passive: true });

    els.incomeList.addEventListener('input', function (event) {
      handleEntryInput(event, 'income');
    });
    els.incomeList.addEventListener('click', function (event) {
      handleEntryClick(event, 'income');
    });

    els.expenseList.addEventListener('input', function (event) {
      handleEntryInput(event, 'expense');
    });
    els.expenseList.addEventListener('change', function (event) {
      handleExpenseChange(event);
    });
    els.expenseList.addEventListener('click', function (event) {
      handleEntryClick(event, 'expense');
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !els.entryModal.classList.contains('hidden')) {
        closeModal();
      }
    });
  }

  function renderAll() {
    ensureMonth(currentMonthKey);
    var month = getCurrentMonth();
    els.currentMonthLabel.textContent = formatMonthLabel(currentMonthKey);
    els.monthlyGoalInput.value = String(state.settings.monthlySavingsGoal || 0);
    els.monthlyNoteInput.value = month.note || '';
    renderIncomeList(month.incomes);
    renderExpenseList(month.expenses);
    renderSummaryAndCharts();
    updateMonthButtons();
    updateCarouselDots();
  }

  function renderIncomeList(items) {
    if (!items.length) {
      els.incomeList.innerHTML = '<div class="empty-state">まだ収入項目がありません。「＋ 収入を追加」から始めましょう。</div>';
      return;
    }

    var html = items.map(function (item) {
      return '<div class="entry-row" data-id="' + escapeHtml(item.id) + '">' +
        '<div class="entry-main">' +
          '<label><span class="field-label">項目名</span>' +
          '<input class="name-input" data-field="name" type="text" maxlength="30" value="' + escapeHtml(item.name || '') + '" placeholder="例：給料" /></label>' +
          '<label><span class="field-label">金額</span>' +
          '<input class="amount-input" data-field="amount" type="number" inputmode="numeric" min="0" step="1" value="' + escapeHtml(numberInputValue(item.amount)) + '" placeholder="0" /></label>' +
        '</div>' +
        '<div class="entry-actions">' +
          '<span></span>' +
          '<button class="delete-btn" type="button">削除</button>' +
        '</div>' +
      '</div>';
    }).join('');

    els.incomeList.innerHTML = html;
  }

  function renderExpenseList(items) {
    if (!items.length) {
      els.expenseList.innerHTML = '<div class="empty-state">まだ支出項目がありません。「＋ 支出を追加」から始めましょう。</div>';
      return;
    }

    var html = items.map(function (item) {
      var rowClass = item.isFixed ? 'entry-row fixed-row' : 'entry-row';
      return '<div class="' + rowClass + '" data-id="' + escapeHtml(item.id) + '">' +
        '<div class="entry-main">' +
          '<label><span class="field-label">項目名</span>' +
          '<input class="name-input" data-field="name" type="text" maxlength="30" value="' + escapeHtml(item.name || '') + '" placeholder="例：家賃" /></label>' +
          '<label><span class="field-label">金額</span>' +
          '<input class="amount-input" data-field="amount" type="number" inputmode="numeric" min="0" step="1" value="' + escapeHtml(numberInputValue(item.amount)) + '" placeholder="0" /></label>' +
        '</div>' +
        '<div class="entry-actions">' +
          '<label class="toggle-pill"><input class="fixed-input" type="checkbox" ' + (item.isFixed ? 'checked' : '') + ' /> <span>固定費</span></label>' +
          '<button class="delete-btn" type="button">削除</button>' +
        '</div>' +
      '</div>';
    }).join('');

    els.expenseList.innerHTML = html;
  }

  function handleEntryInput(event, mode) {
    var target = event.target;
    var row = target.closest('.entry-row');
    if (!row) return;
    var item = findItemById(mode, row.getAttribute('data-id'));
    if (!item) return;

    if (target.classList.contains('name-input')) {
      item.name = target.value;
      if (mode === 'income') {
        syncIncomeTemplate(item);
      } else {
        syncFixedTemplate(item);
      }
      saveState();
      return;
    }

    if (target.classList.contains('amount-input')) {
      item.amount = sanitizeAmount(target.value);
      if (mode === 'expense') syncFixedTemplate(item);
      saveState();
      renderSummaryAndCharts();
    }
  }

  function handleExpenseChange(event) {
    var target = event.target;
    if (!target.classList.contains('fixed-input')) return;
    var row = target.closest('.entry-row');
    if (!row) return;
    var item = findItemById('expense', row.getAttribute('data-id'));
    if (!item) return;

    item.isFixed = !!target.checked;
    if (item.isFixed && !item.templateId) {
      item.templateId = makeId('tpl');
    }
    if (!item.isFixed) {
      removeFixedTemplateById(item.templateId);
      item.templateId = '';
    }
    syncFixedTemplate(item);
    saveState();
    row.classList.toggle('fixed-row', item.isFixed);
    renderSummaryAndCharts();
  }

  function handleEntryClick(event, mode) {
    var target = event.target;
    if (!target.classList.contains('delete-btn')) return;
    var row = target.closest('.entry-row');
    if (!row) return;
    var id = row.getAttribute('data-id');

    if (mode === 'income') {
      deleteIncome(id);
      renderIncomeList(getCurrentMonth().incomes);
    } else {
      deleteExpense(id);
      renderExpenseList(getCurrentMonth().expenses);
    }
    saveState();
    renderSummaryAndCharts();
  }

  function openModal(mode) {
    modalMode = mode;
    els.modalTitle.textContent = mode === 'income' ? '収入を追加' : '支出を追加';
    els.modalNameInput.value = '';
    els.modalAmountInput.value = '';
    els.modalFixedInput.checked = false;
    els.modalFixedWrap.classList.toggle('hidden', mode !== 'expense');
    els.entryModal.classList.remove('hidden');
    els.entryModal.setAttribute('aria-hidden', 'false');
    window.setTimeout(function () {
      els.modalNameInput.focus();
    }, 30);
  }

  function closeModal() {
    els.entryModal.classList.add('hidden');
    els.entryModal.setAttribute('aria-hidden', 'true');
    modalMode = null;
  }

  function saveModalEntry() {
    if (!modalMode) return;
    var name = trim(els.modalNameInput.value);
    if (!name) {
      window.alert('項目名を入力してください。');
      els.modalNameInput.focus();
      return;
    }

    var amount = sanitizeAmount(els.modalAmountInput.value);
    var month = getCurrentMonth();

    if (modalMode === 'income') {
      var incomeItem = {
        id: makeId('inc'),
        templateId: makeId('tpl'),
        name: name,
        amount: amount
      };
      month.incomes.push(incomeItem);
      syncIncomeTemplate(incomeItem);
      saveState();
      closeModal();
      renderIncomeList(month.incomes);
      renderSummaryAndCharts();
      return;
    }

    var isFixed = !!els.modalFixedInput.checked;
    var expenseItem = {
      id: makeId('exp'),
      templateId: isFixed ? makeId('tpl') : '',
      name: name,
      amount: amount,
      isFixed: isFixed
    };
    month.expenses.push(expenseItem);
    syncFixedTemplate(expenseItem);
    saveState();
    closeModal();
    renderExpenseList(month.expenses);
    renderSummaryAndCharts();
  }

  function renderSummaryAndCharts() {
    var month = getCurrentMonth();
    var totals = calculateTotals(month);
    els.incomeTotal.textContent = formatCurrency(totals.income);
    els.expenseTotal.textContent = formatCurrency(totals.expense);
    els.savingsTotal.textContent = formatCurrency(totals.savings);
    els.goalAmount.textContent = formatCurrency(state.settings.monthlySavingsGoal || 0);
    els.fixedExpenseTotal.textContent = formatCurrency(totals.fixedExpense);
    els.variableExpenseTotal.textContent = formatCurrency(totals.variableExpense);
    els.savingsRate.textContent = formatPercent(totals.savingsRate);
    renderCharts();
  }

  function renderCharts() {
    var month = getCurrentMonth();
    var totals = calculateTotals(month);
    var fixedPercent = 0;
    var variablePercent = 0;

    if (totals.expense > 0) {
      fixedPercent = Math.round((totals.fixedExpense / totals.expense) * 100);
      variablePercent = 100 - fixedPercent;
      els.expenseMixChart.style.background = 'conic-gradient(var(--income) 0 ' + fixedPercent + '%, var(--expense) ' + fixedPercent + '% 100%)';
    } else {
      els.expenseMixChart.style.background = 'conic-gradient(#dfe4ee 0 100%)';
    }

    els.fixedLegend.textContent = fixedPercent + '%';
    els.variableLegend.textContent = variablePercent + '%';

    var history = getMonthHistory(6);
    renderBars(
      els.expenseTrendChart,
      history.map(function (entry) {
        return {
          label: entry.shortLabel,
          value: entry.totals.expense,
          displayValue: shortYen(entry.totals.expense),
          variant: 'secondary'
        };
      })
    );

    renderBars(
      els.savingsRateChart,
      history.map(function (entry) {
        return {
          label: entry.shortLabel,
          value: Math.max(0, entry.totals.savingsRate),
          max: 150,
          displayValue: Math.round(Math.max(0, entry.totals.savingsRate)) + '%',
          variant: entry.totals.savingsRate >= 100 ? 'success' : ''
        };
      })
    );
  }

  function renderBars(container, items) {
    container.innerHTML = '';
    var maxValue = 1;
    items.forEach(function (item) {
      var candidate = typeof item.max === 'number' ? item.max : item.value;
      if (candidate > maxValue) maxValue = candidate;
    });

    items.forEach(function (item) {
      var value = item.value || 0;
      var height = Math.max(6, (value / maxValue) * 100);
      var group = document.createElement('div');
      group.className = 'bar-group';
      group.innerHTML =
        '<div class="bar-value">' + escapeHtml(item.displayValue) + '</div>' +
        '<div class="bar-track"><div class="bar-fill ' + escapeHtml(item.variant || '') + '" style="height:' + height + '%"></div></div>' +
        '<div class="bar-label">' + escapeHtml(item.label) + '</div>';
      container.appendChild(group);
    });
  }

  function calculateTotals(month) {
    var income = sumAmounts(month.incomes);
    var expense = sumAmounts(month.expenses);
    var fixedExpense = sumAmounts(month.expenses.filter(function (item) { return !!item.isFixed; }));
    var variableExpense = Math.max(0, expense - fixedExpense);
    var savings = income - expense;
    var goal = state.settings.monthlySavingsGoal || 0;
    var savingsRate = goal > 0 ? (Math.max(0, savings) / goal) * 100 : 0;
    return {
      income: income,
      expense: expense,
      fixedExpense: fixedExpense,
      variableExpense: variableExpense,
      savings: savings,
      savingsRate: savingsRate
    };
  }

  function getMonthHistory(count) {
    var keys = [];
    for (var i = count - 1; i >= 0; i -= 1) {
      var key = shiftMonthKey(currentMonthKey, -i);
      ensureMonth(key);
      keys.push(key);
    }
    return keys.map(function (key) {
      return {
        key: key,
        shortLabel: formatShortMonthLabel(key),
        totals: calculateTotals(state.months[key])
      };
    });
  }

  function updateMonthButtons() {
    els.nextMonthBtn.disabled = !canMoveMonth(1);
  }

  function canMoveMonth(offset) {
    var currentDate = parseMonthKey(currentMonthKey);
    var diff = monthDiff(baseMonth, currentDate) + offset;
    return diff <= MONTH_LIMIT_FORWARD;
  }

  function updateCarouselDots() {
    var width = els.chartCarousel.clientWidth || 1;
    var index = Math.round(els.chartCarousel.scrollLeft / width);
    els.dotIndicators.forEach(function (dot, i) {
      dot.classList.toggle('active', i === index);
    });
  }

  function ensureMonth(monthKey) {
    if (!state.months[monthKey]) {
      state.months[monthKey] = makeMonthDataFromTemplates();
      saveState();
    }
  }

  function makeMonthDataFromTemplates() {
    return {
      incomes: state.settings.incomeTemplates.map(function (template) {
        return {
          id: makeId('inc'),
          templateId: template.id,
          name: template.name,
          amount: 0
        };
      }),
      expenses: state.settings.fixedExpenseTemplates.map(function (template) {
        return {
          id: makeId('exp'),
          templateId: template.id,
          name: template.name,
          amount: sanitizeAmount(template.amount),
          isFixed: true
        };
      }),
      note: ''
    };
  }

  function syncIncomeTemplate(item) {
    var templates = state.settings.incomeTemplates;
    if (!item.templateId) {
      item.templateId = makeId('tpl');
    }
    var found = templates.find(function (template) { return template.id === item.templateId; });
    if (!found) {
      templates.push({ id: item.templateId, name: item.name || '' });
      return;
    }
    found.name = item.name || '';
  }

  function syncFixedTemplate(item) {
    var templates = state.settings.fixedExpenseTemplates;
    if (!item.isFixed) return;
    if (!item.templateId) {
      item.templateId = makeId('tpl');
    }
    var found = templates.find(function (template) { return template.id === item.templateId; });
    if (!found) {
      templates.push({ id: item.templateId, name: item.name || '', amount: sanitizeAmount(item.amount) });
      return;
    }
    found.name = item.name || '';
    found.amount = sanitizeAmount(item.amount);
  }

  function removeFixedTemplateById(templateId) {
    if (!templateId) return;
    state.settings.fixedExpenseTemplates = state.settings.fixedExpenseTemplates.filter(function (template) {
      return template.id !== templateId;
    });
  }

  function deleteIncome(id) {
    var month = getCurrentMonth();
    month.incomes = month.incomes.filter(function (item) { return item.id !== id; });
  }

  function deleteExpense(id) {
    var month = getCurrentMonth();
    var target = month.expenses.find(function (item) { return item.id === id; });
    month.expenses = month.expenses.filter(function (item) { return item.id !== id; });
    if (target && target.isFixed && target.templateId) {
      removeFixedTemplateById(target.templateId);
    }
  }

  function findItemById(mode, id) {
    var list = mode === 'income' ? getCurrentMonth().incomes : getCurrentMonth().expenses;
    return list.find(function (item) { return item.id === id; });
  }

  function getCurrentMonth() {
    ensureMonth(currentMonthKey);
    return state.months[currentMonthKey];
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return clone(defaultState);
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return clone(defaultState);
      var merged = clone(defaultState);
      if (parsed.settings && typeof parsed.settings === 'object') {
        merged.settings.monthlySavingsGoal = sanitizeAmount(parsed.settings.monthlySavingsGoal);
        merged.settings.incomeTemplates = Array.isArray(parsed.settings.incomeTemplates) && parsed.settings.incomeTemplates.length
          ? parsed.settings.incomeTemplates.map(normalizeIncomeTemplate)
          : merged.settings.incomeTemplates;
        merged.settings.fixedExpenseTemplates = Array.isArray(parsed.settings.fixedExpenseTemplates)
          ? parsed.settings.fixedExpenseTemplates.map(normalizeFixedTemplate)
          : merged.settings.fixedExpenseTemplates;
      }
      merged.months = normalizeMonths(parsed.months || {});
      return merged;
    } catch (error) {
      return clone(defaultState);
    }
  }

  function normalizeMonths(months) {
    var normalized = {};
    Object.keys(months).forEach(function (key) {
      var month = months[key] || {};
      normalized[key] = {
        incomes: Array.isArray(month.incomes) ? month.incomes.map(normalizeIncomeItem) : [],
        expenses: Array.isArray(month.expenses) ? month.expenses.map(normalizeExpenseItem) : [],
        note: typeof month.note === 'string' ? month.note : ''
      };
    });
    return normalized;
  }

  function normalizeIncomeTemplate(item) {
    return {
      id: item && item.id ? String(item.id) : makeId('tpl'),
      name: item && item.name ? String(item.name) : ''
    };
  }

  function normalizeFixedTemplate(item) {
    return {
      id: item && item.id ? String(item.id) : makeId('tpl'),
      name: item && item.name ? String(item.name) : '',
      amount: sanitizeAmount(item && item.amount)
    };
  }

  function normalizeIncomeItem(item) {
    return {
      id: item && item.id ? String(item.id) : makeId('inc'),
      templateId: item && item.templateId ? String(item.templateId) : '',
      name: item && item.name ? String(item.name) : '',
      amount: sanitizeAmount(item && item.amount)
    };
  }

  function normalizeExpenseItem(item) {
    return {
      id: item && item.id ? String(item.id) : makeId('exp'),
      templateId: item && item.templateId ? String(item.templateId) : '',
      name: item && item.name ? String(item.name) : '',
      amount: sanitizeAmount(item && item.amount),
      isFixed: !!(item && item.isFixed)
    };
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function exportJson() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'bb-budget-' + currentMonthKey + '.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  function importJson(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        if (!parsed.settings || !parsed.months) throw new Error('invalid');
        state = loadImportedState(parsed);
        ensureMonth(currentMonthKey);
        saveState();
        renderAll();
        window.alert('データを読み込みました。');
      } catch (error) {
        window.alert('JSONの読み込みに失敗しました。');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function loadImportedState(parsed) {
    var imported = clone(defaultState);
    imported.settings.monthlySavingsGoal = sanitizeAmount(parsed.settings.monthlySavingsGoal);
    imported.settings.incomeTemplates = Array.isArray(parsed.settings.incomeTemplates) && parsed.settings.incomeTemplates.length
      ? parsed.settings.incomeTemplates.map(normalizeIncomeTemplate)
      : imported.settings.incomeTemplates;
    imported.settings.fixedExpenseTemplates = Array.isArray(parsed.settings.fixedExpenseTemplates)
      ? parsed.settings.fixedExpenseTemplates.map(normalizeFixedTemplate)
      : imported.settings.fixedExpenseTemplates;
    imported.months = normalizeMonths(parsed.months || {});
    return imported;
  }

  function clearOldServiceWorkers() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistrations().then(function (registrations) {
      registrations.forEach(function (registration) {
        registration.unregister();
      });
    }).catch(function () {});
    if (!('caches' in window)) return;
    caches.keys().then(function (keys) {
      keys.forEach(function (key) {
        caches.delete(key);
      });
    }).catch(function () {});
  }

  function sumAmounts(items) {
    return items.reduce(function (sum, item) {
      return sum + sanitizeAmount(item.amount);
    }, 0);
  }

  function sanitizeAmount(value) {
    var num = Number(value);
    if (!isFinite(num) || num < 0) return 0;
    return Math.round(num);
  }

  function formatCurrency(value) {
    var num = sanitizeAmount(value);
    return '¥' + num.toLocaleString('ja-JP');
  }

  function shortYen(value) {
    var num = sanitizeAmount(value);
    if (num >= 100000) return (Math.round(num / 10000) / 10).toString() + '万';
    return '¥' + num.toLocaleString('ja-JP');
  }

  function formatPercent(value) {
    if (!isFinite(value)) return '0%';
    var rounded = Math.round(value * 10) / 10;
    return String(rounded).replace(/\.0$/, '') + '%';
  }

  function monthKeyFromDate(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1);
  }

  function parseMonthKey(key) {
    var parts = String(key).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
  }

  function shiftMonthKey(key, offset) {
    var date = parseMonthKey(key);
    date.setMonth(date.getMonth() + offset);
    return monthKeyFromDate(date);
  }

  function formatMonthLabel(key) {
    var date = parseMonthKey(key);
    return date.getFullYear() + '年' + (date.getMonth() + 1) + '月';
  }

  function formatShortMonthLabel(key) {
    var date = parseMonthKey(key);
    return (date.getMonth() + 1) + '月';
  }

  function monthDiff(base, target) {
    return (target.getFullYear() - base.getFullYear()) * 12 + (target.getMonth() - base.getMonth());
  }

  function makeId(prefix) {
    idCounter += 1;
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '-' + idCounter;
  }

  function numberInputValue(value) {
    var num = sanitizeAmount(value);
    return num === 0 ? '' : String(num);
  }

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function trim(value) {
    return String(value == null ? '' : value).trim();
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }
})();
