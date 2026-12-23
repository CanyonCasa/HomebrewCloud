/*! markdown-it-span 1.0.0 https://github.com//pnewell/markdown-it-span @license MIT */(function(f){if(typeof exports==="object"&&typeof module!=="undefined"){module.exports=f()}else if(typeof define==="function"&&define.amd){define([],f)}else{var g;if(typeof window!=="undefined"){g=window}else if(typeof global!=="undefined"){g=global}else if(typeof self!=="undefined"){g=self}else{g=this}g.markdownitSpan = f()}})(function(){var define,module,exports;return (function(){function r(e,n,t){function o(i,f){if(!n[i]){if(!e[i]){var c="function"==typeof require&&require;if(!f&&c)return c(i,!0);if(u)return u(i,!0);var a=new Error("Cannot find module '"+i+"'");throw a.code="MODULE_NOT_FOUND",a}var p=n[i]={exports:{}};e[i][0].call(p.exports,function(r){var n=e[i][1][r];return o(n||r)},p,p.exports,r,e,n,t)}return n[i].exports}for(var u="function"==typeof require&&require,i=0;i<t.length;i++)o(t[i]);return o}return r})()({1:[function(require,module,exports){
// 20191126 dvc: fixed tokenizer to properly detect '::' and ignore single ':' characters, simplified post=processing

'use strict';

module.exports = function ins_plugin(md) {
  // Insert each marker as a separate text token, and add it to delimiter list
  
  let dChC = 0x3A;
  let dCh = String.fromCharCode(dChC);
  let dToken = dCh + dCh;
  
  function tokenize(state, silent) {
    if (silent) return false;
    if (state.src.charCodeAt(state.pos) !== dChC) return false;

    let scanned = state.scanDelims(state.pos, true);
    if (scanned.length < 2) { return false; }
    
    let i = 0;
    while (scanned.length > 1) {
      let token = state.push('text', '', 0);
      token.content = dToken;
      state.delimiters.push({
        marker: dChC,
        jump:   i,
        token:  state.tokens.length - 1,
        level:  state.level,
        end:    -1,
        open:   scanned.can_open,
        close:  scanned.can_close
      });
      scanned.length -= 2;
      i += 1;
      state.pos += 2;
    };
    
    return true;
  }

  // Walk through delimiter list and replace text tokens with tags

  function postProcess(state) {
    var i, j,
        startDelim,
        endDelim,
        token,
        loneMarkers = [],
        delimiters = state.delimiters,
        max = state.delimiters.length;

    for (i = 0; i < max; i++) {
      startDelim = delimiters[i];
      if (startDelim.marker !== dChC) continue;
      if (startDelim.end === -1) continue;

      endDelim = delimiters[startDelim.end];

      token         = state.tokens[startDelim.token];
      token.type    = 'span_open';
      token.tag     = 'span';
      token.nesting = 1;
      token.markup  = dToken;
      token.content = '';

      token         = state.tokens[endDelim.token];
      token.type    = 'span_close';
      token.tag     = 'span';
      token.nesting = -1;
      token.markup  = dToken;
      token.content = '';

    };
  };

  md.inline.ruler.before('emphasis', 'span', tokenize);
  md.inline.ruler2.before('emphasis', 'span', postProcess);
};

},{}]},{},[1])(1)
});
