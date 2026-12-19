import crypto from 'crypto';
import { AppConfig } from './types';
import { TelegramManager } from '../telegramClient';
import { db, supabase, supabaseKey } from './db';
import { encodeConfigSecrets, decodeConfigSecrets } from './services/secret-store';
import { getFacebookPostTimes, normalizeQuietHours } from './utils/helpers';

export let appConfig: AppConfig = {
  channels: ["dollarr_ly", "musheermarket", "lydollar", "suqalmushir"],
  telegramPostChannel: "lydollar",
  telegramAutoPost: false,
  facebookReelsEnabled: true,
  facebookPostTimes: ['14:00', '18:00', '22:00'],
  telegramTemplateStyle: "classic",
  enableHttpScraper: true,
  enableUserTracking: true,
  minBroadcastIntervalMinutes: 20,
  minPriceChangeThreshold: 0.015,
  aggregationWindowSeconds: 45,
  smartConsolidatedPost: true,
  hourlyPostLimit: 4,
  quietHoursEnabled: false,
  quietHoursStart: "23:00",
  quietHoursEnd: "09:30",
  apiConfig: {
    enabled: true,
    rateLimitWindowMs: 60000,
    rateLimitMaxRequests: 20,
    banDurationMinutes: 5,
  },
  terms: [
    { id: "USD", name: "دولار أمريكي", regex: "(?:USD|usd|الدولار|دولار|الخضراء|خضراء|كاش|💵|🇺🇸)(?![^\\d\\n]*?(?:صك|شيك|بصك|حوال|دبي|تركي|صين|فضة))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "us" },
    { id: "EUR", name: "يورو", regex: "(?:EUR|eur|يورو|اليورو|💶|🇪🇺)(?![^\\d\\n]*?(?:صك|شيك|بصك|حوال|دبي|تركي|صين))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "eu" },
    { id: "GBP", name: "جنيه إسترليني", regex: "(?:GBP|gbp|باوند|استرليني|الباوند|💷|🇬🇧)(?![^\\d\\n]*?(?:صك|شيك|بصك|حوال))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "gb" },
    { id: "TND", name: "دينار تونسي", regex: "(?:TND|tnd|تونسي|تونس(?![ا-ي])|🇹🇳)[^\\d\\n]{0,35}?(?:100|1)?\\s*(?:=|ب|\\-)?\\s*(?<!\\d)((?!(?:100|1)\\s*(?:=|ب|دينار|ليبي|\\-))\\d{1,3}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,30}(?<!\\d)((?!(?:100|1)\\s*(?:=|ب|دينار|ليبي|\\-))\\d{1,3}(?:[\\.,]\\d{1,4})?))?", min: 2.5, max: 3.8, isInverse: false, flag: "tn" },
    { id: "EGP", name: "جنيه مصري", regex: "(?:EGP|egp|مصري|مصر(?![ا-ي])|🇪🇬)[^\\d\\n]{0,35}?(?:100|1)?\\s*(?:=|ب|\\-)?\\s*(?<!\\d)((?!(?:100|1)\\s*(?:=|ب|دينار|ليبي|\\-))\\d{1,3}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,30}(?<!\\d)((?!(?:100|1)\\s*(?:=|ب|دينار|ليبي|\\-))\\d{1,3}(?:[\\.,]\\d{1,4})?))?", min: 0.13, max: 0.28, isInverse: false, flag: "eg" },
    { id: "TRY", name: "ليرة تركية", regex: "(?:TRY|try|ليرة\\s*تركي[اة]|الليرة\\s*التركي[اة]|(?<!حوال[اة]\\s*)(?<!حوالات\\s*)(?<!دولار\\s*)(?<!يورو\\s*)100\\s*ليرة|(?<!حوال[اة]\\s*)(?<!حوالات\\s*)(?<!دولار\\s*)(?<!يورو\\s*)ليرة(?!\\s*ذهب)(?!\\s*مسبوك)(?![^\\d\\n]*?(?:حوال[اة]|حوالات|دولار|يورو|ذهب|فضة)))[^0-9\\n]{0,35}?(?:100|1)?\\s*(?:=|ب|\\-)?\\s*(?<!\\d)((?!(?:100|1)\\s*(?:=|ب|دينار|ليبي|\\-))\\d{1,3}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,30}(?<!\\d)((?!(?:100|1)\\s*(?:=|ب|دينار|ليبي|\\-))\\d{1,3}(?:[\\.,]\\d{1,4})?))?", min: 0.01, max: 5.0, isInverse: false, flag: "tr" },
    { id: "JOD", name: "دينار أردني", regex: "(?:JOD|jod|أردني|🇯🇴)[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 30.0, isInverse: false, flag: "jo" },
    { id: "BHD", name: "دينار بحريني", regex: "(?:BHD|bhd|بحريني|🇧🇭)[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 10.0, max: 50.0, isInverse: false, flag: "bh" },
    { id: "KWD", name: "دينار كويتي", regex: "(?:KWD|kwd|كويتي|🇰🇼)[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 10.0, max: 60.0, isInverse: false, flag: "kw" },
    { id: "AED", name: "درهم إماراتي", regex: "(?:AED|aed|درهم\\s*إماراتي|درهم\\s*اماراتي|الدرهم\\s*الإماراتي|الدرهم\\s*الاماراتي|(?<!\\S)درهم(?![^\\d\\n]*?(?:حوال[اة]|دبي))|🇦🇪(?![^\\d\\n]*?(?:حوال[اة]|دبي)))[^0-9\\n]{0,35}(\\d{0,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{0,2}(?:[\\.,]\\d{1,4})?))?", min: 0.5, max: 10.0, isInverse: false, flag: "ae" },
    { id: "SAR", name: "ريال سعودي", regex: "(?:SAR|sar|سعودي|ريال|🇸🇦)[^0-9\\n]{0,35}(\\d{0,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{0,2}(?:[\\.,]\\d{1,4})?))?", min: 0.5, max: 10.0, isInverse: false, flag: "sa" },
    { id: "QAR", name: "ريال قطري", regex: "(?:QAR|qar|قطري|🇶🇦)[^0-9\\n]{0,35}(\\d{0,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{0,2}(?:[\\.,]\\d{1,4})?))?", min: 0.5, max: 10.0, isInverse: false, flag: "qa" },
    { id: "USD_CHECKS", name: "دولار أمريكي (صكوك)", regex: "(?:(?:صكوك|شيكات|شيك|بصك|صك|🏦)(?![^\\d\\n]*?(?:ال)?(?:جمهورية|تجاري|تجارة|أمان|امان|وحدة))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?)|(?:(\\d{1,2}(?:[\\.,]\\d{1,4})?)[^0-9\\n]{0,25}(?:صكوك|شيكات|شيك|بصك|صك)(?![^\\d\\n]*?(?:ال)?(?:جمهورية|تجاري|تجارة|أمان|امان|وحدة)))", min: 5.0, max: 25.0, isInverse: false, flag: "us" },
    { id: "USD_JBANK", name: "صكوك الجمهورية", regex: "(?:jbank|(?:صكوك\\s+|بصك\\s+)?(?:ال)?جمهورية)[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "us" },
    { id: "USD_BCD", name: "صكوك التجارة", regex: "(?:bcd|(?:صكوك\\s+|بصك\\s+)?(?:التجارة والتنمية|(?:ال)?تجارة))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "us" },
    { id: "USD_NCB", name: "صكوك التجاري", regex: "(?:NCB|التجاري الوطني|(?:صكوك\\s+|بصك\\s+)?(?:ال)?تجاري)[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "us" },
    { id: "USD_AB", name: "صكوك الأمان", regex: "(?:AB|(?:صكوك\\s+|بصك\\s+)?(?:الأمان|الامان|أمان|امان))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "us" },
    { id: "USD_WB", name: "صكوك الوحدة", regex: "(?:WB|(?:صكوك\\s+|بصك\\s+)?(?:ال)?وحدة)[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "us" },
    { id: "USD_AE", name: "حوالات دبي", regex: "(?:USD_AE|usd_ae|(?:دولار\\s*(?:حوال[اة]|حوالات)?\\s*(?:دبي|الإمارات|الامارات)|حوال[اة]\\s*(?:دبي|الإمارات|الامارات)|حوالات\\s*(?:دبي|الإمارات|الامارات)))(?![^\\d\\n]*?(?:درهم|يورو|ذهب|فضة))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "ae" },
    { id: "USD_TR", name: "حوالات تركيا", regex: "(?:USD_TR|usd_tr|(?:دولار\\s*(?:حوال[اة]|حوالات)?\\s*تركي[اة]|حوال[اة]\\s*تركي[اة]|حوالات\\s*تركي[اة]|حوال[اة]\\s*اسطنبول|حوالات\\s*اسطنبول|حوالة\\s*تركي|حوالات\\s*تركي|دولار\\s*تركي[اة]))(?![^\\d\\n]*?(?:يورو|ليرة|فضة))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "tr" },
    { id: "USD_CN", name: "حوالات الصين", regex: "(?:USD_CN|usd_cn|(?:دولار\\s*(?:حوال[اة]|حوالات)?\\s*(?:الصين|صينية|صين)|حوال[اة]\\s*(?:الصين|صينية|صين)|حوالات\\s*(?:الصين|صينية|صين)))(?![^\\d\\n]*?(?:يوان|ذهب|فضة))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 5.0, max: 25.0, isInverse: false, flag: "cn" },
    { id: "CNY", name: "يوان صيني", regex: "(?:CNY|cny|يوان\\s*صيني|اليوان\\s*الصيني|(?<!\\S)يوان(?![^\\d\\n]*?(?:حوال[اة]|دولار))|🇨🇳(?![^\\d\\n]*?(?:حوال[اة]|دولار)))[^0-9\\n]{0,35}(\\d{1,2}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^0-9\\n]{0,15}(\\d{1,2}(?:[\\.,]\\d{1,4})?))?", min: 0.5, max: 5.0, isInverse: false, flag: "cn" },
    { id: "GOLD_EXT_18", name: "ذهب خارجي 18", regex: "(?:ذهب\\s*خارجي\\s*18|خارجي\\s*18|عيار\\s*18\\s*خارجي|18\\s*خارجي)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 10000, isInverse: false, flag: "gold" },
    { id: "GOLD_EXT_21", name: "ذهب خارجي 21", regex: "(?:ذهب\\s*خارجي\\s*21|خارجي\\s*21|عيار\\s*21\\s*خارجي|21\\s*خارجي)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 10000, isInverse: false, flag: "gold" },
    { id: "GOLD_SCRAP_18", name: "ذهب كسر 18", regex: "(?:ذهب\\s*كسر\\s*18|كسر\\s*18|عيار\\s*18\\s*كسر|18\\s*كسر|كسر\\s*الذهب\\s*عيار\\s*18|كسر\\s*ذهب\\s*عيار\\s*18)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 10000, isInverse: false, flag: "gold" },
    { id: "GOLD_SCRAP_21", name: "ذهب كسر 21", regex: "(?:ذهب\\s*كسر\\s*21|كسر\\s*21|عيار\\s*21\\s*كسر|21\\s*كسر|كسر\\s*الذهب\\s*عيار\\s*21|كسر\\s*ذهب\\s*عيار\\s*21)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 10000, isInverse: false, flag: "gold" },
    { id: "GOLD_CAST_18", name: "ذهب مسبوك 18", regex: "(?:ذهب\\s*مسبوك\\s*18|مسبوك\\s*18|عيار\\s*18\\s*مسبوك|18\\s*مسبوك)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 10000, isInverse: false, flag: "gold" },
    { id: "GOLD_CAST_24", name: "ذهب مسبوك 24", regex: "(?:ذهب\\s*مسبوك\\s*24|مسبوك\\s*24|عيار\\s*24\\s*مسبوك|24\\s*مسبوك)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 10000, isInverse: false, flag: "gold" },
    { id: "GOLD_LIRA_8G", name: "ليرة ذهب 8 جرام", regex: "(?:ليرة\\s*(?:ذهب\\s*)?8(?:\\s*جرام|ج)?|ليرة\\s*8(?:\\s*جرام|ج)?)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 30000, isInverse: false, flag: "gold" },
    { id: "GOLD_LIRA_14G", name: "ليرة ذهب 14 جرام", regex: "(?:ليرة\\s*(?:ذهب\\s*)?14(?:\\s*جرام|ج)?|ليرة\\s*14(?:\\s*جرام|ج)?)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 40000, isInverse: false, flag: "gold" },
    { id: "GOLD_MUJARA_14G", name: "مجارة ذهب 14", regex: "(?:مجارة\\s*(?:ذهب\\s*)?14(?:\\s*جرام|ج)?|مجارة\\s*14(?:\\s*جرام|ج)?)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 40000, isInverse: false, flag: "gold" },
    { id: "SILVER_CAST_1000", name: "مسبوك فضة", regex: "(?:مسبوك\\s*فضة(?:\\s*عيار\\s*1000|\\s*1000)?|فضة\\s*مسبوك)[^\\d\\n]{0,30}(\\d{1,5}(?:[\\.,]\\d+)?)(?:[^\\d\\n]{1,15}(\\d{1,5}(?:[\\.,]\\d+)?))?", min: 1, max: 1000, isInverse: false, flag: "silver" }
  ]
};

export function updateAppConfig(newConfig: Partial<AppConfig>) {
  const preservedTelegram = appConfig.telegramSessionString;
  const preservedTelegramApiId = appConfig.telegramApiId;
  const preservedTelegramApiHash = appConfig.telegramApiHash;
  const preservedTelegramBotToken = appConfig.telegramBotToken;
  const preservedFbToken = appConfig.facebookAccessToken;
  const preservedWhatsappAuth = appConfig.whatsappAuth;

  for (const key of Object.keys(appConfig)) {
    delete (appConfig as any)[key];
  }
  Object.assign(appConfig, newConfig);
  appConfig.facebookReelsEnabled = newConfig.facebookReelsEnabled !== false;
  appConfig.facebookPostTimes = getFacebookPostTimes(newConfig.facebookPostTimes);

  // Preserve critical authentication credentials
  if (!appConfig.telegramSessionString && preservedTelegram) appConfig.telegramSessionString = preservedTelegram;
  if (!appConfig.telegramApiId && preservedTelegramApiId) appConfig.telegramApiId = preservedTelegramApiId;
  if (!appConfig.telegramApiHash && preservedTelegramApiHash) appConfig.telegramApiHash = preservedTelegramApiHash;
  if (!appConfig.telegramBotToken && preservedTelegramBotToken) appConfig.telegramBotToken = preservedTelegramBotToken;
  if (!appConfig.facebookAccessToken && preservedFbToken) appConfig.facebookAccessToken = preservedFbToken;
  if (!appConfig.whatsappAuth && preservedWhatsappAuth) appConfig.whatsappAuth = preservedWhatsappAuth;

  // Sync to process.env if not set by environment
  if (appConfig.telegramSessionString && !process.env.TELEGRAM_SESSION) {
    process.env.TELEGRAM_SESSION = appConfig.telegramSessionString;
  }
  if (appConfig.telegramApiId && !process.env.TELEGRAM_API_ID) {
    process.env.TELEGRAM_API_ID = String(appConfig.telegramApiId);
  }
  if (appConfig.telegramApiHash && !process.env.TELEGRAM_API_HASH) {
    process.env.TELEGRAM_API_HASH = appConfig.telegramApiHash;
  }
  if (appConfig.telegramBotToken && !process.env.TELEGRAM_BOT_TOKEN) {
    process.env.TELEGRAM_BOT_TOKEN = appConfig.telegramBotToken;
  }
}

export let telegramManager: TelegramManager | null = null;

export function setTelegramManager(manager: TelegramManager | null) {
  telegramManager = manager;
}

// آخر نسخة إعدادات معروفة محفوظة/محملة: الحفظ يرسل المفاتيح العليا المتغيرة
// والمحذوفة فقط إلى patch_app_config لتدمج ذرياً في قاعدة البيانات، فلا يمسح
// حفظ خدمةٍ تعديلَ الخدمة الأخرى المتزامن كما كان يفعل upsert الصف الكامل.
let lastKnownConfig: Record<string, unknown> | null = null;
let remoteConfigKnown = false;
// قيمة مشفرة تعذر فكها (مفتاح غائب/خاطئ): يمنع الحفظ حتى لا تُكتب فوقها نسخة ناقصة.
let configSecretsUnreadable = false;
const cloneConfig = (config: object) => JSON.parse(JSON.stringify(config)) as Record<string, unknown>;

function rememberLoadedConfig(source: string, rawLoaded?: Record<string, unknown>) {
  // خط الأساس بصيغة التخزين (أسرار مشفرة) حتى يقارن الحفظ بها دون إعادة تشفير.
  if (source === 'Supabase' || !lastKnownConfig) {
    lastKnownConfig = encodeConfigSecrets(appConfig, rawLoaded ?? lastKnownConfig);
    // الأسرار القديمة النصية تبقى في خط الأساس كما هي مخزنة فعلاً، حتى يرسل
    // أول حفظ ترقيعاً يشفرها بدل اعتبارها محدثة وهي نصية في القاعدة.
    if (rawLoaded) for (const key of Object.keys(lastKnownConfig)) {
      if (key in rawLoaded && typeof rawLoaded[key] === 'string' && !rawLoaded[key].startsWith('enc:v1:')) lastKnownConfig[key] = rawLoaded[key];
      if (key in rawLoaded && rawLoaded[key] && typeof rawLoaded[key] === 'object') lastKnownConfig[key] = rawLoaded[key];
    }
  }
  if (source === 'Supabase') remoteConfigKnown = true;
}

async function saveConfigRemote(newConfig: AppConfig): Promise<boolean> {
  if (configSecretsUnreadable) {
    console.error('[Config] حفظ الإعدادات ممنوع: توجد بيانات اعتماد مشفرة تعذر فكها. تحقق من CREDENTIAL_ENCRYPTION_KEY.');
    return false;
  }
  const next = encodeConfigSecrets(newConfig, lastKnownConfig);
  let patch = next;
  let deleteKeys: string[] = [];
  if (remoteConfigKnown && lastKnownConfig) {
    patch = {};
    for (const [key, value] of Object.entries(next)) {
      if (JSON.stringify(lastKnownConfig[key]) !== JSON.stringify(value)) patch[key] = value;
    }
    deleteKeys = Object.keys(lastKnownConfig).filter(key => !(key in next));
    if (!Object.keys(patch).length && !deleteKeys.length) return true; // لا تغيّر: لا طلب بعيد
  }
  // إن لم تُحمَّل النسخة البعيدة بعد يُرسل الكل كترقيع دمج بلا حذف، حتى ينشأ
  // الصف كاملاً إن غاب ودون مسح مفاتيح لا تعرفها هذه الخدمة.
  const { error } = await supabase!.rpc('patch_app_config', { patch, delete_keys: deleteKeys });
  if (error && error.code !== 'PGRST202' && error.code !== '42883') {
    console.error('Error saving config to Supabase:', error);
    return false;
  }
  if (error) {
    console.warn('[Config] دالة patch_app_config غير موجودة في Supabase بعد؛ رجوع مؤقت للكتابة الكاملة. نفّذ supabase_app_config_patch.sql لتفعيل الحفظ الذري.');
    const { error: upsertError } = await supabase!.from('app_config').upsert({ id: 1, config: next });
    if (upsertError) {
      console.error('Error saving config to Supabase:', upsertError);
      return false;
    }
  }
  lastKnownConfig = next;
  remoteConfigKnown = true;
  return true;
}

export function applyLoadedConfig(loadedConfig: AppConfig, source: string) {
  const rawLoaded = cloneConfig(loadedConfig);
  try {
    loadedConfig = decodeConfigSecrets(loadedConfig) as unknown as AppConfig;
    configSecretsUnreadable = false;
  } catch {
    configSecretsUnreadable = true;
    console.error('[Config] تعذر فك بيانات اعتماد مشفرة في الإعدادات؛ تُحمَّل بقية الإعدادات ويُمنع الحفظ حتى يصح CREDENTIAL_ENCRYPTION_KEY.');
    for (const key of ['telegramApiHash', 'telegramSessionString', 'telegramBotToken', 'facebookAccessToken', 'whatsappAuth', 'adminPassword']) delete (loadedConfig as any)[key];
  }
  if (Array.isArray(loadedConfig.terms)) loadedConfig.terms = normalizeExtractionTerms(loadedConfig.terms);
  else loadedConfig.terms = appConfig.terms;

  if (!Array.isArray(loadedConfig.channels) || loadedConfig.channels.length === 0) {
    loadedConfig.channels = ["dollarr_ly", "musheermarket", "lydollar", "suqalmushir"];
  }

  if (loadedConfig.enableHttpScraper === undefined) {
    loadedConfig.enableHttpScraper = true;
  }
  if (loadedConfig.enableUserTracking === undefined) {
    loadedConfig.enableUserTracking = true;
  }
  if (!loadedConfig.telegramTemplateStyle) {
    loadedConfig.telegramTemplateStyle = "classic";
  }
  if (loadedConfig.minBroadcastIntervalMinutes === undefined || isNaN(loadedConfig.minBroadcastIntervalMinutes)) {
    loadedConfig.minBroadcastIntervalMinutes = 20;
  }
  if (loadedConfig.minPriceChangeThreshold === undefined || isNaN(loadedConfig.minPriceChangeThreshold)) {
    loadedConfig.minPriceChangeThreshold = 0.015;
  }
  if (loadedConfig.aggregationWindowSeconds === undefined || isNaN(loadedConfig.aggregationWindowSeconds)) {
    loadedConfig.aggregationWindowSeconds = 45;
  }
  if (loadedConfig.smartConsolidatedPost === undefined) {
    loadedConfig.smartConsolidatedPost = true;
  }
  if (loadedConfig.hourlyPostLimit === undefined || isNaN(loadedConfig.hourlyPostLimit)) {
    loadedConfig.hourlyPostLimit = 4;
  }
  const quiet = normalizeQuietHours(loadedConfig.quietHoursStart, loadedConfig.quietHoursEnd);
  loadedConfig.quietHoursStart = quiet.start;
  loadedConfig.quietHoursEnd = quiet.end;
  if (!loadedConfig.apiConfig) {
    loadedConfig.apiConfig = {
      enabled: true,
      rateLimitWindowMs: 60000,
      rateLimitMaxRequests: 20,
      banDurationMinutes: 5,
    };
  }

  updateAppConfig(loadedConfig);
  rememberLoadedConfig(source, rawLoaded);
  console.log(`[Config] Config loaded & applied successfully from ${source}`);
}

function normalizeExtractionTerms(terms: any[]): AppConfig['terms'] {
  return terms.flatMap(term => {
    if (!term || typeof term.id !== 'string' || term.id === 'OFFICIAL_USD' ||
        (term.is_active !== undefined && ![true, 1, '1', 'true'].includes(term.is_active))) return [];
    const fallback = appConfig.terms.find(item => item.id === term.id);
    const regex = term.regex ?? fallback?.regex ?? '';
    const min = Number(term.min ?? fallback?.min ?? 0);
    const max = Number(term.max ?? fallback?.max ?? 10000);
    try {
      if (typeof regex !== 'string' || !regex || !Number.isFinite(min) || !Number.isFinite(max) || min < 0 || min > max) throw new Error('Invalid term');
      new RegExp(regex, 'i');
    } catch {
      console.warn('[Config] Skipping an invalid currency extraction rule.');
      return [];
    }
    const inverse = term.isInverse ?? term.is_inverse ?? fallback?.isInverse ?? false;
    return [{ id: term.id, name: term.name || fallback?.name || term.id, regex, min, max,
      isInverse: [true, 1, '1', 'true'].includes(inverse), flag: term.flag || fallback?.flag || 'ly' }];
  });
}

let lastTermsRefresh = 0;
let termsRefresh: Promise<void> | null = null;
// Fingerprint of the extraction rules last persisted to SQLite (app_config
// row + currency_terms). Refresh cycles whose rules are unchanged skip both
// writes instead of rewriting the whole config every cycle.
let persistedTermsFingerprint: string | null = null;
function extractionTermsFingerprint(terms: AppConfig['terms']): string {
  return crypto.createHash('sha256').update(JSON.stringify(terms)).digest('hex');
}
export function refreshExtractionTerms(): Promise<void> {
  if (!supabase || !supabaseKey || supabaseKey.includes('dummy')) return Promise.resolve();
  if (termsRefresh) return termsRefresh;
  if (lastTermsRefresh && Date.now() - lastTermsRefresh < 5 * 60 * 1000) return Promise.resolve();
  lastTermsRefresh = Date.now();
  termsRefresh = (async () => {
    try {
      // Fetch only the terms array, not the whole app_config row (channels,
      // credentials and settings ride along in that JSON on every cycle).
      const { data, error } = await supabase.from('app_config').select('terms:config->terms').eq('id', 1).single();
      if (error) throw error;
      const terms = (data as any)?.terms ?? (data as any)?.config?.terms;
      if (!Array.isArray(terms)) return;
      const normalized = normalizeExtractionTerms(terms);
      const fingerprint = extractionTermsFingerprint(normalized);
      if (fingerprint === persistedTermsFingerprint &&
          fingerprint === extractionTermsFingerprint(appConfig.terms)) return;
      appConfig.terms = normalized;
      if (lastKnownConfig) lastKnownConfig.terms = JSON.parse(JSON.stringify(normalized)); // جاءت من البعيد، ليست تعديلاً محلياً
      const synced = syncTermsToDatabase(appConfig.terms);
      db.prepare(`INSERT INTO server_config (key, value) VALUES ('app_config', ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(encodeConfigSecrets(appConfig, lastKnownConfig)));
      if (synced) persistedTermsFingerprint = fingerprint;
    } catch {
      console.warn('[Config] Could not refresh extraction rules; retaining the last loaded rules.');
    }
  })().finally(() => { termsRefresh = null; });
  return termsRefresh;
}

export function syncTermsToDatabase(terms: AppConfig['terms']): boolean {
  try {
    const cleanTerms = terms.filter(t => t && t.id !== 'OFFICIAL_USD');
    try {
      db.prepare("DELETE FROM currency_terms WHERE id = 'OFFICIAL_USD'").run();
    } catch (e) {}

    const stmt = db.prepare(`
      INSERT INTO currency_terms (id, name, regex, min, max, is_inverse, flag, is_active, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        regex = excluded.regex,
        min = excluded.min,
        max = excluded.max,
        is_inverse = excluded.is_inverse,
        flag = excluded.flag,
        is_active = excluded.is_active,
        updated_at = CURRENT_TIMESTAMP
    `);
    const tx = db.transaction((items: AppConfig['terms']) => {
      db.prepare('UPDATE currency_terms SET is_active = 0').run();
      for (const t of items) {
        if (t.id === 'OFFICIAL_USD') continue;
        stmt.run(t.id, t.name, t.regex, t.min, t.max, t.isInverse ? 1 : 0, t.flag || 'ly');
      }
    });
    tx(cleanTerms);
    return true;
  } catch (err) {
    console.error("[Storage] Failed to sync terms to SQLite currency_terms table:", err);
    return false;
  }
}

export function loadConfigFromStorage() {
  try {
    try {
      db.prepare("DELETE FROM currency_terms WHERE id = 'OFFICIAL_USD'").run();
    } catch (e) {}

    const stored = db.prepare('SELECT value FROM server_config WHERE key = ?').get('app_config') as any;
    if (stored && stored.value) {
      const parsedConfig = JSON.parse(stored.value) as AppConfig;
      if (parsedConfig && Array.isArray(parsedConfig.terms) && Array.isArray(parsedConfig.channels)) {
        parsedConfig.terms = parsedConfig.terms.filter(t => t && t.id !== 'OFFICIAL_USD');
        applyLoadedConfig(parsedConfig, "SQLite");
        if (syncTermsToDatabase(appConfig.terms)) {
          persistedTermsFingerprint = extractionTermsFingerprint(appConfig.terms);
        }
        return;
      }
    }

    // Check if currency_terms table has records and seed or load
    const countRow = db.prepare('SELECT count(*) as count FROM currency_terms').get() as any;
    if (!countRow || countRow.count === 0) {
      syncTermsToDatabase(appConfig.terms);
    } else {
      const rows = db.prepare('SELECT * FROM currency_terms WHERE is_active = 1').all() as any[];
      if (rows && rows.length > 0) {
        for (const row of rows) {
          if (row.id === 'OFFICIAL_USD') continue;
          const idx = appConfig.terms.findIndex(t => t.id === row.id);
          const termItem = {
            id: row.id,
            name: row.name,
            regex: row.regex,
            min: Number(row.min),
            max: Number(row.max),
            isInverse: Boolean(row.is_inverse),
            flag: row.flag || 'ly'
          };
          if (idx >= 0) {
            appConfig.terms[idx] = termItem;
          } else {
            appConfig.terms.push(termItem);
          }
        }
      }
    }
    appConfig.terms = appConfig.terms.filter(t => t && t.id !== 'OFFICIAL_USD');
    syncTermsToDatabase(appConfig.terms);
  } catch (e) {
    console.error("[Storage] Failed to read config from SQLite:", e);
  }
}

const FETCH_STATE_KEYS = ['whatsapp_fetch_enabled', 'telegram_fetch_enabled', 'telegram_manual_hold'];

/**
 * Apply persisted fetch switches / manual Telegram hold without re-saving
 * them. Local SQLite is read first so a same-disk restart (or an unreadable
 * Supabase row) keeps the admin's manual stop instead of defaulting back
 * to enabled; the Supabase copy then overrides it when readable.
 */
async function applyPersistedFetchStates(
  rows: Array<{ key: string; value: unknown }>
): Promise<void> {
  if (!rows.length) return;
  const { setWhatsAppFetchEnabled, setTelegramFetchEnabled } =
    await import('./services/scraper.service');
  for (const row of rows) {
    const enabled = row.value === true || row.value === 'true';
    if (row.key === 'whatsapp_fetch_enabled') setWhatsAppFetchEnabled(enabled, false);
    if (row.key === 'telegram_fetch_enabled') void setTelegramFetchEnabled(enabled, false);
    if (row.key === 'telegram_manual_hold') {
      // Dynamic: a static value import would cycle config -> telegramClient
      // -> telegramSession -> config.
      const { restoreTelegramManualHold } = await import('../telegramClient');
      restoreTelegramManualHold(enabled);
    }
  }
}

export async function loadConfigFromSupabase() {
  loadConfigFromStorage();
  try {
    const localRows = db.prepare(
      `SELECT key, value FROM server_config WHERE key IN (${FETCH_STATE_KEYS.map(() => '?').join(',')})`
    ).all(...FETCH_STATE_KEYS) as Array<{ key: string; value: string }>;
    await applyPersistedFetchStates(localRows);
  } catch { console.warn('[Config] Local fetch-switch state could not be loaded.'); }

  if (!supabase || !supabaseKey || supabaseKey.includes('dummy')) return;
  try {
    const { data, error } = await supabase
      .from('app_config')
      .select('config')
      .eq('id', 1)
      .single();
      
    if (error) {
      if (error.code === 'PGRST116') remoteConfigKnown = false; // لا صف بعد: أول حفظ ينشئه كاملاً
      else if (!error.message.includes('relation "app_config" does not exist')) {
        console.error("Error loading config from Supabase:", error);
      }
    } else if (data && data.config) {
      applyLoadedConfig(data.config as AppConfig, "Supabase");
      const synced = syncTermsToDatabase(appConfig.terms);
      lastTermsRefresh = Date.now();

      try {
        db.prepare(`
          INSERT INTO server_config (key, value) VALUES ('app_config', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `).run(JSON.stringify(encodeConfigSecrets(appConfig, lastKnownConfig)));
        if (synced) persistedTermsFingerprint = extractionTermsFingerprint(appConfig.terms);
      } catch (e) {
        console.error("[Storage] Failed to sync Supabase config to SQLite:", e);
      }
    }

    try {
      const { data: fetchStates, error: fetchStatesError } = await supabase.from('server_config')
        .select('key, value').in('key', FETCH_STATE_KEYS);
      // On a failed read the local copy applied above stands; never fall
      // back to the enabled-by-default RAM state over a manual stop.
      if (!fetchStatesError && Array.isArray(fetchStates)) {
        await applyPersistedFetchStates(fetchStates);
      }
    } catch (err) { console.warn('[Config] Private Worker state could not be loaded.'); }
    if (Array.isArray(data?.config?.terms)) return;

    // Try loading directly from currency_terms table in Supabase if exists
    try {


      const { data: dbTerms } = await supabase.from('currency_terms').select('*');
      if (dbTerms && Array.isArray(dbTerms) && dbTerms.length > 0) {
        console.log(`[Config] Syncing ${dbTerms.length} currency terms from Supabase currency_terms table...`);
        appConfig.terms = normalizeExtractionTerms(dbTerms);
        syncTermsToDatabase(appConfig.terms);
      }
    } catch (termsErr) {
      // Supabase currency_terms table might not exist yet
    }
  } catch (err) {
    console.error("Failed to load/repair config from Supabase", err);
  }
}

// Call loadConfigFromStorage immediately so config and credentials are ready on startup
loadConfigFromStorage();

export async function saveConfigToSupabase(newConfig: AppConfig) {
  if (configSecretsUnreadable) {
    console.error('[Config] حفظ الإعدادات ممنوع: توجد بيانات اعتماد مشفرة تعذر فكها. تحقق من CREDENTIAL_ENCRYPTION_KEY.');
    return false;
  }
  const remoteConfigured = !!supabase && !!supabaseKey && !supabaseKey.includes('dummy');
  if (remoteConfigured) {
    try {
      if (!await saveConfigRemote(newConfig)) return false;
    } catch (err) {
      console.error('Failed to save config to Supabase', err);
      return false;
    }
  }
  try {
    db.prepare(`
      INSERT INTO server_config (key, value) VALUES ('app_config', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(JSON.stringify(encodeConfigSecrets(newConfig, lastKnownConfig)));
    if (syncTermsToDatabase(newConfig.terms)) {
      persistedTermsFingerprint = extractionTermsFingerprint(newConfig.terms);
    }
  } catch (e) {
    console.error("[Storage] Failed to save config to SQLite:", e);
    return remoteConfigured;
  }
  return true;
}
