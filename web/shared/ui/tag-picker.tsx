import { tr } from '../i18n/locale';
import type { Domain, Tag } from '../../../shared/models/types';
import { MultiSelect } from './components';

export const tagKindLabels = { get topic() { return tr('知识主题'); }, get method() { return tr('思维与应用'); }, get custom() { return tr('自定义'); } };
export function tagOptions(tags: Tag[], domains: Domain[], domainIds?: string[], selected: string[] = []) {
  return tags.filter(tag => !tag.domainId || domainIds === undefined || domainIds.includes(tag.domainId) || selected.includes(tag.id)).map(tag => ({
    id: tag.id,
    name: `${tag.domainId ? domains.find(domain => domain.id === tag.domainId)?.name || tr('领域') : tr('通用')} · ${tag.name}${tag.domainId && domainIds !== undefined && !domainIds.includes(tag.domainId) ? tr('（领域不匹配）') : ''}`,
  }));
}
export function TagPicker({ label = tr('知识标签'), tags, domains, domainIds, values, onChange }: { label?: string; tags: Tag[]; domains: Domain[]; domainIds?: string[]; values: string[]; onChange: (values: string[]) => void }) {
  const mismatched = tags.some(tag => values.includes(tag.id) && tag.domainId && domainIds !== undefined && !domainIds.includes(tag.domainId));
  return <div className="scoped-tag-picker"><MultiSelect label={label} options={tagOptions(tags, domains, domainIds, values)} values={values} onChange={onChange} />{mismatched && <p className="danger-text" role="status">{tr('已选标签与所属分类领域不匹配，请调整分类或移除对应标签。')}</p>}</div>;
}
