import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { request } from 'node:http';
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { env, freePort, host, run } from './cluster.mjs';
import { password } from '../tests/fixture.mjs';

const button = (page,name) => page.getByRole('button',{name,exact:true});
const motionSwitch = page => page.getByRole('switch',{name:'Motion'});

async function checkMotion(page,enabled) {
    await page.getByRole('switch',{name:'Motion',checked:enabled}).waitFor();
    const moving = await page.locator('.dp-book svg').first().evaluate(el=>getComputedStyle(el).animationName!=='none');
    assert.equal(moving,enabled);
}
async function form(page, fields) {
    for (const [name,value] of Object.entries(fields)) await page.locator('input[name="'+name+'"]:visible').fill(value);
    await page.locator('form:visible button[type=submit]').click();
}

async function audit(page,label) {
    const { violations } = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    for (const violation of violations) console.log(label,violation.id,violation.nodes.length,
        violation.nodes.slice(0,3).map(n => n.target.join(' ')).join(', '));
    assert.equal(violations.length,0,label+' accessibility');
}

async function visual(page,label) {
    if (process.argv.includes('--screens')) await page.screenshot({ path: join(tmpdir(),'planner9-'+label+'.png') });
}

async function opening(browser,url) {
    const page = await browser.newPage({ignoreHTTPSErrors:true,reducedMotion:'no-preference'});
    page.setDefaultTimeout(8000);
    const intro = button(page,'Skip introduction');
    const top = async (search='?preview=1') => {
        await page.locator('.dp-skip-intro').waitFor({state:'detached'});
        // Include the browser's post-load scroll restoration in the assertion.
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.equal(await page.evaluate(()=>window.scrollY),0);
        assert.equal(new URL(page.url()).hash,'');
        assert.equal(new URL(page.url()).search,search);
    };
    try {
        await page.goto(url+'/?preview=1');
        await intro.waitFor();
        assert.equal(await intro.locator('.dp-wordmark path[d]').count(),12);
        await top();
        assert.equal(await page.locator('h1 .dp-wordmark').getAttribute('aria-label'),'Study Planner');
        await page.evaluate(()=>window.scrollTo(0,1400));
        await page.waitForFunction(()=>window.scrollY>1000);
        await page.reload();
        await intro.click();
        await top();
        await page.locator('nav a[href="#faq"]').click();
        await page.waitForFunction(()=>location.hash==='#faq' && window.scrollY>1000);
        await page.reload();
        await intro.waitFor();
        await page.keyboard.press('Escape');
        await top();
        await motionSwitch(page).click();
        await checkMotion(page,false);
        await page.reload();
        await checkMotion(page,false);
        await top();
        await page.getByRole('link',{name:'Log in',exact:true}).first().click();
        await page.waitForURL('**/login');
        await checkMotion(page,false);
        await motionSwitch(page).click();
        await checkMotion(page,true);
        await page.goto(url+'/?preview=2#demo');
        await page.locator('.dp-skip-intro').waitFor({state:'detached'});
        await page.waitForFunction(()=>location.hash==='#demo' && window.scrollY>1000);
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.reload();
        await top('?preview=2');
        await checkMotion(page,false);
        await motionSwitch(page).click();
        await checkMotion(page,true);
        await motionSwitch(page).click();
        await checkMotion(page,false);
        assert.ok(await page.evaluate(()=>localStorage.length===1 &&
            localStorage.getItem('study-planner:motion')==='off' && !sessionStorage.length));
        console.log(browser.browserType().name(),'opening, skip, deep link, reload and motion preference passed');
    } finally { await page.close(); }
}

