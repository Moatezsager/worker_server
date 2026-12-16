// Single source for dashboard item names: used by the server pre-render
// in dashboard.html.ts and injected into the client script in
// script-core.ts. (The two copies had already diverged: جرام vs غ.)
export const DASHBOARD_NAMES: Record<string, string> = {
  usd: 'الدولار الأمريكي (كاش)',
  eur: 'اليورو الأوروبي',
  gbp: 'الجنيه الإسترليني',
  egp: 'الجنيه المصري',
  tnd: 'الدينار التونسي',
  try: 'الليرة التركية',
  usd_checks: 'دولار الصكوك (طرابلس)',
  usd_tr: 'دولار حوالات تركيا',
  usd_ae: 'دولار حوالات دبي',
  gold: 'ذهب كسر عيار 18',
  gold_scrap_18: 'ذهب كسر 18',
  gold_scrap_21: 'ذهب كسر 21',
  gold_ext_18: 'ذهب خارجي 18',
  gold_ext_21: 'ذهب خارجي 21',
  gold_cast_18: 'سبائك عيار 18',
  gold_cast_21: 'سبائك عيار 21',
  gold_cast_24: 'سبائك عيار 24',
  gold_lira_8g: 'ليرة ذهب (8 جرام)',
  gold_lira_14g: 'ليرة ذهب (14 جرام)',
  gold_mujara_14g: 'مجرية ذهب (14 جرام)',
  silver_cast_1000: 'فضة سبائك 1000',
  silver_scrap: 'فضة كسر (جرام)'
};
