////////////////////////////////////////////////////////////////
// Extensions to Client Side JavaScript ES6 compatible...
////////////////////////////////////////////////////////////////

///*************************************************************
/// Array/Object Extensions...
///*************************************************************
// add includes function to array objects...
if (!(Array.includes||Array.prototype.includes)) Object.defineProperty(Array.prototype,'includes', {
  value: function(item) { return (this.indexOf(item)!==-1); },
  enumerable: false
});
// add distinct function to array objects
if (!(Array.distinct||Array.prototype.distinct)) Object.defineProperty(Array.prototype,'distinct', {
  value: function() { return this.filter((v,i,a)=>a.indexOf(v)===i); },
  enumerable: false
});


///*************************************************************
/// Date Style Extension ...
/// *************************************************************
/**
 * @extends Date#
 * @function style extends Date object defining a function for creating formated date strings
 * @param {string|'form'|'http'|'iso'|'nice'|'stamp'|'NEW:<key>:<VALUE>'} format - output format
 * @param {undefined|string|'utc'|'local'} realm - defines realm of interpretation for datetime value
 * @return {string|object} - date string formatted as specified or object containing all fields
 *  format string meta-characters... (note date fields in uppercase, time fields in lowercase)
 *  Y:          4 digit year, i.e. 2016
 *  M:          month, i.e. 2
 *  D:          day of month, i.e. 4
 *  N:          day of the week, i.e. 0-6
 *  SM:         long month name string, i.e. February
 *  SD:         long day name string, i.e. Sunday
 *  SZ:         long time zone string
 *  XM:         short month name string, i.e. February
 *  XD:         short day name string, i.e. Sunday
 *  XZ:         short time zone string
 *  LY:         leap year flag, true/false (not usable in format)
 *  h:          hour of the day, 12 hour format, unpadded, i.e. 9
 *  0h:         hour of the day, 12 hour format, padded, i.e. 09
 *  hh:         hour of the day, 24 hour format, padded, i.e. 09
 *  m:          minutes part hour, i.e. 7
 *  mm:         minutes part hour, padded, i.e. 07
 *  s:          seconds past minute, i.e. 5
 *  ss:         seconds past minute, padded, i.e. 05
 *  x:          milliseconds, number, i.e. 234, but always appears in string as 3 digits, i.e. leading zeros
 *  a:          meridiem flag, i.e. AM or PM
 *  z:          time zone offset from UTC in hours, i.e. -6
 *  e:          Unix epoch, seconds past midnight Jan 1, 1970
 *  f:          fractional seconds past midnight Jan 1 1970, i.e. w/milliseconds (not usable in format)
 *  js:         milliseconds past midnight Jan 1 1970, i.e. JavaScript time (not usable in format)
 *  dst:        Daylight Saving Time flag, true/false (not usable in format)
 *  ofs:        Local time offset (not usable in format)
 *  'text':     quoted text preserved, as well as non-meta characters such as spaces
 *  defined format keywords ...
 *    'form':   ["YYYY-MM-DD","hh:mm:ss"], needed by form inputs for date and time (defaults to local realm)
 *    'http':   HTTP Date header format, per RFC7231
 *    'iso':    "YYYY-MM-DD'T'hh:mm:ssZ", JavaScript standard, not mutable
 *    'nice':   "XD XM" D YYYY h:mma", concise human readable format, i.e Sun Apr 7 2024 8:37AM 
 *    'scribe': "MM-DDT0h:mm:ssa", concise format for transcripts
 *    'stamp:   filespec safe timestamp string, '20161207T212211Z'
 *    'NEW'     "NEW:key:value" will define a new format keyword or change an existing format, note iso is not mutable
 *  notes:
 *    1. Add a leading 0 or duplicate field character to pad result as 2 character field [MDNhms], i.e. 0M or MM
 *    2. Use Y or YYYY for 4 year or YY for 2 year
 *    3. Using a defined keyword returns a date in a predefined format
 *    4. A format in the form of 'NEW:<key>:<VALUE>' defines a new keyword format or overrides an existing format
 *       Note: 'iso' format cannot be mutated.
 *    5. An undefined or empty format returns an object of all fields
 * 
 *  realm...
 *    'utc':        (or UTC) treats input as local time and adjusts to UTC before styling
 *    'local':      (or LOCAL) treats input as UTC time and adjusts to local time before styling 
 *    undefined:    (or anything else) no change to input datetime. (Except note 2)
 *  notes:
 *    1. The realm is simply an adjustment and doesn't differentiate actual datetime value provided. That is,
 *       if a localtime value is provide and 'local' realm specified it will (inccorectly) adjust the time
 *    2. If frmt = 'form', assumes 'local' realm (default)
 *
 * @example...
 *    d = new Date();      // 2016-12-07T21:22:11.262Z
 *    d.style();           // { Y: 2016, M: 12, D: 7, h: 21, m: 22, s: 11, x: 262, z: 'MST', e:1481145731.262, a:'PM', N:3, 
 *                              SM: 'December', SD: 'Wednesday', SZ: 'Mountain Daylight Time', LY:true, dst:false, ofs: -420 }
 *    d.style().e;         // 1481145731.262
 *    d.style("MM/DD/YY"); // '12/07/16'
 *    d.style('hh:mm:ss','local')  // '14:22:11', adjusts UTC input time (d) to local time (e.g. h = 22 - 7 = 14 )
 *    d.style('hh:mm:ss','utc')    // '04:22:11', treats input time as local and adjusts to UTC (e.g. h = 21+7 % 24 = 4)
 *    d.style('SD, DD SM YYYY hh:mm:ss "GMT"').replace(/[a-z]{4,}/gi,($0)=>$0.slice(0,3))   
 *      // HTTP header date, RFC7231: 'Wed, 07 Dec 2016 21:22:11 GMT'
 *          
 */
