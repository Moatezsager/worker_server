import type { GoogleGenAI } from "@google/genai";
import { createHash } from 'crypto';
import { appConfig } from '../config';
import { isNonPriceAnnouncement } from '../utils/helpers';

// The Gemini SDK (~260KB bundled plus its auth library) loads only on the
// first real AI extraction, mirroring the GramJS/Baileys lazy pattern, so
// idle boot does not pay for a module used only when regex extraction fails.
type GenAiModule = typeof import("@google/genai");
let genAiModule: GenAiModule | null = null;
let genAiPromise: Promise<GenAiModule> | null = null;
async function loadGenAi(): Promise<GenAiModule> {
  if (genAiModule) return genAiModule;
  if (!genAiPromise) {
    genAiPromise = (async () => {
      try {
        if (typeof require === 'function') return require("@google/genai") as GenAiModule;
      } catch { /* fall through to native import() */ }
      const nativeImport = new Function('specifier', 'return import(specifier);') as (specifier: string) => Promise<GenAiModule>;
      return nativeImport("@google/genai");
    })().then(mod => { genAiModule = mod; return mod; })
      .catch(err => { genAiPromise = null; throw err; });
  }
  return genAiPromise;
}

const aiProcessedTexts = new Map<string, { code: string; value: number }[]>();
let aiQuotaExceededUntil = 0;
// One reused client per API key instead of constructing a new SDK client on
// every message; recreated only if the configured key changes.
let cachedAiClient: GoogleGenAI | null = null;
let cachedAiApiKey = '';
function getAiClient(apiKey: string, GoogleGenAIClass: GenAiModule['GoogleGenAI']): GoogleGenAI {
  if (!cachedAiClient || cachedAiApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAIClass({ apiKey, httpOptions: { timeout: 20000 } });
    cachedAiApiKey = apiKey;
  }
  return cachedAiClient;
}

export function isAiQuotaExceeded(): boolean {
  return Date.now() < aiQuotaExceededUntil;
}

