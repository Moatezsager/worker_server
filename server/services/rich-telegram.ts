// Telegram Bot API 10.1+ sendRichMessage renders a real table inside the
// message (Rich HTML <table bordered striped compact>, is_rtl for Arabic).
// Owner approved rich tables for channel price posts on 2026-12-18 after a
// successful admin-chat sample. Builders here are pure so tests can verify
// payloads without sending. Callers must fall back to the legacy text post
// on any sendRichMessage failure so publication never stalls.

export interface RichTableRow {
  name: string;
  value: number;
  decimals: number;
  /** Signed change vs previous value; null/undefined renders an em dash. */
  change?: number | null;
}

export interface RichTableSection {
  label?: string;
  rows: RichTableRow[];
}

export function escapeRichHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function changeCell(row: RichTableRow): string {
  const change = row.change;
  if (change === null || change === undefined || !Number.isFinite(change)) return '—';
  const eps = row.decimals === 0 ? 0.5 : 0.0005;
  if (Math.abs(change) <= eps) return 'ثابت';
  return `${change > 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(row.decimals)}`;
}

/**
 * Build the rich HTML for a price bulletin: title, date/time line, one
 * bordered striped table per section, and a footer with site/channel links.
 * Returns null when there is nothing valid to show.
 */
export function buildRichPriceTableHtml(options: {
  title: string;
  subtitle: string;
  sections: RichTableSection[];
  footerNote?: string;
}): string | null {
  const sections = options.sections
    .map(section => ({
      label: section.label,
      rows: section.rows.filter(row => Number.isFinite(row.value) && row.value > 0 && row.name)
    }))
    .filter(section => section.rows.length > 0);
  if (!sections.length) return null;

  const parts: string[] = [
    `<h2>📊 ${escapeRichHtml(options.title)}</h2>`,
    `<p>${escapeRichHtml(options.subtitle)}</p>`
  ];
  for (const section of sections) {
    if (section.label && sections.length > 1) parts.push(`<h3>${escapeRichHtml(section.label)}</h3>`);
    parts.push('<table bordered striped compact>');
    parts.push('<tr><th>العملة</th><th>السعر</th><th>التغير</th></tr>');
    for (const row of section.rows) {
      parts.push(
        `<tr><td>${escapeRichHtml(row.name)}</td>` +
        `<td align="center"><b>${row.value.toFixed(row.decimals)}</b></td>` +
        `<td align="center">${changeCell(row)}</td></tr>`
      );
    }
    parts.push('</table>');
  }
  if (options.footerNote) parts.push(`<p>${escapeRichHtml(options.footerNote)}</p>`);
  parts.push(
    '<footer><a href="https://tinyurl.com/2j7667u2">الموقع</a> · ' +
    '<a href="https://t.me/libya_index_dollar">قناة تلغرام</a></footer>'
  );
  return parts.join('');
}

/**
 * Send one rich message via the Bot API. Returns true only on a confirmed
 * ok response; any failure returns false so the caller falls back to the
 * legacy GramJS text post.
 */
export async function sendRichTelegramMessage(
  token: string,
  chatId: string,
  html: string,
  fetchImpl: typeof fetch = fetch
): Promise<boolean> {
  if (!token || !chatId || !html) return false;
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendRichMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, rich_message: { html, is_rtl: true } }),
      signal: AbortSignal.timeout(10000)
    });
    const data: any = await res.json().catch(() => null);
    return Boolean(res.ok && data?.ok);
  } catch {
    return false;
  }
}
