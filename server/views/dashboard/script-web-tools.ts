// Dashboard client script: harvest, bot, developer API.
// Extracted verbatim; concatenated in order by dashboard.html.ts.
export const SCRIPT_WEB_TOOLS = `    // ─── Weekly harvest / extraction / bot / developer API (Web-owned) ───
    let harvestData = null;
    async function loadWeeklyHarvest() {
      const box = document.getElementById('visitors-harvest');
      const data = await webAdminFetch('weekly-harvest/data');
      harvestData = data;
      const items = (data && data.items) || [];
      if (!items.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا قراءات لهذه الفترة بعد.</div>'; return; }
      box.innerHTML = '<div style="color:#94a3b8; font-size:12px; margin-bottom:6px;">' + escapeHtml(data.dateRange || '') +
        ' · الرصد في ' + escapeHtml(data.daysObserved ?? '—') + ' من 7 أيام</div>' +
        items.map(i => '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; border-bottom:1px solid #1e293b; padding:6px 0; font-size:12.5px;">' +
          '<span style="color:#e2e8f0;">' + escapeHtml(i.name || i.id) + '</span>' +
          '<span style="color:#cbd5e1;" dir="ltr">' + escapeHtml(i.open) + ' ← ' + escapeHtml(i.close) + '</span>' +
          '<span style="color:' + (i.changePct > 0 ? '#6ee7b7' : i.changePct < 0 ? '#fda4af' : '#94a3b8') + ';" dir="ltr">' +
          (i.changePct == null ? '—' : (i.changePct > 0 ? '+' : '') + Number(i.changePct).toFixed(2) + '%') + '</span></div>').join('');
      const caption = document.getElementById('harvest-caption');
      if (!caption.value) {
        caption.value = ((data.title || 'حصاد الأسبوع') + '\\n' + (data.dateRange || '') + '\\n' +
          items.slice(0, 12).map(i => i.name + ': ' + i.close + ' د.ل').join('\\n') +
          '\\nالأرقام من السجلات المتاحة خلال الفترة، وليست أسعار تنفيذ ملزمة.').slice(0, 1024);
      }
    }
    function harvestImageDataUrl() {
      const items = (harvestData && harvestData.items) || [];
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 170 + items.length * 42;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0f172a'; ctx.textAlign = 'right';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText((harvestData && harvestData.title) || 'حصاد الأسبوع', 860, 64);
      ctx.font = '24px sans-serif'; ctx.fillStyle = '#475569';
      ctx.fillText((harvestData && harvestData.dateRange) || '', 860, 106);
      ctx.font = '26px sans-serif';
      items.forEach((item, index) => {
        const y = 165 + index * 42;
        ctx.fillStyle = '#0f172a'; ctx.textAlign = 'right';
        ctx.fillText(String(item.name || item.id), 860, y);
        ctx.textAlign = 'left';
        ctx.fillText(String(item.close) + ' د.ل', 60, y);
        if (item.changePct != null) {
          ctx.fillStyle = item.changePct > 0 ? '#059669' : item.changePct < 0 ? '#e11d48' : '#64748b';
          ctx.fillText((item.changePct > 0 ? '+' : '') + Number(item.changePct).toFixed(2) + '%', 300, y);
        }
      });
      return canvas.toDataURL('image/png');
    }
    async function sendWeeklyHarvest() {
      if (!harvestData || !(harvestData.items || []).length) { showToast('حدّث بيانات الحصاد أولاً.', true); return; }
      const destination = document.getElementById('harvest-destination').value;
      const caption = document.getElementById('harvest-caption').value.trim();
      if (!confirm(destination === 'channel' ? 'نشر نشرة الحصاد في القناة؟' : 'إرسال نشرة الحصاد إلى محادثة الإدارة؟')) return;
      try {
        const data = await webAdminFetch('weekly-harvest/send-telegram', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: harvestImageDataUrl(), caption, destination }),
        });
        showToast(data.message || 'أُرسلت نشرة الحصاد.');
      } catch (e) { showToast(e.message, true); }
    }

    let extractedRates = {};
    function renderExtracted(data) {
      const box = document.getElementById('visitors-extract');
      extractedRates = (data && data.extractedRates) || {};
      const codes = Object.keys(extractedRates);
      if (!codes.length) { box.innerHTML = '<div style="color:#fda4af; font-size:12.5px;">' + escapeHtml((data && data.message) || 'لم يتم العثور على أسعار.') + '</div>'; return; }
      const names = {};
      (Array.isArray(currentTerms) ? currentTerms : []).forEach(t => { names[t.id] = t.name; });
      box.innerHTML = codes.map(code =>
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; align-items:center; border-bottom:1px solid #1e293b; padding:6px 0; font-size:12.5px;">' +
        '<label style="color:#e2e8f0;"><input type="checkbox" checked id="extract-include-' + escapeHtml(code) + '"> ' +
        escapeHtml(names[code] || code) + ' <span style="color:#64748b;" dir="ltr">' + escapeHtml(code) + '</span></label>' +
        '<input type="number" step="0.001" min="0" class="form-input" style="max-width:140px;" dir="ltr" id="extract-value-' + escapeHtml(code) + '" value="' + escapeHtml(extractedRates[code]) + '" aria-label="السعر المستخرج"></div>'
      ).join('') +
      ((data.unmatchedLines || []).length ? '<div style="color:#fbbf24; font-size:11.5px; margin-top:6px;">أسطر لم تُطابق: ' +
        data.unmatchedLines.slice(0, 10).map(line => escapeHtml(line)).join(' · ') + '</div>' : '') +
      '<label style="display:block; margin:10px 0; font-size:12.5px; color:#cbd5e1;"><input type="checkbox" id="extract-publish"> نشر الأسعار المحفوظة في تلغرام وفيسبوك</label>' +
      '<button class="btn btn-primary btn-sm" onclick="saveExtractedRates()">حفظ الأسعار المحددة</button>';
    }
    async function runExtract() {
      const text = document.getElementById('extract-text').value.trim();
      if (!text) { showToast('الصق نص الأسعار أولاً.', true); return; }
      try {
        renderExtracted(await webAdminFetch('extract', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
        }));
      } catch (e) { showToast(e.message, true); }
    }
    async function runFetchEssale() {
      try {
        renderExtracted(await webAdminFetch('fetch-essale', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
        }));
      } catch (e) { showToast(e.message, true); }
    }
    async function saveExtractedRates() {
      const updates = {};
      for (const code of Object.keys(extractedRates)) {
        if (!document.getElementById('extract-include-' + code).checked) continue;
        const value = Number(document.getElementById('extract-value-' + code).value);
        if (!Number.isFinite(value) || value <= 0) { showToast('سعر غير صالح للصنف ' + code, true); return; }
        updates[code] = value;
      }
      if (!Object.keys(updates).length) { showToast('حدد سعراً واحداً على الأقل للحفظ.', true); return; }
      if (!confirm('حفظ ' + Object.keys(updates).length + ' سعراً في قاعدة البيانات وتحديث شاشات الزوار؟')) return;
      try {
        const data = await webAdminFetch('rates', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ updates, isManual: true, publishToSocial: document.getElementById('extract-publish').checked, queueAfterSave: true }),
        });
        showToast(data.message || 'تم حفظ الأسعار.');
        document.getElementById('visitors-extract').innerHTML = '<div style="color:#6ee7b7; font-size:12.5px;">تم الحفظ.</div>';
        extractedRates = {};
      } catch (e) { showToast(e.message, true); }
    }
`;
