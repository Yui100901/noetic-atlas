import { tr } from '../../shared/i18n/locale';
import { useEffect, useRef, useState } from 'react';
import type { PaperDraft, PaperDraftState } from '../../../shared/practice/paper-drafts';
import { ApiError, idPath, localDate, request, send } from '../../shared/lib/api';
import { ErrorNotice, Loading, Modal } from '../../shared/ui/components';

export function usePaperDraft({context,state,restore,delay,maximum,ready=true}:{context:string;state:PaperDraftState;restore:(state:PaperDraftState)=>void;delay:number;maximum:number;ready?:boolean}) {
  const [choices,setChoices]=useState<PaperDraft[]|null>(null),[initialized,setInitialized]=useState(false),[error,setError]=useState(''),[saving,setSaving]=useState(false),[savedAt,setSavedAt]=useState('');
  const [conflict,setConflict]=useState(false);
  const report=(err:unknown)=>{
    if(err instanceof ApiError && (err.code==='PAPER_DRAFT_VERSION_CONFLICT'||err.status===404))setConflict(true);
    setError((err as Error).message);
  };
  const refreshDrafts=async()=>{
    setSaving(true);
    try {
      const drafts = await request<PaperDraft[]>(`/api/paper-drafts?context=${encodeURIComponent(context)}`);
      setChoices(drafts);
    } catch(err) {report(err);} finally {setSaving(false);}
  };
  const selected=useRef<PaperDraft|null>(null),snapshot=useRef(state),baseline=useRef(''),disabled=useRef(false),chain=useRef(Promise.resolve()),restoreRef=useRef(restore),alive=useRef(true);
  snapshot.current=state;restoreRef.current=restore;
  const serial=JSON.stringify(state);
  useEffect(()=>{
    if(!ready)return; const controller=new AbortController();
    void Promise.resolve().then(()=>{
    if(controller.signal.aborted)return;
    return request<PaperDraft[]>(`/api/paper-drafts?context=${encodeURIComponent(context)}`,{signal:controller.signal}).then(items=>{
      if(controller.signal.aborted)return;
      baseline.current=JSON.stringify(snapshot.current);
      if(items.length)setChoices(items); else setInitialized(true);
    }).catch(err=>{if(!controller.signal.aborted)setError(err.message);});
    });
    return ()=>controller.abort();
  },[context,ready]);
  const meaningful=(value:PaperDraftState)=>Boolean(value.title.trim()||value.description.trim()||value.gradingRequirements?.trim()||Object.keys(value.questionGradingRequirements||{}).length||value.previewQuestionIds?.length||value.questionIds.length);
  const save=()=>{
    const run=async()=>{
      const current=snapshot.current,key=JSON.stringify(current);
      if(disabled.current||!meaningful(current)||key===baseline.current)return;
      if(alive.current){setSaving(true);setError('');}
      try {
        const previous=selected.current;
        const draft=await send<PaperDraft>(previous?`/api/paper-drafts/${idPath(previous.id)}`:'/api/paper-drafts',previous?'PUT':'POST',previous?{expectedUpdatedAt:previous.updatedAt,state:current}:{context,state:current});
        selected.current=draft;baseline.current=key;
        if(alive.current)setSavedAt(draft.updatedAt);
      } catch(err) {if(alive.current)report(err);throw err;} finally{if(alive.current)setSaving(false);}
    };
    chain.current=chain.current.catch(()=>{}).then(run);return chain.current;
  };
  const saveRef=useRef(save);saveRef.current=save;
  useEffect(()=>{if(!initialized)return;const timer=setTimeout(()=>{void saveRef.current().catch(()=>{});},delay);return()=>clearTimeout(timer);},[serial,initialized,delay]);
  useEffect(()=>{
    alive.current=true;
    const before=(event:BeforeUnloadEvent)=>{if(!disabled.current&&initialized&&meaningful(snapshot.current)&&JSON.stringify(snapshot.current)!==baseline.current){event.preventDefault();event.returnValue='';void saveRef.current().catch(()=>{});}};
    window.addEventListener('beforeunload',before);
    return()=>{alive.current=false;window.removeEventListener('beforeunload',before);if(initialized)void saveRef.current().catch(()=>{});};
  },[initialized]);
  const publish=async<T,>(write:(draft?:{id:string;expectedUpdatedAt:string})=>Promise<T>)=>{
    // Stop queued autosaves and wait for any write already in flight. The API
    // consumes this revision together with the paper, never via a later DELETE.
    disabled.current=true;
    await chain.current.catch(()=>{});
    const draft=selected.current;
    try {
      const result=await write(draft?{id:draft.id,expectedUpdatedAt:draft.updatedAt}:undefined);
      selected.current=null;
      return result;
    } catch(err) {
      disabled.current=false;
      if(err instanceof ApiError && err.code==='PAPER_DRAFT_VERSION_CONFLICT')report(err);
      else void saveRef.current().catch(()=>{});
      throw err;
    }
  };
  const choose=(draft?:PaperDraft)=>{
    if(draft && initialized && !confirm(tr('载入选中的草稿会替换当前页面的内容。确认继续？')))return;
    if(draft){selected.current=draft;baseline.current=JSON.stringify(draft.state);restoreRef.current(draft.state);setSavedAt(draft.updatedAt);}
    else {selected.current=null;baseline.current=JSON.stringify(snapshot.current);setSavedAt('');}
    setConflict(false);
    setChoices(null);setInitialized(true);setError('');
  };
  const remove=async(draft:PaperDraft)=>{if(!confirm(tr('删除组题草稿「{0}」？', draft.state.title||tr('未命名组题'))))return;setSaving(true);setError('');try{await send(`/api/paper-drafts/${idPath(draft.id)}`,'DELETE',{expectedUpdatedAt:draft.updatedAt});setChoices(old=>old?.filter(item=>item.id!==draft.id)||[]);}catch(err){report(err);if(err instanceof ApiError&&err.code==='PAPER_DRAFT_VERSION_CONFLICT')await refreshDrafts();}finally{setSaving(false);}};
  const picker=choices&&<Modal title={tr('继续组题草稿')} onClose={()=>{if(!saving){if(initialized)setChoices(null);else choose();}}}><p>{tr('发现{0}份组题草稿（最多保留最近{1}份）。选择后会继续覆盖同一份草稿，也可以从当前空白表单新建。', choices.length, maximum)}</p>{error&&<ErrorNotice message={error}/>}<div className="authoring-draft-choices">{choices.map(draft=><div key={draft.id} className="authoring-draft-choice"><button type="button" className="button" disabled={saving} onClick={()=>choose(draft)}><strong>{draft.state.title||tr('未命名组题')}</strong><span>{tr('{0}{1}道已选题 · {2}', draft.state.practiceKind === 'vocabulary' ? tr('词汇题集 · ') : '', draft.state.questionIds.length, localDate(draft.updatedAt))}</span></button><button type="button" className="text-button danger-text" disabled={saving} onClick={()=>void remove(draft)}>{tr('删除此草稿')}</button></div>)}</div><button type="button" className="button primary" disabled={saving} onClick={()=>choose()}>{initialized?tr('保留当前内容，独立组题'):tr('重新组题')}</button></Modal>;
  return { initialized, picker, publish, saveNow:save, status:<div className="authoring-draft-status" role="status">{conflict&&<button type="button" className="button" disabled={saving} onClick={()=>void refreshDrafts()}>{tr('重新选择组题草稿')}</button>}{error?<ErrorNotice message={tr('组题草稿未保存：{0}', error)} retry={()=>{if(initialized)void save().catch(()=>{});else window.location.reload();}}/>:!initialized&&!choices?<Loading text={tr('正在检查组题草稿…')}/>:saving?tr('正在保存组题草稿…'):savedAt?tr('组题草稿已保存 {0}', localDate(savedAt)):tr('组题过程自动保存，最多保留{0}份最近草稿。', maximum)}</div> };
}
