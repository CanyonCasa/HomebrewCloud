/***
 * @module apiware.js
 * This modules provides an endpoint handler for the homebrew API.
 * (c) 2020 Enchanted Engineering, MIT license
 * The app.js file conditionally loads this file and treats all exported functions as middleware
 * It can be used as is or as a skeleton for user customizable API. 
 * @example
 *   const cw = require('./apiware');
 */


///*************************************************************
/// Dependencies...
///*************************************************************
const fsp = require('fs').promises;
const { hash:sha256, getAllMethods, print, resolveSafePath, splitAt, verifyThat } = require('./helpers');
const { auth: {genCode}, internals, mail, ntfy, safeStat, sms } = require('./workers');  
const { ResponseContext } = require('./serverware');
const ajxDB = require('./ajxDB');
const jsonata = require('jsonata');


///*************************************************************
/// declarations...
// serverware middleware container    
var apiware = {
	routes: {	// default routes
		api: /^\/(?<recipe>[$@!~.][\w-]{1,16})(?:\/(?<opts>.*))?$/ // /:recipe([$@!~.][a-z0-9_-]{1,16})/:opts*
	}
};

///*************************************************************
/// apiware Homebrew API handler
///*************************************************************
/**
 *  All apiware have the signature 'function defineMiddleware(options) { ... ; return async function (ctx) {...}; }'
 *  app.js binds all functions to the site scope for access to objects such as scribe 
 */

 
///*************************************************************
/// Homebrew API workers...


/**
 * @function info gets client and authorized internal server data
 * @param {object} ctx request context
 * @return {object} client and authorized server information
 */
function info(ctx) {
    let ok = ctx.authorize('server');
    let { ip:raw, port } = ctx.request.remote;
    let v4 = raw.replace(/:.*:([\d.]+)/,($0,$1)=>$1.includes('.')?$1:'127.0.0.'+$1);
    let v6 = (v4!=raw) ? raw : "0:0:0:0:0:0:0:0";
    let dx = new Date().style();
    switch (ctx.args.recipe.slice(1)) {
        case 'iot': return { ip: v4, time: dx.e, iso: dx.iso };
        case 'cfg': return ok ? this : {};
        case 'ctx': return ok ? ctx : {};
        case 'internals': return ok ? internals() : {statistics:internals().statistics};
        case 'info':
        default:
            let info = { ip: {raw: raw, v4: v4, v6: v6, port: port}, date: dx };
            info.mergekeys(ok?internals():{statistics:internals().statistics});
            if (ok) info.mergekeys({cfg: this, ctx: ctx});
            return info;
    };
};

/**
 * @function mask gets or sets scribe mask level to control level of detail transcripted
 * @param {object} ctx request context
 * @return {object} current mask level
 */
function scribeMask(ctx) {
    let mask = this.scribe.mask(ctx.authorize('server') ? ctx.args.level||ctx.args.opts?.[0] : '');
    return { msg: `Scribe mask: ${mask}`, mask: mask };
};

/**
 * @function sendMail site specific preprocessor to translate user identities into valid email addresses
 * @param {object} msg email message containing text and identities to which it is sent
 * @return {object} a report summary 
 */
async function sendMail(msg) {
    let site = this;
    let scribble = this.scribe;
    let addressBook = await site.db.users.query('$contacts',{ref:'.+'}).mapByKey(v=>v.email);
    let letter = {from: msg.from ? msg.from.includes('@')?msg.from:addressBook[msg.from] : '', subject: msg.subject||msg.subj };
    let timestamp = msg.time ? '['+new Date().toISOString()+']' : '';
    let header = msg.header || msg.hdr || (msg.id||msg.time) ? msg.id+timestamp+':\n' : '';
    if (msg.text) letter.text = header ? header + msg.text : msg.text;
    ['to','cc','bcc'].forEach(addr=>{  // resolve email addressing
       let tmp = msg[addr] instanceof Array ? msg[addr] : typeof msg[addr]=='string' ? msg[addr].split(',') : [];
       tmp = tmp.map(a=>a.includes('@')?a:addressBook[a]).filter(a=>a).filter((v,i,a)=>v && a.indexOf(v)===i).join(',');
       if (tmp.length) letter[addr] = tmp;
    });
    scribble.trace(`sendMail: ${print(letter,70)}`);
    let response = await mail(letter);
    return response;
};

