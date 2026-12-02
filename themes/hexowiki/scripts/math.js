'use strict';

/**
 * 数学公式占位符：
 * marked 的 breaks=true 会把 $$ 块拆成 <br>，并且会吃掉 \, 等反斜杠；
 * 这里在 Markdown 渲染前把公式抽成占位符，渲染后再还原成 .math-tex 节点，
 * 由 KaTeX 在浏览器端精确渲染。
 */
const TOKEN_RE = /@@HEXOMATH_(\d+)@@/g;

// ─────────────────────────────────────────────────────────────────────────────
// URL 掩码：公式识别绝不能碰图片/链接的 URL
//
// 历史坑（2026-12-02 线上复验发现）：
//   convertBareInlineMath 的 tokenRe 会把
//     .../asset/d5123635e8_v2-xxx_l.jpg_source_32738c0c
//   里的 `_xxx` 当成公式下标，渲染成
//     .../asset/d5123635e8_v2-<span class="math-tex" data-tex="…"></span>.jpg
//   图片 URL 直接被改坏 → 线上 18 张图 404（2022-07-01-systemc-notes-1）。
//   触发条件是图片前有正文（如 `1. Introduction…![图片](<…>)`），
//   `^!\[` 那道守卫拦不住，tokenRe 直接啃 URL 里的 `_1440w`。
//
// 解法：在所有公式变换之前，把 markdown 图片/链接的 URL 与尖括号自动链接
// 换成不可见的槽位占位符，变换完再原样还原。
// 槽位不含 `$`/`\`/`^`/`_`，不会干扰任何公式正则。
// ─────────────────────────────────────────────────────────────────────────────
const URL_SLOT_PREFIX = '\u0000';

function maskUrls(content) {
  const urls = [];
  const put = (url) => {
    urls.push(url);
    return URL_SLOT_PREFIX + (urls.length - 1) + URL_SLOT_PREFIX;
  };
  let out = String(content == null ? '' : content);
  // markdown 图片 / 链接：只替换 URL 部分，保留标签与括号
  out = out.replace(/(!?\[[^\]\n]*\])\((<[^>\n]*>|[^)\n]*)\)/g, (whole, label, url) => {
    return label + '(' + put(url) + ')';
  });
  // 尖括号自动链接 <https://...> / </path/...>
  out = out.replace(/<((?:[a-z][a-z0-9+.-]*:\/\/|\/)[^>\s]+)>/gi, (whole, url) => put(url));
  return { text: out, urls };
}

function unmaskUrls(text, urls) {
  if (!urls || !urls.length) return String(text);
  return String(text).replace(
    new RegExp(URL_SLOT_PREFIX + '(\\d+)' + URL_SLOT_PREFIX, 'g'),
    (whole, index) => {
      const v = urls[Number(index)];
      return v == null ? whole : v;
    }
  );
}

function escapeAttr(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '&#10;');
}

function addToken(store, tex, display) {
  const value = String(tex == null ? '' : tex).trim();
  if (!value) return '';
  const index = store.length;
  store.push({ tex: value, display: !!display });
  return `@@HEXOMATH_${index}@@`;
}

function extractInline(text, store) {
  let out = String(text);

  // $$...$$（单行块级）
  out = out.replace(/(?<!\\)\$\$([\s\S]+?)\$\$/g, (whole, tex) => addToken(store, tex, true) || whole);
  // \[...\]
  out = out.replace(/(?<!\\)\\\[([\s\S]+?)\\\]/g, (whole, tex) => addToken(store, tex, true) || whole);
  // \(...\)
  out = out.replace(/(?<!\\)\\\(([\s\S]+?)\\\)/g, (whole, tex) => addToken(store, tex, false) || whole);
  // $...$（行内；拒绝首尾空白，避免把 “$5 and $10” 当公式）
  out = out.replace(/(?<!\\)\$([^$\n]+?)\$/g, (whole, tex) => {
    const text = tex.trim();
    if (!text) return whole;
    // 中文说明句/HTML 标记不应整体塞进 KaTeX，去掉美元符号按普通文本渲染
    if (/[\u3400-\u9fff]/.test(text) || /<[^>]+>|\*\*/.test(text)) return tex;
    // 纯数字/价格（$5.00$）不当公式
    if (/^[\d.,]+$/.test(text)) return whole;
    const mathLike = /[\\^_{}=<>]|\b(sum|frac|sqrt|int|cdot|times|alpha|beta|gamma|theta|lambda|sigma|omega|prod|lim|log|sin|cos|tan)\b/.test(text);
    // 内侧有空格时，要求内容像公式，避免把 “$5 and $10” 当公式
    if ((/^\s|\s$/.test(tex)) && !mathLike) return whole;
    return addToken(store, text, false) || whole;
  });

  return out;
}

