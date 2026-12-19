// Dashboard client script: dedicated manual rates table.
// Extracted verbatim; concatenated in order by dashboard.html.ts.
export const SCRIPT_RATES_TABLE = `    // ─── DEDICATED MANUAL RATES SECTION & EDITABLE TABLE ───
    let manualCategory = 'currencies'; // 'currencies' | 'metals'
    let manualTableRows = [];

    function selectManualCategory(cat) {
      manualCategory = cat || 'currencies';
      const isMetals = manualCategory === 'metals';

      const btnCur = document.getElementById('manual-cat-btn-currencies');
      const btnMet = document.getElementById('manual-cat-btn-metals');

      if (btnCur && btnMet) {
        if (isMetals) {
          btnCur.style.background = '#1e293b';
          btnCur.style.border = '1px solid #334155';
          btnCur.style.color = '#cbd5e1';
          btnCur.style.boxShadow = 'none';

          btnMet.style.background = 'linear-gradient(135deg, #d97706, #b45309)';
          btnMet.style.border = '2px solid #fbbf24';
          btnMet.style.color = '#ffffff';
          btnMet.style.boxShadow = '0 4px 14px rgba(217,119,6,0.35)';
        } else {
          btnMet.style.background = '#1e293b';
          btnMet.style.border = '1px solid #334155';
          btnMet.style.color = '#cbd5e1';
          btnMet.style.boxShadow = 'none';

          btnCur.style.background = 'linear-gradient(135deg, #0284c7, #0369a1)';
          btnCur.style.border = '2px solid #38bdf8';
          btnCur.style.color = '#ffffff';
          btnCur.style.boxShadow = '0 4px 14px rgba(2,132,199,0.35)';
        }
      }

      loadManualTableData();
    }

    function loadManualTableData() {
      const isMetals = manualCategory === 'metals';
      const defs = isMetals ? METAL_DEFINITIONS : CURRENCY_DEFINITIONS;
      const seenCodes = new Set();
      manualTableRows = [];

      const currentParallel = (currentRates && currentRates.parallel) ? currentRates.parallel : {};

      for (const def of defs) {
        seenCodes.add(def.code.toUpperCase());
        const curVal = Number(currentParallel[def.code] || currentParallel[def.code.toLowerCase()] || 0);
        manualTableRows.push({
          code: def.code,
          name: def.name,
          flag: def.flag,
          decimals: def.decimals,
          oldRate: curVal,
          newRate: curVal,
          selected: curVal > 0
        });
      }

      if (Array.isArray(currentTerms)) {
        for (const t of currentTerms) {
          const tId = t.id.toUpperCase();
          if (seenCodes.has(tId)) continue;
          if (tId === 'OFFICIAL_USD') continue;

          const isMetalTerm = (t.flag === 'gold' || t.flag === 'silver' || tId.startsWith('GOLD_') || tId.startsWith('SILVER_'));
          if ((isMetals && isMetalTerm) || (!isMetals && !isMetalTerm)) {
            seenCodes.add(tId);
            const curVal = Number(currentParallel[t.id] || currentParallel[t.id.toLowerCase()] || 0);
            manualTableRows.push({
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

      renderManualTable();
    }

    function toggleAllManualRows(selectAll) {
      for (const row of manualTableRows) {
        row.selected = Boolean(selectAll);
      }
      const masterChk = document.getElementById('manual-th-select-all');
      if (masterChk) masterChk.checked = Boolean(selectAll);
      renderManualTable();
    }

    function toggleManualRow(code, forceVal) {
      const row = manualTableRows.find(r => r.code === code);
      if (!row) return;
      row.selected = (typeof forceVal === 'boolean') ? forceVal : !row.selected;
      updateManualRowVisual(row);
      updateManualTableBadges();
    }

    function onManualTablePriceChange(code, val) {
      const row = manualTableRows.find(r => r.code === code);
      if (!row) return;
      const num = parseFloat(val);
      row.newRate = isNaN(num) ? 0 : num;
      if (row.newRate > 0) {
        row.selected = true;
        const chk = document.getElementById('manual-row-chk-' + code);
        if (chk) chk.checked = true;
      }
      updateManualRowVisual(row);
      updateManualTableBadges();
    }

    function resetManualTableToCurrentPrices() {
      const currentParallel = (currentRates && currentRates.parallel) ? currentRates.parallel : {};
      for (const row of manualTableRows) {
        const curVal = Number(currentParallel[row.code] || currentParallel[row.code.toLowerCase()] || 0);
        row.oldRate = curVal;
        row.newRate = curVal;
      }
      renderManualTable();
      showToast('تم استعادة الأسعار الحالية المسجلة');
    }

    function filterManualTableRows() {
      renderManualTable();
    }

    function updateManualTableBadges() {
      const selectedCount = manualTableRows.filter(r => r.selected).length;
      const totalCount = manualTableRows.length;
      const selBadge = document.getElementById('manual-table-selected-badge');
      const totBadge = document.getElementById('manual-table-total-badge');
      const masterChk = document.getElementById('manual-th-select-all');
      if (selBadge) selBadge.textContent = String(selectedCount);
      if (totBadge) totBadge.textContent = String(totalCount);
      if (masterChk) masterChk.checked = (selectedCount > 0 && selectedCount === totalCount);
    }

    function updateManualRowVisual(row) {
      const tr = document.getElementById('manual-tr-' + row.code);
      const diffBadge = document.getElementById('manual-diff-' + row.code);
      const statusBadge = document.getElementById('manual-status-' + row.code);

      if (tr) {
        if (row.selected) tr.classList.add('manual-row-selected');
        else tr.classList.remove('manual-row-selected');
      }

      if (statusBadge) {
        if (row.selected) {
          statusBadge.innerHTML = '<span style="color:#10b981; font-weight:700; font-size:11px; background:rgba(16,185,129,0.15); padding:3px 8px; border-radius:9999px;">✓ محدد</span>';
        } else {
          statusBadge.innerHTML = '<span style="color:#64748b; font-size:11px; background:rgba(100,116,139,0.15); padding:3px 8px; border-radius:9999px;">✕ مستبعد</span>';
        }
      }

      if (diffBadge) {
        const oldR = Number(row.oldRate) || 0;
        const newR = Number(row.newRate) || 0;
        const dec = row.decimals || (manualCategory === 'metals' ? 2 : 3);

        if (newR <= 0) {
          diffBadge.innerHTML = '<span style="color:#64748b; font-size:11px;">--</span>';
          return;
        }

        const diff = newR - oldR;
        const absDiff = Math.abs(diff);

        if (oldR > 0 && Math.abs(diff) >= 0.0001) {
          if (diff > 0) {
            diffBadge.innerHTML = '<span style="color:#34d399; font-weight:700; font-size:12px; background:rgba(16,185,129,0.15); padding:3px 8px; border-radius:6px;" class="font-num">▲ +' + absDiff.toFixed(dec) + '</span>';
          } else {
            diffBadge.innerHTML = '<span style="color:#f87171; font-weight:700; font-size:12px; background:rgba(244,63,94,0.15); padding:3px 8px; border-radius:6px;" class="font-num">▼ -' + absDiff.toFixed(dec) + '</span>';
          }
        } else {
          diffBadge.innerHTML = '<span style="color:#94a3b8; font-size:12px; background:rgba(148,163,184,0.1); padding:3px 8px; border-radius:6px;">استقرار</span>';
        }
      }
    }

    function renderManualTable() {
      const tbody = document.getElementById('manual-table-tbody');
      if (!tbody) return;

      if (!manualTableRows || manualTableRows.length === 0) {
        loadManualTableData();
        return;
      }

      const q = (document.getElementById('manual-table-search-input')?.value || '').trim().toLowerCase();
      const filtered = q
        ? manualTableRows.filter(r => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
        : manualTableRows;

      updateManualTableBadges();

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:30px; color:#94a3b8;">لا توجد أصناف مطابقة لبحثك في جدول ' + (manualCategory === 'metals' ? 'المعادن' : 'العملات') + '</td></tr>';
        return;
      }

      let html = '';
      for (const row of filtered) {
        const flagIcon = getFlagEmoji(row.flag);
        const dec = row.decimals || (manualCategory === 'metals' ? 2 : 3);
        const oldR = Number(row.oldRate) || 0;
        const newR = Number(row.newRate) || oldR;

        const isUp = oldR > 0 && newR > oldR;
        const isDown = oldR > 0 && newR < oldR;
        const diff = Math.abs(newR - oldR);

        let diffHtml = '<span style="color:#94a3b8; font-size:12px; background:rgba(148,163,184,0.1); padding:3px 8px; border-radius:6px;">استقرار</span>';
        if (oldR > 0 && Math.abs(newR - oldR) >= 0.0001) {
          if (isUp) {
            diffHtml = '<span style="color:#34d399; font-weight:700; font-size:12px; background:rgba(16,185,129,0.15); padding:3px 8px; border-radius:6px;" class="font-num">▲ +' + diff.toFixed(dec) + '</span>';
          } else if (isDown) {
            diffHtml = '<span style="color:#f87171; font-weight:700; font-size:12px; background:rgba(244,63,94,0.15); padding:3px 8px; border-radius:6px;" class="font-num">▼ -' + diff.toFixed(dec) + '</span>';
          }
        }

        const statusHtml = row.selected 
          ? '<span style="color:#10b981; font-weight:700; font-size:11px; background:rgba(16,185,129,0.15); padding:3px 8px; border-radius:9999px;">✓ محدد</span>'
          : '<span style="color:#64748b; font-size:11px; background:rgba(100,116,139,0.15); padding:3px 8px; border-radius:9999px;">✕ مستبعد</span>';

        html += '<tr id="manual-tr-' + escapeHtml(row.code) + '" class="' + (row.selected ? 'manual-row-selected' : '') + '">' +
          '<td style="text-align:center;">' +
            '<input type="checkbox" id="manual-row-chk-' + escapeHtml(row.code) + '" ' + (row.selected ? 'checked' : '') + ' onchange="toggleManualRow(' + jsArg(row.code) + ', this.checked)" style="accent-color:#10b981; width:18px; height:18px; cursor:pointer;">' +
          '</td>' +
          '<td>' +
            '<div style="display:flex; align-items:center; gap:8px;">' +
              '<span style="font-size:20px;">' + flagIcon + '</span>' +
              '<div>' +
                '<div style="font-size:13px; font-weight:700; color:#f8fafc;">' + escapeHtml(row.name) + '</div>' +
                '<div style="font-size:10px; color:#94a3b8; font-family:monospace;">' + escapeHtml(row.code) + '</div>' +
              '</div>' +
            '</div>' +
          '</td>' +
          '<td style="text-align:center;">' +
            '<span class="font-num" style="font-size:14px; font-weight:600; color:#cbd5e1;">' + (oldR > 0 ? oldR.toFixed(dec) : 'غير مسجل') + '</span> ' +
            '<span style="font-size:10px; color:#64748b;">د.ل</span>' +
          '</td>' +
          '<td style="text-align:center;">' +
            '<div style="display:inline-flex; align-items:center; gap:6px;">' +
              '<input type="number" step="any" id="manual-input-' + escapeHtml(row.code) + '" value="' + (newR > 0 ? newR : '') + '" placeholder="' + (oldR > 0 ? oldR.toFixed(dec) : '0.00') + '" class="manual-table-input font-num" oninput="onManualTablePriceChange(' + jsArg(row.code) + ', this.value)">' +
              '<span style="font-size:11px; color:#94a3b8;">د.ل</span>' +
            '</div>' +
          '</td>' +
          '<td style="text-align:center;" id="manual-diff-' + escapeHtml(row.code) + '">' +
            diffHtml +
          '</td>' +
          '<td style="text-align:center;" id="manual-status-' + escapeHtml(row.code) + '">' +
            statusHtml +
          '</td>' +
        '</tr>';
      }

      tbody.innerHTML = html;
    }

    async function submitManualTableRates() {
      const selectedItems = manualTableRows.filter(r => r.selected && r.newRate > 0);
      if (selectedItems.length === 0) {
        showToast('يرجى تحديد عنصر واحد على الأقل وإدخال سعر صحيح أكبر من الصفر في الجدول', true);
        return;
      }

      const tableUpdates = {};
      selectedItems.forEach(i => { tableUpdates[i.code] = i.newRate; });
      if (!confirmSuspiciousManualPrices(tableUpdates)) return;

      const autoBroadcast = Boolean(document.getElementById('manual-table-auto-broadcast')?.checked);
      const broadcastTarget = document.getElementById('manual-table-broadcast-target')?.value || 'all';
      const submitBtn = document.getElementById('btn-manual-table-submit');

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'جاري الحفظ والنشر...';
      }

      showToast('جاري حفظ الأسعار ومزامنة قاعدة البيانات والنشر...');

      try {
        const sendTable = async confirmSuspicious => {
          const res = await fetch('/api/dashboard/manual-rates-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              category: manualCategory,
              items: selectedItems,
              autoBroadcast,
              broadcastTarget,
              confirmSuspicious
            })
          });
          return res.json();
        };
        let data = await sendTable(suspiciousManualPrices(tableUpdates).length > 0);
        if (data.requiresConfirmation && confirm(data.error + '\\nاضغط موافق للحفظ رغم التنبيه.')) {
          data = await sendTable(true);
        }
        if (data.success) {
          showToast(data.message || 'تم حفظ ونشر الأسعار بنجاح!');
          fetchDashboardData();
          loadManualTableData();
        } else {
          showToast(data.error || 'فشل تحديث الأسعار', true);
        }
      } catch (err) {
        showToast('خطأ أثناء إرسال البيانات: ' + err.message, true);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = uiIcon('save', 15) + ' حفظ التعديلات ونشر النشرة الآن';
        }
      }
    }

    let queueCountdownTimer = null;
    let localRemainingSeconds = 0;
    let isCooldownActiveState = false;
    let isAggregatingState = false;
    let isQuietHoursActiveState = false;
    let quietHoursEndStr = '09:30';
    let queueItemsCount = 0;
    let currentQueueItems = [];
    let currentPreviewText = '';

    function formatTimeSeconds(totalSec) {
      if (totalSec <= 0) return '00:00';
      const m = Math.floor(totalSec / 60);
      const s = totalSec % 60;
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function updateQueueTickerDisplay() {
      const clock = document.getElementById('queue-countdown-clock');
      const statusText = document.getElementById('queue-countdown-status-text');
      const badge = document.getElementById('queue-status-badge');
      const iconWrap = document.getElementById('queue-countdown-icon-wrap');
      const failedItems = currentQueueItems.filter(function(item) { return item.lastError; });
      if (failedItems.length) {
        const blocked = failedItems.some(function(item) {
          return (item.targets || []).some(function(platform) {
            return !item.delivered?.[platform] && (item.attempts?.[platform] || 0) > 3;
          });
        });
        if (clock) { clock.textContent = '—'; clock.style.color = '#fbbf24'; }
        if (iconWrap) { iconWrap.textContent = '!'; iconWrap.style.borderColor = '#fbbf24'; }
        if (statusText) statusText.textContent = blocked
          ? 'تعذر إكمال النشر. راجع الخطأ ثم أعد المحاولة يدويًا؛ المنصات الناجحة لن تتكرر.'
          : 'تعذر الإرسال لإحدى المنصات. إعادة المحاولة تلقائية ومحدودة، مع احترام ساعات الصمت.';
        if (badge) {
          badge.textContent = blocked ? 'يتطلب مراجعة (' + failedItems.length + ')' : 'بانتظار إعادة المحاولة';
          badge.style.color = '#fbbf24'; badge.style.background = 'rgba(251,191,36,0.15)';
        }
        return;
      }

      // إذا كانت ساعات الصمت الليلي نشطة
      if (isQuietHoursActiveState) {
        if (clock) {
          clock.textContent = quietHoursEndStr || '09:30';
          clock.style.color = '#fbbf24';
        }
        if (iconWrap) {
          iconWrap.innerHTML = uiIcon('moon', 18);
          iconWrap.style.borderColor = 'rgba(251, 191, 36, 0.4)';
          iconWrap.style.color = '#fbbf24';
        }
        if (statusText) statusText.textContent = '(وضع الصمت الليلي نشط حتى ' + (quietHoursEndStr || '09:30') + ' - النشر التلقائي محجوز للصباح لمنع الإزعاج)';
        if (badge) {
          badge.style.background = 'rgba(251, 191, 36, 0.15)';
          badge.style.color = '#fbbf24';
          badge.textContent = 'صمت ليلي (حتى ' + (quietHoursEndStr || '09:30') + ')';
        }
        return;
      }

      const timeFormatted = formatTimeSeconds(localRemainingSeconds);

      if (clock) {
        clock.textContent = timeFormatted;
        if (localRemainingSeconds > 0) {
          clock.style.color = '#38bdf8';
        } else {
          clock.style.color = '#34d399';
        }
      }

      if (localRemainingSeconds > 0) {
        if (iconWrap) {
          iconWrap.innerHTML = uiIcon('clock', 18);
          iconWrap.style.borderColor = 'rgba(56, 189, 248, 0.4)';
          iconWrap.style.color = '#38bdf8';
        }
        if (isCooldownActiveState) {
          if (statusText) statusText.textContent = '(فترة التهدئة نشطة لمنع الإزعاج - النشر التلقائي بعد ' + timeFormatted + ')';
          if (badge) {
            badge.style.background = 'rgba(245, 158, 11, 0.15)';
            badge.style.color = '#fbbf24';
            badge.textContent = 'متبقي ' + timeFormatted + ' للنشر';
          }
        } else if (isAggregatingState) {
          if (statusText) statusText.textContent = '(جاري تجميع التحديثات في الطابور - النشر خلال ' + timeFormatted + ')';
          if (badge) {
            badge.style.background = 'rgba(56, 189, 248, 0.15)';
            badge.style.color = '#38bdf8';
            badge.textContent = 'تجميع (' + timeFormatted + ')';
          }
        } else {
          if (statusText) statusText.textContent = '(موعد النشر بعد ' + timeFormatted + ')';
          if (badge) {
            badge.style.background = 'rgba(245, 158, 11, 0.15)';
            badge.style.color = '#fbbf24';
            badge.textContent = 'متبقي ' + timeFormatted;
          }
        }
      } else {
        if (iconWrap) {
          iconWrap.innerHTML = uiIcon('check', 18);
          iconWrap.style.borderColor = 'rgba(52, 211, 153, 0.4)';
          iconWrap.style.color = '#34d399';
        }
        if (queueItemsCount > 0) {
          if (statusText) statusText.textContent = '(فترة الانتظار انتهت - جاهز للنشر الفوري لـ ' + queueItemsCount + ' عملة)';
          if (badge) {
            badge.style.background = 'rgba(16, 185, 129, 0.15)';
            badge.style.color = '#34d399';
            badge.textContent = 'جاهز للنشر (' + queueItemsCount + ' عملة بالانتظار)';
          }
        } else {
          if (statusText) statusText.textContent = '(فترة الانتظار غير نشطة - جاهز للنشر فور ورود أي أسعار جديدة)';
          if (badge) {
            badge.style.background = 'rgba(56, 189, 248, 0.15)';
            badge.style.color = '#38bdf8';
            badge.textContent = 'جاهز للنشر (0 بالانتظار)';
          }
        }
      }
    }

    function startQueueCountdownLoop() {
      if (queueCountdownTimer) return;
      queueCountdownTimer = setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        if (localRemainingSeconds > 0 && !isQuietHoursActiveState) {
          localRemainingSeconds--;
          updateQueueTickerDisplay();
          if (localRemainingSeconds === 0) {
            fetchBroadcastQueue();
          }
        }
      }, 1000);
    }

    function renderQueueUI(q) {
      const container = document.getElementById('queue-items-container');

      isCooldownActiveState = Boolean(q.isCooldownActive);
      isAggregatingState = Boolean(q.isAggregating);
      isQuietHoursActiveState = Boolean(q.quietHours?.isActive);
      quietHoursEndStr = q.quietHours?.quietEnd || '09:30';
      queueItemsCount = Number(q.queueSize || 0);
      currentQueueItems = q.items || [];

      if (q.nextBroadcastWaitSeconds !== undefined) {
        localRemainingSeconds = Number(q.nextBroadcastWaitSeconds);
      } else if (q.isCooldownActive && q.cooldownRemainingSeconds !== undefined) {
        localRemainingSeconds = Number(q.cooldownRemainingSeconds);
      } else if (q.isAggregating && q.aggregationRemainingSeconds !== undefined) {
        localRemainingSeconds = Number(q.aggregationRemainingSeconds);
      } else if (q.isCooldownActive && q.cooldownRemainingMinutes) {
        localRemainingSeconds = Number(q.cooldownRemainingMinutes) * 60;
      } else {
        localRemainingSeconds = 0;
      }

      updateQueueTickerDisplay();
      startQueueCountdownLoop();

      if (container) {
        let qHtml = '';
        if (!q.items || q.items.length === 0) {
          qHtml = '<div style="color:#64748b; font-size:12px; text-align:center;">طابور التحديثات فارغ حالياً (لا توجد عملات بانتظار النشر)</div>';
        } else {
          qHtml = '<div style="display:flex; flex-wrap:wrap; gap:8px;">';
          for (const item of q.items) {
            const isUp = item.diff > 0;
            const isDown = item.diff < 0;
            const color = isUp ? '#34d399' : isDown ? '#f87171' : '#cbd5e1';
            const sign = isUp ? '+' : '';
            const itemIdStr = escapeHtml(item.id || item.name || '');
            qHtml += '<div style="background:#162033; border:1px solid #334155; border-radius:8px; padding:8px 10px; font-size:12px; display:flex; flex-wrap:wrap; flex:1 1 260px; min-width:0; max-width:100%; align-items:center; gap:8px;">' +
              '<button type="button" data-id="' + itemIdStr + '" onclick="removeSingleQueueItem(this.dataset.id, event)" style="background:rgba(244,63,94,0.18); border:1px solid rgba(244,63,94,0.32); color:#fda4af; border-radius:6px; width:32px; height:32px; flex-shrink:0; display:inline-flex; align-items:center; justify-content:center; font-size:12px; cursor:pointer; padding:0; line-height:1;" aria-label="استبعاد العملة من الطابور" title="استبعاد هذه العملة من الطابور">' + uiIcon('x', 13) + '</button>' +
              '<span style="font-weight:700; color:#f1f5f9; flex:1 1 140px; min-width:0; overflow-wrap:anywhere;">' + escapeHtml(item.name) + '</span>' +
              '<span class="font-num" style="color:#cbd5e1;">' + Number(item.newVal).toFixed(2) + '</span>' +
              '<span class="font-num" style="color:' + color + '; font-weight:700;">(' + sign + Number(item.diff) + ')</span>' +
              '<span style="color:#94a3b8; font-size:12px;" class="font-num">(' + Number(item.ageSeconds || 0) + 'ث)</span>' +
              '<span style="font-size:12px; color:#e2e8f0; flex-basis:100%; min-width:0; line-height:1.6;">' +
                (item.targets || []).map(function(platform) {
                  var label = platform === 'telegram' ? 'Telegram' : 'Facebook';
                  var state = item.delivered && item.delivered[platform] ? 'تم الإرسال' :
                    item.attempts && item.attempts[platform] > 3 ? 'يتطلب إعادة محاولة يدوية' :
                    item.attempts && item.attempts[platform] > 0 ? 'بانتظار إعادة المحاولة' : 'بانتظار النشر';
                  return label + ': ' + state;
                }).join(' · ') + '</span>' +
              (item.lastError ? '<span style="color:#fda4af; font-size:12px; flex-basis:100%; min-width:0; overflow-wrap:anywhere;">' + escapeHtml(item.lastError) + '</span>' : '') +
            '</div>';
          }
          qHtml += '</div>';
        }
        if (container.dataset.snapshot !== qHtml) {
          container.innerHTML = qHtml;
          container.dataset.snapshot = qHtml;
        }
      }
    }

    async function removeSingleQueueItem(id, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (!confirm('هل تريد استبعاد هذه العملة من الطابور؟')) return;
      showToast('جاري استبعاد العملة من الطابور...');
      try {
        const res = await fetch('/api/dashboard/broadcast/queue/remove-item', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم استبعاد العملة من الطابور');
          fetchBroadcastQueue();
        } else {
          showToast('فشل الاستبعاد: ' + (data.error || 'خطأ'), true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function openBroadcastPreviewModal() {
      const modal = document.getElementById('queue-preview-modal');
      const body = document.getElementById('preview-message-body');
      const countEl = document.getElementById('preview-stat-count');
      const charsEl = document.getElementById('preview-stat-chars');
      const linesEl = document.getElementById('preview-stat-lines');

      if (body) body.textContent = 'جاري توليد المعاينة الحية للمنشور الموحد...';
      if (modal) modal.classList.remove('hidden');

      try {
        const res = await fetch('/api/dashboard/broadcast/queue/preview');
        const data = await res.json();
        if (data.success) {
          currentPreviewText = data.message || '';
          if (body) body.textContent = currentPreviewText;
          if (countEl) countEl.textContent = 'العملات: ' + (data.itemCount || 0);
          if (charsEl) charsEl.textContent = 'الأحرف: ' + (data.charactersCount || currentPreviewText.length);
          if (linesEl) linesEl.textContent = 'الأسطر: ' + (data.linesCount || (currentPreviewText ? currentPreviewText.split(String.fromCharCode(10)).length : 0));
        } else {
          if (body) body.textContent = 'تعذر توليد المعاينة: ' + (data.error || 'خطأ غير معروف');
        }
      } catch (err) {
        if (body) body.textContent = 'خطأ بالاتصال: ' + err.message;
      }
    }

    function closeBroadcastPreviewModal() {
      const modal = document.getElementById('queue-preview-modal');
      if (modal) modal.classList.add('hidden');
    }

    async function copyPreviewMessageText() {
      if (!currentPreviewText) {
        showToast('لا يوجد نص لنسخه', true);
        return;
      }
      try {
        await navigator.clipboard.writeText(currentPreviewText);
        showToast('تم نسخ نص المنشور بنجاح إلى الحافظة');
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = currentPreviewText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('تم نسخ نص المنشور بنجاح');
      }
    }

    async function flushQueueFromPreview() {
      closeBroadcastPreviewModal();
      await flushBroadcastQueue();
    }

    async function fetchBroadcastQueue() {
      try {
        const res = await fetch('/api/dashboard/broadcast/queue');
        const data = await res.json();
        if (data.success && data.queue) {
          renderQueueUI(data.queue);
        }
      } catch (err) {}
    }

    async function flushBroadcastQueue() {
      showToast('جاري تفريغ الطابور والنشر الموحد في القنوات...');
      try {
        const res = await fetch('/api/dashboard/broadcast/queue/flush', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم نشر الطابور بنجاح');
          fetchDashboardData();
        } else {
          showToast('فشل النشر: ' + (data.error || 'خطأ'), true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function clearBroadcastQueueClient() {
      if (!confirm('هل أنت متأكد من مسح جميع العملات المنتظرة في الطابور وتصفير عداد الوقت للبدء من جديد؟')) return;
      showToast('جاري مسح الطابور وتصفير الوقت للبدء من جديد...');
      try {
        const res = await fetch('/api/dashboard/broadcast/queue/clear', { 
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resetTimer: true })
        });
        const data = await res.json();
        if (data.success) {
          queueItemsCount = 0;
          isCooldownActiveState = true;
          if (data.cooldownRemainingSeconds !== undefined) {
            localRemainingSeconds = Number(data.cooldownRemainingSeconds);
          } else {
            const intervalMins = parseInt(document.getElementById('setting-broadcast-interval')?.value || '20');
            localRemainingSeconds = intervalMins * 60;
          }
          updateQueueTickerDisplay();
          const container = document.getElementById('queue-items-container');
          if (container) {
            container.innerHTML = '<div style="color:#64748b; font-size:12px; text-align:center;">طابور التحديثات فارغ حالياً (تم مسح الطابور وتصفير الوقت)</div>';
          }
          showToast(data.message || 'تم مسح الطابور وتصفير عداد الوقت للبدء من جديد');
          fetchDashboardData();
        } else {
          showToast('فشل المسح: ' + (data.error || 'خطأ'), true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function resetBroadcastCooldownOnly() {
      showToast('جاري تصفير وإعادة تشغيل عداد الوقت للبدء من جديد...');
      try {
        const res = await fetch('/api/dashboard/broadcast/cooldown/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ toZero: false })
        });
        const data = await res.json();
        if (data.success) {
          isCooldownActiveState = true;
          localRemainingSeconds = Number(data.cooldownRemainingSeconds || 1200);
          updateQueueTickerDisplay();
          showToast(data.message || 'تمت إعادة تشغيل عداد فترة الانتظار');
          fetchBroadcastQueue();
        } else {
          showToast('فشل إعادة تشغيل العداد', true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function bypassBroadcastCooldown() {
      if (!confirm('هل تريد تجاوز فترة الانتظار وإتاحة النشر التلقائي فوراً دون انتظار؟')) return;
      showToast('جاري إلغاء فترة الانتظار وإتاحة النشر...');
      try {
        const res = await fetch('/api/dashboard/broadcast/cooldown/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ toZero: true })
        });
        const data = await res.json();
        if (data.success) {
          isCooldownActiveState = false;
          localRemainingSeconds = 0;
          updateQueueTickerDisplay();
          showToast('تم إلغاء فترة الانتظار وأصبح النشر متاحاً فوراً');
          fetchBroadcastQueue();
        } else {
          showToast('فشل إلغاء فترة الانتظار', true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function saveBroadcastSettings() {
      const minBroadcastIntervalMinutes = parseInt(document.getElementById('setting-broadcast-interval')?.value || '20');
      const minPriceChangeThreshold = parseFloat(document.getElementById('setting-price-threshold')?.value || '0.015');
      const aggregationWindowSeconds = parseInt(document.getElementById('setting-agg-window')?.value || '45');
      const hourlyPostLimit = parseInt(document.getElementById('setting-hourly-cap')?.value || '4');
      const smartConsolidatedPost = Boolean(document.getElementById('setting-smart-consolidated')?.checked);
      const quietHoursEnabled = Boolean(document.getElementById('setting-quiet-hours-enabled')?.checked);
      const quietHoursStart = document.getElementById('setting-quiet-hours-start')?.value || '23:00';
      const quietHoursEnd = document.getElementById('setting-quiet-hours-end')?.value || '09:30';
      const reelsToggle = document.getElementById('setting-facebook-reels');
      const facebookPostTimes = [0, 1, 2].map(i => document.getElementById('setting-facebook-time-' + i).value);

      showToast('جاري حفظ شروط وإعدادات النشر التلقائي...');
      try {
        const res = await fetch('/api/dashboard/broadcast/settings/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            minBroadcastIntervalMinutes,
            minPriceChangeThreshold,
            aggregationWindowSeconds,
            hourlyPostLimit,
            smartConsolidatedPost,
            quietHoursEnabled,
            quietHoursStart,
            quietHoursEnd,
            facebookPostTimes,
            facebookReelsEnabled: reelsToggle.checked
          })
        });
        const data = await res.json();
        if (data.success) {
          delete reelsToggle.dataset.dirty;
          [0, 1, 2].forEach(i => { delete document.getElementById('setting-facebook-time-' + i).dataset.dirty; });
          ['setting-broadcast-interval','setting-price-threshold','setting-agg-window','setting-hourly-cap',
           'setting-quiet-hours-enabled','setting-quiet-hours-start','setting-quiet-hours-end','setting-smart-consolidated']
            .forEach(id => { const el = document.getElementById(id); if (el) delete el.dataset.dirty; });
          showToast(data.message || 'تم حفظ الإعدادات بنجاح');
          fetchDashboardData();
        } else {
          showToast('فشل الحفظ: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    const studioApi = '/api/dashboard/reel-studio';
    let studioDraft = null;
    const studioElement = id => document.getElementById('studio-' + id);
    function studioStatus(message) { studioElement('status').textContent = message; }
    async function studioRequest(path, body) {
      const response = await fetch(studioApi + path, body ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      } : { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'تعذر الاتصال بالاستوديو.');
      return payload;
    }
    function studioCurrentIdea() {
      return studioDraft?.ideas.find(idea => idea.id === studioElement('idea').value);
    }
    function studioShowCaption() {
      const idea = studioCurrentIdea();
      studioElement('caption').value = idea?.captions[Number(studioElement('title').value)] || '';
    }
    function studioSelectIdea() {
      const idea = studioCurrentIdea();
      if (!idea) return;
      studioElement('title').replaceChildren(...idea.titles.map((title, index) => new Option(title, String(index))));
      studioElement('style').value = idea.style;
      studioElement('evidence').textContent = idea.evidence + ' ' + idea.period;
      studioShowCaption();
    }
    async function studioSuggest() {
      const button = studioElement('suggest');
      button.disabled = true;
      studioStatus('جارٍ تجهيز الأفكار من أحدث لقطة محفوظة…');
      try {
        studioDraft = await studioRequest('/ideas', { language: studioElement('language').value, period: studioElement('period').value });
        studioElement('controls').hidden = !studioDraft.ideas.length;
        studioElement('idea').replaceChildren(...studioDraft.ideas.map(idea => new Option(idea.titles[0], idea.id)));
        studioSelectIdea();
        const stamp = new Intl.DateTimeFormat('ar-LY-u-nu-latn', { timeZone: 'Africa/Tripoli', dateStyle: 'medium', timeStyle: 'short' })
          .format(new Date(studioDraft.quoteAt));
        studioStatus(studioDraft.ideas.length ? 'آخر سجل محفوظ ' + stamp + ' بتوقيت طرابلس. الأرقام مثبّتة لهذه المسودة.' :
          'لا توجد أفكار جديدة مدعومة لهذه اللقطة. جرّب فترة مختلفة أو انتظر بيانات جديدة.');
      } catch (error) { studioStatus(error.message); }
      finally { button.disabled = false; }
    }
    async function studioCopy() {
      try { await navigator.clipboard.writeText(studioElement('caption').value); showToast('تم نسخ الوصف.'); }
      catch { studioElement('caption').select(); }
    }
    async function studioRender() {
      const idea = studioCurrentIdea();
      if (!idea) return;
      const button = studioElement('render'), suggest = studioElement('suggest');
      button.disabled = true;
      suggest.disabled = true;
      const output = studioElement('output'), video = studioElement('video');
      output.hidden = true;
      video.removeAttribute('src');
      video.load();
      studioStatus('بدأ تجهيز الفيديو. تظهر المعاينة هنا بعد اكتمال المعالجة.');
      try {
        let job = await studioRequest('/render', { draftId: studioDraft.draftId, ideaId: idea.id,
          title: Number(studioElement('title').value), style: studioElement('style').value, music: studioElement('music').value });
        const jobUrl = '/jobs/' + job.id;
        for (let i = 0; i < 65 && job.state === 'rendering'; i++) {
          await new Promise(resolve => setTimeout(resolve, 4000));
          job = await studioRequest(jobUrl);
          if (job.state === 'rendering') studioStatus('جارٍ التصيير · ' + job.progress + '%');
        }
        if (job.state !== 'ready') throw new Error(job.error || 'لم تكتمل المعاينة خلال المهلة.');
        const url = studioApi + jobUrl + '/';
        video.src = url + 'preview.mp4';
        video.poster = url + 'cover.jpg';
        studioElement('download').href = url + 'reel.mp4?download=1';
        studioElement('cover').href = url + 'cover.jpg?download=1';
        studioElement('text').href = url + 'caption.txt?download=1';
        output.hidden = false;
        studioStatus('المعاينة جاهزة. تبقى الملفات 30 دقيقة أو حتى تبدأ تصديرًا جديدًا.');
      } catch (error) { studioStatus(error.message); }
      finally { button.disabled = false; suggest.disabled = false; }
    }

    function renderFacebookReelStatus(state) {
      const button = document.getElementById('facebook-reel-now');
      button.disabled = Boolean(state.busy || state.delivery === 'uncertain' || state.delivery === 'sending');
      document.getElementById('facebook-reel-preview').disabled = Boolean(state.busy);
      document.getElementById('facebook-reel-status').textContent = state.message || '';
    }

    async function publishFacebookReelNow(preview = false) {
      if (!preview && !confirm('سيُنشر الريلز على صفحة فيسبوك بعد اكتمال توليده. متابعة؟')) return;
      const button = document.getElementById(preview ? 'facebook-reel-preview' : 'facebook-reel-now');
      button.disabled = true;
      try {
        const url = '/api/dashboard/broadcast/reel';
        const res = await fetch(preview ? url + '/preview' : url, { method: 'POST' });
        let state = await res.json();
        if (!res.ok) {
          if (typeof state.busy === 'boolean') renderFacebookReelStatus(state);
          else button.disabled = false;
          showToast(state.error || state.message || 'تعذر بدء الريلز', true);
          return;
        }
        renderFacebookReelStatus(state);
        for (let i = 0; state.busy && i < 64; i++) {
          await new Promise(resolve => setTimeout(resolve, 5000));
          const check = await fetch(url, { cache: 'no-store' });
          if (!check.ok) throw new Error('تعذر قراءة حالة الريلز');
          state = await check.json();
          renderFacebookReelStatus(state);
        }
      } catch {
        showToast('تعذر متابعة حالة الريلز. راجع الحالة قبل إعادة الطلب.', true);
        button.disabled = false;
      }
    }

    function updateBroadcastCount() {
      document.getElementById('broadcast-char-count').textContent =
        document.getElementById('broadcast-input').value.length + ' / 4000';
    }

    function setBroadcastText(type) {
      const input = document.getElementById('broadcast-input');
      const rates = currentRates?.parallel || {};
      const currencies = type === 'rates'
        ? [['USD', 'دولار كاش'], ['USD_CHECKS', 'دولار صكوك'], ['EUR', 'يورو']]
        : [['GOLD_SCRAP_18', 'ذهب كسر 18']];
      const lines = currencies.flatMap(([id, label]) => {
        const price = Number(rates[id] ?? rates[id.toLowerCase()]);
        if (!Number.isFinite(price) || price <= 0) return [];
        return [label + ': ' + price.toFixed(2) + (type === 'gold' ? ' د.ل للجرام' : ' د.ل لكل وحدة')];
      });
      if (!lines.length) return showToast('لا توجد أسعار محفوظة لهذا القالب', true);
      input.value = [type === 'rates' ? 'أسعار السوق الموازي' : 'أسعار الذهب', '', ...lines, '', 'أسعار استرشادية.'].join('\\n');
      updateBroadcastCount();
    }

    async function submitBroadcast() {
      const input = document.getElementById('broadcast-input');
      const message = input ? input.value.trim() : '';
      const check = document.getElementById('broadcast-test-check');
      const isTest = check ? check.checked : false;

      if (!message) {
        showToast('اكتب نص الرسالة أولاً', true);
        return;
      }

      const button = document.getElementById('broadcast-send');
      const target = document.getElementById('broadcast-target').value;
      button.disabled = true;
      showToast('جاري الإرسال...');
      try {
        const res = await fetch('/api/dashboard/broadcast-custom', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message, isTest, target })
        });
        const data = await res.json();
        if (data.success) {
          showToast('تم إرسال المنشور بنجاح');
        } else {
          showToast('فشل الإرسال: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      } finally { button.disabled = false; }
    }

    async function clearLiveLogs() {
      try {
        const response = await fetch('/api/dashboard/clear-logs', { method: 'POST' });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        renderLiveLogs([]);
        showToast('تم مسح السجلات');
      } catch (e) { showToast('تعذر مسح السجلات: ' + e.message, true); }
    }
`;