/**
 * @function notify site specific preprocessor to translate user identities into valid subscriber
 *   IDs and handle subscriptions and notifications
 * @param {object} msg object containing notification details
 * @return {object} a report summary and details 
 */
async function notify(msg) {
  //
  return await ntfy(msg);
}

/**
 * @function sendText site specific preprocessor to translate user identities into valid phone numbers
 * @param {object} msg text message containing text and identities to which it is sent
 * @return {object} a report summary and queue details 
 */
async function sendText(msg) {
    let site = this;
    let scribble = this.scribe;
    let phoneBook = await site.db.users.query('$contacts',{ref:'.+'}).mapByKey(v=>v.phone);
    let tmsg = { callback: msg.callback, id: msg.id || '' };    // format optional header with id and/or time
    tmsg.timestamp = msg.time ? '['+new Date().toISOString()+']' : '';
    tmsg.body = msg.body || ((msg.header || msg.hdr || ((tmsg.id||tmsg.timestamp) ? tmsg.id+tmsg.timestamp+':\n' : '')) + msg.text);
    // map recipients, group or to "users and/or numbers" to prefixed numbers...
    let list = [msg.recipients,msg.group,msg.to].map(g=>(g||'').toString()).filter(n=>n).join(',').split(',');
    tmsg.numbers = list.map(n=>isNaN(n)?phoneBook[n]:n).filter((v,i,a)=>v&&a.indexOf(v)===i);
    scribble.trace('sendText:',list, msg, tmsg);
    let response = await sms(tmsg);
    return response;
};

/**
 * @function twilio handles Twilio status callback messages as well as no reply responses
 * @param {object} rpt Twilio message report data (JSON)
 * @return {string} XML response data
 */
function twilio(ctx) {
    let scribble = this.scribe;
    if (ctx.args.opts?.[0]!=='status') 
        return "<Response><Message>No one receives replies to this number!</Message></Response>";
    let rpt = ctx.request.body || {};
    if (rpt.MessageStatus=='undelivered') {
        let notice = `Message to ${rpt.To} failed, ref: ${rpt.MessageSid}`;
        scribble.warn(`Action[twilio]: ${notice}`);
        sms({contact: ctx.args.opts?.[1], text: notice})
          .then(data=>{ scribble.log(`Twilio callback made to '${ctx.args.opts?.[1]}' for ${rpt.MessageSid}`); })
          .catch(err=>{ scribble.error(`Action[twilio]: ${err}`); }); 
    };
    return "<Response></Response>"; // empty XML response == 'OK'
};

async function ask(db,ctx) {
    let scribble = this.scribe;
    scribble.trace(`ask: ${ctx.args.recipe} ${print(ctx.args)}`);
    let recipe = await db.retrieve(ctx.args.recipe||'');    // get recipe
    scribble.trace(`recipe: ${print(recipe,60)}`);
    if (verifyThat(recipe,'isEmpty')) return await ctx.next();
    let auth = recipe.auth instanceof Array ? recipe.auth[0] : recipe.auth;
    if (auth && !ctx.authorize(auth)) throw 401;  // check auth
    if (!recipe.file) return await db.query(recipe,{}.mergekeys(ctx.args),ctx.user);    // query from loaded db
    scribble.trace(`ask: asynchronous response...`);
    return db.recall(recipe,{}.mergekeys(ctx.args),ctx.user);	// async external db operation
};

async function tell(db,ctx) {
    let scribble = this.scribe;
    scribble.trace(`tell: ${ctx.args.recipe} ${print(ctx.args)}`);
    let recipe = await db.retrieve(ctx.args.recipe||'');    // get recipe
    if (verifyThat(recipe,'isEmpty')) return await ctx.next();
    let auth = recipe.auth instanceof Array ? recipe.auth[1] : recipe.auth;
    if (auth && !ctx.authorize(auth)) throw 401;  // check auth
	if (!recipe.file) return await db.modify(recipe,ctx.request.body,ctx.user);
    scribble.trace(`tell: asynchronous response...`);
    return db.store(recipe,ctx.request.body,ctx.user);	// async external db operation
};

