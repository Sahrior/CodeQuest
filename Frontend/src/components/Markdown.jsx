import { Fragment } from "react";

// Tiny safe Markdown renderer (no dependencies, no innerHTML).
// Supports: # headings, paragraphs, - / 1. lists, ``` code blocks, `code`, **bold**, *italic*, $math$.

const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*\*|\$[^$\n]+\$)/g;

function renderInline(text, keyBase) {
  return text.split(INLINE).map((part, i) => {
    const key = `${keyBase}-${i}`;

    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={key} className="rounded bg-stone-100 px-1 py-0.5 font-mono text-[0.9em] text-stone-800">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    if (part.length > 2 && part.startsWith("$") && part.endsWith("$")) {
      return (
        <span key={key} className="font-serif italic">
          {part.slice(1, -1)}
        </span>
      );
    }

    return <Fragment key={key}>{part}</Fragment>;
  });
}

function parseBlocks(source) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    if (line.trim().startsWith("```")) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      i++; // closing fence
      blocks.push({ type: "code", text: code.join("\n") });
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
      i++;
      continue;
    }

    const bullet = /^\s*[-*]\s+/;
    const numbered = /^\s*\d+[.)]\s+/;
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const pattern = ordered ? numbered : bullet;
      const items = [];
      while (i < lines.length && pattern.test(lines[i])) items.push(lines[i++].replace(pattern, ""));
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    const paragraph = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^#{1,4}\s/.test(lines[i]) &&
      !bullet.test(lines[i]) &&
      !numbered.test(lines[i])
    ) {
      paragraph.push(lines[i++]);
    }
    blocks.push({ type: "paragraph", text: paragraph.join("\n") });
  }

  return blocks;
}

const HEADING_CLS = { 1: "text-xl", 2: "text-lg", 3: "text-base", 4: "text-sm" };

export default function Markdown({ children = "", className = "" }) {
  const blocks = parseBlocks(String(children));

  return (
    <div className={`space-y-3 text-[15px] leading-relaxed text-stone-800 ${className}`}>
      {blocks.map((block, index) => {
        const key = `b${index}`;

        if (block.type === "code") {
          return (
            <pre key={key} className="m-0 overflow-x-auto rounded-lg bg-stone-900 p-3 font-mono text-[13px] text-stone-100">
              {block.text}
            </pre>
          );
        }
        if (block.type === "heading") {
          return (
            <div key={key} className={`font-bold text-stone-900 ${HEADING_CLS[block.level]}`}>
              {renderInline(block.text, key)}
            </div>
          );
        }
        if (block.type === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List key={key} className={`m-0 space-y-1 pl-6 ${block.ordered ? "list-decimal" : "list-disc"}`}>
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item, `${key}-${i}`)}</li>
              ))}
            </List>
          );
        }

        return (
          <p key={key} className="m-0 whitespace-pre-line">
            {renderInline(block.text, key)}
          </p>
        );
      })}
    </div>
  );
}