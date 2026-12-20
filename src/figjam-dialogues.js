(function () {
  const pages = Object.create(null);
  const v = () => State.variables;
  function migrate() {
    const s=v();
    s.chuckFirstDone ??= Boolean(s.chuckMet);
    if(s.fjVersion===1)return;
    s.fjKMet ??= false;
    s.fjIName ??= Boolean(s.mechanicGreeted);
    s.fjSteakBought ??= Boolean(s.steak||s.steakUsed||s.paid);
    s.fjEmptyWallet ??= Boolean(s.paid);
    s.fjVersion=1;
  }
  const label = id => window.WestcoastNarrative.labels['FJO_' + id];
  function lines(id, events = {}) {
    return window.WestcoastNarrative.blocks['FJ_' + id].steps.map((step, i) => ({
      ...step, onEnter: () => { if (events[i]) events[i](v()); }
    }));
  }
  const q = (id, passage, kind = 'choice') => ({ id: 'FJO_' + id, text: label(id), passage, kind });
  const leaveK = () => q('leave', 'CafeTalk', 'leave');
  const leaveI = () => q('leave', 'Cafe', 'leave');
  const next = target => q('next', target, 'next');
  const page = (steps = [], choices = []) => ({ steps, choices });
  const kt = () => [next('KristinTopics')];
  const it = () => [next('MechanicTopics')];
  pages.Kristin = () => page(lines('wrong'), [leaveK()]);
  pages.KristinTalk = () => page(lines(v().kristinGreeted ? 'kAgain' : 'kHello', {0: s => s.kristinGreeted = true}), topicsK());
  function topicsK() {
    const s = v(), a = [];
    if (!s.chuckOut) a.push(q(s.chuckInfo ? 'chuckRepeat' : s.fjDirected ? 'chuckDirected' : 'chuck', 'FJKChuck'));
    if (!s.cafeAsked) a.push(q('place', 'FJKPlace'));
    if (s.cafeAsked && !s.fjMotherAsked) a.push(q('mother', 'FJKMother'));
    if (!s.fjKMet) a.push(q('meet', 'FJKMeet'));
    if (s.fjKMet && !s.fjPersonalDone) a.push(q(['dream','dreamMore','reaction','answerWhy'][s.fjPersonalStage || 0], 'FJKPersonal'));
    if (s.wallSeen && !s.fjPhotosAsked) a.push(q('photos', 'FJKPhotos'));
    if (s.megJackGreetingPending && !s.fjGreetingsPassed) a.push(q('greetings', 'FJKGreetings'));
    a.push(q('menu', 'FJKMenu'));
    if ((s.fjSteakKnown || s.noteRead) && (!s.fjSteakBought || s.steakUsed)) a.push(q('steak', 'FJKOrder'));
    if (s.bikeBroken && !s.paid && !s.fixed) a.push(q(s.mechanicProfessionKnown ? 'mechanicKnown' : 'mechanic', 'FJKMechanic'));
    a.push(leaveK()); return a;
  }
  pages.KristinTopics = () => page([], topicsK());
  pages.FJKPlace = () => page(lines('place', {1:s=>s.cafeAsked=true}), kt());
  pages.FJKMother = () => page(lines('mother', {3:s=>s.fjMotherAsked=true}), kt());
  pages.FJKMeet = () => page(lines('meet', {1:s=>s.kristinKnown=true,2:s=>s.fjKMet=true}), kt());
  pages.FJKChuck = () => v().chuckInfo
    ? page(lines('chuckRepeat'), kt())
    : page(lines(v().fjDirected ? 'chuckDirected' : 'chuck', {0:s=>s.fjKSearch=true,3:s=>{s.chuckInfo=true;s.porridge=true;s.backyardUnlocked=true;}}), kt());
  pages.FJKPhotos = () => page(lines('photos', {4:s=>s.fjKFather=true,5:s=>s.fjPhotosAsked=true}), kt());
  pages.FJKGreetings = () => page(lines('greetings', {3:s=>s.fjGreetingsPassed=true}), kt());
  pages.FJKMenu = () => {
    const knew = v().fjSteakKnown || v().noteRead;
    return page(lines(knew ? 'menuKnown' : 'menu', {1:s=>s.fjSteakKnown=true}), kt());
  };
  pages.FJKOrder = () => v().steakUsed ? page(lines('soldOut'), kt())
    : page(lines('order'), [q('buy','FJKBuy'), q('changedMind','KristinTopics'), leaveK()]);
  pages.FJKBuy = () => {
    if (v().fjSteakBought || v().steakUsed) return page(lines('soldOut'), kt());
    return v().wallet && !v().paid ? page(lines('buy', {1:s=>{s.steak=true;s.fjSteakBought=true;}}), kt()) : page(lines('noMoney'), kt());
  };
  pages.FJKMechanic = () => page(lines(v().mechanicProfessionKnown ? 'mechanicKnown' : 'mechanic', {1:s=>{s.fjIName=true;s.mechanicProfessionKnown=true;}}), kt());
  pages.FJKPersonal = () => {
    const stage = v().fjPersonalStage || 0;
    if (stage === 3) return pages.FJKWhyChoices();
    if (stage === 2) return pages.FJKReaction();
    if (stage === 1) return pages.FJKContinue();
    return page(lines('dream', {3:s=>s.fjPersonalStage=1}), continueK());
  };
  const continueK = () => [q('whatHappened','FJKMotherIll'),q('dontPry','KristinTopics'),leaveK()];
  pages.FJKContinue = () => page([], continueK());
  pages.FJKMotherIll = () => page(lines('motherIll', {1:s=>s.fjPersonalStage=2}), reactionK());
  const reactionK = () => [q('regret','FJKRegret'),q('sympathy','FJKSympathy'),q('endPersonal','FJKEnd'),leaveK()];
  pages.FJKReaction = () => page([], reactionK());
  pages.FJKRegret = () => page(lines('regret'), [next('FJKWhy')]);
  pages.FJKSympathy = () => page(lines('sympathy'), [next('FJKWhy')]);
  pages.FJKEnd = () => {v().fjPersonalDone=true;return page([],topicsK());};
  function whyK() {
    const a=[];
    a.push(q('inheritance','FJKInheritance'),q('truth','FJKTruth'),q('decline','FJKEnd'),leaveK());
    return a;
  }
  pages.FJKWhy = () => v().fjPersonalDone ? page([], topicsK()) : page(lines('why',{0:s=>s.fjPersonalStage=3}),whyK());
  pages.FJKWhyChoices = () => page([],whyK());
  for (const [name,block] of [['Lie','lie'],['Vague','vague'],['Inheritance','inheritance'],['Truth','truth']]) {
    pages['FJK'+name] = () => page(lines(name==='Vague'&&v().fjKSearch?'vagueKnown':block, {0:s=>{s.fjPersonalDone=true;s.fjArrivalAnswer=block;if(name==='Truth')s.fjKSearch=true;}}),kt());
  }
  const prof = s => Boolean(s.mechanicProfessionKnown);
  function topicsI() {
    const s=v(),a=[];
    if (!s.mechanicGreeted) a.push(q(s.fjIName?'iMeetKnown':'iMeet','FJIMeet'));
    if (s.mechanicGreeted&&!s.fjIOrigin) a.push(q('origin','FJIOrigin'));
    if (s.fjIOrigin&&!prof(s)) a.push(q('workResume','FJIWorkResume'));
    if (!s.chuckOut) a.push(q('iChuck','FJIChuck'));
    if (s.bikeBroken&&prof(s)&&!s.paid&&!s.fixed) a.push(q('help','FJIHelp'));
    if (s.paid&&s.tool&&!s.fixed) a.push(q('reminder','FJIReminder'));
    a.push(leaveI());return a;
  }
  pages.MechanicTopics = () => page([],topicsI());
  pages.MechanicTalk = () => {
    const s = v();
    if (s.fjIVisited) return page(lines('iAgain'), topicsI());
    s.fjIVisited = true;
    return page([], !s.chuckOut ? [q('iChuck','FJIChuck'), leaveI()] : topicsI());
  };
  pages.FJIMeet = () => page(lines(v().fjIName?'iMeetKnown':'iMeet',v().fjIName
    ? {0:s=>s.mechanicGreeted=true}
    : {1:s=>s.fjIName=true,3:s=>s.mechanicGreeted=true}),it());
  pages.FJIOrigin = () => page(lines('origin',{1:s=>s.fjIOrigin=true}),[
    ...(!prof(v())?[q('work','FJIWork')]:[]),q('otherQuestions','MechanicTopics'),leaveI()]);
  pages.FJIWork = () => page(lines('work',{1:s=>s.mechanicProfessionKnown=true}),it());
  pages.FJIWorkResume = () => page(lines('workResume',{1:s=>s.mechanicProfessionKnown=true}),it());
  pages.FJIChuck = () => page(lines(v().fjIChuckAsked?'iChuckAgain':'iChuck',{1:s=>s.fjIChuckAsked=true}),it());
  pages.FJIHelp = () => page(lines(v().fjPaymentRequested?'helpAgain':'help',{1:s=>s.fjPaymentRequested=true}),it());
  pages.FJIReminder = () => page(lines('reminder'),it());
  pages.Mechanic = () => {
    const s=v();
    if(s.item==='wallet'&&s.wallet&&!s.paid&&s.bikeBroken&&s.fjPaymentRequested&&s.fjSteakBought) return {redirect:'MechanicPay'};
    if (s.item==='wallet' && s.wallet && s.bikeBroken && !s.paid && !s.fjPaymentRequested) return {redirect:'MechanicTopics'};
    return page(lines(s.item==='wallet'&&!s.bikeBroken?'tooEarly':'wrong'),[leaveI()]);
  };
  pages.MechanicPay = () => {
    const s=v();
    if(!(s.item==='wallet'&&s.wallet&&!s.paid&&s.bikeBroken&&s.fjPaymentRequested&&s.fjSteakBought))return page(lines('wrong'),[leaveI()]);
    return page(lines('pay',{5:s=>{s.wallet=false;s.fjEmptyWallet=true;s.paid=true;s.tool=true;s.item='';}}),it());
  };
  pages.FJWalletEmpty = () => ({...page(lines('emptyWallet')),terminal:'end'});
  const house = (block, choices = [], events = {}) => page(
    window.WestcoastNarrative.blocks['FJH_' + block].steps.map((step, index) => ({
      ...step, onEnter: () => { if (events[index]) events[index](v()); }
    })), choices);
  const hq = (id, target) => q('h' + id, 'FJH' + target);
  const hWhere = () => [hq('What', 'AskHistory'), hq('Where', 'AskWhere')];
  const hFarewell = () => [hq('Thanks', 'Thanks'), hq('Leave', 'Leave')];
  pages.HouseTopics = () => page([], [hq('Wrong', 'Wrong'), hq('Search', 'Search')]);
  pages.FJHWrong = () => house('wrong', [hq('Crazy', 'Crazy'), hq('Yes', 'Yes'), hq('NotQuite', 'NotQuite'), hq('Father', 'Father')]);
  pages.FJHSearch = () => house('search', [next('FJHSearchCharles')], {1:s=>{s.fjJackKnown=true;s.fjMegKnown=true;}});
  pages.FJHCrazy = () => house('crazy', [hq('Charles', 'Charles'), hq('Nickname', 'Nickname')]);
  pages.FJHYes = () => house('yes', [next('FJHArrivalExplanation')]);
  pages.FJHArrivalExplanation = () => house('arrivalExplanation', [next('FJHAskWhere')]);
  pages.FJHNotQuite = () => house('notQuite', [next('FJHAskHistory')]);
  pages.FJHFather = () => house('father', hWhere());
  pages.FJHCharles = () => house('charles', [next('FJHArrivalExplanation')]);
  pages.FJHSearchCharles = () => house('searchCharles', [next('FJHAskHistory')]);
  pages.FJHNickname = () => house('nickname', [next('FJHHistory')]);
  pages.FJHAskHistory = () => house('askHistory', [next('FJHHistory')]);
  pages.FJHHistory = () => house('history', [next('FJHAskWhere')]);
  pages.FJHAskWhere = () => house('askWhere', [next('FJHLocation')]);
  pages.FJHLocation = () => house('location', [hq('Directions', 'Directions'), hq('Map', 'Map')]);
  pages.FJHDirections = () => house('directions', hFarewell());
  pages.FJHMap = () => house('map', [hq('Succeeded', 'Succeeded'), hq('Cool', 'Cool')]);
  pages.FJHSucceeded = () => house('succeeded', hFarewell());
  pages.FJHCool = () => house('cool', hFarewell());
  pages.FJHThanks = () => house('thanks', [next('FJHGreeting')]);
  pages.FJHLeave = () => house('leave', [next('FJHGreeting')]);
  pages.FJHGreeting = () => ({
    ...(v().fjJackKnown && v().fjMegKnown
      ? house('greeting')
      : house('greetingIntroductions', [], {0:s=>{s.fjMegKnown=true;},1:s=>{s.fjJackKnown=true;}})),
    terminal:'house-exit'
  });
  const worker = block => page(window.WestcoastNarrative.blocks['FJW_' + block].steps);
  pages.PatronTwoTalk = () => {
    const s = v();
    if (s.fjWorkerSpoken) return {...worker(s.fjWorkerRude ? 'repeatRude' : 'repeatNormal'), terminal:'end'};
    const topic = s.bikeBroken ? q('workerMechanic','FJWMechanic') :
      s.chuckOut ? q('workerMood','FJWMood') : q('workerChuck','FJWChuck');
    return page([], [topic, q('workerLeave','Cafe','leave')]);
  };
  // All three initial topics join the same response choice on the FigJam board.
  function workerResponse(block) {
    const steps = worker(block).steps.map(step => ({...step}));
    steps.at(-1).onEnter = () => {
      v().fjWorkerSpoken = true;
      if (block === 'chuck') v().fjDirected = true;
    };
    return page(steps, [q('workerRude','FJWRude'), q('workerThanks','FJWThanks')]);
  }
  pages.FJWChuck = () => workerResponse('chuck');
  pages.FJWMood = () => workerResponse('mood');
  pages.FJWMechanic = () => workerResponse('mechanic');
  pages.FJWThanks = () => ({...worker('thanks'), terminal:'end'});
  pages.FJWRude = () => ({...worker('rude'), terminal:'end',
    steps: worker('rude').steps.map((step, index) => ({...step,
      onEnter: index === 0 ? () => {v().fjWorkerRude=true;} : undefined}))});
  const bob = block => window.WestcoastNarrative.blocks['FJB_' + block].steps.map(step => ({...step}));
  function bobTopics() {
    const s = v(), options = [];
    if (!s.chuckInfo && !s.chuckMet) options.push(q('bChuck','FJBChuck'));
    options.push(q(s.capOriginKnown ? 'bCapRepeat' : 'bCap', s.capOriginKnown ? 'FJBCapRepeat' : 'FJBCap'));
    if (s.chuckFirstDone && s.capOriginKnown && s.card && s.cardSigned && !s.cap) options.push(q('bTrade','FJBTrade'));
    options.push(q('bLeave','Cafe','leave'));
    return options;
  }
  pages.PatronOneTalk = () => page([], bobTopics());
  pages.PatronOne = () => v().item === 'card' && v().card && v().chuckFirstDone && v().capOriginKnown && v().cardSigned && !v().cap
    ? {redirect:'PatronOneTrade'} : v().item === 'card' && !v().cardSigned
      ? {...page(bob('unsignedCard')),terminal:'end'} : page(lines('wrong'), [q('bLeave','Cafe','leave')]);
  pages.PatronOneTrade = () => pages.FJBTrade();
  pages.FJBChuck = () => {
    const known = Boolean(v().kristinKnown);
    const steps = bob('chuck');
    steps.at(-1).onEnter = () => {v().fjBobChuckAsked=true;v().fjDirected=true;};
    if (!known) {
      const explanation = bob('kristinWho');
      explanation.at(-1).onEnter = () => {v().kristinKnown=true;};
      steps.push(...explanation);
    }
    steps.push(...bob('chuckEnd'));
    return page(steps, [next('PatronOneTalk')]);
  };
  pages.FJBCap = () => page(bob('cap'), [q('bYes','FJBYes'),q('bWhy','FJBWhy')]);
  pages.FJBYes = () => page(bob('yes'), [next('FJBCapEnd')]);
  pages.FJBWhy = () => page(bob('why'), [next('FJBCapEnd')]);
  pages.FJBCapEnd = () => {
    const known = Boolean(v().kristinKnown);
    const steps = bob('capEnd');
    steps[4].onEnter = () => {v().fjBobName=true;};
    if (!known) {
      const explanation = bob('waitressName');
      explanation.at(-1).onEnter = () => {v().kristinKnown=true;};
      steps.splice(5, 0, ...explanation);
    }
    steps.at(-1).onEnter = () => {v().patronOneGreeted=true;v().capOriginKnown=true;};
    return page(steps, [next('PatronOneTalk')]);
  };
  pages.FJBCapRepeat = () => page(bob('capRepeat'), [next('PatronOneTalk')]);
  pages.FJBTrade = () => {
    const s = v();
    if (!s.chuckFirstDone || !s.card || !s.cardSigned || !s.capOriginKnown || s.cap) return page([],bobTopics());
    const steps = bob('trade');
    steps[9].onEnter = () => {s.card=false;s.cardSigned=false;s.cap=true;s.item='';};
    return {...page(steps),terminal:'end'};
  };
  pages.BackyardLocked = () => ({...page(window.WestcoastNarrative.blocks.BackyardLocked.steps),terminal:'end'});
  pages.InspectMap = () => {
    const steps = window.WestcoastNarrative.blocks.InspectMap.steps.map(step => ({...step}));
    steps.at(-1).onEnter = () => {v().noteRead=true;v().fjSteakKnown=true;};
    return page(steps);
  };
  const chuck = (block, events = {}) => page(window.WestcoastNarrative.blocks['FJChuck' + block].steps.map((step, i) => ({
    ...step, onEnter: () => {if (events[i]) events[i](v());}
  })));
  pages.ChuckFirst = () => ({...chuck('Start'), choices:[q('chuckHey','FJChuckHeyNotice'),q('chuckStand','FJChuckStand')]});
  pages.FJChuckStand = () => {
    v().fjChuckStandCount = (v().fjChuckStandCount || 0) + 1;
    return {...chuck('Stand'), choices: v().fjChuckStandCount >= 3
      ? [next('FJChuckNotice')] : [q('chuckHey','FJChuckHeyNotice'),q('chuckStand','FJChuckStand')]};
  };
  pages.FJChuckNotice = () => ({...chuck('Notice'),choices:[q('chuckHarvey','FJChuckHarvey'),q('chuckDeny','FJChuckDeny')]});
  pages.FJChuckHeyNotice = () => ({...chuck('HeyNotice'),choices:[q('chuckHarvey','FJChuckHarvey'),q('chuckDeny','FJChuckDeny')]});
  const finishChuck = s => {s.chuckMet=true;s.chuckFirstDone=true;};
  const chuckRepeatChoices = () => [q('chuckAgain','FJChuckAgain'),q('chuckLeave','Backyard','leave')];
  function finishFirstChuck(block) {
    const result = chuck(block);
    result.steps.at(-1).onEnter = () => finishChuck(v());
    return {...result, choices: chuckRepeatChoices()};
  }
  pages.FJChuckHarvey = () => finishFirstChuck('Harvey');
  pages.FJChuckDeny = () => finishFirstChuck('Deny');
  pages.FJChuckAgain = () => ({...chuck('Again'), choices: chuckRepeatChoices()});
  pages.Chuck = () => {
    const s=v();
    if (!s.chuckMet) return s.item ? {...page(window.WestcoastNarrative.blocks.Chuck_1.steps),terminal:'end'} : {redirect:'ChuckFirst'};
    if (s.item==='photo'&&s.photo&&!s.photoUsed) return {redirect:'MemoryPhoto'};
    if (s.item==='steak'&&s.steak&&!s.steakUsed) return {redirect:'MemorySteak'};
    if (s.item==='cap'&&s.cap&&!s.capUsed) return {redirect:'MemoryCap'};
    if (s.item==='photo'&&s.photoUsed) return {...page(window.WestcoastNarrative.blocks.Chuck_5.steps),terminal:'end'};
    if (s.item==='steak'&&s.steakUsed) return {...page(window.WestcoastNarrative.blocks.Chuck_6.steps),terminal:'end'};
    if (s.item==='cap'&&s.capUsed) return {...page(window.WestcoastNarrative.blocks.Chuck_7.steps),terminal:'end'};
    if (s.item==='wallet'&&!s.attemptOver) return {...page(window.WestcoastNarrative.blocks.ChuckWallet.steps),terminal:'end'};
    if (s.item) return {...page(window.WestcoastNarrative.blocks.Chuck_8.steps),terminal:'end'};
    if (s.attemptOver) return {...chuck(s.bikeBroken?'AfterBike':'After'),terminal:'end'};
    return page([], chuckRepeatChoices());
  };
  const finale = (block, events = {}) => lines('final' + block, events);
  const fq = (id, target) => q('final' + id, 'FJFinal' + target);
  pages.FinaleLines = () => page(finale('Start'), [fq('Harvey','Harvey'), fq('Son','Son')]);
  pages.FJFinalHarvey = () => page(finale('Harvey'), [fq('QuestionFather','QuestionFather'), fq('QuestionName','QuestionName')]);
  pages.FJFinalSon = () => page(finale('Son'), [fq('QuestionFather','QuestionFather'), fq('QuestionName','QuestionName')]);
  pages.FJFinalQuestionFather = () => page(finale('QuestionFather'), [next('FJFinalFatherStory')]);
  pages.FJFinalQuestionName = () => page(finale('QuestionName'), [next('FJFinalFatherStory')]);
  pages.FJFinalFatherStory = () => page(finale('FatherStory'), [fq('Money','Money'), fq('Unknown','Unknown')]);
  pages.FJFinalMoney = () => page(finale('Money'), [next('FJFinalClue')]);
  pages.FJFinalClue = () => page(finale('Clue'), [fq('Thanks','Thanks'), fq('Think','Think')]);
  pages.FJFinalThanks = () => page(finale('Thanks'), [next('FJFinalBye')]);
  pages.FJFinalThink = () => page(finale('Think'), [next('FJFinalBye')]);
  pages.FJFinalUnknown = () => page(finale('Unknown'), [next('FJFinalClue')]);
  pages.FJFinalBye = () => page(finale('Bye'), [q('next','Epilogue','next')]);
  setup.figjamDialogue={has:name=>Object.hasOwn(pages,name),page:name=>{migrate();return pages[name]();},migrate};
  setup.figjamLegacyStep = (id, step) => {
    const s=v();
    if(id==='CafeMenuSign' && /соус|стейки/i.test(step.text))s.fjSteakKnown=true;
    if(id==='InspectMap' && /стейк/i.test(step.text))s.fjSteakKnown=true;
    if(id==='PatronOneChuck'){
      if(/официант/i.test(step.text))s.fjDirected=true;
      if(/Кристин/.test(step.text))s.kristinKnown=true;
    }
    if(id==='CapTalkEnd' && /Кристин/.test(step.text))s.kristinKnown=true;
    if(id==='PatronTwoChuck' && /официант|Кристи/.test(step.text))s.fjDirected=true;
    if(id==='MemorySteak'||id==='FJMemorySteak'){
      if(/АМНЯМ|принимается есть/.test(step.text)){s.steak=false;s.steakUsed=true;}
      if(/Кристин/.test(step.text))s.kristinKnown=true;
    }
  };
})();