async function patch(db,ctx) {
    let scribble = this.scribe;
    scribble.trace(`patch: ${ctx.args.recipe}, ${print(ctx.args)}, ${db.schema('tag')}, ${print(db.schema())}, ${ctx.authorize('admin,patch')}`);
    if (!ctx.authorize(db.schema('auth')||'admin')) throw 401;      // check auth: DB auth or admin
    if (ctx.args.recipe!==db.schema('tag') || db.schema('tag')==='users') throw 400;    // match must be for this db and not users
    let instructions = ctx.request.body;
    scribble.trace(`instructions: ${print(instructions)}`)
    let summary = [];
    let [dbPath,dbFile] = splitAt(db.schema('file'),db.schema('file').lastIndexOf('/')+1);
    //let report = (action,msg)=>summary.push({action: action, msg: msg});
    for (let i of instructions) {
        scribble.trace('x:',i);
        let rpt = { action: i.action, msg:'' };
        try {
            switch (i.action) {
                case 'backup':
                    let dir = await fsp.readdir(dbPath);
                    let backups = dir.filter(f=>f.startsWith(dbFile+'.')).sort();
                    if (i.keep && backups.length>i.keep) {
                        rpt.msg = 'Cleaning up old backups...' 
                        for (let k=0;k<i.keep;k++) { let s=backups.pop(); if (s) rpt.msg += '<br> Keeping: '+s; };
                        for (let f of backups) { await fsp.rm(resolveSafePath(dbPath,f)); rpt.msg += '<br> Removed: '+f; };
                    };
                    let backup = i.backup&&i.backup.startsWith(dbFile+'.') ? i.backup : dbFile+'.'+new Date().style('stamp');
                    let json = JSON.stringify(db.db());
                    await fsp.writeFile(resolveSafePath(dbPath,backup),json,'utf-8');
                    rpt.msg += (rpt.msg ? '<br>':'') +`Created: ${backup}`;
                    break;
                case 'archive':
                    let r = await db.retrieve(i.recipe);
                    if (!r.archive) throw 'Bad request, no archive found in archive recipe';
                    if (!r.collection) throw 'Bad request, no collection found in archive recipe';
                    if (!r.parts) throw 'Bad request, no expression found in archive recipe';
                    let [archived,preserved] = await jsonata(r.parts).evaluate(db.db(),i.bindings);
                    db.db(r.archive,'@',archived);
                    db.db(r.collection,'$',preserved);
                    db.changed();
                    rpt.msg = `Archived ${archived.length} from ${r.collection} to ${r.archive}; ${preserved.length-1} records remain.`;
                    break;
                case 'collection':
                    let contents = JSON.parse(typeof i.source==='string' ? i.source :
                      (typeof i.source=='object' && i.source.tempFile) ? await fsp.readFile(i.source.tempFile) : i.source);
                    db.db(i.collection,'$',contents);
                    db.changed();
                    rpt.msg = `Collection ${i.collection} replaced...`;
                    break;
                case 'download':
                    let download = db.db();
                    rpt.msg = dbFile;
                    rpt.type = 'application/json';
                    rpt.name = dbFile;
                    if (i.download=='backup') {
                        let bak = (await fsp.readdir(dbPath)).filter(f=>f.startsWith(dbFile+'.')).sort().pop();
                        download = !bak ? '' : JSON.parse(await fsp.readFile(resolveSafePath(dbPath,bak),'utf-8'));
                        rpt.msg = !download ? 'No contents for backup download.' : bak;
                        rpt.name = bak;
                    };
                    rpt.contents = download;
                    break;
                case 'restore':
                    let source = JSON.parse(typeof i.source==='string' ? i.source :
                      (typeof i.source=='object' && i.source.tempFile) ? await fsp.readFile(i.source.tempFile) : i.source);
                    db.db({source: source});
                    db.changed();
                    rpt.msg = 'Database restored from source!'
                    break;
                default:
                    rpt.msg = 'WARN: Unknown action!';
            }
        } catch (e) {
            rpt.msg = (rpt.msg ? '<br>':'') + `ERROR: ${e.toString()}`;
            rpt.error = true;
        }
        summary.push(rpt);
    }
    return summary;
};

