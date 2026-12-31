import {test} from 'node:test';import assert from 'node:assert/strict';import {load} from './helpers/platform.mjs';
const {workspaceTarget,sheetTitle}=await load('map-shell'),{rolePages}=await load('access');
const origin='https://ai-arenda.example',owner=rolePages.owner.map(p=>p.id);

test('a link to a section of the same workspace opens as a sheet over the map',()=>{
 assert.deepEqual(workspaceTarget('/workspace/owner/bookings',origin,'owner',owner),{section:'bookings',search:'',path:'/workspace/owner/bookings'});
 assert.deepEqual(workspaceTarget(origin+'/workspace/owner/operations?tab=finance',origin,'owner',owner),{section:'operations',search:'?tab=finance',path:'/workspace/owner/operations?tab=finance'});
 assert.equal(workspaceTarget('/workspace/owner/map',origin,'owner',owner).section,'map');
});

test('another role, another site and unknown addresses are left to the browser',()=>{
 assert.equal(workspaceTarget('/workspace/guest/bookings',origin,'owner',owner),null);
 assert.equal(workspaceTarget('https://other.example/workspace/owner/bookings',origin,'owner',owner),null);
 assert.equal(workspaceTarget('/workspace/owner/unknown',origin,'owner',owner),null);
 assert.equal(workspaceTarget('/workspace/owner/bookings/extra',origin,'owner',owner),null);
 assert.equal(workspaceTarget('/admin',origin,'owner',owner),null);
 assert.equal(workspaceTarget('/join/cleaner',origin,'owner',owner),null);
 assert.equal(workspaceTarget('javascript:alert(1)',origin,'owner',owner),null);
});

test('every section of every role has a name for the head of its sheet',()=>{
 for(const role of ['guest','owner','cleaner'])for(const page of rolePages[role])if(page.id!=='map')assert.ok(sheetTitle(role,page.id),role+'/'+page.id);
 assert.equal(sheetTitle('owner','account'),'Меню');
 // Q-967: the plate «Брони» opens a page of the same name.
 assert.equal(sheetTitle('owner','bookings'),'Брони');
 assert.equal(sheetTitle('guest','bookings'),'Мои брони');
});

test('the menu is short: a few rows open their own screens, the rest stays one tap away', async () => {
  const { readFileSync } = await import('node:fs');
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  {
    // The app is shorter still: two rows about what goes on (the autopilot, the profile), then settings and help.
    // The notices open from the bell over the map, next to the chats, in a sheet of their own name.
    // «autopilot» is the owner's and the cleaner's (a guest has no row and no page, 2026-11-29): the journal and the rules of
    // the owner, the plan of the cleaner, both inside ScreenGuard so a failed draw does not close the app.
    // Reliability is read inside the profile; the data pages and joining another role are inside the settings.
    const text = read('mobile/src/AccountControl.tsx');
    // «money» is the owner's «Доходы» (OwnerAnalytics.tsx).
    assert.match(text, /type MenuView=''\|'money'\|'notices'\|'autopilot'\|'profile'\|'settings'\|'safety'/);
    assert.match(text, /owner&&<Row icon="chart"[^>]*title=\{t\('Доходы'\)\}/, 'only the owner has «Доходы»');
    for (const view of ['notices', 'autopilot', 'profile', 'settings']) assert.ok(text.includes("view==='" + view + "'"), view);
    for (const title of ['Автопилот', 'Настройки', 'Помощь']) assert.match(text, new RegExp("<Row (?:[^<>]*? )?title=\\{t\\('" + title + "'\\)\\}"), title);
    assert.doesNotMatch(text, /title=\{t\('(Надёжность|Что сделал ИИ|Тариф и автопилот)'\)\}[^\n]*onPress=\{\(\)=>go/, 'no separate rows for what the three rows hold');
    // The owner's autopilot is its own screen (journal and rules in tabs), the performer's journal lives in its plan screen.
    assert.match(text, /view==='autopilot'&&\(owner\|\|worker\)&&<ScreenGuard [^\n]*owner\?<OwnerAutopilot [^\n]*journal=\{journal\}[^\n]*:<NativeAutopilotPlan [^\n]*journal=\{journal\}/);
    // The owner's map is the feed of things to do (OwnerFeed.tsx, 2026-12-09): the autopilot is a row of the feed and the bell
    // left the plate, so the owner's menu has «Уведомления» in the place where the cleaner's has «Автопилот».
    assert.match(text, /active!=='guest'&&\(active==='owner'\?<Row icon="bell" tint=\{ink\} title=\{t\('Уведомления'\)\}[^\n]*?:<Row icon="shanyrak" tint=\{ink\} title=\{t\('Автопилот'\)\}/);
    const pilot = read('mobile/src/OwnerAutopilot.tsx');
    assert.match(pilot, /<AiJournal [^\n]*icons\/><\/Group>/);
    assert.match(pilot, /{rules&&<NativeDecisionRules /);
    // The profile opens with the reliability card: the score, its word and up to three facts.
    // D-067 (Q-830): the guest's head is three numbers in a row (reliability, stays, identity), the others keep the card.
    assert.match(text, /view==='profile'&&<>\s*\{active==='guest'\?<View>[\s\S]*?style=\{m\.trio\}[\s\S]*?<\/View>:<View accessible accessibilityLabel=\{[^\n]*scoreText,trustLabel/);
    assert.match(text, /view==='settings'&&[\s\S]*title=\{t\('Данные и безопасность'\)\} onPress=\{\(\)=>go\('safety'\)\}\/>\{join\.map/);
    assert.match(text, /'properties','bookings','cleaning','calendar'\]:\['jobs'\]/, "the owner's objects, bookings, cleanings and calendar and the cleaner's search for jobs live on the map");
    assert.equal(text.match(/title=\{t\('Уведомления'\)\}/g)?.length, 1, 'the only row for the notices is the owner\'s: the others have the bell on the map');
    // A page of the menu gives its name and «‹» to the sheet's own head (one head per sheet); without that head it draws its own.
  assert.match(text, /\{!onHead&&!!view&&view!=='notices'&&/);
  assert.match(read('mobile/App.tsx'), /<AccountControl onHead=\{setMenuHead\}/);
    // The language is chosen in the menu itself, not hidden in the settings.
    assert.match(text, /!view&&[\s\S]*<LangSwitch /);
    // The notices of the menu are the events of the role; a new one is said over the map, not written into the chat.
    assert.match(text, /roleEvents\(notices,active\)/);
    const app = read('mobile/App.tsx');
    assert.match(app, /freshEvents\(state\.notifications as Row\[\],seen\.current,selectedRole!\)/);
    assert.match(app, /<NoticeToast /);
    assert.doesNotMatch(app, /Появились новые события/);
  }
  assert.match(read('mobile/src/WorkspaceNavigation.tsx'), /Чаты, непрочитанных: /);
  assert.match(read('mobile/App.tsx'), /<MapChatsButton busy=\{busy\} unread=\{unread\}/);
  assert.match(read('mobile/App.tsx'), /chats=\{<>[^\n]*?\{selectedRole!=='owner'&&<MapNoticesButton busy=\{busy\} unread=\{newNotices\} onPress=\{\(\)=>\{setMenuStart\('notices'\);openPage\('account'\);\}\}\/>\}<MapChatsButton /);
  assert.match(read('mobile/src/WorkspaceNavigation.tsx'), /Уведомления, новых: /);
});
