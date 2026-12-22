// Полный сценарий приёмки. Запускаем отдельный Uvicorn на пустой временной базе.
const {chromium} = require('playwright');
const {spawn,execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {setTimeout: wait} = require('node:timers/promises');
const root=path.resolve(__dirname,'..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'retail-screens-'));
const opts={cwd:root,env:{...process.env,RETAIL_SQLITE:path.join(temp,'fresh.sqlite3')}};
const python=process.env.PYTHON || 'python';
const output=path.join(root,'docs','browser');
let server,browser;

async function run(){
  fs.mkdirSync(output,{recursive:true});
  let url;
  if (process.argv.includes('--ci-compose')) {
    if(process.env.GITHUB_ACTIONS!=='true') throw Error('Только для изолированной базы CI');
    url='http://127.0.0.1:8000';
  } else {
    execFileSync(python,['-m','alembic','upgrade','head'],opts);
    server=spawn(python,['-m','uvicorn','app.main:app','--app-dir','backend','--host','127.0.0.1','--port','0'],opts);
    let log='';
    server.stderr.on('data',data=>{log+=data;});
    for(let i=0;i<200 && !url;i++){
      if(server.exitCode!==null) break;
      await wait(100);
      url=log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    }
    if(!url) throw Error(log||'Сервер не запустился');
  }
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  const page=await browser.newPage({viewport:{width:1280,height:1120}});
  const action=name=>page.locator('[data-action="'+name+'"]').click();
  const shot=async name=>{
    await page.locator('#toast').evaluate(el=>el.textContent='');
    await page.waitForTimeout(200);
    await page.screenshot({path:path.join(output,name+'.png'),fullPage:true});
  };
  async function send(button){
    const res=page.waitForResponse(r=>r.request().method()==='POST');
    await page.locator(button).click();
    const response=await res;
    assert.equal(response.status(),200);
    await page.locator('dialog[open]').waitFor({state:'hidden'});
    return response.json();
  }
  await page.goto(url);
  await page.locator('[data-action="supply"]').waitFor();
  await shot('01-kiosk');
  await action('supply');
  assert.equal((await send('#submit')).cash,700);
  await action('serve');
  assert.equal((await send('#submit')).cash,800);
  await shot('02-sale');
  await action('weights');
  await shot('03-demand');
  await page.locator('#manage .close').click();
  await action('rule');
  await page.locator('[name=enabled]').check();
  await send('#apply');
  await action('days');
  await send('#apply');
  await action('growth');
  assert.equal((await send('#apply')).level,2);
  await shot('04-store');
  await action('days');
  await page.locator('input[name=days]').fill('7');
  await send('#apply');
  await action('growth');
  assert.equal((await send('#apply')).level,3);
  await action('payout');
  await page.locator('input[name=amount]').fill('500');
  const end=await send('#apply');
  assert.equal(end.withdrawn,500);
  await page.reload();
  await page.locator('[data-action="growth"]').waitFor();
  await shot('05-network');
  await action('log');
  await page.locator('#records article').first().waitFor();
  await shot('06-ledger');
  await page.locator('#ledger .close').click();
  await page.setViewportSize({width:390,height:844});
  await page.locator('svg[width="380"]').waitFor();
  await shot('07-mobile');
  await action('growth');
  await page.locator('[data-shop="2"]').click();
  await page.getByText('Анна',{exact:true}).waitFor();
  console.log('Готово. Скриншоты находятся в docs/browser');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  if(browser) await browser.close();
  if(server && server.exitCode===null){
    const closed=once(server,'close');
    server.kill('SIGTERM');
    await closed;
  }
  fs.rmSync(temp,{recursive:true,force:true});
});