async function demo(page,url) {
    const api = [];
    page.on('request',r => { if (r.url().includes('/api/')) api.push(r.url()); });
    await page.addInitScript(()=>{
        window.shiftScore = 0;
        new PerformanceObserver(list=>{
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.shiftScore += entry.value;
        }).observe({type:'layout-shift',buffered:true});
    });
    const response = await page.goto(url);
    assert.equal(response.headers()['x-frame-options'],'DENY');
    await page.locator('.dp-board').waitFor();
    await page.locator('.dp-skip-intro').waitFor({state:'detached'});
    await checkMotion(page,false);
    const day = button(page,'Preview Day view');
    await day.click();
    assert.equal(await day.getAttribute('aria-pressed'),'true');
    await day.click();
    await page.evaluate(()=>window.scrollTo(0,0));
    for (const width of [320,390,768,1280]) {
        await page.setViewportSize({width,height:850});
        assert.ok(await page.evaluate(()=> document.documentElement.scrollWidth <= innerWidth), 'Overflow at '+width);
        assert.ok(await page.locator('.dp-nav a[href="/login"]').evaluate(el=>
            el.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))), 'Wrapped login at '+width);
        if (width===390 || width===1280) await visual(page,'home'+width);
    }
    await audit(page,'Home');
    await page.locator('.dp-add').click();
    await page.locator('dialog input[data-focus]').fill('Practice session');
    await button(page,'Save session').click();
    await button(page,'Agenda').click();
    await button(page,'Complete Practice session').click();
    await button(page,'Reopen Practice session').waitFor();
    await button(page,'Reopen Practice session').click();
    await button(page,'Edit Practice session').click();
    await page.locator('dialog input[data-focus]').fill('Edited session');
    await page.locator('dialog select[name=subject]').selectOption({index:1});
    await button(page,'Save session').click();
    await button(page,'Edit Edited session').waitFor();
    await button(page,'Day').click();
    await button(page,'Move to tomorrow').click();
    await button(page,'Edit Review genetics').waitFor();
    await button(page,'Week').click();
    await page.locator('.dp-free').first().click();
    await button(page,'Cancel').click();
    await button(page,'Reset demo').click();
    await button(page,'Reopen Practice session').waitFor({state:'detached'});
    assert.equal(api.length,0);
    const metrics = await page.evaluate(()=>({
        requests:performance.getEntriesByType('resource').length,
        layoutShift:window.shiftScore,
        bytes:performance.getEntriesByType('resource').reduce((s,r)=>s+r.transferSize,0),
        loadMs:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),
    }));
    console.log('Local home resources',metrics);
    console.log('Demo, responsive widths, public API isolation passed');
}

async function mobileJourney(browser,url) {
    const ctx = await browser.newContext({viewport:{width:375,height:800},deviceScaleFactor:2,
        hasTouch:true,isMobile:true,ignoreHTTPSErrors:true});
    try {
        const page = await ctx.newPage();
        page.setDefaultTimeout(7000);
        await page.clock.install();
        const username = 'phone';
        await page.goto(url+'/register');
        await form(page,{displayName:'Mobile',username,password,confirmation:password});
        await page.locator('code').first().waitFor();
        await page.getByRole('checkbox').check();
        await button(page,'Continue to login').tap();
        await form(page,{username,password});
        await page.locator('.app-shell').waitFor();
        await page.getByText('Plan without a subject').tap();
        await page.getByLabel('Task title').fill('First unassigned task');
        await button(page,'Create task').tap();
        await page.locator('dialog').waitFor({state:'detached'});
        await button(page,'Agenda view').tap();
        await page.getByText('First unassigned task').waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.setViewportSize({width:320,height:800});
        await button(page,'Profile').tap();
        await visual(page,'profile-phone');
        assert.ok(await page.locator('.sidebar').evaluate(el=>el.scrollWidth<=el.clientWidth));
        await page.getByRole('link',{name:'Account settings'}).tap();
        await page.waitForURL('**/settings');
        await page.clock.fastForward(14*60000+2000);
        await button(page,'Stay signed in').waitFor();
        await page.clock.fastForward(61000);
        await page.locator('.app-shell').waitFor({state:'detached'});
        await page.waitForURL('**/login?**');
        console.log('Mobile registration, subject-free task, idle warning and timeout passed');
    } finally { await ctx.close(); }
}

