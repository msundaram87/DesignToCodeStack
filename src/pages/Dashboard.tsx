import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${(pdfjsLib as any).version}/pdf.worker.min.js`;

export type StyleMode = 'tailwind' | 'css' | 'custom';

interface ListNode { type: 'ul' | 'ol'; items: string[] }
interface TableNode { type: 'table'; rows: string[][] }
interface TextNode { type: 'h1' | 'h2' | 'h3' | 'p' | 'pre' | 'code'; content: string }
export type StructuredNode = ListNode | TableNode | TextNode;

const Dashboard: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [styleMode, setStyleMode] = useState<StyleMode>('tailwind');
  const [customMap, setCustomMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const isAllCaps = (s: string) => !!s && s.trim().length > 0 && s === s.toUpperCase() && /[A-Z]/.test(s);
  const isProbableHeading = (s: string) => {
    const t = s.trim();
    if (!t) return false;
    const len = t.length;
    return (isAllCaps(t) && len <= 60) || (/^\d+\.\s+/.test(t) && len <= 80) || (/^[A-Z][^.!?]{0,80}$/.test(t) && !/[.!?]$/.test(t));
  };
  const isSubHeading = (s: string) => {
    const t = s.trim();
    return /^[A-Z].{0,100}$/.test(t) && !/[.!?]$/.test(t) && t.split(' ').length <= 12 && !isAllCaps(t);
  };
  const isListItem = (s: string) => /^([•\-\*\u2022\u25CF]|\d+[.)])\s+/.test(s.trim());
  const cleanListItem = (s: string) => s.trim().replace(/^([•\-\*\u2022\u25CF])\s+/, '').replace(/^(\d+[.)])\s+/, '');
  const isCodeFence = (s: string) => /^```/.test(s.trim());
  const looksLikeTableRow = (s: string) => /\s{2,}|\|/.test(s) && s.split(/\s{2,}|\|/).filter(Boolean).length >= 2;

  const classMap = useMemo(() => {
    if (styleMode === 'tailwind') {
      return {
        h1: 'text-3xl md:text-4xl font-bold mb-4',
        h2: 'text-2xl font-semibold mt-6 mb-3',
        h3: 'text-xl font-semibold mt-4 mb-2',
        p: 'text-base leading-7 mb-4',
        ul: 'list-disc list-inside space-y-1 mb-4',
        ol: 'list-decimal list-inside space-y-1 mb-4',
        li: 'mb-1',
        table: 'w-full border-collapse mb-6',
        th: 'border px-3 py-2 bg-gray-50 text-left text-sm font-medium',
        td: 'border px-3 py-2 text-sm',
        pre: 'bg-gray-900 text-gray-100 rounded-md p-4 overflow-x-auto mb-4',
        code: 'bg-gray-100 text-gray-900 rounded px-1 py-0.5',
        container: 'max-w-3xl mx-auto p-4 md:p-6',
      } as const;
    }
    if (styleMode === 'css') {
      return { h1: 'h1', h2: 'h2', h3: 'h3', p: 'paragraph', ul: 'ul', ol: 'ol', li: 'li', table: 'table', th: 'th', td: 'td', pre: 'pre', code: 'code', container: 'container' } as const;
    }
    return {
      h1: customMap.h1 || '', h2: customMap.h2 || '', h3: customMap.h3 || '', p: customMap.p || '', ul: customMap.ul || '', ol: customMap.ol || '', li: customMap.li || '', table: customMap.table || '', th: customMap.th || '', td: customMap.td || '', pre: customMap.pre || '', code: customMap.code || '', container: customMap.container || ''
    } as const;
  }, [styleMode, customMap]);

  const parseStructured = (text: string): StructuredNode[] => {
    const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+$/g, ''));
    const nodes: StructuredNode[] = [];
    let buffer: string[] = [];
    let listBuffer: string[] | null = null;
    let ordered = false;
    let inCode = false;
    let codeBuffer: string[] = [];
    let tableBuffer: string[] = [];

    const flushParagraph = () => {
      const content = buffer.join(' ').trim();
      buffer = [];
      if (!content) return;
      if (isProbableHeading(content)) {
        const level = isAllCaps(content) ? 'h1' : isSubHeading(content) ? 'h3' : 'h2';
        nodes.push({ type: level as any, content } as TextNode);
      } else {
        nodes.push({ type: 'p', content } as TextNode);
      }
    };

    const flushList = () => {
      if (listBuffer && listBuffer.length) nodes.push({ type: ordered ? 'ol' : 'ul', items: listBuffer } as ListNode);
      listBuffer = null; ordered = false;
    };

    const flushCode = () => {
      if (codeBuffer.length) nodes.push({ type: 'pre', content: codeBuffer.join('\n') } as TextNode);
      codeBuffer = []; inCode = false;
    };

    const flushTable = () => {
      if (!tableBuffer.length) return;
      const rows = tableBuffer.map((row) => row.split(/\|/).map((c) => c.trim()).filter((c) => c !== ''));
      if (rows.length) nodes.push({ type: 'table', rows } as TableNode);
      tableBuffer = [];
    };

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) {
        if (inCode) { codeBuffer.push(''); continue; }
        flushParagraph(); flushList(); flushTable();
        continue;
      }
      if (isCodeFence(line)) { if (inCode) flushCode(); else { flushParagraph(); flushList(); flushTable(); inCode = true; codeBuffer = []; } continue; }
      if (inCode) { codeBuffer.push(raw); continue; }
      if (looksLikeTableRow(line)) { if (!tableBuffer.length) { flushParagraph(); flushList(); } tableBuffer.push(line); continue; } else if (tableBuffer.length) { flushTable(); }
      if (isListItem(line)) { const isOrdered = /^\d+[.)]/.test(line); const item = cleanListItem(line); if (!listBuffer) { flushParagraph(); listBuffer = []; ordered = isOrdered; } if (listBuffer && ordered !== isOrdered) { flushList(); listBuffer = []; ordered = isOrdered; } listBuffer.push(item); continue; } else if (listBuffer) { flushList(); }
      buffer.push(line);
    }

    if (inCode) flushCode();
    if (tableBuffer.length) flushTable();
    if (listBuffer) flushList();
    if (buffer.length) flushParagraph();
    return nodes;
  };

  const buildJsxExport = (nodes: StructuredNode[]) => {
    const esc = (s: string) => s.replace(/`/g, '\\`');
    const body = nodes.map((n, idx) => {
      if (n.type === 'ul' || n.type === 'ol') {
        const tag = n.type; const cls = (classMap as any)[tag]; const liCls = (classMap as any).li;
        const items = (n as ListNode).items.map((it, i) => `<li key=\\"li-${idx}-${i}\\" className=\\"${liCls}\\">${esc(it)}<\\/li>`).join('');
        return `<${tag} key=\\"${tag}-${idx}\\" className=\\"${cls}\\">${items}<\\/${tag}>`;
      }
      if (n.type === 'table') {
        const cls = (classMap as any).table; const th = (classMap as any).th; const td = (classMap as any).td; const rows = (n as TableNode).rows;
        const header = rows[0] || [];
        const headHtml = header.length ? `<thead><tr>${header.map((h, i) => `<th key=\\"h-${i}\\" className=\\"${th}\\">${esc(h)}<\\/th>`).join('')}<\\/tr><\\/thead>` : '';
        const bodyRows = (header.length ? rows.slice(1) : rows).map((r, ri) => `<tr key=\\"r-${ri}\\">${r.map((c, ci) => `<td key=\\"c-${ri}-${ci}\\" className=\\"${td}\\">${esc(c)}<\\/td>`).join('')}<\\/tr>`).join('');
        return `<table key=\\"table-${idx}\\" className=\\"${cls}\\">${headHtml}<tbody>${bodyRows}<\\/tbody><\\/table>`;
      }
      if (n.type === 'pre' || n.type === 'code') {
        const tag = n.type; const cls = (classMap as any)[tag]; const content = esc((n as TextNode).content);
        if (tag === 'pre') return `<pre key=\\"pre-${idx}\\" className=\\"${cls}\\"><code>${content}<\\/code><\\/pre>`;
        return `<code key=\\"code-${idx}\\" className=\\"${cls}\\">${content}<\\/code>`;
      }
      const tag = n.type; const cls = (classMap as any)[tag]; const content = esc((n as TextNode).content);
      return `<${tag} key=\\"${tag}-${idx}\\" className=\\"${cls}\\">${content}<\\/${tag}>`;
    }).join('\n');
    const container = (classMap as any).container;
    const out = `import React from 'react';\n\nexport default function Converted() {\n  return (\n    <div className=\\"${container}\\">\n${body}\n    </div>\n  );\n}`;
    return out;
  };

  const buildCounts = (nodes: StructuredNode[]) => {
    const counts: Record<string, number> = {};
    for (const n of nodes) counts[n.type] = (counts[n.type] ?? 0) + 1;
    return counts;
  };

  const extractPdfText = async (file: File) => {
    const buf = await file.arrayBuffer();
    const pdf = await (pdfjsLib as any).getDocument({ data: buf }).promise;
    let text = '';
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const pageText = (content.items as any[]).map((it) => (it.str ?? '')).join(' ');
      text += pageText + '\n\n';
    }
    return text.trim();
  };

  const handleAnalyze = async () => {
    try {
      setError(null);
      if (!file) return;
      setLoading(true);
      const text = await extractPdfText(file);
      const nodes = parseStructured(text);
      const jsxCode = buildJsxExport(nodes);
      const counts = buildCounts(nodes);
      navigate('/results', { state: { jsxCode, extractedText: text, nodes, counts, styleMode, customMap } });
    } catch (e: any) {
      setError(e?.message ?? 'Failed to analyze PDF');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6">
      <h1 className="text-2xl font-bold mb-4">Design to Code: PDF → React JSX</h1>

      <div className="grid gap-4 md:grid-cols-2 mb-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Upload PDF</label>
          <input type="file" accept=".pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          {file && <div className="text-sm text-gray-600 mt-2">Selected: {file.name}</div>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Style mode</label>
          <select value={styleMode} onChange={(e) => setStyleMode(e.target.value as StyleMode)} className="w-full px-3 py-2 border border-gray-300 rounded-md">
            <option value="tailwind">Tailwind CSS</option>
            <option value="css">Normal CSS classes</option>
            <option value="custom">Custom mapping</option>
          </select>
        </div>
      </div>

      {styleMode === 'custom' && (
        <div className="grid md:grid-cols-3 gap-3 mb-6">
          {['container','h1','h2','h3','p','ul','ol','li','table','th','td','pre','code'].map((k) => (
            <div key={k}>
              <label className="block text-xs text-gray-600 mb-1">{k}</label>
              <input value={customMap[k] ?? ''} onChange={(e) => setCustomMap((m) => ({ ...m, [k]: e.target.value }))} className="w-full px-2 py-1 border rounded" placeholder={`class for ${k}`} />
            </div>
          ))}
        </div>
      )}

      {error && <div className="text-red-600 mb-3">{error}</div>}

      <button onClick={handleAnalyze} disabled={!file || loading} className="px-4 py-2 text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:bg-gray-400">
        {loading ? 'Processing…' : 'Generate React Code'}
      </button>
    </div>
  );
};

export default Dashboard;
