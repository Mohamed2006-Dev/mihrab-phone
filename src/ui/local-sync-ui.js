function mihrabConfirm(message, options = {}) {
  return new Promise((resolve) => {
    const t = (text) => (window.mihrabLocale?.localize ? window.mihrabLocale.localize(text) : text);
    const dialog = document.createElement('dialog');
    dialog.className = 'mihrab-confirm-dialog';
    dialog.dir = document.documentElement.dir || 'rtl';
    if (options.danger) dialog.dataset.tone = 'danger';

    const head = document.createElement('div');
    head.className = 'mihrab-confirm-head';
    const icon = document.createElement('span');
    icon.className = 'mihrab-confirm-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = options.danger
      ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4m0 4h.01"/></svg>'
      : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4m0 4h.01"/></svg>';
    const title = document.createElement('h3');
    title.className = 'mihrab-confirm-title';
    title.textContent = options.title || t('تأكيد الإجراء');
    head.append(icon, title);

    const body = document.createElement('p');
    body.className = 'mihrab-confirm-body';
    body.textContent = message;

    const actions = document.createElement('div');
    actions.className = 'mihrab-confirm-actions';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.textContent = options.cancelText || t('إلغاء');
    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'btn ' + (options.danger ? 'btn-danger' : 'btn-primary');
    confirmBtn.textContent = options.confirmText || t('تأكيد');
    actions.append(cancelBtn, confirmBtn);

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(value);
    };
    cancelBtn.addEventListener('click', () => finish(false));
    confirmBtn.addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) finish(false); });

    dialog.append(head, body, actions);
    document.body.append(dialog);
    dialog.showModal();
    cancelBtn.focus();
  });
}
window.mihrabConfirm = mihrabConfirm;

