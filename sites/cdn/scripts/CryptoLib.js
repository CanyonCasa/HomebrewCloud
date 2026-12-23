/*************************************************************
// Convenience functions for Client Side and NodeJS crypto...
*************************************************************/

const xcrypto = {

    // definitions for converting a Uint8Array to true base64 encoded strings and vice versa
    base64: {
        // data for encoding
        lookup: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split(''),
        // data for decoding
        xref: [,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,62,,62,,63,52,53,54,55,56,57,58,59,60,61,
                ,,,,,,,0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,,,,,63,,
                26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51],
        /**
         * @function toByteArray converts a base64 encoded string to a byte array (i.e. Uint8Array) 
         * @param {string} b64 - a base64 encoded string
         * @return {Uint8Array} - byte array equivalent of input
         */   
        toByteArray: function toByteArray (b64) {   // converts base64 encoded string to Uint8Array
            let xref = xcrypto.base64.xref; // local reference shorthand
            // converts 4 character base64 string into 3 bytes
            function base64Block2Bytes(blk) {
                let num = (xref[blk.charCodeAt(0)] << 18) | (xref[blk.charCodeAt(1)] << 12) | (xref[blk.charCodeAt(2)] << 6) | xref[blk.charCodeAt(3)];
                return [(num >> 16) & 0xFF, (num >> 8) & 0xFF,  num & 0xFF];
            };

            let validLength = b64.endsWith('=') ? b64.indexOf('=') : b64.length;
            let placeHolders = b64.length - validLength;
            let decoded = new Array();
            let blknumberOfBlocks = Math.floor(validLength/4);

            for (let n=0; n < blknumberOfBlocks; n++) {
                let i = n * 4;
                decoded.push(...base64Block2Bytes(b64.slice(i,i+4)))
            };

            let offset = blknumberOfBlocks * 4;
            if (placeHolders === 2) {
                decoded.push(((xref[b64.charCodeAt(offset)] << 2) | (xref[b64.charCodeAt(offset + 1)] >> 4)) & 0xFF);
            };
            
            if (placeHolders === 1) {
                let num = (xref[b64.charCodeAt(offset)] << 10) | (xref[b64.charCodeAt(offset + 1)] << 4) | (xref[b64.charCodeAt(offset + 2)] >> 2);
                decoded.push((num >> 8) & 0xFF);
                decoded.push(num & 0xFF);
            };

            return new Uint8Array(decoded);
        },
        /**
         * @function toByteArray converts a byte array (i.e. Uint8Array) to a base64 encoded string 
         * @param {Uint8Array} uint8 - byte array, which may include values 0-255
         * @param {boolean} url - if true output base64url
         * @return {string} - a base64 encoded string equivalent of input
         */   
        fromByteArray: function fromByteArray (uint8,url=false) { // converts a Uint8Array into padded base64 string
            let lookup = xcrypto.base64.lookup; // local reference shorthand
            // converts 3 bytes into 4 character base64 encoded string
            function tripletToBase64 (num) {
                return lookup[num >> 18 & 0x3F] +
                lookup[num >> 12 & 0x3F] +
                lookup[num >> 6 & 0x3F] +
                lookup[num & 0x3F]
            }
            
            let extraBytes = uint8.length % 3;
            let numberOfChunks = Math.floor(uint8.length/3);
            let encoded = [];
            for(let n=0; n < numberOfChunks; n++) {
                let i = n*3;
                encoded.push(tripletToBase64((uint8[i]<<16) + (uint8[i+1]<<8) + uint8[i+2]));
            };

            // pad missing bytes with zeros and include '=' padding
            if (extraBytes === 1) {
                let tmp = uint8[uint8.length-1];
                encoded.push(lookup[tmp >> 2] + lookup[(tmp << 4) & 0x3F] + '==');
            } else if (extraBytes === 2) {
                tmp = (uint8[uint8.length-2] << 8) + uint8[uint8.length-1];
                encoded.push(lookup[tmp >> 10] +lookup[(tmp >> 4) & 0x3F] + lookup[(tmp << 2) & 0x3F] + '=')
            }

            let b64 = encoded.join('');
            return url ? b64.replaceAll('+','-').replaceAll('/','_') : b64;
        }
    },

    /**
     * @function uuid4 - generates a unique string of UUID4 format
     * @return {string} - uuid4 string
     */   
    uuid4: () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, 
        (c) =>{let r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8); return v.toString(16); }),

    /**
     * @function rndmVal generates a random Uint8Array and base64 encoded string of number of bytes
     * @param {integer} num - number of random bytes to generate, default 16
     * @return {object} - object containing Base64 encoded string (base64) and raw bytes (bytes)
     */   
    rndmVal: function rndmVal(num=16) {
        let rnd = globalThis.crypto.getRandomValues(new Uint8Array(num));
        return { base64: xcrypto.base64.fromByteArray(rnd), base64url: xcrypto.base64.fromByteArray(rnd,true), bytes: rnd };
    },
    
    /**
     * @function sha256 (async) generates a SHA-256 digest from an input string (for key generation)
     * @param {string} str - UTF8 (ASCII) string
     * @return {ArrayBuffer} - SHA-256 hash
     */   
    sha256: async function sha256(str) {
        let encoder = new TextEncoder(); // utf-8
        let buf = encoder.encode(str);
        return await globalThis.crypto.subtle.digest('sha-256',buf);
    },
    
    /**
     * @function digest2Key (async) converts a AES-256 digest into crypto.subtle key format
     * @param {Uint8Array} digest - digest (as output from sha256)
     * @return {object} - subtle crypto AES-CBC-256 key
     */   
    digest2Key: async function digest2Key(digest) {
        return await globalThis.crypto.subtle.importKey("raw", digest, "AES-CBC", true, ["encrypt","decrypt"]);
    },

    /**
     * @function encryptObj (async) performs AES256 encryption of a JS object
     * @param {AES-CBC-256-key} key - key (as output from digest2Key)
     * @param {object} obj - JS object to be encrypted; must be JSON compatible, i.e. non-recursive
     * @return {string} - generated cipher text in form base64(iv):base64(cipherText)
     */   
    encryptObj: async function encryptObj(key,obj) {
        let json = JSON.stringify(obj);
        let clearBuffer = new Uint8Array(json.split('').map(x=>x.charCodeAt(0)));
        let iv = globalThis.crypto.getRandomValues(new Uint8Array(16));
        let cipherBuffer = await globalThis.crypto.subtle.encrypt({ name: "AES-CBC", iv: iv }, key, clearBuffer);
        // cipherData = base64 encoded iv concat with base64 encoded cipherBuffer
        let cipherData = xcrypto.base64.fromByteArray(iv,true) +':'+ xcrypto.base64.fromByteArray(new Uint8Array(cipherBuffer),true);
        // verify...
        try { if (JSON.stringify(await xcrypto.decrypt2Obj(key, cipherData, null)) !== json) return null; } catch(e) { return null };
        return cipherData;
    },
    
    /**
     * @function decrypt2Obj (async) performs AES256 decryption of a cipher text to JS object
     * @param {AES-CBC-256-key} key - key (as output from digest2Key)
     * @param {string} cipherData - cipter text in the form output from encryptObj
     * @return {object} - JS object recovered from decryption
     */   
    decrypt2Obj: async function decrypt2Obj(key, cipherData, dfltObj={}) {
        // The iv value is the same as that used for encryption; extract from data
        let [ivB64, cipherB64] = cipherData.split(':');
        let iv = xcrypto.base64.toByteArray(ivB64);
        let cipherBuffer = xcrypto.base64.toByteArray(cipherB64);
         let obj = dfltObj;
        try {
            let clearBuffer = new Uint8Array(await globalThis.crypto.subtle.decrypt({ name: "AES-CBC", iv }, key, cipherBuffer));
            let clearText = Array.from(clearBuffer).map(b=>String.fromCharCode(b)).join('');
            obj = JSON.parse(clearText); 
        } catch (e) {};
        return obj;
        }

};

if (typeof window) { // Client side
    globalThis.xcrypto = xcrypto;
} else if (typeof module !== 'undefined' && module.exports)  { // CommonJS for node
    module.exports = xcrypto;
};
