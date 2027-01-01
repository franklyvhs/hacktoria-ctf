import type { ReactNode } from "react";

/**
 * Minimal markdown renderer for site content and write-ups.
 *
 * Supported syntax (enough for briefings, content pages and write-ups):
 *   ## Heading        -> h2 (rendered outside cards, per site convention)
 *   ### Heading       -> h3 (inside the following card)
 *   - item           -> bullet list
 *   1. item          -> numbered list
 *   **bold** *italic* `code` [text](/link) ![alt](/image)
 *
 * Paragraphs and lists that follow a heading are wrapped in one .card,
 * so editors get the site's dossier-panel look for free.
 */

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /!\[([^\]]*)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      nodes.push(<img key={`${keyPrefix}-img${i}`} src={match[2]} alt={match[1]} />);
    } else if (match[3] !== undefined) {
      nodes.push(<strong key={`${keyPrefix}-b${i}`}>{match[3]}</strong>);
    } else if (match[4] !== undefined) {
      nodes.push(<em key={`${keyPrefix}-i${i}`}>{match[4]}</em>);
    } else if (match[5] !== undefined) {
      nodes.push(<code key={`${keyPrefix}-c${i}`}>{match[5]}</code>);
    } else if (match[6] !== undefined) {
      nodes.push(
        <a key={`${keyPrefix}-a${i}`} href={match[7]}>
          {match[6]}
        </a>
      );
    }
    last = match.index + match[0].length;
    i += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

type Block =
  | { kind: "heading"; level: 2 | 3; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] };

function parseBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      blocks.push({ kind: "list", ordered: list.ordered, items: list.items });
      list = null;
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = line.match(/^(#{2,3})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "heading", level: heading[1].length === 2 ? 2 : 3, text: heading[2] });
      continue;
    }
    const bullet = line.match(/^[-*]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      if (!list || list.ordered) {
        flushList();
        list = { ordered: false, items: [] };
      }
      list.items.push(bullet[1]);
      continue;
    }
    const ordered = line.match(/^\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      if (!list || !list.ordered) {
        flushList();
        list = { ordered: true, items: [] };
      }
      list.items.push(ordered[1]);
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return blocks;
}

export default function Markdown({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  const output: ReactNode[] = [];
  let card: ReactNode[] = [];
  let cardIndex = 0;

  const flushCard = () => {
    if (card.length) {
      output.push(
        <section className="card" key={`card-${cardIndex}`}>
          {card}
        </section>
      );
      card = [];
      cardIndex += 1;
    }
  };

  blocks.forEach((block, i) => {
    if (block.kind === "heading") {
      flushCard();
      if (block.level === 2) {
        output.push(<h2 key={`h-${i}`}>{renderInline(block.text, `h${i}`)}</h2>);
      } else {
        card.push(<h3 key={`h-${i}`}>{renderInline(block.text, `h${i}`)}</h3>);
      }
      return;
    }
    if (block.kind === "paragraph") {
      card.push(<p key={`p-${i}`}>{renderInline(block.text, `p${i}`)}</p>);
      return;
    }
    const items = block.items.map((item, j) => (
      <li key={`li-${i}-${j}`}>{renderInline(item, `li${i}${j}`)}</li>
    ));
    card.push(
      block.ordered ? (
        <ol key={`ol-${i}`}>{items}</ol>
      ) : (
        <ul key={`ul-${i}`}>{items}</ul>
      )
    );
  });
  flushCard();

  return <>{output}</>;
}