export async function extractRatesWithAI(text: string, channel: string): Promise<{ code: string, value: number, date?: string }[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return [];

  // Ignore non-price execution status and banking cards tracking reports
  if (isNonPriceAnnouncement(text)) {
    console.log(`[Scraper-AI] ⏭ Skipping non-price message (execution status / cards system announcement) from ${channel}`);
    return [];
  }

  // If in quota cooldown, skip calling AI to avoid 429 errors
  if (Date.now() < aiQuotaExceededUntil) {
    return [];
  }
  
  const currencyTerms = appConfig.terms.filter(t => !t.id.startsWith("GOLD_") && t.id !== "GOLD" && t.id !== "OFFICIAL_USD");
  // Compact rules fingerprint: AI acceptance depends only on the allowed
  // codes and their min/max bounds (regexes never reach the prompt), so the
  // cache key hashes that short list instead of every full rule each call.
  const termsFingerprint = currencyTerms.map(t => `${t.id}:${t.min}:${t.max}`).join('|');
  const cacheKey = createHash('sha256').update(channel).update('\0').update(text).update('\0').update(termsFingerprint).digest('hex');
  const cached = aiProcessedTexts.get(cacheKey);
  if (cached) return cached.map(item => ({ ...item }));

  const termIds = currencyTerms.map(t => t.id).join(", ");
  
  const prompt = `أنت خبير مالي في ليبيا. استخرج أسعار العملات الأجنبية فقط من النص التالي، والذي تم نشره في قناة "${channel}".
تنبيه هام: لا تقم باستخراج أي أسعار للذهب أو المعادن (مثل كسر 18، كسر 21، مسبوك، ليرة، عيار)، حيث تتم إدارة الذهب يدوياً فقط.
تنبيه هام: لا تقم باستخراج أي أسعار رسمية أو للدولار الرسمي (OFFICIAL_USD) أو أسعار مصرف ليبيا المركزي، حيث يتم جلب الأسعار الرسمية حصراً ومباشرة من موقع مصرف ليبيا المركزي الرسمي.
النص:
${text}

المطلوب:
إرجاع مصفوفة JSON تحتوي على كائنات بصيغة:
[
  { "code": "USD", "value": 9.10 }
]

تعليمات هامة جداً (يجب اتباعها بالحرف):
1. السعر المطلوب هو دائماً: (كم يساوي 1 من العملة الأجنبية بالدينار الليبي).
2. **قواعد خاصة بقناة libya_dollar للجنيه المصري (EGP) والدينار التونسي (TND)**:
   - في بعض القنوات تُكتب الصيغة هكذا: "دينار.ليبي = 0.33 دينار.تونسي" أو "دينار.ليبي = 5.40 جنيه.مصري".
   - هذا يعني أن الدينار الليبي الواحد يشتري 0.33 تونسي، ويشتري 5.40 مصري.
   - لحساب سعر (1 دينار تونسي كم يساوي ليبي)، يجب عليك قسمة 1 على 0.33 (1 ÷ 0.33 = 3.03). هذا هو الرقم الذي يجب إرجاعه لـ TND. إياك أن تُرجع 0.33 أو 5.40 للتونسي!
   - لحساب سعر (1 جنيه مصري كم يساوي ليبي)، يجب عليك قسمة 1 على الرقم المعطى للمصري (مثال: 1 ÷ 5.40 = 0.185). هذا هو الرقم الذي يجب إرجاعه لـ EGP.
   - الخلاصة: إذا كان الرقم المكتوب أمام التونسي أو المصري يمثل كم يشتري الدينار الليبي الواحد من هذه العملة، فيجب عليك قسمة الرقم 1 على هذا الرقم لاستخراج السعر الصحيح بالدينار الليبي.
   - مستحيل أن يكون التونسي بـ 5.45 أو المصري بـ 0.33! التونسي دائماً في نطاق 2.8 إلى 3.5، والمصري دائماً في نطاق 0.15 إلى 0.25.
3. **تجاهل الذهب والمعادن**: لا تقم باستخراج أي أسعار للذهب (لا GOLD_ ولا كسر ولا مسبوك ولا ليرات).
4. **تجاهل الأسعار الرسمية**: لا تقم باستخراج أي أسعار رسمية للدولار أو مصرف ليبيا المركزي (تجاهل كلي لأي كود OFFICIAL_USD).
5. رموز العملات المسموحة فقط هي: ${termIds}.
6. لا تقم أبداً بإضافة عملات أو معادن غير موجودة في القائمة.
7. **التفريق الصارم بين الدولار كاش والدولار صكوك**:
   - "دولار" أو "كاش" أو "الدولار" = استخدم كود USD (سعر الكاش).
   - "صكوك" أو "شيكات" أو "بصك" أو "صكوك تجاري / جمهورية / أمان" = استخدم كود USD_CHECKS (سعر الصكوك).
   - في السوق الليبي، سعر الصكوك دائماً يختلف عن سعر الكاش (أعلى من الكاش). لا تخلط بينهما أبداً ولا تجعل أحدهما يحل محل الآخر.
8. **تجاهل تام لرسائل وصولات التنفيذ وشحن البطاقات والمخصصات**:
   - إذا كان النص يتحدث عن وصل التنفيذ أو حجز العملة أو شحن البطاقات أو تواريخ تنفيذ المصارف (مثل: "الجمهورية 9/9 تم التنفيذ" أو "التجاري 19/8" أو "الأندلس 6/9" أو "البطاقات وحساب العملة")، فهذه تواريخ وأرقام أيام وأشهر لمعاملات مصرفية وليست أسعار صرف إطلاقاً!
   - في هذه الحالة يجب عليك إرجاع مصفوفة فارغة [] فوراً دون استخراج أي عملة.`;

  try {
    const { GoogleGenAI: GoogleGenAIClass, Type } = await loadGenAi();
    const ai = getAiClient(apiKey, GoogleGenAIClass);
    const response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents: prompt,
      config: {
        // Hard 20s cap so a hung Gemini call cannot stall message handling.
        abortSignal: AbortSignal.timeout(20000),
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              code: { type: Type.STRING },
              value: { type: Type.NUMBER }
            },
            required: ["code", "value"]
          }
        }
      }
    });

    if (response.text) {
      const parsed = JSON.parse(response.text);
      if (Array.isArray(parsed)) {
        console.log(`[Scraper-AI] AI extracted rates from ${channel}: `, JSON.stringify(parsed));
        const results = parsed.filter(item => {
          if (!item || typeof item.code !== 'string') return false;
          if (item.code === "GOLD" || item.code.startsWith("GOLD_") || item.code === "OFFICIAL_USD") return false;
          const term = appConfig.terms.find(t => t.id === item.code);
          return term && Number.isFinite(item.value) && item.value >= term.min && item.value <= term.max;
        });
        aiProcessedTexts.set(cacheKey, results);
        if (aiProcessedTexts.size > 1000) aiProcessedTexts.delete(aiProcessedTexts.keys().next().value!);
        return results.map(item => ({ ...item }));
      }
    }
  } catch (e: any) {
    const errStr = e?.message || String(e);
    if (errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED") || errStr.includes("quota") || errStr.includes("Quota exceeded")) {
      // Pause AI scraper for 5 minutes when quota is reached
      aiQuotaExceededUntil = Date.now() + 5 * 60 * 1000;
      console.warn(`[Scraper-AI] Gemini API quota reached for ${channel}. Pausing AI scraper requests for 5 minutes (standard regex parser continues unaffected).`);
    } else {
      console.warn(`[Scraper-AI] Notice calling AI for ${channel}:`, errStr.substring(0, 150));
    }
  }
  return [];
}
