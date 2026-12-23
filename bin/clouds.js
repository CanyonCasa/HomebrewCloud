/*
HomebrewClouds
  issued: 20261221 by CanyonCasa (c) 2026 Enchanted Engineering, Tijeras NM.

Code implements multiple nodejs cloud applications for multiple domains at a 
single IP address, specifically based on AWS Lightsail instances, although 
it should work with other cloud services as well as self-hosting.

It represents a Homebrew derivative that implements endpoints behind a proxy.
See HomebrewCloud readme for setup details, as well as, HomebrewAPI 
documentation for more operational details.

This script defines the backend app that implements multiple host endpoints. 
Assumed operation behind https proxy (but also supports an http proxy mainly
for Let's Encrypt access), its features include:
  * Fully asynchronous server logic (async/await middleware)
  * Authentication, authorization, login, and user account management
  * Request logging, analytics, and blacklisting common probing
  * Parsing for JSON, urlencoded, and simple multipart/form-data bodies 
      including basic file upload. Assumes and optimized for JSON data.
  * Configurable middleware for serving static content, data, services, ...
  * HomebrewAPI provides JSON database interfacing via predefined recipes. 
  * Response caching, compression, and streaming
  * Error handling
  * No external framework required; minimal code dependencies including:
      basic node modules bcryptjs, http-proxy-3, jsonata, qrcode (optional),
      ws, supervisor (optional, to autostart a failed server), nodemailer 
      (recommended, if email supported (needed for account activation)),
      twilio (optional, for SMS), web-push (optional, for push 
      notifications)

SYNTAX (from within the bin folder):
  [NODE_ENV=production] [supervisor -i] node clouds [<configuration_file>]
  
    where <configuration_file> defaults to ../restricted/config[.js or .json] 
    See documentation for assumed directory layout and config file details.
    The supervisor wrapper is optional but will automatically restart the 
    server after most crashes.
*/

// external dependencies...
// load language extension dependency first, only required once...
//   library of additions to JS language primitives commonly used
require('./Extensions2JS');
// require node dependencies...
const os = require('node:os');
const http = require('node:http');

// read the hosting configuration from (cmdline specified arg or default) JS or JSON file ...
// NOTE: THE CONFIGURATION FILE MUST NOT BE UNDER THE SITE ROOT!
const cfg = require(process.argv[2] || '../restricted/config');

// message identifiers...
const { $VERSION } = require('./helpers');  // low-level utility functions  
const VERSION = cfg.$VERSION || $VERSION;
const HOST = cfg.$HOST || os.hostname() || '???';
const MODE = process.env.NODE_ENV||'development'; // production or development

// first create main Scribe instance and report version...
const scribe = require('./scribe')(cfg.scribe);
scribe.info(`HomebrewCloud[${VERSION}] setup on '${HOST}' in '${MODE}' mode...`);

// low level worker library MUST be called and configured first from main script for correct operation ...
const { sms, statistics } = require('./workers')(cfg.workers);

// shared resources...
// database support
const ajxDB = require('./ajxDB');             // simple JSON based database library used internally
const { addUserCandy } = require('./authware');

// configure shared context passed to all sites...
let shared = { cfg: {databases:{},headers:{}}.mergekeys(cfg.shared), db: {}, headers: {} };
// load shared databases...
shared.cfg.databases.mapByKey((def,tag)=>{
    def.tag = def.tag || tag;           // ensure a defined tag
    shared.db[tag] = new ajxDB(def);     // establish database
});
// add syntax candy to database prototype...
if (shared.db.users) addUserCandy(shared.db.users);

// default and configured headers; configured "x-powered-by" header overrides builtin...
shared.headers = {"x-powered-by": `[AWS] NodeJS HomebrewCloud ${VERSION}`}.mergekeys(shared.cfg.headers)

// middleware libraries...
const proxyware = require('./proxyware');    // reverse-proxy functions
const app = require('./app');               // basic Homebrew app suitable for most servers


///////////////////////////////////////////////////////////////////
// backend site app prep...
// filter any sites listed as served by proxy from cfg that lack a site specific configuration and vice versa
let cfgdSites = Object.keys(cfg.sites); // i.e. have a configuration defintion
let proxiedSites = []; cfg.proxies.mapByKey(p=>proxiedSites=[...proxiedSites,...p.sites]);      // flat list of all proxied sites
let activeSites = cfg.proxies.mapByKey(p=>p.sites).mapByKey(v=>v.filter(s=>s in cfg.sites));    // proxied and cfgd sites
cfgdSites.filter(s=>!proxiedSites.includes(s)).forEach(s=>scribe.warn(`Site '${s}' configured but not proxied! `));
proxiedSites.filter(s=>!cfgdSites.includes(s)).forEach(s=>scribe.warn(`Site '${s}' proxied but not configured - removed!`));
activeSites.mapByKey((x,p)=>x.forEach(s=>scribe.log(`Site '${s}' configured and proxied by ${p}!`)));
scribe.debug("HomebrewClounds site setups...",activeSites);

// backend apps must start before proxies...
// prep configuration for each active site and start its app passing appropriate context...
let siteApps = activeSites.mapByKey((sites,proxy)=>{
    return sites.map(s=>{
        let scfg = {tag: s}.mergekeys(cfg.sites[s]); // shorthand site configuration reference with default tag
        let context = { cfg: scfg, secure: !!cfg.proxies[proxy].ssl, shared: shared, tag: scfg.tag };
        let siteApp;
        if (scfg.app) {
            try {
                siteApp = new (require(scfg.app))(context); // starts app as cfgd.
            } catch(e) {
                scribe.error(`Failed to start app ${scfg.app} configured for ${scfg.tag}`);
                return null;
            }
        } else {
             siteApp = new app(context); // default basic app
        }
        scribe.info(`${context.secure?'Secure':'Insecure'} Site[${scfg.tag}]: initialized, hosting ${scfg.host}:${scfg.port}`);
        return siteApp;
    });
});


///////////////////////////////////////////////////////////////////
// reverse-proxy setup for active sites...
scribe.debug("HomebrewCloud proxy setup...");
Promise.all(
    Object.keys(activeSites).map(p=>{
    let pcfg = {tag: p, db: shared.db, routes: {}}.mergekeys(cfg.proxies[p]);  // shorthand site configuration
    scribe.log(`Creating proxy[${pcfg.tag}] context...`);
    activeSites[p].forEach(s=>{ // dynamically generate active site specific routes...
        let route = {host: cfg.sites[s].host, port: cfg.sites[s].port||(pcfg.ssl?443:80)};
        (cfg.sites[s].aliases||[]).forEach(a=>{ pcfg.routes[a] = route; 
            scribe.info(`Proxy[${p}] route added: ${a} --> ${route.host}:${route.port}`);});
    });
    return proxyware.Proxy(pcfg); })
).then(x=>{
    statistics.set('$',null,{code:'HomebrewCloud',host: HOST, start: new Date().toISOString(), mode: MODE});
    if (MODE=='production') sms({text:`HomebrewCloud Service started on host ${HOST}`})
        .catch(e=>{console.log('sms failure!:',e); });
    scribe.info("HomebrewCloud setup complete...");
}).catch(e=>{scribe.fatal(e)});
