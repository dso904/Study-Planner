import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, request, signIn, password } from './fixture.mjs';
import { login, sessionStatus } from '../src/lib/api-auth.js';
import { changeName, manageAccount, listSessions } from '../src/lib/account.mjs';
import { register, verifyCode, resetPassword } from '../src/lib/recovery.mjs';
import { newPassword, passwordWork, digest } from '../src/lib/auth-support.mjs';
import { sessionHeader } from '../src/lib/session-policy.js';

let db, connect;
before(async () => { ({db,connect}=await fixture()); });
after(async () => db?.close());
const signup = (username, fields={}) => register(request('POST',{username,password,displayName:'User',...fields}),connect);
const recover = (username,code) => verifyCode(request('POST',{username,code}),connect);
const check = headers => sessionStatus(request('GET',undefined,headers),false,connect);
const manage = (headers,operation,fields={}) => manageAccount(request('POST',{currentPassword:password,...fields},headers),operation,connect);

test('password policy counts Unicode characters and bounds concurrent password work',async () => {
    for (const length of [14,15,256,257]) {
        assert.equal(newPassword.safeParse('🌐'.repeat(length)).success,length===15 || length===256);
    }
    for (const value of [' '.repeat(16),'a'.repeat(15)+'\ud800']) assert.equal(newPassword.safeParse(value).success,false);
    const busy = await passwordWork(()=>passwordWork(()=>assert.fail()));
    assert.equal(busy.status,429);
    assert.equal(busy.headers.get('retry-after'),'1');
});

test('both deployment switches gate signup, usernames are unique and admin is reserved',async () => {
    process.env.PLANNER_SIGNUP_ENABLED='0';
    assert.equal((await signup('new_user')).status,403);
    process.env.PLANNER_SIGNUP_ENABLED='1';
    await db.exec('update day_planner.deployment set signup_enabled=false');
    assert.equal((await signup('new_user')).status,403);
    await db.exec('update day_planner.deployment set signup_enabled=true');
    assert.equal((await signup('admin')).status,409);
    assert.equal((await signup('ALICE')).status,409);
    assert.equal((await signup('new_user',{user_id:crypto.randomUUID()})).status,400);
    assert.equal((await signup('new_user',{password:'short'})).status,400);
    assert.equal((await signup('new_user',{displayName:'\0'})).status,400);
    assert.equal((await signup('new_user',{displayName:'\ud800'})).status,400);
});

test('recovery requires two pieces, expires, rotates the entire batch and revokes prior sessions',async () => {
    const registration = await signup('Carol');
    assert.equal(registration.status,201);
    const { codes } = await registration.json();
    assert.equal(new Set(codes).size,5);
    const stored = (await db.query('select code_hash from day_planner.recovery_codes')).rows;
    for (const code of codes) {
        assert.match(code,/^[0-9A-F]{4}(-[0-9A-F]{4}){7}$/);
        assert.ok(stored.some(r=>r.code_hash===digest('recovery-code:'+code.replaceAll('-',''))));
    }
    const login1 = await signIn(connect,'carol');
    assert.equal((await recover('bob',codes[0])).status,400);
    const reset = async code => {
        const response = await recover('carol',code);
        assert.equal(response.status,200);
        const {proof}=await response.json();
        const header = response.headers.get('set-cookie');
        assert.match(header,/HttpOnly; SameSite=Strict; Max-Age=600; Secure/);
        const cookie = header.split(';')[0];
        assert.equal((await check({cookie,[sessionHeader]:proof})).status,401);
        return (headers={cookie}) => resetPassword(request('POST',{proof,password:password+'x'},headers),connect);
    };
    const first = await reset(codes[0]);
    assert.equal((await recover('carol',codes[0])).status,400);
    assert.equal((await first({})).status,400);
    await db.exec("update day_planner.reset_grants set issued_at=now()-interval '11 minutes',expires_at=now()-interval '1 minute'");
    assert.equal((await first()).status,400);
    const second = await reset(codes[1]);
    const last = await reset(codes[2]);
    assert.equal((await second()).status,400);
    const replacement = await last();
    assert.equal(replacement.status,200);
    assert.equal((await last()).status,400);
    assert.equal((await check(login1)).status,401);
    assert.equal((await recover('carol',codes[3])).status,400);
    assert.equal((await login(request('POST',{username:'carol',password}),connect)).status,401);
    await signIn(connect,'carol',password+'x');
});

test('lost code response can be replaced, revoked devices cannot change settings',async () => {
    const a = await signIn(connect);
    const device = await signIn(connect);
    assert.equal((await manage(a,'codes',{currentPassword:'bad'})).status,403);
    assert.equal((await manage(a,'codes')).status,200);
    const result = await manage(a,'codes');
    assert.equal((await result.json()).codes.length,5);
    const { sessions } = await (await listSessions(request('GET',undefined,a),connect)).json();
    assert.equal(sessions.length,2);
    assert.equal((await manage(a,'revoke',{sessionId:sessions.find(s=>!s.is_current).id})).status,200);
    assert.equal((await check(device)).status,401);
    assert.equal((await changeName(request('PATCH',{displayName:'New'},device),connect)).status,401);
    assert.equal((await changeName(request('PATCH',{displayName:'New'},a),connect)).status,200);
    assert.equal((await (await check(a)).json()).account.displayName,'New');
    assert.equal((await manage(a,'sign-out-all')).status,200);
    assert.equal((await check(a)).status,401);
});

test('password change, confirmation and disabled accounts fail closed',async () => {
    const b = await signIn(connect,'bob');
    assert.equal((await manage(b,'password',{newPassword:password})).status,400);
    assert.equal((await manage(b,'delete',{confirmUsername:'alice',confirm:'DELETE'})).status,403);
    const result = await manage(b,'password',{newPassword:password+'y'});
    assert.equal((await result.json()).signedOut,true);
    assert.equal((await check(b)).status,401);
    const fresh = await signIn(connect,'bob',password+'y');
    await db.exec("update day_planner.users set account_status='disabled' where username='bob'");
    assert.equal((await check(fresh)).status,401);
    assert.equal((await login(request('POST',{username:'bob',password:password+'y'}),connect)).status,401);
});
