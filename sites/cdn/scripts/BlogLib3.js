// Blog component for use with Vue 3 ...

var BlogLib3 = {

    // this function adds library remaining elements to the specified app...
    applyLibToApp: function(app) {
        for (let [key,value] of Object.entries(this.config||{})) app.config.globalProperties[key] = value;
        for (let [key,value] of Object.entries(this.directives||{})) app.directive(key,value);
        for (let [key,value] of Object.entries(this.components||{})) app.component(key,value);
        for (let [key,value] of Object.entries(this.plugins||{})) app.use(value);
    },
    sleep: ms => new Promise(r => setTimeout(r, ms)),
   
    components: {
        blog: {
            props: ['def'],
            data: () => ({
                // blog data...
                about: '',
                active: '',
                contents: '???',
                contentsFormated: '',
                fileEnable: false,
                formats: [ { lbl: 'HTML', val: 'html' }, { lbl: 'Markdown', val: 'md' } ],
                blogs: [],
                labels: [],
                menu: [
                    { icon: 'edit.png', do: 'edit', title: 'Edit Blog' },
                    { icon: 'upload.png', do: 'upload', title: 'Upload to site' },
                    { icon: 'up_file.png', do: 'save', title: 'Save a pending blog', invert: true },
                    { icon: 'print.png', do: 'print', title: 'Print Blog' }
                ],
                meta: {
                    ref: '',
                    title: '',
                    subtitle: '',
                    brief: '',
                    keywords: '',
                    author: '',
                    file: '',
                    published: '',
                    format: 'md', // markdown default
                    categories: [],
                    history: []
                },
                mode: 'blog',
                topics: ['all']
            }),
           async mounted() {
                while (!this.def.ready) { await BlogLib3.sleep(100); };
                while (!this.md2html) { await BlogLib3.sleep(100); };
                await this.loadBlogIndex();
            },
            computed: {
                blogHistory() { 
                    let localDate = t => t ? (new Date(t)).style('XD XM D YYYY','local') : '';
                    return { created: localDate(this.meta.history[0]?.[0]), updated: localDate(this.meta.history.slice(1).slice(-1)[0]?.[0]) }},
                blogSelections() { return this.blogs
                    .map((b,i)=>({ desc: b.title + (b.subtitle ? ': '+b.subtitle:''), index: i, topics: b.categories, flag: this.editor || b.history.length>0 })) // select values
                    .filter(b=>b.flag) // remove pending stories (no history) if not editor
                    .filter(b=>this.topics.includes('all') || b.topics.includes('all') || b.topics.some(t=>this.topics.includes(t))) // remove off topic
                    .reverse(); }, // list newest first
                editor() { return this.def.user.member.split(',').some(m=>['blog','admin'].includes(m)) }
            },
            methods: {
                blogByRef(ref) { return this.blogs.filter((b,i)=>b.ref===ref)[0]; },
                blogDo(action) { 
                    switch (action) {
                        case 'edit':
                            this.meta.ref = this.meta.ref || uniqueID();
                            this.mode = this.mode==='blog' ? 'edit' : 'blog'; 
                            if (this.mode==='blog') this.contentsFormated = this.formatContents();
                            break;
                        case 'upload':
                        case 'save':
                            if (!this.blogByRef(this.meta.ref)) this.blogs.push(Object.assign({},this.meta,{index:this.blogs.length}));
                            this.contentsFormated = this.formatContents();
                            this.saveBlog(action);
                            this.mode = 'blog';
                            break;
                        case 'print':
                            window.print();
                            break;
                    }
                },
                async chgBlog() {
                    this.meta = this.blogs[this.active];
                    this.contentsFormated = await this.loadBlogContents(this.meta);
                    this.def.onSave({blog: this.meta.ref, trace: 'chg'});
                },
                chgMeta() { this.meta.file = this.meta.title.trim().replace(/[^a-zA-Z0-9_]+/,'-')+`-${this.meta.ref}.${this.meta.format}`; 
                    console.log('file:',this.meta.file,this.meta)},
                formatContents() { return this.meta.format==='html' ? this.contents : this.md2html(this.contents); },
                async loadBlogContents(meta) {
                    if (!meta.file) return '';
                    let url = this.def.url + '/blogs/' + meta.file;
                    let load = await this.fetchJSON('GET', url);
                    this.contents = load.raw;
                    return this.formatContents();
                },
                async loadBlogIndex() {
                    let url = this.def.url + '/$blog';
                    let index = (await this.fetchJSON('GET', url)).jx;  // array of blog meta data
                    this.labels = index.shift();  // labels in first array element
                    this.blogs = index.map((b,j)=>b.reduce((x,f,i)=>{ x[this.labels[i]] = f; return x; },{index:j}));
                    // Assume about contents saved as first blog; don't remove from index if editor
                    let aboutMeta = this.editor ? this.blogs[0] : this.blogs.shift();
                    this.about = await this.loadBlogContents(aboutMeta);
                    this.meta = this.blogByRef(this.def.blog) || this.blogs.slice(-1)?.[0] || this.meta;
                    this.contentsFormated = await this.loadBlogContents(this.meta);
                    if (this.meta.ref) this.def.onSave({blog: this.meta.ref, trace: 'load'}); // save to browser history
                },
                //localDate(t) { return (t ? new Date(t):new Date()).style('XD XM D YYYY','local'); },
                async saveBlog(action) {
                    // btoa can't handle multibyte UTF8 codes so convert UFT8 to buffer then each code to string then to base 64 
                    let utf8ToBase64 = (s) =>(new TextEncoder('uft8').encode(s).toBase64());
                    let token = this.def?.user?.token || ''; // authorization required to post
                    if (!token) return;
                    // resolve new or existing ?
                    try {
                        // upload the contents to file
                        var url = this.def.url + '/~blog';
                        let contents64 = 'data:application/octet-stream;base64,' + utf8ToBase64(this.contents);
                        var body = [{ name: this.meta.file, contents: contents64, force: true }];
                        let fresult = await this.fetchJSON('POST', url, { body: body, headers:{authorization: `Bearer ${token}`} });
                        console.log(`Sucessfully saved ${body[0].name} => ${JSON.stringify(fresult)}`);
                        // post the meta data to the database
                        // build metadata history; no history if pending (action==='save')
                        if (action!=='save')  this.meta.history.push([new Date().toISOString(),this.def.user.username]);
                        let record = this.labels.map(lbl=>this.meta[lbl]);
                        body = [{ref: this.meta.ref, record: record}];
                        url = this.def.url + '/$blog';
                        let result = await this.fetchJSON('POST', url, { body: body, headers:{authorization: `Bearer ${token}`} });
                        console.log(`Sucessfully updated meta data => ${JSON.stringify(result)}`);
                        return false;
                    } catch(e) {
                        console.error(`ERROR: ${e} :: ${url} => ${body}`);
                        return e;
                    };
                },
                trash(field) { 
                    this.meta[field] = '';
                    switch (field) {
                        case 'all':
                            Object.keys(this.meta).forEach(k=>{this.meta[k]=typeof(this.meta[k])==='string'? '':[]});
                            this.meta.ref = uniqueID();
                            this.meta.format = 'md';
                            this.chgMeta();
                        case 'contents':
                            this.contents = '';
                            this.contentsFormated = '';
                            break;
                        case 'ref': // new, so assign a new ref, clear history, clear contents...
                            this.meta.ref = uniqueID();
                            this.meta.history = [];
                            this.chgMeta();
                            break;
                        case 'categories':
                        case 'history':
                            this.meta.field = [];
                            break;
                        default:
                            this.meta.field = '';
                    };
                }
            },
            template: /* HTML */`
                <div class="blog">
                    <div class="blog-about" v-show="def.view==='about'" v-html="about"></div> <!-- blog-about -->

                    <div class="blog-all" v-show="def.view==='blog'">
                        <div class="blog-menu"  v-if="editor">
                            <img class="icon" v-for="i in menu" :src="'/cdn/icons/'+i.icon" :title="i.title" @click="blogDo(i.do)">
                        </div>

                        <div class="blog-edit-grid" v-show="mode==='edit'">
                            <span class="blog-edit-c1">REF:
                                <img class="icon-small trash" src="/cdn/icons/trash.png" @click="trash('ref')">
                            </span>
                            <span class="blog-edit-c2">{{meta.ref || 'NEW'}}
                                <img class="icon-small trash" src="/cdn/icons/del_page.png" title="Clear Blog" @click="trash('all')">
                            </span>
                            <span class="blog-edit-c1">Title:<img class="icon-small trash" src="/cdn/icons/trash.png" @click="trash('title')"></span>
                            <span class="blog-edit-c2 stretch"><input type="text" class="fit-width" v-model="meta.title" v-debounce="chgMeta"></span>
                            <span class="blog-edit-c1">Subtitle:<img class="icon-small trash" src="/cdn/icons/trash.png" @click="trash('subtitle')"></span>
                            <span class="blog-edit-c2 stretch"><input type="text" class="fit-width" v-model="meta.subtitle"></span>
                            <span class="blog-edit-c1">Brief:<img class="icon-small trash" src="/cdn/icons/trash.png" @click="trash('brief')"></span>
                            <span class="blog-edit-c2 stretch"><input type="text" class="fit-width" v-model="meta.brief"></span>
                            <span class="blog-edit-c1">Author:<img class="icon-small trash" src="/cdn/icons/trash.png" @click="trash('author')"></span>
                            <span class="blog-edit-c2 stretch"><input type="text" class="fit-width" v-model="meta.author"></span>
                            <span class="blog-edit-c1">Keywords:</span>
                            <span class="blog-edit-c2 stretch"><input type="text" class="fit-width" v-model="meta.keywords"></span>
                            <span class="blog-edit-c1">Published:<img class="icon-small trash" src="/cdn/icons/trash.png" @click="trash('published')"></span>
                            <span class="blog-edit-c2 stretch"><input type="text" class="fit-width" v-model="meta.published"></span>
                            <span class="blog-edit-c1">File:<span><input type="checkbox" class="right" v-model="fileEnable"></span></span>
                            <span class="blog-edit-c2 stretch"><input type="text" class="fit-width" :disabled="!fileEnable" v-model="meta.file"></span>
                            <span class="blog-edit-c1">Format:</span>
                            <span class="blog-edit-c2">
                                <label v-for="f in formats" :key="f.val">
                                    <input type="radio" name="format" :value="f.val" v-model="meta.format" @change="chgMeta()">{{ f.lbl }}
                                </label>
                            </span>
                            <span class="blog-edit-c1">Categories...</span>
                            <span class="blog-edit-c2 stretch">
                                <template v-for="c,i in def.categories">
                                    <label class="cat-label" :for="'cat-'+c.val">
                                        <input type="checkbox" :id="'cat-'+c.val" :value="c.val" v-model="meta.categories">{{c.lbl}}
                                    </label>
                                </template>
                            </span>
                            
                            <span class="blog-edit-c1">Contents:<img class="icon-small trash" src="/cdn/icons/trash.png" @click="trash('contents')"></span>
                            <span class="blog-edit-c2 stretch">
                                <textarea class="blog-text-contents" v-model="contents"></textarea>
                            </span>
                        </div> <!-- blog-edit -->

                        <div class="blog-view" v-show="def.view==='blog' && mode!=='edit'">
                            <span class="noprint">
                            <blk-x class="blog-index indent" :hdr="'Choices...'" :init="true">
                                <div>Select your choice of blog topics...</div>
                                <div class="indent">
                                    <template v-for="c,i in def.categories">
                                        <label class="tpc-label" :for="'tpc-'+c.val">
                                            <input type="checkbox" :id="'tpc-'+c.val" :value="c.val" v-model="meta.categories">{{c.lbl}}
                                        </label>
                                    </template>
                                    <div class="text-small">Note: Entries may encompass mutliple topics.</div>
                                    </div>
                                <div>Select an entry (default latest)...
                                    <select v-model="active" @change="chgBlog">
                                        <option disabled value="">Please select a blog...</option>
                                        <option v-for="b in blogSelections" :value="b.index">{{b.desc}}</option>
                                    </select>
                                </div>
                            </blk-x> <!-- blog-index -->
                            <hr>
                            </span>
                            <div class="blog-date" v-if="meta.published">Published: {{meta.published}}</div>
                            <div class="blog-date">Posted: {{blogHistory.created}}</div>
                            <div class="blog-date text-small" v-if="blogHistory.updated">Updated: {{blogHistory.updated}}</div>
                            <div class="blog-title">{{meta.title}}</div>
                            <div class="blog-subtitle">{{meta.subtitle}}</div>
                            <div class="blog-author">by {{meta.author}}</div>
                            <div class="blog-brief italic">Brief: {{meta.brief}}</div>
                            <div class="blog-contents" v-html="contentsFormated"></div> <!-- blog-contents -->
                        </div> <!-- blog-view -->

                    </div> <!-- blog-all -->
                </div> <!-- blog -->`
        }
    }
}

// for dynamic loading...
document.currentScript.dispatchEvent(new Event('LibReady'));
