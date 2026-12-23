///*************************************************************
// scribe  i.e. application logger, singleton object ...

const frmt = require('node:util').format;
const path = require('node:path');
const fsp = require('node:fs').promises;
const { asStyle } = require('./helpers')

let scribe = {
    tag: 'scribe',
    transcript: {
        file: '../logs/scribe.log',
        bsize: 10000,
        fsize: 100000
    },
    buffer: '',
    busy: false,
    verbose: false,
    mask: lvl => { if (scribe.levels.includes(lvl)) scribe.level = scribe.rank(lvl); return scribe.levels[scribe.level]; },
    label: 'SCRIBE  ',  // tag formatted for output
    level: 4,           // rank equivalent for defined mask
    // note levels, styles, and text must track
    levels: ['dump', 'extra', 'trace', 'debug', 'log', 'info', 'warn', 'error', 'fatal', 'note', 'flush'],
    rank: lvl => scribe.levels.indexOf(lvl),
    styles: [['gray','dim'], ['magenta'], ['magenta','bold'], ['cyan','bold'], ['white'], ['green'], 
        ['yellow','bold'], ['red'], ['bgRed','white','bold'], ['brightBlue'], ['bgCyan','black']],
    toTranscript: function(text,flush) {
        scribe.buffer += text + (flush ? '\n\n' : '\n');    // extra linefeed for "page-break" when flushing
        if ((scribe.buffer.length>scribe.transcript.bsize) || flush) 
          scribe.saveTranscript().catch(e=>{ console.error(`Transcripting ERROR: ${e.message||e.toString()}`); });
    },
    saveTranscript: async function() {
        if (scribe.busy) return;       // already in process of saving transcript, just buffer new input
        scribe.busy = true;
        let tmp = scribe.buffer;
        scribe.buffer = '';
        let stat = {};
        try { stat = await fsp.stat(scribe.transcript.file); } catch(e) {};   // undefined if not found
        if ((stat.size+tmp.length)>scribe.transcript.fsize) {   // roll the transcript log on overflow
            let dx = new Date().style('stamp','local');
            let parts = path.parse(scribe.transcript.file);
            let bak = path.normalize(parts.dir + '/' + parts.name +'-' + dx + parts.ext);
            await fsp.rename(scribe.transcript.file,bak);     // rename log to backup
            scribe.write(scribe.label,'trace',[`Rolled log: ${bak} [${stat.size}]`]);
        };
        await fsp.writeFile(scribe.transcript.file,tmp,{encoding:'utf8',flag:'a'});   // write tmp buffer to transcript file
        scribe.busy=false;
    },
    write: function(label,level,args) {
        let stamp = new Date().style('scribe','local');
        let rank = scribe.rank(level);
        let msg = frmt.apply(this,args);
        let prefix = [stamp,scribe.text[rank],label||scribe.label].join(' ') + ' ';
        let lines = frmt.apply(this,args).replace(/\n/g,'\n'+' '.repeat(prefix.length));  // break msg lines and add blank prefix
        if (rank >= scribe.level || level=='note') console.log(asStyle(scribe.styles[rank],prefix + lines));
        if (level!=='note') scribe.toTranscript(prefix + msg.replace(/\n/g,'|'), level=='fatal'||level=='flush');
    }
};
scribe.mask('log'); // default level
scribe.text = scribe.levels.map(lvl=>lvl.toUpperCase().padEnd(5)); // map levels to fixed length uppercase strings

// scribe instance object prototype
const scribePrototype = {
    mask: scribe.mask,
    dump: function(...args) { if (scribe.verbose) scribe.write(this.label,'dump',args) },   // always transcript only, no console output
    extra: function(...args) { scribe.write(this.label,'extra',args) }, // verbose trace
    trace: function(...args) { scribe.write(this.label,'trace',args) }, // verbose debug
    debug: function(...args) { scribe.write(this.label,'debug',args) },
    log: function(...args) { scribe.write(this.label,'log',args) },
    info: function(...args) { scribe.write(this.label,'info',args) },
    warn: function(...args) { scribe.write(this.label,'warn',args) },
    error: function(...args) { scribe.write(this.label,'error',args) },
    fatal: function(...args) { scribe.write(this.label,'fatal',args); process.exit(100); },     // always halts program!
    note: function(...args) { scribe.write(this.label,'note',args) },   // always to console (only), no transcript output
    flush: function(...args) { scribe.write(this.label,'flush',args) }  // flush, always writes transcript to empty the buffer
};

/**
 * @function Scribe creates transcripting instances from scribe prototype
 * @param {object} config - main cfg, overrides defaults; instance cfg overrides main cfg
 * @param {string} config - tag name reference for scribe instances, (8 character max) 
 */

module.exports = function Scribe(config={}) {
    if (typeof config === 'object') {   // then override any defaults with defined values of object
        scribe.tag = config.tag || scribe.tag;
        scribe.verbose = config.verbose || scribe.verbose;
        scribe.mask(config.mask);
        scribe.transcript = ({}).mergekeys(scribe.transcript).mergekeys(config.transcript||{});
    };
    let tag = (typeof config === 'string') ? config : scribe.tag;

    return Object.create(scribePrototype).mergekeys({ tag: scribe, label: tag.toUpperCase().padEnd(8) });
};
