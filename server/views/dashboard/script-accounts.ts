// Dashboard client script: telegram auth, accounts, ingested messages.
// Extracted verbatim; concatenated in order by dashboard.html.ts.
export const SCRIPT_ACCOUNTS = `    // Interactive Telegram Authentication
    async function sendTelegramCode() {
      const phone = document.getElementById('tg-phone-input')?.value.trim();
      const apiId = document.getElementById('tg-api-id')?.value.trim();
      const apiHash = document.getElementById('tg-api-hash')?.value.trim();

      if (!phone) {
        showToast('يرجى إدخال رقم الهاتف مع رمز الدولة (مثال: +21891XXXXXXX)', true);
        return;
      }

      const btn = document.getElementById('btn-send-code');
      if (btn) btn.disabled = true;
      showToast('جاري إرسال كود التحقق من سيرفرات تيليجرام...');

      try {
        const res = await fetch('/api/dashboard/accounts/telegram/send-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phoneNumber: phone, apiId, apiHash })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          document.getElementById('tg-login-step-2')?.classList.remove('hidden');
          document.getElementById('tg-otp-input')?.focus();
        } else {
          showToast('فشل إرسال الكود: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    async function verifyTelegramCode() {
      const code = document.getElementById('tg-otp-input')?.value.trim();
      if (!code) {
        showToast('أدخل كود التحقق أولاً', true);
        return;
      }

      const btn = document.getElementById('btn-verify-code');
      if (btn) btn.disabled = true;
      showToast('جاري التحقق من الكود وتوليد الجلسة...');

      try {
        const res = await fetch('/api/dashboard/accounts/telegram/verify-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phoneCode: code })
        });
        const data = await res.json();
        if (data.success) {
          if (data.requires2FA) {
            showToast(data.message, false);
            document.getElementById('tg-login-step-3')?.classList.remove('hidden');
            document.getElementById('tg-2fa-input')?.focus();
          } else {
            showToast(data.message);
            document.getElementById('tg-login-step-2')?.classList.add('hidden');
            document.getElementById('tg-login-step-3')?.classList.add('hidden');
            fetchDashboardData();
          }
        } else {
          showToast('فشل التحقق: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    async function verifyTelegram2FA() {
      const password = document.getElementById('tg-2fa-input')?.value.trim();
      if (!password) {
        showToast('يرجى إدخال كلمة المرور الثنائية (2FA)', true);
        return;
      }

      const btn = document.getElementById('btn-verify-2fa');
      if (btn) btn.disabled = true;
      showToast('جاري التحقق من كلمة المرور الثنائية وحفظ الجلسة...');

      try {
        const res = await fetch('/api/dashboard/accounts/telegram/verify-2fa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          document.getElementById('tg-login-step-2')?.classList.add('hidden');
          document.getElementById('tg-login-step-3')?.classList.add('hidden');
          fetchDashboardData();
        } else {
          showToast('خطأ: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    // Accounts operations
    async function saveTelegramSettings() {
      const channel = document.getElementById('tg-post-channel-input')?.value.trim();
      const session = document.getElementById('tg-session-input')?.value.trim();

      showToast('جاري حفظ إعدادات تيليجرام والاتصال...');
      try {
        const res = await fetch('/api/dashboard/accounts/telegram/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postChannel: channel, sessionString: session || undefined })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          fetchDashboardData();
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function reconnectTelegram() {
      showToast('جاري إعادة الاتصال بتيليجرام...');
      try {
        const res = await fetch('/api/dashboard/accounts/telegram/reconnect', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          fetchDashboardData();
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function disconnectTelegram() {
      if (!confirm('هل تريد بالتأكيد قطع اتصال تيليجرام؟')) return;
      try {
        const res = await fetch('/api/dashboard/accounts/telegram/disconnect', { method: 'POST' });
        const data = await res.json();
        showToast(data.success ? data.message : ('فشل: ' + (data.error || data.message || 'تعذر قطع الاتصال')), !data.success);
        fetchDashboardData();
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    let waFastPollTimer = null;
    function scheduleFastWaPoll() {
      if (waFastPollTimer) return;
      waFastPollTimer = setInterval(() => {
        fetchDashboardData();
      }, 1500);
    }
    function stopFastWaPoll() {
      if (waFastPollTimer) {
        clearInterval(waFastPollTimer);
        waFastPollTimer = null;
      }
    }

    async function initWhatsApp(forceNew = false) {
      showToast(forceNew ? 'جاري حذف الجلسة القديمة وتوليد باركود جديد...' : 'جاري تشغيل واتساب وتوليد رمز QR...');
      try {
        const res = await fetch('/api/dashboard/accounts/whatsapp/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ forceNew: Boolean(forceNew) })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم إطلاق عميل واتساب. بانتظار مسح الرمز...');
          scheduleFastWaPoll();
          fetchDashboardData();
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function resetAndReconnectWhatsApp() {
      if (!confirm('هل تريد قطع وحذف جلسة واتساب القديمة وإعادة الاتصال بباركود جديد؟ (سيتم الاحتفاظ بجميع القنوات والمصادر المحفوظة)')) return;
      showToast('جاري حذف الجلسة القديمة وتجهيز باركود جديد...');
      try {
        const res = await fetch('/api/dashboard/accounts/whatsapp/reset-reconnect', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم حذف الجلسة القديمة. بانتظار ظهور الباركود الجديد...');
          scheduleFastWaPoll();
          fetchDashboardData();
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function disconnectWhatsApp() {
      if (!confirm('هل تريد تسجيل الخروج وحذف جلسة واتساب نهائياً؟')) return;
      stopFastWaPoll();
      try {
        const res = await fetch('/api/dashboard/accounts/whatsapp/disconnect', { method: 'POST' });
        const data = await res.json();
        showToast(data.success ? data.message : ('فشل: ' + (data.error || data.message || 'تعذر تسجيل الخروج')), !data.success);
        fetchDashboardData();
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function saveFacebookSettings() {
      const pageId = document.getElementById('fb-page-id-input')?.value.trim();
      const accessToken = document.getElementById('fb-token-input')?.value.trim();

      showToast('جاري حفظ إعدادات فيسبوك...');
      try {
        const res = await fetch('/api/dashboard/accounts/facebook/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pageId, accessToken: accessToken || undefined })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          fetchDashboardData();
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function testFacebookPost() {
      showToast('جاري إرسال منشور تجريبي إلى صفحة فيسبوك...');
      try {
        const res = await fetch('/api/dashboard/accounts/facebook/test', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast('تم نشر المنشور التجريبي على فيسبوك بنجاح!');
        } else {
          showToast('فشل: ' + (data.error || 'خطأ'), true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function updateToggles() {
      const cbl = document.getElementById('toggle-cbl')?.checked;
      const tg = document.getElementById('toggle-telegram')?.checked;
      const wa = document.getElementById('toggle-whatsapp')?.checked;
      const tgPost = document.getElementById('toggle-tg-auto')?.checked;
      const fbPost = document.getElementById('toggle-fb-auto')?.checked;

      try {
        const res = await fetch('/api/dashboard/toggles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cblFetchEnabled: cbl,
            telegramFetchEnabled: tg,
            whatsappFetchEnabled: wa,
            telegramAutoPost: tgPost,
            facebookAutoPost: fbPost
          })
        });
        const data = await res.json();
        if (data.success) {
          showToast('تم حفظ إعدادات التشغيل التلقائي');
        } else {
          showToast('فشل حفظ الإعدادات: ' + (data.error || 'أعد المحاولة'), true);
          fetchDashboardData();
        }
      } catch (err) {
        showToast('خطأ بالاتصال أثناء حفظ الإعدادات', true);
        fetchDashboardData();
      }
    }

    // Ingested messages fetch
    async function fetchIngestedMessages(isManual = false) {
      try {
        const res = await fetch('/api/dashboard/ingested-messages');
        const data = await res.json();
        if (data.success && Array.isArray(data.messages)) {
          const container = document.getElementById('ingested-feed-container');
          if (!container) return;

          let html = '';
          for (const msg of data.messages) {
            const dateObj = new Date(msg.timestamp);
            const dateStr = dateObj.toLocaleDateString('ar-LY', { month: 'numeric', day: 'numeric' });
            const timeStr = dateObj.toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' });
            const time = dateStr + ' ' + timeStr;
            const isExtracted = msg.status === 'extracted';
            const badge = isExtracted
              ? '<span class="status-badge" style="color:#34d399; background:rgba(16,185,129,0.14); border-color:rgba(16,185,129,0.3);" title="قيم وجدها الاستخراج؛ قد تُرفض لاحقاً عند فحص القدم أو القفزة">' + uiIcon('check', 12) + ' قيم مستخرجة</span>'
              : '<span class="status-badge" style="color:#fda4af; background:rgba(244,63,94,0.14); border-color:rgba(244,63,94,0.3);">' + uiIcon('alert', 12) + ' تم التجاهل</span>';

            let ratesHtml = '';
            if (isExtracted && msg.extractedRates && msg.extractedRates.length > 0) {
              ratesHtml = '<div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:6px;">' + 
                msg.extractedRates.map(r => '<span class="extracted-pill font-num">' + escapeHtml(r.code) + ': ' + Number(r.value).toFixed(2) + '</span>').join('') +
                '</div>';
            } else if (msg.ignoreReason) {
              ratesHtml = '<div style="margin-top:4px; font-size:11px; color:#fda4af;">سبب التجاهل: ' + escapeHtml(msg.ignoreReason) + '</div>';
            }

            html += '<div class="feed-item">' +
              '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; gap:8px; flex-wrap:wrap;">' +
                '<span style="font-weight:700; color:#38bdf8; font-size:12px;">' + escapeHtml(msg.source) + '</span>' +
                '<div style="display:flex; align-items:center; gap:8px;">' +
                  badge +
                  '<span style="color:#64748b; font-size:11px;" class="font-num">' + time + '</span>' +
                '</div>' +
              '</div>' +
              '<div style="font-size:12px; color:#cbd5e1; background:#070b14; border:1px solid #1e293b; padding:8px 10px; border-radius:6px; white-space:pre-wrap; word-break:break-word;">' + escapeHtml(msg.rawText) + '</div>' +
              ratesHtml +
            '</div>';
          }
          const finalHtml = html || '<div style="color:#64748b; font-size:12px; padding:12px;">لا توجد رسائل ملتقطة حالياً</div>';
          if (container.dataset.snapshot !== finalHtml) {
            container.innerHTML = finalHtml;
            container.dataset.snapshot = finalHtml;
          }
          if (isManual) showToast('تم تحديث الرسائل الملتقطة');
        }
      } catch (err) {}
    }

    async function triggerJob(jobAction, label) {
      showToast('بدء: ' + label + '...');
      try {
        const res = await fetch('/api/dashboard/trigger', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: jobAction })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || ('اكتمل: ' + label));
          fetchDashboardData();
          fetchIngestedMessages();
        } else {
          showToast(data.message || data.error || ('فشل: ' + label), true);
          fetchDashboardData();
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    // Exact action per job; no fallback (an unknown job must never trigger
    // a generic refresh or, worse, a real broadcast) and no run button for
    // scheduled-only jobs such as the weekly harvest.
    const RUNNABLE_JOBS = {
      'official_rates_scraper': 'cbl',
      'official_rates_broadcast': 'broadcast_official',
      'parallel_rates_scraper': 'telegram',
      'database_cleanup': 'maintenance',
      'periodic_supabase_sync': 'refresh',
      'memory_cleanup_watchdog': 'gc',
      'social_tokens_validity': 'telegram_reconnect',
      'ai_rates_extraction': 'ai',
      'memory_watchdog': 'memory_watchdog',
      'user_logs_cleanup': 'user_logs_cleanup',
      'health_monitor': 'health_monitor',
      'connection_monitor': 'connection_monitor',
      'rates_auto_refresh': 'rates_auto_refresh',
      'local_db_cleanup': 'maintenance',
      'telegram_morning_open': 'telegram'
    };
    function triggerJobById(jobId, jobName) {
      const action = RUNNABLE_JOBS[jobId];
      if (!action) { showToast('هذه المهمة مجدولة فقط ولا تُشغَّل يدوياً من هنا', true); return; }
      triggerJob(action, jobName);
    }

    function openRateModal(code, name, rate) {
      const modal = document.getElementById('rate-modal');
      const input = document.getElementById('modal-input');
      const codeInput = document.getElementById('modal-code');
      const title = document.getElementById('modal-title');
      if (codeInput) codeInput.value = code;
      if (title) title.textContent = name + ' (' + code + ')';
      if (input) input.value = rate;
      if (modal) modal.classList.remove('hidden');
    }

    function closeRateModal() {
      const modal = document.getElementById('rate-modal');
      if (modal) modal.classList.add('hidden');
    }

    async function saveRateModal() {
      const code = document.getElementById('modal-code')?.value;
      const rate = parseFloat(document.getElementById('modal-input')?.value || '0');

      if (!code || isNaN(rate) || rate <= 0) {
        showToast('يرجى كتابة سعر صحيح وموجب', true);
        return;
      }

      if (!confirmSuspiciousManualPrices({ [code]: rate })) return;
      showToast('جاري حفظ السعر ومزامنته...');
      try {
        const sendRate = async confirmSuspicious => {
          const res = await fetch('/api/dashboard/update-rate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, rate, confirmSuspicious })
          });
          return res.json();
        };
        let data = await sendRate(suspiciousManualPrices({ [code]: rate }).length > 0);
        if (data.requiresConfirmation && confirm(data.error + '\\nاضغط موافق للحفظ رغم التنبيه.')) {
          data = await sendRate(true);
        }
        if (data.success) {
          showToast('تم حفظ السعر وتحديثه بنجاح');
          closeRateModal();
          fetchDashboardData();
        } else {
          showToast('فشل الحفظ: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }
`;
