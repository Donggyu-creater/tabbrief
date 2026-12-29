export interface ExportBriefPayload {
  title: string;
  createdAt?: string;
  tabCount: number;
  brief: {
    tldr: string;
    recommendations: Array<{ scenario: string; pick: string; reason: string }>;
    keyTradeoffs: string[];
  };
  columns: Array<{ id: string; label: string }>;
  rows: Array<{
    entityName: string;
    sourceTitle: string;
    sourceUrl: string;
    cells: Record<
      string,
      { value: string; citationQuote?: string; highlightUrl?: string } | undefined
    >;
  }>;
}

interface NotionRichText {
  type: 'text';
  text: {
    content: string;
    link?: { url: string } | null;
  };
  annotations?: {
    bold?: boolean;
    italic?: boolean;
    color?: string;
  };
}

function rt(
  content: string,
  opts?: { bold?: boolean; url?: string; color?: string },
): NotionRichText {
  const safeContent = content.slice(0, 1800) || '—';
  const validUrl = opts?.url && /^https?:\/\//i.test(opts.url) ? opts.url : undefined;
  return {
    type: 'text',
    text: {
      content: safeContent,
      ...(validUrl ? { link: { url: validUrl } } : {}),
    },
    ...(opts?.bold || opts?.color
      ? {
          annotations: {
            ...(opts.bold ? { bold: true } : {}),
            ...(opts.color ? { color: opts.color } : {}),
          },
        }
      : {}),
  };
}

/**
 * Converts a TabBrief BriefResult into a Notion API `POST /v1/pages` request body
 * with Callout (TL;DR), Bulleted recommendations/trade-offs, Native Notion Table, and clickable #:~:text= citations.
 */
export function buildNotionCreatePageBody(
  brief: ExportBriefPayload,
  parentPageId: string,
): Record<string, unknown> {
  const children: Array<Record<string, unknown>> = [];

  // 1. TL;DR Callout
  if (brief.brief.tldr) {
    children.push({
      object: 'block',
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '💡' },
        color: 'blue_background',
        rich_text: [
          rt('TL;DR: ', { bold: true }),
          rt(brief.brief.tldr),
        ],
      },
    });
  }

  // 2. Recommendations
  if (brief.brief.recommendations.length > 0) {
    children.push({
      object: 'block',
      type: 'heading_2',
      heading_2: { rich_text: [rt('Best Picks by Scenario')] },
    });
    for (const rec of brief.brief.recommendations.slice(0, 8)) {
      children.push({
        object: 'block',
        type: 'bulleted_list_item',
        bulleted_list_item: {
          rich_text: [
            rt(`${rec.scenario}: `, { bold: true }),
            rt(rec.pick, { bold: true, color: 'blue' }),
            ...(rec.reason ? [rt(` — ${rec.reason}`)] : []),
          ],
        },
      });
    }
  }

  // 3. Key Trade-offs
  if (brief.brief.keyTradeoffs.length > 0) {
    children.push({
      object: 'block',
      type: 'heading_2',
      heading_2: { rich_text: [rt('Key Trade-offs')] },
    });
    for (const item of brief.brief.keyTradeoffs.slice(0, 8)) {
      children.push({
        object: 'block',
        type: 'bulleted_list_item',
        bulleted_list_item: { rich_text: [rt(item)] },
      });
    }
  }

  // 4. Native Notion Comparison Table
  const cols = brief.columns.slice(0, 8);
  const tableWidth = cols.length + 1;
  const headerCells: NotionRichText[][] = [
    [rt('Option / Source', { bold: true })],
    ...cols.map((c) => [rt(c.label, { bold: true })]),
  ];

  const dataRows = brief.rows.slice(0, 40).map((row) => {
    const firstCol: NotionRichText[] = [
      rt(row.entityName, { bold: true, url: row.sourceUrl }),
    ];
    const valueCols: NotionRichText[][] = cols.map((col) => {
      const cell = row.cells[col.id];
      const parts: NotionRichText[] = [rt(cell?.value || '—')];
      if (cell?.citationQuote && cell?.highlightUrl) {
        parts.push(rt(' '));
        parts.push(rt('[↗]', { url: cell.highlightUrl, color: 'blue' }));
      }
      return parts;
    });

    return {
      object: 'block',
      type: 'table_row',
      table_row: { cells: [firstCol, ...valueCols] },
    };
  });

  children.push({
    object: 'block',
    type: 'heading_2',
    heading_2: { rich_text: [rt('Comparison Matrix')] },
  });

  children.push({
    object: 'block',
    type: 'table',
    table: {
      table_width: tableWidth,
      has_column_header: true,
      has_row_header: true,
      children: [
        {
          object: 'block',
          type: 'table_row',
          table_row: { cells: headerCells },
        },
        ...dataRows,
      ],
    },
  });

  // 5. Sources
  if (brief.rows.length > 0) {
    children.push({
      object: 'block',
      type: 'heading_3',
      heading_3: { rich_text: [rt('Sources')] },
    });
    for (const row of brief.rows.slice(0, 30)) {
      children.push({
        object: 'block',
        type: 'numbered_list_item',
        numbered_list_item: {
          rich_text: [rt(row.sourceTitle || row.entityName, { url: row.sourceUrl })],
        },
      });
    }
  }

  return {
    parent: { page_id: parentPageId },
    icon: { type: 'emoji', emoji: '🗂️' },
    properties: {
      title: {
        title: [rt(brief.title || `TabBrief (${brief.tabCount} tabs)`)],
      },
    },
    children: children.slice(0, 95),
  };
}
