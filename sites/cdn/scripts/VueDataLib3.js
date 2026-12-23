// Vue3 Library of common extensions for processing data ...


var VueDataLib3 = {

    // this function adds library remaining elements to the specified app...
    applyLibToApp: function(app) {
        for (let [key,value] of Object.entries(this.config||{})) app.config.globalProperties[key] = value;
        for (let [key,value] of Object.entries(this.directives||{})) app.directive(key,value);
        for (let [key,value] of Object.entries(this.components||{})) app.component(key,value);
        for (let [key,value] of Object.entries(this.plugins||{})) app.use(value);
    },

    config: {
    },

    components: {

        // component to add a running line Chart to Vue layout
        plot: {
            props: ['cfg','name'],
            data: function() { return {
                ctx: null,
                chart: null,
                local: Vue.markRaw(this.cfg),   // workaround for chart stack problem
            }},
            mounted() {
                this.ctx = this.$refs[this.name];
                this.chart = Vue.markRaw(new Chart(this.ctx,this.local));
            },
            methods: {
                close() { this.$emit('close')},
                onData(newData) {
                    if (newData instanceof Array) {
                        this.chart.data.labels = Vue.markRaw(newData.map(d=>d.x));
                        this.chart.data.datasets.forEach((ds,n)=>ds.data=Vue.markRaw(newData.map(d=>d.y[n])));
                    } else {
                        let max = this.local.options.samples;
                        let min = this.chart.data.labels.length===max ? 1 : this.chart.data.labels.length < max ? 0 : (max-this.chart.data.labels.length+1);
                        max = min < 0 ? undefined : max;
                        this.chart.data.labels = Vue.markRaw(this.chart.data.labels.slice(min,max).concat(newData.x));
                        this.chart.data.datasets.forEach((ds,n)=>{ds.data=Vue.markRaw(ds.data.slice(min,max).concat(newData.y[n]))});
                    };
                    this.chart.update();
                }
            },
            template: `
            <div :class="name">
                <canvas :ref="name" :class="name"></canvas>
                <img :class="'gh-icon '+name" src="cdn/icons/close.png" @click="close">
            </div>`
        }
    },

    directives: {
  
    },

    plugins: {

        /**
         * @function websocketFactory implements a wrapper for defining websocket connections in Vue apps
         * @param {object} options - Configuration parameters
         * @return {object} - Object wrapping the created websocket
         */
        websocketFactory: {
            install: (app, options) => {
                // logging routine...
                function scribble(prompt) { console.log(prompt); };

                // function attached to app...
                function websocketFactory (cfg={}) {
                    return {
                        listeners: {},
                        on(event, cb) { this.listeners[event] = this.listeners[event] || []; this.listeners[event].push(cb); },
                        emit(event, ...args) { if (this.listeners[event]) { this.listeners[event].forEach(cb => { cb(...args); }); } },
                        mode: cfg.mode==='JSON' ? 'JSON' : 'text',
                        prep: cfg.prep,
                        reconnect: cfg.reconnect!==false,
                        ref: '',
                        tag: cfg.tag || 'Generic',
                        url: cfg.url,
                        verbose: cfg.verbose,
                        ws: null,
                        connect: function connect() {
                            if (this.ws) this.ws = null;          // destroy any previous websocket
                            try {
                                this.ws = new WebSocket(this.url);    // create a new websocket
                                if (this.verbose) console.log(`${this.tag} websocket created...`);
                                this.ws.addEventListener('error',(e)=>this.emit('error',e));
                                this.ws.addEventListener('message',(msg)=>{
                                    let text = msg.data.replaceAll(/\r?\n|\r/g,'');
                                    if (this.verbose) console.log(`<[${this.tag}] ${text}`);
                                    let data = this.mode==='JSON' ? JSON.parse(text) : text;
                                    if (this.prep) data = this.prep(data);
                                    if (msg.topic==='-' && msg.ref) this.ref = msg.ref;
                                    this.emit('message',data);
                                });
                            } catch(e) { this.emit('error',e) };
                            this.ws.addEventListener('open',()=>{ 
                                console.log(`${this.tag} websocket connected to ${this.url}`);
                                this.emit('connection',true);
                            });
                            this.ws.addEventListener('close',(stop=false)=>{
                                console.log(`${this.tag} websocket disconnected`);
                                this.emit('connection',false,this.reconnect && !stop);
                                if (this.reconnect && !stop) setTimeout(()=>this.connect(),1000);
                        });
                        },
                        disconnect: function (stop=true) {
                            if (this.verbose) console.log(`Destroying ${this.tag} websocket!`);
                            this.ws.close(stop);
                        },
                            send: function (data) {
                            if (this.prep) data = this.prep(data);
                            let text = this.mode==='JSON' ? JSON.stringify(data) : data + '\r\n';
                            if (this.verbose) console.log(`>[${this.tag}]: ${text}`);
                            this.ws.send(text);
                        }
                    };
                };

                app.config.globalProperties.websocketFactory = websocketFactory;  // attach to app (i.e. this)

            }
        }
    }

};

// for dynamic loading...
document.currentScript.dispatchEvent(new Event('LibReady'));
