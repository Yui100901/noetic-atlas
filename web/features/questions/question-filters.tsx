import { tr } from '../../shared/i18n/locale';
import { useState } from 'react';
import { ChevronDown, Filter, RotateCcw } from 'lucide-react';
import { typeLabels } from '../../shared/i18n/labels';
import { qs } from '../../shared/lib/api';
import {
  emptyFilters,
  normalizeQuestionFilters,
  type Filters,
} from '../../shared/lib/learning-filters';
import { CategoryOptions, Field, SearchBox, useApp } from '../../shared/ui/components';
import { TagPicker } from '../../shared/ui/tag-picker';

// The library and paper editor share filter UI and query encoding. Shared
// normalizers remain the only source of defaults; this module owns no page state.
export { emptyFilters } from '../../shared/lib/learning-filters';
export type { Filters } from '../../shared/lib/learning-filters';

export function FiltersPanel({
  filters,
  onChange,
  compact = false,
  showCollection = true,
}: {
  filters: Filters;
  onChange: (filters: Filters) => void;
  compact?: boolean;
  showCollection?: boolean;
}) {
  const { bootstrap } = useApp();
  const [expanded, setExpanded] = useState(false);
  const set = (name: keyof Filters, value: any) =>
    onChange({ ...filters, [name]: value, ...(name === 'domainId' ? { categoryId: '' } : {}) });
  const count = Object.entries(filters).filter(
    ([key, value]) =>
      !['search', 'tagMode', ...(!showCollection ? ['collection'] : [])].includes(key) &&
      (Array.isArray(value) ? value.length : value),
  ).length;
  return (
    <div className={`filters-panel ${compact ? 'compact-filters' : ''}`}>
      <div className="filter-primary">
        <SearchBox value={filters.search} onChange={(value) => set('search', value)} />
        <label className="sr-only" htmlFor={`domain-${compact}`}>
          {tr('知识领域')}
        </label>
        <select
          id={`domain-${compact}`}
          value={filters.domainId}
          onChange={(event) => set('domainId', event.target.value)}
        >
          <option value="">{tr('所有领域')}</option>
          {bootstrap.domains.map((domain) => (
            <option key={domain.id} value={domain.id}>
              {domain.name}
            </option>
          ))}
        </select>
        <select
          aria-label={tr('分类')}
          value={filters.categoryId}
          onChange={(event) => set('categoryId', event.target.value)}
        >
          <option value="">{tr('所有分类（含子类）')}</option>
          <CategoryOptions
            categories={bootstrap.categories}
            domainId={filters.domainId || undefined}
          />
        </select>
        <button
          className={`button ${expanded ? 'active' : ''}`}
          onClick={() => setExpanded(!expanded)}
          type="button"
          aria-expanded={expanded}
        >
          <Filter size={15} />
          {tr('筛选')}
          {count > 0 && <span className="count-pill">{count}</span>}
          <ChevronDown size={14} />
        </button>
      </div>
      {expanded && (
        <div className="filter-expanded">
          <div className="filter-grid">
            <Field label={tr('题型')}>
              <select value={filters.type} onChange={(event) => set('type', event.target.value)}>
                <option value="">{tr('所有题型')}</option>
                {Object.entries(typeLabels).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tr('难度')}>
              <select
                value={filters.difficulty}
                onChange={(event) => set('difficulty', event.target.value)}
              >
                <option value="">{tr('所有难度')}</option>
                {[1, 2, 3, 4].map((value) => (
                  <option value={value} key={value}>
                    D{value} · {[tr('基础'), tr('应用'), tr('进阶'), tr('综合')][value - 1]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tr('深度')}>
              <select value={filters.depth} onChange={(event) => set('depth', event.target.value)}>
                <option value="">{tr('所有深度')}</option>
                {[1, 2, 3, 4].map((value) => (
                  <option value={value} key={value}>
                    L{value}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tr('常见度')}>
              <select
                value={filters.frequency}
                onChange={(event) => set('frequency', event.target.value)}
              >
                <option value="">{tr('所有常见度')}</option>
                <option value="0">{tr('未标常见度 / 不适用')}</option>
                <option value="3">{tr('F3 · 常见')}</option>
                <option value="2">{tr('F2 · 较少见')}</option>
                <option value="1">{tr('F1 · 拓展')}</option>
              </select>
            </Field>
            {showCollection && (
              <Field label={tr('内容属性')}>
                <select
                  value={filters.collection}
                  onChange={(event) => set('collection', event.target.value)}
                >
                  <option value="">{tr('通用 + 个人专项')}</option>
                  <option value="general">{tr('通用内容')}</option>
                  <option value="personal">{tr('个人专项')}</option>
                </select>
              </Field>
            )}
            <Field label={tr('发布状态')}>
              <select
                value={filters.status}
                onChange={(event) => set('status', event.target.value)}
              >
                <option value="">{tr('已发布')}</option>
                <option value="pending">{tr('待审核')}</option>
                <option value="draft">{tr('草稿')}</option>
                <option value="archived">{tr('已归档')}</option>
                <option value="all">{tr('全部状态')}</option>
              </select>
            </Field>
          </div>
          <div className="tag-filter">
            <TagPicker
              tags={bootstrap.tags}
              domains={bootstrap.domains}
              domainIds={filters.domainId ? [filters.domainId] : undefined}
              values={filters.tagIds}
              onChange={(value) => set('tagIds', value)}
            />
            <Field label={tr('多标签关系')}>
              <select
                value={filters.tagMode}
                onChange={(event) => set('tagMode', event.target.value)}
              >
                <option value="all">{tr('同时包含（AND）')}</option>
                <option value="any">{tr('满足其一（OR）')}</option>
              </select>
            </Field>
          </div>
          <div className="filter-footer">
            <div className="check-row">
              {(
                [
                  ['favorite', tr('仅收藏')],
                  ['wrong', tr('有错题记录')],
                  ['due', tr('已到复习日期')],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={filters[key]}
                    onChange={(event) => set(key, event.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </div>
            <button
              className="text-button"
              type="button"
              onClick={() => onChange({ ...emptyFilters })}
            >
              <RotateCcw size={13} />
              {tr('重置筛选')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
export function questionQuery(filters: Filters, page: number, pageSize = 20) {
  const selection = normalizeQuestionFilters(filters);
  return `/api/questions?${qs({ ...selection, page, pageSize, tagIds: selection.tagIds.join(',') })}`;
}
