import React, { useState } from 'react';
import { Check, Network, Code } from 'lucide-react';
import { isSafeMarkdownHref } from '../../lib/securityGuards';

/** [ELM-MKD-VIEWER] 마크다운·Mermaid 뷰어 Props */
export interface ElmMkdViewerProps {
  /** [마크다운 원문] 렌더링할 마크다운 문자열 */
  content: string;
  /** [추가 클래스] 외부 컨테이너 스타일 */
  className?: string;
}

/**
 * [ELM-MKD-VIEWER] 마크다운 및 Mermaid 다이어그램 뷰어 컴포넌트
 * - 목적: 제목(#), 목록(-/1.), 체크박스(- [x]), 테이블(|), 코드블록(```), Mermaid 다이어그램을 렌더링한다.
 */
export const ElmMkdViewer: React.FC<ElmMkdViewerProps> = ({ content, className = '' }) => {
  const [showMermaidCode, setShowMermaidCode] = useState<Record<number, boolean>>({});

  const renderInline = (text: string): React.ReactNode => {
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g);
    return parts.map((part, idx) => {
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={idx}
            className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-slate-100 dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 font-semibold"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-bold text-slate-900 dark:text-zinc-100">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        return (
          <em key={idx} className="italic text-slate-700 dark:text-zinc-300">
            {part.slice(1, -1)}
          </em>
        );
      }
      const linkMatch = part.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        const [, linkLabel, rawHref] = linkMatch;
        if (!isSafeMarkdownHref(rawHref)) {
          return (
            <span
              key={idx}
              className="text-slate-600 dark:text-zinc-400 underline decoration-dotted"
              title="안전하지 않은 링크가 차단되었습니다"
            >
              {linkLabel}
            </span>
          );
        }
        return (
          <a
            key={idx}
            href={rawHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-xs"
          >
            {linkLabel}
          </a>
        );
      }
      return part;
    });
  };

  const renderMermaid = (code: string, blockIndex: number) => {
    const isCodeOpen = !!showMermaidCode[blockIndex];
    const lines = code
      .trim()
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const diagramType = lines[0] || 'flowchart';

    const transitions: Array<{ from: string; to: string; label?: string }> = [];
    const nodes: string[] = [];

    lines.forEach((l) => {
      const match = l.match(/(.+?)\s*(-->|-->\|.*?\||==>|->)\s*(.+)/);
      if (match) {
        const fromRaw = match[1].replace(/\[.*?\]|\(.*?\)/g, '').trim();
        const toRaw = match[3].replace(/\[.*?\]|\(.*?\)/g, '').trim();
        const fromLabel = (match[1].match(/\[(.*?)\]|\((.*?)\)/)?.[1] || fromRaw).trim();
        const toLabel = (match[3].match(/\[(.*?)\]|\((.*?)\)/)?.[1] || toRaw).trim();
        if (fromLabel && !nodes.includes(fromLabel)) nodes.push(fromLabel);
        if (toLabel && !nodes.includes(toLabel)) nodes.push(toLabel);
        transitions.push({ from: fromLabel, to: toLabel });
      }
    });

    return (
      <div
        key={`mermaid-${blockIndex}`}
        className="my-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-gradient-to-b from-indigo-50/40 to-slate-50/50 dark:from-indigo-950/20 dark:to-[#0E131F] p-3.5 space-y-2.5 overflow-hidden shadow-xs"
      >
        <div className="flex items-center justify-between border-b border-indigo-100 dark:border-indigo-950 pb-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-400">
            <Network className="w-3.5 h-3.5" />
            <span>Mermaid 다이어그램</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-900/80 font-mono">
              {diagramType}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowMermaidCode((prev) => ({ ...prev, [blockIndex]: !prev[blockIndex] }))}
            className="text-[11px] font-semibold text-slate-500 hover:text-indigo-600 dark:text-zinc-400 flex items-center gap-1 cursor-pointer"
          >
            <Code className="w-3 h-3" />
            <span>{isCodeOpen ? '코드 숨기기' : '코드 보기'}</span>
          </button>
        </div>

        <div className="p-3 bg-white dark:bg-[#131B2E] rounded-xl border border-slate-200 dark:border-zinc-800 overflow-x-auto">
          {transitions.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 py-2">
              {transitions.map((t, tIdx) => (
                <div key={tIdx} className="flex items-center gap-2">
                  <div className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-indigo-700 dark:text-indigo-300 shadow-2xs">
                    {t.from}
                  </div>
                  <div className="flex items-center text-indigo-400 font-bold text-xs">
                    <span className="text-[11px] font-mono">──▶</span>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 shadow-2xs">
                    {t.to}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-2 text-xs text-slate-500 dark:text-zinc-400 font-mono whitespace-pre-wrap">
              {code}
            </div>
          )}
        </div>

        {isCodeOpen && (
          <div className="p-2.5 rounded-lg bg-slate-900 text-slate-100 dark:bg-black/80 font-mono text-xs overflow-x-auto border border-slate-800">
            <pre className="m-0 leading-relaxed">{code}</pre>
          </div>
        )}
      </div>
    );
  };

  const rawLines = (content || '').split('\n');
  const renderedElements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBlockLang = '';
  let codeBlockLines: string[] = [];
  let blockKey = 0;

  let inTable = false;
  let tableLines: string[] = [];

  const flushTable = () => {
    if (tableLines.length === 0) return;
    const headerLine = tableLines[0];
    const dataLines = tableLines.slice(1).filter((l) => !l.replace(/\s/g, '').includes('---'));

    const parseRow = (line: string) =>
      line
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());

    const headers = parseRow(headerLine);
    const rows = dataLines.map(parseRow);

    renderedElements.push(
      <div
        key={`table-${blockKey++}`}
        className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-800 shadow-xs"
      >
        <table className="w-full text-xs text-left border-collapse">
          <thead className="bg-slate-100/90 dark:bg-zinc-800/80 border-b border-slate-200 dark:border-zinc-700">
            <tr>
              {headers.map((h, hIdx) => (
                <th
                  key={hIdx}
                  className="py-2 px-3 font-bold text-slate-900 dark:text-zinc-100 whitespace-nowrap"
                >
                  {renderInline(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80 bg-white dark:bg-[#131B2E]">
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40 transition-colors"
              >
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="py-2 px-3 text-slate-700 dark:text-zinc-300">
                    {renderInline(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableLines = [];
    inTable = false;
  };

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      if (inTable) flushTable();

      if (inCodeBlock) {
        const fullCode = codeBlockLines.join('\n');
        if (codeBlockLang === 'mermaid') {
          renderedElements.push(renderMermaid(fullCode, blockKey++));
        } else {
          renderedElements.push(
            <div
              key={`code-${blockKey++}`}
              className="my-2.5 p-3 rounded-xl bg-slate-900 text-slate-100 dark:bg-black/90 font-mono text-xs overflow-x-auto border border-slate-800 shadow-xs"
            >
              {codeBlockLang && (
                <div className="text-[10px] text-slate-400 font-bold mb-1 uppercase tracking-wider">
                  {codeBlockLang}
                </div>
              )}
              <pre className="m-0 leading-relaxed">{fullCode}</pre>
            </div>
          );
        }
        codeBlockLines = [];
        codeBlockLang = '';
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
        codeBlockLang = trimmed.slice(3).trim().toLowerCase();
      }
      continue;
    }

    if (inCodeBlock) {
      codeBlockLines.push(line);
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      inTable = true;
      tableLines.push(trimmed);
      continue;
    } else if (inTable) {
      flushTable();
    }

    if (!trimmed) {
      renderedElements.push(<div key={`blank-${i}`} className="h-2" />);
      continue;
    }

    if (trimmed === '---' || trimmed === '***' || trimmed === '___') {
      renderedElements.push(
        <hr key={`hr-${i}`} className="my-3 border-slate-200 dark:border-zinc-800" />
      );
      continue;
    }

    if (trimmed.startsWith('# ')) {
      renderedElements.push(
        <h1
          key={`h1-${i}`}
          className="text-base sm:text-lg font-bold text-slate-900 dark:text-zinc-100 mt-3 mb-1 pb-1 border-b border-slate-200 dark:border-zinc-800"
        >
          {renderInline(trimmed.slice(2))}
        </h1>
      );
      continue;
    }
    if (trimmed.startsWith('## ')) {
      renderedElements.push(
        <h2
          key={`h2-${i}`}
          className="text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100 mt-2.5 mb-1"
        >
          {renderInline(trimmed.slice(3))}
        </h2>
      );
      continue;
    }
    if (trimmed.startsWith('### ')) {
      renderedElements.push(
        <h3
          key={`h3-${i}`}
          className="text-xs sm:text-sm font-bold text-slate-800 dark:text-zinc-200 mt-2 mb-0.5"
        >
          {renderInline(trimmed.slice(4))}
        </h3>
      );
      continue;
    }
    if (trimmed.startsWith('#### ')) {
      renderedElements.push(
        <h4
          key={`h4-${i}`}
          className="text-xs font-bold text-slate-700 dark:text-zinc-300 mt-1.5 mb-0.5"
        >
          {renderInline(trimmed.slice(5))}
        </h4>
      );
      continue;
    }

    if (trimmed.startsWith('> ')) {
      renderedElements.push(
        <blockquote
          key={`quote-${i}`}
          className="my-1.5 pl-3 py-1 border-l-2 border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20 text-xs text-slate-700 dark:text-zinc-300 rounded-r"
        >
          {renderInline(trimmed.slice(2))}
        </blockquote>
      );
      continue;
    }

    if (trimmed.startsWith('- [ ] ') || trimmed.startsWith('- [x] ') || trimmed.startsWith('- [X] ')) {
      const isChecked = !trimmed.startsWith('- [ ] ');
      const labelText = trimmed.slice(6);
      renderedElements.push(
        <div
          key={`chk-${i}`}
          className="flex items-center gap-2 text-xs py-0.5 text-slate-700 dark:text-zinc-300"
        >
          <div
            className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border ${
              isChecked
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : 'border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800'
            }`}
          >
            {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
          </div>
          <span className={isChecked ? 'line-through text-slate-400 dark:text-zinc-500' : ''}>
            {renderInline(labelText)}
          </span>
        </div>
      );
      continue;
    }

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      renderedElements.push(
        <div
          key={`li-${i}`}
          className="flex items-start gap-2 text-xs py-0.5 text-slate-700 dark:text-zinc-300 pl-2"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
          <span className="flex-1 leading-relaxed">{renderInline(trimmed.slice(2))}</span>
        </div>
      );
      continue;
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numMatch) {
      renderedElements.push(
        <div
          key={`num-${i}`}
          className="flex items-start gap-2 text-xs py-0.5 text-slate-700 dark:text-zinc-300 pl-2"
        >
          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 shrink-0 text-[11px] mt-0.5">
            {numMatch[1]}.
          </span>
          <span className="flex-1 leading-relaxed">{renderInline(numMatch[2])}</span>
        </div>
      );
      continue;
    }

    renderedElements.push(
      <p key={`p-${i}`} className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed my-0.5 break-keep">
        {renderInline(line)}
      </p>
    );
  }

  if (inTable) flushTable();

  return (
    <div className={`prose-sm max-w-none space-y-0.5 text-xs ${className}`}>{renderedElements}</div>
  );
};
