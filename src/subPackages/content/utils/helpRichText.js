import { normalizeDetailHtml } from '@/shared/utils/productRichText.js'

const blockStyles = {
  p: 'margin:0 0 16px;line-height:1.85;overflow-wrap:break-word;',
  div: 'max-width:100%;line-height:1.85;overflow-wrap:break-word;',
  h1: 'margin:24px 0 12px;font-size:24px;font-weight:700;line-height:1.5;',
  h2: 'margin:24px 0 12px;font-size:21px;font-weight:700;line-height:1.5;',
  h3: 'margin:20px 0 10px;font-size:18px;font-weight:600;line-height:1.5;',
  ul: 'margin:12px 0;padding-left:24px;line-height:1.85;',
  ol: 'margin:12px 0;padding-left:24px;line-height:1.85;',
  li: 'margin:0 0 8px;line-height:1.85;',
  blockquote: 'margin:16px 0;padding:12px 16px;border-left:3px solid #D7192D;background:#F7F8FA;line-height:1.85;',
  table: 'width:100%;max-width:100%;border-collapse:collapse;table-layout:fixed;margin:16px 0;',
  td: 'padding:8px;border:1px solid #E5E7EB;word-break:break-all;line-height:1.6;',
  th: 'padding:8px;border:1px solid #E5E7EB;background:#F7F8FA;font-weight:600;word-break:break-all;',
  pre: 'white-space:pre-wrap;word-break:break-all;padding:12px;background:#F7F8FA;',
}

export function decodeHelpImageSource(value) {
  return String(value).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

export function escapeHelpImageSource(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** 图文来自独立的白名单字段；历史纯文字先转义，不能因含尖括号被当作HTML。 */
export function formatHelpRichText(html, text) {
  const escaped = String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const source = html || '<p>' + escaped.replace(/\r?\n/g, '<br>') + '</p>'
  const normalized = normalizeDetailHtml(source)
    .replace(/<a\b[^>]*>|<\/a>/gi, '')
    .replace(/<img\b([^>]*)\/?\s*>/gi, (_tag, attributes) => {
      const clean = attributes.replace(/\/\s*$/, '').replace(/\sstyle="[^"]*"/gi, '').trim()
      return '<img ' + clean + ' style="display:block;width:100%;max-width:100%;height:auto;margin:16px 0;border-radius:8px;" />'
    })
  return '<div style="color:#22262C;font-size:15px;line-height:1.85;overflow-wrap:break-word;">' + normalized.replace(
    /<(p|div|h1|h2|h3|ul|ol|li|blockquote|table|td|th|pre)\b([^>]*)>/gi,
    (_tag, name, attributes) => {
      const style = attributes.match(/\sstyle="([^"]*)"/i)?.[1] || ''
      const rest = attributes.replace(/\sstyle="[^"]*"/gi, '')
      return '<' + name + rest + ' style="' + blockStyles[name.toLowerCase()] + style + '">'
    },
  ) + '</div>'
}
