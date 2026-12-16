// Dashboard client script: currency terms, extraction settings, init.
// Extracted verbatim; concatenated in order by dashboard.html.ts.
export const SCRIPT_TERMS = `    // ─── Currency Terms & Extraction Settings ───
    let currentTerms = (function() {
      try {
        const el = document.getElementById('initial-dashboard-state');
        if (el) {
          const state = JSON.parse(el.textContent || '{}');
          if (Array.isArray(state.terms)) return state.terms;
        }
      } catch (e) {}
      return [];
    })();
    let activeTestTerm = null;

    const FLAG_EMOJIS = {
      us: '🇺🇸', eu: '🇪🇺', gb: '🇬🇧', tr: '🇹🇷', tn: '🇹🇳', eg: '🇪🇬',
      ae: '🇦🇪', sa: '🇸🇦', qa: '🇶🇦', kw: '🇰🇼', jo: '🇯🇴', bh: '🇧🇭',
      cn: '🇨🇳', ca: '🇨🇦', ch: '🇨🇭', gold: '🪙', silver: '🥈', ly: '🇱🇾'
    };

    function getFlagEmoji(code) {
      if (!code) return '💵';
      return FLAG_EMOJIS[code.toLowerCase()] || '💵';
    }

    function renderTermsCards(termsToRender) {
      const container = document.getElementById('terms-cards-container');
      const badgeCount = document.getElementById('terms-count-badge');
      if (!container) return;

      const terms = termsToRender || currentTerms || [];
      if (badgeCount) badgeCount.textContent = String(terms.length);

      if (!terms || terms.length === 0) {
        container.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding:30px 16px; background:#0f172a; border-radius:12px; border:1px dashed #334155; color:#94a3b8;">' +
          '<div style="color:#fbbf24; margin-bottom:8px; display:flex; justify-content:center;">' + uiIcon('coins', 24) + '</div>' +
          '<div style="font-size:14px; font-weight:700; color:#f1f5f9; margin-bottom:4px;">لا توجد شروط عملات مضافة</div>' +
          '<div style="font-size:12px; margin-bottom:12px;">أضف عملة جديدة أو قم بالمزامنة من قاعدة البيانات</div>' +
          '<button class="btn btn-primary btn-sm" onclick="openTermModal()">' + uiIcon('plus', 14) + ' إضافة عملة جديدة</button>' +
        '</div>';
        return;
      }

      let html = '';
      for (const t of terms) {
        const flagEmoji = getFlagEmoji(t.flag);
        const minVal = Number(t.min).toFixed(2);
        const maxVal = Number(t.max).toFixed(2);
        const safeRegex = escapeHtml(t.regex || '');

        html += '<div class="term-card" id="term-card-' + escapeHtml(t.id) + '">' +
          '<div>' +
            '<div class="term-header">' +
              '<div class="term-title">' +
                '<span style="font-size:18px;">' + flagEmoji + '</span>' +
                '<span>' + escapeHtml(t.name) + '</span>' +
              '</div>' +
              '<span class="term-badge">' + escapeHtml(t.id) + '</span>' +
            '</div>' +
            '<div style="margin: 8px 0 6px 0;">' +
              '<div style="font-size:10px; color:#94a3b8; margin-bottom:2px;">شرط قبول السعر (نطاق المطابقة):</div>' +
              '<div class="term-range-badge">' +
                '<span>من </span>' +
                '<span class="font-num" style="color:#ffffff;">' + minVal + '</span>' +
                '<span> إلى </span>' +
                '<span class="font-num" style="color:#ffffff;">' + maxVal + ' د.ل</span>' +
                (t.isInverse ? '<span style="color:#f59e0b; font-size:10px; margin-right:4px;">(معكوس 1/x)</span>' : '') +
              '</div>' +
            '</div>' +
            '<div>' +
              '<div style="font-size:10px; color:#64748b; margin-bottom:2px;">نمط المطابقة (Regex):</div>' +
              '<div class="term-regex-box">' + safeRegex + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex; gap:4px; margin-top:4px; border-top:1px solid #334155; padding-top:8px;">' +
            '<button class="btn btn-secondary btn-sm" style="flex:1; font-size:11px;" onclick="openTermModal(' + jsArg(t.id) + ')">' + uiIcon('edit', 12) + ' تعديل</button>' +
            '<button class="btn btn-secondary btn-sm" style="flex:1; font-size:11px;" onclick="openTestTermModal(' + jsArg(t.id) + ')">' + uiIcon('flask', 12) + ' تجربة</button>' +
            '<button class="btn btn-danger btn-sm" style="padding:4px 8px; font-size:11px;" onclick="deleteTerm(' + jsArg(t.id) + ')" aria-label="حذف العملة" title="حذف العملة">' + uiIcon('trash', 12) + '</button>' +
          '</div>' +
        '</div>';
      }
      container.innerHTML = html;
    }

    function filterTermsCards() {
      const q = (document.getElementById('terms-search-input')?.value || '').trim().toLowerCase();
      if (!q) {
        renderTermsCards(currentTerms);
        return;
      }
      const filtered = currentTerms.filter(t => 
        t.name.toLowerCase().includes(q) || 
        t.id.toLowerCase().includes(q) ||
        (t.regex && t.regex.toLowerCase().includes(q))
      );
      renderTermsCards(filtered);
    }

    function openTermModal(termId) {
      const modal = document.getElementById('term-modal');
      const isEditInput = document.getElementById('term-modal-is-edit');
      const idInput = document.getElementById('term-modal-id');
      const nameInput = document.getElementById('term-modal-name');
      const flagInput = document.getElementById('term-modal-flag');
      const minInput = document.getElementById('term-modal-min');
      const maxInput = document.getElementById('term-modal-max');
      const keywordsInput = document.getElementById('term-modal-keywords');
      const regexInput = document.getElementById('term-modal-regex');
      const inverseInput = document.getElementById('term-modal-inverse');
      const titleEl = document.getElementById('term-modal-title');

      if (!modal) return;

      if (termId) {
        const term = currentTerms.find(t => t.id === termId);
        if (!term) return;
        if (titleEl) titleEl.textContent = 'تعديل شروط: ' + term.name + ' (' + term.id + ')';
        if (isEditInput) isEditInput.value = '1';
        if (idInput) {
          idInput.value = term.id;
          idInput.disabled = true;
        }
        if (nameInput) nameInput.value = term.name;
        if (flagInput) flagInput.value = term.flag || 'ly';
        if (minInput) minInput.value = term.min;
        if (maxInput) maxInput.value = term.max;
        if (regexInput) regexInput.value = term.regex;
        if (inverseInput) inverseInput.checked = Boolean(term.isInverse);
        if (keywordsInput) {
          const matchWords = term.regex.match(/\(\?:([^\)]+)\)/);
          if (matchWords && matchWords[1]) {
            keywordsInput.value = matchWords[1].split('|').slice(0, 5).join(', ');
          } else {
            keywordsInput.value = '';
          }
        }
      } else {
        if (titleEl) titleEl.textContent = 'إضافة عملة جديدة وشروط الاستخراج';
        if (isEditInput) isEditInput.value = '0';
        if (idInput) {
          idInput.value = '';
          idInput.disabled = false;
        }
        if (nameInput) nameInput.value = '';
        if (flagInput) flagInput.value = 'us';
        if (minInput) minInput.value = '9.00';
        if (maxInput) maxInput.value = '12.00';
        if (keywordsInput) keywordsInput.value = '';
        if (regexInput) regexInput.value = '(?:كود_العملة|الاسم)[^\\d]{0,40}(\\d{1,3}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^\\d]{0,15}(\\d{1,3}(?:[\\.,]\\d{1,4})?))?';
        if (inverseInput) inverseInput.checked = false;
      }

      modal.classList.remove('hidden');
    }

    function closeTermModal() {
      const modal = document.getElementById('term-modal');
      if (modal) modal.classList.add('hidden');
    }

    function autoGenerateRegexFromKeywords() {
      const keywordsRaw = document.getElementById('term-modal-keywords')?.value.trim();
      const code = document.getElementById('term-modal-id')?.value.trim();
      const name = document.getElementById('term-modal-name')?.value.trim();

      const wordsSet = new Set();
      if (code) wordsSet.add(code);
      if (name) wordsSet.add(name);

      if (keywordsRaw) {
        keywordsRaw.split(/[,،]+/).map(w => w.trim()).filter(Boolean).forEach(w => wordsSet.add(w));
      }

      if (wordsSet.size === 0) {
        showToast('اكتب بعض الكلمات الدلالية أولاً', true);
        return;
      }

      const specialChars = ['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', String.fromCharCode(92), '/'];
      const escapedWords = Array.from(wordsSet).map(w => {
        let res = '';
        for (let i = 0; i < w.length; i++) {
          const ch = w[i];
          if (specialChars.indexOf(ch) !== -1) res += String.fromCharCode(92) + ch;
          else res += ch;
        }
        return res;
      });
      const pattern = '(?:' + escapedWords.join('|') + ')[^0-9]{0,40}([0-9]+(?:[.,][0-9]+)?)(?:\\s+(?:بيع|شراء)?[^0-9]{0,15}([0-9]+(?:[.,][0-9]+)?))?';
      
      const regexInput = document.getElementById('term-modal-regex');
      if (regexInput) regexInput.value = pattern;
      showToast('تم توليد نمط Regex بنجاح');
    }

    async function saveTermModal() {
      const id = document.getElementById('term-modal-id')?.value.trim().toUpperCase();
      const name = document.getElementById('term-modal-name')?.value.trim();
      const flag = document.getElementById('term-modal-flag')?.value.trim() || 'ly';
      const min = parseFloat(document.getElementById('term-modal-min')?.value);
      const max = parseFloat(document.getElementById('term-modal-max')?.value);
      const regex = document.getElementById('term-modal-regex')?.value.trim();
      const isInverse = Boolean(document.getElementById('term-modal-inverse')?.checked);

      if (!id) {
        showToast('يرجى إدخال كود العملة الفريد (ID)', true);
        return;
      }
      if (!name) {
        showToast('يرجى إدخال اسم العملة', true);
        return;
      }
      if (isNaN(min) || isNaN(max)) {
        showToast('الحد الأدنى والأقصى يجب أن يكونا أرقاماً صحيحة', true);
        return;
      }
      if (min > max) {
        showToast('الحد الأدنى لا يمكن أن يتجاوز الحد الأقصى', true);
        return;
      }
      if (!regex) {
        showToast('يرجى كتابة أو توليد نمط المطابقة (Regex)', true);
        return;
      }

      showToast('جاري حفظ العملة في قاعدة البيانات...');
      try {
        const res = await fetch('/api/dashboard/settings/terms/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, name, flag, min, max, regex, isInverse })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          currentTerms = data.terms;
          renderTermsCards(currentTerms);
          closeTermModal();
        } else {
          showToast('فشل الحفظ: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function deleteTerm(termId) {
      const term = currentTerms.find(t => t.id === termId);
      const label = term ? term.name + ' (' + term.id + ')' : termId;
      if (!confirm('هل أنت متأكد من حذف العملة [' + label + '] من شروط الاستخراج؟')) {
        return;
      }

      showToast('جاري حذف العملة ' + termId + '...');
      try {
        const res = await fetch('/api/dashboard/settings/terms/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: termId })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          currentTerms = data.terms;
          renderTermsCards(currentTerms);
        } else {
          showToast('فشل الحذف: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function syncTermsFromDB() {
      showToast('جاري مزامنة شروط العملات من جدول قاعدة البيانات...');
      try {
        const res = await fetch('/api/dashboard/settings/terms/sync-db', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          currentTerms = data.terms;
          renderTermsCards(currentTerms);
          showToast('تمت مزامنة ' + currentTerms.length + ' عملة من قاعدة البيانات بنجاح');
        } else {
          showToast('فشل المزامنة: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    function openTestTermModal(termId) {
      activeTestTerm = currentTerms.find(t => t.id === termId);
      if (!activeTestTerm) return;

      const modal = document.getElementById('test-term-modal');
      const infoEl = document.getElementById('test-term-info');
      const textInput = document.getElementById('test-term-text');
      const resultBox = document.getElementById('test-term-result');

      if (infoEl) {
        infoEl.innerHTML = 'اختبار عملة: <strong>' + escapeHtml(activeTestTerm.name) + ' (' + escapeHtml(activeTestTerm.id) + ')</strong> | ' +
          'النطاق المشروط: <strong style="color:#34d399;">[' + activeTestTerm.min + ' - ' + activeTestTerm.max + '] د.ل</strong>';
      }
      if (textInput) {
        textInput.value = 'سعر ' + activeTestTerm.name + ' كاش اليوم 9.60 بيع و 9.58 شراء في طرابلس';
      }
      if (resultBox) {
        resultBox.classList.add('hidden');
        resultBox.textContent = '';
      }
      if (modal) modal.classList.remove('hidden');
    }

    function closeTestTermModal() {
      const modal = document.getElementById('test-term-modal');
      if (modal) modal.classList.add('hidden');
      activeTestTerm = null;
    }

    async function executeTermTest() {
      if (!activeTestTerm) return;
      const text = document.getElementById('test-term-text')?.value.trim();
      const resultBox = document.getElementById('test-term-result');

      if (!text) {
        showToast('ألصق نصاً للاختبار أولاً', true);
        return;
      }

      if (resultBox) {
        resultBox.classList.remove('hidden');
        resultBox.style.background = '#0f172a';
        resultBox.style.border = '1px solid #334155';
        resultBox.innerHTML = '<span style="color:#38bdf8;">جاري فحص النص وتطبيق شروط الاستخراج...</span>';
      }

      try {
        const res = await fetch('/api/dashboard/settings/terms/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: activeTestTerm.id,
            regex: activeTestTerm.regex,
            min: activeTestTerm.min,
            max: activeTestTerm.max,
            isInverse: activeTestTerm.isInverse,
            text: text
          })
        });
        const data = await res.json();
        if (data.success && resultBox) {
          if (data.matched) {
            resultBox.style.background = data.withinRange ? 'rgba(16, 185, 129, 0.15)' : 'rgba(244, 63, 94, 0.15)';
            resultBox.style.border = data.withinRange ? '1px solid #10b981' : '1px solid #f43f5e';
            resultBox.innerHTML = '<div style="font-weight:700; margin-bottom:4px; color:' + (data.withinRange ? '#34d399' : '#fda4af') + '">' + escapeHtml(data.message) + '</div>' +
              '<div style="font-size:11px; color:#cbd5e1;">النص المطابق: <code>' + escapeHtml(data.fullMatch || '') + '</code></div>' +
              '<div style="font-size:11px; color:#cbd5e1;">السعر المستخرج: <strong>' + Number(data.capturedValue) + '</strong> د.ل</div>' +
              '<div style="font-size:11px; color:#94a3b8;">شروط النطاق: [' + activeTestTerm.min + ' - ' + activeTestTerm.max + ']</div>';
          } else {
            resultBox.style.background = 'rgba(245, 158, 11, 0.15)';
            resultBox.style.border = '1px solid #f59e0b';
            resultBox.innerHTML = '<div style="color:#fbbf24; font-weight:700;">لم يتم التعرف على هذه العملة في النص المدخل</div>' +
              '<div style="font-size:11px; color:#94a3b8; margin-top:2px;">تأكد من أن النص يحتوي على إحدى الكلمات الدلالية المحددة في النمط.</div>';
          }
        }
      } catch (err) {
        if (resultBox) {
          resultBox.innerHTML = '<span style="color:#fda4af;">خطأ: ' + escapeHtml(err.message) + '</span>';
        }
      }
    }

    function startPolling() {
      if (pollTimer || document.visibilityState === 'hidden') return;
      pollTimer = setInterval(fetchDashboardData, pollInterval);
    }

    function stopPolling() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    function closeAllModals() {
      closeRateModal();
      closeBroadcastPreviewModal();
      closeManualBatchModal();
      closeTermModal();
      closeTestTermModal();
    }

    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') closeAllModals();
    });

    document.addEventListener('click', function(e) {
      if (e.target && e.target.classList && e.target.classList.contains('modal-overlay')) {
        e.target.classList.add('hidden');
        if (e.target.id === 'test-term-modal') activeTestTerm = null;
      }
    });

    document.addEventListener('visibilitychange', function() {
      if (document.visibilityState === 'hidden') {
        stopPolling();
        stopFastWaPoll();
      } else {
        startPolling();
        fetchDashboardData(false);
        if (lastWaStatus === 'connecting' || lastWaStatus === 'scan_qr') {
          scheduleFastWaPoll();
        }
      }
    });

    // Load initial state
    try {
      const stateEl = document.getElementById('initial-dashboard-state');
      if (stateEl && stateEl.textContent) {
        const parsed = JSON.parse(stateEl.textContent.trim());
        if (parsed && parsed.rates) {
          currentRates = parsed.rates;
          renderUI(parsed);
        }
      }
    } catch (e) {}

    // Background fetch & visibility-aware polling
    fetchDashboardData();
    renderTermsCards(currentTerms);
    startPolling();`;
