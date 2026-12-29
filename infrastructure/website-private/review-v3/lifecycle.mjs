// Ordinary resource lifecycle for the explicitly enabled disposable review only.
// The legacy Cluster implementation remains the default. Docker output and argv
// are never emitted by this module.
import assert from 'node:assert/strict';
const LABEL='exgym.founder.instance';
const ID=/^[a-f0-9]{64}$/;
const INSTANCE=/^[a-f0-9]{32}$/;
export function failure(stage,error){
  if(error instanceof ReviewFailure) {if(stage!==error.stage && !error.context)error.context=stage;return error;}
  return new ReviewFailure(stage, 'operation-failed', error);
}
export class ReviewFailure extends Error {
  constructor(stage,kind,error){
    super('Disposable review '+kind);this.stage=stage;this.kind=kind;this.context=null;
    this.status=Number.isInteger(error?.status)?error.status:null;
    this.signal=typeof error?.signal==='string' && /^SIG[A-Z0-9]+$/.test(error.signal)?error.signal:null;
  }
  diagnostic(){return {stage:this.stage,context:this.context,kind:this.kind,status:this.status,signal:this.signal};}
}
function guard(value,step){if(!value) throw new ReviewFailure(step,'identity-or-state-mismatch');}
function lines(value){return value?value.split('\n').map(s=>s.trim()).filter(Boolean):[];}
function same(a,b){return a.length===b.length && a.every((v,i)=>v===b[i]);}
function oneRecord(text,step){
  let a;try{a=JSON.parse(text);}catch(e){throw failure(step,e);}
  guard(Array.isArray(a)&&a.length===1,step);return a[0];
}
function exactNamed(text,name){return lines(text).map(line=>line.split(' ')).filter(x=>x[1]===name).map(x=>x[0]).sort();}
export class ReviewResources {
  constructor({id,image,docker,notice=()=>{}}){
    guard(INSTANCE.test(id)&&/^sha256:[a-f0-9]{64}$/.test(image),'resource-initialization');
    this.id=id;this.image=image;this.name='exgym-founder-'+id;this.volume=this.name+'-data';this.tag=LABEL+'='+id;
    this.docker=docker;this.notice=notice;this.blockedContainer=null;this.blockedNetwork=null;
  }
  call(step,...args){try{return this.docker(...args);}catch(e){throw failure(step,e);}}
  report(step,error){try{this.notice(step,error);}catch{/* Diagnostic sink must not replace a lifecycle error. */}}
  ownedVolume(required=true){
    const step='volume-identity';
    const named=lines(this.call(step,'volume','ls','-q','--filter','name='+this.volume)).filter(x=>x===this.volume);
    const tagged=lines(this.call(step,'volume','ls','-q','--filter','label='+this.tag));
    guard(same(named,tagged)&&named.length<=1,step);
    if(!named.length){guard(!required,step);return false;}
    const v=oneRecord(this.call(step,'volume','inspect',this.volume),step);
    guard(v.Name===this.volume&&v.Labels?.[LABEL]===this.id&&v.Driver==='local'&&v.Scope==='local'&&(!v.Options||Object.keys(v.Options).length===0),step);
    return true;
  }
  container(expected){
    const step='container-identity';
    const byTag=lines(this.call(step,'ps','-aq','--no-trunc','--filter','label='+this.tag)).sort();
    const byVolume=lines(this.call(step,'ps','-aq','--no-trunc','--filter','volume='+this.volume)).sort();
    const byName=exactNamed(this.call(step,'ps','-a','--no-trunc','--filter','name='+this.name,'--format','{{.ID}} {{.Names}}'),this.name);
    guard(same(byTag,byVolume)&&same(byTag,byName)&&byTag.length<=1,step);
    if(!byTag.length)return null;
    const id=byTag[0];guard(ID.test(id)&&(!expected||expected===id),step);
    this.ownedVolume();
    const c=oneRecord(this.call(step,'container','inspect',id),step);
    guard(c.Id===id&&c.Name==='/'+this.name&&c.Image===this.image&&c.Config?.Labels?.[LABEL]===this.id&&c.HostConfig?.AutoRemove===false&&!c.HostConfig?.Privileged,step);
    const mounts=c.Mounts;guard(Array.isArray(mounts)&&mounts.length===1&&mounts[0].Type==='volume'&&mounts[0].Name===this.volume&&mounts[0].Destination==='/var/lib/postgresql/data'&&mounts[0].RW===true,step);
    const network=c.HostConfig.NetworkMode,ports=c.HostConfig.PortBindings||{};
    guard(network==='none'||network===this.name,step);
    if(network==='none')guard(Object.keys(ports).length===0,step);
    else guard(Object.keys(ports).length===1&&Array.isArray(ports['5432/tcp'])&&ports['5432/tcp'].length===1&&ports['5432/tcp'][0].HostIp==='127.0.0.1',step);
    return c;
  }
  network(expected){
    const step='network-identity';
    const tagged=lines(this.call(step,'network','ls','-q','--no-trunc','--filter','label='+this.tag)).sort();
    const named=exactNamed(this.call(step,'network','ls','--no-trunc','--filter','name='+this.name,'--format','{{.ID}} {{.Name}}'),this.name);
    guard(same(tagged,named)&&tagged.length<=1,step);
    if(!tagged.length)return null;
    const id=tagged[0];guard(ID.test(id)&&(!expected||expected===id),step);
    const n=oneRecord(this.call(step,'network','inspect',id),step);
    guard(n.Id===id&&n.Name===this.name&&n.Labels?.[LABEL]===this.id&&n.Driver==='bridge'&&n.Scope==='local'&&n.Options?.['com.docker.network.bridge.enable_icc']==='false',step);
    return n;
  }
  beforeStart(owner){
    this.ownedVolume();guard(!this.container(owner.container)&&!this.network(owner.network),'start-resource-absence');
  }
  afterStart(owner,offline){
    const c=this.container(owner.container),n=this.network(owner.network);
    guard(c&&c.State?.Running===true&&(offline?!n:n&&same(Object.keys(n.Containers||{}),[c.Id])),'start-owned-resources');
  }
  removeStopped(owner,c,{cleanup,graceful}){
    guard(c.State?.Running===false&&['exited','dead'].includes(c.State.Status),'container-stopped');
    if(!cleanup)guard(graceful&&c.State.Status==='exited'&&c.State.ExitCode===0&&c.State.OOMKilled===false,'container-graceful-exit');
    try{this.call('container-remove','container','rm',c.Id);}catch(e){
      let remaining;try{remaining=this.container(c.Id);}catch(observation){this.blockedContainer=c.Id;this.report('container-remove-observation-failed',observation);throw e;}
      if(remaining){this.blockedContainer=c.Id;throw e;}
      owner.container=null;this.report('container-remove-absence-confirmed',e);return;
    }
    guard(!this.container(c.Id),'container-removal-confirmation');owner.container=null;
  }
  stop(owner,{cleanup=false,allowAbsent=false}={}){
    let c=this.container(owner.container);
    const attachedNetwork=this.network(owner.network);
    if(c)guard(c.HostConfig.NetworkMode==='none'?!attachedNetwork:attachedNetwork&&Object.keys(attachedNetwork.Containers||{}).every(id=>id===c.Id),'stop-network-identity');
    // Normal stop must observe the exact live container and normal process exit.
    // A resource already gone is reconciled only for failure cleanup, not restart acceptance.
    if(!c){
      guard(cleanup||(allowAbsent&&!owner.container&&!owner.network&&!this.network(null)),'controlled-stop-missing');
      owner.container=null;
    }else{
      guard(this.blockedContainer!==c.Id,'previous-container-operation-unconfirmed');
      if(!cleanup)guard(owner.container===c.Id&&c.State?.Running===true,'controlled-stop-running');
      if(c.State?.Running===true){
        const id=c.Id;
        try{this.call('container-stop','stop','--timeout','30',id);}catch(e){
          let remaining;try{remaining=this.container(id);}catch(observation){this.blockedContainer=id;this.report('container-stop-observation-failed',observation);throw e;}
          if(remaining){this.blockedContainer=id;throw e;}
          owner.container=null;this.report('container-stop-absence-confirmed',e);
          if(!cleanup)throw e;
          c=null;
        }
        if(c){
          c=this.container(id);
          if(!c){owner.container=null;guard(cleanup,'controlled-stop-unproven');}
        }
      }
      if(c)this.removeStopped(owner,c,{cleanup,graceful:!cleanup});
    }
    guard(!this.container(owner.container),'container-absence-confirmation');
    const n=this.network(owner.network);
    if(n){
      guard(this.blockedNetwork!==n.Id&&Object.keys(n.Containers||{}).length===0,'network-detached');
      try{this.call('network-remove','network','rm',n.Id);}catch(e){
        let remaining;try{remaining=this.network(n.Id);}catch(observation){this.blockedNetwork=n.Id;this.report('network-remove-observation-failed',observation);throw e;}
        if(remaining){this.blockedNetwork=n.Id;throw e;}
        this.report('network-remove-absence-confirmed',e);
      }
      guard(!this.network(n.Id),'network-removal-confirmation');
    }
    owner.network=null;
    guard(!this.network(null),'network-absence-confirmation');
  }
  retain(owner){this.stop(owner,{cleanup:true});this.ownedVolume(false);}
  dispose(owner){
    this.stop(owner,{cleanup:false,allowAbsent:true});
    guard(!this.container(null)&&!this.network(null),'disposal-resource-absence');
    guard(owner.created===true&&this.ownedVolume(),'disposal-volume-identity');
    try{this.call('volume-remove','volume','rm',this.volume);}catch(e){
      let remaining;try{remaining=this.ownedVolume(false);}catch(observation){this.report('volume-remove-observation-failed',observation);throw e;}
      if(remaining)throw e;
      this.report('volume-remove-absence-confirmed',e);
    }
    guard(!this.ownedVolume(false),'volume-removal-confirmation');owner.created=false;
  }
}

// Keep primary failure and cleanup failure separate; remove coordination marker
// only when the reviewed operation and its own cleanup both completed.
export function finishReview({primary,cleanup,removeLock,report,stage}){
  let cleanupError;
  try{cleanup(Boolean(primary));}catch(e){cleanupError=failure(stage,e);try{report(cleanupError);}catch{/* Preserve the actual cleanup error. */}}
  if(primary) throw primary;
  if(cleanupError) throw cleanupError;
  try{removeLock();}catch(e){const err=failure(stage,e);try{report(err);}catch{/* Preserve the actual lock error. */}throw err;}
}
export function assignRestart(installOwner, old, make){
  assert(old.created===true,'disposable volume must already be owned');
  const next=make(old.id);next.created=true;installOwner(next);return next;
}