async function unavailableStorage(browser,url) {
    const ctx = await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:640,height:480}});
    try {
        await ctx.addInitScript(()=>{
            for (const name of ['sessionStorage','localStorage']) Object.defineProperty(window,name,{
                get(){ throw new DOMException('Storage disabled','SecurityError'); },
            });
        });
        const page = await ctx.newPage();
        page.setDefaultTimeout(6000);
        await page.goto(url);
        await page.locator('.dp-add').click();
        await button(page,'Cancel').click();
        await page.goto(url+'/backlogs');
        await page.waitForURL('**/login?**');
        await form(page,{username:'aaron',password});
        await page.waitForURL('**/backlogs');
        await page.locator('.bulk input').check();
        const write = page.waitForResponse(r=>r.url().endsWith('/api/db/tasks') && r.request().method()==='PATCH');
        await button(page,'Done').click();
        assert.equal((await write).status(),200);
        await page.getByText('All caught up').waitFor();
        await page.reload();
        await page.waitForURL('**/login?**');
        console.log('Blocked browser storage, deep-link login, bulk action and locked reload passed');
    } finally { await ctx.close(); }
}

async function journey(browser,url,db) {
    const context = await browser.newContext({viewport:{width:1280,height:850},reducedMotion:'reduce',ignoreHTTPSErrors:true});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror',e=>errors.push(e.name));
    page.on('response',r=>{ if (r.status()>=400) console.log(r.status(),new URL(r.url()).pathname); });
    page.setDefaultTimeout(6500);
    await demo(page,url);
    const username = 'visitor';
    await page.goto(url+'/register');
    await page.locator('[name=displayName]').waitFor();
    await visual(page,'register');
    await audit(page,'Register');
    await form(page,{displayName:'Test visitor',username,password,confirmation:password});
    await page.locator('code').first().waitFor();
    const codes = await page.locator('code').allTextContents();
    assert.equal(new Set(codes).size,5);
    assert.ok(await page.evaluate(()=> !sessionStorage.length && !localStorage.length));
    await page.getByRole('checkbox').check();
    await button(page,'Continue to login').click();
    await page.locator('[name=username]').waitFor();
    await audit(page,'Login');
    const startup = [];
    const record = req => {
        const path = new URL(req.url()).pathname;
        if (path.startsWith('/api/')) startup.push(req.method() + ' ' + path);
    };
    page.on('request',record);
    await form(page,{username,password});
    await page.locator('.app-shell').waitFor();
    assert.deepEqual(startup, ['POST /api/session', 'GET /api/db/snapshot']);
    startup.length = 0;
    await page.reload();
    await page.locator('.app-shell').waitFor();
    page.off('request',record);
    assert.deepEqual(startup, ['GET /api/db/snapshot']);
    const tab = await context.newPage();
    await tab.goto(url+'/subjects');
    await tab.waitForURL('**/login?**',{timeout:5000});
    await tab.close();
    console.log('Registration, five codes, login and tab isolation passed');
    const go = async path => {
        await page.locator('a[href="/'+path+'"]:visible').first().click();
        await page.waitForURL('**/'+path);
        await page.locator('#main').waitFor();
    };
    await go('subjects');
    await button(page,'New subject').click();
    await page.locator('dialog input[data-focus]').fill('World history');
    await button(page,'globe').click();
    await button(page,'Create subject').click();
    await button(page,'Manage World history').waitFor();
    await page.locator('dialog').waitFor({state:'detached'});
    await button(page,'Add chapter to World history').click();
    await page.getByPlaceholder('Chapter name').fill('Ancient history');
    await button(page,'Add chapter').last().click();
    await page.locator('dialog').waitFor({state:'detached'});
    await visual(page,'subjects');
    await audit(page,'Subjects');
    await go('library');
    await button(page,'Add book').first().click();
    await page.getByPlaceholder('Book title').fill('Draft title');
    await button(page.locator('dialog'),'Add book').click();
    await page.locator('dialog').waitFor({state:'detached'});
    await page.locator('.book').click();
    await page.getByPlaceholder('Book title').fill('Sources');
    await button(page,'Save changes').click();
    await page.locator('dialog').waitFor({state:'detached'});
    await page.getByText('Sources',{exact:true}).waitFor();
    await go('planner');
    await page.keyboard.press('n');
    await page.getByLabel('Task title').fill('Reading');
    await page.locator('.subject-picker button').click();
    await page.getByLabel('Chapter').selectOption({label:'Ancient history'});
    await page.locator('dialog').getByLabel('Book').selectOption({label:'Sources'});
    await button(page,'Create task').click();
    await page.locator('dialog').waitFor({state:'detached'});
    await visual(page,'planner');
    await button(page,'Day view').click();
    await page.locator('.event-body').dragTo(page.locator('.slot').nth(11));
    await button(page,'Cancel').click();
    await button(page,'Agenda view').click();
    await page.locator('.agenda-event').waitFor();
    await button(page,'Week view').click();
    await button(page,'Print schedule').click();
    await page.locator('.print-preview').waitFor();
    assert.match(await page.locator('dialog .plan-brand').textContent(),/^Study Planner/);
    await visual(page,'print');
    assert.ok((await page.pdf()).length>10000);
    await button(page.locator('dialog'),'Week').click();
    await button(page,'Lavender').click();
    assert.ok((await page.pdf()).length>10000);
    await page.keyboard.press('Escape');
    const mobile = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,ignoreHTTPSErrors:true});
    const phone = await mobile.newPage();
    phone.setDefaultTimeout(7000);
    await phone.goto(url+'/login');
    await form(phone,{username,password});
    await phone.locator('.app-shell').waitFor();
    await button(phone,'Quick notes').tap();
    await page.bringToFront();
    await button(page,'Quick notes').click();
    const note = '<strong>Personal & private</strong>';
    await page.getByLabel('New note').fill(note);
    const saved = page.waitForResponse(r=>r.url().endsWith('/api/db/notes') && r.request().method()==='POST');
    await button(page,'Add note').click();
    assert.equal((await saved).status(),200);
    await phone.bringToFront();
    await phone.evaluate(()=>window.dispatchEvent(new Event('online')));
    await phone.getByText(note,{exact:true}).waitFor();
    await mobile.close();
    await page.keyboard.press('Escape');
    await go('dashboard');
    await button(page,'4 weeks').click();
    await button(page,'14 days').click();
    await go('backlogs');
    await page.getByText('All caught up').waitFor();
    const profile = button(page,'Profile');
    const settings = page.getByRole('link',{name:'Account settings'});
    assert.equal(await page.locator('.topbar a[href="/settings"]').count(),0);
    assert.equal(await settings.count(),0);
    await profile.press('Enter');
    await page.locator('.profile-panel').getByText('@visitor',{exact:true}).waitFor();
    await visual(page,'profile');
    await page.keyboard.press('Escape');
    await settings.waitFor({state:'hidden'});
    await profile.click();
    await go('settings');
    await settings.waitFor({state:'hidden'});
    await page.getByTitle('Expand menu').click();
    await page.getByLabel('Display name').fill('Taylor Reed');
    await button(page,'Save name').click();
    await settings.getByText('Taylor Reed').waitFor();
    await visual(page,'profile-expanded');
    await page.getByTitle('Collapse menu').click();
    assert.equal(await profile.innerText(),'TR');
    await audit(page,'Settings');
    await button(page,'Replace recovery codes').click();
    await page.locator('[name=currentPassword]').fill(password);
    await button(page,'Generate new codes').click();
    await page.locator('code').first().waitFor();
    const updated = await page.locator('code').allTextContents();
    assert.ok(updated.length===5 && updated.every(c=>!codes.includes(c)));
    await page.getByRole('checkbox').check();
    await button(page,'Back to settings').click();
    await button(page,'Log out').first().click();
    await page.waitForURL('**/login?**');
    await page.getByRole('heading',{name:/Signed out/}).waitFor();
    await page.getByText('Forgot password?').click();
    await page.locator('[name=code]').waitFor();
    await form(page,{username,code:updated[0]});
    await page.locator('[name=confirmation]').waitFor();
    const changed = password+'new';
    await form(page,{password:changed,confirmation:changed});
    await page.locator('code').first().waitFor();
    assert.ok(!(await page.locator('code').allTextContents()).some(c=>codes.includes(c)));
    await page.reload();
    await page.getByRole('link',{name:'Log in'}).first().waitFor();
    assert.equal(await page.locator('code').count(),0);
    await page.getByRole('link',{name:'Log in'}).first().click();
    await form(page,{username,password:changed});
    await page.locator('.app-shell').waitFor();
    await page.getByTitle('Expand menu').click();
    await go('settings');
    await button(page,'Change password').click();
    const newest = changed+'2';
    for (const [name,value] of Object.entries({currentPassword:changed,newPassword:newest,confirmation:newest})) {
        await page.locator('dialog input[name="'+name+'"]').fill(value);
    }
    await button(page.locator('dialog'),'Change password').click();
    await page.locator('code').first().waitFor();
    await page.getByRole('checkbox').check();
    await button(page,'Continue to login').click();
    await form(page,{username,password:newest});
    await page.locator('.app-shell').waitFor();
    const replacement = await context.newPage();
    replacement.setDefaultTimeout(7000);
    await replacement.goto(url+'/login');
    await form(replacement,{username:'aaron',password});
    await replacement.locator('.app-shell').waitFor();
    await page.waitForURL('**/login?**');
    assert.equal(await page.locator('.app-shell').count(),0);
    await button(replacement,'Quick notes').click();
    await replacement.getByText('Practice questions',{exact:true}).waitFor();
    assert.equal(await replacement.getByText(note,{exact:true}).count(),0);
    await replacement.keyboard.press('Escape');
    await context.setOffline(true);
    await button(replacement,'Log out').first().click();
    await replacement.locator('.app-shell').waitFor({state:'detached'});
    await context.setOffline(false);
    // Let the logout redirect commit before starting a second history navigation.
    await replacement.waitForURL('**/login?**',{waitUntil:'commit'});
    await replacement.goBack();
    assert.equal(await replacement.locator('.app-shell').count(),0);
    assert.equal((await db.query("select count(*) from day_planner.tasks t join day_planner.users u on t.user_id=u.id where username='visitor'")).rows[0].count,'1');
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('Subjects, chapters, planner, print, private routes, logout and password recovery passed');
}

