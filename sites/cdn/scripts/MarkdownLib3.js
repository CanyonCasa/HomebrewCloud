// Markdown Rndering library for Vue 3...

var MarkdownLib3 = {

    // this function adds library remaining elements to the specified app...
    applyLibToApp: function(app) {
        for (let [key,value] of Object.entries(this.config||{})) app.config.globalProperties[key] = value;
        for (let [key,value] of Object.entries(this.directives||{})) app.directive(key,value);
        for (let [key,value] of Object.entries(this.components||{})) app.component(key,value);
        for (let [key,value] of Object.entries(this.plugins||{})) app.use(value);
    },
    
    plugins: {
        md2html: {
            install: async (app) => {
                let dependencies = [
                    { type:'js', src: '/cdn/scripts/markdown-it/8.4.2/markdown-it.min.js' }, 
                    { type:'js', src: '/cdn/scripts/markdown-it/markdown-it-attrs.min.js' },
                    { type:'js', src: '/cdn/scripts/markdown-it/markdown-it-link-plus.min.js' },
                    { type:'js', src: '/cdn/scripts/markdown-it/markdown-it-div.min.js' },
                    { type:'js', src: '/cdn/scripts/markdown-it/markdown-it-span.min.js' }
                ];
                let lazy = app.config.globalProperties.lazyLoader;
                if (!lazy) return console.error('LazyLoader from VueLib3 must be installed before use!');
                let results = await lazy(dependencies);
                let ok = results.map(l=>l[0]).every(e=>!e);
                if (!ok) return console.error('Dependencies load error during md2html install',results);

                // define Markdown render instance creation function needed as callback...
                let md = window.markdownit('commonmark')
                    .use(markdownItAttrs).use(markdownitLinkPlus).use(markdownitDiv).use(markdownitSpan);

                function md2html(content, strip=false) {
                    let rendered = md.render(content);
                    //console.log('md2html:', content, strip, rendered)
                    return strip ? rendered.replace(/^<p>|<\/p>(?:\n)?$/gm,'') : rendered;
                };

                app.config.globalProperties.md2html = md2html;  // attach to app (i.e. this)
            }
        }
    }
};

// for dynamic loading...
document.currentScript.dispatchEvent(new Event('LibReady'));