if (!Date.prototype.style) Date.prototype.style = function(frmt,realm) {

    const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
    const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    const RE = /Y(?:YYY|Y)?|[SX][MDZ]|0?([MDNhms])\1?|[aefxz]|([\'\"])(.*?)\2/g;  // Date.prototpye.style parsing pattern
    const styles = {
        iso: 'FYI: UNMUTABLE ISO8601, w/iso-like for local zone',
        form: 'YYYY-MM-DD hh:mm',
        http: 'XD, DD XM YYYY hh:mm:ss "GMT"',
        nice: 'XD XM D YYYY h:mma',
        scribe: 'MM-DDT0h:mm:ssa',
        stamp: 'YMMDDThhmmss'
    };
    if (isNaN(+this)) return '';
    let r =  String(realm||'').toLowerCase();   // validate params
    let f = (frmt && frmt.startsWith('NEW')) ? 'NEW' : String(frmt||'').toLowerCase();
    // adjustment sign: local=1; utc=-1; no change=0
    var sign = (r==='local' || (f==='form' && r==='')) ? 1 : r==='utc' ? -1 : 0;
    var dx = new Date(+this-sign*this.getTimezoneOffset()*60*1000); // adjust time to realm
    var zone = dx.toString().split('(')[1].replace(')','');
    var zx = zone.replace(/[a-z ]/g,'');
    var base = dx.toISOString();
    switch (f) {
        case 'iso': return (sign==1) ? base.replace(/z/i,zx) : base;    // ISO (Zulu time) or ISO-like localtime
        case 'form': return dx.style(styles.form).split(' ');     // values for form inputs
        case 'stamp': return dx.style(styles.stamp);              // filespec safe timestamp
        case '':  // object of date field values
            var [Y,M,D,h,m,s,ms] = base.split(/[\-:\.TZ]/);
            let ef = +dx*0.001;
            return { Y:+Y, M:+M, D:+D, h:+h, m:+m, s:+s, x:+ms, e:Math.floor(ef), f: ef, js: +dx, a:h<12 ?"AM":"PM", N:dx.getDay(),
                SM: MONTHS[M-1], XM: MONTHS[M-1].substring(0,3), SD: DAYS[dx.getDay()], XD: DAYS[dx.getDay()].substring(0,3), 
                SZ:zone, XZ: zx, z: -dx.getTimezoneOffset()/60, LY: Y%4==0&&(Y%100==Y%400), ofs: -dx.getTimezoneOffset(),
                dst: !!(new Date(1970,1,1).getTimezoneOffset()-dx.getTimezoneOffset()), iso: dx.toISOString(), 
                styles: styles };
        case 'NEW':
            let fields = frmt.split(':').slice(1);
            let [ key, value ] = [fields[0], fields.slice(1).join(':')];
            if (key!=='iso') styles[key] = value;
            return dx.style(key,realm);
        default:  // other defined or arbitrary formats
            if (f in styles) return dx.style(styles[f]);    // other defined styles
            // any arbitrary format...
            function pad(s,d=2) { return ('00'+s).slice(-d); };
            let tkn = dx.style();   // create substituion tokens object and then embellish
            tkn['YYYY']=tkn.Y; tkn['hh']=pad(tkn['h']); if (tkn['h']>12) tkn['h']%=12; tkn['x']=pad(tkn['x'],3);
            // if match in tkn, replace; if match w/o leading 0 in tkn; replace with padded value; otherwise assume quoted text
            return (frmt).replace(RE,$0=>$0 in tkn ? tkn[$0] : $0.slice(1) in tkn ? pad(tkn[$0.slice(1)]) : $0.slice(1,-1));
    };
};


///*************************************************************
/// Object Extensions...
///*************************************************************
/**
 * @function filterByKey object equivalent of Array.prototype.filter - calls user function with value, key, and source object
 * @memberof Object
 * @param {function} f - function called for each object field
 * @return {{}} - Modified object (does not mutate input unless filterFunc does)
 * @info result will reference source object if value is an object
 */
if (!Object.filterByKey) Object.defineProperty(Object.prototype,'filterByKey', {
    value: 
        function(f) {
            var obj = this; var tmp = {};
            for (var key in obj) if (f(obj[key],key,obj)) tmp[key] = obj[key];
            return tmp;
        },
    enumerable: false
});

/**
 * @function has object equivalent of Array.prototype.includes
 * @memberof Object
 * @param {string} key - key tested
 * @return {boolean} - key found
 * @info result references source object
 */
if (!Object.hasKey) Object.defineProperty(Object.prototype,'hasKey', {
    value: function(key) { return Object.keys(this).includes(key); },
    enumerable: false
});

/**
 * @function mapByKey object equivalent of Array.prototype.map - calls user function with value, key, and source object
 * @memberof Object
 * @param {function} f - function called for each object field
 * @return {{}} - Modified object (does not mutate input unless mapFunc does)
 * @info result will reference source object if value is an object
 */
if (!Object.mapByKey) Object.defineProperty(Object.prototype,'mapByKey', {
    value: 
        function(f) {
            var obj = this; var tmp = {};
            for (var key in obj) tmp[key] = f(obj[key],key,obj);
            return tmp;
        },
    enumerable: false
});

/**
 * @function mergekeys recursively merge keys of an object into an existing object with merged object having precedence
 * @param {{}} merged - object merged into source object, MUST NOT BE CIRCULAR!
 * @return {{}} - object representing merger of source and merged (mutates source, but has no reference to merged) 
 */ 
if (!Object.mergekeys) Object.defineProperty(Object.prototype,'mergekeys', {
    value:
        function(merged={},except=[]) {
            var isObj = function(obj) { return (typeof obj==='object') && (obj!==null) && !(obj instanceof RegExp); };
            if (isObj(merged)) {
                for (var key of Object.keys(merged).filter(function(k){ return !except.includes(k); })) {
                    if (isObj(merged[key])) {
                        this[key] = this[key] || (merged[key] instanceof Array ? [] : {}); // init new object if doesn't exist
                        this[key].mergekeys(merged[key]); // new object so recursively merge keys
                    } else {
                        this[key] = merged[key];          // just replace with or insert merged key, even if null
                    };
                };
            };
            return this; 
        },
    enumerable: false
});


///*************************************************************
/// String Extensions...
///*************************************************************
// String splice equivalent...
if (!String.prototype.splice) 
    String.prototype.splice = function (index, count, add) { return this.slice(0, index) + (add || "") + this.slice(index + count); };

// Title Case Conversion...
if (!String.prototype.toTitleCase) 
    String.prototype.toTitleCase = function () { return this.toLowerCase().replace(/(\b[a-z])/g,(m)=>m.toUpperCase()); };


///*************************************************************
/// General Extensions...
///*************************************************************
// function to generate page base path add-on to location variable...
if ((typeof location!=='undefined')&&!location.base)
  location.base = location.origin + location.pathname.replace('/'+location.pathname.split('/').pop(),'');


///*************************************************************
/// Helper Functions ...
/// Note: Above functions modify basic types, the following 
///   define variables aggregated under global x2client variable
///*************************************************************
var x2Client = {
    // convert a comma (or other) delimited string into an array or returns existing array
    asList: (x,delim=/,\s*/) => x instanceof Array ? x : (x||'').split(delim),
    
    // convert number to percent string
    asPercent: (v,d=2) => isNaN(v) ? '' : Number(v * 100).toFixed(d)+'%',
    
    // display a value as US dollars
    as$: (c,$=true) => isNaN(c) ? '' : ($?'$':'') + Number(c).toFixed(2),
    
    // convert a B, KB, MB, GB, or TB string to number of bytes 
    asBytes: s => parseInt(s.replace(/([0-9.]+)([^0-9]?)b?/i,(m,i,x)=>i*Math.pow(1024,'BKMGT'.indexOf(x.toUpperCase())))),
    
    // convert number of bytes to a K, M, G, or T suffixed string
    asByteStr: (b,d=0) => String(Math.log(b)/Math.log(1024)).split('.').reduce((s,p,i)=>(i?Math.pow(1024,'0.'+p).toFixed(d):'BKMGT'[Number(p)])+s,''),
    
    // bound a value between min and max or returns dflt or 0...
    bound: function bound(min,val,max,dflt) {
        val = Number(isNaN(val) ? (isNaN(dflt) ? 0 : dflt ) : val);
        if (min!==null&&!isNaN(min)) val = (val<min) ? Number(min) : val;
        if (max!==null&&!isNaN(max)) val = (val>max) ? Number(max) : val;
        return val;
    },

    // make a full copy of an object w/o reference to original using JSON functions...; 
    // circular references will log error and return null.
    jsonCopy: obj => { try { return JSON.parse(JSON.stringify(obj)); } catch(e) { console.error(e,obj); return null; } },

    // formats JSON as HTML for pretty printing in color... 
    //   requires css class definitions for colors: .json (wrap everything), .json-key, .json-value, .json-string, .json-boolean
    // original code source: Dem Pilafian
    //   fixed problems: spaces in keys, empty objects, changed quoted strings styling, added boolean styling
    //   https://blog.centerkey.com/2013/05/javascript-colorized-pretty-print-json.html
    jsonPrettyHTML: function(obj,spaces) {
        spaces = spaces || 1;
        var pattern = /^( *)("[$\w ]+":)? ?("[^"]*"|[\w.+-]*)?([,[{}\]]+)?$/mg;
        function replacer(match, indent, key, val, term) {
            var tag = function(style,content,quote) { 
                quote = quote || '';
                return quote+"<span class='json-"+style+"'>"+content+'</span>'+quote; 
            };
            var line = indent || '';  // build the line piecewise from wrapped fields
            line += (key) ? tag('key',key.replace(/[":]/g, '')) + ': ' : '';
            line += (val) ? (val.startsWith('"') ? tag('string',val.replace(/"/g, ''),'"') : ((val=='false'||val=='true') ? tag('boolean',val) : tag('value',val))) : '';
            return line + (term || '');
        };
        return JSON.stringify(obj, null, spaces)
            .replace(/\\"/g, '&quot;')                    // escaped quotes inside JSON string values
            .replace(/</g, '&lt;').replace(/>/g, '&gt;')  // html tag escapes, current browsers seem ok with quotes and ampersands
            .replace(pattern, replacer);                  // parse and wrap fields with tags
    },

    // formats an object in a tabular layout of 1 row per object, compromise between single line and fully formatted... 
    jsonTabulate: (obj) => {
        let tables = Object.keys(obj);
        let tArray = (t) => t instanceof Array;  // table is Array
        let leader = (n,t) => `  "${n}": ${tArray(t) ? '[':'{'}\n`;
        let trailer = (n,t) => `  ${tArray(t) ? ']':'}'},\n`;
        let jx = '{\n';
        tables.forEach(n=>{
            let t = obj[n];
            jx += leader(n,t);
            if (tArray(t)) {
                let items = t.map(i=>`    ${JSON.stringify(i)}`);
                jx += items.join(',\n') + '\n';
            } else {
                let rows = Object.keys(t).filter(k=>t[k]!==undefined).map(k=>`    "${k}": ${JSON.stringify(t[k])}`);
                jx += rows.join(',\n') + '\n';
            };
            jx += trailer(n,t);
        });
        return jx.slice(0,-2) + '\n}';  // strip trailing comma and newline and add back newline
    },

    // JWT payload extraction: convert base64url tokens to b64 then to js object
    jwtDecode: jwt => {
        return jwt.split('.').map(t=>t.replace(/-/g,'+').replace(/_/g,'/'))
          .map(t=>t+('='.repeat(t.length%4 ? 4-t.length%4 : 0))).map((a,i)=>i<2?JSON.parse(atob(a)):a)
    },

    // function to create and populate an array of given size and values, note value can even be a function
    makeArrayOf: function makeArrayOf(size,value) { return Array.apply(null, Array(size)).map(function(v,i,a){ return (typeof value=='function') ? value(v,i,a) : value }); },

    // function to correctly join an array of path parts, excluding "empty, null, or undefined parts", into a valid path...
    makePath: function makePath() { return Array.from(arguments).filter(function(e){ return e; }).join('/').replace(/\/{2,}/g,'/').replace(/:\//,'://'); },

    // define a new empty Object of type of obj provided
    newType: (obj) => obj instanceof Array ? [] : {},

    /**
    * @function pluralize returns the correct word form for number given
    * @param {integer} num - item count
    * @param {string} singular - singular noun form
    * @param {string} [plural] - optional plural noun form, assumes singular + 's'
    */
    pluralize: (num,singular,plural) => num==1 ? singular : (plural || singular+'s'),
    
    //recursively search an ojbect to look for a contained object matching specified properties...
    scanForMatchTo: function scanForMatchTo (object, match={},dflt={}) {
        const isObj = (x) => (typeof x==='object') && (x!==null);
        const matches = (obj,x) => Object.keys(x).every(k=>(k in obj)&&(obj[k]===x[k]));
        if (!isObj(match)) return dflt;       // match is not an object
        if (matches(object,match)) return object; // check the object itself for match
        for (var k of Object.keys(object)) {    // check any objects it contains recursively
            if (isObj(object[k])) { var m=scanForMatchTo(object[k],match,null); if (m) return m; };
        };
        return dflt;  // default
    },

    // async sleep function
    sleep: function sleep(ms) { return new Promise(r=>setTimeout(r,ms)) },

    // generates an n(=8) character unique ID of base (b=36, alphanumeric) ...
    uniqueID: function uniqueID(n=8,b=36) { var u=''; while(u.length<n) u+=Math.random().toString(b).substr(2,8); return u.slice(-n); },

    // function to determine a number of complex variable types...
    verifyThat: function verifyThat(variable,isType) {
        switch (isType) {
            case 'isTrueObject': return (typeof variable=='object') && (variable!==null)  && !(variable instanceof Array);
            case 'isArray': return (variable instanceof Array);
            case 'isArrayOfTrueObjects': return (variable instanceof Array) && verifyThat(variable[0],'isTrueObject');
            case 'isArrayOfAnyObjects': return (variable instanceof Array) && (typeof variable[0]==='object');
            case 'isArrayOfArrays': return (variable instanceof Array) && (variable[0] instanceof Array);
            case 'isEmptyObject': return Object.keys(variable).length==0;
            case 'isScalar': return (typeof variable=='string') || (typeof variable=='number');
            case 'isNotEmpty': return (typeof variable=='object') && (variable!==null) && (Object.keys(variable).length>0);
            case 'isEmpty': return (variable===undefined) || (variable==='') || !verifyThat(variable,'isNotEmpty');
            case 'isDefined' : return (variable!==undefined) && (variable!==null);
            case 'isNotDefined' : return (variable===undefined) || (variable===null);
            default: throw `verifyThat: Unknown type '${isType}' specified`;
        };
    }
};