// get ~recipe handler to return file stats...
async function stats(db,ctx) {
    let scribble = this.scribe;
    scribble.trace(`stat: ${ctx.args.recipe} ${print(ctx.args)}`);
    let recipe = await db.retrieve(ctx.args.recipe||'');    // get recipe
    if (verifyThat(recipe,'isEmpty')) return await ctx.next();
    if (!recipe.root) throw {code: 500, detail: "upload ERROR: bad recipe precheck -- no root!:"};
    let auth = recipe.auth instanceof Array ? recipe.auth[1] : recipe.auth;
    if (auth && !ctx.authorize(auth)) throw 401;  // check auth
    let opts = (ctx.args.opts||[]).slice(0);
    let leaf = opts.pop();
    let fspec = decodeURI(resolveSafePath(recipe.root,...opts,leaf));
    let stats = await safeStat(fspec);
    if (stats===null) return null;
    let lst = stats.isDirectory() ? await fsp.readdir(fspec) : null;
    let isProps = getAllMethods(stats).filter(m=>m.startsWith('is')).reduce((obj,p)=>{obj[p]=stats[p]();return obj;},{});
    return ({ recipe: recipe.name, path: opts.join('/'), file: leaf, listing: lst })
        .mergekeys(stats.mapByKey(v=>v instanceof Date ? v.toISOString() : v)
        .mergekeys(isProps).filterByKey((v,k)=>!recipe.stats||recipe.stats.includes(k)));
};

// post ~recipe handler for file uploads...
async function upload(db,ctx) {
    let scribble = this.scribe;
    scribble.trace(`upload: ${ctx.args.recipe} ${print(ctx.args)}`);
    let recipe = await db.retrieve(ctx.args.recipe||'');    // get recipe
    if (verifyThat(recipe,'isEmpty')) return await ctx.next();
    if (!recipe.root) throw {code: 500, detail: "upload ERROR: bad recipe precheck -- no root!:"};
    let auth = recipe.auth instanceof Array ? recipe.auth[1] : recipe.auth;
    if (auth && !ctx.authorize(auth)) throw 401;  // check auth
    if (!verifyThat(ctx.request.body,'isArrayOfTrueObjects')) throw {code:400, msg: "Array of 'file' objects expected!"};
    let results = [];
    for (let f of ctx.request.body) {
        scribble.trace(`UPLOAD file: ${print(f)}`);
        let path = (ctx.args.opts||[]).filter(o=>o!=='..').join('/')
        let fldr = f.folder || path || ctx.args.folder || recipe.folder || '';
        let fpath = resolveSafePath(recipe.root,fldr);
        let backup = f.backup || recipe.backup || '';
        let force = f.force || recipe.force || false;
        if (!await safeStat(fpath)) { results.push({error:true, msg: `Destination folder ${fldr} not found!`}); continue; }
        let spec = resolveSafePath(fpath,f.name);
        let exists = await safeStat(spec);
        let conditions = `EXISTS: ${!!exists}, BACKUP: '${backup}', FORCE: ${force}`;
        scribble.trace(`UPLOAD[${spec}]: ${conditions}`);
        if (exists && backup) {
            let backupSpec = resolveSafePath(rt,fldr,backup);
            await fsp.copyFile(spec,backupSpec);
        };
        if (!exists || force || backup) {
            if (typeof f.contents == 'object') {
                await fsp.copyFile(f.contents.tempFile,spec);
                await fsp.rm(f.contents.tempFile);
            } else {
                await fsp.writeFile(spec,f.contents);
            };
            results.push({error: false, msg: `File ${f.name} uploaded to folder [${recipe.name}]/${fldr}`});
            scribble.trace(`UPLOAD[${spec}]: saved...`);
        } else {
            results.push({error: true, msg: `${f.name} exists, use force or backup to enable saving`, details: conditions});
            scribble.trace(`UPLOAD[${spec}]: NOT saved, use force or backup to enable saving...`);
        }
    };
    return results;
};

// handler to retrieve server messages
// ex: GET /.ssn, where authentication header is required per recipe.
async function msgList(db,ctx) {
    let scribble = this.scribe;
    scribble.trace(`msgList: ${ctx.args.recipe} ${print(ctx.args)}`);
    let recipe = await db.retrieve(ctx.args.recipe||'');    // get recipe
    if (verifyThat(recipe,'isEmpty')) return await ctx.next();
    let auth = recipe.auth instanceof Array ? recipe.auth[1] : recipe.auth;
    if (auth && !ctx.authorize(auth)) throw 401;  // check auth
    let listing = await db.query(recipe,{},ctx.user);
    return { sources: recipe.sources||{[recipe.name.slice(1)]:recipe.source}, listing: listing };    
};

