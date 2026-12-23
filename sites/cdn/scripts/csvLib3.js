///*************************************************************
/// CSV Functions...
///*************************************************************

function csvLib3() {
    //regexp for parsing lines
    let parseRE = /(?:,|\n|^)("(?:(?:"")*[^"]*)*"|[^",\n]*|(?:\n|$))/g;
    // line parser
    let lineParse = line =>(line.match(parseRE)||[])
        .map(m=>m[0]===',' ? m.slice(1) : m)
        .map(x=> x===''||isNaN(x) ? unquote(x) : Number(x));
    // quote a string if not a number or contains a comma or double quote
    let quoteIf = x => x===null ? 'null' : x==='' || x===undefined || typeof x==='object' ? '' :
        typeof x==='string' && (x.includes(',') || x.includes('"') || !isNaN(x)) ? '"'+x.replaceAll('"','""')+'"': x;
    // quote strings or elements of an array
    let quote = v => v instanceof Array ? v.map(x=>quoteIf(x)) : quoteIf(v);
    // convert an array of data into a CSV line
    let lineStringify = (a,eol) => a.length ? eol + quote(a).join(',') : '';
    // remove quotes warpping string and unescape ""
    let unquote = s => s.startsWith('"')&&s.endsWith('"') ? s.substring(1,s.length-1).replaceAll('""','"') : s;

    return {
        //  obj2csv function converts an array of JS objects into a csv string.
        //  cfg provides conversion configuration info
        //    order: an array of label keys that determines the output order,
        //      default labels for array of arrays; required for array of objects
        //    labels: an array of names for column labels
        //      required for array of arrays if useFirstRowAsLabels=false; 
        //    useFirstRowAsLabels: boolean to use first row of array or arrays as labels; default true
        //    eol: End Of Line sequence; default "\r\n"
        obj2csv: function obj2csv(obj,cfg={}) {
            let csv = ''
            let useFirstRowAsLabels = cfg.useFirstRowAsLabels!==false;
            let eol = cfg.eol || "\r\n";
            if (!Array.isArray(obj)) return 'ERROR: requires an array input!'
            if (Array.isArray(obj[0])) {
                let labels = (useFirstRowAsLabels ? obj[0] : cfg.labels||[]).slice(0);
                let index = useFirstRowAsLabels ? 1 : 0;
                if (!labels) return "ERROR: no labels avaiable!";
                if (cfg.order) {    // first convert to array of objects then use order for output
                    let objData = obj.slice(index).map(a=>a.reduce((obj,val,idx)=>{obj[labels[idx]]=val; return obj},{}));
                    return obj2csv(objData,cfg);
                } else {
                    csv = lineStringify(cfg.order||labels,'');
                    obj.slice(index).map(row=>csv += lineStringify(row,eol));
                    return csv;
                }
            } else if (typeof obj[0] == 'object') {
                if (!cfg.order) return "ERROR: Array of objects requires a cfg.order for labels"
                csv = lineStringify(cfg.order,'');
                obj.map(row=>csv += lineStringify(cfg.order.map(lbl=>row[lbl]),eol))
                return csv;
            } else {
                return 'ERROR: input must be an array of arrays or objects'
            }
        },

        // converts a CSV line demitted string or array of lines to JS object
        //  cfg provides conversion configuration info
        //    labels: an array of names for column labels
        //      required if useFirstRowAsLabels=false and includeLabels=true; 
        //    useFirstRowAsLabels: boolean to use first row of array as labels; default true
        //    includeLabels: boolean to specify if output should include labels; default true
        csv2obj: function csv2obj(csv,cfg={}) {
            let obj = [];
            let useFirstRowAsLabels = cfg.useFirstRowAsLabels!==false;
            let includeLabels = cfg.includeLabels!==false;
            let lines = (typeof csv === 'string') ? csv.split(/\r\n|\r|\n/) : csv;
            let labels = useFirstRowAsLabels ? lineParse(lines[0]) : (cfg.labels||[]).slice(0);
            if (includeLabels) obj.push(labels);
            lines.slice(useFirstRowAsLabels ? 1:0).forEach(line=>line ? obj.push(lineParse(line)):undefined);
            return obj;
        }
    };
};
