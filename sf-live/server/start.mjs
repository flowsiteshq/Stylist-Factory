import {createApp} from './app.mjs';
import {existsSync} from 'node:fs';
const port=Number(process.env.PORT||4083);
const live=process.env.NODE_ENV==='production';
const origin=process.env.SF_ORIGIN||(live?'':'http://127.0.0.1:'+port);
const dbPath=process.env.SF_DB_PATH||(live?'/data/stylist.sqlite':'./.local/stylist.sqlite');
if(live&&(!origin.startsWith('https://')||!existsSync('/data')||process.env.RAILWAY_VOLUME_MOUNT_PATH!=='/data'))throw Error('Missing persistent Railway volume or site origin.');
process.umask(0o077);
const {app,close}=createApp({
 origin,dbPath,legacyDir:process.env.SF_LEGACY_DIR,
 aliases:(process.env.SF_ALIAS_HOSTS||'').split(',').filter(Boolean),
 googleClientId:(process.env.GOOGLE_CLIENT_ID||'').trim(),
 adminEmails:(process.env.SF_ADMIN_GOOGLE_EMAILS||'').split(',').map(x=>x.trim()).filter(Boolean),
 reviewers:(process.env.SF_ADMIN_GOOGLE_SUBS||'').split(',').map(x=>x.trim()).filter(Boolean)
});
const server=app.listen(port,live?'0.0.0.0':'127.0.0.1',()=>console.log('Stylist Factory ready on '+port));
for(const name of ['SIGTERM','SIGINT'])process.once(name,()=>server.close(close));
