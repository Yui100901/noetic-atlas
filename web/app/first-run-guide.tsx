import { tr } from '../shared/i18n/locale';
import { Plus, Upload } from 'lucide-react';
import { upgradeGuideHref } from '../shared/lib/feature-destinations';

export function FirstRunGuide() {
  return (
    <section className="card first-run-guide" aria-labelledby="first-run-guide-title">
      <h2 id="first-run-guide-title">{tr('开始第一次学习')}</h2>
      <p>{tr('导入已有的认知星图题库 ZIP，或自己写一道题。')}</p>
      <div className="dashboard-guide-actions">
        <a className="button primary" href="#/sharing">
          <Upload size={16} aria-hidden="true" />
          {tr('导入题库包')}
        </a>
        <a className="button" href="#/questions/new">
          <Plus size={16} aria-hidden="true" />
          {tr('自己建题')}
        </a>
      </div>
      <ol className="first-run-guide-steps">
        <li>
          {tr('新增题目进入待审核。')}{' '}<a href="#/questions/review">{tr('前往审核')}</a>
        </li>
        <li>{tr('审核通过后，回到知识总览，创建题集并开始练习。')}</li>
      </ol>
      <p className="first-run-guide-recovery">
        {tr('已有学习数据？')} <a href={upgradeGuideHref}>{tr('备份、升级与恢复')}</a>
      </p>
    </section>
  );
}