function bindLocalSync() {
  const panel=document.getElementById('data-settings-section-panel-sync');
  const message=panel.querySelector('[data-sync-message]');
  const content=panel.querySelector('[data-sync-content]');
  const mobile=Boolean(window.MihrabLocalSync);
  const api=mobile?window.MihrabLocalSync:window.mihrabApi;
  const protocolMessage=()=>window.mihrabLocale.t('sync.protocolMismatch');
  let mismatchShown=false;
  function showProtocolWarning(state){
    const blocked=Boolean(state.protocolMismatch||state.links?.some(peer=>peer.protocolMismatch));
    if(blocked&&!mismatchShown){
      mismatchShown=true;
      showOperationResultModal({
        success:false,
        title:'حصل خطأ',
        summary:protocolMessage(),
      });
    }
    if(!blocked)mismatchShown=false;
  }
  let renderTimer=null;
  let busy=false;
  let approval=null;
  function stopApproval(){
    if(approval)clearTimeout(approval.timer);
    approval=null;
  }
  function waitForApproval(){
    if(approval)return;
    const session={timer:null,deadline:Date.now()+10*60*1000};
    approval=session;
    showSuccessFeedback('بانتظار موافقة الحاسوب.');
    async function poll(){
      if(approval!==session)return;
      try{
        const result=await api.syncFinish();
        if(approval!==session)return;
        if(result.waiting){session.timer=setTimeout(poll,1400);return;}
        stopApproval();
        await render();
        showSuccessFeedback('تم ربط الهاتف بالحاسوب.');
      }catch(error){
        if(approval!==session)return;
        if(error.retryable&&Date.now()<session.deadline){
          session.timer=setTimeout(poll,1800);
          return;
        }
        stopApproval();
        await api.syncCancel();
        await render();
        showSuccessFeedback(error.code==='protocol_version'?protocolMessage():error.message);
      }
    }
    session.timer=setTimeout(poll,0);
  }
  const devices=document.getElementById('sync-device-dialog');
  const deviceList=devices.querySelector('[data-sync-devices]');
  const deviceStatus=devices.querySelector('[data-sync-device-status]');
  let editDirection;
  let editingDevice=false;
  let stream=null;
  let scanFrame=0;
  let cameraGeneration=0;
  let pairingSelect=null;
  const codePrefix='mihrab1.';
  const isInvite=raw=>{
    try {
      const invite=JSON.parse(raw);
      return invite.version===1 && invite.port===17777 &&
        /^[A-Za-z0-9_-]{43}$/.test(invite.invitation||'') &&
        /^[a-f0-9]{64}$/.test(invite.pin||'');
    } catch { return false; }
  };
  const encodeInvite=raw=>codePrefix+btoa(raw).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const decodeInvite=code=>{
    const value=code.replace(/[\s\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g,'');
    if(!/^mihrab1\.[A-Za-z0-9_-]{1,700}$/.test(value))throw Error('رمز الربط النصي غير صالح.');
    try{return atob(value.slice(codePrefix.length).replace(/-/g,'+').replace(/_/g,'/'));}
    catch{throw Error('رمز الربط النصي غير صالح.');}
  };
  function showSelect(label,options){
    if(!pairingSelect){
      pairingSelect=document.createElement('select');
      pairingSelect.id='local-sync-select';
      pairingSelect.className='select-field';
      pairingSelect.setAttribute('aria-label',label);
      content.append(pairingSelect);
      installCustomSelect(pairingSelect);
    }
    const selected=pairingSelect.value;
    pairingSelect.replaceChildren(...options.map(([value,text])=>new Option(text,value)));
    if(options.some(([value])=>value===selected))pairingSelect.value=selected;
    content.append(pairingSelect.closest('.custom-select'));
    customSelects.get(pairingSelect)?.sync();
    return pairingSelect;
  }
  const scanner=mobile?document.getElementById('sync-camera-dialog'):null;
  const cameraView=scanner?.querySelector('.sync-camera-view');
  const camera=scanner?.querySelector('video');
  const overlayCanvas=scanner?.querySelector('.sync-camera-overlay');
  const cameraStatus=scanner?.querySelector('[data-sync-camera-status]');
  let invalidFlashTimer=0;
  let showAddAnother=false;
  scanner?.addEventListener('close',stopCamera);
  const labels={channels:'القنوات',reminders:'التذكيرات',wird:'الأوراد والتقدّم',settings:'اللغة والمظهر',location:'الموقع الدقيق'};
  const shortLabels={channels:'القنوات',reminders:'التذكيرات',wird:'الأوراد',settings:'المظهر',location:'الموقع'};
  const directions={'phone-to-desktop':'من الهاتف إلى الحاسوب','desktop-to-phone':'من الحاسوب إلى الهاتف','two-way':'مزامنة تبادلية'};
  function button(label,action,style='btn-secondary'){
    const node=document.createElement('button');
    node.type='button';node.className='btn '+style;node.textContent=label;
    node.onclick=()=>run(action);return node;
  }
  // Clean two-part device card: header (icon, device name + live pill, direction/status, actions) + hairline synced items strip.
  function deviceCard(name,{online,direction,groups,status,conflict,hint,kind,actions}){
    const card=document.createElement('div');card.className='local-sync-device';if(online)card.dataset.online='';
    const head=document.createElement('div');head.className='local-sync-device-head';
    const icon=document.createElement('span');icon.className='local-sync-device-icon';icon.setAttribute('aria-hidden','true');
    icon.innerHTML=kind==='desktop'?'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h18v12H3zM8 20h8M12 16v4"/></svg>':'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/></svg>';
    const info=document.createElement('div');info.className='local-sync-device-info';
    const titleRow=document.createElement('div');titleRow.className='local-sync-device-title-row';
    const title=document.createElement('p');title.className='local-sync-device-name';title.dir='auto';title.textContent=name;
    const statusPill=document.createElement('span');statusPill.className='local-sync-status-pill';
    statusPill.textContent=online?'متصل':'غير متصل';
    titleRow.append(title,statusPill);
    const sub=document.createElement('p');sub.className='local-sync-device-sub';
    const parts=[];
    if(direction)parts.push(direction);
    if(status)parts.push(status);
    sub.textContent=parts.join(' · ');
    if(conflict){
      const tag=document.createElement('span');tag.className='sync-conflict-tag';tag.textContent=(parts.length?' · ':'')+conflict;
      sub.append(tag);
    }
    info.append(titleRow,sub);
    head.append(icon,info);
    if(actions){actions.classList.add('local-sync-device-actions');head.append(actions);}
    card.append(head);
    if(groups?.length){
      const row=document.createElement('div');row.className='local-sync-device-groups';
      const label=document.createElement('span');label.className='local-sync-groups-label';label.textContent='المُزامَن:';
      row.append(label);
      for(const group of groups){
        const c=document.createElement('span');c.className='local-sync-chip';c.textContent=group;row.append(c);
      }
      card.append(row);
    }
    if(hint){const h=document.createElement('p');h.className='local-sync-device-hint';h.textContent=hint;card.append(h);}
    return card;
  }
  function note(text){
    const p=document.createElement('p');p.textContent=text;return p;
  }
  async function run(action){
    if(busy)return;
    busy=true;message.textContent='';deviceStatus.textContent='';
    try{await action();}
    catch(error){(devices.open?deviceStatus:message).textContent=error.code==='protocol_version'?protocolMessage():error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/,'');}
    finally{busy=false;}
  }
  function clearScannerOverlay(){
    if(!overlayCanvas)return;
    const ctx=overlayCanvas.getContext('2d');
    if(ctx)ctx.clearRect(0,0,overlayCanvas.width,overlayCanvas.height);
  }
  function drawDetectionBox(loc,frameMeta,valid){
    if(!overlayCanvas||!camera||!loc)return;
    const rect=camera.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    const cw=Math.round(rect.width*dpr),ch=Math.round(rect.height*dpr);
    if(overlayCanvas.width!==cw||overlayCanvas.height!==ch){overlayCanvas.width=cw;overlayCanvas.height=ch;}
    const ctx=overlayCanvas.getContext('2d');
    if(!ctx)return;
    ctx.clearRect(0,0,cw,ch);
    const vw=frameMeta.vw,vh=frameMeta.vh;
    const coverScale=Math.max(rect.width/vw,rect.height/vh);
    const offsetX=(rect.width-vw*coverScale)/2;
    const offsetY=(rect.height-vh*coverScale)/2;
    const mapPoint=pt=>{
      const vx=frameMeta.sx+pt.x/frameMeta.scale;
      const vy=frameMeta.sy+pt.y/frameMeta.scale;
      return {x:(vx*coverScale+offsetX)*dpr,y:(vy*coverScale+offsetY)*dpr};
    };
    const pts=[loc.topLeftCorner,loc.topRightCorner,loc.bottomRightCorner,loc.bottomLeftCorner].map(mapPoint);
    ctx.save();
    ctx.lineJoin='round';
    ctx.lineCap='round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x,pts[0].y);
    for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);
    ctx.closePath();
    ctx.fillStyle=valid?'rgba(79, 209, 139, 0.22)':'rgba(239, 108, 93, 0.20)';
    ctx.fill();
    ctx.lineWidth=3.5*dpr;
    ctx.strokeStyle=valid?'#4fd18b':'#ef6c5d';
    ctx.shadowColor=valid?'rgba(79, 209, 139, 0.8)':'rgba(239, 108, 93, 0.8)';
    ctx.shadowBlur=12*dpr;
    ctx.stroke();
    ctx.restore();
  }
  function stopCamera(){
    cameraGeneration++;
    cancelAnimationFrame(scanFrame);
    clearTimeout(invalidFlashTimer);
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    if(camera)camera.srcObject=null;
    clearScannerOverlay();
    if(cameraView)cameraView.dataset.scanState='scanning';
  }
  function makeChoices(selected=[],compact=false){
    const box=document.createElement(compact?'div':'fieldset');
    if(compact){
      box.className='sync-options-group';
    }else{
      const legend=document.createElement('legend');legend.textContent='البيانات التي ستتزامن';box.append(legend);
    }
    for(const [value,label] of Object.entries(labels)){
      const row=document.createElement('label');row.className='settings-switch';
      const check=document.createElement('input');check.type='checkbox';check.value=value;
      check.checked=selected.includes(value);check.setAttribute('role','switch');
      const span=document.createElement('span');span.textContent=label;
      row.append(span,check);box.append(row);
    }
    return box;
  }
  function bindLocationChoice(select,choices){
    const location=choices.querySelector('input[value="location"]');
    const update=()=>{
      const allowed=select.value!=='desktop-to-phone';
      location.closest('label').hidden=!allowed;
      location.disabled=!allowed;
      if(!allowed)location.checked=false;
    };
    update();
    return update;
  }
  function editDevice(peer,state){
    editingDevice=true;
    deviceList.replaceChildren(note((window.mihrabLocale?.fragment('تعديل اتصال ') ?? 'تعديل اتصال ')+peer.host));
    if(!editDirection){
      editDirection=document.createElement('select');
      editDirection.id='sync-edit-direction';
      editDirection.className='select-field';
      editDirection.setAttribute('aria-label','اتجاه الربط');
      deviceList.append(editDirection);
      installCustomSelect(editDirection);
    }
    editDirection.replaceChildren(...Object.entries(directions)
      .filter(([value])=>state.links.length<=1||value==='phone-to-desktop')
      .map(([value,label])=>new Option(label,value)));
    editDirection.value=peer.link.direction;
    deviceList.append(editDirection.closest('.custom-select'));
    customSelects.get(editDirection)?.sync();
    const choices=makeChoices(peer.link.groups);
    editDirection.onchange=bindLocationChoice(editDirection,choices);
    const actions=document.createElement('div');actions.className='local-sync-actions';
    actions.append(button('حفظ خصائص الربط',async()=>{
      const groups=[...choices.querySelectorAll('input:checked:not(:disabled)')].map(input=>input.value);
      if(!groups.length)throw Error('اختر مجموعة بيانات واحدة على الأقل.');
      const updated=await api.syncConfigure(peer.link.desktopId,editDirection.value,groups);
      const hasInitial=updated.links?.some(item=>item.details?.some(conflict=>conflict.initial));
      if(hasInitial){
        if(devices.open)devices.close();
        showInitialChoice(updated);
      }else{
        showDevices(updated);
        showSuccessFeedback('تم تحديث خصائص الربط.');
      }
      await render();
    },'btn-primary'),button('رجوع',async()=>showDevices(await api.syncStatus())));
    deviceList.append(choices,actions);
  }
  let initialDialog;
  function showInitialChoice(state){
    if(initialDialog)return;
    const peer=state.links?.find(item=>item.details?.some(conflict=>conflict.initial));
    if(!peer)return;
    const versions=peer.details.filter(conflict=>conflict.initial).map(conflict=>conflict.version);
    const dialog=document.createElement('dialog');
    dialog.className='location-confirm-dialog sync-initial-dialog';
    dialog.setAttribute('aria-labelledby','sync-initial-dialog-title');

    const head=document.createElement('div');head.className='sync-initial-head';
    const badge=document.createElement('span');badge.className='sync-initial-badge';badge.setAttribute('aria-hidden','true');
    badge.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 16V4m0 0-3 3m3-3 3 3M17 8v12m0 0-3-3m3 3 3-3"/></svg>';
    const title=document.createElement('h3');title.id='sync-initial-dialog-title';
    title.textContent='بداية المزامنة التبادلية';
    const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.className='sync-initial-close';
    closeBtn.setAttribute('aria-label',window.mihrabLocale.t('action.close'));
    closeBtn.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    closeBtn.onclick=()=>dialog.close('cancel');
    head.append(badge,title,closeBtn);

    const desc=document.createElement('p');desc.className='sync-initial-desc';
    desc.textContent='اختر الجهاز الذي تبدأ منه النسخة الأساسية، وبعدها تتزامن التغييرات في الاتجاهين تلقائياً.';

    const makeOption=(side,iconPath,heading,sub,primary)=>{
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='sync-choice-btn '+(primary?'is-primary':'is-secondary');
      btn.innerHTML='<span class="sync-choice-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+iconPath+'</svg></span><span class="sync-choice-copy"><strong></strong><small></small></span><svg class="sync-choice-arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
      btn.querySelector('strong').textContent=heading;
      btn.querySelector('small').textContent=sub;
      btn.onclick=()=>dialog.close(side);
      return btn;
    };

    const peerLabel=peer.desktopName||'الحاسوب';
    const choicesBox=document.createElement('div');choicesBox.className='sync-initial-choices';
    choicesBox.append(
      makeOption('phone','<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/>','اعتماد بيانات الهاتف أولاً',(window.mihrabLocale?.fragment('تُنسخ بيانات الهاتف إلى ') ?? 'تُنسخ بيانات الهاتف إلى ')+peerLabel,true),
      makeOption('desktop','<path d="M3 4h18v12H3zM8 20h8M12 16v4"/>','اعتماد بيانات الحاسوب أولاً',(window.mihrabLocale?.fragment('تُنسخ بيانات ') ?? 'تُنسخ بيانات ')+peerLabel+(window.mihrabLocale?.fragment(' إلى الهاتف') ?? ' إلى الهاتف'),false)
    );

    dialog.append(head,desc,choicesBox);
    dialog.addEventListener('close',async()=>{
      const picked=dialog.returnValue;
      dialog.remove();
      if(picked!=='phone'&&picked!=='desktop'){
        initialDialog=null;
        return;
      }
      // Keep the guard while the exchange emits its updated state.
      try{
        const updated=await api.syncNow({desktopId:peer.link.desktopId,
          resolution:{versions,side:picked}});
        if(devices.open&&!editingDevice)showDevices(updated);
        if(!panel.hidden)await render();
        showSuccessFeedback('تم تفعيل المزامنة التبادلية بنجاح.');
      }catch(error){showSuccessFeedback(error.message);}
      finally{initialDialog=null;}
    },{once:true});
    dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close('cancel');});
    document.body.append(dialog);
    initialDialog=dialog;
    dialog.showModal();
  }
  api.onSyncConflicts?.(showInitialChoice);

  function showDevices(state){
    showInitialChoice(state);
    editingDevice=false;
    if(editDirection)customSelects.get(editDirection)?.close();
    deviceList.replaceChildren();
    const peers=mobile?state.links:state.linked?[{host:state.host,link:state.link}]:[];
    if(!peers.length){deviceList.append(note('لا توجد أجهزة مرتبطة.'));return;}
    for(const peer of peers){
      const row=document.createElement('div');row.className='local-sync-row';
      const details=directions[peer.link.direction]+' · '+peer.link.groups.map(group=>labels[group]).join('، ');
      const summary=(mobile?peer.protocolMismatch:state.protocolMismatch)?protocolMessage():mobile?(peer.conflicts?.length?(window.mihrabLocale?.fragment('تعارض: ') ?? 'تعارض: ')+peer.conflicts.map(group=>labels[group]).join('، '):
        peer.last?(window.mihrabLocale?.fragment('آخر اتصال ') ?? 'آخر اتصال ')+new Date(peer.last).toLocaleTimeString('ar'):'بانتظار اتصال'):
        state.online?(window.mihrabLocale?.fragment('بانتظار الهاتف على ') ?? 'بانتظار الهاتف على ')+state.host:'عنوان الشبكة غير متاح.';
      const actions=document.createElement('div');actions.className='local-sync-actions';
      if(mobile)actions.append(button('تعديل الاتصال',()=>editDevice(peer,state)));
      for(const conflict of (peer.details||[]).filter(item=>!item.initial)){
        const section=document.createElement('details');
        const title=document.createElement('summary');
        title.textContent=labels[conflict.group]||conflict.group;
        section.append(title,note('اختر النسخة التي تريد الاحتفاظ بها'));
        for(const [side,label] of [['desktop','الحاسوب'],['phone','الهاتف']]){
          const value=conflict[side];
          const preview=document.createElement('p');
          preview.dir='auto';
          preview.textContent=value===null?'محذوف':value.name||(conflict.group==='settings'?[value.language,value.theme,value.mode].join(' · '):(
            conflict.group==='reminders'
              ? [value.type,value.clock||value.prayer||value.hours,value.offset].filter(x=>x!=null).join(' · ')
              : [value.riwaya,...['reading','hifz'].map(kind=>{
                const block=value[kind];
                const position=Object.values(block.currentPosition||{}).join(' / ');
                const mark=block.bookmark;
                return window.mihrabLocale.t(kind==='reading'?'sync.readingProgress':'sync.reviewProgress')+' · '+block.unit+' · '+position+
                  (mark?' · '+mark.surah+':'+mark.ayah:'');
              })].join(' — ')
          ));
          section.append(note(label),preview,button(side==='desktop'?'اعتماد نسخة الحاسوب':'اعتماد نسخة الهاتف',async()=>{
            const updated=await api.syncNow({desktopId:peer.link.desktopId,resolution:{version:conflict.version,side}});
            showDevices(updated);
          }));
        }
        row.append(section);
      }
      actions.append(button('فك الربط',async()=>{
        if(!(await mihrabConfirm(window.mihrabLocale.localize('فك ربط هذا الجهاز؟'),{title:window.mihrabLocale.localize('تأكيد فك الربط'),confirmText:window.mihrabLocale.localize('فك الربط'),danger:true})))return;
        await api.syncUnlink(mobile?peer.link.desktopId:undefined);
        devices.close();await render();showSuccessFeedback('تم فك ربط الجهاز.');
      },'btn-danger'));
      if(peer.conflicts?.some(group=>group!=='location'&&!peer.details?.some(item=>item.group===group)))
        row.append(note('تعذر دمج هذه المجموعة. راجع عدد العناصر والتذكيرات المتطابقة ثم أعد المزامنة.'));
      const card=deviceCard(mobile?(peer.desktopName||window.mihrabLocale.localize('الحاسوب المرتبط')):(state.link?.phoneName||window.mihrabLocale.localize('الهاتف المرتبط')),{kind:mobile?'desktop':'phone',online:mobile?!!peer.last:state.online,direction:directions[peer.link.direction],groups:peer.link.groups.map(group=>shortLabels[group]||labels[group]),status:summary,actions});
      row.append(card);
      if(!mobile)row.append(note('يمكن تعديل اتجاه الاتصال والبيانات من الهاتف المرتبط.'));
      deviceList.append(row);
    }
  }
  api.onSyncCompatibilityChanged?.(state=>{
    showProtocolWarning(state);
    if(devices.open&&!editingDevice)api.syncStatus().then(showDevices).catch(()=>{});
    if(!panel.hidden&&!busy)run(render);
  });
  api.onSyncLinkRevoked?.(()=>{
    editingDevice=false;
    if(devices.open)devices.close();
    if(!panel.hidden)run(render);
    showSuccessFeedback('تم فك ربط الجهاز من الحاسوب.');
  });
  window.addEventListener('mihrab-sync-applied',()=>{
    if(devices.open&&!editingDevice)api.syncStatus().then(showDevices).catch(()=>{});
  });
  async function render(){
    const state=await api.syncStatus();
    showProtocolWarning(state);
    if(pairingSelect)customSelects.get(pairingSelect)?.close();
    content.replaceChildren();
    if(state.protocolMismatch||state.links?.some(peer=>peer.protocolMismatch)){
      const warning=note(protocolMessage());
      warning.setAttribute('role','status');
      content.append(warning);
    }
    if(mobile){
      if (state.recoveredStore && !state.links.length) {
        const recovery = document.createElement('p');
        recovery.setAttribute('role', 'status');
        recovery.textContent = 'تعذر استعادة الربط السابق. أزل الربط القديم من الحاسوب ثم أعد الربط.';
        content.append(recovery);
      }

      // 1. Linked desktop card(s) shown directly inline — calm, clean, showing real PC name
      if(state.links.length){
        state.links.forEach((peer,idx)=>{
          const name=peer.desktopName||(state.links.length>1?((window.mihrabLocale?.fragment('الحاسوب ') ?? 'الحاسوب ')+(idx+1)):'الحاسوب المرتبط');
          const conflictText=peer.conflicts?.length?'يوجد تعارض':null;
          const statusText=peer.protocolMismatch?protocolMessage():
            peer.last?((window.mihrabLocale?.fragment('آخر مزامنة ') ?? 'آخر مزامنة ')+new Date(peer.last).toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'})):null;
          const actions=document.createElement('div');
          actions.className='local-sync-actions';
          const syncNowBtn=button('زامن الآن',async()=>{
            await api.syncNow({desktopId:peer.link.desktopId});
            await render();
            showSuccessFeedback('تمت المزامنة.');
          },'btn-primary');
          const manageBtn=button('إدارة الربط',async()=>{
            showDevices(await api.syncStatus());
            devices.showModal();
          },'btn-secondary');
          actions.append(syncNowBtn,manageBtn);
          const card=deviceCard(name,{
            kind:'desktop',
            online:!!peer.last && !peer.protocolMismatch,
            direction:directions[peer.link.direction],
            groups:peer.link.groups.map(group=>shortLabels[group]||labels[group]),
            status:statusText,
            conflict:conflictText,
            actions,
          });
          content.append(card);
        });

        // Clean single-row automatic sync switch card
        const autoCard=document.createElement('div');
        autoCard.className='sync-card sync-switch-card';
        const autoRow=document.createElement('label');
        autoRow.className='settings-switch';
        const autoLabel=document.createElement('span');
        autoLabel.textContent='المزامنة التلقائية';
        const autoCheck=document.createElement('input');
        autoCheck.type='checkbox';autoCheck.setAttribute('role','switch');
        autoCheck.checked=state.autoSync!==false;
        autoCheck.onchange=()=>run(async()=>{
          try{await api.syncSetAutomatic(autoCheck.checked);}
          catch(error){autoCheck.checked=!autoCheck.checked;throw error;}
        });
        autoRow.append(autoLabel,autoCheck);
        autoCard.append(autoRow);
        content.append(autoCard);
      }

      // 2. Pending pairing confirmation card
      if(state.candidate){
        const candCard=document.createElement('div');
        candCard.className='sync-card sync-candidate-card';
        const heading=document.createElement('p');heading.className='sync-card-title';
        heading.textContent=state.candidateName?((window.mihrabLocale?.fragment('تأكيد الربط مع ') ?? 'تأكيد الربط مع ')+state.candidateName):'تأكيد ربط الحاسوب';
        const codeEl=document.createElement('p');codeEl.className='sync-candidate-code';
        codeEl.textContent=String(state.candidate).replace(/(\d{3})(\d{3})/,'$1 $2');
        const sub=document.createElement('p');sub.className='sync-card-sub';
        sub.textContent='طابق هذا الرمز على الحاسوب ثم وافق منه.';
        const candActions=document.createElement('div');candActions.className='sync-candidate-actions';
        if(!approval){
          candActions.append(button('تأكيد الربط',async()=>{
            waitForApproval();
            await render();
          },'btn-primary'));
        }else{
          sub.textContent='بانتظار موافقة الحاسوب…';
        }
        candActions.append(button('إلغاء',async()=>{stopApproval();await api.syncCancel();await render();},'btn-secondary'));
        candCard.append(heading,codeEl,sub,candActions);
        content.append(candCard);
        return;
      }

      const canAddMore=state.links.length<4 && !state.links.some(peer=>peer.link.direction!=='phone-to-desktop');
      if(!canAddMore){showAddAnother=false;return;}
      if(state.links.length>0 && !showAddAnother){
        const addBtn=button('ربط حاسوب آخر',async()=>{showAddAnother=true;await render();},'btn-secondary sync-add-more-btn');
        addBtn.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>');
        content.append(addBtn);
        return;
      }

      // 3. Pairing setup: Hero Scan Card + Clean Sync Options Card
      const heroCard=document.createElement('div');
      heroCard.className='sync-card sync-hero-card';
      const badge=document.createElement('span');badge.className='sync-hero-badge';badge.setAttribute('aria-hidden','true');
      badge.innerHTML='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M4 17v2a1 1 0 0 0 1 1h2M17 20h2a1 1 0 0 0 1-1v-2"/><rect x="7.5" y="7.5" width="3.5" height="3.5" rx=".5"/><rect x="13" y="7.5" width="3.5" height="3.5" rx=".5"/><rect x="7.5" y="13" width="3.5" height="3.5" rx=".5"/><path d="M13 13h1.5v1.5H13zM15.5 15.5H17V17h-1.5zM13 16.5h1.5"/></svg>';
      const heroTitle=document.createElement('p');heroTitle.className='sync-hero-title';
      heroTitle.textContent=state.links.length?'ربط حاسوب إضافي':'اربط هاتفك بالحاسوب';
      const heroSub=document.createElement('p');heroSub.className='sync-hero-sub';
      heroSub.textContent='مزامنة محلية مباشرة ومشفّرة عبر نفس شبكة Wi-Fi.';
      const encPill=document.createElement('span');encPill.className='sync-encrypted-pill';
      encPill.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span>اتصال مشفّر TLS 1.3</span>';

      const optionsCard=document.createElement('div');
      optionsCard.className='sync-card';
      const optHead=document.createElement('div');optHead.className='sync-card-head';
      const optTitle=document.createElement('p');optTitle.className='sync-card-title';optTitle.textContent='خيارات المزامنة';
      optHead.append(optTitle);
      optionsCard.append(optHead);

      const select=showSelect('اتجاه المزامنة',Object.entries(directions)
        .filter(([value])=>!state.links.length||value==='phone-to-desktop'));
      optionsCard.append(select.closest('.custom-select'));
      const choices=makeChoices(Object.keys(labels),true);
      select.onchange=bindLocationChoice(select,choices);
      optionsCard.append(choices);

      const pair=async raw=>{
        const groups=[...choices.querySelectorAll('input:checked:not(:disabled)')].map(input=>input.value);
        if(!groups.length)throw Error('اختر مجموعة بيانات واحدة على الأقل.');
        if(!isInvite(raw))throw Error('استخدم رمز ربط محراب الظاهر على الحاسوب.');
        await api.syncPair(raw,select.value,groups);
        showAddAnother=false;
        if(scanner.open)scanner.close();
        stopCamera();await render();
      };
      let jsQrLoader=null;
      const ensureJsQr=()=>{
        if(typeof window.jsQR==='function')return Promise.resolve(window.jsQR);
        if(!jsQrLoader){
          jsQrLoader=new Promise((resolve,reject)=>{
            const s=document.createElement('script');
            s.src='./assets/vendor/jsQR.js';
            s.onload=()=>typeof window.jsQR==='function'?resolve(window.jsQR):reject(Error('تعذر تحميل قارئ رمز QR.'));
            s.onerror=()=>{jsQrLoader=null;reject(Error('تعذر تحميل قارئ رمز QR.'));};
            document.head.append(s);
          });
        }
        return jsQrLoader;
      };
      const file=document.createElement('input');file.type='file';file.accept='image/*';file.hidden=true;
      const canvas=document.createElement('canvas');
      const context=canvas.getContext('2d',{willReadFrequently:true});
      const decodeFrame=(image,crop=false)=>{
        if(typeof window.jsQR!=='function')return null;
        const width=image.videoWidth||image.width,height=image.videoHeight||image.height;
        if(!width||!height)return null;
        const side=Math.min(width,height)*.84;
        const sw=crop?side:width,sh=crop?side:height;
        const sx=(width-sw)/2,sy=(height-sh)/2;
        const scale=Math.min(1,(crop?1000:1600)/Math.max(sw,sh));
        canvas.width=Math.round(sw*scale);canvas.height=Math.round(sh*scale);
        context.drawImage(image,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
        const data=context.getImageData(0,0,canvas.width,canvas.height);
        const found=window.jsQR(data.data,data.width,data.height,{inversionAttempts:'attemptBoth'});
        if(!found?.data)return null;
        return {data:found.data,location:found.location,meta:{vw:width,vh:height,sx,sy,scale}};
      };
      file.onchange=()=>run(async()=>{
        if(!file.files[0])return;
        try{
          await ensureJsQr();
          const bitmap=await createImageBitmap(file.files[0]);
          try{
            const found=decodeFrame(bitmap)||decodeFrame(bitmap,true);
            if(!found?.data)throw Error('تعذر قراءة رمز QR من الصورة. جرّب صورة أقرب أو استخدم الرمز النصي.');
            await pair(found.data);
          }finally{bitmap.close();}
        }finally{file.value='';}
      });

      const manualBox=document.createElement('div');manualBox.className='sync-manual-box';manualBox.hidden=true;
      const code=document.createElement('textarea');code.className='input-field';code.dir='ltr';
      code.rows=3;code.maxLength=768;code.spellcheck=false;code.autocomplete='off';
      code.placeholder='mihrab1....';
      code.setAttribute('aria-label','رمز الربط النصي من الحاسوب');
      manualBox.append(code,button('متابعة بالرمز النصي',()=>pair(decodeInvite(code.value)),'btn-primary'));

      const scanButton=button('مسح رمز QR',async()=>{
        if(!choices.querySelector('input:checked:not(:disabled)'))throw Error('اختر مجموعة بيانات واحدة على الأقل.');
        stopCamera();
        await Promise.all([api.syncCameraPermission(), ensureJsQr()]);
        if(panel.hidden||!document.getElementById('tab-settings').classList.contains('active'))return;
        if(cameraView)cameraView.dataset.scanState='scanning';
        cameraStatus.textContent='وجّه الكاميرا نحو رمز QR على شاشة الحاسوب';
        scanner.showModal();
        const generation=cameraGeneration;
        let captured;
        try{
          captured=await navigator.mediaDevices.getUserMedia({
            video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false,
          });
          if(generation!==cameraGeneration||!scanner.open){captured.getTracks().forEach(track=>track.stop());return;}
          stream=captured;
          camera.srcObject=stream;
          await camera.play();
        }catch(error){
          if(scanner.open)scanner.close();
          stopCamera();throw error;
        }
        let lastScan=0,attempts=0;
        const scan=time=>{
          if(!stream||!scanner.open||generation!==cameraGeneration)return;
          if(time-lastScan>=150&&camera.readyState>=2){
            lastScan=time;
            const found=decodeFrame(camera,++attempts%3!==0);
            if(found&&isInvite(found.data)){
              cancelAnimationFrame(scanFrame);
              drawDetectionBox(found.location,found.meta,true);
              if(cameraView)cameraView.dataset.scanState='detected';
              cameraStatus.textContent='تم التقاط الرمز بدقة — جارٍ الاتصال…';
              try{navigator.vibrate?.(35);}catch{}
              camera.pause?.();
              const capturedData=found.data;
              setTimeout(()=>{
                if(generation!==cameraGeneration||!scanner.open)return;
                stopCamera();
                run(async()=>{
                  try{await pair(capturedData);}
                  catch(error){if(scanner.open)scanner.close();throw error;}
                });
              },420);
              return;
            }
            if(found){
              drawDetectionBox(found.location,found.meta,false);
              if(cameraView)cameraView.dataset.scanState='invalid';
              cameraStatus.textContent='هذا الرمز لا يخص ربط محراب';
              clearTimeout(invalidFlashTimer);
              invalidFlashTimer=setTimeout(()=>{
                if(generation!==cameraGeneration||!scanner.open)return;
                clearScannerOverlay();
                if(cameraView)cameraView.dataset.scanState='scanning';
                cameraStatus.textContent='وجّه الكاميرا نحو رمز QR على شاشة الحاسوب';
              },950);
            }
          }
          scanFrame=requestAnimationFrame(scan);
        };
        scanFrame=requestAnimationFrame(scan);
      },'btn-primary sync-qr-button');
      scanButton.title='مسح رمز QR';
      scanButton.setAttribute('aria-label','مسح رمز QR');
      scanButton.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M4 17v2a1 1 0 0 0 1 1h2M17 20h2a1 1 0 0 0 1-1v-2"/><path d="M7 12h10"/></svg>');

      const photoBtn=button('من صورة',()=>file.click(),'btn-secondary');
      photoBtn.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/></svg>');
      const textToggleBtn=document.createElement('button');
      textToggleBtn.type='button';textToggleBtn.className='btn btn-secondary';
      textToggleBtn.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V5h16v2M12 5v14m-3 0h6"/></svg><span>رمز نصي</span>';
      textToggleBtn.onclick=()=>{manualBox.hidden=!manualBox.hidden;if(!manualBox.hidden)code.focus();};

      const heroActions=document.createElement('div');heroActions.className='sync-hero-actions';
      const secondaryRow=document.createElement('div');secondaryRow.className='sync-secondary-row';
      secondaryRow.append(photoBtn,textToggleBtn);
      heroActions.append(scanButton,secondaryRow);
      heroCard.append(badge,heroTitle,heroSub,encPill,heroActions,manualBox,file);
      content.append(heroCard,optionsCard);
      if(state.links.length>0){
        content.append(button('إغلاق نموذج الربط الإضافي',async()=>{showAddAnother=false;await render();},'btn-secondary'));
      }
    }else{
      if(state.linked){
        content.append(button('الأجهزة المرتبطة (1)',async()=>{
          showDevices(await api.syncStatus());
          devices.showModal();
        }));
        return;
      }
      if(state.candidate){
        content.append(note((window.mihrabLocale?.fragment('تحقق من ظهور الرمز ') ?? 'تحقق من ظهور الرمز ')+state.candidate.code+(window.mihrabLocale?.fragment(' على الهاتف.') ?? ' على الهاتف.')),
          note(directions[state.candidate.direction]+' · '+state.candidate.groups.map(group=>labels[group]).join('، ')),
          button('تأكيد ربط الهاتف',async()=>{await api.syncApprove(state.candidate.code);await render();showSuccessFeedback('تم تأكيد ربط الهاتف.');},'btn-primary'),
          button('إلغاء الطلب',async()=>{await api.syncUnlink();await render();},'btn-secondary'));
        return;
      }
      if(!state.addresses.length){content.append(note('لم يُعثر على عنوان شبكة محلية خاص.'));return;}
      const select=showSelect('عنوان الشبكة المحلية',state.addresses.map(address=>[address,address]));
      content.append(button('توليد رمز QR',async()=>{
        const offer=await api.syncOffer(select.value);
        const image=document.createElement('img');image.className='local-sync-qr';image.alt='رمز اقتران محراب';image.src=offer.image;
        const alternative=document.createElement('details');alternative.className='sync-text-fallback';
        const summary=document.createElement('summary');summary.textContent='رمز الربط النصي';
        const code=document.createElement('textarea');code.className='input-field';code.dir='ltr';code.rows=3;
        code.readOnly=true;code.value=encodeInvite(offer.qr);code.setAttribute('aria-label','رمز الربط النصي');
        alternative.append(summary,code,button('نسخ رمز الربط',async()=>{
          code.focus();code.select();
          if(!document.execCommand('copy'))throw Error('انسخ النص المحدد باستخدام Ctrl+C.');
          message.textContent='نُسخ رمز الربط المؤقت.';
        }));
        customSelects.get(select)?.close();
        content.replaceChildren(image,note('امسح الرمز بهاتفك خلال دقيقتين. أبقِ نافذة الربط مفتوحة.'),alternative);
        const deadline=Date.now()+120000;
        clearInterval(renderTimer);
        renderTimer=setInterval(async()=>{
          if(panel.hidden||!document.getElementById('tab-settings').classList.contains('active')){
            clearInterval(renderTimer);return;
          }
          try{
            if((await api.syncStatus()).candidate||Date.now()>=deadline){
              clearInterval(renderTimer);await run(render);
            }
          }catch(error){clearInterval(renderTimer);message.textContent=error.message;}
        },1000);
      },'btn-primary'));
    }
  }
  document.getElementById('data-settings-section-sync').addEventListener('click',()=>run(render));
  const observer=new MutationObserver(()=>{
    if(panel.hidden||!document.getElementById('tab-settings').classList.contains('active')){
      if(scanner?.open)scanner.close();
      stopCamera();clearInterval(renderTimer);
    }
  });
  observer.observe(panel,{attributes:true,attributeFilter:['hidden']});
  observer.observe(document.getElementById('tab-settings'),{attributes:true,attributeFilter:['class']});
  window.addEventListener('pagehide',()=>{stopCamera();stopApproval();});
  if(mobile)document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&scanner.open){scanner.close();stopCamera();}
  });
}