export async function browserChecks(db,settings,root) {
    const port = await freePort();
    const key = join(root,'test.key');
    const cert = join(root,'test.pem');
    run('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost',
        '-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert]);
    // Terminate TLS on loopback like a hosted reverse proxy. The temporary certificate
    // is trusted only inside the disposable browser contexts.
    const proxy = createServer({key:readFileSync(key),cert:readFileSync(cert)},(req,res)=>{
        const target = request({host,port,path:req.url,method:req.method,
            headers:{...req.headers,'x-forwarded-proto':'https'}},upstream=>{
            res.writeHead(upstream.statusCode,upstream.headers);
            upstream.pipe(res);
        });
        target.on('error',()=>res.destroy());
        req.pipe(target);
    }).listen(0,host);
    await once(proxy,'listening');
    const url = 'https://'+host+':'+proxy.address().port;
    const server = spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H',host,'-p',String(port)],{
        env:{ ...env,...settings,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1' },
        windowsHide:true, stdio:['ignore','ignore','pipe'],
    });
    const leaks = [password,settings.PLANNER_DATABASE_URL,settings.PLANNER_SESSION_SECRET];
    let logs = '';
    server.stderr.on('data',chunk=>{ logs += chunk; });
    try {
        for(let i=0;i<60;i++) {
            if (server.exitCode!==null) throw new Error('Production server startup failed');
            try { if ((await fetch('http://'+host+':'+port)).ok) break; } catch { /* startup */ }
            await sleep(100);
        }
        for (const engine of [chromium, firefox, webkit]) {
            const browser = await engine.launch();
            try {
                await opening(browser,url);
                if (engine===chromium) {
                    await mobileJourney(browser,url);
                    await unavailableStorage(browser,url);
                    await journey(browser,url,db);
                }
                else {
                    const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,ignoreHTTPSErrors:true});
                    const page = await context.newPage();
                    page.setDefaultTimeout(6000);
                    await page.goto(url);
                    await page.locator('.dp-add').tap();
                    await page.keyboard.press('Escape');
                    await page.goto(url+'/login');
                    await form(page,{username:'aaron',password});
                    await page.locator('.app-shell').waitFor();
                    await button(page,'Profile').tap();
                    await page.getByRole('link',{name:'Account settings'}).tap();
                    await page.waitForURL('**/settings');
                    console.log(engine.name(),'touch, account sign-in and profile settings passed');
                }
            } finally {
                await browser.close();
            }
        }
        assert.ok(leaks.every(value=>!logs.includes(value)));
    } finally {
        proxy.close();
        proxy.closeAllConnections();
        if (server.exitCode===null) {
            const closed = once(server,'exit');
            server.kill();
            await closed;
        }
    }
}
