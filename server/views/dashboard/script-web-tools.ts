// Dashboard client script: harvest, bot, developer API.
// Extracted verbatim; concatenated in order by dashboard.html.ts.
export const SCRIPT_WEB_TOOLS = `    // ─── Weekly harvest / extraction / bot / developer API (Web-owned) ───
    let harvestData = null;
    let harvestImage = '';
    let harvestDirty = false;
    function harvestSetStatus(text) { document.getElementById('harvest-status').textContent = text || ''; }
    function harvestEdited() {
      harvestDirty = true;
      document.getElementById('harvest-refresh-image').disabled = false;
      harvestSetStatus('تعديلات غير مطبقة على الصورة بعد.');
    }
    function harvestEditsPayload() {
      const edits = ((harvestData && harvestData.items) || []).map(function (item) {
        const edit = { id: item.id };
        const include = document.getElementById('harvest-include-' + item.id);
        if (include && !include.checked) edit.hidden = true;
        ['open', 'close', 'high', 'low'].forEach(function (field) {
          const input = document.getElementById('harvest-' + field + '-' + item.id);
          if (input && Number(input.value) !== Number(item[field])) edit[field] = Number(input.value);
        });
        return edit;
      }).filter(function (edit) { return Object.keys(edit).length > 1; });
      return { title: document.getElementById('harvest-title').value.trim(),
        notes: document.getElementById('harvest-notes').value.split('\\n').map(function (line) { return line.trim(); }).filter(Boolean),
        edits: edits };
    }
    function renderHarvestEditor() {
      const box = document.getElementById('harvest-editor');
      const items = (harvestData && harvestData.items) || [];
      if (!items.length) { box.innerHTML = ''; return; }
      const fields = [['open', 'مرجع البداية'], ['close', 'آخر رصد'], ['high', 'الأعلى'], ['low', 'الأدنى']];
      box.innerHTML = '<div style="color:#94a3b8; font-size:12px; margin-bottom:4px;">الأصناف والأرقام — ألغِ التحديد للإخفاء من النشرة:</div>' +
        items.map(function (item) {
          return '<div class="harvest-edit-row"><span class="harvest-edit-name"><input type="checkbox" checked id="harvest-include-' + escapeHtml(item.id) +
            '" onchange="harvestEdited()" aria-label="إظهار ' + escapeHtml(item.name || item.id) + '">' + escapeHtml(item.name || item.id) + '</span>' +
            fields.map(function (pair) {
              return '<span><label for="harvest-' + pair[0] + '-' + escapeHtml(item.id) + '">' + pair[1] + '</label>' +
                '<input type="number" step="0.0001" min="0" class="form-input" dir="ltr" id="harvest-' + pair[0] + '-' + escapeHtml(item.id) +
                '" value="' + escapeHtml(item[pair[0]]) + '" oninput="harvestEdited()"></span>';
            }).join('') + '</div>';
        }).join('');
    }
    async function refreshHarvestImage() {
      const box = document.getElementById('visitors-harvest');
      harvestSetStatus('جارٍ رسم الصورة بتصميمها الكامل…');
      try {
        const data = await webAdminFetch('weekly-harvest/image', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(harvestData ? harvestEditsPayload() : {}),
        });
        harvestData = data;
        harvestImage = data.imageBase64 || '';
        harvestDirty = false;
        document.getElementById('harvest-refresh-image').disabled = true;
        document.getElementById('harvest-title').value = data.title || 'حصاد الأسبوع';
        document.getElementById('harvest-notes').value = (data.notes || []).join('\\n');
        document.getElementById('harvest-caption').value = (data.caption || '').slice(0, 1024);
        box.innerHTML = '<div style="color:#94a3b8; font-size:12px; margin-bottom:6px;">' + escapeHtml(data.dateRange || '') +
          ' · الرصد في ' + escapeHtml(data.daysObserved ?? '—') + ' من 7 أيام · صورة 1800px بتصميم النشرة الكامل</div>' +
          '<div class="harvest-preview"><img alt="صورة حصاد الأسبوع بتصميمها الكامل" src="' + harvestImage + '"></div>';
        renderHarvestEditor();
        harvestSetStatus('الصورة محدثة من أحدث سجل.');
      } catch (e) {
        box.innerHTML = '<div style="color:#fda4af; font-size:12.5px;">' + escapeHtml(e.message || 'تعذر إعداد صورة الحصاد.') + '</div>';
        harvestSetStatus('');
      }
    }
    async function loadWeeklyHarvest() {
      harvestData = null; harvestImage = ''; harvestDirty = false;
      document.getElementById('harvest-editor').innerHTML = '';
      await refreshHarvestImage();
    }
    function harvestReady() {
      if (!harvestImage) { showToast('حدّث بيانات الحصاد أولاً.', true); return false; }
      if (harvestDirty) { showToast('اضغط «تحديث الصورة بالتعديلات» أولاً حتى تطابق الصورة أرقامك.', true); return false; }
      return true;
    }
    function downloadHarvestImage() {
      if (!harvestReady()) return;
      const link = document.createElement('a');
      link.href = harvestImage; link.download = 'weekly-harvest.png';
      document.body.appendChild(link); link.click(); link.remove();
      showToast('الصورة جاهزة للحفظ.');
    }
    async function harvestImageBlob() { return (await fetch(harvestImage)).blob(); }
    async function copyHarvestImage() {
      if (!harvestReady()) return;
      try {
        if (!window.ClipboardItem) throw new Error('نسخ الصور غير مدعوم في هذا المتصفح. استخدم تحميل الصورة.');
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': await harvestImageBlob() })]);
        showToast('تم نسخ الصورة.');
      } catch (e) { showToast(e.message, true); }
    }
    async function shareHarvestImage() {
      if (!harvestReady()) return;
      try {
        const file = new File([await harvestImageBlob()], 'weekly-harvest.png', { type: 'image/png' });
        if (!navigator.canShare || !navigator.canShare({ files: [file] })) throw new Error('مشاركة الملفات غير مدعومة هنا. استخدم تحميل الصورة.');
        await navigator.share({ files: [file], title: document.getElementById('harvest-title').value });
      } catch (e) { if (e.name !== 'AbortError') showToast(e.message, true); }
    }
    async function copyHarvestText() {
      const text = document.getElementById('harvest-caption').value.trim();
      if (!text) { showToast('لا نص لنسخه بعد.', true); return; }
      try { await navigator.clipboard.writeText(text); showToast('تم نسخ النص.'); }
      catch (e) { showToast('تعذر النسخ في هذا المتصفح.', true); }
    }
    async function sendWeeklyHarvest() {
      if (!harvestReady()) return;
      const destination = document.getElementById('harvest-destination').value;
      const caption = document.getElementById('harvest-caption').value.trim();
      if (!confirm(destination === 'channel' ? 'نشر نشرة الحصاد في القناة؟' : 'إرسال نشرة الحصاد إلى محادثة الإدارة؟')) return;
      try {
        const data = await webAdminFetch('weekly-harvest/send-telegram', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: harvestImage, caption, destination }),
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
      if (!confirmSuspiciousManualPrices(updates)) return;
      if (!confirm('حفظ ' + Object.keys(updates).length + ' سعراً في قاعدة البيانات وتحديث شاشات الزوار؟')) return;
      const sendExtractSave = confirmSuspicious => webAdminFetch('rates', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates, isManual: true, publishToSocial: document.getElementById('extract-publish').checked, queueAfterSave: true, confirmSuspicious }),
      });
      try {
        let data;
        try {
          data = await sendExtractSave(suspiciousManualPrices(updates).length > 0);
        } catch (e) {
          if (!e.data || !(e.data.requiresConfirmation || e.data.needsConfirmation) || !confirm(e.message + '\\nاضغط موافق للحفظ رغم التنبيه.')) throw e;
          data = await sendExtractSave(true);
        }
        showToast(data.message || 'تم حفظ الأسعار.');
        document.getElementById('visitors-extract').innerHTML = '<div style="color:#6ee7b7; font-size:12.5px;">تم الحفظ.</div>';
        extractedRates = {};
      } catch (e) { showToast(e.message, true); }
    }
`;
