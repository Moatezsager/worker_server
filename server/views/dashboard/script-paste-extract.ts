// Dashboard client script: paste-to-update extraction.
// Extracted verbatim; concatenated in order by dashboard.html.ts.
export const SCRIPT_PASTE_EXTRACT = `    // ─── Paste-to-update extraction (manual tab) ───
    let pasteExtractedRates = {};
    const PASTE_NAMES = { USD: 'الدولار', USD_CHECKS: 'شيك', USD_TR: 'حوالة تركيا', USD_AE: 'حوالة دبي', USD_CN: 'حوالة الصين', TND: 'دينار تونسي', TRY: 'ليرة تركية', EUR: 'يورو', EGP: 'جنيه مصري', GBP: 'باوند', GOLD_SCRAP_18: 'ذهب عيار 18', GOLD_SCRAP_21: 'ذهب عيار 21', GOLD_CAST_24: 'ذهب عيار 24', GOLD_CAST_18: 'سبيكة 18', GOLD_EXT_18: 'ذهب خارجي 18', GOLD_EXT_21: 'ذهب خارجي 21', GOLD_SCRAP_24: 'ذهب كسر 24' };
    function fillPasteExtractExample() {
      document.getElementById('paste-extract-text').value = ['الدولار 9', 'شيك 9', 'حوالة تركيا 9', 'حوالة دبي 9', 'حوالة الصين 9', 'دينار تونسي 3', 'ليرة تركيا 0.15', 'يورو 12', 'جنيه مصري 17', 'باوند 10', 'ذهب عيار 21 850'].join('\\n');
      document.getElementById('paste-extract-preview').innerHTML = '<div class="paste-note warn">هذا مثال للتجربة فقط، عدّل الأرقام ثم اضغط «استخراج الأسعار». لن يُحفظ شيء قبل تأكيدك.</div>';
    }
    function clearPasteExtract() {
      document.getElementById('paste-extract-text').value = '';
      document.getElementById('paste-extract-preview').innerHTML = '';
      pasteExtractedRates = {};
    }
    function pasteCurrentPrice(code) {
      const parallel = (currentRates && currentRates.parallel) || {};
      const value = Number(parallel[code] ?? parallel[code.toLowerCase()]);
      return Number.isFinite(value) && value > 0 ? value : null;
    }
    function updatePasteDiff(code) {
      const badge = document.getElementById('paste-diff-' + code);
      const input = document.getElementById('paste-value-' + code);
      if (!badge || !input) return;
      const current = pasteCurrentPrice(code);
      const next = Number(input.value);
      if (current === null || !Number.isFinite(next) || next <= 0) { badge.textContent = '—'; badge.className = 'paste-diff'; return; }
      const diff = next - current;
      const pct = (diff / current) * 100;
      badge.textContent = (diff > 0 ? '+' : '') + diff.toFixed(2) + ' (' + (pct > 0 ? '+' : '') + pct.toFixed(1) + '%)';
      badge.className = 'paste-diff' + (diff > 0 ? ' up' : diff < 0 ? ' down' : '');
      updatePasteSaveLabel();
    }
    function updatePasteSaveLabel() {
      const btn = document.getElementById('paste-save-btn');
      if (!btn) return;
      const count = Object.keys(pasteExtractedRates).filter(code => {
        const box = document.getElementById('paste-include-' + code);
        return box && box.checked;
      }).length;
      btn.textContent = 'حفظ ' + count + ' سعراً محدداً';
      btn.disabled = count === 0;
    }
    function renderPasteExtracted(data) {
      const box = document.getElementById('paste-extract-preview');
      pasteExtractedRates = (data && data.extractedRates) || {};
      const codes = Object.keys(pasteExtractedRates);
      const names = Object.assign({}, PASTE_NAMES);
      (Array.isArray(currentTerms) ? currentTerms : []).forEach(t => { if (!names[t.id]) names[t.id] = t.name; });
      let html = '';
      if (!codes.length) {
        html += '<div class="paste-note err">' + escapeHtml((data && data.message) || 'لم يتم العثور على أسعار في النص. تأكد أن كل سطر فيه اسم الصنف وسعره.') + '</div>';
      } else {
        html += '<div style="font-size:13px; color:#cbd5e1; margin-bottom:6px;">راجع الأسعار المستخرجة، عدّل أي قيمة، وألغِ تحديد ما لا تريد حفظه:</div>';
        html += codes.map(code => {
          const current = pasteCurrentPrice(code);
          return '<div class="paste-row">' +
            '<label><input type="checkbox" checked id="paste-include-' + escapeHtml(code) + '" onchange="updatePasteSaveLabel()"> ' +
            escapeHtml(names[code] || code) + '</label>' +
            '<div class="paste-current">الحالي<strong dir="ltr">' + (current === null ? '—' : current.toFixed(2)) + '</strong></div>' +
            '<input type="number" step="0.001" min="0" class="form-input" dir="ltr" id="paste-value-' + escapeHtml(code) + '" value="' + escapeHtml(pasteExtractedRates[code]) + '" aria-label="السعر الجديد" oninput="updatePasteDiff(\\'' + escapeHtml(code) + '\\')">' +
            '<span class="paste-diff" dir="ltr" id="paste-diff-' + escapeHtml(code) + '">—</span></div>';
        }).join('');
        html += '<label style="display:flex; align-items:center; gap:8px; margin:14px 0 4px; font-size:13.5px; color:#e2e8f0; cursor:pointer; min-height:44px;">' +
          '<input type="checkbox" id="paste-publish" style="width:20px; height:20px; accent-color:#10b981;"> نشر الأسعار المحفوظة في تلغرام وفيسبوك</label>' +
          '<div class="paste-extract-actions"><button class="btn btn-primary" id="paste-save-btn" onclick="savePasteExtractedRates()">حفظ الأسعار المحددة</button></div>';
      }
      const warnings = (data && data.warnings) || [];
      if (warnings.length) {
        html += '<div class="paste-note warn"><strong>تنبيهات لم تُحفظ:</strong><br>' +
          warnings.slice(0, 10).map(w => escapeHtml(w.line) + ' — ' + escapeHtml(w.message)).join('<br>') +
          (warnings.length > 10 ? '<br>و' + (warnings.length - 10) + ' تنبيهاً آخر…' : '') + '</div>';
      }
      const unmatched = (data && data.unmatchedLines) || [];
      if (unmatched.length) {
        html += '<div class="paste-note warn"><strong>أسطر لم تُفهم، صحّحها أو تجاهلها:</strong><br>' +
          unmatched.slice(0, 10).map(line => escapeHtml(line)).join('<br>') +
          (unmatched.length > 10 ? '<br>و' + (unmatched.length - 10) + ' سطراً آخر…' : '') + '</div>';
      }
      box.innerHTML = html;
      codes.forEach(updatePasteDiff);
      updatePasteSaveLabel();
    }
    async function runPasteExtract() {
      const text = document.getElementById('paste-extract-text').value.trim();
      if (!text) { showToast('الصق نص الأسعار أولاً.', true); return; }
      const box = document.getElementById('paste-extract-preview');
      box.innerHTML = '<div style="color:#94a3b8; font-size:13px;">جاري الاستخراج…</div>';
      try {
        renderPasteExtracted(await webAdminFetch('extract', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
        }));
      } catch (e) {
        box.innerHTML = '<div class="paste-note err">' + escapeHtml(e.message) + '</div>';
      }
    }
    async function savePasteExtractedRates() {
      const updates = {};
      for (const code of Object.keys(pasteExtractedRates)) {
        const include = document.getElementById('paste-include-' + code);
        if (!include || !include.checked) continue;
        const value = Number(document.getElementById('paste-value-' + code).value);
        if (!Number.isFinite(value) || value <= 0) { showToast('سعر غير صالح لصنف ' + (PASTE_NAMES[code] || code), true); return; }
        updates[code] = value;
      }
      const count = Object.keys(updates).length;
      if (!count) { showToast('حدد سعراً واحداً على الأقل للحفظ.', true); return; }
      const publish = document.getElementById('paste-publish').checked;
      if (!confirmSuspiciousManualPrices(updates)) return;
      if (!confirm('حفظ ' + count + ' سعراً وتحديث شاشات الزوار' + (publish ? ' مع النشر في تلغرام وفيسبوك' : ' دون نشر اجتماعي') + '؟')) return;
      const btn = document.getElementById('paste-save-btn');
      if (btn) btn.disabled = true;
      const sendPasteSave = confirmSuspicious => webAdminFetch('rates', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates, isManual: true, publishToSocial: publish, queueAfterSave: true, confirmSuspicious }),
      });
      try {
        let data;
        try {
          data = await sendPasteSave(suspiciousManualPrices(updates).length > 0);
        } catch (e) {
          // Server saw a jump the page's prices did not: confirm its list.
          if (!e.data || !(e.data.requiresConfirmation || e.data.needsConfirmation) || !confirm(e.message + '\\nاضغط موافق للحفظ رغم التنبيه.')) throw e;
          data = await sendPasteSave(true);
        }
        document.getElementById('paste-extract-preview').innerHTML =
          '<div class="paste-note ok">' + escapeHtml(data.message || 'تم حفظ الأسعار بنجاح.') + '</div>';
        showToast(data.message || 'تم حفظ الأسعار.');
        pasteExtractedRates = {};
      } catch (e) {
        showToast(e.message, true);
        if (btn) btn.disabled = false;
      }
    }

    async function loadBotStatus() {
      const box = document.getElementById('visitors-bot-status');
      const data = await webAdminFetch('telegram/bot-status');
      box.textContent = data.connected
        ? 'البوت متصل' + (data.bot && data.bot.username ? ' · @' + data.bot.username : '') +
          ' · وجهة الرسائل: ' + (data.configuredAdminChatId || 'لم تُحدد بعد')
        : 'البوت غير متصل: ' + (data.error || data.message || 'تعذر التحقق');
      if (data.configuredAdminChatId && !document.getElementById('bot-chat-id').value) {
        document.getElementById('bot-chat-id').value = data.configuredAdminChatId;
      }
    }
    async function detectBotChat() {
      try {
        const data = await webAdminFetch('telegram/bot-status?detectChatId=true');
        if (!data.detectedChatId) { showToast('لا توجد محادثة خاصة حديثة مع البوت.', true); return; }
        if (confirm('اعتماد محادثة ' + (data.detectedChatUser || 'المستخدم') + ' بالمعرف ' + data.detectedChatId + '؟')) {
          document.getElementById('bot-chat-id').value = data.detectedChatId;
          showToast('تم اختيار المحادثة. اضغط حفظ إعدادات البوت للتطبيق.');
        }
      } catch (e) { showToast(e.message, true); }
    }
    async function saveBotConfig() {
      const token = document.getElementById('bot-token').value.trim();
      const chatId = document.getElementById('bot-chat-id').value.trim();
      const body = {};
      if (token) body.telegramBotToken = token;
      if (chatId) body.telegramAdminChatId = chatId;
      if (!Object.keys(body).length) { showToast('أدخل التوكن أو معرف المحادثة أولاً.', true); return; }
      if (!confirm('حفظ إعدادات البوت في موقع الزوار؟')) return;
      try {
        const data = await webAdminFetch('telegram/bot-config', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        document.getElementById('bot-token').value = '';
        showToast(data.message || 'تم حفظ إعدادات البوت.');
        await loadBotStatus();
      } catch (e) { showToast(e.message, true); }
    }
    async function testBotDelivery(kind) {
      if (!confirm('إرسال رسالة فحص تجريبية إلى محادثة الإدارة؟')) return;
      try {
        const data = await webAdminFetch('telegram/' + kind, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
        });
        showToast(data.message || 'وصلت رسالة الفحص.');
      } catch (e) { showToast(e.message, true); }
    }

    async function loadApiStats() {
      const box = document.getElementById('visitors-api-stats');
      const data = await webAdminFetch('api-stats');
      visRequire(visIsObject(data) && visIsObject(data.public) && Array.isArray(data.public.recentRequests));
      const pub = data.public;
      const prem = visIsObject(data.premium) ? data.premium : { totalRequests: 0, successfulRequests: 0, failedRequests: 0, recentRequests: [] };
      const kindNames = { normal: 'عادي', quota: 'تجاوز حصة', auth_fail: 'فشل مصادقة', method: 'طريقة خاطئة', unavailable: 'غير متاح/قديم', other: 'أخرى' };
      const kinds = stats => Object.keys(kindNames).map(k => kindNames[k] + ': ' + visNum((stats.byKind || {})[k] || 0)).join(' · ');
      box.innerHTML =
        '<div>منذ تشغيل خادم الزوار ' + escapeHtml(visDate(data.since)) + ' (تتصفر العدّادات عند إعادة التشغيل)</div>' +
        '<div style="margin-top:6px;">المجاني: ' + escapeHtml(visNum(pub.totalRequests)) + ' طلباً · ناجح ' + escapeHtml(visNum(pub.successfulRequests)) + ' · مرفوض ' + escapeHtml(visNum(pub.failedRequests)) + '</div>' +
        '<div style="color:#94a3b8;">' + escapeHtml(kinds(pub)) + '</div>' +
        '<div style="margin-top:6px;">المميز: ' + (data.premiumConfigured ? 'مفعّل' : 'غير مفعّل') + ' · ' + escapeHtml(visNum(prem.totalRequests)) + ' طلباً · ناجح ' + escapeHtml(visNum(prem.successfulRequests)) + ' · مرفوض ' + escapeHtml(visNum(prem.failedRequests)) + '</div>' +
        '<div style="color:#94a3b8;">' + escapeHtml(kinds(prem)) + '</div>' +
        '<div style="margin-top:6px;">عناوين محظورة لمسح ثغرات: ' + escapeHtml(visNum(data.bannedIPsCount || 0)) + '</div>';
      const config = visIsObject(data.config) ? data.config : {};
      document.getElementById('api-enabled').checked = config.enabled !== false;
      document.getElementById('api-window-minutes').value = visIsNum(config.rateLimitWindowMs) && Number(config.rateLimitWindowMs) > 0 ? Math.round(Number(config.rateLimitWindowMs) / 60000) : '';
      document.getElementById('api-max-requests').value = visIsNum(config.rateLimitMaxRequests) ? config.rateLimitMaxRequests : '';
      const rows = (pub.recentRequests || []).map(r => ({ ...r, bucket: 'مجاني' }))
        .concat((Array.isArray(prem.recentRequests) ? prem.recentRequests : []).map(r => ({ ...r, bucket: 'مميز' })))
        .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp))).slice(0, 20);
      document.getElementById('visitors-api-requests').innerHTML = rows.length
        ? rows.map(r => '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; border-bottom:1px solid #1e293b; padding:6px 0; font-size:12px;">' +
            '<span style="color:#94a3b8;">' + escapeHtml(visDate(r.timestamp)) + '</span>' +
            '<span style="color:#cbd5e1;">' + escapeHtml(r.bucket) + ' · ' + escapeHtml(kindNames[r.kind] || r.kind || 'غير مصنف') + '</span>' +
            '<span style="color:#cbd5e1;" dir="ltr">' + escapeHtml((r.method || 'GET') + ' ' + (r.ip || 'غير متاح')) + '</span>' +
            '<span style="color:' + (r.status >= 400 ? '#fda4af' : '#6ee7b7') + ';">' + escapeHtml(visNum(r.status)) + '</span>' +
            '<span style="color:#94a3b8;" dir="ltr">' + escapeHtml(visNum(r.responseTime)) + ' ms</span>' +
            '<span style="color:#64748b; flex-basis:100%; overflow-wrap:anywhere;" dir="ltr">' + escapeHtml(String(r.userAgent || '').slice(0, 120)) + '</span></div>').join('')
        : '<div style="color:#64748b; font-size:12px;">لا طلبات API بعد.</div>';
    }
    async function saveApiConfig() {
      const minutes = Number(document.getElementById('api-window-minutes').value);
      const maxRequests = Number(document.getElementById('api-max-requests').value);
      const body = {
        enabled: document.getElementById('api-enabled').checked,
        rateLimitWindowMs: (Number.isInteger(minutes) && minutes >= 1 && minutes <= 60 ? minutes : 1) * 60000,
        rateLimitMaxRequests: Number.isInteger(maxRequests) && maxRequests >= 1 && maxRequests <= 5 ? maxRequests : 5,
      };
      if (!confirm('حفظ سياسة وصول API وتطبيقها؟')) return;
      try {
        const data = await webAdminFetch('api-config', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        showToast(data.persisted ? 'تم حفظ الإعدادات وتطبيقها.' : 'طُبقت محلياً وتعذرت المزامنة مع قاعدة البيانات.');
        await loadApiStats();
      } catch (e) { showToast(e.message, true); }
    }

    // ─── Developer API administration: keys, bans, alerts (Web via proxy) ───
    // Each list loads independently; a missing Web route (not deployed yet)
    // shows a clear note in its own box instead of breaking the panel.
    function apiAdminList(data, names) {
      if (Array.isArray(data)) return data;
      if (visIsObject(data)) {
        for (const name of names) if (Array.isArray(data[name])) return data[name];
        if (Array.isArray(data.items)) return data.items;
        if (Array.isArray(data.data)) return data.data;
      }
      return null;
    }
    function apiAdminUnavailable(e) {
      return e && (e.status === 404 || e.status === 501)
        ? 'مسارات إدارة API غير متاحة بعد في موقع الزوار (لم تُنشر هناك بعد). بقية اللوحة تعمل عادياً.'
        : (e && e.message) || 'تعذر جلب البيانات من موقع الزوار.';
    }
    function apiAdminRow(left, right) {
      return '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; align-items:center; border-bottom:1px solid #e2e8f0; padding:6px 0;">' +
        '<span>' + left + '</span><span>' + right + '</span></div>';
    }
    const API_SCOPE_LABELS = { parallel: 'موازي', official: 'رسمي', gold: 'ذهب', transfers: 'حوالات' };
    function renderApiKeyScopes(available) {
      // Dollar is the source of truth: GET api-keys returns availableScopes
      // (parallel/official/gold/transfers); fall back to those four.
      const scopes = (Array.isArray(available) ? available : [])
        .filter(s => typeof s === 'string' && API_SCOPE_LABELS[s]);
      const list = scopes.length ? scopes : Object.keys(API_SCOPE_LABELS);
      const checked = new Set(Array.from(document.querySelectorAll('.api-key-scope:checked')).map(el => el.value));
      if (!checked.size) checked.add('parallel');
      document.getElementById('api-key-scopes').innerHTML = list.map(s =>
        '<label><input type="checkbox" class="api-key-scope" value="' + escapeHtml(s) + '"' +
        (checked.has(s) ? ' checked' : '') + '> ' + escapeHtml(API_SCOPE_LABELS[s]) + '</label>').join('');
    }
    async function loadApiKeys() {
      const box = document.getElementById('api-keys-list');
      try {
        const data = await webAdminFetch('api-keys');
        if (visIsObject(data)) renderApiKeyScopes(data.availableScopes);
        const keys = apiAdminList(data, ['keys']);
        if (!keys) throw new Error('وصل رد مفاتيح غير متوقع من موقع الزوار.');
        box.innerHTML = keys.length ? keys.map(k => {
          k = visIsObject(k) ? k : {};
          const revoked = !!(k.revokedAt || k.revoked || k.status === 'revoked');
          const expired = k.expiresAt && Date.parse(k.expiresAt) < Date.now();
          const state = revoked ? 'ملغي' : expired ? 'منتهي' : 'فعّال';
          const scopes = Array.isArray(k.scopes)
            ? k.scopes.map(s => API_SCOPE_LABELS[s] || s).join('، ') : (k.scopes || '—');
          const meta = [state,
            k.quotaPerMinute == null ? 'بلا حصة خاصة' : 'حصة ' + visNum(k.quotaPerMinute) + '/دقيقة',
            k.expiresAt ? 'ينتهي ' + visDate(k.expiresAt) : 'بلا انتهاء',
            k.lastUsedAt ? 'آخر استعمال ' + visDate(k.lastUsedAt) : 'لم يُستعمل بعد',
            'طلبات ' + visNum(k.requestCount)].join(' · ');
          return apiAdminRow(
            '<strong>' + escapeHtml(k.name || 'بلا اسم') + '</strong>' +
            (k.prefix ? ' <span dir="ltr" style="color:#64748b; font-family:monospace;">' + escapeHtml(k.prefix) + '…</span>' : '') +
            '<br><span style="color:#475569; font-size:11.5px;">' + escapeHtml(meta) + '<br>الصلاحيات: ' + escapeHtml(scopes) + '</span>',
            // The legacy env key (id 'legacy') is managed in Render, not here.
            revoked || !k.id || k.legacy || k.id === 'legacy'
              ? (k.legacy || k.id === 'legacy' ? '<span style="color:#64748b; font-size:11.5px;">يُدار من Render</span>' : '')
              : '<button class="btn btn-danger btn-sm" onclick="revokeApiKey(\\'' + escapeHtml(String(k.id)).replace(/'/g, '') + '\\')">إلغاء</button>');
        }).join('') : '<span style="color:#64748b;">لا مفاتيح عملاء بعد.</span>';
      } catch (e) { box.innerHTML = '<span style="color:#92400e;">' + escapeHtml(apiAdminUnavailable(e)) + '</span>'; }
    }
    async function createApiKey() {
      const name = document.getElementById('api-key-name').value.trim();
      const quota = Number(document.getElementById('api-key-quota').value);
      const expires = document.getElementById('api-key-expires').value;
      const scopes = Array.from(document.querySelectorAll('.api-key-scope:checked')).map(el => el.value);
      if (!name) { showToast('أدخل اسم العميل أولاً.', true); return; }
      if (!scopes.length) { showToast('اختر صلاحية واحدة على الأقل.', true); return; }
      if (!Number.isInteger(quota) || quota < 1 || quota > 10000) { showToast('الحصة بالدقيقة بين 1 و10000.', true); return; }
      const body = { name, scopes, quotaPerMinute: quota };
      if (expires) body.expiresAt = new Date(expires + 'T23:59:59').toISOString();
      if (!confirm('إنشاء مفتاح API للعميل «' + name + '»؟ سيظهر مرة واحدة فقط.')) return;
      try {
        const data = await webAdminFetch('api-keys', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        const key = data && typeof data.key === 'string' ? data.key : '';
        if (!key) { showToast('أُنشئ المفتاح لكن لم يصل نصه في الرد؛ راجع القائمة أو أنشئ غيره.', true); }
        else {
          document.getElementById('api-key-once-value').value = key;
          document.getElementById('api-key-once').style.display = 'block';
          showToast(data.persisted === false
            ? 'أُنشئ المفتاح وانسخه الآن، لكن تعذّر حفظه في قاعدة البيانات؛ قد يضيع عند إعادة التشغيل.'
            : 'أُنشئ المفتاح. انسخه الآن، لن يظهر مجدداً.', data.persisted === false);
        }
        document.getElementById('api-key-name').value = '';
        await loadApiKeys();
      } catch (e) { showToast(apiAdminUnavailable(e), true); }
    }
    async function copyApiKeyOnce() {
      const input = document.getElementById('api-key-once-value');
      try { await navigator.clipboard.writeText(input.value); showToast('نُسخ المفتاح.'); }
      catch (e) { input.select(); showToast('حددنا المفتاح؛ انسخه يدوياً.', true); }
    }
    function dismissApiKeyOnce() {
      document.getElementById('api-key-once-value').value = '';
      document.getElementById('api-key-once').style.display = 'none';
    }
    async function revokeApiKey(id) {
      if (!confirm('إلغاء هذا المفتاح نهائياً؟ سيتوقف عميله فوراً.')) return;
      try {
        await webAdminFetch('api-keys/' + encodeURIComponent(id) + '/revoke', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
        });
        showToast('أُلغي المفتاح.');
        await loadApiKeys();
      } catch (e) { showToast(apiAdminUnavailable(e), true); }
    }
    async function loadApiBans() {
      const box = document.getElementById('api-bans-list');
      try {
        const bans = apiAdminList(await webAdminFetch('api-bans'), ['bans', 'banned']);
        if (!bans) throw new Error('وصل رد حظر غير متوقع من موقع الزوار.');
        box.innerHTML = bans.length ? bans.map(b => {
          b = visIsObject(b) ? b : {};
          const until = b.expiresAt || b.until || b.bannedUntil;
          const meta = [b.reason || 'بلا سبب مذكور',
            b.source === 'manual' ? 'حظر يدوي' : b.source ? 'حظر تلقائي' : '',
            until ? 'حتى ' + visDate(until) : 'بلا مدة محددة',
            b.createdAt ? 'منذ ' + visDate(b.createdAt) : ''].filter(Boolean).join(' · ');
          return apiAdminRow(
            '<strong dir="ltr">' + escapeHtml(b.ip || '—') + '</strong><br><span style="color:#475569; font-size:11.5px;">' + escapeHtml(meta) + '</span>',
            b.ip ? '<button class="btn btn-secondary btn-sm" onclick="unbanApiIp(\\'' + escapeHtml(String(b.ip)).replace(/'/g, '') + '\\')">فك الحظر</button>' : '');
        }).join('') : '<span style="color:#64748b;">لا عناوين محظورة.</span>';
      } catch (e) { box.innerHTML = '<span style="color:#92400e;">' + escapeHtml(apiAdminUnavailable(e)) + '</span>'; }
    }
    async function banApiIp() {
      const ip = document.getElementById('api-ban-ip').value.trim();
      const reason = document.getElementById('api-ban-reason').value.trim();
      const hours = Number(document.getElementById('api-ban-hours').value);
      if (!ip) { showToast('أدخل العنوان IP أولاً.', true); return; }
      if (!Number.isInteger(hours) || hours < 1 || hours > 8760) { showToast('المدة بالساعات بين 1 و8760.', true); return; }
      if (!confirm('حظر ' + ip + ' لمدة ' + hours + ' ساعة؟')) return;
      try {
        await webAdminFetch('api-bans', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ip, reason, durationHours: hours }),
        });
        showToast('حُظر العنوان.');
        document.getElementById('api-ban-ip').value = '';
        await loadApiBans();
      } catch (e) { showToast(apiAdminUnavailable(e), true); }
    }
    async function unbanApiIp(ip) {
      if (!confirm('فك حظر ' + ip + '؟')) return;
      try {
        await webAdminFetch('api-bans/unban', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ip }),
        });
        showToast('فُك الحظر.');
        await loadApiBans();
      } catch (e) { showToast(apiAdminUnavailable(e), true); }
    }
    // Dollar alert config contract: exactly these four fields.
    const API_ALERT_CONFIG_FIELDS = [
      { key: 'enabled', label: 'تفعيل التنبيهات', type: 'checkbox' },
      { key: 'authFailureThreshold', label: 'عتبة فشل المصادقة (خلال 5 دقائق)', min: 1, max: 1000 },
      { key: 'quotaThreshold', label: 'عتبة تجاوز الحصة (خلال 5 دقائق)', min: 1, max: 1000 },
      { key: 'expiryWarningDays', label: 'التحذير قبل انتهاء المفتاح (أيام، 0 للإيقاف)', min: 0, max: 90 },
    ];
    let apiAlertsConfigFields = [];
    async function loadApiAlerts() {
      const box = document.getElementById('api-alerts-list');
      const configBox = document.getElementById('api-alerts-config');
      try {
        const data = await webAdminFetch('api-alerts');
        const alerts = apiAdminList(data, ['alerts']);
        if (!alerts) throw new Error('وصل رد تنبيهات غير متوقع من موقع الزوار.');
        box.innerHTML = alerts.length ? alerts.slice(0, 30).map(a => {
          a = visIsObject(a) ? a : {};
          const acked = a.acknowledged === true;
          const title = a.message || a.type || 'تنبيه API';
          const typeLabel = { auth_failure_wave: 'موجة فشل مصادقة', quota_exceeded: 'تجاوز حصة', key_expiring: 'مفتاح يقترب انتهاؤه' }[a.type] || '';
          const meta = [typeLabel, a.createdAt ? visDate(a.createdAt) : '', acked ? 'مؤكد' : 'جديد'].filter(Boolean).join(' · ');
          return apiAdminRow(
            '<span style="' + (acked ? 'color:#64748b;' : 'font-weight:600;') + '">' + escapeHtml(title) + '</span>' +
            '<br><span style="color:#475569; font-size:11.5px;">' + escapeHtml(meta) + '</span>',
            !acked && a.id ? '<button class="btn btn-secondary btn-sm" onclick="ackApiAlert(\\'' + escapeHtml(String(a.id)).replace(/'/g, '') + '\\')">تأكيد الاطلاع</button>' : '');
        }).join('') : '<span style="color:#64748b;">لا تنبيهات إساءة.</span>';
        const config = visIsObject(data) && visIsObject(data.config) ? data.config : null;
        apiAlertsConfigFields = config ? API_ALERT_CONFIG_FIELDS.filter(f => f.key in config) : [];
        configBox.innerHTML = apiAlertsConfigFields.length
          ? '<div style="font-weight:600; margin-bottom:6px;">إعدادات التنبيه</div>' +
            apiAlertsConfigFields.map(f => {
              const v = config[f.key];
              const input = f.type === 'checkbox'
                ? '<input type="checkbox" id="api-alert-cfg-' + f.key + '"' + (v ? ' checked' : '') + '>'
                : '<input type="number" id="api-alert-cfg-' + f.key + '" min="' + f.min + '" max="' + f.max + '" step="1" value="' + escapeHtml(v) + '" style="width:90px; background:#fff; color:#0f172a; border:1px solid #cbd5e1; border-radius:8px; padding:6px 8px;">';
              return '<label style="display:inline-flex; gap:6px; align-items:center; margin:0 0 8px 14px;">' + escapeHtml(f.label) + input + '</label>';
            }).join('') +
            '<div><button class="btn btn-primary btn-sm" onclick="saveApiAlertsConfig()">حفظ إعدادات التنبيه</button></div>'
          : '';
      } catch (e) {
        box.innerHTML = '<span style="color:#92400e;">' + escapeHtml(apiAdminUnavailable(e)) + '</span>';
        configBox.innerHTML = '';
      }
    }
    async function ackApiAlert(id) {
      try {
        await webAdminFetch('api-alerts/ack', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
        });
        await loadApiAlerts();
      } catch (e) { showToast(apiAdminUnavailable(e), true); }
    }
    async function saveApiAlertsConfig() {
      const body = {};
      for (const f of apiAlertsConfigFields) {
        const el = document.getElementById('api-alert-cfg-' + f.key);
        if (!el) continue;
        if (f.type === 'checkbox') { body[f.key] = el.checked; continue; }
        const value = Number(el.value);
        if (!Number.isInteger(value) || value < f.min || value > f.max) {
          showToast('«' + f.label + '» يجب أن يكون عدداً صحيحاً بين ' + f.min + ' و' + f.max + '.', true);
          return;
        }
        body[f.key] = value;
      }
      if (!confirm('حفظ إعدادات تنبيهات API وتطبيقها؟')) return;
      try {
        await webAdminFetch('api-alerts/config', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        showToast('حُفظت إعدادات التنبيه.');
        await loadApiAlerts();
      } catch (e) { showToast(apiAdminUnavailable(e), true); }
    }
    async function loadApiAdmin() {
      await Promise.allSettled([loadApiKeys(), loadApiBans(), loadApiAlerts()]);
    }

    let webOverviewSeq = 0;
    async function loadWebOverview() {
      // onlineUsers counts live Socket connections, not devices: one
      // device may hold several. The device count lives in the log below.
      const seq = ++webOverviewSeq;
      try {
        const s = await webAdminFetch('stats');
        if (seq !== webOverviewSeq) return;
        visRequire(visIsObject(s));
        document.getElementById('kpi-online').textContent = visCount(s.onlineUsers);
        document.getElementById('kpi-online-sub').textContent = 'اتصالات Socket مباشرة عند ' +
          new Date().toLocaleTimeString('ar-LY', { timeZone: 'Africa/Tripoli', hour: '2-digit', minute: '2-digit' }) +
          '؛ قد تتعدد للجهاز الواحد';
        document.getElementById('kpi-installs').textContent = visCount(s.installs && s.installs.today);
        document.getElementById('kpi-installs-sub').textContent = 'إجمالي أحداث التثبيت المسجلة: ' + visCount(s.installs && s.installs.total);
        const chip = (label, value) => '<span>' + label + ': <strong>' + escapeHtml(value ?? '—') + '</strong></span>';
        const heap = s.memoryUsage && s.memoryUsage.heapUsed;
        document.getElementById('visitors-overview').innerHTML =
          chip('قاعدة البيانات', s.dbConnected === true ? 'متصلة' : s.dbConnected === false ? 'تعذر التحقق' : 'غير متحقق') +
          chip('ذاكرة Web', visIsNum(heap) ? Math.round(Number(heap) / 1048576) + ' MB' : null) +
          chip('العملات والأصناف', visCount(s.termsCount)) +
          chip('آخر تحديث أسعار', s.lastRateUpdate || s.lastSuccessfulScrape ? visDate(s.lastRateUpdate || s.lastSuccessfulScrape) : null) +
          chip('سجلات الموازي', visCount(s.dbStats && s.dbStats.parallelRatesCount)) +
          chip('السجلات الرسمية', visCount(s.dbStats && s.dbStats.officialRatesCount)) +
          chip('تغيرات الأسعار', visCount(s.dbStats && s.dbStats.priceChangesCount)) +
          chip('سجل الأخطاء', visCount(s.dbStats && s.dbStats.errorLogsCount));
      } catch (e) {
        if (seq !== webOverviewSeq) return;
        document.getElementById('kpi-online-sub').textContent = 'تعذر التحديث؛ القيمة الظاهرة قديمة';
        document.getElementById('kpi-installs-sub').textContent = 'تعذر التحديث؛ قيمة أحداث التثبيت الظاهرة قديمة';
        throw e;
      }
    }
    async function requestWebRefresh() {
      try {
        const data = await webAdminFetch('refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'قبل Worker طلب التحديث.');
        await loadWebOverview();
      } catch (e) { showToast(e.message, true); }
    }
    async function runWebCleanup() {
      if (!confirm('تشغيل تنظيف السجلات القديمة في موقع الزوار؟ سيُحتفظ بقراءات آخر 30 يوماً وملخصات ما قبلها.')) return;
      try {
        const data = await webAdminFetch('cleanup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'أُرسلت مهمة التنظيف.');
        await loadWebOverview();
      } catch (e) { showToast(e.message, true); }
    }
    let cblEnabled = null;
    async function loadCblStatus() {
      const box = document.getElementById('visitors-cbl');
      const data = await (await fetch('/api/dashboard/cbl-status', { cache: 'no-store' })).json();
      visRequire(visIsObject(data) && data.success === true);
      const st = data.status || data;
      cblEnabled = st.enabled === true;
      const rates = st.rates ? Object.entries(st.rates).slice(0, 20).map(([code, value]) =>
        '<span style="border:1px solid #1e293b; border-radius:6px; padding:2px 8px;" dir="ltr">' + escapeHtml(code) + ': ' + escapeHtml(value) + '</span>').join(' ') : '';
      box.innerHTML = 'الحالة الحية في Worker: <strong>' + (cblEnabled ? 'مفعّلة' : 'متوقفة') + '</strong>' +
        ' · جُلبت اليوم: ' + (st.isTodayFetched ? 'نعم' : 'لا') +
        ' · داخل نافذة العمل: ' + (st.isInActiveWindow ? 'نعم' : 'لا') +
        ' · عطلة نهاية أسبوع: ' + (st.isWeekend ? 'نعم' : 'لا') +
        '<br>توقيت ليبيا: ' + escapeHtml([st.currentLibyaDate, st.currentLibyaTime].filter(Boolean).join(' ')) +
        ' · آخر جلب رسمي: ' + escapeHtml(st.lastOfficialFetchDate || '—') +
        ' · آخر نشر رسمي: ' + escapeHtml(st.lastOfficialBroadcastDate || '—') +
        (rates ? '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;">' + rates + '</div>' : '');
      document.getElementById('cbl-toggle-btn').textContent = cblEnabled ? 'إيقاف الجلب في Worker' : 'تفعيل الجلب في Worker';
    }
    async function toggleCbl() {
      if (cblEnabled === null) { showToast('حدّث الحالة أولاً.', true); return; }
      try {
        const res = await fetch('/api/dashboard/cbl-toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !cblEnabled }) });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) throw new Error(data?.error || 'تعذر تغيير حالة CBL.');
        showToast(data.message || 'تم تغيير حالة CBL في Worker.');
        await loadCblStatus();
      } catch (e) { showToast(e.message, true); }
    }
    async function refreshOfficial() {
      if (!confirm('طلب تحديث الأسعار الرسمية من المصرف المركزي الآن؟ مهمة Worker ترفض خارج 09:00–11:00 أو بعد حفظ اليوم.')) return;
      try {
        const res = await fetch('/api/dashboard/trigger', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'cbl' }) });
        const data = await res.json().catch(() => null);
        showToast(data?.message || 'تعذر طلب تحديث الأسعار الرسمية.', !data?.success);
        await loadCblStatus();
      } catch (e) { showToast(e.message, true); }
    }
    async function broadcastOfficial() {
      if (!confirm('نشر نشرة الأسعار الرسمية على قنوات تلغرام الآن؟')) return;
      try {
        const res = await fetch('/api/dashboard/trigger', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'broadcast_official' }) });
        const data = await res.json().catch(() => null);
        showToast(data?.message || 'تعذر نشر النشرة الرسمية.', !data?.success);
        await loadCblStatus();
      } catch (e) { showToast(e.message, true); }
    }
    async function loadWebReport() {
      const box = document.getElementById('visitors-report');
      const r = await webAdminFetch('system-report');
      visRequire(visIsObject(r));
      const h = visIsObject(r.system_health) ? r.system_health : {};
      const db = visIsObject(r.database_status) ? r.database_status : {};
      const net = visIsObject(r.network_stats) ? r.network_stats : {};
      const row = (label, value) => '<div style="display:flex; justify-content:space-between; gap:8px; border-bottom:1px solid #1e293b; padding:5px 0;"><span style="color:#94a3b8;">' + label + '</span><strong style="color:#e2e8f0;">' + escapeHtml(value ?? 'غير متاح') + '</strong></div>';
      box.innerHTML =
        row('وقت التقرير', r.generated_at ? visDate(r.generated_at) : null) +
        row('مدة تشغيل Web', h.uptime_formatted) +
        row('الذاكرة Heap (MB)', h.memory_mb ? visNum(h.memory_mb.heap_used) : null) +
        row('إجمالي RSS (MB)', h.memory_mb ? visNum(h.memory_mb.rss) : null) +
        row('إصدار Node', h.node_version) +
        row('قراءة Supabase', db.supabase && db.supabase.connected === true ? 'ناجحة' : db.supabase && db.supabase.connected === false ? 'تعذر التحقق' : null) +
        row('سجلات الموازي / الرسمي', db.supabase && db.supabase.stats ? (db.supabase.stats.parallel_rates ?? '—') + ' / ' + (db.supabase.stats.official_rates ?? '—') : null) +
        row('رسائل الزوار / مشتركو Push', db.sqlite ? (db.sqlite.visitor_messages_count ?? '—') + ' / ' + (db.sqlite.push_subscriptions_count ?? '—') : null) +
        row('اتصالات Socket.IO', visNum(net.active_websocket_connections)) +
        row('طلبات API العامة / المميزة', (net.public_api_requests ?? '—') + ' / ' + (net.premium_api_requests ?? '—')) +
        row('العناوين المحظورة مؤقتاً', visNum(net.banned_ips_count)) +
        row('الدولار / اليورو الرسمي', r.central_bank_status ? (r.central_bank_status.usd_official ?? '—') + ' / ' + (r.central_bank_status.eur_official ?? '—') : null) +
        '<details style="margin-top:8px;"><summary style="cursor:pointer; color:#94a3b8;">البيانات التشخيصية الكاملة JSON</summary><pre dir="ltr" style="white-space:pre-wrap; word-break:break-word; font-size:11px; color:#cbd5e1;">' + escapeHtml(JSON.stringify(r, null, 2)) + '</pre></details>';
    }
    async function runWebDiagnostics() {
      const box = document.getElementById('visitors-diagnostics');
      box.innerHTML = '<div style="color:#64748b; font-size:12px;">جاري التشخيص…</div>';
      try {
        const data = await webAdminFetch('diagnostics');
        box.innerHTML = '<pre dir="ltr" style="white-space:pre-wrap; word-break:break-word; font-size:11px; color:#cbd5e1; border:1px solid #1e293b; border-radius:8px; padding:10px;">' + escapeHtml(JSON.stringify(data, null, 2)) + '</pre>';
      } catch (e) { box.innerHTML = '<div style="color:#fda4af; font-size:12.5px;">' + escapeHtml(e.message) + '</div>'; }
    }
    async function clearWebRam() {
      if (!confirm('تنظيف ذاكرة موقع الزوار وكاشه الداخلي؟')) return;
      try {
        const data = await webAdminFetch('clear-ram', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'تم تنظيف الذاكرة.');
      } catch (e) { showToast(e.message, true); }
    }
    async function clearWebQueue() {
      if (!confirm('تفريغ طابور الرسائل والبث الحي في موقع الزوار؟')) return;
      try {
        const data = await webAdminFetch('clear-queue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'تم تفريغ الطابور.');
        await loadLiveFeed();
      } catch (e) { showToast(e.message, true); }
    }
    let liveFeedItems = [];
    async function loadLiveFeed() {
      const data = await webAdminFetch('live-feed');
      visRequire(visIsObject(data) && Array.isArray(data.feed));
      liveFeedItems = data.feed;
      renderLiveFeed();
    }
    function renderLiveFeed() {
      const box = document.getElementById('visitors-live-feed');
      const query = (document.getElementById('live-feed-search').value || '').trim().toLowerCase();
      const items = liveFeedItems.filter(m => !query || [m.channel, m.text, m.status].join(' ').toLowerCase().includes(query)).slice(0, 50);
      if (!items.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا رسائل في البث الحي مطابقة.</div>'; return; }
      box.innerHTML = items.map(m => {
        const index = liveFeedItems.indexOf(m);
        const extracted = Array.isArray(m.extractedRates) && m.extractedRates.length
          ? '<div style="color:#6ee7b7; margin-top:4px;" dir="ltr">' + escapeHtml(m.extractedRates.map(r => (r.code || '') + ': ' + (r.value ?? r.rate ?? '')).join(' · ')) + '</div>' : '';
        return '<div style="border:1px solid #1e293b; border-radius:8px; padding:10px; margin-bottom:8px; font-size:12.5px;">' +
          '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;"><strong style="color:#e2e8f0;">' + escapeHtml(m.channel || 'غير متاح') + '</strong>' +
          '<span style="color:#94a3b8;">' + escapeHtml(visDate(m.time)) + ' · ' + escapeHtml(m.status || 'غير متاح') + '</span></div>' +
          '<div style="color:#cbd5e1; white-space:pre-wrap; word-break:break-word; margin-top:4px;">' + escapeHtml(m.text || '') + '</div>' + extracted +
          '<button class="btn btn-secondary btn-sm" style="margin-top:8px;" onclick="manualExtractFeed(' + index + ')">استخراج وحفظ يدوي من هذه الرسالة</button></div>';
      }).join('');
    }
    async function manualExtractFeed(index) {
      const m = liveFeedItems[index];
      if (!m) return;
      if (!confirm('استخراج الأسعار من هذه الرسالة وحفظها في قاعدة البيانات وتحديث شاشات الزوار؟')) return;
      const sendManualExtract = confirmSuspicious => webAdminFetch('manual-extract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: m.text, time: m.time, channel: m.channel, confirmSuspicious }) });
      try {
        let data;
        try { data = await sendManualExtract(false); }
        catch (e) {
          if (!e.data || !(e.data.requiresConfirmation || e.data.needsConfirmation) || !confirm(e.message + '\\nاضغط موافق للحفظ رغم التنبيه.')) throw e;
          data = await sendManualExtract(true);
        }
        showToast(data.message || 'تم الاستخراج اليدوي.');
        await loadLiveFeed();
      } catch (e) { showToast(e.message, true); }
    }



    function renderBackupAlert(data) {
      const box = document.getElementById('backup-alert-status');
      if (!box || !data) return;
      const stamp = value => value ? new Date(value).toLocaleString('ar-LY', { timeZone:'Africa/Tripoli' }) : 'لم يُسجّل بعد';
      const issues = Array.isArray(data.activeIssues) && data.activeIssues.length ? data.activeIssues.join('، ') : 'لا مشاكل نشطة';
      const html = 'قناة التنبيه: <strong>' + (data.botConfigured ? 'مضبوطة' : 'غير مضبوطة') + '</strong>' +
        ' · آخر فحص: ' + escapeHtml(stamp(data.lastCheckAt)) +
        ' · آخر سعر: ' + escapeHtml(stamp(data.lastPriceAt)) +
        '<br>آخر نسخة ناجحة: ' + escapeHtml(stamp(data.lastBackupAt)) +
        (data.lastBackupSize ? ' (' + Math.max(1, Math.round(data.lastBackupSize / 1024)) + 'KB)' : '') +
        ' · الحالة: ' + escapeHtml(issues) +
        '<br>المراقبة المتبادلة مع موقع الزوار: ' + (!data.peerConfigured ? 'غير مضبوطة (WEB_SERVER_URL)' : data.peerOk === null ? 'لم تُفحص بعد' : data.peerOk ? 'يرد ✓' : 'لا يرد ✗ (' + (data.peerFailures || 0) + ' فشل متتالٍ)') +
        ' · آخر فحص متبادل: ' + escapeHtml(stamp(data.peerLastCheckAt)) +
        (data.lastBackupError ? '<br><span style="color:#fda4af;">آخر خطأ نسخ: ' + escapeHtml(data.lastBackupError) + '</span>' : '');
      if (box.dataset.snapshot !== html) { box.innerHTML = html; box.dataset.snapshot = html; }
    }
    async function loadAdminDevices() {
      const box = document.getElementById('admin-devices');
      const res = await fetch('/api/dashboard/devices', { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !Array.isArray(data.devices)) throw new Error(data?.error || 'تعذر جلب أجهزة الإدارة.');
      if (!data.devices.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا أجهزة إدارة مسجلة بعد.</div>'; return; }
      const stamp = value => value ? new Date(value).toLocaleDateString('ar-LY', { timeZone: 'Africa/Tripoli' }) : '—';
      box.innerHTML = data.devices.map(d => {
        const expired = Number(d.expiresAt) <= Date.now();
        const state = d.revoked ? 'ملغي' : expired ? 'منتهي' : 'فعّال';
        return '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; align-items:center; border-bottom:1px solid #1e293b; padding:7px 0;">' +
          '<span><strong style="color:#e2e8f0;">' + escapeHtml(d.name || 'جهاز') + '</strong> · ' + state +
          ' · سُجّل ' + escapeHtml(stamp(d.createdAt)) + ' · ينتهي ' + escapeHtml(stamp(d.expiresAt)) + '</span>' +
          (d.revoked || expired ? '' : '<button class="btn btn-secondary btn-sm" onclick="revokeAdminDevice(' + jsArg(String(d.id)) + ')">إلغاء الجهاز</button>') +
          '</div>';
      }).join('');
    }
    async function revokeAdminDevice(id) {
      if (!confirm('إلغاء توكن هذا الجهاز نهائياً؟ سيحتاج تسجيل دخول جديداً من التطبيق.')) return;
      try {
        const res = await fetch('/api/dashboard/devices/revoke', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceId: id }) });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) throw new Error(data?.error || 'تعذر إلغاء الجهاز.');
        showToast(data.message || 'أُلغي الجهاز.');
        await loadAdminDevices();
      } catch (e) { showToast(e.message, true); }
    }
    async function runBackupNow() {
      if (!confirm('إرسال نسخة احتياطية فورية إلى تلغرام الآن؟')) return;
      try {
        const res = await fetch('/api/dashboard/backup-now', { method:'POST', cache:'no-store' });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) throw new Error(data?.error || 'فشلت النسخة الاحتياطية');
        showToast(data.message || 'أُرسلت النسخة الاحتياطية.');
        fetchDashboardData(true);
      } catch (e) { showToast(e.message, true); }
    }
    async function sendAlertTest() {
      if (!confirm('إرسال تنبيه تجريبي موسوم بوضوح إلى تلغرام؟')) return;
      try {
        const res = await fetch('/api/dashboard/alert-test', { method:'POST', cache:'no-store' });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) throw new Error(data?.error || 'تعذر إرسال التنبيه التجريبي');
        showToast(data.message || 'أُرسل التنبيه التجريبي.');
      } catch (e) { showToast(e.message, true); }
    }
    function showVisitorsGroup(group) {
      document.querySelectorAll('.vis-group').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('.vis-subnav button').forEach(el => el.classList.remove('active'));
      const sec = document.getElementById('vis-group-' + group);
      const btn = document.getElementById('vis-nav-' + group);
      if (sec) sec.classList.remove('hidden');
      if (btn) { btn.classList.add('active'); btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }
    }

    function switchTab(tabId) {
      document.querySelectorAll('[id^="tab-content-"]').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('.tab-item').forEach(el => el.classList.remove('active'));

      const activeSec = document.getElementById('tab-content-' + tabId);
      const activeBtn = document.getElementById('tab-btn-' + tabId);
      if (activeSec) activeSec.classList.remove('hidden');
      if (activeBtn) { activeBtn.classList.add('active'); activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }

      if (tabId === 'manual') {
        renderManualTable();
      }
      if (tabId === 'ingested') {
        fetchIngestedMessages();
      }
      if (tabId === 'settings') {
        renderTermsCards(currentTerms);
      }
      if (tabId === 'sources') {
        loadSourcesData();
      }
      if (tabId === 'visitors') {
        loadVisitorsTab(false);
      }
    }

    async function loadSourcesData() {
      try {
        const res = await fetch('/api/dashboard/sources');
        const data = await res.json();
        if (data.success) {
          renderTgChannels(data.telegramChannels || []);
          renderWaSources(data.whatsappSources || [], data.whatsappReachableChats || []);
        } else {
          showToast(data.error || 'فشل جلب المصادر', true);
        }
      } catch (e) {
        console.error('loadSourcesData error:', e);
      }
    }

    function renderTgChannels(channels) {
      const list = document.getElementById('tg-channels-list-container');
      const countBadge = document.getElementById('tg-channels-count');
      if (countBadge) countBadge.textContent = channels.length;
      if (!list) return;

      let html = '';
      if (!channels || channels.length === 0) {
        html = '<div style="color: #64748b; font-size: 11px; text-align: center; padding: 15px;">لا توجد قنوات تيليجرام مضافة حالياً</div>';
      } else {
        html = channels.map(function(ch) {
          return '<div style="display:flex; justify-content:space-between; align-items:center; background:#162033; border:1px solid #334155; border-radius:8px; padding:8px 12px;">' +
            '<div style="display:flex; align-items:center; gap:8px;">' +
              '<span style="color:#38bdf8; display:inline-flex;">' + uiIcon('send', 14) + '</span>' +
              '<div>' +
                '<div style="font-size:12px; font-weight:700; color:#e2e8f0;">@' + escapeHtml(ch) + '</div>' +
                '<div style="font-size:10px; color:#94a3b8;">قناة تيليجرام جلب تلقائي</div>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex; gap:4px;">' +
              '<button class="btn btn-secondary btn-sm" onclick="editTgChannel(' + jsArg(ch) + ')" style="padding:3px 8px; font-size:11px;">' + uiIcon('edit', 12) + ' تعديل</button>' +
              '<button class="btn btn-danger btn-sm" onclick="deleteTgChannel(' + jsArg(ch) + ')" style="padding:3px 8px; font-size:11px;">' + uiIcon('trash', 12) + ' حذف</button>' +
            '</div>' +
          '</div>';
        }).join('');
      }
      if (list.dataset.snapshot !== html) {
        list.innerHTML = html;
        list.dataset.snapshot = html;
      }
    }

    async function addTgChannel() {
      const input = document.getElementById('add-tg-input');
      if (!input || !input.value.trim()) {
        showToast('يرجى أدخال اسم القناة أولاً', true);
        return;
      }
      try {
        const res = await fetch('/api/dashboard/sources/telegram/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel: input.value.trim() })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          input.value = '';
          renderTgChannels(data.channels);
        } else {
          showToast(data.error || 'فشل إضافة القناة', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء إضافة القناة', true);
      }
    }

    async function editTgChannel(oldChannel) {
      const newChannel = prompt('تعديل معرف القناة (@' + oldChannel + '):', oldChannel);
      if (!newChannel || !newChannel.trim() || newChannel.trim() === oldChannel) return;

      try {
        const res = await fetch('/api/dashboard/sources/telegram/edit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ oldChannel, newChannel: newChannel.trim() })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          renderTgChannels(data.channels);
        } else {
          showToast(data.error || 'فشل تعديل القناة', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء تعديل القناة', true);
      }
    }

    async function deleteTgChannel(channel) {
      if (!confirm('هل تريد حذف القناة @' + channel + ' من قائمة المراقبة؟')) return;

      try {
        const res = await fetch('/api/dashboard/sources/telegram/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          renderTgChannels(data.channels);
        } else {
          showToast(data.error || 'فشل حذف القناة', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء حذف القناة', true);
      }
    }

    function renderWaSources(sources, reachableChats) {
      const list = document.getElementById('wa-sources-list-container');
      const countBadge = document.getElementById('wa-sources-count');
      
      const mergedMap = new Map();
      (sources || []).forEach(s => mergedMap.set(s.jid, s));
      (reachableChats || []).forEach(c => {
        if (!mergedMap.has(c.id)) {
          mergedMap.set(c.id, { jid: c.id, name: c.name, enabled: false, type: c.type });
        }
      });

      const allItems = Array.from(mergedMap.values());
      if (countBadge) countBadge.textContent = allItems.length;
      if (!list) return;

      let html = '';
      if (allItems.length === 0) {
        html = '<div style="color: #64748b; font-size: 11px; text-align: center; padding: 15px;">لا توجد مجموعات أو مصادر واتساب. اضغط على "مزامنة المجموعات" للبحث عن المجموعات المنضم إليها الحساب.</div>';
      } else {
        html = allItems.map(function(item) {
          var isAutomatic = typeof item.jid === 'string' && (item.jid.endsWith('@newsletter') || item.jid.endsWith('@g.us'));
          var isEnabled = isAutomatic || item.enabled === true;
          var iconSvg = uiIcon(item.type === 'channel' ? 'megaphone' : 'chat', 15);
          return '<div style="display:flex; justify-content:space-between; align-items:center; background:#162033; border:1px solid #334155; border-radius:8px; padding:8px 12px; gap:8px;">' +
            '<div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0;">' +
              '<span style="color:#34d399; display:inline-flex;">' + iconSvg + '</span>' +
              '<div style="min-width:0; flex:1;">' +
                '<div style="font-size:12px; font-weight:700; color:#e2e8f0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + escapeHtml(item.name || item.jid) + '</div>' +
                '<div style="font-size:10px; color:#94a3b8; font-family:monospace;">' + escapeHtml(item.jid) + '</div>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex; align-items:center; gap:8px;">' +
              (isAutomatic ? '<span style="font-size:11px; color:#a7f3d0;">تلقائي</span>' : '') +
              '<label class="switch" style="transform:scale(0.85);" title="' + (isAutomatic ? 'مفعّل تلقائيًا' : isEnabled ? 'تعطيل الاستخراج' : 'تفعيل الاستخراج') + '">' +
                '<input type="checkbox" aria-label="' + escapeHtml(item.name || item.jid) + '" onchange="toggleWhatsAppSource(' + jsArg(item.jid) + ', this.checked)" ' + (isEnabled ? 'checked' : '') + (isAutomatic ? ' disabled' : '') + '>' +
                '<span class="slider"></span>' +
              '</label>' +
              (isAutomatic ? '' : '<button class="btn btn-danger btn-sm" onclick="deleteWhatsAppSource(' + jsArg(item.jid) + ')" style="padding:3px 7px; font-size:11px;" aria-label="حذف المصدر" title="حذف المصدر">' + uiIcon('trash', 12) + '</button>') +
            '</div>' +
          '</div>';
        }).join('');
      }
      if (list.dataset.snapshot !== html) {
        list.innerHTML = html;
        list.dataset.snapshot = html;
      }
    }

    async function refreshWhatsAppChats() {
      showToast('جاري مزامنة كافة المجموعات والقنوات من حساب واتساب...');
      try {
        const res = await fetch('/api/dashboard/sources/whatsapp/refresh', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          renderWaSources(data.whatsappSources, data.chats);
        } else {
          showToast(data.error || 'فشل المزامنة. تأكد من إتصال حساب واتساب أولاً', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء المزامنة', true);
      }
    }

    async function toggleWhatsAppSource(jid, enabled) {
      try {
        const res = await fetch('/api/dashboard/sources/whatsapp/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jid, enabled })
        });
        const data = await res.json();
        if (data.success) {
          showToast(enabled ? 'تم تفعيل مصدر الواتساب' : 'تم تعطيل مصدر الواتساب');
        } else {
          showToast(data.error || 'فشل تفعيل/تعطيل المصدر', true);
          loadSourcesData();
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء التعديل', true);
        loadSourcesData();
      }
    }

    async function addWhatsAppSourceManual() {
      const nameInput = document.getElementById('add-wa-name-input');
      const jidInput = document.getElementById('add-wa-jid-input');
      if (!nameInput || !nameInput.value.trim()) {
        showToast('يرجى كتابة اسم المصدر/المجموعة', true);
        return;
      }
      const name = nameInput.value.trim();
      const jid = jidInput && jidInput.value ? jidInput.value.trim() : '';
      if (!jid) {
        showToast('أدخل معرف المحادثة الخاصة الحقيقي (الرقم@s.whatsapp.net). المجموعات والقنوات تظهر تلقائياً بعد المزامنة.', true);
        return;
      }

      try {
        const res = await fetch('/api/dashboard/sources/whatsapp/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jid, name })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          nameInput.value = '';
          if (jidInput) jidInput.value = '';
          loadSourcesData();
        } else {
          showToast(data.error || 'فشل إضافة المصدر', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء إضافة المصدر', true);
      }
    }

    async function deleteWhatsAppSource(jid) {
      if (!confirm('هل تريد حذف هذا المصدر من القائمة؟')) return;
      try {
        const res = await fetch('/api/dashboard/sources/whatsapp/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jid })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          loadSourcesData();
        } else {
          showToast(data.error || 'فشل حذف المصدر', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء حذف المصدر', true);
      }
    }

    function showToast(msg, isError = false) {
      const toast = document.getElementById('toast');
      if (!toast) return;
      toast.innerHTML = '<span style="color:' + (isError ? '#fb7185' : '#34d399') + '; display:inline-flex;">' +
        uiIcon(isError ? 'alert' : 'check', 15) + '</span><span>' + escapeHtml(msg) + '</span>';
      toast.style.borderColor = isError ? '#f43f5e' : '#10b981';
      toast.classList.remove('hidden');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.add('hidden'), 3500);
    }

    function quickFilterLogs(level, keyword) {
      const lvlEl = document.getElementById('logs-level');
      const searchEl = document.getElementById('logs-search');
      if (lvlEl) lvlEl.value = level || 'all';
      if (searchEl) searchEl.value = keyword || '';
      renderLiveLogs();
    }

    function hidePersistedErrors() {
      const box = document.getElementById('persisted-errors-box');
      if (box) box.classList.add('hidden');
    }

    async function loadPersistedErrors() {
      const box = document.getElementById('persisted-errors-box');
      if (!box) return;
      box.classList.remove('hidden');
      box.textContent = 'جاري جلب آخر الأخطاء المسجلة في قاعدة البيانات...';
      try {
        const res = await fetch('/api/dashboard/logs?source=persisted&limit=30');
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || ('HTTP ' + res.status));
        const rows = Array.isArray(data.logs) ? data.logs : [];
        if (!rows.length) {
          box.textContent = 'لا توجد أخطاء مسجلة في قاعدة البيانات.';
          return;
        }
        box.innerHTML = '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;"><strong style="color:#fda4af;">آخر ' + rows.length + ' خطأ محفوظ قبل/بعد التشغيل</strong><button type="button" class="btn btn-secondary btn-sm" onclick="hidePersistedErrors()">إخفاء</button></div>' +
          rows.map(row => {
            const t = row.created_at ? new Date(row.created_at).toLocaleString('ar-LY', { timeZone: 'Africa/Tripoli' }) : '--';
            return '<div style="padding:6px 0; border-top:1px solid #334155;"><span style="color:#94a3b8;">' + escapeHtml(t) + '</span> · <strong>' + escapeHtml(row.context || 'النظام') + '</strong>: ' + escapeHtml(row.message || '') + '</div>';
          }).join('');
      } catch (err) {
        box.textContent = 'تعذر جلب الأخطاء المحفوظة: ' + (err.message || err);
      }
    }

    async function previewFacebookMarketCard() {
      const box = document.getElementById('fb-card-preview-box');
      const statusEl = document.getElementById('fb-card-preview-status');
      const imgEl = document.getElementById('fb-card-preview-img');
      const capEl = document.getElementById('fb-card-preview-caption');
      const btn = document.getElementById('btn-fb-card-preview');
      if (!box || !statusEl || !imgEl || !capEl) return;

      box.classList.remove('hidden');
      statusEl.textContent = 'جاري توليد معاينة بطاقة فيسبوك من الأسعار الحالية...';
      imgEl.classList.add('hidden');
      capEl.classList.add('hidden');
      if (btn) btn.disabled = true;

      try {
        const res = await fetch('/api/dashboard/broadcast/facebook-card-preview');
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || ('HTTP ' + res.status));
        }
        if (data.empty || !data.imageBase64) {
          statusEl.textContent = 'لا توجد أسعار مؤكدة محدثة اليوم لتوليد البطاقة حالياً.';
          return;
        }
        statusEl.textContent = 'تم التوليد بنجاح (Revision: ' + String(data.revision || '').slice(0, 12) + '...)';
        imgEl.src = data.imageBase64;
        imgEl.classList.remove('hidden');
        capEl.textContent = data.caption || '';
        capEl.classList.remove('hidden');
      } catch (err) {
        statusEl.textContent = 'تعذر توليد المعاينة: ' + (err.message || err);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    async function fetchDashboardData(isManual = false) {
      try {
        const res = await fetch('/api/dashboard/stats', { cache: 'no-cache', headers: { 'Accept': 'application/json' } });
        if (res.status === 304) {
          if (isManual) showToast('البيانات محدّثة بالفعل');
          return;
        }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        currentRates = data.rates;
        renderUI(data);
        if (isManual) showToast('تم تحديث البيانات بنجاح');
      } catch (err) {
        if (isManual) showToast('تعذر التحديث: ' + err.message, true);
      }
    }

    let recentLiveLogs = [];
    let liveLogsRenderKey = '';
    function renderLiveLogs(logs) {
      if (Array.isArray(logs)) recentLiveLogs = logs;
      const feed = document.getElementById('logs-feed');
      if (!feed) return;
      const level = document.getElementById('logs-level').value;
      const query = document.getElementById('logs-search').value.trim().toLowerCase();
      const visible = recentLiveLogs.filter(log => (level === 'all' || log.level === level) &&
        [log.category, log.message, log.details].join(' ').toLowerCase().includes(query));
      const renderKey = JSON.stringify([level, query, recentLiveLogs]);
      if (renderKey === liveLogsRenderKey) return;
      liveLogsRenderKey = renderKey;
      const opened = new Set([...feed.querySelectorAll('details[open]')].map(el => el.dataset.logId));
      const focusedId = document.activeElement?.closest('#logs-feed details')?.dataset.logId;
      const scrollTop = feed.scrollTop;
      const labels = { error: 'خطأ', warn: 'تحذير', success: 'نجاح', info: 'معلومة' };
      const colors = { error: '#f87171', warn: '#fbbf24', success: '#34d399', info: '#38bdf8' };
      feed.innerHTML = visible.map((log, index) => {
        const id = String(log.id || index), date = new Date(log.timestamp);
        const time = Number.isFinite(date.getTime()) ? date.toLocaleString('ar-LY', {
          timeZone: 'Africa/Tripoli', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
        }) : '--';
        let details = log.details || '';
        try { details = JSON.stringify(JSON.parse(details), null, 2); } catch {}
        return '<article style="padding:12px 0; border-bottom:1px solid #334155; overflow-wrap:anywhere;">' +
          '<header style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">' +
          '<span style="font-weight:700; color:' + (colors[log.level] || colors.info) + ';">' + (labels[log.level] || labels.info) + '</span>' +
          '<strong>' + escapeHtml(log.category || 'النظام') + '</strong>' +
          '<time style="color:#94a3b8; font-size:12px; margin-inline-start:auto;" datetime="' + escapeHtml(log.timestamp || '') + '">' + escapeHtml(time) + '</time></header>' +
          '<div style="margin-top:4px;">' + escapeHtml(log.message || '') + '</div>' +
          (details ? '<details data-log-id="' + escapeHtml(id) + '"' + (opened.has(id) ? ' open' : '') + '>' +
            '<summary style="min-height:44px; padding:10px 0; cursor:pointer; color:#7dd3fc;">تفاصيل الحدث</summary>' +
            '<pre dir="ltr" style="margin:0; padding:12px; background:#0f172a; white-space:pre-wrap; overflow-wrap:anywhere; font-size:12px; line-height:1.7;">' + escapeHtml(details) + '</pre></details>' : '') +
          '</article>';
      }).join('') || '<div style="padding:16px 0; color:#cbd5e1;">لا توجد أحداث مطابقة.</div>';
      document.getElementById('logs-count').textContent = visible.length + ' / ' + recentLiveLogs.length;
      if (focusedId) [...feed.querySelectorAll('details')].find(el => el.dataset.logId === focusedId)?.querySelector('summary')?.focus({ preventScroll: true });
      feed.scrollTop = scrollTop;
    }

    function renderUI(data) {
      if (!data) return;
      if (data.pipeline) {
        const p = data.pipeline;
        const stamp = value => value ? new Date(value).toLocaleString('ar-LY', { timeZone:'Africa/Tripoli' }) : 'لم يُسجّل بعد';
        const stages = [
          ['قراءة تيليجرام', p.sources?.telegram?.lastReadAt], ['سعر مقبول من تيليجرام', p.sources?.telegram?.lastValidAt],
          ['قراءة واتساب', p.sources?.whatsapp?.lastReadAt], ['سعر مقبول من واتساب', p.sources?.whatsapp?.lastValidAt],
          ['حفظ الأسعار', p.lastSavedAt], ['تأكيد مزامنة Web', p.lastWebSyncAt],
          ['نشر Telegram', p.telegram?.lastSuccessTime], ['نشر Facebook', p.facebook?.lastSuccessTime],
          ['حفظ الطابور سحابيًا', data.broadcastQueue?.checkpoint?.lastSavedAt]
        ];
        const pipelineHtml = stages.map(([label, value]) =>
          '<div><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(stamp(value)) + '</dd></div>').join('');
        const pipelineEl = document.getElementById('pipeline-status');
        if (pipelineEl && pipelineEl.dataset.snapshot !== pipelineHtml) {
          pipelineEl.innerHTML = pipelineHtml;
          pipelineEl.dataset.snapshot = pipelineHtml;
        }
        document.getElementById('pipeline-error').textContent = [p.sources?.telegram?.lastError, p.sources?.whatsapp?.lastError,
          p.lastWebSyncError, data.broadcastQueue?.checkpoint?.lastError, data.broadcastQueue?.weekly?.lastError].filter(Boolean).join(' | ');
        const weekly = data.broadcastQueue?.weekly;
        const reportState = platform => weekly?.delivered?.[platform] ? 'تم الإرسال' :
          (weekly?.attempts?.[platform] || 0) > 3 ? 'يتطلب مراجعة' :
          platform === 'facebook' ? 'بانتظار موعد نشرة فيسبوك' : 'بانتظار المحاولة';
        document.getElementById('weekly-report-status').textContent = weekly?.date ?
          'الحصاد الأسبوعي ' + weekly.date + ' · Telegram: ' + reportState('telegram') + ' · Facebook: ' + reportState('facebook') : '';
      }
      if (Array.isArray(data.rejectedRates)) {
        document.getElementById('rejected-count').textContent = String(data.rejectedRates.length);
        const content = data.rejectedRates.map(item => '<div class="rejected-row"><div><strong>' + escapeHtml(item.name) +
          '</strong><div style="font-size:13px; color:#cbd5e1; margin-top:6px;">المحفوظ: ' + escapeHtml(item.previous) +
          ' د.ل · المقترح: ' + escapeHtml(item.proposed) + ' د.ل</div><div style="font-size:12px; color:#94a3b8; margin-top:4px;">' +
          escapeHtml(item.source) + ' · تجاوز حد التغير المسموح</div></div><button class="btn btn-secondary" onclick="openRateModal(' +
          jsArg(item.code) + ', ' + jsArg(item.name) + ', ' + Number(item.proposed) + ')">مراجعة السعر</button></div>').join('');
        const container = document.getElementById('rejected-rates');
        if (container.dataset.snapshot !== content) {
          container.innerHTML = content || '<p style="color:#94a3b8;">لا توجد أسعار مرفوضة تحتاج مراجعة.</p>';
          container.dataset.snapshot = content;
        }
      }

      // 1. KPIs
      if (data.rates && data.rates.parallel) {
        const usd = data.rates.parallel.USD || data.rates.parallel.usd || 0;
        const usdEl = document.getElementById('kpi-usd');
        if (usdEl && Number(usd) > 0) usdEl.textContent = Number(usd).toFixed(2) + ' د.ل';
      }
      if (data.rates && data.rates.official) {
        const cblItem = data.rates.official.USD;
        const cbl = cblItem && typeof cblItem === 'object' ? (cblItem.buy || cblItem.rate || 0) : (cblItem || 0);
        const cblEl = document.getElementById('kpi-cbl');
        if (cblEl) cblEl.textContent = Number(cbl) > 0 ? Number(cbl).toFixed(2) : 'غير متاح';
      }
      if (typeof data.uptimeSeconds === 'number') {
        const h = Math.floor(data.uptimeSeconds / 3600);
        const m = Math.floor((data.uptimeSeconds % 3600) / 60);
        const s = data.uptimeSeconds % 60;
        const upEl = document.getElementById('kpi-uptime');
        if (upEl) {
          upEl.textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
        }
      }
      
      // Telegram / WhatsApp KPIs
      const tgConn = Boolean(data.accounts?.telegram?.connected || data.telegramConnected);
      const tgEl = document.getElementById('kpi-tg');
      if (tgEl) {
        tgEl.textContent = tgConn ? 'متصل' : 'غير متصل';
        tgEl.style.color = tgConn ? '#34d399' : '#fda4af';
      }

      const waStatus = data.accounts?.whatsapp?.status || data.whatsappStatus || 'disconnected';
      lastWaStatus = waStatus;
      const waBadgeText =
        waStatus === 'connected' ? 'متصل' :
        waStatus === 'scan_qr' ? 'امسح الرمز' :
        waStatus === 'connecting' ? 'جاري الاتصال...' :
        waStatus === 'error' ? 'خطأ في الاتصال' : 'غير متصل';

      const waEl = document.getElementById('kpi-wa');
      if (waEl) {
        waEl.textContent =
          waStatus === 'connected' ? 'متصل' :
          waStatus === 'scan_qr' ? 'امسح الرمز' :
          waStatus === 'connecting' ? 'جاري الاتصال' :
          waStatus === 'error' ? 'خطأ' : 'غير متصل';
        waEl.style.color = waStatus === 'connected' ? '#34d399' : waStatus === 'scan_qr' || waStatus === 'connecting' ? '#fbbf24' : '#fda4af';
      }

      // Accounts tab badges
      const accTgBadge = document.getElementById('acc-tg-badge');
      if (accTgBadge) {
        accTgBadge.textContent = tgConn ? 'متصل' : 'غير متصل';
        accTgBadge.style.color = tgConn ? '#34d399' : '#fda4af';
      }

      const accWaBadge = document.getElementById('acc-wa-badge');
      if (accWaBadge) {
        accWaBadge.textContent = waBadgeText;
        accWaBadge.style.color = waStatus === 'connected' ? '#34d399' : waStatus === 'scan_qr' || waStatus === 'connecting' ? '#fbbf24' : '#fda4af';
      }

      const tabBadgeAccounts = document.getElementById('tab-badge-accounts');
      if (tabBadgeAccounts) {
        if (!tgConn || waStatus !== 'connected') {
          tabBadgeAccounts.classList.remove('hidden');
        } else {
          tabBadgeAccounts.classList.add('hidden');
        }
      }

      if (data.memory && document.getElementById('kpi-date')) {
        const rss = Number(data.memory.rssMb || 0);
        const heap = Number(data.memory.heapUsedMb || 0);
        const pLabel = data.memory.pressure === 'critical' ? ' · ضغط حرج' : data.memory.pressure === 'elevated' ? ' · مرتفع' : '';
        document.getElementById('kpi-date').textContent = (rss > 0 ? 'الذاكرة: ' + rss + 'MB (Heap ' + heap + 'MB)' : 'نشط') + pLabel;
      }

      renderBackupAlert(data.backupAlert);
      const alertBanner = document.getElementById('system-alerts-banner');
      if (alertBanner) {
        const alerts = Array.isArray(data.alerts) ? data.alerts : [];
        const alertsHtml = alerts.length > 0
          ? alerts.map(a => '<div style="display:flex; align-items:flex-start; gap:6px;">' + uiIcon('alert', 14) + '<span><strong>' + escapeHtml(a.title || '') + ':</strong> ' + escapeHtml(a.detail || '') + '</span></div>').join('')
          : '';
        if (alertBanner.dataset.snapshot !== alertsHtml) {
          alertBanner.innerHTML = alertsHtml;
          alertBanner.dataset.snapshot = alertsHtml;
        }
        if (alerts.length > 0) {
          alertBanner.classList.remove('hidden');
        } else {
          alertBanner.classList.add('hidden');
        }
      }

      const tabBadgeBroadcast = document.getElementById('tab-badge-broadcast');
      if (tabBadgeBroadcast) {
        const qSize = Number(data.broadcastQueue?.queueSize || 0);
        tabBadgeBroadcast.textContent = String(qSize);
        if (qSize > 0) {
          tabBadgeBroadcast.classList.remove('hidden');
        } else {
          tabBadgeBroadcast.classList.add('hidden');
        }
      }

      const tabBadgeLogs = document.getElementById('tab-badge-logs');
      if (tabBadgeLogs) {
        const errCount = Number(data.logSummary?.bufferedErrors ?? (Array.isArray(data.recentLogs) ? data.recentLogs.filter(l => l.level === 'error').length : 0));
        tabBadgeLogs.textContent = String(errCount);
        if (errCount > 0) {
          tabBadgeLogs.classList.remove('hidden');
        } else {
          tabBadgeLogs.classList.add('hidden');
        }
      }

      // WhatsApp Full Details & QR Code display
      const waData = data.accounts?.whatsapp;
      const waQrContainer = document.getElementById('wa-qr-container');
      const waQrLoading = document.getElementById('wa-qr-loading');
      const waQrImg = document.getElementById('wa-qr-image');
      const waStatusText = document.getElementById('wa-status-text');
      const waPhoneText = document.getElementById('wa-phone-text');
      const waUserText = document.getElementById('wa-user-text');
      const waSessionText = document.getElementById('wa-session-text');
      const waConnectedAtText = document.getElementById('wa-connected-at-text');
      const waStatsText = document.getElementById('wa-stats-text');
      const waErrorBox = document.getElementById('wa-error-box');
      const waErrorText = document.getElementById('wa-error-text');

      if (waStatusText) {
        waStatusText.textContent =
          waStatus === 'connected' ? 'متصل وجاهز للاستقبال والإرسال' :
          waStatus === 'scan_qr' ? 'بانتظار مسح رمز QR من هاتفك' :
          waStatus === 'connecting' ? 'جاري الاتصال وتهيئة الجلسة...' :
          waStatus === 'error' ? 'تعذر الاتصال (راجع الخطأ أدناه)' : 'غير متصل';
      }
      if (waPhoneText) {
        waPhoneText.textContent = waData?.phoneNumber ? 'الرقم: ' + waData.phoneNumber : '';
      }
      if (waUserText) {
        waUserText.textContent = waData?.userName ? 'اسم الحساب: ' + waData.userName : '';
      }
      if (waSessionText) {
        waSessionText.innerHTML = 'الجلسة المحفوظة: <strong style="color:' + (waData?.hasSavedSession ? '#34d399' : '#94a3b8') + ';">' + (waData?.hasSavedSession ? 'محفوظة في السحابة' : 'لا توجد جلسة محفوظة') + '</strong>';
      }
      if (waConnectedAtText) {
        waConnectedAtText.textContent = waData?.connectedAt ? 'متصل منذ: ' + new Date(waData.connectedAt).toLocaleString('ar-LY') : '';
      }
      if (waStatsText && waData) {
        const lastMsgPart = waData.lastMessageTime ? ' | آخر رسالة: ' + new Date(waData.lastMessageTime).toLocaleTimeString('ar-LY') : '';
        waStatsText.textContent = 'رسائل عولجت منذ الإقلاع: ' + (waData.messagesReceivedCount || 0) + ' | قيم مستخرجة (قبل فحص القبول): ' + (waData.ratesExtractedCount || 0) + ' | محادثات أرسلت منذ الإقلاع: ' + (waData.activeChatsCount || 0) + lastMsgPart;
      }
      if (waErrorBox && waErrorText) {
        if (waData?.lastError) {
          waErrorText.textContent = waData.lastError;
          waErrorBox.classList.remove('hidden');
        } else {
          waErrorText.textContent = '';
          waErrorBox.classList.add('hidden');
        }
      }
      if (waQrLoading) {
        if (waStatus === 'connecting') {
          waQrLoading.classList.remove('hidden');
        } else {
          waQrLoading.classList.add('hidden');
        }
      }
      if (waQrContainer && waQrImg) {
        if (waData?.qrCodeUrl && waStatus === 'scan_qr') {
          waQrImg.src = waData.qrCodeUrl;
          waQrContainer.classList.remove('hidden');
        } else {
          waQrContainer.classList.add('hidden');
        }
      }
      if (waStatus === 'connecting' || waStatus === 'scan_qr') {
        scheduleFastWaPoll();
      } else {
        stopFastWaPoll();
      }

      if (data.toggles) {
        const toggleMap = { 'toggle-cbl': data.toggles.cblFetchEnabled, 'toggle-telegram': data.toggles.telegramFetchEnabled,
          'toggle-whatsapp': data.toggles.whatsappFetchEnabled, 'toggle-tg-auto': data.toggles.telegramAutoPost,
          'toggle-fb-auto': data.toggles.facebookAutoPost };
        for (const id in toggleMap) {
          const el = document.getElementById(id);
          if (el && document.activeElement !== el) el.checked = toggleMap[id] === true;
        }
      }

      // 2. Jobs List
      if (Array.isArray(data.activeJobs)) {
        const jContainer = document.getElementById('jobs-list-container');
        let jHtml = '';
        for (const job of data.activeJobs) {
          const badgeColor = job.isRunning ? '#38bdf8' : job.status === 'success' ? '#34d399' :
            (job.status === 'failed' || job.status === 'timed_out') ? '#fb7185' : '#94a3b8';
          const badge = job.isRunning ? 'قيد التشغيل' :
            job.status === 'success' ? 'ناجحة' :
            job.status === 'failed' ? 'فشلت' :
            job.status === 'timed_out' ? 'انتهت مهلتها' : 'بانتظار أول تشغيل';
          const lastSuccess = job.lastSuccessTime ? new Date(job.lastSuccessTime).toLocaleString('ar-LY') : '—';
          const runnable = typeof RUNNABLE_JOBS !== 'undefined' && RUNNABLE_JOBS[job.id];
          jHtml += '<div style="background:#162033; border:1px solid #334155; border-radius:10px; padding:10px 12px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
            '<div>' +
              '<div style="font-size:12px; font-weight:700; color:#f1f5f9; margin-bottom:2px;">' + escapeHtml(job.name) + '</div>' +
              '<div style="font-size:11px; color:#94a3b8; display:flex; gap:10px; flex-wrap:wrap;">' +
                '<span>الحالة: <strong style="color:' + badgeColor + ';">' + badge + '</strong></span>' +
                '<span>المدة: <span class="font-num">' + (job.lastRunDurationMs ? job.lastRunDurationMs + 'ms' : '--') + '</span></span>' +
                '<span>مرات التشغيل: <span class="font-num">#' + (job.runCount || 0) + '</span></span>' +
                '<span>آخر نجاح: ' + escapeHtml(lastSuccess) + '</span>' +
                (job.consecutiveFailures ? '<span style="color:#fb7185;">فشل متتالٍ: ' + job.consecutiveFailures + '</span>' : '') +
              '</div>' +
              (job.lastError ? '<div style="font-size:11px; color:#fda4af; margin-top:3px;">آخر خطأ: ' + escapeHtml(job.lastError) + '</div>' : '') +
            '</div>' +
            (runnable ? '<button class="btn btn-secondary btn-sm" onclick="triggerJobById(' + jsArg(job.id) + ', ' + jsArg(job.name) + ')">تشغيل</button>'
              : '<span style="font-size:11px; color:#64748b;">مجدولة فقط</span>') +
          '</div>';
        }
        if (!jHtml) jHtml = '<div style="color:#64748b; font-size:12px; padding:12px;">لا توجد مهام مسجلة بعد.</div>';
        if (jContainer && jContainer.dataset.snapshot !== jHtml) {
          jContainer.innerHTML = jHtml;
          jContainer.dataset.snapshot = jHtml;
        }
      }

      // 3. Live Logs
      if (Array.isArray(data.recentLogs)) renderLiveLogs(data.recentLogs);

      // Populate Broadcast Queue and Settings
      if (data.broadcastConfig) {
        const reelsToggle = document.getElementById('setting-facebook-reels');
        if (reelsToggle && !reelsToggle.dataset.dirty) reelsToggle.checked = data.broadcastConfig.facebookReelsEnabled === true;
        if (data.broadcastConfig.facebookReel) renderFacebookReelStatus(data.broadcastConfig.facebookReel);
        (data.broadcastConfig.facebookPostTimes || ['14:00', '18:00', '22:00']).forEach((time, i) => {
          const input = document.getElementById('setting-facebook-time-' + i);
          if (input && document.activeElement !== input && !input.dataset.dirty) input.value = time;
        });
        const intervalEl = document.getElementById('setting-broadcast-interval');
        const threshEl = document.getElementById('setting-price-threshold');
        const aggEl = document.getElementById('setting-agg-window');
        const capEl = document.getElementById('setting-hourly-cap');
        const checkEl = document.getElementById('setting-smart-consolidated');
        const quietEnabledEl = document.getElementById('setting-quiet-hours-enabled');
        const quietStartEl = document.getElementById('setting-quiet-hours-start');
        const quietEndEl = document.getElementById('setting-quiet-hours-end');

        const setIfClean = (el, value) => {
          if (el && document.activeElement !== el && !el.dataset.dirty) el.value = value;
        };
        const checkIfClean = (el, value) => {
          if (el && document.activeElement !== el && !el.dataset.dirty) el.checked = value;
        };
        setIfClean(intervalEl, data.broadcastConfig.minBroadcastIntervalMinutes || 20);
        setIfClean(threshEl, data.broadcastConfig.minPriceChangeThreshold || 0.015);
        setIfClean(aggEl, data.broadcastConfig.aggregationWindowSeconds || 45);
        setIfClean(capEl, data.broadcastConfig.hourlyPostLimit || 4);
        checkIfClean(checkEl, Boolean(data.broadcastConfig.smartConsolidatedPost !== false));
        checkIfClean(quietEnabledEl, Boolean(data.broadcastConfig.quietHoursEnabled));
        if (data.broadcastConfig.quietHoursStart) setIfClean(quietStartEl, data.broadcastConfig.quietHoursStart);
        if (data.broadcastConfig.quietHoursEnd) setIfClean(quietEndEl, data.broadcastConfig.quietHoursEnd);
      }

      if (data.broadcastQueue) {
        const schedule = data.broadcastQueue.facebookSchedule;
        const status = document.getElementById('facebook-schedule-status');
        if (schedule && status) {
          const labels = { sending: 'غير مؤكد بعد بدء الإرسال؛ راجع الصفحة', posted: 'نُشرت', skipped: 'لا تغير في الأسعار', uncertain: 'تحتاج مراجعة الصفحة قبل إعادة النشر' };
          status.textContent = (schedule.enabled ? 'نشر فيسبوك مفعّل' : 'نشر فيسبوك متوقف') +
            (schedule.date ? ' · ' + schedule.date : '') + ' · ' + (schedule.times || []).join(' / ') +
            Object.entries(schedule.slots || {}).map(([time, state]) => ' · ' + time + ': ' + (labels[state] || state)).join('') +
            (schedule.lastError ? ' · ' + schedule.lastError : '');
        }
        renderQueueUI(data.broadcastQueue);
      }
    }
`;
