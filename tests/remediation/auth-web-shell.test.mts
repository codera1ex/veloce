import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

for(const realm of ['gym','admin']){
 test(realm+' shell has a native accessible motion disclosure and preserves device setting',()=>{
  const root='apps/'+realm+'-web/src/app/login/';
  const page=readFileSync(root+'page.tsx','utf8'), css=readFileSync(root+'portal-login.module.css','utf8');
  assert.match(page,/<details className=\{ui.motionControls\}>/);
  assert.match(page,/<summary>Motion preferences<\/summary>/);
  assert.match(page,/type="checkbox" checked=\{motionPaused\}/);
  assert.match(page,/data-motion-paused=\{motionPaused\}/);
  assert.doesNotMatch(page,/data-motion-replay|Pause motion|Resume motion/);
  assert.match(css,/prefers-reduced-motion: reduce/);
  assert.match(css,/animation-play-state:paused/);
  assert.match(css,/:is\(summary,input\):focus-visible/);
 });
 test(realm+' workspace has a signed-in heading and privacy notice without retaining draft fields',()=>{
  const root='apps/'+realm+'-web/src/app/login/';
  const page=readFileSync(root+'page.tsx','utf8');
  assert.match(page,realm==='gym'?/signedIn\?'Gym workspace':'Gym sign-in'/:/signedIn\?'Platform workspace':'Super Admin sign-in'/);
  assert.match(page,/leaving or returning to this workspace may clear unsaved form fields/);
  assert.match(page,/Any unsaved workspace fields were cleared for privacy/);
  assert.match(page,/useState\(false\).*;/);
  assert.match(page,/setWorkspaceCleared\(false\);if\(!await logout\(\)\)/);
  assert.doesNotMatch(page,/localStorage|sessionStorage/);
 });
}
test('owner reset provides ordinary direct restart without retaining prior link',()=>{
 const page=readFileSync('apps/gym-web/src/app/reset-password/page.tsx','utf8');
 assert.match(page,/proof.current=null;setReady\(false\);setRequested\(false\);setMessage\(''\)/);
 assert.match(page,/Request a new reset link<\/button>/);
});

test('secondary account routes expose a local motion preference outside their business forms',()=>{
 const pages=[
  'apps/gym-web/src/app/register/registration.tsx',
  'apps/gym-web/src/app/reset-password/page.tsx',
  'apps/gym-web/src/app/recover/page.tsx',
  'apps/admin-web/src/app/recover/page.tsx'
 ];
 for(const path of pages){
  const page=readFileSync(path,'utf8');
  const disclosure=page.indexOf('<details className={ui.motionControls}>');
  const form=page.indexOf('<form');
  assert.ok(disclosure>=0&&form>disclosure,path+' motion control before business forms');
  assert.match(page,/<summary>Motion preferences<\/summary><label><input type="checkbox" autoComplete="off"\/> Reduce decorative motion<\/label>/);
  assert.match(page,/Motion reduced by your device preference/);
 }
});
for(const realm of ['gym','admin']){
 test(realm+' secondary automatic motion is conditional on an available stop control',()=>{
  const css=readFileSync('apps/'+realm+'-web/src/app/login/portal-login.module.css','utf8');
  assert.match(css,/@supports selector\(:has\(\*\)\)/);
  assert.match(css,/\.secondary:has\(\.motionControls input:checked\)::before,\s*\.secondary:has\(\.motionControls input:checked\) \.secondaryPanel \{ animation:none; \}/);
  assert.match(css,/@supports not selector\(:has\(\*\)\) \{ \.secondary \.motionControls \{ display:none; \} \}/);
  assert.match(css,/@media \(prefers-reduced-motion: reduce\) \{ \.secondary::before,\.panel,\.secondaryPanel \{ animation:none; \} \}/);
 });
}
