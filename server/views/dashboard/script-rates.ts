// Dashboard client script: manual batch rates entry.
// Extracted verbatim; concatenated in order by dashboard.html.ts.
export const SCRIPT_RATES = `    // ─── Manual Batch Rates Entry & Intelligent Auto-Broadcast ───
    let activeBatchCategory = 'currencies'; // 'currencies' | 'metals'
    let batchItemsState = [];

    const CURRENCY_DEFINITIONS = [
      { code: 'USD', name: 'دولار أمريكي (كاش)', flag: 'us', decimals: 3 },
      { code: 'USD_CHECKS', name: 'دولار أمريكي (صكوك)', flag: 'us', decimals: 3 },
      { code: 'EUR', name: 'يورو أوروبي', flag: 'eu', decimals: 3 },
      { code: 'GBP', name: 'جنيه إسترليني', flag: 'gb', decimals: 3 },
      { code: 'TND', name: 'دينار تونسي', flag: 'tn', decimals: 3 },
      { code: 'EGP', name: 'جنيه مصري', flag: 'eg', decimals: 3 },
      { code: 'TRY', name: 'ليرة تركية', flag: 'tr', decimals: 3 },
      { code: 'JOD', name: 'دينار أردني', flag: 'jo', decimals: 3 },
      { code: 'AED', name: 'درهم إماراتي', flag: 'ae', decimals: 3 },
      { code: 'SAR', name: 'ريال سعودي', flag: 'sa', decimals: 3 },
      { code: 'QAR', name: 'ريال قطري', flag: 'qa', decimals: 3 },
      { code: 'KWD', name: 'دينار كويتي', flag: 'kw', decimals: 3 },
      { code: 'BHD', name: 'دينار بحريني', flag: 'bh', decimals: 3 },
      { code: 'USD_TR', name: 'حوالات تركيا', flag: 'tr', decimals: 3 },
      { code: 'USD_AE', name: 'حوالات دبي', flag: 'ae', decimals: 3 },
      { code: 'USD_CN', name: 'حوالات الصين', flag: 'cn', decimals: 3 },
      { code: 'CNY', name: 'يوان صيني', flag: 'cn', decimals: 3 }
    ];

    const METAL_DEFINITIONS = [
      { code: 'GOLD_SCRAP_18', name: 'ذهب كسر 18', flag: 'gold', decimals: 2 },
      { code: 'GOLD_SCRAP_21', name: 'ذهب كسر 21', flag: 'gold', decimals: 2 },
      { code: 'GOLD_CAST_18', name: 'ذهب مسبوك 18 (سبائك)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_CAST_21', name: 'ذهب مسبوك 21 (سبائك)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_CAST_24', name: 'ذهب مسبوك 24 (سبائك)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_EXT_18', name: 'ذهب خارجي 18', flag: 'gold', decimals: 2 },
      { code: 'GOLD_EXT_21', name: 'ذهب خارجي 21', flag: 'gold', decimals: 2 },
      { code: 'GOLD_LIRA_8G', name: 'ليرة ذهب (8 جرام)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_LIRA_14G', name: 'ليرة ذهب (14 جرام)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_MUJARA_14G', name: 'مجارة ذهب (14 جرام)', flag: 'gold', decimals: 2 },
      { code: 'SILVER_CAST_1000', name: 'مسبوك فضة 1000', flag: 'silver', decimals: 2 },
      { code: 'SILVER_SCRAP', name: 'فضة كسر (جرام)', flag: 'silver', decimals: 2 }
    ];

    function openManualBatchModal(category) {
      activeBatchCategory = category || 'currencies';
      const isMetals = activeBatchCategory === 'metals';

      const titleEl = document.getElementById('batch-modal-title');
      const subtitleEl = document.getElementById('batch-modal-subtitle');
      const searchInput = document.getElementById('batch-search-input');
      const modal = document.getElementById('manual-batch-modal');

      if (titleEl) {
        titleEl.innerHTML = isMetals 
          ? '<span style="color:#fbbf24; display:inline-flex;">' + uiIcon('coins', 18) + '</span><span>تحديث ونشر أسعار المعادن والذهب يدوياً</span>'
          : '<span style="color:#38bdf8; display:inline-flex;">' + uiIcon('dollar', 18) + '</span><span>تحديث ونشر أسعار العملات يدوياً</span>';
      }
      if (subtitleEl) {
        subtitleEl.textContent = isMetals
          ? 'حدد أصناف الذهب والفضة، أدخل الأسعار الجديدة، وسيتم حفظها في قاعدة البيانات ونشر نشرة احترافية مخصصة للمعادن.'
          : 'حدد العملات المراد تحديثها، أدخل الأسعار الجديدة، وسيتم حفظها في قاعدة البيانات ونشر نشرة السوق الموازي بتسلسل دقيق.';
      }
      if (searchInput) searchInput.value = '';

      const defs = isMetals ? METAL_DEFINITIONS : CURRENCY_DEFINITIONS;
      const seenCodes = new Set();
      batchItemsState = [];

      const currentParallel = (currentRates && currentRates.parallel) ? currentRates.parallel : {};

      // A definition with no extraction term (e.g. GOLD_CAST_21) would be
      // auto-selected from its stored price and make the server reject the
      // whole batch; only offer codes the server actually accepts.
      const termIds = Array.isArray(currentTerms) && currentTerms.length
        ? new Set(currentTerms.map(t => String(t.id).toUpperCase())) : null;
      for (const def of defs) {
        if (termIds && !termIds.has(def.code.toUpperCase())) continue;
        seenCodes.add(def.code.toUpperCase());
        const curVal = Number(currentParallel[def.code] || currentParallel[def.code.toLowerCase()] || 0);
        batchItemsState.push({
          code: def.code,
          name: def.name,
          flag: def.flag,
          decimals: def.decimals,
          oldRate: curVal,
          newRate: curVal,
          selected: curVal > 0
        });
      }

      // Check any terms from currentTerms that fit this category but weren't in default definitions
      if (Array.isArray(currentTerms)) {
        for (const t of currentTerms) {
          const tId = t.id.toUpperCase();
          if (seenCodes.has(tId)) continue;
          if (tId === 'OFFICIAL_USD') continue;

          const isMetalTerm = (t.flag === 'gold' || t.flag === 'silver' || tId.startsWith('GOLD_') || tId.startsWith('SILVER_'));
          if ((isMetals && isMetalTerm) || (!isMetals && !isMetalTerm)) {
            seenCodes.add(tId);
            const curVal = Number(currentParallel[t.id] || currentParallel[t.id.toLowerCase()] || 0);
            batchItemsState.push({
              code: t.id,
              name: t.name,
              flag: t.flag || (isMetals ? 'gold' : 'us'),
              decimals: isMetals ? 2 : 3,
              oldRate: curVal,
              newRate: curVal,
              selected: curVal > 0
            });
          }
        }
      }

      renderBatchModalItems();
      if (modal) modal.classList.remove('hidden');
    }

    function closeManualBatchModal() {
      const modal = document.getElementById('manual-batch-modal');
      if (modal) modal.classList.add('hidden');
    }

    function selectAllBatchItems(selectAll) {
      for (const item of batchItemsState) {
        item.selected = Boolean(selectAll);
      }
      renderBatchModalItems();
    }

    function filterBatchModalItems() {
      renderBatchModalItems();
    }

    function onBatchItemPriceChange(code, val) {
      const item = batchItemsState.find(i => i.code === code);
      if (!item) return;
      const num = parseFloat(val);
      item.newRate = isNaN(num) ? 0 : num;
      if (item.newRate > 0) {
        item.selected = true;
        const chk = document.getElementById('batch-chk-' + code);
        if (chk) chk.checked = true;
      }
      updateBatchItemRowDiff(item);
      updateBatchCounts();
    }

    function toggleBatchItemSelection(code, forceVal) {
      const item = batchItemsState.find(i => i.code === code);
      if (!item) return;
      if (typeof forceVal === 'boolean') {
        item.selected = forceVal;
      } else {
        item.selected = !item.selected;
      }
      updateBatchCounts();
    }

    function updateBatchCounts() {
      const selectedCount = batchItemsState.filter(i => i.selected).length;
      const totalCount = batchItemsState.length;
      const selBadge = document.getElementById('batch-selected-count');
      const totBadge = document.getElementById('batch-total-count');
      if (selBadge) selBadge.textContent = String(selectedCount);
      if (totBadge) totBadge.textContent = String(totalCount);
    }

    function updateBatchItemRowDiff(item) {
      const diffBadge = document.getElementById('batch-diff-' + item.code);
      if (!diffBadge) return;

      const oldR = Number(item.oldRate) || 0;
      const newR = Number(item.newRate) || 0;

      if (newR <= 0) {
        diffBadge.innerHTML = '<span style="color:#64748b; font-size:11px;">--</span>';
        return;
      }

      const diff = newR - oldR;
      const absDiff = Math.abs(diff);
      const dec = item.decimals || 3;

      if (oldR > 0 && Math.abs(diff) >= 0.0001) {
        if (diff > 0) {
          diffBadge.innerHTML = '<span style="color:#34d399; font-weight:700; font-size:11px; background:rgba(16,185,129,0.15); padding:2px 6px; border-radius:4px;" class="font-num">▲ +' + absDiff.toFixed(dec) + '</span>';
        } else {
          diffBadge.innerHTML = '<span style="color:#f87171; font-weight:700; font-size:11px; background:rgba(244,63,94,0.15); padding:2px 6px; border-radius:4px;" class="font-num">▼ -' + absDiff.toFixed(dec) + '</span>';
        }
      } else {
        diffBadge.innerHTML = '<span style="color:#94a3b8; font-size:11px; background:rgba(148,163,184,0.1); padding:2px 6px; border-radius:4px;">استقرار</span>';
      }
    }

    function renderBatchModalItems() {
      const container = document.getElementById('batch-items-container');
      if (!container) return;

      const q = (document.getElementById('batch-search-input')?.value || '').trim().toLowerCase();
      const filtered = q
        ? batchItemsState.filter(i => i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q))
        : batchItemsState;

      updateBatchCounts();

      if (filtered.length === 0) {
        container.innerHTML = '<div style="color:#94a3b8; font-size:12px; text-align:center; padding:25px;">لا توجد عناصر مطابقة لبحثك</div>';
        return;
      }

      let html = '';
      for (const item of filtered) {
        const flagIcon = getFlagEmoji(item.flag);
        const dec = item.decimals || (activeBatchCategory === 'metals' ? 2 : 3);
        const oldR = Number(item.oldRate) || 0;
        const newR = Number(item.newRate) || oldR;

        const isUp = oldR > 0 && newR > oldR;
        const isDown = oldR > 0 && newR < oldR;
        const diff = Math.abs(newR - oldR);

        let diffHtml = '<span style="color:#94a3b8; font-size:11px; background:rgba(148,163,184,0.1); padding:2px 6px; border-radius:4px;">استقرار</span>';
        if (oldR > 0 && Math.abs(newR - oldR) >= 0.0001) {
          if (isUp) {
            diffHtml = '<span style="color:#34d399; font-weight:700; font-size:11px; background:rgba(16,185,129,0.15); padding:2px 6px; border-radius:4px;" class="font-num">▲ +' + diff.toFixed(dec) + '</span>';
          } else if (isDown) {
            diffHtml = '<span style="color:#f87171; font-weight:700; font-size:11px; background:rgba(244,63,94,0.15); padding:2px 6px; border-radius:4px;" class="font-num">▼ -' + diff.toFixed(dec) + '</span>';
          }
        }

        html += '<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; background:#1e293b; border:1px solid #334155; border-radius:8px; padding:10px 12px; transition:border 0.15s;" id="batch-row-' + escapeHtml(item.code) + '">' +
          '<div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0;">' +
            '<input type="checkbox" id="batch-chk-' + escapeHtml(item.code) + '" ' + (item.selected ? 'checked' : '') + ' onchange="toggleBatchItemSelection(' + jsArg(item.code) + ', this.checked)" style="accent-color:#10b981; width:18px; height:18px; cursor:pointer;">' +
            '<span style="font-size:18px;">' + flagIcon + '</span>' +
            '<div style="min-width:0; flex:1;">' +
              '<div style="display:flex; align-items:center; gap:6px;">' +
                '<span style="font-size:13px; font-weight:700; color:#f8fafc;">' + escapeHtml(item.name) + '</span>' +
                '<span style="font-size:10px; background:#0f172a; color:#94a3b8; border:1px solid #334155; border-radius:4px; padding:1px 5px; font-family:monospace;">' + escapeHtml(item.code) + '</span>' +
              '</div>' +
              '<div style="font-size:11px; color:#94a3b8; margin-top:2px;">' +
                'السعر المسجل: <span class="font-num" style="color:#cbd5e1; font-weight:600;">' + (oldR > 0 ? oldR.toFixed(dec) : 'غير محدد') + ' د.ل</span>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div style="display:flex; align-items:center; gap:8px;">' +
            '<div id="batch-diff-' + escapeHtml(item.code) + '" style="min-width:70px; text-align:center;">' + diffHtml + '</div>' +
            '<div style="display:flex; align-items:center; gap:4px;">' +
              '<input type="number" step="any" id="batch-input-' + escapeHtml(item.code) + '" value="' + (newR > 0 ? newR : '') + '" placeholder="' + (oldR > 0 ? oldR.toFixed(dec) : '0.00') + '" class="form-input font-num" style="width:115px; font-size:14px; font-weight:700; text-align:center; padding:6px 8px; border-color:#38bdf8;" oninput="onBatchItemPriceChange(' + jsArg(item.code) + ', this.value)">' +
              '<span style="font-size:11px; color:#94a3b8;">د.ل</span>' +
            '</div>' +
          '</div>' +
        '</div>';
      }

      container.innerHTML = html;
    }

    async function submitManualBatchRates() {
      const selectedItems = batchItemsState.filter(i => i.selected && i.newRate > 0);
      if (selectedItems.length === 0) {
        showToast('يرجى تحديد عنصر واحد على الأقل وإدخال سعر صحيح أكبر من الصفر', true);
        return;
      }

      const batchUpdates = {};
      selectedItems.forEach(i => { batchUpdates[i.code] = i.newRate; });
      if (!confirmSuspiciousManualPrices(batchUpdates)) return;

      const autoBroadcast = Boolean(document.getElementById('batch-auto-broadcast')?.checked);
      const broadcastTarget = document.getElementById('batch-broadcast-target')?.value || 'all';
      const submitBtn = document.getElementById('btn-submit-batch');

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'جاري الحفظ والنشر...';
      }

      showToast('جاري حفظ الأسعار ومزامنة قاعدة البيانات والنشر...');

      try {
        const sendBatch = async confirmSuspicious => {
          const res = await fetch('/api/dashboard/manual-rates-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              category: activeBatchCategory,
              items: selectedItems,
              autoBroadcast,
              broadcastTarget,
              confirmSuspicious
            })
          });
          return res.json();
        };
        let data = await sendBatch(suspiciousManualPrices(batchUpdates).length > 0);
        if (data.requiresConfirmation && confirm(data.error + '\\nاضغط موافق للحفظ رغم التنبيه.')) {
          data = await sendBatch(true);
        }
        if (data.success) {
          showToast(data.message || 'تم حفظ ونشر الأسعار بنجاح!');
          closeManualBatchModal();
          fetchDashboardData();
        } else {
          showToast(data.error || 'فشل تحديث الأسعار', true);
        }
      } catch (err) {
        showToast('خطأ أثناء إرسال البيانات: ' + err.message, true);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = uiIcon('save', 14) + ' حفظ ونشر الآن';
        }
      }
    }
`;
