import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Globe,
  Layers,
  Moon,
  RefreshCw,
  Search,
  Square,
} from 'lucide-react';
import type { TabGroupInfo, TabItem, UILanguage } from '../../core/types';
import { t } from '../../core/i18n';
import { extractDomain } from '../../core/textFragment';

interface TabPickerProps {
  lang: UILanguage;
  tabs: TabItem[];
  groups: Record<number, TabGroupInfo>;
  selectedIds: Set<number>;
  onToggleTab: (tabId: number) => void;
  onSelectIds: (ids: number[]) => void;
  onRefresh: () => void;
  loadingTabs: boolean;
}

const GROUP_DOT_COLORS: Record<string, string> = {
  grey: 'bg-slate-400',
  blue: 'bg-blue-500',
  red: 'bg-rose-500',
  yellow: 'bg-amber-400',
  green: 'bg-emerald-500',
  pink: 'bg-pink-500',
  purple: 'bg-violet-500',
  cyan: 'bg-cyan-500',
  orange: 'bg-orange-500',
};

export function TabPicker({
  lang,
  tabs,
  groups,
  selectedIds,
  onToggleTab,
  onSelectIds,
  onRefresh,
  loadingTabs,
}: TabPickerProps) {
  const [query, setQuery] = useState('');

  const supportedTabs = useMemo(() => tabs.filter((tab) => tab.supported), [tabs]);
  const highlightedSupported = useMemo(
    () => supportedTabs.filter((tab) => tab.highlighted),
    [supportedTabs],
  );

  const filteredTabs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tabs;
    return tabs.filter(
      (tab) =>
        tab.title.toLowerCase().includes(q) || tab.url.toLowerCase().includes(q),
    );
  }, [tabs, query]);

  const sections = useMemo(() => {
    const map = new Map<number, TabItem[]>();
    for (const tab of filteredTabs) {
      const gid = tab.groupId >= 0 ? tab.groupId : -1;
      const list = map.get(gid) ?? [];
      list.push(tab);
      map.set(gid, list);
    }

    const entries = Array.from(map.entries());
    // Show named tab groups first, ungrouped (-1) last
    entries.sort((a, b) => {
      if (a[0] === -1) return 1;
      if (b[0] === -1) return -1;
      return a[0] - b[0];
    });
    return entries;
  }, [filteredTabs]);

  const handleToggleGroup = (groupTabs: TabItem[]) => {
    const validIds = groupTabs.filter((tab) => tab.supported).map((tab) => tab.id);
    if (validIds.length === 0) return;
    const allSelected = validIds.every((id) => selectedIds.has(id));
    const next = new Set(selectedIds);
    for (const id of validIds) {
      if (allSelected) next.delete(id);
      else next.add(id);
    }
    onSelectIds(Array.from(next));
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            {t(lang, 'tabsHeader')}
          </h2>
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
            {t(lang, 'selectedSummary', {
              selected: selectedIds.size,
              supported: supportedTabs.length,
            })}
          </span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loadingTabs}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50"
          title={t(lang, 'refreshTabs')}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingTabs ? 'animate-spin' : ''}`} />
          <span>{t(lang, 'refreshTabs')}</span>
        </button>
      </div>

      {/* Search + Quick Selection Controls */}
      <div className="flex flex-col gap-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'searchTabsPlaceholder')}
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectIds(supportedTabs.map((tab) => tab.id))}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700"
          >
            {t(lang, 'selectAll')}
          </button>
          <button
            type="button"
            onClick={() => onSelectIds([])}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
          >
            {t(lang, 'clearAll')}
          </button>
          {highlightedSupported.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectIds(highlightedSupported.map((tab) => tab.id))}
              className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100"
            >
              <Layers className="h-3 w-3" />
              <span>
                {t(lang, 'selectHighlighted')} ({highlightedSupported.length})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Tab List */}
      <div className="max-h-[290px] overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {sections.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            {t(lang, 'noMatchingTabs')}
          </div>
        ) : (
          sections.map(([groupId, groupTabs]) => {
            const group = groupId >= 0 ? groups[groupId] : undefined;
            const showGroupHeader = sections.length > 1 || Boolean(group);
            const supportedInGroup = groupTabs.filter((tab) => tab.supported);
            const selectedInGroup = supportedInGroup.filter((tab) =>
              selectedIds.has(tab.id),
            ).length;

            return (
              <div key={groupId}>
                {showGroupHeader && (
                  <div className="flex items-center justify-between bg-slate-50/90 px-3 py-1.5 text-[11px] font-semibold text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          group ? GROUP_DOT_COLORS[group.color] ?? 'bg-slate-400' : 'bg-slate-300'
                        }`}
                      />
                      <span>{group ? group.title : t(lang, 'ungroupedTabs')}</span>
                      <span className="font-normal text-slate-400">
                        ({selectedInGroup}/{supportedInGroup.length})
                      </span>
                    </div>
                    {supportedInGroup.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleToggleGroup(groupTabs)}
                        className="text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        {selectedInGroup === supportedInGroup.length
                          ? t(lang, 'clearAll')
                          : t(lang, 'selectAll')}
                      </button>
                    )}
                  </div>
                )}

                <ul className="divide-y divide-slate-100">
                  {groupTabs.map((tab) => {
                    const checked = selectedIds.has(tab.id);
                    return (
                      <li key={tab.id}>
                        <button
                          type="button"
                          disabled={!tab.supported}
                          onClick={() => onToggleTab(tab.id)}
                          className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition ${
                            !tab.supported
                              ? 'cursor-not-allowed opacity-45'
                              : checked
                                ? 'bg-indigo-50/55 hover:bg-indigo-50'
                                : 'hover:bg-slate-50'
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-indigo-600" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-slate-300" />
                          )}

                          {tab.favIconUrl ? (
                            <img
                              src={tab.favIconUrl}
                              alt=""
                              className="h-4 w-4 shrink-0 rounded-sm object-contain"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <Globe className="h-4 w-4 shrink-0 text-slate-400" />
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-medium text-slate-800">
                              {tab.title}
                            </div>
                            <div className="truncate text-[11px] text-slate-400">
                              {extractDomain(tab.url)}
                            </div>
                          </div>

                          {tab.discarded && tab.supported && (
                            <span
                              className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
                              title="Sleeping tab — will use HTML fetch fallback"
                            >
                              <Moon className="h-2.5 w-2.5" />
                              {t(lang, 'discardedBadge')}
                            </span>
                          )}

                          {!tab.supported && (
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              {t(lang, 'unsupportedBadge')}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