function processLine(line, store) {
  // 行内代码不参与公式解析
  return line.replace(/(`+[^`]*?`+)/g, (code) => code)
    .split(/(`+[^`]*?`+)/g)
    .map((part) => (/^`/.test(part) ? part : extractInline(part, store)))
    .join('');
}

function convertMathCodeSpans(content) {
  const lines = String(content == null ? '' : content).split('\n');
  const out = [];
  let fence = null;
  const isLatex = (code) => {
    if (!code || /\$/.test(code)) return false;
    if (/\\[a-zA-Z]+/.test(code)) return true;
    if (/[_^]\{[^}]*\}/.test(code)) return true;
    if (/^[A-Za-z][A-Za-z0-9]*[_^][A-Za-z0-9{}:.,-]+$/.test(code)) return true;
    return false;
  };
  for (const line of lines) {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      out.push(line);
      continue;
    }
    if (fence) {
      out.push(line);
      continue;
    }
    out.push(line.replace(/(`+)([^`\n]+?)\1/g, (whole, ticks, code) => {
      if (ticks.length !== 1 || !isLatex(code)) return whole;
      const display = code.length > 60 || /\\rightarrow|\\Rightarrow|\\quad/.test(code);
      return display ? '\n$$\n' + code + '\n$$\n' : '$' + code + '$';
    }));
  }
  return out.join('\n');
}

function convertBareInlineMath(content) {
  const lines = String(content == null ? '' : content).split('\n');
  const out = [];
  let fence = null;
  let inMath = false;
  const hasCjk = (text) => /[\u3400-\u9fff]/.test(text);
  const mathHint = /\\[a-zA-Z]+|[_^]\{[^}]*\}|[_^][A-Za-z0-9]/;
  const tokenRe = /(?<![A-Za-z0-9_$])([A-Za-z][A-Za-z0-9]*(?:_\{[^}]*\}|\^\{[^}]*\}|_[A-Za-z0-9]+|\^[A-Za-z0-9]+))(?![A-Za-z0-9_$])/g;
  for (let line of lines) {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      out.push(line);
      continue;
    }
    // ⚠️ 已经在 $$ 块里的行，绝不能再当「裸公式」重包一层。
    //    否则会凭空多出一对 $$，把后面所有 $$ 块的配对全部错位，
    //    正文和图片会被吞进数学块里（线上表现：图片不渲染 + 大段正文变公式）。
    //    2026-12-02 实测：cache-or-load-first 篇 44 行公式在块内被重包，
    //    39 个 $$ 块错位成 38 个，11 张图 + 3 段正文进了 math-tex。
    if (line.trim() === '$$') {
      inMath = !inMath;
      out.push(line);
      continue;
    }
    if (inMath) {
      out.push(line);
      continue;
    }
    if (fence || !line.trim() || /\$/.test(line) || /https?:\/\//.test(line)) {
      out.push(line);
      continue;
    }
    const trimmed = line.trim();
    if (/^[#|>]/.test(trimmed) || /^!\[/.test(trimmed)) {
      out.push(line);
      continue;
    }
    // 整行公式（无中文）
    if (!hasCjk(trimmed) && mathHint.test(trimmed) && /[=\\]/.test(trimmed)) {
      out.push('$$\n' + trimmed + '\n$$');
      continue;
    }
    // “说明：公式” 形式，只包冒号后的公式
    const colon = line.match(/^([^：:]*[：:])\s*(.+)$/);
    if (colon && !hasCjk(colon[2]) && mathHint.test(colon[2])) {
      out.push(colon[1] + ' $' + colon[2].trim() + '$');
      continue;
    }
    // 行内 token：t_i / T_{i:j} / f_{i-1} ...
    out.push(line.replace(tokenRe, (whole, token) => '$' + token + '$'));
  }
  return out.join('\n');
}

function wrapBareMathLines(content) {
  const lines = String(content == null ? '' : content).split('\n');
  const out = [];
  let fence = null;
  let inMath = false;
  const mathHint = /\\(left|right|begin\{|end\{|frac|sum|int|cdot|times|sqrt|mathbf|text|overline|hat|vec|displaystyle)/;
  for (const line of lines) {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      out.push(line);
      continue;
    }
    if (fence) {
      out.push(line);
      continue;
    }
    // ⚠️ 同 convertBareInlineMath：已在 $$ 块里的行不能再包一层。
    //    否则凭空多出一对 $$，后面所有 $$ 块配对错位，
    //    正文和图片被吞进 math-tex（cache-or-load-first 篇实测 8 行）。
    if (line.trim() === '$$') {
      inMath = !inMath;
      out.push(line);
      continue;
    }
    if (inMath) {
      out.push(line);
      continue;
    }
    let text = line.trim();
    if (!text) {
      out.push(line);
      continue;
    }
    const dollarCount = (text.match(/\$/g) || []).length;
    if (dollarCount >= 2 || /^\\\(|^\\\[/.test(text) || text.indexOf('`') !== -1) {
      out.push(line);
      continue;
    }
    if (/^[#>]|^[-+]\s|^!\[|^\[.*\]\(|role="presentation"|^</.test(text)) {
      out.push(line);
      continue;
    }
    // 只处理独立公式行：不含中文、不含 HTML/Markdown 标记，且以字母或反斜杠开头
    if (/[\u3400-\u9fff]/.test(text) || /<[^>]+>|\*\*/.test(text) || !/^[A-Za-z\\]/.test(text)) {
      out.push(line);
      continue;
    }
    // 至少要有公式命令 + 等号/矩阵环境，避免误伤普通文本
    if (!mathHint.test(text)) {
      out.push(line);
      continue;
    }
    if (!/[=]|\\begin\{/.test(text)) {
      out.push(line);
      continue;
    }
    text = text.replace(/\s*\$$/, ''); // 行尾残留的单个 $
    if (text.length > 2000) {
      out.push(line);
      continue;
    }
    out.push('$$');
    out.push(text);
    out.push('$$');
  }
  return out.join('\n');
}

function extractMath(content, store) {
  const lines = String(content == null ? '' : content).split('\n');
  const out = [];
  let fence = null;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1][0];
      else if (fenceMatch[1][0] === fence) fence = null;
      out.push(line);
      i += 1;
      continue;
    }
    if (fence) {
      out.push(line);
      i += 1;
      continue;
    }

    const trimmed = line.trim();
    if (trimmed === '$$' || trimmed === '\\[') {
      const close = trimmed === '$$' ? '$$' : '\\]';
      const body = [];
      let j = i + 1;
      while (j < lines.length && lines[j].trim() !== close) {
        body.push(lines[j]);
        j += 1;
      }
      if (j < lines.length) {
        const token = addToken(store, body.join('\n'), true);
        if (token) {
          out.push(token);
          i = j + 1;
          continue;
        }
      }
    }

    // 4 空格缩进代码块保持原样
    if (/^( {4}|\t)/.test(line)) {
      out.push(line);
      i += 1;
      continue;
    }

    out.push(processLine(line, store));
    i += 1;
  }

  return out.join('\n');
}

