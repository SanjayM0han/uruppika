// Inlined in the page's private scope by assemble.py. All optional state lives under core.x.tools.
function normalTools(raw){
  const o = isObj(raw) ? raw : {};
  const text = (s,n) => typeof s === 'string' ? s.trim().slice(0,n) : '';
  const id = s => text(s,128);
  const valid = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && iso(fromIso(d)) === d;
  const money = a => Number.isFinite(a) && a > 0 && a < 1e12;
  const rows = (arr, n) => Array.isArray(arr) ? arr.filter(isObj).slice(-n) : [];
  const schedule = a => {
    const out = {};
    if (isObj(a)) for (const d of Object.keys(a).slice(-100)) if (valid(d) && money(a[d])) out[d] = a[d];
    return out;
  };
  return {
    companion:normalizeCompanion(o.companion),
    ledger:normalizeLedgerTools(o.ledger),
    experience:normalizeExperience(o.experience),
    smart:normalizeSmartHome(o.smart),
    flexible:schedule(o.flexible), cuts:schedule(o.cuts), over:money(o.over) ? o.over : 0,
    start:valid(o.start) ? o.start : '', travel:typeof o.travel === 'string' && CUR_IDS.includes(o.travel) ? o.travel : '',
    rewards:rows(o.rewards,80).filter(x => id(x.card) && money(x.rate) && x.rate <= 100).map(x =>
      ({card:id(x.card), cat:id(x.cat), rate:x.rate, cap:money(x.cap) ? x.cap : 0})),
    returns:rows(o.returns,300).filter(x => id(x.id) && text(x.name,60) && valid(x.d) && money(x.a)).map(x =>
      ({id:id(x.id), name:text(x.name,60), a:x.a, d:x.d, done:!!x.done, source:id(x.source)})),
    rounded:Array.isArray(o.rounded) ? o.rounded.map(id).filter(Boolean).slice(-2000) : [],
    step:money(o.step) ? o.step : 10,
    hours:Number.isFinite(o.hours) && o.hours >= 1 && o.hours <= 168 ? o.hours : 0   // worked in a week, for Purchase impact
  };
}
const toolsState = () => core.x.tools;
const todayKey = () => iso(today());
const thisMonthKey = () => todayKey().slice(0,7);
const normalLimit = di => toolsState().flexible[di] || baseLimitFor(di);
function limitsTotal(start,days){
  let total=0;
  for(let i=0;i<days;i++)total+=limitFor(iso(addDays(start,i)));
  return r2(total);
}
function limitFor(di){
  const cut = toolsState().cuts[di];
  return cut ? Math.max(1/CUR().m, r2(normalLimit(di)-cut)) : normalLimit(di);
}
// Retain the historical limits, even if a plan is stopped part way through.
function stopLimits(kind, from = todayKey()){
  const dates = toolsState()[kind];
  Object.keys(dates).forEach(d => { if (d >= from || d < iso(addDays(today(),-60))) delete dates[d]; });
}
function resetPlans(){
  stopLimits('flexible'); stopLimits('cuts'); toolsState().start = ''; toolsState().over = 0;
}
function statusLimits(L){
  const p = toolsState();
  if (!Object.keys(p.flexible).length && !Object.keys(p.cuts).length) return;
  L.push('standard=' + baseLimitFor(todayKey()));
  const keys = new Set(Object.keys(p.flexible).concat(Object.keys(p.cuts)));
  for (const d of keys) if (d >= todayKey()) L.push('planned=' + d + '|' + limitFor(d));
}
// Distribute in integer minor units. The first few days absorb any indivisible remainder.
function portions(total, count){
  const units = Math.round(total * CUR().m);
  return Array.from({length:count}, (_,i) => (Math.floor(units/count) + (i < units%count ? 1 : 0)) / CUR().m);
}
function weekendPlan(value){
  const dates = [], work = [], end = nextPay(cycleStart(today()));
  for (let t = today(); t < end; t = addDays(t,1)) {
    const d = iso(t); dates.push(d);
    if (t.getDay() !== 0 && t.getDay() !== 6) work.push(d);
  }
  if (!work.length || work.length === dates.length || !(value > 0)) return null;
  const total = r2(sum(dates.map(normalLimit)));
  const amounts = portions(total - (dates.length-work.length)*value, work.length);
  if (amounts.some(a => a <= 0 || !Number.isFinite(a))) return null;
  const limits = {};
  dates.forEach(d => { const i = work.indexOf(d); limits[d] = i < 0 ? value : amounts[i]; });
  return {total, limits, low:Math.min(...amounts), high:Math.max(...amounts)};
}
function recoveryPlan(n){
  const c = cycle(), todaySpent = (index().byDay[todayKey()] || {}).total || 0;
  const over = r2(todaySpent - limitFor(todayKey()));
  if (Math.round(over*CUR().m) < n || n >= c.daysLeft || ![3,5,7].includes(n)) return null;
  const amounts = portions(over,n), cuts = {}, limits = {};
  for (let i = 0; i < n; i++){
    const d = iso(addDays(today(),i+1));
    cuts[d] = amounts[i]; limits[d] = r2(normalLimit(d) - amounts[i]);
    if (!(limits[d] > 0)) return null;
  }
  return {cuts, limits, over};
}
const budgetTools = (() => {
  const hint = s => '<p class="hint bt-hint">' + s + '</p>';
  const error = '<p class="err" id="s-err" role="alert"></p>';
  const button = (a, label, data='', quiet=false) => '<button type="button" class="btn' + (quiet ? ' quiet' : '') + '" data-sact="' + a + '" data-v="' + esc(String(data)) + '">' + label + '</button>';
  const stack = html => '<div class="stack bt-stack">' + html + '</div>';
  const stat = (label,value,warn=false) => '<div class="bt-line' + (warn ? ' bt-low' : '') + '"><span>' + label + '</span><strong>' + value + '</strong></div>';
  const panel = html => '<div class="bt-box">' + html + '</div>';
  const select = (label,id,options,chosen) => '<div class="field"><label for="' + id + '">' + label + '</label><select class="bt-select" id="' + id + '">' +
    options.map(([k,v]) => '<option value="' + esc(k) + '"' + (k === chosen ? ' selected' : '') + '>' + esc(v) + '</option>').join('') + '</select></div>';
  const date = (label,id,v) => '<div class="field"><label for="' + id + '">' + label + '</label><input type="date" id="' + id + '" value="' + esc(v) + '"></div>';
  const val = id => $('#'+id).value;
  const amount = id => num(val(id));
  const validAmount = a => Number.isFinite(a) && a > 0 && a < 1e12;
  const daySpent = d => (index().byDay[d] || {}).total || 0;
  const eligible = i => !i.o && !i.h && i.a > 0 && i.d <= todayKey();
  const entries = () => (months[thisMonthKey()] || {items:[]}).items.filter(eligible);
  const summary = () => { touchCore(); closeSheet(); render(); };
  const saved = () => { summary(); toast('Saved'); };
  const dayLines = limits => Object.keys(limits).sort().map(d => stat(fmtDay(fromIso(d)),rs(limits[d]))).join('');
  const show = (title,html,handlers={}) => openSheet(title, '<div class="bt">' + html + '</div>', Object.assign({noFocus:true},handlers));
  const daysLabel = n => '<span>' + n + ' days</span>';
  // A name someone typed is shown as typed, in every language. A date stands alone, so it is put in the language chosen.
  const named = i => i.n ? '<span data-keep>' + esc(i.n) + '</span>' : '<span>' + esc(catOf(i.c).name) + '</span>';
  const when = d => { const x = fromIso(d); return '<span>' + (x.getFullYear() === today().getFullYear() ? fmtDay(x) : dayYear(x)) + '</span>'; };
  function breakdown(){
    const ci = cycle(), d = todayKey(), left = r2(limitFor(d)-daySpent(d));
    show('Daily breakdown', panel(stat('Daily limit',rs(limitFor(d))) + stat('Spent today',rs(daySpent(d))) +
      stat(left < 0 ? 'Over today' : 'Left today',rs(Math.abs(left)),left < 0)) +
      (ci.rec ? panel(stat('Salary',rs(ci.rec.salary)) + stat('Bills',rs(ci.rec.bills)) + stat('Savings',rs(ci.rec.savings)) +
        stat('Spent since the plan started',rs(ci.spent)) + stat('Left to spend until payday',rs(ci.money-ci.spent),ci.spent>ci.money)) : '') +
      stack(button('recover','Budget recovery') + button('week','Flexible limits','',true) + button('limit','Change limit','',true)),
      {recover:recovery,week:weekend,limit:limitSheet});
  }
  function recovery(){
    const p = toolsState(), d = todayKey(), future = Object.keys(p.cuts).filter(k => k >= d).sort();
    const excess = r2(daySpent(d)-limitFor(d));
    if (future.length) {
      const past = Object.keys(p.cuts).filter(k => k >= p.start && k < d);
      const actual = r2(sum(past.filter(checked).map(k => Math.min(p.cuts[k], Math.max(0,normalLimit(k)-daySpent(k))))));
      return show('Budget recovery',panel(stat('Original overage',rs(p.over)) + stat('Recovered on completed days',rs(actual)) +
        stat('Normal limits resume',fmtDay(addDays(fromIso(future[future.length-1]),1)))) +
        panel(future.map(k => stat(fmtDay(fromIso(k)),rs(limitFor(k)))).join('')) + stack(button('stop','Stop recovery','',true)),
        {stop(){ stopLimits('cuts'); p.start=''; p.over=0; saved(); }});
    }
    const choices = [3,5,7].filter(n => recoveryPlan(n));
    let n = choices[0];
    const draw = () => {
      if (!n) return;
      const plan = recoveryPlan(n);
      if (!plan) return;
      $('#bt-recovery').innerHTML = panel(dayLines(plan.limits));
      $$('#bt-days button').forEach(b => b.setAttribute('aria-pressed',+b.dataset.v === n));
    };
    show('Budget recovery',panel(stat('Over today',rs(Math.max(0,excess)),excess > 0)) +
      (!n ? hint(excess <= 0 ? 'You are within today’s limit.' : 'No plan fits before payday without exhausting a daily limit.') :
        hint('Lower the next few limits starting tomorrow. The original limits return automatically.') +
        '<div class="chips wrap" id="bt-days">' + choices.map(k => '<button class="chip" data-sact="days" data-v="'+k+'">'+daysLabel(k)+'</button>').join('') +
        '</div><div id="bt-recovery"></div>' + error + stack(button('apply','Apply recovery plan'))),
      {init:draw, days(el){n = +el.dataset.v; draw();}, apply(){
        const plan = recoveryPlan(n);
        if (!plan || plan.over !== excess || d !== todayKey()) return recovery();
        stopLimits('cuts'); Object.assign(p.cuts,plan.cuts); p.start=iso(addDays(today(),1)); p.over=excess; saved();
      }});
  }
  function weekend(){
    const p = toolsState(), now = todayKey();
    const on = Object.keys(p.flexible).filter(d => d>=now).sort();
    if (Object.keys(p.cuts).some(d => d>=now)) return show('Flexible limits',hint('Finish or stop recovery first.') + stack(button('recover','Budget recovery')),{recover:recovery});
    const draw = () => {
      const plan = weekendPlan(amount('bt-weekend'));
      $('#bt-week-info').innerHTML = plan ? panel(stat('Weekdays',rs(plan.low)+(plan.low===plan.high?'':' – '+rs(plan.high))) +
        stat('Weekends',rs(amount('bt-weekend'))) + stat('Total until payday',rs(plan.total))) :
        hint('Choose a smaller amount. This cycle needs both weekdays and weekend days.');
      $('#bt-week-save').disabled = !plan;
    };
    show('Flexible limits',hint('Set a weekend limit. Weekdays share the rest of the same budget from today until payday.') +
      moneyField('Weekend limit','bt-weekend',p.flexible[on.find(d => [0,6].includes(fromIso(d).getDay()))] || baseLimitFor(now)) +
      '<div id="bt-week-info" aria-live="polite"></div>' + error + stack('<button class="btn" id="bt-week-save" data-sact="save">Apply limits</button>' +
        (on.length ? button('stop','Use the normal daily limit','',true) : '')), {
      init:draw,input:draw,stop(){stopLimits('flexible');saved();},
      save(){
        const plan = weekendPlan(amount('bt-weekend'));
        if (!plan || now !== todayKey()) return draw();
        stopLimits('flexible'); Object.assign(p.flexible,plan.limits);saved();
      }
    });
  }
  function delay(){
    const keys = fcAccts();
    const salaryKey = core.x.salAc || billAcct();
    let key = keys.includes(salaryKey) ? salaryKey : keys[0], late = 3;
    if (!key || !core.salary) return show('Salary delay',hint('Add your salary and a bank balance to simulate a delay.'));
    const draw = () => {
      const a = forecastFor(key,true,0,key,late), b = forecastFor(key,true,late,key,late);
      $$('#bt-delay button').forEach(el => el.setAttribute('aria-pressed',+el.dataset.v === late));
      $('#bt-delay-out').innerHTML = panel(stat('Usual payday',fmtDay(a.pay)) + stat('Delayed payday',fmtDay(b.pay)) +
        stat('Usual lowest balance',rs(a.min.v)) + stat('New lowest balance',rs(b.min.v),b.short>0) +
        (b.short ? stat('Short by',rs(b.short),true) + stat('First shortfall',fmtDay(b.first.d),true) : hint('No shortfall in this forecast.'))) +
        (HIDE?'':colChart(b.pts.map((v,i)=>({l:i%7?'':String(addDays(today(),i).getDate()),v:[v],t:rs(v),cls:v<b.keep?'low':''})), {label:'Salary delay'})) +
        hint('Uses the next known payments. Daily spending is included on the main account only. Your payday stays unchanged.');
    };
    show('Salary delay',select('Salary account','bt-account',keys.map(k=>[k,acctName(k)]),key) +
      '<div class="chips wrap" id="bt-delay">' + [3,7,15].map(n=>'<button class="chip" data-sact="delay" data-v="'+n+'">'+daysLabel(n)+'</button>').join('') +
      '</div><div id="bt-delay-out" aria-live="polite"></div>', {init:draw,input(){ key=val('bt-account');draw(); },delay(el){late=+el.dataset.v;draw();}});
  }

  const credit = () => core.cards.filter(c => c.kind === 'credit');
  function rankCards(a,cat){
    const p = toolsState(), spend = entries();
    return credit().map(c => {
      const rule = p.rewards.find(x => x.card === c.id);
      if (!rule) return {c, gain:0};
      const used = r2(sum(spend.filter(i => i.m === 'card' && i.k === c.id && (!rule.cat || i.c === rule.cat)).map(i=>i.a))*rule.rate/100);
      const room = rule.cap ? Math.max(0,r2(rule.cap-used)) : Infinity;
      const gain = validAmount(a) && (!rule.cat || cat === rule.cat) ? r2(Math.min(a*rule.rate/100,room)) : 0;
      return {c,rule,room,gain};
    }).sort((x,y) => y.gain-x.gain);
  }
  function compareCards(){
    if (!credit().length) return show('Card optimiser',hint('Add a credit card to compare rewards.')+stack(button('add','Add a card')),{add(){cardSheet(null);}});
    const draw = () => {
      const rows = rankCards(amount('bt-purchase'),val('bt-category'));
      $('#bt-ranks').innerHTML = rows.map(({c,rule,room,gain},i)=>panel(
        stat('<span data-keep>' + esc(c.name) + '</span>', rule ? rs(gain) : '—') +
        (gain > 0 && gain === rows[0].gain ? '<b class="bt-good">Best estimated reward</b>' : '') +
        (rule ? hint('<span>' + (rule.cat ? esc(catOf(rule.cat).name) : 'All categories') + '</span> · '+rule.rate+'%') +
          (Number.isFinite(room) ? stat('Cashback left this month',rs(room)) : '') : '') +
        button('rule','Reward rule',c.id,true))).join('');
    };
    const purchase = cardPurchase();
    show('Card optimiser',hint('Estimates use your rules and logged purchases this calendar month. Check exclusions with your bank.') +
      moneyField('Purchase amount','bt-purchase',purchase.a||'') +
      select('Category','bt-category',cats().map(c=>[c.id,c.name]),purchase.c) +
      '<div id="bt-ranks"></div>' + stack(button('check','Check cashback received','',true)),
      {init:draw,input:draw,rule(el){rewardRule(el.dataset.v,val('bt-purchase'),val('bt-category'));},check(){cashbackCheck();}});
  }
  function rewardRule(id,purchase,category){
    const p = toolsState(), r = p.rewards.find(x=>x.card===id), card = cardById(id);
    if (!card) return compareCards();
    const back = () => {
      compareCards();
      $('#bt-purchase').value=purchase; $('#bt-category').value=category; SH.input();
    };
    show('Reward rule',hint('<span data-keep>' + esc(card.name) + '</span>') +
      select('Eligible category','bt-eligible',[['','All categories'],...cats().map(c=>[c.id,c.name])],r ? r.cat : '') +
      textField('Cashback %','bt-percent',r ? r.rate : '','5','decimal') +
      moneyField('Monthly cashback cap','bt-cap',r && r.cap || '','Leave blank for no cap.') + error +
      stack(button('save','Save') + (r ? button('drop','Remove rule','',true) : '')), {
        save(){
          const rate = Number(val('bt-percent').trim()), cap = amount('bt-cap');
          if (!(rate>0 && rate<=100) || (val('bt-cap').trim() && !validAmount(cap))) return fail('Check the rate and cap.');
          p.rewards = p.rewards.filter(x=>x.card!==id).concat({card:id,cat:val('bt-eligible'),rate,cap});
          touchCore();back();
        },
        drop(){p.rewards=p.rewards.filter(x=>x.card!==id);touchCore();back();}
      });
  }
  function refundSheet(){
    const list = toolsState().returns.slice().sort((a,b)=>Number(a.done)-Number(b.done)||a.d.localeCompare(b.d));
    show('Pending refunds',stat('Still expected',rs(sum(list.filter(x=>!x.done).map(x=>x.a)))) +
      stack(button('add','Track a refund')) + hint('Mark a refund received after checking your account. This list never changes your balance.') +
      list.map(r=>{
        const f = r.source && findSpend(r.source);
        const matched = f && (f.it.x === 'refund' || f.it.rf >= r.a);
        return panel(stat('<span data-keep>' + esc(r.name) + '</span>',rs(r.a)) + stat(r.done ? 'Received' : r.d < todayKey() ? 'Overdue' : 'Expected by',when(r.d),!r.done && r.d < todayKey()) +
          (!r.done && matched ? hint('Possible refund found. Check your account.') : '') +
          '<div class="two">'+button('toggle',r.done?'Reopen':'Received',r.id,true)+button('edit','Edit',r.id,true)+'</div>');
      }).join(''), {
        add(){refundEdit();},edit(el){refundEdit(el.dataset.v);},
        toggle(el){const r=toolsState().returns.find(x=>x.id===el.dataset.v);if(r){r.done=!r.done;touchCore();render();refundSheet();}}
      });
  }
  function refundEdit(id,source){
    const p=toolsState(), r=p.returns.find(x=>x.id===id || (source && source.id===x.source && !x.done));
    if (!r && p.returns.length>=300) return toast('Remove an old reminder first.');
    show('Track a refund',textField('Merchant','bt-merchant',r?r.name:source?source.n:'','','') +
      moneyField('Expected refund','bt-return',r?r.a:source?source.a:'') +
      date('Expected by','bt-date',r?r.d:iso(addDays(today(),7))) + error +
      stack(button('save','Save')+(r?button('drop','Remove reminder','',true):'')),{
        save(){
          const name=val('bt-merchant').trim(), a=amount('bt-return'), d=val('bt-date');
          if(!name || !validAmount(a) || !d || iso(fromIso(d))!==d) return fail('Check the name, amount and date.');
          if(r) Object.assign(r,{name,a,d});
          else p.returns.push({name,a,d,id:newId(),source:source?source.id:'',done:false});
          touchCore();render();refundSheet();
        },
        drop(){p.returns=p.returns.filter(x=>x!==r);touchCore();render();refundSheet();}
      });
  }
  function refundNotice(){
    const due = toolsState().returns.filter(r=>!r.done && r.d <= todayKey());
    return due.length ? callout('Check pending refunds',rs(sum(due.map(r=>r.a))), 'Review','btrefunds') : '';
  }
  function detective(){
    const data = new Map(), t = today(), ix=index();
    let logged = 0;
    for(let n=0;n<35;n++){
      const d=iso(addDays(t,-n)), b=ix.byDay[d];
      if(n>=7 && checked(d)) logged++;
      if (!b) continue;
      for(const i of b.items){
        if(!eligible(i)) continue;
        const cat=catOf(i.c);
        if(!data.has(cat.id))data.set(cat.id,{cat,now:0,last:0,top:null});
        const row=data.get(cat.id);
        if(n<7){row.now+=i.a;if(!row.top||i.a>row.top.a)row.top=i;}
        else row.last+=i.a;
      }
    }
    const intro=hint('Last 7 days against the weekly average of the previous 28. Only recorded spending counts.') +
      (logged<28 ? hint(uiWord('Recorded days') + ' · ' + logged + '/28. ' + uiWord('Missing days are excluded.')) : '');
    // Require a week's worth of observations before comparing weeks. Explicit no-spend check-ins count.
    if(logged<7)return show('Spending detective',intro+hint('Log more days to compare spending.'));
    const rows=Array.from(data.values()).map(r=>{
      const avg=r2(r.last*7/logged);
      return Object.assign(r,{avg,gap:r2(r.now-avg)});
    }).filter(r=>r.gap>=T(50)&&r.now>=r.avg*1.25&&r.top).sort((a,b)=>b.gap-a.gap);
    show('Spending detective',intro +
      (!rows.length ? hint('No large increases this week.') :
        rows.map(r=>panel(stat(esc(r.cat.name),'+'+rs(r.gap),true)+stat('Last 7 days',rs(r.now))+stat('Weekly average',rs(r.avg))+
          stat('Largest spend',named(r.top)+' · '+rs(r.top.a)) + button('review','Review',r.top.id,true))).join('')),
      {review(el){spendSheet(el.dataset.v);}});
  }
  function reconcile(){
    const keys=fcAccts();
    if(!keys.length) return show('Reconcile account',hint('Add a bank balance first.'));
    const draw=()=>{
      const k=val('bt-bank'), ac=core.accts[k], raw=val('bt-actual').trim(), v=amountValue(raw);
      const delta = v==null || !Number.isFinite(v) || v>=1e12 ? null : r2(v-ac.b);
      const candidates=entries().filter(i=>!i.i&&i.m==='upi'&&i.a>0).sort((a,b)=>b.t-a.t);
      $('#bt-gap').innerHTML=panel(stat('Recorded balance',rs(ac.b)) +
        (!raw?'':delta==null?hint('Check the amount or calculation.'):stat(delta===0?'Balances match':delta<0?'Missing debit':'Missing credit',rs(Math.abs(delta)),delta!==0))) +
        (delta<0 && candidates.length ? hint('Unlinked UPI spends this month. Check these before adding anything.')+
          candidates.slice().sort((a,b)=>Math.abs(a.a+delta)-Math.abs(b.a+delta)).slice(0,6).map(i=>stat(named(i)+' · '+when(i.d),rs(i.a))).join(''):'');
      $('#bt-confirm').disabled=!raw || v===null || v<0 || v>=1e12 || !delta || HIDE;
    };
    show('Reconcile account',select('Account','bt-bank',keys.map(k=>[k,acctName(k)]),keys[0]) +
      moneyField('Bank balance now','bt-actual','') + '<div id="bt-gap" aria-live="polite"></div>' +
      hint('Confirm only after checking. This updates the balance without creating a transaction.') + error +
      stack('<button class="btn" id="bt-confirm" data-sact="confirm">Confirm balance</button>'),{
        init:draw,input(e){if(e.target.id==='bt-bank')$('#bt-actual').value='';draw();},
        confirm(){
          if($('#bt-confirm').disabled)return;
          const k=val('bt-bank'), ac=core.accts[k], before=clone(ac), v=amount('bt-actual');
          if(!ac || HIDE || !Number.isFinite(v) || v>=1e12 || !val('bt-actual').trim() || amountValue(val('bt-actual'))==null)return;
          ac.b0=v;ac.x=Date.now();ac.d=[];ac.u=0;ac.h=1;acctSet(ac);
          summary();
          toast('Balance updated.',()=>{if(core.accts[k]===ac){core.accts[k]=before;touchCore();render();}});
        }
      });
  }
  function roundups(){
    const p=toolsState(), goals=core.goals.filter(g=>!g.target||g.saved<g.target);
    if(!goals.length) return show('Round-up savings',hint('Add a savings goal first.')+stack(button('add','Add a goal')),{add(){goalSheet(null);}});
    const calc=()=>{
      const step=amount('bt-step'), m=CUR().m, unit=Math.round(step*m), done=new Set(p.rounded), list=[];
      if(!validAmount(step)||!Number.isSafeInteger(unit)||unit<1)return {list,total:0};
      for(const i of entries()){
        if(done.has(i.id)||i.x==='lent') continue;
        const diff=(unit-Math.round(i.a*m)%unit)%unit;
        if(diff>0){list.push({i,a:diff/m});done.add(i.id);}
      }
      return {list,total:r2(sum(list.map(x=>x.a)))};
    };
    const draw=()=>{
      const {list,total}=calc(), g=goals.find(x=>x.id===val('bt-goal'));
      $('#bt-sum').innerHTML=panel(stat('Round-ups this month',rs(total)) +
        list.slice(0,5).map(x=>stat(named(x.i)+' · '+rs(x.i.a),'+'+rs(x.a))).join('')+
        (list.length>5?hint('<span>Eligible spends</span> · '+list.length):'')) +
        (g&&g.target&&total>r2(g.target-g.saved)?hint('Choose a smaller step or a different goal.'):'');
      $('#bt-round').disabled=!total||HIDE||!g||!!(g.target&&total>r2(g.target-g.saved));
    };
    show('Round-up savings',hint('Round this month’s spends up to the next multiple. Record savings only after setting the money aside. No bank transfer is made.') +
      moneyField('Round up to','bt-step',p.step)+select('Savings goal','bt-goal',goals.map(g=>[g.id,g.name]),goals[0].id)+
      '<div id="bt-sum"></div>'+error+stack('<button class="btn" id="bt-round" data-sact="record">Record savings</button>'),{
      init:draw,input:draw,record(){
        if($('#bt-round').disabled)return;
        const {list,total}=calc(),g=core.goals.find(x=>x.id===val('bt-goal'));
        if(!g || !total || HIDE || (g.target&&total>r2(g.target-g.saved)))return;
        const before=clone(g),old=p.rounded;
        // Only this month's spends are ever rounded up, so ids from earlier months are let go.
        const here=new Set(entries().map(i=>i.id));
        p.rounded=old.filter(k=>here.has(k)).concat(list.map(x=>x.i.id));p.step=amount('bt-step');
        g.saved=r2(g.saved+total);g.adds.push({d:todayKey(),a:total});g.adds=g.adds.slice(-200);
        summary();
        toast('Savings recorded.',()=>{Object.assign(g,before);p.rounded=old;touchCore();render();});
      }
    });
  }
  function travel(){
    const p=toolsState(), active=p.travel&&p.travel!==core.cur?p.travel:'';
    const code=active || (core.cur==='INR'?'AED':'INR');
    const draw=()=>{
      const c=val('bt-cur'), rate=Number(val('bt-rate'));
      $('#bt-pair').textContent='1 '+c+' → '+core.cur;
      $('#bt-example').textContent=rate>0&&isFinite(rate)?fxs(c,10)+' = '+rs(10*rate):'';
    };
    show('Travel mode',hint('Use a travel currency for the amount box on Home. Your budget stays in your home currency.') +
      select('Currency','bt-cur',CUR_IDS.filter(c=>c!==core.cur).map(c=>[c,c+' · '+curOf(c).n]),code) +
      '<p class="hint" id="bt-pair"></p>'+textField('Exchange rate','bt-rate',fxRate(code)||'','','decimal')+
      '<p id="bt-example" class="hint"></p>'+error+stack(button('save','Use travel currency')+(active?button('stop','End travel mode','',true):'')),{
        init:draw,input(e){if(e.target.id==='bt-cur')$('#bt-rate').value=fxRate(val('bt-cur'))||'';draw();},
        save(){
          const c=val('bt-cur'),r=Number(val('bt-rate'));
          if(!(r>=1e-9&&r<1e9))return fail('Enter an exchange rate.');
          if(draft.amt && (c!==active || r!==fxRate(c)))return fail('Clear the amount on Home first.');
          keepRate(c,r);p.travel=c;saved();
        },
        stop(){if(draft.amt)return fail('Clear the amount on Home first.');p.travel='';saved();}
      });
  }
  // ---- 1.51: what a purchase would change, before it is made. Nothing is logged from here.
  const pair = (label,capA,a,capB,b,warn=false) => '<span>' + label + '</span><div><small>' + capA + '</small><strong>' + a + '</strong></div>' +
    '<div' + (warn ? ' class="bt-low"' : '') + '><small>' + capB + '</small><strong>' + b + '</strong></div>';
  const workTime = h => h < 1 ? plural(Math.max(1,Math.round(h*60)),'minute','minutes') :
    h < 10 && Math.round(h*10)%10 ? (Math.round(h*10)/10) + ' hours' : plural(Math.round(h),'hour','hours');
  function impactOf(a){
    const c = cycle(), ti = todayKey(), limit = limitFor(ti), free = r2(limit - daySpent(ti));
    const o = {a, days:c.daysLeft, limit, free, freeAfter:r2(free - a), limitDays:limit > 0 ? Math.round(a/limit*10)/10 : 0, plan:c.money != null};
    if (o.plan) {
      // the same sum as the preview on Home: this salary less its bills and savings, less what is spent so far
      o.left = r2(c.money - c.spent); o.after = r2(o.left - a); o.short = o.after < 0 ? r2(-o.after) : 0;
      o.day = r2(Math.max(0,o.left)/c.daysLeft); o.dayAfter = r2(Math.max(0,o.after)/c.daysLeft);
    }
    o.goal = core.goals.filter(g => g.monthly > 0 && g.saved < g.target).sort((x,y) => y.monthly - x.monthly)[0] || null;
    o.late = o.goal && o.short ? Math.max(1,Math.ceil(o.short/o.goal.monthly)) : 0;
    const hrs = toolsState().hours, pay = (c.rec && c.rec.salary) || core.salary;
    o.work = hrs > 0 && pay > 0 ? a/(pay*12/(52*hrs)) : 0;
    return o;
  }
  function impact(from){
    const pre = isObj(from) && validAmount(from.a) ? from : null, paid = core.salary > 0 || !!(cycle().rec && cycle().rec.salary > 0);
    const over = (n,word) => n < 0 ? rs(-n) + ' ' + word : rs(n);
    const draw = () => {
      const box = $('#bt-impact'), hb = $('#bt-hours');
      if (hb) {
        const raw = hb.value.trim(), h = Number(raw), was = toolsState().hours, now = raw === '' ? 0 : h >= 1 && h <= 168 ? h : was;
        if (now !== was) { toolsState().hours = now; touchCore(); }
      }
      const a = amount('bt-price');
      $('#bt-impact-more').hidden = !validAmount(a);
      if (!validAmount(a)) { box.innerHTML = hint('Type a price to see what it changes.'); return; }
      const o = impactOf(a);
      box.innerHTML = panel('<div class="bt-pair">' + pair('Left today','Now',over(o.free,'over'),'After',over(o.freeAfter,'over'),o.freeAfter < 0) +
          (o.plan ? pair('Left to spend until payday','Now',over(o.left,'short'),'After',over(o.after,'short'),o.after < 0) +
            pair('For each day until payday','Now',r0(o.day),'After',r0(o.dayAfter),o.after < 0) : '') + '</div>' +
          (o.plan ? '' : hint('Set this month’s salary in Salary plan to see what is left until payday.'))) +
        panel(stat('Days until payday',String(o.days)) +
          (o.limitDays > 0 ? stat('Days of your daily limit',String(o.limitDays)) : '') +
          (o.work > 0 ? stat('Time at work to earn it',workTime(o.work)) : '') +
          (o.goal && o.plan ? (o.short ? stat('Savings goals','May be delayed',true) + hint('If what is short came out of the goal you save the most for:') +
            stat('<span data-keep>' + esc(o.goal.name) + '</span>',plural(o.late,'month','months') + ' later',true)
            : stat('Savings goals','<span class="bt-good">On schedule</span>')) : ''));
    };
    show('Purchase impact',hint('Nothing is logged. This only shows what the purchase would change.') +
      (pre && pre.n ? hint('<span data-keep>' + esc(pre.n) + '</span>') : '') +
      moneyField('Price','bt-price',pre ? pre.a : '') +
      (paid ? textField('Hours you work in a week','bt-hours',toolsState().hours || '','48','decimal','With your salary, this shows the price as time at work.') : '') +
      '<div id="bt-impact" aria-live="polite"></div><div id="bt-impact-more" hidden>' +
      stack(pre && pre.id ? button('back','Back to Wishlist','',true) : button('wish','Add to Wishlist','',true)) + '</div>', {
        init:draw,input:draw,
        wish(){ const a = amount('bt-price'); wishItemSheet('',validAmount(a) ? {a} : null); },
        back(){ wishItemSheet(pre.id); }
      });
  }
  // ---- 1.51: the cashback the reward rules promise for a month, against the credits that came after it
  const monthBack = n => { const t = today(); return iso(new Date(t.getFullYear(),t.getMonth()-n,1)).slice(0,7); };
  const earnedIn = (mk,c,rule) => {
    const e = r2(sum(((months[mk] || {items:[]}).items).filter(i => eligible(i) && i.m === 'card' && i.k === c.id && (!rule.cat || i.c === rule.cat)).map(i=>i.a))*rule.rate/100);
    return rule.cap ? Math.min(e,rule.cap) : e;
  };
  const creditsFor = c => core.x.cb.filter(x => {
    const cd = x.i ? cardByDigits(x.i,1) : null;
    return (cd && cd.id === c.id) || (!!x.n && x.n.trim().toLowerCase() === c.name.trim().toLowerCase());
  });
  // The three months before this one, oldest first. A month can only be met by credits dated after it ends, and each credit is used once.
  function cashbackRows(c,rule){
    const pool = creditsFor(c).map(x => ({d:x.d,a:x.a})).sort((x,y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0);
    const rows = [3,2,1].map(n => {
      const mk = monthBack(n), after = monthBack(n-1) + '-01', want = earnedIn(mk,c,rule);
      let got = 0;
      for (const x of pool) {
        if (x.d < after || !(x.a > 0) || got >= want) continue;
        const take = Math.min(x.a,r2(want-got)); x.a = r2(x.a-take); got = r2(got+take);
      }
      return {mk,want,got,short:Math.max(0,r2(want-got)),last:n === 1};
    });
    return {rows,now:earnedIn(thisMonthKey(),c,rule)};
  }
  function cashbackCheck(){
    const title = 'Cashback check', p = toolsState();
    if (!credit().length) return show(title,hint('Add a credit card to compare rewards.')+stack(button('add','Add a card')),{add(){cardSheet(null);}});
    const ruled = credit().map(c => ({c,rule:p.rewards.find(x => x.card === c.id)})).filter(x => x.rule);
    if (!ruled.length) return show(title,hint('Set a reward rule for a card first. Card optimiser keeps the rules.')+stack(button('rules','Card optimiser')),{rules(){compareCards();}});
    let missing = false;
    const cards = ruled.map(({c,rule}) => {
      const r = cashbackRows(c,rule), shown = r.rows.filter(x => x.want > 0);
      const late = r2(sum(shown.filter(x => !x.last).map(x => x.short))), wait = r2(sum(shown.filter(x => x.last).map(x => x.short)));
      if (late > 0) missing = true;
      return panel('<b data-keep>' + esc(c.name) + '</b>' +
        hint('<span>' + (rule.cat ? esc(catOf(rule.cat).name) : 'All categories') + '</span> · '+rule.rate+'%') +
        (shown.length ? '<div class="bt-pair">' + shown.map(x => pair(monthName(x.mk),'Expected',rs(x.want),'Credited',rs(x.got),x.short > 0 && !x.last)).join('') + '</div>' +
          (late > 0 ? stat('Not credited for earlier months',rs(late),true) : '') +
          (wait > 0 ? stat('Last month, still to come',rs(wait)) : '') +
          (late <= 0 && wait <= 0 ? '<div class="bt-line bt-good"><b>All of it has come</b></div>' : '')
          : hint('No purchase on this card earned cashback in the last three months.')) +
        (r.now > 0 ? stat('Expected so far this month',rs(r.now)) : '') +
        button('credit','Add a credit for this card',c.id,true));
    }).join('');
    show(title,hint('Uses your reward rules and the purchases logged on each card. Cashback for a month is looked for in credits dated after that month.') + cards +
      (missing ? hint('Ask the bank about what has not come, or add the credit if it came another way.') : ''), {
        credit(el){ const c = cardById(el.dataset.v); cbItemSheet('',{n:c ? c.name : '',then:cashbackCheck}); }
      });
  }
  return {breakdown,weekend,recovery,delay,rankCards,compareCards,refundSheet,refundEdit,refundNotice,detective,reconcile,roundups,travel,impact,impactOf,cashbackCheck,cashbackRows};
})();
function travelCode(){
  const c=toolsState().travel;
  return c && c!==core.cur && fxRate(c)>0 ? c : '';
}
function homeAmount(){
  const c=travelCode(), a=amountValue(draft.amt,false,c ? curOf(c).m : 0);
  if(!c) return {a:a||0};
  const signs={'₹':'INR',RS:'INR','$':'USD','€':'EUR','£':'GBP'};
  const codes=String(draft.amt).toUpperCase().match(/[₹$€£]|RS|INR|AED|SAR|QAR|OMR|KWD|BHD|USD|EUR|GBP/g)||[];
  if(codes.some(x=>(signs[x]||x)!==c))return {a:0,mismatch:true};
  const converted=r2(a*fxRate(c));
  return a>0 && converted>0 && converted<1e12 ? {a:converted,fx:c+' '+a,fq:1} : {a:0};
}
Object.assign(A,{
  btday:budgetTools.breakdown, btrecover:budgetTools.recovery, btweek:budgetTools.weekend, btdelay:budgetTools.delay,
  btcard:budgetTools.compareCards, btrefunds:budgetTools.refundSheet, btcheck:budgetTools.reconcile, btdetect:budgetTools.detective,
  btround:budgetTools.roundups, bttravel:budgetTools.travel, btimpact:() => budgetTools.impact()
});