// handler to post/delete server messages
// ex: POST /.ssn, where body contains JSON object with epoch, salt, hash, msg, error, and optional details, file fields
async function msgLog(db,ctx) {
    let scribble = this.scribe;
    scribble.trace(`msgLog: ${ctx.args.recipe} ${print(ctx.args)}`);
    let recipe = await db.retrieve(ctx.args.recipe||'');    // get recipe
    if (verifyThat(recipe,'isEmpty')) return await ctx.next();
    if (verifyThat(ctx.request.body,'isArrayOfTrueObjects')) {
        // [{ref:<id>, record:null},...] to delete messages
        if (!ctx.authorize('server')) throw 403; // requires authorization
        return await db.modify(recipe,ctx.request.body,ctx.user);
    };
    // otherwise add a validated message...
    let { epoch, salt, hash, msg, error=0, details='', file='' } = ctx.request.body;
    let now = new Date();
    if (!epoch ) throw 400; // request must include epoch
    if (Math.abs(+now/1000-ctx.request.body.epoch)>30) throw 403  // epoch must be within 30s
    let text = `${recipe.secret} ${epoch} ${salt} ${error} ${msg} ${details} ${file}`;
    if (sha256(text)!==hash) throw 403; // hash must match
    let data = [null, recipe.name.slice(1), now.style('iso'), error, msg||'', details||'',file||''];
    return await db.modify(recipe,[{ref:null,record:data}],ctx.user); // save message
};

/**
 * @function api serves request endpoints defined by the Homebrew API.
 * @param {object} [options]
 * @return {object} middleware
 */
apiware.api = function api(options={}) {
    let site = this;
    let scribble = this.scribe;
    let db = options.database ? (typeof options.database=='string' ? site.db[options.database] : new ajxDB(options.database)) : site.db.site;
    if (!db) scribble.fatal('Required database NOT defined for Homebrew API middleware!');
    scribble.log(`Homebrew API middleware configured to use ${db.file} database.`);
    scribble.log(`Homebrew API middleware initialized with route '${options.route}'...`);
    return async function apiCW(ctx) {
        scribble.trace(`api route[${ctx.routing.route.method}]: ${ctx.routing.route.route}`);
        let recipe = ctx.args.recipe;
        let [prefix, action] = recipe ? [recipe[0],recipe.slice(1)] : ['',''];
        switch (prefix) {
            case '$':
                if (ctx.verbIs('get')) return await ask.call(site,db,ctx)
                if (ctx.verbIs('post,put')) return await tell.call(site,db,ctx);
                if (ctx.verbIs('patch')) return await patch.call(site,db,ctx)
                throw 405;
            case '@':   // built-in actions (defined as 'recipe' paramter field)
                scribble.trace(`${ctx.request.method}: ${recipe} =>${ctx.request.body}`);
                if (ctx.request.method!=='post' && action!=='ntfy') throw 405;
                switch (action) {
                    case "scribe": return scribeMask.call(site,ctx);
                    case "mail":
                        if (!ctx.authorize('contact')) throw 401;
                        return await sendMail.call(site,ctx.request.body||{});
                    case "ntfy":
                        return await notify.call(site,ctx.request.body||{});
                    case "text":
                        if (!ctx.authorize('contact')) throw 401;
                        return await sendText.call(site,ctx.request.body||{});
                    case "twilio": return new ResponseContext('xml',Buffer.from(twilio.call(site,ctx)));
                    default: throw 404;
                };
            case '!':   // server information
                if (ctx.verbIs('get')) return info.call(site,ctx);
                throw 405;
            case '~':   // pseudo stat/upload recipe
                if (ctx.verbIs('get')) return await stats.call(site,db,ctx);
                if (ctx.verbIs('post')) return await upload.call(site,db,ctx);
                throw 405;
            case '.':   // API data posting via hash validation...
                if (ctx.verbIs('get')) return await msgList.call(site,db,ctx);
                if (ctx.verbIs('post')) return await msgLog.call(site,db,ctx);
            default: 
                return await ctx.next();
        };
    };
};

// Export functions...
module.exports = apiware;