function restoreMath(html, store) {
  return String(html == null ? '' : html).replace(TOKEN_RE, (whole, index) => {
    const item = store[Number(index)];
    if (!item) return whole;
    const display = item.display ? '1' : '0';
    const className = item.display ? 'math-tex math-display' : 'math-tex';
    return `<span class="${className}" data-display="${display}" data-tex="${escapeAttr(item.tex)}"></span>`;
  });
}

hexo.extend.filter.register('before_post_render', function (data) {
  if (!data || typeof data.content !== 'string' || !data.content) return data;
  if (!/\$|\\\(|\\\[|\\(left|right|begin\{)/.test(data.content)) return data;
  // 先把 URL 掩成占位符：公式识别绝不能改写图片/链接地址
  const masked = maskUrls(data.content);
  let content = masked.text;
  content = convertMathCodeSpans(content);
  content = convertBareInlineMath(content);
  content = wrapBareMathLines(content);
  const store = [];
  content = extractMath(content, store);
  content = unmaskUrls(content, masked.urls);
  // ⚠️ 数学块的正文被存进了 store[].tex，URL 槽位也一起存进去了。
  //    只还原 content 不还原 store 的话，data-tex 属性里会漏出 \x00 槽位，
  //    线上表现是页面上出现一堆乱码字符（2026-12-02 实测 cache-or-load-first 篇 22 个）。
  for (let i = 0; i < store.length; i++) {
    if (store[i] && typeof store[i].tex === 'string') {
      store[i].tex = unmaskUrls(store[i].tex, masked.urls);
    }
  }
  if (store.length) {
    data.content = content;
    data.__hexoMath = store;
  } else {
    data.content = content;
  }
  return data;
}, 11);

hexo.extend.filter.register('after_post_render', function (data) {
  if (!data || !Array.isArray(data.__hexoMath) || !data.__hexoMath.length) return data;
  data.content = restoreMath(data.content, data.__hexoMath);
  if (typeof data.excerpt === 'string' && data.excerpt) {
    data.excerpt = restoreMath(data.excerpt, data.__hexoMath);
  }
  return data;
}, 4);
