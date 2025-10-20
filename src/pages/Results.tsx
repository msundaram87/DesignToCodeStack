import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { StructuredNode, StyleMode } from './Dashboard';

interface LocationState {
  jsxCode: string;
  extractedText: string;
  nodes: StructuredNode[];
  counts: Record<string, number>;
  styleMode: StyleMode;
  customMap: Record<string, string>;
}

const Results: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state || {}) as LocationState;
  const [copied, setCopied] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!state?.jsxCode) {
      navigate('/dashboard');
      return;
    }
  }, [state?.jsxCode, navigate]);

  useEffect(() => {
    if (!state?.jsxCode) return;
    const blob = new Blob([state.jsxCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setDownloadUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [state?.jsxCode]);

  const countsEntries = useMemo(() => Object.entries(state.counts || {}), [state.counts]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(state.jsxCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      console.error(e);
    }
  };

  // Render live preview from structured nodes
const classMap = useMemo(() => {
  // Defensive: fallback to {} to prevent undefined property errors
  const styleMode = state?.styleMode || 'tailwind';
  const custom = state?.customMap || {};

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
    return {
      h1: 'h1',
      h2: 'h2',
      h3: 'h3',
      p: 'paragraph',
      ul: 'ul',
      ol: 'ol',
      li: 'li',
      table: 'table',
      th: 'th',
      td: 'td',
      pre: 'pre',
      code: 'code',
      container: 'container',
    } as const;
  }
  // Defensive: always check custom's subprops
  return {
    h1: custom.h1 || '',
    h2: custom.h2 || '',
    h3: custom.h3 || '',
    p: custom.p || '',
    ul: custom.ul || '',
    ol: custom.ol || '',
    li: custom.li || '',
    table: custom.table || '',
    th: custom.th || '',
    td: custom.td || '',
    pre: custom.pre || '',
    code: custom.code || '',
    container: custom.container || '',
  } as const;
}, [state?.styleMode, state?.customMap]);


  const renderNode = (n: StructuredNode, idx: number) => {
    if (n.type === 'ul' || n.type === 'ol') {
      const Tag: any = n.type;
      return (
        <Tag key={`${n.type}-${idx}`} className={(classMap as any)[n.type]}>
          {(n.items as string[]).map((it, i) => (
            <li key={`li-${idx}-${i}`} className={(classMap as any).li}>{it}</li>
          ))}
        </Tag>
      );
    }
    if (n.type === 'table') {
      const rows = n.rows;
      const header = rows[0] || [];
      const body = (header.length ? rows.slice(1) : rows);
      return (
        <table key={`table-${idx}`} className={(classMap as any).table}>
          {header.length > 0 && (
            <thead>
              <tr>
                {header.map((h, i) => (
                  <th key={`h-${i}`} className={(classMap as any).th}>{h}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {body.map((r, ri) => (
              <tr key={`r-${ri}`}>
                {r.map((c, ci) => (
                  <td key={`c-${ri}-${ci}`} className={(classMap as any).td}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    if (n.type === 'pre' || n.type === 'code') {
      if (n.type === 'pre') return (
        <pre key={`pre-${idx}`} className={(classMap as any).pre}><code>{n.content}</code></pre>
      );
      return <code key={`code-${idx}`} className={(classMap as any).code}>{n.content}</code>;
    }
    const Tag: any = n.type;
    return <Tag key={`${n.type}-${idx}`} className={(classMap as any)[n.type]}>{n.content}</Tag>;
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 grid gap-6 md:grid-cols-2">
      <div>
        <h2 className="text-xl font-semibold mb-2">Live Preview</h2>
        <div className={(classMap as any).container}>
          {(state.nodes || []).map((n, i) => renderNode(n, i))}
        </div>
      </div>

      <div>
        <h2 className="text-xl font-semibold mb-2">Exported JSX</h2>
        <div className="flex items-center gap-3 mb-2">
          <button onClick={handleCopy} className="px-3 py-1.5 rounded bg-indigo-600 text-white hover:bg-indigo-700">{copied ? 'Copied!' : 'Copy code'}</button>
          {downloadUrl && (
            <a download="Converted.jsx" href={downloadUrl} className="px-3 py-1.5 rounded bg-gray-200 hover:bg-gray-300">Download .jsx</a>
          )}
        </div>
        <pre className="bg-gray-900 text-gray-100 rounded p-3 text-sm overflow-x-auto"><code>{state.jsxCode}</code></pre>

        <h2 className="text-xl font-semibold mt-6 mb-2">Summary</h2>
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th className="border px-2 py-1 bg-gray-50 text-left">Element</th>
              <th className="border px-2 py-1 bg-gray-50 text-left">Count</th>
            </tr>
          </thead>
          <tbody>
            {countsEntries.map(([k, v]) => (
              <tr key={k}>
                <td className="border px-2 py-1">{k}</td>
                <td className="border px-2 py-1">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-xs text-gray-500 mt-3">
          Style mode: <b>{state.styleMode}</b>
        </div>
      </div>
    </div>
  );
};

export default Results;
