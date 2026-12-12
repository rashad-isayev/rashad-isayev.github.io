/**
 * Reads the YAML front matter at the top of a Markdown article. It covers
 * the small part of YAML articles use: `key: value` pairs (quoted or not),
 * booleans, and lists written either as `[a, b]` or as `- item` lines.
 */
export function parseFrontMatter(source) {
  const text = source.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\s*(?:\n|$)/);
  if (!m) return { data: null, body: text };
  const data = {};
  let listKey = null;
  m[1].split('\n').forEach((raw, n) => {
    const line = raw.replace(/\s+#.*$/, '');
    if (!line.trim()) return;
    const item = line.match(/^\s+-\s+(.*)$/) ?? line.match(/^-\s+(.*)$/);
    if (item && listKey) {
      data[listKey].push(scalar(item[1]));
      return;
    }
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) throw new Error(`front matter line ${n + 2} is not "key: value": ${raw.trim()}`);
    const [, key, value] = kv;
    listKey = null;
    if (value === '') {
      data[key] = [];
      listKey = key;
    } else if (/^\[.*\]$/.test(value)) {
      data[key] = value
        .slice(1, -1)
        .split(',')
        .map((v) => scalar(v.trim()))
        .filter((v) => v !== '');
    } else {
      data[key] = scalar(value);
    }
  });
  return { data, body: text.slice(m[0].length) };
}

function scalar(v) {
  const s = v.trim();
  if (/^".*"$/.test(s)) return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  if (/^'.*'$/.test(s)) return s.slice(1, -1).replace(/''/g, "'");
  if (s === 'true') return true;
  if (s === 'false') return false;
  return s;
}
