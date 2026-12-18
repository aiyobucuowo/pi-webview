#!/usr/bin/env node
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/constants.js"(exports2, module2) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module2.exports = {
      BINARY_TYPES,
      CLOSE_TIMEOUT: 3e4,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: Symbol("kIsForOnEventAttribute"),
      kListener: Symbol("kListener"),
      kStatusCode: Symbol("status-code"),
      kWebSocket: Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/buffer-util.js"(exports2, module2) {
    "use strict";
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (data instanceof ArrayBuffer) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module2.exports = {
      concat,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = require("bufferutil");
        module2.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module2.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/limiter.js"(exports2, module2) {
    "use strict";
    var kDone = Symbol("kDone");
    var kRun = Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module2.exports = Limiter;
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/permessage-deflate.js"(exports2, module2) {
    "use strict";
    var zlib = require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = Symbol("permessage-deflate");
    var kTotalLength = Symbol("total-length");
    var kCallback = Symbol("callback");
    var kBuffers = Symbol("buffers");
    var kError = Symbol("error");
    var zlibLimiter;
    var PerMessageDeflate2 = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {Boolean} [options.isServer=false] Create the instance in either
       *     server or client mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       */
      constructor(options) {
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._maxPayload = this._options.maxPayload | 0;
        this._isServer = !!this._options.isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && (typeof params.client_max_window_bits === "number" ? opts.clientMaxWindowBits > params.client_max_window_bits : !params.client_max_window_bits)) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        const params = response[0];
        if (this._options.clientNoContextTakeover === false && params.client_no_context_takeover) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key) => {
            let value = params[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                const num2 = +value;
                if (!Number.isInteger(num2) || num2 < 8 || num2 > 15) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = num2;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              const num2 = +value;
              if (!Number.isInteger(num2) || num2 < 8 || num2 > 15) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = num2;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          const err = this._inflate[kError];
          if (err) {
            this._inflate.close();
            this._inflate = null;
            callback(err);
            return;
          }
          const data2 = bufferUtil.concat(
            this._inflate[kBuffers],
            this._inflate[kTotalLength]
          );
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module2.exports = PerMessageDeflate2;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this[kError] = new RangeError("Max payload size exceeded");
      this[kError].code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      this[kError][kStatusCode] = 1009;
      this.removeListener("data", inflateOnData);
      this.reset();
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      if (this[kError]) {
        this[kCallback](this[kError]);
        return;
      }
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/validation.js"(exports2, module2) {
    "use strict";
    var { isUtf8 } = require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module2.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module2.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = require("utf-8-validate");
        module2.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/receiver.js"(exports2, module2) {
    "use strict";
    var { Writable } = require("stream");
    var PerMessageDeflate2 = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxBufferedChunks = options.maxBufferedChunks | 0;
        this._maxFragments = options.maxFragments | 0;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._numFragments = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._opcode === 8 && this._state == GET_INFO) return cb();
        if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
          cb(
            this.createError(
              RangeError,
              "Too many buffered chunks",
              false,
              1008,
              "WS_ERR_TOO_MANY_BUFFERED_PARTS"
            )
          );
          return;
        }
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        if (n === this._buffers[0].length) return this._buffers.shift();
        if (n < this._buffers[0].length) {
          const buf = this._buffers[0];
          this._buffers[0] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + n,
            buf.length - n
          );
          return new FastBuffer(buf.buffer, buf.byteOffset, n);
        }
        const dst = Buffer.allocUnsafe(n);
        do {
          const buf = this._buffers[0];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(this._buffers.shift(), offset);
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[0] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this._loop = false;
              return;
          }
        } while (this._loop);
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        const buf = this.consume(2);
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate2.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num2 = buf.readUInt32BE(0);
        if (num2 > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num2 * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
          const error = this.createError(
            RangeError,
            "Too many message fragments",
            false,
            1008,
            "WS_ERR_TOO_MANY_BUFFERED_PARTS"
          );
          cb(error);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._numFragments = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module2.exports = Receiver2;
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/sender.js"(exports2, module2) {
    "use strict";
    var { Duplex } = require("stream");
    var { randomFillSync } = require("crypto");
    var {
      types: { isUint8Array }
    } = require("util");
    var PerMessageDeflate2 = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) return [target, data];
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else if (isUint8Array(data)) {
            buf.set(data, 2);
          } else {
            throw new TypeError("Second argument must be a string or a Uint8Array");
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module2.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/event-target.js"(exports2, module2) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = Symbol("kCode");
    var kData = Symbol("kData");
    var kError = Symbol("kError");
    var kMessage = Symbol("kMessage");
    var kReason = Symbol("kReason");
    var kTarget = Symbol("kTarget");
    var kType = Symbol("kType");
    var kWasClean = Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module2.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/extension.js"(exports2, module2) {
    "use strict";
    var { tokenChars } = require_validation();
    function push(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start, end);
            if (code === 44) {
              push(offers, name, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push(params, header.slice(start, end), true);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push(params, paramName, value);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start, end);
      if (extensionName === void 0) {
        push(offers, token, params);
      } else {
        if (paramName === void 0) {
          push(params, token, true);
        } else if (mustUnescape) {
          push(params, paramName, token.replace(/\\/g, ""));
        } else {
          push(params, paramName, token);
        }
        push(offers, extensionName, params);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension2) => {
        let configurations = extensions[extension2];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension2].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module2.exports = { format, parse };
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/websocket.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events");
    var https = require("https");
    var http = require("http");
    var net = require("net");
    var tls = require("tls");
    var { randomBytes: randomBytes4, createHash } = require("crypto");
    var { Duplex, Readable } = require("stream");
    var { URL: URL2 } = require("url");
    var PerMessageDeflate2 = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      CLOSE_TIMEOUT,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var kAborted = Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            protocols = [];
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              protocols = [];
            } else {
              protocols = [protocols];
            }
          }
          initAsClient(this, address, protocols, options);
        } else {
          this._autoPong = options.autoPong;
          this._closeTimeout = options.closeTimeout;
          this._isServer = true;
        }
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxBufferedChunks: options.maxBufferedChunks,
          maxFragments: options.maxFragments,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate2.extensionName]) {
          this._extensions[PerMessageDeflate2.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._readyState = _WebSocket.CLOSING;
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate2.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module2.exports = WebSocket2;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        closeTimeout: CLOSE_TIMEOUT,
        protocolVersion: protocolVersions[1],
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      websocket._autoPong = opts.autoPong;
      websocket._closeTimeout = opts.closeTimeout;
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL2) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL2(address);
        } catch {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:") {
        parsedUrl.protocol = "ws:";
      } else if (parsedUrl.protocol === "https:") {
        parsedUrl.protocol = "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes4(16).toString("base64");
      const request = isSecure ? https.request : http.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate2({
          ...opts.perMessageDeflate,
          isServer: false,
          maxPayload: opts.maxPayload
        });
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate2.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        opts.auth = `${parsedUrl.username}:${parsedUrl.password}`;
      }
      if (isIpcUrl) {
        const parts = opts.path.split(":");
        opts.socketPath = parts[0];
        opts.path = parts[1];
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        req = websocket._req = request(opts);
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("response", (res) => {
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate2.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate2.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxBufferedChunks: opts.maxBufferedChunks,
          maxFragments: opts.maxFragments,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeMessage = reason;
      websocket._closeCode = code;
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong) websocket.pong(data, !this._isServer, NOOP);
      websocket.emit("ping", data);
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        websocket._closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
        const chunk = this.read(this._readableState.length);
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/stream.js"(exports2, module2) {
    "use strict";
    var WebSocket2 = require_websocket();
    var { Duplex } = require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open2() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open2() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module2.exports = createWebSocketStream2;
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/subprotocol.js"(exports2, module2) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module2.exports = { parse };
  }
});

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "node_modules/.pnpm/ws@8.21.3/node_modules/ws/lib/websocket-server.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events");
    var http = require("http");
    var { Duplex } = require("stream");
    var { createHash } = require("crypto");
    var extension2 = require_extension();
    var PerMessageDeflate2 = require_permessage_deflate();
    var subprotocol2 = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Number} [options.closeTimeout=30000] Duration in milliseconds to
       *     wait for the closing handshake to finish after `websocket.close()` is
       *     called
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxBufferedChunks=262144] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=16384] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxBufferedChunks: 256 * 1024,
          maxFragments: 16 * 1024,
          maxPayload: 100 * 1024 * 1024,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          closeTimeout: CLOSE_TIMEOUT,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http.createServer((req, res) => {
            const body = http.STATUS_CODES[426];
            res.writeHead(426, {
              "Content-Length": body.length,
              "Content-Type": "text/plain"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = +req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message);
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== 13 && version !== 8) {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol2.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate2({
            ...this.options.perMessageDeflate,
            isServer: true,
            maxPayload: this.options.maxPayload
          });
          try {
            const offers = extension2.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate2.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate2.extensionName]);
              extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === 8 ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate2.extensionName]) {
          const params = extensions[PerMessageDeflate2.extensionName].params;
          const value = extension2.format({
            [PerMessageDeflate2.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxBufferedChunks: this.options.maxBufferedChunks,
          maxFragments: this.options.maxFragments,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module2.exports = WebSocketServer2;
    function addListeners(server, map) {
      for (const event of Object.keys(map)) server.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message, headers);
      }
    }
  }
});

// src/bridge/search.ts
var import_node_fs4 = require("node:fs");
var import_node_path4 = require("node:path");

// src/bridge/sessions.ts
var import_node_buffer = require("node:buffer");
var import_node_os2 = require("node:os");
var import_node_path3 = require("node:path");
var import_node_fs3 = require("node:fs");
var import_node_crypto = require("node:crypto");

// src/ide/agent-stop.ts
var AGENT_STOP_ENTRY_TYPE = "pi-webview-agent-stop";
var AGENT_STOP_ENTRY_DATA = { version: 1 };
function record(value) {
  return value !== null && typeof value === "object" ? value : void 0;
}
function isAgentStopEntry(value) {
  const entry = record(value);
  return entry?.type === "custom" && entry.customType === AGENT_STOP_ENTRY_TYPE && record(entry.data)?.version === AGENT_STOP_ENTRY_DATA.version;
}
function messageIdentity(value) {
  const message = record(value);
  if (!message) return void 0;
  return {
    role: message.role,
    timestamp: message.timestamp,
    toolCallId: message.toolCallId,
    customType: message.customType
  };
}
function compactHistoryEntry(value) {
  const entry = record(value);
  if (!entry) return null;
  return {
    id: entry.id,
    parentId: entry.parentId,
    type: entry.type,
    timestamp: entry.timestamp,
    ...entry.type === "message" ? { message: messageIdentity(entry.message) } : {},
    ...entry.type === "custom" || entry.type === "custom_message" ? { customType: entry.customType } : {},
    ...isAgentStopEntry(entry) ? { data: AGENT_STOP_ENTRY_DATA } : {},
    ...entry.type === "compaction" ? {
      firstKeptEntryId: entry.firstKeptEntryId,
      systemMessage: messageIdentity(entry.systemMessage)
    } : {}
  };
}
function compactHistoryResponse(event) {
  if (event.type !== "response" || event.command !== "get_entries") return event;
  const data = record(event.data);
  if (event.success !== true || !Array.isArray(data?.entries)) return event;
  return {
    ...event,
    data: {
      ...data,
      entries: data.entries.map(compactHistoryEntry)
    }
  };
}

// src/ide/paths.ts
function isWindowsPath(path) {
  return /^[a-zA-Z]:[/\\]/.test(path) || path.includes("\\");
}
function normalizePathForMatch(path) {
  return path.replace(/\//g, "\\").replace(/[\\]+$/, "").toLowerCase();
}
function samePath(left, right) {
  if (!left) return false;
  if (left === right) return true;
  if (isWindowsPath(left) && isWindowsPath(right)) {
    return normalizePathForMatch(left) === normalizePathForMatch(right);
  }
  return false;
}

// src/bridge/jsonl.ts
function createJsonlParser(onLine) {
  const decoder = new TextDecoder("utf-8");
  let fragments = [];
  function emit() {
    let line = fragments.join("");
    fragments = [];
    if (line.endsWith("\r")) line = line.slice(0, -1);
    onLine(line);
  }
  return {
    push(chunk) {
      const text = typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
      let start = 0;
      let end;
      while ((end = text.indexOf("\n", start)) !== -1) {
        fragments.push(text.slice(start, end));
        emit();
        start = end + 1;
      }
      if (start < text.length) fragments.push(text.slice(start));
    },
    flush() {
      const tail = decoder.decode();
      if (tail) fragments.push(tail);
      if (fragments.length > 0) emit();
    }
  };
}
function writeJsonl(stream, obj) {
  return stream.write(JSON.stringify(obj) + "\n");
}

// src/bridge/history.ts
var import_node_fs2 = require("node:fs");
var import_node_path2 = require("node:path");
var import_node_os = require("node:os");
var import_node_url = require("node:url");

// src/bridge/spawn.ts
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");
var import_node_child_process = require("node:child_process");
var import_node_util = require("node:util");
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
function piBinName(platform = process.platform) {
  return platform === "win32" ? "pi.cmd" : "pi";
}
function findOnPath(bin, platform = process.platform) {
  const pathEnv = process.env.PATH ?? "";
  const sep4 = platform === "win32" ? ";" : ":";
  const exts = platform === "win32" ? [".cmd", ".exe", ".bat", ""] : [""];
  const pathApi = platform === "win32" ? import_node_path.win32 : import_node_path.posix;
  for (const dir of pathEnv.split(sep4)) {
    if (!dir) continue;
    for (const ext of exts) {
      const candidate = pathApi.join(dir, bin + ext);
      try {
        (0, import_node_fs.accessSync)(candidate, import_node_fs.constants.X_OK);
        return candidate;
      } catch {
      }
    }
  }
  return null;
}
function resolveDirectNode(piPath, platform = process.platform) {
  if (platform !== "win32" || !piPath) return null;
  const exe = process.execPath.toLowerCase();
  const isNode = /node(\.exe)?$/.test(exe) && !/(electron|code|code-insiders)(\.exe)?$/.test(exe);
  const node = isNode ? process.execPath : findOnPath("node.exe", platform) ?? fallbackNodePath();
  if (!node) return null;
  const launcher = parseShimScript(piPath);
  if (!launcher) return null;
  const managed = resolveManagedPiLauncher(launcher);
  return managed ? {
    node,
    script: managed.script,
    env: { PI_MANAGED_INSTALL_ROOT: managed.installRoot }
  } : { node, script: launcher };
}
function resolveManagedPiLauncher(launcher) {
  if ((0, import_node_path.basename)(launcher).toLowerCase() !== "pi-launcher.js") return null;
  try {
    const agentDir2 = (0, import_node_path.dirname)((0, import_node_path.dirname)(launcher));
    const installRoot = (0, import_node_path.join)(agentDir2, "install");
    const version = (0, import_node_fs.readFileSync)((0, import_node_path.join)(installRoot, "current-version"), "utf8").trim();
    if (!version || version === "." || version === ".." || !/^[0-9A-Za-z._+-]+$/.test(version)) {
      return null;
    }
    const packageDir = (0, import_node_path.join)(
      installRoot,
      "releases",
      version,
      "node_modules",
      "@earendil-works",
      "pi-coding-agent"
    );
    const packageJson = JSON.parse(
      (0, import_node_fs.readFileSync)((0, import_node_path.join)(packageDir, "package.json"), "utf8")
    );
    const binPath = typeof packageJson.bin === "string" ? packageJson.bin : packageJson.bin?.pi;
    if (!binPath) return null;
    const script = (0, import_node_path.resolve)(packageDir, binPath);
    const localPath = (0, import_node_path.relative)(packageDir, script);
    if (localPath.startsWith("..") || (0, import_node_path.isAbsolute)(localPath) || !(0, import_node_fs.statSync)(script).isFile()) {
      return null;
    }
    return { script, installRoot };
  } catch {
    return null;
  }
}
function fallbackNodePath() {
  const pf = process.env.ProgramFiles;
  const pfX86 = process.env["ProgramFiles(x86)"];
  const candidates = [
    pf ? (0, import_node_path.join)(pf, "nodejs", "node.exe") : null,
    pfX86 ? (0, import_node_path.join)(pfX86, "nodejs", "node.exe") : null
  ].filter((p) => p !== null);
  for (const p of candidates) {
    try {
      (0, import_node_fs.accessSync)(p, import_node_fs.constants.X_OK);
      return p;
    } catch {
    }
  }
  return null;
}
function parseShimScript(shim) {
  let text;
  try {
    text = (0, import_node_fs.readFileSync)(shim, "utf8");
  } catch {
    return null;
  }
  const localLauncher = text.match(/\bnode(?:\.exe)?\s+"%~dp0([^"\r\n]+\.js)"/i)?.[1];
  if (localLauncher && !localLauncher.includes("..") && !localLauncher.startsWith("\\") && !localLauncher.startsWith("/") && !localLauncher.includes(":")) {
    const script2 = (0, import_node_path.join)((0, import_node_path.dirname)(shim), ...localLauncher.split(/[\\/]+/));
    try {
      (0, import_node_fs.accessSync)(script2, import_node_fs.constants.X_OK);
      return script2;
    } catch {
      return null;
    }
  }
  const marker = "node_modules\\";
  const i = text.indexOf(marker);
  if (i < 0) return null;
  let end = i + marker.length;
  while (end < text.length && !/["'%\s]/.test(text[end] ?? "")) end++;
  const rel = text.slice(i + marker.length, end).replace(/\//g, "\\");
  if (!rel.toLowerCase().endsWith(".js") || rel.includes("..")) return null;
  const script = (0, import_node_path.join)((0, import_node_path.dirname)(shim), "node_modules", rel);
  try {
    (0, import_node_fs.accessSync)(script, import_node_fs.constants.X_OK);
    return script;
  } catch {
    return null;
  }
}
function resolvePi(platform = process.platform, override) {
  const requested = (override ?? "").trim();
  if (requested) {
    if (requested.includes("/") || requested.includes("\\")) {
      try {
        (0, import_node_fs.accessSync)(requested, import_node_fs.constants.X_OK);
        return { command: requested, found: true, path: requested };
      } catch {
        return { command: requested, found: false, path: null };
      }
    }
    const onPath = findOnPath(requested, platform);
    return { command: requested, found: onPath !== null, path: onPath };
  }
  const bin = piBinName(platform);
  const path = findOnPath(bin, platform);
  return { command: bin, found: path !== null, path };
}

// src/bridge/history.ts
var PI_PACKAGE = "@earendil-works/pi-coding-agent";
function packageRootAt(dir) {
  try {
    const pkg = (0, import_node_path2.join)(dir, "package.json");
    if (!(0, import_node_fs2.existsSync)(pkg)) return null;
    const parsed = JSON.parse((0, import_node_fs2.readFileSync)(pkg, "utf8"));
    return parsed.name === PI_PACKAGE ? dir : null;
  } catch {
    return null;
  }
}
function packageRootFromBin(binPath) {
  try {
    const real = (0, import_node_fs2.realpathSync)(binPath);
    let dir = (0, import_node_path2.dirname)(real);
    for (let i = 0; i < 8; i++) {
      const root = packageRootAt(dir);
      if (root) return root;
      const parent = (0, import_node_path2.dirname)(dir);
      if (parent === dir) break;
      dir = parent;
    }
  } catch {
  }
  try {
    const shim = (0, import_node_fs2.readFileSync)(binPath, "utf8");
    const match = shim.match(/["']([^"']*node_modules[\\/]@earendil-works[\\/]pi-coding-agent[\\/][^"']+)["']/);
    if (match?.[1]) {
      let dir = (0, import_node_path2.dirname)(match[1]);
      for (let i = 0; i < 6; i++) {
        const root = packageRootAt(dir);
        if (root) return root;
        const parent = (0, import_node_path2.dirname)(dir);
        if (parent === dir) break;
        dir = parent;
      }
    }
  } catch {
  }
  return null;
}
function findPiPackageRoot() {
  const piPath = resolvePi().path;
  if (piPath) {
    const fromBin = packageRootFromBin(piPath);
    if (fromBin) return fromBin;
  }
  for (const dir of (process.env.PATH ?? "").split(import_node_path2.delimiter)) {
    if (!dir) continue;
    for (const name of process.platform === "win32" ? ["pi.cmd", "pi.exe", "pi"] : ["pi"]) {
      const candidate = (0, import_node_path2.join)(dir, name);
      if (!(0, import_node_fs2.existsSync)(candidate)) continue;
      const root = packageRootFromBin(candidate);
      if (root) return root;
    }
  }
  const home = (0, import_node_os.homedir)();
  const candidates = [
    (0, import_node_path2.join)(home, ".npm-global", "lib", "node_modules", "@earendil-works", "pi-coding-agent"),
    (0, import_node_path2.join)(home, ".local", "lib", "node_modules", "@earendil-works", "pi-coding-agent"),
    (0, import_node_path2.join)(home, "node_modules", "@earendil-works", "pi-coding-agent"),
    "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent",
    "/usr/lib/node_modules/@earendil-works/pi-coding-agent"
  ];
  for (const candidate of candidates) {
    const root = packageRootAt(candidate);
    if (root) return root;
  }
  return null;
}
var sdkPromise = null;
async function loadPiSdk() {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const root = findPiPackageRoot();
      if (!root) return null;
      try {
        const mod = await import((0, import_node_url.pathToFileURL)((0, import_node_path2.join)(root, "dist", "index.js")).href);
        if (typeof mod.SessionManager?.open === "function") return mod;
      } catch {
      }
      return null;
    })();
  }
  return sdkPromise;
}
var historyCache = /* @__PURE__ */ new Map();
var HISTORY_CACHE_LIMIT = 6;
function fileSignature(path) {
  try {
    const st = (0, import_node_fs2.statSync)(path);
    if (!st.isFile()) return null;
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return null;
  }
}
async function loadHistory(path) {
  const signature = fileSignature(path);
  if (!signature) return null;
  const cached = historyCache.get(path);
  if (cached && cached.signature === signature) {
    historyCache.delete(path);
    historyCache.set(path, cached);
    return cached;
  }
  const sdk = await loadPiSdk();
  if (!sdk) return null;
  try {
    const manager = sdk.SessionManager.open(path);
    const context = manager.buildSessionContext();
    const messages = Array.isArray(context.messages) ? context.messages : [];
    const entries = manager.getEntries().map((entry2) => compactHistoryEntry(entry2));
    let entryIds = [];
    try {
      const projection = manager.buildSessionProjection?.();
      if (Array.isArray(projection?.entries)) {
        for (const projected of projection.entries) {
          const id = typeof projected?.sourceEntry?.id === "string" ? projected.sourceEntry.id : void 0;
          const count = Array.isArray(projected?.messages) ? projected.messages.length : 0;
          for (let index = 0; index < count; index += 1) entryIds.push(id);
        }
      }
    } catch {
      entryIds = [];
    }
    if (entryIds.length !== messages.length) entryIds = [];
    const entry = {
      signature,
      messages,
      entries,
      leafId: manager.getLeafId(),
      entryIds
    };
    historyCache.delete(path);
    historyCache.set(path, entry);
    while (historyCache.size > HISTORY_CACHE_LIMIT) {
      const oldest = historyCache.keys().next().value;
      if (oldest === void 0) break;
      historyCache.delete(oldest);
    }
    return entry;
  } catch {
    return null;
  }
}
function userMessageText(message) {
  const content = message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((block) => {
      const value = block;
      return typeof value.text === "string" && value.type === "text" ? value.text : "";
    }).filter(Boolean).join(" ");
  }
  return "";
}
async function readSessionUserMessages(path) {
  if (!path || !path.endsWith(".jsonl")) return null;
  const history = await loadHistory(path);
  if (!history) return null;
  const items = [];
  history.messages.forEach((message, index) => {
    if (message?.role !== "user") return;
    const text = userMessageText(message).replace(/\s+/g, " ").trim().slice(0, 300);
    const entryId = history.entryIds[index];
    items.push({ index, text, ...entryId ? { entryId } : {} });
  });
  return {
    signature: history.signature,
    total: history.messages.length,
    items
  };
}
async function findSessionEntryIndex(path, entryId) {
  if (!path || !path.endsWith(".jsonl") || !entryId) return null;
  const history = await loadHistory(path);
  if (!history) return null;
  const index = history.entryIds.indexOf(entryId);
  if (index < 0) return null;
  return { index, total: history.messages.length, signature: history.signature };
}
async function readSessionHistoryWindow(path, opts = {}) {
  if (!path || !path.endsWith(".jsonl")) return null;
  const history = await loadHistory(path);
  if (!history) return null;
  const total = history.messages.length;
  const limit = Math.min(1e3, Math.max(1, Math.round(opts.limit ?? 120)));
  const before = Math.max(0, Math.round(opts.before ?? 0));
  const end = Math.max(0, total - before);
  const start = Math.max(0, end - limit);
  return {
    messages: history.messages.slice(start, end),
    entries: history.entries,
    leafId: history.leafId,
    total,
    start,
    end,
    signature: history.signature
  };
}

// src/bridge/sessions.ts
function defaultSessionDir() {
  return (0, import_node_path3.join)((0, import_node_os2.homedir)(), ".pi", "agent", "sessions");
}
function listSessions(dir = defaultSessionDir(), workspace, workspaces) {
  let projectDirs;
  try {
    projectDirs = (0, import_node_fs3.readdirSync)(dir);
  } catch {
    return [];
  }
  if (workspace) {
    const matching = projectDirs.filter((d) => projectFolderMatches(d, workspace));
    if (matching.length > 0) projectDirs = matching;
  } else if (workspaces) {
    projectDirs = projectDirs.filter(
      (d) => workspaces.some((target) => projectFolderMatches(d, target))
    );
  }
  const out = [];
  for (const proj of projectDirs) {
    const projPath = (0, import_node_path3.join)(dir, proj);
    let files;
    try {
      files = (0, import_node_fs3.readdirSync)(projPath);
    } catch {
      continue;
    }
    const decodedWorkspace = decodeProjectFolder(proj);
    for (const f of files) {
      if (!f.endsWith(".jsonl")) continue;
      const path = (0, import_node_path3.join)(projPath, f);
      const cached = getSessionInfo(path);
      const info = !cached.cwd && decodedWorkspace ? { ...cached, cwd: decodedWorkspace } : cached;
      if (workspace && !samePath(info.cwd, workspace) && !samePath(decodedWorkspace, workspace)) {
        continue;
      }
      out.push(info);
    }
  }
  out.sort(
    (a, b) => (b.lastActivity ?? b.mtime ?? 0) - (a.lastActivity ?? a.mtime ?? 0) || a.path.localeCompare(b.path)
  );
  return out;
}
var infoCache = /* @__PURE__ */ new Map();
var INFO_CACHE_LIMIT = 300;
function sessionMetadata(path) {
  const info = { path };
  if (!path) return { info };
  try {
    const { mtimeMs, size } = (0, import_node_fs3.statSync)(path);
    const hit = infoCache.get(path);
    if (hit && hit.info.mtime === mtimeMs && hit.info.sizeBytes === size) {
      infoCache.delete(path);
      infoCache.set(path, hit);
      return hit;
    }
    info.mtime = mtimeMs;
    info.sizeBytes = size;
    const metadata = readSessionInfo(info);
    infoCache.delete(path);
    infoCache.set(path, metadata);
    while (infoCache.size > INFO_CACHE_LIMIT) {
      const oldest = infoCache.keys().next().value;
      if (oldest === void 0) break;
      infoCache.delete(oldest);
    }
    return metadata;
  } catch {
    infoCache.delete(path);
    return { info };
  }
}
function listSessionFiles(workspaces, dir = defaultSessionDir()) {
  let projectDirs;
  try {
    projectDirs = (0, import_node_fs3.readdirSync)(dir);
  } catch {
    return [];
  }
  if (workspaces) {
    projectDirs = projectDirs.filter(
      (folder) => workspaces.some((target) => projectFolderMatches(folder, target))
    );
  }
  const files = [];
  for (const folder of projectDirs) {
    const projPath = (0, import_node_path3.join)(dir, folder);
    let entries;
    try {
      entries = (0, import_node_fs3.readdirSync)(projPath);
    } catch {
      continue;
    }
    for (const name of entries) {
      if (!name.endsWith(".jsonl")) continue;
      const path = (0, import_node_path3.join)(projPath, name);
      try {
        const st = (0, import_node_fs3.statSync)(path);
        if (st.isFile()) files.push({ path, mtime: st.mtimeMs });
      } catch {
      }
    }
  }
  files.sort((a, b) => b.mtime - a.mtime);
  return files.map((f) => f.path);
}
function getSessionInfo(path) {
  return sessionMetadata(path).info;
}
function sessionHistoryPrefix(path, sessionId) {
  const metadata = sessionMetadata(path);
  return metadata.info.id === sessionId ? metadata.historyPrefix : void 0;
}
function sessionPathForId(id, dir = defaultSessionDir()) {
  return listSessions(dir).find((session) => session.id === id)?.path;
}
function renameSessionFile(path, name) {
  const sanitized = name.replace(/[\r\n]+/g, " ").trim();
  if (!sanitized) throw new Error("empty session name");
  if (!path.endsWith(".jsonl") || !(0, import_node_fs3.existsSync)(path)) {
    throw new Error("session not found");
  }
  let parentId;
  for (const raw of (0, import_node_fs3.readFileSync)(path, "utf8").trimEnd().split("\n").reverse()) {
    if (!raw.trim()) continue;
    try {
      const previous = JSON.parse(raw);
      if (typeof previous.id === "string") parentId = previous.id;
    } catch {
    }
    if (parentId) break;
  }
  const entry = {
    type: "session_info",
    id: (0, import_node_crypto.randomUUID)(),
    ...parentId ? { parentId } : {},
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    name: sanitized
  };
  (0, import_node_fs3.appendFileSync)(path, JSON.stringify(entry) + "\n");
  infoCache.delete(path);
}
function deleteSessionFile(path) {
  if (!path.endsWith(".jsonl")) throw new Error("invalid path");
  if (!(0, import_node_fs3.existsSync)(path)) return;
  (0, import_node_fs3.unlinkSync)(path);
  infoCache.delete(path);
}
function scanSessionLines(path, visit) {
  const parser = createJsonlParser(visit);
  const fd = (0, import_node_fs3.openSync)(path, "r");
  try {
    const buffer = Buffer.allocUnsafe(64 * 1024);
    for (; ; ) {
      const bytes = (0, import_node_fs3.readSync)(fd, buffer, 0, buffer.length, null);
      if (!bytes) break;
      parser.push(buffer.subarray(0, bytes));
    }
    parser.flush();
  } finally {
    (0, import_node_fs3.closeSync)(fd);
  }
}
function parseSessionLine(line) {
  if (!line.trim()) return;
  try {
    const entry = JSON.parse(line);
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      return entry;
    }
  } catch {
  }
  return void 0;
}
function readSessionInfo(info) {
  const metadata = { info };
  const history = (info.sizeBytes ?? 0) >= import_node_buffer.constants.MAX_STRING_LENGTH ? [] : void 0;
  let cursor;
  let prefixLength = 0;
  const nodes = /* @__PURE__ */ new Map();
  let leafId;
  let count = 0;
  let compactionCount = 0;
  let lastActivity;
  let lastEventAt;
  scanSessionLines(info.path, (line) => {
    const entry = parseSessionLine(line);
    if (!entry) return;
    if (entry.type !== "session" && typeof entry.timestamp === "string") {
      const eventTs = Date.parse(entry.timestamp);
      if (Number.isFinite(eventTs)) lastEventAt = eventTs;
    }
    if (entry.type === "compaction") compactionCount++;
    if (entry.type === "session") {
      info.id = typeof entry.id === "string" ? entry.id : void 0;
      info.cwd = typeof entry.cwd === "string" ? entry.cwd : void 0;
      if (typeof entry.parentSession === "string" && entry.parentSession) {
        info.parentSession = entry.parentSession;
      }
    } else if (entry.type === "session_info" && typeof entry.name === "string") {
      info.name = entry.name;
    } else if (entry.type === "custom") {
      if (entry.customType === CLI_FLAGS_CUSTOM_TYPE) {
        metadata.cliFlags = entry.data;
      } else if (entry.customType === SESSION_SETTINGS_CUSTOM_TYPE) {
        metadata.settings = entry.data;
      }
    } else if (entry.type === "message") {
      count++;
      const ts = typeof entry.timestamp === "string" ? Date.parse(entry.timestamp) : NaN;
      if (Number.isFinite(ts)) lastActivity = Math.max(lastActivity ?? 0, ts);
      if (info.firstMessage === void 0) {
        const m = entry.message;
        if (m?.role === "user") {
          const text = userText(m.content);
          if (text) info.firstMessage = text;
        }
      }
    }
    const id = typeof entry.id === "string" ? entry.id : void 0;
    if (entry.type !== "session" && id) {
      if (history) {
        history.push(compactHistoryEntry(entry));
        if (entry.type === "message" || entry.type === "compaction") {
          cursor = id;
          prefixLength = history.length;
        }
      }
      const parentId = typeof entry.parentId === "string" ? entry.parentId : void 0;
      let model;
      if (entry.type === "model_change" && typeof entry.provider === "string" && typeof entry.modelId === "string") {
        model = { provider: entry.provider, id: entry.modelId };
      } else if (entry.type === "message") {
        const message = entry.message;
        if (message?.role === "assistant" && typeof message.provider === "string" && typeof message.model === "string") {
          model = { provider: message.provider, id: message.model };
        }
      }
      nodes.set(id, { ...parentId ? { parentId } : {}, ...model ? { model } : {} });
      leafId = id;
    }
  });
  if (history && cursor) {
    history.length = prefixLength;
    metadata.historyPrefix = { since: cursor, entries: history };
  }
  for (let id = leafId; id; ) {
    const node = nodes.get(id);
    if (!node) break;
    nodes.delete(id);
    if (node.model) {
      info.model = node.model;
      break;
    }
    id = node.parentId;
  }
  if (count > 0) info.messageCount = count;
  if (lastActivity !== void 0) info.lastActivity = lastActivity;
  if (lastEventAt !== void 0) info.lastEventAt = lastEventAt;
  info.compactionCount = compactionCount;
  return metadata;
}
function readSessionModel(path) {
  return getSessionInfo(path).model;
}
function sessionModelArgs(path) {
  const model = path ? readSessionModel(path) : void 0;
  return model ? ["--provider", model.provider, "--model", model.id] : [];
}
function userText(content) {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    const text = content.map((b) => b.text ?? "").join(" ").trim();
    return text;
  }
  return "";
}
function forkSession(sourcePath, workspace, dir = defaultSessionDir()) {
  return { path: writeSessionCopy(sourcePath, workspace, dir, "fork") };
}
function forkUserText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.filter(
    (part) => !!part && typeof part === "object" && part.type === "text" && typeof part.text === "string"
  ).map((part) => part.text).join("");
}
function writeEmptyForkHeader(path, sourcePath, manager) {
  if ((0, import_node_fs3.existsSync)(path)) return;
  const header = {
    type: "session",
    version: 3,
    id: manager.getSessionId?.() ?? (0, import_node_crypto.randomUUID)(),
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    cwd: manager.getCwd?.() ?? process.cwd(),
    parentSession: sourcePath
  };
  (0, import_node_fs3.writeFileSync)(path, `${JSON.stringify(header)}
`, { mode: 384 });
}
function rewriteForkParent(path, sourcePath) {
  if (!(0, import_node_fs3.existsSync)(path)) return;
  const content = (0, import_node_fs3.readFileSync)(path, "utf8");
  const newline = content.indexOf("\n");
  const first = newline >= 0 ? content.slice(0, newline) : content;
  let header;
  try {
    header = JSON.parse(first);
  } catch {
    return;
  }
  if (header.type !== "session") return;
  header.parentSession = sourcePath;
  const rest = newline >= 0 ? content.slice(newline + 1) : "";
  (0, import_node_fs3.writeFileSync)(path, `${JSON.stringify(header)}
${rest}`);
}
async function forkSessionAt(sourcePath, options = {}) {
  if (!(0, import_node_fs3.existsSync)(sourcePath)) {
    throw new Error(
      "This session has not been saved yet. Send a message before cloning or forking it."
    );
  }
  const sdk = await loadPiSdk();
  if (!sdk) throw new Error("pi SDK unavailable for forking");
  const raw = (0, import_node_fs3.readFileSync)(sourcePath, "utf8");
  const lines = raw.split("\n");
  if (!raw.endsWith("\n")) lines.pop();
  const snapshot = lines.filter((line) => line.trim()).join("\n") + "\n";
  if (!snapshot) throw new Error("invalid source session (empty)");
  const tempDir = (0, import_node_fs3.mkdtempSync)((0, import_node_path3.join)((0, import_node_os2.tmpdir)(), "pi-webview-fork-"));
  const tempPath = (0, import_node_path3.join)(tempDir, "source.jsonl");
  try {
    (0, import_node_fs3.writeFileSync)(tempPath, snapshot, { mode: 384 });
    const sessionDir = (0, import_node_path3.dirname)(sourcePath);
    const manager = sdk.SessionManager.open(tempPath, sessionDir);
    let targetLeafId;
    let selectedText;
    if (options.position === "at") {
      targetLeafId = manager.getLeafId() ?? void 0;
      if (!targetLeafId) {
        throw new Error("Cannot clone session: no current entry selected");
      }
    } else {
      const entryId = options.entryId ?? "";
      const entry = manager.getEntry?.(entryId);
      if (!entry || entry.type !== "message" || entry.message?.role !== "user") {
        throw new Error("Invalid entry ID for forking");
      }
      targetLeafId = entry.parentId;
      selectedText = forkUserText(entry.message.content);
    }
    let newPath;
    if (!targetLeafId) {
      const create = sdk.SessionManager.create;
      if (!create) throw new Error("pi SessionManager.create unavailable");
      const created = create(
        manager.getCwd?.() ?? process.cwd(),
        sessionDir,
        { parentSession: sourcePath }
      );
      newPath = created.getSessionFile?.();
      if (!newPath) throw new Error("Failed to create forked session");
      writeEmptyForkHeader(newPath, sourcePath, created);
    } else {
      newPath = manager.createBranchedSession?.(targetLeafId);
      if (!newPath) throw new Error("Failed to create forked session");
      rewriteForkParent(newPath, sourcePath);
      writeEmptyForkHeader(newPath, sourcePath, manager);
    }
    infoCache.delete(newPath);
    return {
      path: newPath,
      cancelled: false,
      ...selectedText !== void 0 ? { text: selectedText } : {}
    };
  } finally {
    (0, import_node_fs3.rmSync)(tempDir, { recursive: true, force: true });
  }
}
function moveSession(sourcePath, workspace, dir = defaultSessionDir()) {
  const before = (0, import_node_fs3.statSync)(sourcePath);
  const path = writeSessionCopy(sourcePath, workspace, dir, "move");
  try {
    const after = (0, import_node_fs3.statSync)(sourcePath);
    if (before.dev !== after.dev || before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs) {
      throw new Error("source session changed during the move");
    }
    (0, import_node_fs3.unlinkSync)(sourcePath);
  } catch (error) {
    (0, import_node_fs3.rmSync)(path, { force: true });
    throw error;
  }
  infoCache.delete(sourcePath);
  return { path };
}
function writeSessionCopy(sourcePath, workspace, dir, action) {
  const id = (0, import_node_crypto.randomUUID)();
  const timestamp = (/* @__PURE__ */ new Date()).toISOString();
  const projDir = (0, import_node_path3.join)(dir, encodeProjectFolder(workspace));
  (0, import_node_fs3.mkdirSync)(projDir, { recursive: true });
  const fileTimestamp = timestamp.replace(/[:.]/g, "-");
  const newPath = (0, import_node_path3.join)(projDir, `${fileTimestamp}_${id}.jsonl`);
  const staging = `${newPath}.tmp`;
  const fd = (0, import_node_fs3.openSync)(staging, "wx", 384);
  try {
    try {
      let hasHeader = false;
      scanSessionLines(sourcePath, (line) => {
        const entry = parseSessionLine(line);
        if (!hasHeader) {
          if (!line.trim()) return;
          if (entry?.type !== "session")
            throw new Error("invalid source session (no header)");
          hasHeader = true;
          line = JSON.stringify({
            ...entry,
            version: entry.version ?? 3,
            id,
            timestamp,
            cwd: workspace,
            parentSession: action === "fork" ? sourcePath : entry.parentSession
          });
        } else if (entry?.type === "session") {
          throw new Error("invalid source session (duplicate header)");
        } else if (entry?.type === "custom" && entry.customType === SESSION_SETTINGS_CUSTOM_TYPE && entry.data && typeof entry.data === "object") {
          delete entry.data.browserToolPermissions;
          line = JSON.stringify(entry);
        }
        (0, import_node_fs3.writeFileSync)(fd, line + "\n");
      });
      if (!hasHeader) throw new Error("invalid source session (no header)");
      (0, import_node_fs3.fsyncSync)(fd);
    } finally {
      (0, import_node_fs3.closeSync)(fd);
    }
    (0, import_node_fs3.renameSync)(staging, newPath);
    return newPath;
  } catch (error) {
    (0, import_node_fs3.rmSync)(staging, { force: true });
    throw error;
  }
}
function projectFolderMatches(folder, workspace) {
  const target = encodeProjectFolder(workspace);
  if (folder === target) return true;
  if (isWindowsPath(workspace) && folder.toLowerCase() === target.toLowerCase()) {
    return true;
  }
  return samePath(decodeProjectFolder(folder), workspace);
}
function decodeProjectFolder(name) {
  if (!name.startsWith("--") || !name.endsWith("--")) return null;
  const inner = name.slice(2, -2);
  if (!inner) return null;
  return "/" + inner.replace(/-/g, "/");
}
function encodeProjectFolder(path) {
  const inner = path.replace(/[/\\:]/g, "-").replace(/^-+/, "");
  return `--${inner}--`;
}
var CLI_FLAGS_CUSTOM_TYPE = "pi-webview-cli-flags";
var SESSION_SETTINGS_CUSTOM_TYPE = "pi-webview-session-settings";
function appendSessionCustomEntry(path, customType, data) {
  if (!(0, import_node_fs3.existsSync)(path)) return;
  try {
    let parentId;
    const lines = (0, import_node_fs3.readFileSync)(path, "utf-8").trimEnd().split("\n");
    for (let i = lines.length - 1; i >= 0; i--) {
      const t = (lines[i] ?? "").trim();
      if (!t) continue;
      try {
        parentId = JSON.parse(t).id;
      } catch {
      }
      break;
    }
    const entry = {
      type: "custom",
      customType,
      data,
      id: (0, import_node_crypto.randomUUID)().slice(0, 8),
      ...parentId ? { parentId } : {},
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    (0, import_node_fs3.appendFileSync)(path, JSON.stringify(entry) + "\n");
    infoCache.delete(path);
  } catch {
  }
}
function readSessionCliFlags(path) {
  return structuredClone(sessionMetadata(path).cliFlags ?? {});
}
function writeSessionCliFlags(path, flags) {
  appendSessionCustomEntry(path, CLI_FLAGS_CUSTOM_TYPE, flags);
}
function readSessionSettings(path) {
  return structuredClone(sessionMetadata(path).settings ?? {});
}
function writeSessionSettings(path, settings) {
  appendSessionCustomEntry(path, SESSION_SETTINGS_CUSTOM_TYPE, settings);
}

// src/bridge/search.ts
var indexCache = /* @__PURE__ */ new Map();
var INDEX_LIMIT = 96;
var INDEX_TEXT_BUDGET = 24e6;
var MAX_RECORD_TEXT = 16e3;
var indexTextChars = 0;
function clipRecordText(text) {
  return text.length > MAX_RECORD_TEXT ? text.slice(0, MAX_RECORD_TEXT) : text;
}
function contentText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts = [];
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    const b = block;
    if (b.type === "text" && typeof b.text === "string") parts.push(b.text);
  }
  return parts.join("\n");
}
function argsText(args) {
  if (typeof args === "string") return args;
  if (!args || typeof args !== "object") return "";
  const parts = [];
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === "string") parts.push(`${key}: ${value}`);
    else if (value !== void 0) parts.push(`${key}: ${JSON.stringify(value)}`);
  }
  return parts.join("\n");
}
function buildIndex(path) {
  let st;
  try {
    st = (0, import_node_fs4.statSync)(path);
    if (!st.isFile()) return null;
  } catch {
    return null;
  }
  const signature = `${st.mtimeMs}:${st.size}`;
  const cached = indexCache.get(path);
  if (cached && cached.signature === signature) {
    indexCache.delete(path);
    indexCache.set(path, cached);
    return cached;
  }
  let raw;
  try {
    raw = (0, import_node_fs4.readFileSync)(path, "utf8");
  } catch {
    return null;
  }
  const records = [];
  const tools = /* @__PURE__ */ new Map();
  const toolNameById = /* @__PURE__ */ new Map();
  const countTool = (name) => {
    if (!name) return;
    tools.set(name, (tools.get(name) ?? 0) + 1);
  };
  const pushRecord = (rec) => {
    const text = clipRecordText(rec.text);
    records.push({ ...rec, text, lower: text.toLowerCase() });
  };
  for (const line of raw.split("\n")) {
    if (!line || line.indexOf('"message"') === -1) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (entry.type !== "message") continue;
    const msg = entry.message ?? {};
    const role = typeof msg.role === "string" ? msg.role : "";
    const timestamp = typeof msg.timestamp === "string" ? msg.timestamp : typeof entry.timestamp === "string" ? entry.timestamp : void 0;
    const entryId = typeof entry.id === "string" ? entry.id : void 0;
    if (role === "user") {
      const text = contentText(msg.content).trim();
      if (text) {
        pushRecord({ category: "user", text, timestamp, entryId });
      }
    } else if (role === "assistant") {
      const blocks = Array.isArray(msg.content) ? msg.content : [];
      const textParts = [];
      for (const block of blocks) {
        if (!block || typeof block !== "object") continue;
        if (block.type === "text" && typeof block.text === "string") {
          textParts.push(block.text);
        } else if (block.type === "toolCall" && typeof block.name === "string") {
          const name = block.name;
          if (typeof block.id === "string") toolNameById.set(block.id, name);
          countTool(name);
          const args = argsText(block.arguments);
          pushRecord({
            category: "tool",
            toolName: name,
            source: "call",
            text: args || name,
            timestamp,
            entryId
          });
        }
      }
      const text = textParts.join("\n").trim();
      if (text) {
        pushRecord({ category: "assistant", text, timestamp, entryId });
      }
    } else if (role === "toolResult") {
      const callId = typeof msg.toolCallId === "string" ? msg.toolCallId : "";
      const name = typeof msg.toolName === "string" && msg.toolName ? msg.toolName : toolNameById.get(callId) ?? "tool";
      if (!tools.has(name)) tools.set(name, 0);
      const text = contentText(msg.content).trim();
      if (text) {
        pushRecord({
          category: "tool",
          toolName: name,
          source: "result",
          text,
          timestamp,
          entryId
        });
      }
    }
  }
  const index = { signature, records, tools };
  const indexChars = records.reduce((sum, rec) => sum + rec.text.length, 0);
  const previous = indexCache.get(path);
  if (previous) {
    indexTextChars -= previous.records.reduce((sum, rec) => sum + rec.text.length, 0);
  }
  indexCache.delete(path);
  indexCache.set(path, index);
  indexTextChars += indexChars;
  while (indexCache.size > INDEX_LIMIT || indexTextChars > INDEX_TEXT_BUDGET && indexCache.size > 1) {
    const oldest = indexCache.keys().next().value;
    if (oldest === void 0) break;
    const old = indexCache.get(oldest);
    indexCache.delete(oldest);
    if (old) {
      indexTextChars -= old.records.reduce((sum, rec) => sum + rec.text.length, 0);
    }
  }
  return index;
}
function sessionCwd(path) {
  const folder = (0, import_node_path4.basename)((0, import_node_path4.dirname)(path));
  const decoded = decodeProjectFolder(folder);
  return decoded ?? void 0;
}
function searchSessions(opts) {
  const query = opts.query ?? "";
  const category = opts.category || "all";
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const maxResults = Math.min(200, Math.max(1, Math.round(opts.maxResults ?? 60)));
  const empty = {
    query,
    category,
    results: [],
    totalMatches: 0
  };
  if (terms.length === 0) return empty;
  const toolFilter = category.startsWith("tool:") ? category.slice("tool:".length) : "";
  const matchesCategory = (rec) => {
    if (category === "all") return true;
    if (category === "user") return rec.category === "user";
    if (category === "assistant") return rec.category === "assistant";
    if (category === "tool") return rec.category === "tool";
    if (toolFilter) {
      return rec.category === "tool" && rec.toolName === toolFilter;
    }
    return true;
  };
  const files = listSessionFiles(opts.workspaces, opts.dir);
  const results = [];
  let totalMatches = 0;
  for (const path of files) {
    if (results.length >= maxResults) break;
    const index = buildIndex(path);
    if (!index) continue;
    const matches = [];
    let count = 0;
    for (const rec of index.records) {
      if (!matchesCategory(rec)) continue;
      if (!terms.every((term) => rec.lower.includes(term))) continue;
      count += 1;
      if (matches.length >= 12) continue;
      matches.push({
        category: rec.category,
        ...rec.toolName ? { toolName: rec.toolName } : {},
        ...rec.source ? { source: rec.source } : {},
        snippet: makeSnippet(rec.text, terms),
        ...rec.timestamp ? { timestamp: rec.timestamp } : {},
        ...rec.entryId ? { entryId: rec.entryId } : {}
      });
    }
    if (count === 0) continue;
    totalMatches += count;
    const info = getSessionInfo(path);
    results.push({
      path,
      cwd: info.cwd ?? sessionCwd(path),
      ...info.name ? { name: info.name } : {},
      updated: info.lastActivity ?? info.mtime,
      count,
      matches
    });
  }
  return { query, category, results, totalMatches };
}
function makeSnippet(text, terms) {
  const flat = text.replace(/\s+/g, " ").trim();
  const lower = flat.toLowerCase();
  let pos = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx >= 0 && (pos < 0 || idx < pos)) pos = idx;
  }
  if (pos < 0) pos = 0;
  const radius = 80;
  const start = Math.max(0, pos - radius);
  const end = Math.min(flat.length, pos + radius * 2);
  return `${start > 0 ? "\u2026" : ""}${flat.slice(start, end)}${end < flat.length ? "\u2026" : ""}`;
}
var KNOWN_TOOLS = ["bash", "read", "edit", "write", "grep", "glob", "find", "ask_user"];
function listSessionTools(opts) {
  const counts = /* @__PURE__ */ new Map();
  for (const path of listSessionFiles(opts.workspaces, opts.dir)) {
    const index = buildIndex(path);
    if (!index) continue;
    for (const [name, count] of index.tools) {
      counts.set(name, (counts.get(name) ?? 0) + count);
    }
  }
  for (const name of KNOWN_TOOLS) {
    if (!counts.has(name)) counts.set(name, 0);
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// src/bridge/children.ts
var import_node_fs5 = require("node:fs");
var import_node_path5 = require("node:path");
var headerCache = /* @__PURE__ */ new Map();
var HEADER_CACHE_LIMIT = 400;
function readHeader(path) {
  let st;
  try {
    st = (0, import_node_fs5.statSync)(path);
    if (!st.isFile()) return null;
  } catch {
    return null;
  }
  const signature = `${st.mtimeMs}:${st.size}`;
  const cached = headerCache.get(path);
  if (cached && cached.signature === signature) {
    headerCache.delete(path);
    headerCache.set(path, cached);
    return cached.header;
  }
  let header = null;
  let fd = null;
  try {
    fd = (0, import_node_fs5.openSync)(path, "r");
    const buffer = Buffer.allocUnsafe(64 * 1024);
    const bytes = (0, import_node_fs5.readSync)(fd, buffer, 0, buffer.length, 0);
    if (bytes > 0) {
      const text = buffer.toString("utf8", 0, bytes);
      const newline = text.indexOf("\n");
      const line = newline >= 0 ? text.slice(0, newline) : text;
      const parsed = JSON.parse(line.trim());
      if (parsed && parsed.type === "session") header = parsed;
    }
  } catch {
    header = null;
  } finally {
    if (fd !== null) {
      try {
        (0, import_node_fs5.closeSync)(fd);
      } catch {
      }
    }
  }
  headerCache.set(path, { signature, header });
  while (headerCache.size > HEADER_CACHE_LIMIT) {
    const oldest = headerCache.keys().next().value;
    if (oldest === void 0) break;
    headerCache.delete(oldest);
  }
  return header;
}
function collectJsonl(dir, out, depth) {
  if (depth > 8) return;
  let entries;
  try {
    entries = (0, import_node_fs5.readdirSync)(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = (0, import_node_path5.join)(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      collectJsonl(full, out, depth + 1);
    } else if (entry.isFile() && entry.name.endsWith(".jsonl")) {
      out.push(full);
    }
  }
}
function cwdFromSessionPath(path, dir) {
  const rel = path.startsWith(dir) ? path.slice(dir.length) : path;
  const parts = rel.split(/[\\/]/).filter(Boolean);
  const projectFolder = parts.find((part) => part.startsWith("--") && part.endsWith("--"));
  if (!projectFolder) return void 0;
  return decodeProjectFolder(projectFolder) ?? void 0;
}
function contentText2(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts = [];
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    const b = block;
    if (b.type === "text" && typeof b.text === "string") parts.push(b.text);
  }
  return parts.join("\n");
}
function firstLine(text, max = 160) {
  const line = text.replace(/\r/g, "").split("\n").map((part) => part.trim()).find(Boolean) ?? "";
  return line.length > max ? `${line.slice(0, max)}\u2026` : line;
}
function taskLine(text) {
  const line = firstLine(text);
  return line.replace(/^Task:\s*/i, "");
}
function num(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
var summaryCache = /* @__PURE__ */ new Map();
var SUMMARY_CACHE_LIMIT = 120;
function readChildSummary(path, header) {
  let st;
  try {
    st = (0, import_node_fs5.statSync)(path);
    if (!st.isFile()) return null;
  } catch {
    return null;
  }
  const signature = `${st.mtimeMs}:${st.size}`;
  const cached = summaryCache.get(path);
  if (cached && cached.signature === signature) {
    summaryCache.delete(path);
    summaryCache.set(path, cached);
    return cached;
  }
  let raw;
  try {
    raw = (0, import_node_fs5.readFileSync)(path, "utf8");
  } catch {
    return null;
  }
  let taskText = "";
  let name;
  let modelChangeModel;
  let messageCount = 0;
  let lastAssistant = null;
  let lastRole = "";
  let turns = 0;
  let toolCount = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let lastTs;
  for (const line of raw.split("\n")) {
    if (!line || line.indexOf('"type"') === -1) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (entry.type === "session_info" && typeof entry.name === "string") {
      name = entry.name;
      continue;
    }
    if (entry.type === "model_change" && typeof entry.provider === "string" && typeof entry.modelId === "string") {
      modelChangeModel = entry.modelId;
      continue;
    }
    if (entry.type !== "message") continue;
    messageCount += 1;
    const msg = entry.message ?? {};
    const role = typeof msg.role === "string" ? msg.role : "";
    if (!role || role === "system") continue;
    const ts = typeof entry.timestamp === "string" ? Date.parse(entry.timestamp) : NaN;
    if (Number.isFinite(ts)) lastTs = ts;
    if (role === "user") {
      lastRole = "user";
      if (!taskText) taskText = contentText2(msg.content);
    } else if (role === "assistant") {
      lastRole = "assistant";
      turns += 1;
      const usage = msg.usage ?? {};
      inputTokens += num(usage.input);
      outputTokens += num(usage.output);
      const blocks = Array.isArray(msg.content) ? msg.content : [];
      const textParts = [];
      for (const block of blocks) {
        if (!block || typeof block !== "object") continue;
        if (block.type === "text" && typeof block.text === "string") {
          textParts.push(block.text);
        } else if (block.type === "toolCall") {
          toolCount += 1;
        }
      }
      lastAssistant = {
        stopReason: msg.stopReason,
        text: textParts.join("\n"),
        model: msg.model,
        thinking: msg.thinkingLevel
      };
    } else if (role === "toolResult") {
      lastRole = "toolResult";
    }
  }
  let status = "running";
  if (lastRole === "assistant" && lastAssistant) {
    const stop = typeof lastAssistant.stopReason === "string" ? lastAssistant.stopReason : "";
    if (stop === "stop") status = "completed";
    else if (stop === "error") status = "error";
    else if (stop === "aborted" || stop === "interrupted") status = "paused";
  }
  const headerTs = typeof header.timestamp === "string" ? Date.parse(header.timestamp) : NaN;
  const durationMs = Number.isFinite(headerTs) && lastTs !== void 0 && lastTs >= headerTs ? lastTs - headerTs : void 0;
  const model = typeof lastAssistant?.model === "string" ? lastAssistant.model : modelChangeModel;
  const summary = {
    signature,
    status,
    ...name ? { name } : {},
    updated: lastTs ?? st.mtimeMs,
    ...messageCount > 0 ? { messageCount } : {},
    ...taskText ? { task: taskLine(taskText) } : {},
    ...lastAssistant?.text ? { preview: firstLine(lastAssistant.text) } : {},
    ...model ? { model } : {},
    ...typeof lastAssistant?.thinking === "string" ? { thinking: lastAssistant.thinking } : {},
    ...turns > 0 ? { turns } : {},
    ...toolCount > 0 ? { toolCount } : {},
    ...inputTokens > 0 ? { inputTokens } : {},
    ...outputTokens > 0 ? { outputTokens } : {},
    ...durationMs !== void 0 ? { durationMs } : {}
  };
  summaryCache.set(path, summary);
  while (summaryCache.size > SUMMARY_CACHE_LIMIT) {
    const oldest = summaryCache.keys().next().value;
    if (oldest === void 0) break;
    summaryCache.delete(oldest);
  }
  return summary;
}
function listChildSessions(parentPath, dir = defaultSessionDir()) {
  if (!parentPath) return [];
  const files = [];
  const relativeParent = (0, import_node_path5.relative)(dir, parentPath);
  const parentParts = relativeParent.split(/[\\/]/).filter(Boolean);
  const scanRoot = parentParts.length >= 2 && !relativeParent.startsWith("..") ? (0, import_node_path5.join)(dir, parentParts[0] ?? "") : dir;
  collectJsonl(scanRoot, files, 0);
  const byKey = /* @__PURE__ */ new Map();
  for (const path of files) {
    if (samePath(path, parentPath)) continue;
    const relativePath = (0, import_node_path5.relative)(dir, path);
    const parts = relativePath.split(/[\\/]/).filter(Boolean);
    if (parts.length <= 2) continue;
    const header = readHeader(path);
    if (!header) continue;
    const declaredParent = typeof header.parentSession === "string" ? header.parentSession : "";
    if (!declaredParent) continue;
    if (!samePath(declaredParent, parentPath) && declaredParent !== parentPath) continue;
    const id = typeof header.id === "string" ? header.id : "";
    const key = id || path;
    const existing = byKey.get(key);
    const preferCurrent = (0, import_node_path5.basename)(path) === "session.jsonl" && (!existing || (0, import_node_path5.basename)(existing.path) !== "session.jsonl");
    if (!existing || preferCurrent) byKey.set(key, { path, header });
  }
  const children = [];
  for (const candidate of byKey.values()) {
    const { path, header } = candidate;
    const summary = readChildSummary(path, header);
    const cwd = (typeof header.cwd === "string" ? header.cwd : void 0) ?? cwdFromSessionPath(path, dir);
    children.push({
      path,
      ...typeof header.id === "string" ? { id: header.id } : {},
      ...summary?.name ? { name: summary.name } : {},
      ...cwd ? { cwd } : {},
      ...typeof header.timestamp === "string" ? { createdAt: header.timestamp } : {},
      ...summary ? {
        status: summary.status,
        ...summary.updated !== void 0 ? { updated: summary.updated } : {},
        ...summary.messageCount !== void 0 ? { messageCount: summary.messageCount } : {},
        ...summary.task ? { task: summary.task } : {},
        ...summary.preview ? { preview: summary.preview } : {},
        ...summary.model ? { model: summary.model } : {},
        ...summary.thinking ? { thinking: summary.thinking } : {},
        ...summary.turns ? { turns: summary.turns } : {},
        ...summary.toolCount ? { toolCount: summary.toolCount } : {},
        ...summary.inputTokens ? { inputTokens: summary.inputTokens } : {},
        ...summary.outputTokens ? { outputTokens: summary.outputTokens } : {},
        ...summary.durationMs !== void 0 ? { durationMs: summary.durationMs } : {}
      } : {}
    });
  }
  children.sort((a, b) => {
    const ca = a.createdAt ? Date.parse(a.createdAt) : 0;
    const cb = b.createdAt ? Date.parse(b.createdAt) : 0;
    if (ca !== cb) return ca - cb;
    return (a.updated ?? 0) - (b.updated ?? 0);
  });
  return children;
}

// src/bridge/index.ts
var import_node_http = require("node:http");
var import_node_fs18 = require("node:fs");
var import_node_os12 = require("node:os");
var import_node_path16 = require("node:path");
var import_node_crypto5 = require("node:crypto");

// node_modules/.pnpm/ws@8.21.3/node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// src/bridge/pi-process.ts
var import_node_child_process2 = require("node:child_process");

// src/bridge/pi-config-errors.ts
var MODEL_CONFIG_ERROR = /unknown (provider|model)\b|use --list-models/i;
function isModelConfigError(text) {
  return MODEL_CONFIG_ERROR.test(text);
}
var ModelConfigFallback = class {
  applied = false;
  /** Consumes the fallback allowance: true only on the first failure. */
  use() {
    if (this.applied) return false;
    this.applied = true;
    return true;
  }
  get used() {
    return this.applied;
  }
  reset() {
    this.applied = false;
  }
};

// src/bridge/pi-process.ts
var PiProcess = class {
  child = null;
  stopping = false;
  restarts = 0;
  sending = false;
  queue = [];
  historySession;
  historyPrefixes = /* @__PURE__ */ new Map();
  stabilityTimer = null;
  restartTimer = null;
  spawnError = false;
  // spawn failed: the following 'exit' event must be ignored
  bootWatchdog = null;
  booted = false;
  // first line from pi → boot ok, watchdog disarmed
  stderrTail = [];
  // last stderr lines: exit diagnostics
  command;
  cb;
  opts;
  // no parameter properties in the constructor: unsupported by the
  // strip-only TS of Node (src/bridge/ is run directly by Node)
  constructor(command, cb, opts = {}) {
    this.command = command;
    this.cb = cb;
    this.opts = opts;
  }
  get running() {
    return this.child !== null;
  }
  /** current pi child pid (undefined while not running) — used to address
   *  the per-process startup-info file of the pi-webview extension */
  get pid() {
    return this.child?.pid;
  }
  start() {
    if (this.stopping || this.child) return;
    this.restartTimer = null;
    this.spawnError = false;
    this.historySession = void 0;
    this.historyPrefixes.clear();
    const args = ["--mode", "rpc", ...this.opts.args ?? []];
    const direct = resolveDirectNode(this.command);
    const childEnv = direct?.env ? { ...this.opts.env ?? process.env, ...direct.env } : this.opts.env;
    const childOpts = {
      stdio: ["pipe", "pipe", "pipe"],
      ...childEnv ? { env: childEnv } : {},
      ...this.opts.cwd ? { cwd: this.opts.cwd } : {}
    };
    const child = direct ? (0, import_node_child_process2.spawn)(direct.node, [direct.script, ...args], childOpts) : process.platform === "win32" ? (0, import_node_child_process2.spawn)("cmd", ["/c", this.command, ...args], childOpts) : (0, import_node_child_process2.spawn)(this.command, args, childOpts);
    this.cb.log?.(
      `spawn: ${direct ? `${direct.node} ${direct.script}` : this.command} ${args.join(" ")}`
    );
    this.child = child;
    this.booted = false;
    this.stderrTail = [];
    this.sending = false;
    if (this.queue.length > 0) this.pump();
    this.bootWatchdog = setTimeout(() => {
      this.bootWatchdog = null;
      if (this.stopping || this.booted || !this.child) return;
      this.cb.log?.(`pi startup still pending after 45s; waiting for RPC readiness`);
    }, 45e3);
    child.stdin.on("error", (err) => {
      if (!this.stopping) this.cb.log?.(`stdin pi: ${err.message}`);
    });
    const parser = createJsonlParser((line) => {
      let payload;
      if (!this.booted) {
        this.booted = true;
        if (this.bootWatchdog) {
          clearTimeout(this.bootWatchdog);
          this.bootWatchdog = null;
        }
        this.stabilityTimer = setTimeout(() => {
          this.restarts = 0;
        }, 3e4);
        this.cb.onBoot?.();
      }
      try {
        payload = JSON.parse(line);
      } catch {
        this.cb.log?.(`riga non JSON da pi, ignorata: ${line.slice(0, 120)}`);
        return;
      }
      const event = payload;
      if (event.type === "response") this.handleHistoryResponse(event);
      this.cb.onEvent(event);
    });
    child.stdout.on("data", (chunk) => parser.push(chunk));
    child.stdout.on("end", () => parser.flush());
    let stderrBuffer = "";
    child.stderr.on("data", (chunk) => {
      stderrBuffer += chunk.toString("utf-8");
      for (; ; ) {
        const oscStart = stderrBuffer.indexOf("\x1B]");
        if (oscStart < 0) break;
        const after = stderrBuffer.slice(oscStart + 2);
        const termIdx = after.search(/\u0007|\u001b\\/);
        if (termIdx === -1) break;
        const content = after.slice(0, termIdx);
        const notifyPrefix = "777;notify;";
        if (content.startsWith(notifyPrefix)) {
          const rest = content.slice(notifyPrefix.length);
          const semi = rest.indexOf(";");
          const title = semi === -1 ? "" : rest.slice(0, semi);
          const body = semi === -1 ? rest : rest.slice(semi + 1);
          if (title || body.trim()) this.cb.onNotify?.({ title, body });
        }
        stderrBuffer = stderrBuffer.slice(0, oscStart) + after.slice(termIdx + 1);
      }
      let idx;
      while ((idx = stderrBuffer.indexOf("\n")) !== -1) {
        const line = stderrBuffer.slice(0, idx);
        stderrBuffer = stderrBuffer.slice(idx + 1);
        if (line.trim()) {
          this.rememberStderr(line);
          this.cb.onStderr?.(line);
        }
      }
    });
    child.stderr.on("end", () => {
      if (stderrBuffer.trim()) {
        this.rememberStderr(stderrBuffer);
        this.cb.onStderr?.(stderrBuffer);
      }
    });
    child.on("error", (err) => {
      if (this.stopping) return;
      this.spawnError = true;
      if (this.stabilityTimer) {
        clearTimeout(this.stabilityTimer);
        this.stabilityTimer = null;
      }
      if (this.bootWatchdog) {
        clearTimeout(this.bootWatchdog);
        this.bootWatchdog = null;
      }
      this.child = null;
      this.sending = false;
      this.cb.log?.(`spawn pi fallito: ${err.message}`);
      this.cb.onExit?.(null, null, err.message);
    });
    child.on("exit", (code, signal) => {
      if (this.spawnError) return;
      if (this.stabilityTimer) {
        clearTimeout(this.stabilityTimer);
        this.stabilityTimer = null;
      }
      if (this.bootWatchdog) {
        clearTimeout(this.bootWatchdog);
        this.bootWatchdog = null;
      }
      this.child = null;
      this.sending = false;
      if (this.stopping) return;
      const configError = this.stderrTail.find((line) => isModelConfigError(line));
      if (configError) {
        this.cb.log?.("pi: modello/provider inesistente \u2014 nessun retry");
        this.cb.onExit?.(code, signal, configError.trim(), "config");
        return;
      }
      this.restarts++;
      if (this.restarts > 5) {
        this.cb.log?.("pi continua a crashare \u2014 mi fermo");
        this.cb.onExit?.(code, signal);
        return;
      }
      this.cb.log?.(`pi terminato (code=${code}, signal=${signal}); restart tra 1s`);
      this.restartTimer = setTimeout(() => this.start(), 1e3);
    });
  }
  // Pi remains authoritative for the active leaf, unsaved entries and all
  // get_messages content. Only the immutable prefix of get_entries is local.
  handleHistoryResponse(event) {
    const data = event.data;
    if (event.command === "get_state" && event.success) {
      this.historySession = typeof data?.sessionFile === "string" && typeof data.sessionId === "string" ? { path: data.sessionFile, id: data.sessionId } : void 0;
    } else if (event.command === "get_entries" && typeof event.id === "string") {
      const prefix = this.historyPrefixes.get(event.id);
      if (!prefix) return;
      this.historyPrefixes.delete(event.id);
      if (event.success && Array.isArray(data?.entries)) {
        data.entries = prefix.concat(data.entries);
      }
    }
  }
  send(obj) {
    if (obj.type === "switch_session" || obj.type === "new_session") {
      this.historySession = void 0;
    } else if (obj.type === "get_entries" && obj.since === void 0 && typeof obj.id === "string" && this.historySession) {
      const { path, id } = this.historySession;
      const prefix = sessionHistoryPrefix(path, id);
      if (prefix) {
        this.historyPrefixes.set(obj.id, prefix.entries);
        obj = { ...obj, since: prefix.since };
      }
    }
    this.queue.push(obj);
    this.pump();
  }
  /** Keeps the last stderr lines: at exit they identify configuration errors. */
  rememberStderr(line) {
    this.stderrTail.push(line);
    if (this.stderrTail.length > 20) this.stderrTail.shift();
  }
  pump() {
    if (this.sending || !this.child || !this.child.stdin.writable) return;
    const item = this.queue.shift();
    if (item === void 0) return;
    this.sending = true;
    const ok = writeJsonl(this.child.stdin, item);
    if (ok) {
      this.sending = false;
      this.pump();
    } else {
      const child = this.child;
      child.stdin.once("drain", () => {
        if (this.child !== child) return;
        this.sending = false;
        this.pump();
      });
    }
  }
  dispose() {
    this.stopping = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.stabilityTimer) {
      clearTimeout(this.stabilityTimer);
      this.stabilityTimer = null;
    }
    if (this.bootWatchdog) {
      clearTimeout(this.bootWatchdog);
      this.bootWatchdog = null;
    }
    if (this.child) {
      const pid = this.child.pid;
      if (process.platform === "win32" && pid !== void 0) {
        const killer = (0, import_node_child_process2.spawn)("taskkill", ["/pid", String(pid), "/T", "/F"], {
          stdio: "ignore"
        });
        killer.on("error", () => {
        });
      } else {
        this.child.kill();
      }
    }
    this.child = null;
    this.sending = false;
    this.queue.length = 0;
  }
  /** Dispose and resolve once the old child process has actually exited. */
  async disposeAndWait(timeoutMs = 2500) {
    const child = this.child;
    this.dispose();
    if (!child || child.exitCode !== null) return;
    await new Promise((resolvePromise) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        child.off("exit", done);
        child.off("error", done);
        resolvePromise();
      };
      const timer = setTimeout(done, timeoutMs);
      child.once("exit", done);
      child.once("error", done);
    });
  }
};

// src/ide/extension-ui-state.ts
var ExtensionUiState = class {
  state = /* @__PURE__ */ new Map();
  record(event) {
    if (event.type !== "extension_ui_request") return;
    const key = event.method === "setStatus" && typeof event.statusKey === "string" ? `status:${event.statusKey}` : event.method === "setWidget" && typeof event.widgetKey === "string" ? `widget:${event.widgetKey}` : event.method === "setTitle" || event.method === "set_editor_text" ? event.method : null;
    if (key) this.state.set(key, { ...event });
  }
  clear() {
    this.state.clear();
  }
  events() {
    return Array.from(this.state.values(), (event) => ({ ...event }));
  }
  statuses() {
    return this.events().filter((event) => event.method === "setStatus").map((event) => ({
      statusKey: event.statusKey,
      // Keep clears as tombstones so a suspended UI can remove stale statuses.
      statusText: typeof event.statusText === "string" ? event.statusText : ""
    }));
  }
};

// src/bridge/cli-flags.ts
var import_node_child_process3 = require("node:child_process");
var import_node_util2 = require("node:util");
var execFileAsync2 = (0, import_node_util2.promisify)(import_node_child_process3.execFile);
function parseAvailableCliFlags(help) {
  const out = help.replace(/\x1b\[[0-9;]*m/g, "");
  const section = out.split("Extension CLI Flags:")[1]?.split(/\n\s*\n/)[0] ?? "";
  const flags = [];
  for (const line of section.split(/\r?\n/)) {
    const match = /^\s*--([a-z0-9-]+)( <value>)?\s+(.+)$/.exec(line.trim());
    if (!match) continue;
    flags.push({
      name: match[1] ?? "",
      type: match[2] ? "string" : "boolean",
      description: match[3] ?? ""
    });
  }
  return flags;
}
function cliFlagArgs(flags) {
  const args = [];
  for (const [name, value] of Object.entries(flags)) {
    if (value === true) args.push(`--${name}`);
    else if (typeof value === "string" && value !== "") args.push(`--${name}`, value);
  }
  return args;
}
async function readPiHelp(piCommand) {
  const direct = resolveDirectNode(piCommand);
  if (direct) {
    const { stdout: stdout2 } = await execFileAsync2(direct.node, [direct.script, "--help"], {
      timeout: 15e3,
      windowsHide: true
    });
    return String(stdout2);
  }
  if (process.platform === "win32") {
    const cmdLine = [piCommand, "--help"].map((arg) => /\s|"/.test(arg) ? `"${arg.replace(/"/g, '""')}"` : arg).join(" ");
    const { stdout: stdout2 } = await execFileAsync2(
      process.env.ComSpec ?? "cmd.exe",
      ["/d", "/s", "/c", `"${cmdLine}"`],
      {
        timeout: 15e3,
        windowsHide: true,
        windowsVerbatimArguments: true
      }
    );
    return String(stdout2);
  }
  const { stdout } = await execFileAsync2(piCommand, ["--help"], { timeout: 15e3 });
  return String(stdout);
}
async function fetchAvailableCliFlags(piCommand, onError) {
  try {
    return parseAvailableCliFlags(await readPiHelp(piCommand));
  } catch (err) {
    onError?.(
      `CLI flag discovery failed: ${err instanceof Error ? err.message : String(err)}`
    );
    return [];
  }
}

// src/bridge/mock-ide.ts
function createMockIde(log) {
  const respond = (send, req, data, error) => {
    if (!req.id) return;
    const res = error ? { id: req.id, ok: false, error } : { id: req.id, ok: true, data };
    send({ channel: "ide", payload: res });
  };
  return {
    handle(req, send) {
      switch (req.type) {
        case "attachSelection": {
          const evt = {
            type: "selection_changed",
            filePath: "/mock/project/src/app.ts",
            workspaceFolder: "/mock/project",
            ranges: [
              {
                text: "const x = 1;",
                selection: {
                  start: { line: 3, character: 0 },
                  end: { line: 3, character: 12 }
                }
              }
            ]
          };
          log("[mock-ide] attachSelection \u2192 selection_changed finto");
          send({ channel: "ide", payload: evt });
          respond(send, req);
          break;
        }
        case "openLocalLink":
        case "openFile":
          log(`[mock-ide] ${req.type} ${req.path} (no-op)`);
          respond(send, req);
          break;
        case "showQuickPick":
          log(`[mock-ide] showQuickPick "${req.title ?? ""}" \u2192 primo item`);
          respond(send, req, req.items[0]);
          break;
        case "showInputBox":
          log(`[mock-ide] showInputBox "${req.title ?? ""}" \u2192 testo mock`);
          respond(send, req, "testo mock da mock-ide");
          break;
        case "showMessage":
          log(`[mock-ide] showMessage [${req.kind ?? "info"}] ${req.message}`);
          respond(send, req);
          break;
        case "clipboardWrite":
          log(`[mock-ide] clipboardWrite (${req.text.length} caratteri)`);
          respond(send, req);
          break;
        case "workspaceInfo":
          log("[mock-ide] workspaceInfo \u2192 cartella finta");
          respond(send, req, { folders: ["/mock/project"], name: "mock-project" });
          break;
        default:
          respond(
            send,
            req,
            void 0,
            `mock-ide: richiesta non supportata: ${req.type}`
          );
      }
    }
  };
}

// src/bridge/config.ts
var import_node_os4 = require("node:os");
var import_node_path7 = require("node:path");
var import_node_fs7 = require("node:fs");

// src/ide/speech-config.ts
var DEFAULT_SPEECH_TO_TEXT_SHORTCUTS = {
  pushToTalk: "Ctrl+Alt+Space",
  toggleToTalk: "Ctrl+Alt+M"
};
var DEFAULT_SPEECH_TO_TEXT_CONFIG = {
  mode: "push-to-talk",
  language: "system",
  allowCloudTranscription: false,
  toggleSilenceMs: 1500,
  shortcuts: { ...DEFAULT_SPEECH_TO_TEXT_SHORTCUTS },
  inputByRuntime: {}
};
var MIN_TOGGLE_SILENCE_MS = 500;
var MAX_TOGGLE_SILENCE_MS = 1e4;
var MAX_DEVICE_ID_LENGTH = 1024;
var MAX_RUNTIME_KEY_LENGTH = 256;
function plainObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
var SHORTCUT_MODIFIER_ORDER = ["Ctrl", "Alt", "Shift", "Meta"];
function validShortcut(value, fallback) {
  if (typeof value !== "string") return fallback;
  const parts = value.split("+").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2 || value.length > 100) return fallback;
  const modifiers = /* @__PURE__ */ new Set();
  let code = "";
  for (const part of parts) {
    const modifier = SHORTCUT_MODIFIER_ORDER.find(
      (candidate) => candidate.toLowerCase() === part.toLowerCase()
    );
    if (modifier) {
      if (modifiers.has(modifier)) return fallback;
      modifiers.add(modifier);
    } else if (!code) {
      code = part;
    } else {
      return fallback;
    }
  }
  if (!code || modifiers.size === 0) return fallback;
  return [
    ...SHORTCUT_MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier)),
    code
  ].join("+");
}
function normalizeInputByRuntime(value) {
  const source = plainObject(value);
  if (!source) return {};
  const result = {};
  for (const [key, device] of Object.entries(source)) {
    if (!key || key.length > MAX_RUNTIME_KEY_LENGTH) continue;
    if (device === "default") {
      result[key] = "default";
    } else if (typeof device === "string" && device.trim().length > 0 && device.length <= MAX_DEVICE_ID_LENGTH) {
      result[key] = device;
    }
  }
  return result;
}
function normalizeSpeechToTextConfig(value) {
  const source = plainObject(value);
  const shortcuts = plainObject(source?.shortcuts);
  const mode = source?.mode === "toggle-to-talk" ? "toggle-to-talk" : "push-to-talk";
  const language = typeof source?.language === "string" && source.language.trim().length > 0 ? source.language.trim() : "system";
  const requestedSilence = typeof source?.toggleSilenceMs === "number" && Number.isFinite(source.toggleSilenceMs) ? Math.round(source.toggleSilenceMs) : DEFAULT_SPEECH_TO_TEXT_CONFIG.toggleSilenceMs;
  return {
    mode,
    language,
    allowCloudTranscription: source?.allowCloudTranscription === true,
    toggleSilenceMs: Math.max(
      MIN_TOGGLE_SILENCE_MS,
      Math.min(MAX_TOGGLE_SILENCE_MS, requestedSilence)
    ),
    shortcuts: {
      pushToTalk: validShortcut(
        shortcuts?.pushToTalk,
        DEFAULT_SPEECH_TO_TEXT_SHORTCUTS.pushToTalk
      ),
      toggleToTalk: validShortcut(
        shortcuts?.toggleToTalk,
        DEFAULT_SPEECH_TO_TEXT_SHORTCUTS.toggleToTalk
      )
    },
    inputByRuntime: normalizeInputByRuntime(source?.inputByRuntime)
  };
}

// src/ide/config-normalize.ts
function normalizePalette(value) {
  return value === "cool" || value === "terminal" || value === "warm" ? value : "warm";
}
var DEFAULT_FONT_SIZE = 14;
var MIN_FONT_SIZE = 10;
var MAX_FONT_SIZE = 24;
function normalizeFontSize(value) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_FONT_SIZE;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(n)));
}
var DEFAULT_THREAD_WIDTH = 56;
var MIN_THREAD_WIDTH = 40;
var MAX_THREAD_WIDTH = 240;
function normalizeThreadWidth(value) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_THREAD_WIDTH;
  return Math.min(MAX_THREAD_WIDTH, Math.max(MIN_THREAD_WIDTH, Math.round(n)));
}
function normalizeTimeFormat(value) {
  return value === "12" ? "12" : "24";
}

// src/bridge/trust.ts
var import_node_os3 = require("node:os");
var import_node_path6 = require("node:path");
var import_node_fs6 = require("node:fs");
function readJson(path) {
  try {
    return JSON.parse((0, import_node_fs6.readFileSync)(path, "utf-8"));
  } catch {
    return null;
  }
}
function trustDir() {
  return (0, import_node_path6.join)((0, import_node_os3.homedir)(), ".pi", "agent");
}
function findTrust(trustFile, workspace) {
  let current = workspace;
  for (; ; ) {
    if (current in trustFile) return trustFile[current] === true;
    const parent = (0, import_node_path6.dirname)(current);
    if (parent === current) return void 0;
    current = parent;
  }
}
function trustParentPath(workspace) {
  const parent = (0, import_node_path6.dirname)(workspace);
  return parent === workspace ? void 0 : parent;
}
function getTrust(workspace, dir = trustDir()) {
  const trustFile = readJson((0, import_node_path6.join)(dir, "trust.json"));
  const settings = readJson((0, import_node_path6.join)(dir, "settings.json"));
  const defaultTrust = settings?.defaultProjectTrust;
  const decision = trustFile ? findTrust(trustFile, workspace) : void 0;
  const status = decision !== void 0 ? decision ? "trusted" : "untrusted" : defaultTrust === "always" ? "trusted" : "untrusted";
  return {
    status,
    workspace,
    parentPath: trustParentPath(workspace),
    options: trustOptions(workspace)
  };
}
function trustOptions(workspace) {
  const options = [{ id: "trust" }];
  if (trustParentPath(workspace) !== void 0) options.push({ id: "trust-parent" });
  options.push(
    { id: "trust-session", sessionOverride: true },
    { id: "untrust" },
    { id: "untrust-session", sessionOverride: false }
  );
  return options;
}
function updatesFor(workspace, id) {
  switch (id) {
    case "trust":
      return [{ path: workspace, decision: true }];
    case "trust-parent": {
      const parent = trustParentPath(workspace);
      return parent ? [
        { path: parent, decision: true },
        { path: workspace, decision: null }
      ] : [];
    }
    case "untrust":
      return [{ path: workspace, decision: false }];
    default:
      return [];
  }
}
function writeTrustUpdates(updates, dir) {
  if (updates.length === 0) return;
  const path = (0, import_node_path6.join)(dir, "trust.json");
  const trustFile = readJson(path) ?? {};
  for (const { path: entry, decision } of updates) {
    if (decision === null) delete trustFile[entry];
    else trustFile[entry] = decision;
  }
  (0, import_node_fs6.mkdirSync)(dir, { recursive: true });
  (0, import_node_fs6.writeFileSync)(path, JSON.stringify(trustFile, null, 2) + "\n");
}
function applyTrustOption(workspace, id, dir = trustDir()) {
  const option = trustOptions(workspace).find((o) => o.id === id);
  if (!option) throw new Error(`unknown trust option: ${id}`);
  if (option.sessionOverride === void 0) {
    writeTrustUpdates(updatesFor(workspace, id), dir);
    return { status: getTrust(workspace, dir).status };
  }
  return {
    status: option.sessionOverride ? "trusted" : "untrusted",
    sessionOverride: option.sessionOverride
  };
}
function trustOverrideArgs(override) {
  if (override === void 0) return [];
  return [override ? "--approve" : "--no-approve"];
}
var TrustRuntime = class {
  workspacePath;
  dir;
  pendingOverride;
  appliedOverride;
  launchStatus;
  restartPending = false;
  constructor(workspace, dir = trustDir()) {
    this.workspacePath = workspace;
    this.dir = dir;
    this.launchStatus = getTrust(workspace, dir).status;
  }
  setWorkspace(workspace) {
    this.workspacePath = workspace;
    this.launchStatus = getTrust(workspace, this.dir).status;
  }
  /** args for the pi process about to be launched (empty when nothing is pending) */
  launchArgs() {
    return trustOverrideArgs(this.pendingOverride);
  }
  /** called right after pi was (re)launched: the pending change is now live */
  onLaunched() {
    const override = this.pendingOverride;
    this.launchStatus = override === void 0 ? getTrust(this.workspacePath, this.dir).status : override ? "trusted" : "untrusted";
    this.appliedOverride = override;
    this.pendingOverride = void 0;
    this.restartPending = false;
  }
  /** status the running pi process was launched with */
  status() {
    return this.launchStatus;
  }
  /** whether the running process loads the protected project resources */
  isTrusted() {
    return this.launchStatus === "trusted";
  }
  result() {
    return {
      ...getTrust(this.workspacePath, this.dir),
      status: this.launchStatus,
      pendingRestart: this.restartPending,
      sessionOnly: this.appliedOverride !== void 0
    };
  }
  /** Applies one option of the prompt. `result().pendingRestart` tells whether
   *  a pi restart is required for it to take effect. */
  apply(id) {
    const before = this.launchStatus;
    const applied = applyTrustOption(this.workspacePath, id, this.dir);
    this.pendingOverride = applied.sessionOverride;
    this.restartPending = applied.status !== before;
    if (!this.restartPending) this.pendingOverride = void 0;
    return this.result();
  }
};

// src/bridge/config.ts
var DEFAULT_CONFIG = {
  theme: "dark",
  quickPhrases: [],
  openWorkspaces: [],
  promptTemplates: [],
  palette: "warm",
  fontSize: 14,
  threadWidth: 56,
  historyLimit: 120,
  statsBarPosition: "above",
  timeFormat: "24",
  agenticThinking: false,
  allowRemoteNpmUpdates: false,
  dangerouslyAllowAllNpmScripts: false,
  speechToText: { ...DEFAULT_SPEECH_TO_TEXT_CONFIG }
};
var DEFAULT_COMPACTION = {
  enabled: true,
  reserveTokens: 16384,
  keepRecentTokens: 2e4
};
function readCompactionSettings() {
  try {
    const raw = (0, import_node_fs7.readFileSync)((0, import_node_path7.join)((0, import_node_os4.homedir)(), ".pi", "config.json"), "utf8");
    const conf = JSON.parse(raw);
    return {
      enabled: conf.compaction?.enabled ?? DEFAULT_COMPACTION.enabled,
      reserveTokens: conf.compaction?.reserveTokens ?? DEFAULT_COMPACTION.reserveTokens,
      keepRecentTokens: conf.compaction?.keepRecentTokens ?? DEFAULT_COMPACTION.keepRecentTokens
    };
  } catch {
    return { ...DEFAULT_COMPACTION };
  }
}
function readHideThinkingBlock(path) {
  try {
    const parsed = JSON.parse((0, import_node_fs7.readFileSync)(path, "utf8"));
    return typeof parsed.hideThinkingBlock === "boolean" ? parsed.hideThinkingBlock : void 0;
  } catch {
    return void 0;
  }
}
function readThinkingSettings(workspace, agentDir2 = (0, import_node_path7.join)((0, import_node_os4.homedir)(), ".pi", "agent")) {
  let hideThinkingBlock = readHideThinkingBlock((0, import_node_path7.join)(agentDir2, "settings.json")) ?? false;
  if (workspace && getTrust(workspace, agentDir2).status === "trusted") {
    hideThinkingBlock = readHideThinkingBlock((0, import_node_path7.join)(workspace, ".pi", "settings.json")) ?? hideThinkingBlock;
  }
  return { hideThinkingBlock };
}
function normalizeStringList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((entry) => typeof entry === "string").map((entry) => entry.trim()).filter(Boolean);
}
function normalizeQuickPhrases(value) {
  if (!Array.isArray(value)) return [...DEFAULT_CONFIG.quickPhrases ?? []];
  return value.filter((entry) => typeof entry === "string").map((entry) => entry.trim()).filter(Boolean);
}
function normalizePromptTemplates(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry;
    if (typeof raw.id !== "string" || typeof raw.prompt !== "string") continue;
    if (typeof raw.title !== "string") continue;
    out.push({
      id: raw.id,
      title: raw.title,
      prompt: raw.prompt,
      ...typeof raw.icon === "string" ? { icon: raw.icon } : {},
      ...typeof raw.desc === "string" ? { desc: raw.desc } : {},
      ...typeof raw.command === "string" ? { command: raw.command } : {},
      ...raw.hidden === true ? { hidden: true } : {}
    });
  }
  return out;
}
function userConfigDir(platform = process.platform) {
  const home = (0, import_node_os4.homedir)();
  switch (platform) {
    case "win32": {
      const windowsHome = process.env.USERPROFILE ?? home;
      return process.env.APPDATA ? import_node_path7.win32.join(process.env.APPDATA, "pi-webview") : import_node_path7.win32.join(windowsHome, "AppData", "Roaming", "pi-webview");
    }
    case "darwin":
      return import_node_path7.posix.join(
        process.env.HOME ?? home,
        "Library",
        "Application Support",
        "pi-webview"
      );
    default:
      return process.env.XDG_CONFIG_HOME ? import_node_path7.posix.join(process.env.XDG_CONFIG_HOME, "pi-webview") : import_node_path7.posix.join(process.env.HOME ?? home, ".config", "pi-webview");
  }
}
var ConfigStore = class {
  config;
  dir;
  constructor(dir = userConfigDir()) {
    this.dir = dir;
    this.config = this.read();
  }
  configPath() {
    return (0, import_node_path7.join)(this.dir, "config.json");
  }
  normalize(config) {
    return {
      ...config,
      palette: normalizePalette(config.palette),
      fontSize: normalizeFontSize(config.fontSize),
      threadWidth: normalizeThreadWidth(config.threadWidth),
      quickPhrases: normalizeQuickPhrases(config.quickPhrases),
      openWorkspaces: normalizeStringList(config.openWorkspaces),
      promptTemplates: normalizePromptTemplates(config.promptTemplates),
      timeFormat: normalizeTimeFormat(config.timeFormat),
      speechToText: normalizeSpeechToTextConfig(config.speechToText)
    };
  }
  read() {
    try {
      const raw = (0, import_node_fs7.readFileSync)(this.configPath(), "utf-8");
      const parsed = JSON.parse(raw);
      delete parsed.hiddenWorkspaces;
      return this.normalize({ ...DEFAULT_CONFIG, ...parsed });
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }
  get() {
    return { ...this.config };
  }
  patch(patch) {
    this.config = this.normalize({ ...this.config, ...patch });
    this.write();
    return this.get();
  }
  write() {
    (0, import_node_fs7.mkdirSync)(this.dir, { recursive: true });
    const tmp = this.configPath() + ".tmp";
    (0, import_node_fs7.writeFileSync)(tmp, JSON.stringify(this.config, null, 2) + "\n");
    (0, import_node_fs7.renameSync)(tmp, this.configPath());
  }
};

// src/bridge/persistent-session.ts
var REMOTE_IDLE_MS = 60 * 6e4;
var PersistentSession = class {
  connected = true;
  expiry;
  expire;
  agent = false;
  compacting = false;
  stream = [];
  tools = /* @__PURE__ */ new Map();
  toolStarts = /* @__PURE__ */ new Map();
  toolUpdates = /* @__PURE__ */ new Map();
  queue;
  question;
  questionDeadline = 0;
  agentStartedAt;
  waitStartedAt;
  compactionStartedAt;
  streamStartedAt;
  thinkingStartedAt;
  thinkingEndedAt;
  constructor(expire) {
    this.expire = expire;
  }
  attach() {
    this.connected = true;
    clearTimeout(this.expiry);
    this.expiry = void 0;
  }
  detach() {
    if (!this.connected) return;
    this.connected = false;
    this.updateExpiry();
  }
  updateExpiry() {
    clearTimeout(this.expiry);
    this.expiry = void 0;
    if (!this.connected && !this.agent && !this.compacting) {
      this.expiry = setTimeout(this.expire, REMOTE_IDLE_MS);
    }
  }
  clearClock() {
    this.agentStartedAt = void 0;
    this.waitStartedAt = void 0;
    this.compactionStartedAt = void 0;
    this.streamStartedAt = void 0;
    this.thinkingStartedAt = void 0;
    this.thinkingEndedAt = void 0;
  }
  reset() {
    this.agent = this.compacting = false;
    this.tools.clear();
    this.toolStarts.clear();
    this.toolUpdates.clear();
    this.stream = [];
    this.question = this.queue = void 0;
    this.clearClock();
    this.updateExpiry();
  }
  dispose() {
    clearTimeout(this.expiry);
  }
  /** Runtime status for the bridge-wide session pool/sidebar indicator. */
  runtimeStatus() {
    if (this.compacting) return "compacting";
    if (this.agent) return "working";
    return "idle";
  }
  busy() {
    return this.agent || this.compacting;
  }
  hasPendingQuestion() {
    return !!this.question && Date.now() < this.questionDeadline;
  }
  answered(id) {
    if (this.question?.id === id) this.question = void 0;
  }
  record(event) {
    const now = Date.now();
    switch (event.type) {
      case "agent_start":
        this.agent = true;
        this.agentStartedAt ??= now;
        this.waitStartedAt = now;
        this.updateExpiry();
        break;
      case "turn_start":
        this.agent = true;
        this.agentStartedAt ??= now;
        this.waitStartedAt = now;
        this.thinkingStartedAt = void 0;
        this.thinkingEndedAt = void 0;
        this.updateExpiry();
        break;
      case "agent_settled":
        this.agent = false;
        this.stream = [];
        this.tools.clear();
        this.toolStarts.clear();
        this.toolUpdates.clear();
        this.question = void 0;
        this.waitStartedAt = void 0;
        this.agentStartedAt = void 0;
        this.streamStartedAt = void 0;
        this.thinkingStartedAt = void 0;
        this.thinkingEndedAt = void 0;
        this.updateExpiry();
        break;
      case "compaction_start":
      case "compaction_end":
        this.compacting = event.type === "compaction_start";
        this.compactionStartedAt = event.type === "compaction_start" ? now : void 0;
        this.updateExpiry();
        break;
      case "message_start": {
        const role = event.message?.role;
        if (role === "assistant") {
          this.stream = [event];
          this.streamStartedAt = now;
          this.thinkingStartedAt = void 0;
          this.thinkingEndedAt = void 0;
        } else if (role === "user" && this.agent) {
          this.waitStartedAt = now;
        }
        if (!this.agent) this.updateExpiry();
        break;
      }
      case "message_update": {
        const delta = event.assistantMessageEvent;
        const type = delta?.type;
        if (type === "thinking_start" || type === "thinking_delta") {
          if (this.thinkingStartedAt === void 0) {
            const waitingElapsed = this.waitStartedAt !== void 0 ? now - this.waitStartedAt : 0;
            this.thinkingStartedAt = this.waitStartedAt !== void 0 && waitingElapsed >= 1e3 ? this.waitStartedAt : now;
          }
          if (type === "thinking_delta") this.thinkingEndedAt = void 0;
        } else if (type === "text_delta") {
          if (this.thinkingStartedAt !== void 0 && this.thinkingEndedAt === void 0)
            this.thinkingEndedAt = now;
          this.waitStartedAt = now;
        } else if (type === "toolcall_start" || type === "toolcall_delta") {
          if (this.thinkingStartedAt !== void 0 && this.thinkingEndedAt === void 0)
            this.thinkingEndedAt = now;
        }
        if (this.stream.length) appendDelta(this.stream, event);
        break;
      }
      case "message_end": {
        const role = event.message?.role;
        if (role === "assistant") {
          this.stream = [];
          this.streamStartedAt = void 0;
          this.thinkingStartedAt = void 0;
          this.thinkingEndedAt = void 0;
          if (this.agent) this.waitStartedAt = now;
        }
        break;
      }
      case "tool_execution_start":
        if (typeof event.toolCallId === "string") {
          this.tools.set(event.toolCallId, {
            type: event.type,
            toolCallId: event.toolCallId
          });
          this.toolStarts.set(event.toolCallId, now);
        }
        break;
      case "tool_execution_update":
        if (typeof event.toolCallId === "string") {
          const updates = this.toolUpdates.get(event.toolCallId) ?? [];
          updates.push(event);
          if (updates.length > 200) updates.shift();
          this.toolUpdates.set(event.toolCallId, updates);
        }
        break;
      case "tool_execution_end":
        if (typeof event.toolCallId === "string") {
          this.tools.delete(event.toolCallId);
          this.toolStarts.delete(event.toolCallId);
          this.toolUpdates.delete(event.toolCallId);
        }
        break;
      case "queue_update":
        this.queue = event;
        break;
      case "extension_ui_request":
        if (["confirm", "input", "select", "editor"].includes(String(event.method))) {
          this.question = event;
          this.questionDeadline = typeof event.timeout === "number" && event.timeout > 0 ? Date.now() + event.timeout : Infinity;
        }
        break;
    }
  }
  /** Taken synchronously at the exact get_messages response boundary. */
  snapshot() {
    const events = [];
    if (this.agent) events.push({ type: "agent_start" });
    if (this.compacting) events.push({ type: "compaction_start" });
    if (this.queue) events.push(this.queue);
    for (const tool of this.tools.values()) {
      events.push(tool);
      if (typeof tool.toolCallId === "string") {
        for (const update of this.toolUpdates.get(tool.toolCallId) ?? []) {
          events.push(update);
        }
      }
    }
    for (const event of this.stream) events.push(event);
    if (this.question && Date.now() < this.questionDeadline) events.push(this.question);
    return events;
  }
  /** Absolute timestamps for reconstructing live timers after a view switch. */
  clock() {
    const toolStartedAt = {};
    for (const [id, startedAt] of this.toolStarts) toolStartedAt[id] = startedAt;
    const clock = {
      ...this.agentStartedAt !== void 0 ? { agentStartedAt: this.agentStartedAt } : {},
      ...this.waitStartedAt !== void 0 ? { waitStartedAt: this.waitStartedAt } : {},
      ...this.compactionStartedAt !== void 0 ? { compactionStartedAt: this.compactionStartedAt } : {},
      ...this.streamStartedAt !== void 0 ? { streamStartedAt: this.streamStartedAt } : {},
      ...this.thinkingStartedAt !== void 0 ? { thinkingStartedAt: this.thinkingStartedAt } : {},
      ...this.thinkingEndedAt !== void 0 ? { thinkingEndedAt: this.thinkingEndedAt } : {},
      ...Object.keys(toolStartedAt).length > 0 ? { toolStartedAt } : {}
    };
    return clock;
  }
};
function appendDelta(stream, event) {
  const delta = event.assistantMessageEvent;
  if (!delta || delta.type === "text_end" || delta.type === "text_start" || delta.type === "thinking_start")
    return;
  const previous = stream.at(-1)?.assistantMessageEvent;
  if (previous?.type === delta.type && previous.contentIndex === delta.contentIndex && typeof previous.delta === "string" && typeof delta.delta === "string") {
    previous.delta += delta.delta;
    return;
  }
  stream.push({ type: "message_update", assistantMessageEvent: { ...delta } });
}

// src/bridge/workspace-files.ts
var import_node_fs8 = require("node:fs");
var import_node_path8 = require("node:path");
var IMAGE_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml"
};
var TEXT_EXTENSIONS = /* @__PURE__ */ new Set([
  ".txt",
  ".md",
  ".markdown",
  ".json",
  ".jsonc",
  ".jsonl",
  ".yaml",
  ".yml",
  ".toml",
  ".ini",
  ".cfg",
  ".conf",
  ".env",
  ".sh",
  ".bash",
  ".zsh",
  ".fish",
  ".ps1",
  ".bat",
  ".cmd",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".mts",
  ".cts",
  ".tsx",
  ".vue",
  ".svelte",
  ".py",
  ".rb",
  ".go",
  ".rs",
  ".java",
  ".kt",
  ".kts",
  ".c",
  ".h",
  ".cc",
  ".cpp",
  ".hpp",
  ".cs",
  ".php",
  ".lua",
  ".pl",
  ".sql",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".sass",
  ".less",
  ".xml",
  ".svg",
  ".gitignore",
  ".dockerfile",
  ".log",
  ".diff",
  ".patch",
  ".csv",
  ".tsv"
]);
var MAX_TEXT_BYTES = 15e5;
var MAX_IMAGE_BYTES = 8e6;
function isInsideWorkspace(target, workspace) {
  const root = (0, import_node_path8.resolve)(workspace);
  const resolved = (0, import_node_path8.resolve)(target);
  if (resolved !== root && !resolved.startsWith(root + import_node_path8.sep)) return false;
  try {
    const realRoot = (0, import_node_fs8.realpathSync)(root);
    const realTarget = (0, import_node_fs8.realpathSync)(resolved);
    return realTarget === realRoot || realTarget.startsWith(realRoot + import_node_path8.sep);
  } catch {
    return true;
  }
}
function listWorkspaceDirectory(folder, workspace) {
  const target = (0, import_node_path8.resolve)(workspace, folder || ".");
  if (!isInsideWorkspace(target, workspace)) throw new Error("path outside workspace");
  const entries = [];
  for (const dirent of (0, import_node_fs8.readdirSync)(target, { withFileTypes: true })) {
    if (dirent.name === ".git" || dirent.name === "node_modules") continue;
    const full = (0, import_node_path8.join)(target, dirent.name);
    if (dirent.isDirectory()) {
      entries.push({ name: dirent.name, path: full, type: "dir" });
    } else if (dirent.isFile()) {
      let size;
      try {
        size = (0, import_node_fs8.statSync)(full).size;
      } catch {
        size = void 0;
      }
      entries.push({ name: dirent.name, path: full, type: "file", ...size !== void 0 ? { size } : {} });
    }
  }
  entries.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return { path: target, entries };
}
function readPrefix(path, maxBytes) {
  const fd = (0, import_node_fs8.openSync)(path, "r");
  try {
    const limit = Math.max(0, Math.floor(maxBytes));
    const buffer = Buffer.allocUnsafe(limit);
    let offset = 0;
    while (offset < limit) {
      const bytes = (0, import_node_fs8.readSync)(fd, buffer, offset, limit - offset, offset);
      if (bytes <= 0) break;
      offset += bytes;
    }
    return offset === limit ? buffer : buffer.subarray(0, offset);
  } finally {
    (0, import_node_fs8.closeSync)(fd);
  }
}
function readWorkspaceFile(file, workspace) {
  const target = (0, import_node_path8.resolve)(workspace, file || "");
  if (!isInsideWorkspace(target, workspace)) throw new Error("path outside workspace");
  const st = (0, import_node_fs8.statSync)(target);
  if (!st.isFile()) throw new Error("not a file");
  const ext = (0, import_node_path8.extname)(target).toLowerCase();
  const name = target.split(/[\\/]/).pop() ?? target;
  const imageMime = IMAGE_MIME[ext];
  if (imageMime && st.size <= MAX_IMAGE_BYTES) {
    const data = (0, import_node_fs8.readFileSync)(target);
    return {
      path: target,
      name,
      kind: "image",
      size: st.size,
      mime: imageMime,
      dataUrl: `data:${imageMime};base64,${data.toString("base64")}`
    };
  }
  const binary = readPrefix(target, 8192).includes(0);
  if (binary || !TEXT_EXTENSIONS.has(ext) && ext !== "") {
    return { path: target, name, kind: "binary", size: st.size };
  }
  const truncated = st.size > MAX_TEXT_BYTES;
  const slice = readPrefix(target, Math.min(st.size, MAX_TEXT_BYTES));
  return {
    path: target,
    name,
    kind: "text",
    size: st.size,
    content: slice.toString("utf8"),
    ...truncated ? { truncated: true } : {},
    ...ext === ".md" || ext === ".markdown" ? { markdown: true } : {}
  };
}

// src/bridge/pi-settings.ts
var import_node_os5 = require("node:os");
var import_node_path9 = require("node:path");
var import_node_fs9 = require("node:fs");
function defaultAgentDir(env = process.env) {
  return env.PI_AGENT_DIR ?? (0, import_node_path9.join)((0, import_node_os5.homedir)(), ".pi", "agent");
}
function globalSettingsPath(ctx) {
  return (0, import_node_path9.join)(ctx.agentDir ?? defaultAgentDir(), "settings.json");
}
function projectSettingsPath(ctx) {
  return ctx.workspace ? (0, import_node_path9.join)(ctx.workspace, ".pi", "settings.json") : null;
}
function readJson2(path) {
  try {
    return JSON.parse((0, import_node_fs9.readFileSync)(path, "utf8"));
  } catch {
    return null;
  }
}
var DEFS = [
  {
    key: "defaultModel",
    label: "piSettingDefaultModel",
    description: "piSettingDefaultModelDesc",
    group: "piSettingsGroupNewSessions",
    type: "model",
    source: "pi-settings-file",
    scope: "both",
    propagation: "restart"
  },
  {
    key: "defaultThinkingLevel",
    label: "piSettingDefaultThinkingLevel",
    description: "piSettingDefaultThinkingLevelDesc",
    group: "piSettingsGroupNewSessions",
    type: "enum",
    source: "pi-settings-file",
    scope: "both",
    propagation: "restart",
    options: [
      { value: "off", label: "levelOff" },
      { value: "minimal", label: "levelMinimal" },
      { value: "low", label: "levelLow" },
      { value: "medium", label: "levelMedium" },
      { value: "high", label: "levelHigh" },
      { value: "xhigh", label: "levelXHigh" },
      { value: "max", label: "levelMax" }
    ]
  },
  {
    key: "hideThinkingBlock",
    label: "piSettingHideThinkingBlock",
    description: "piSettingHideThinkingBlockDesc",
    type: "boolean",
    source: "pi-settings-file",
    scope: "both",
    propagation: "restart"
  },
  {
    key: "steeringMode",
    label: "piSettingSteeringMode",
    type: "enum",
    source: "pi-rpc",
    scope: "session",
    options: [
      { value: "one-at-a-time", label: "piSettingModeOptOneAtATime" },
      { value: "all", label: "piSettingModeOptAll" }
    ]
  },
  {
    key: "followUpMode",
    label: "piSettingFollowUpMode",
    type: "enum",
    source: "pi-rpc",
    scope: "session",
    options: [
      { value: "one-at-a-time", label: "piSettingModeOptOneAtATime" },
      { value: "all", label: "piSettingModeOptAll" }
    ]
  },
  {
    key: "autoCompaction",
    label: "piSettingAutoCompaction",
    type: "boolean",
    source: "pi-rpc",
    scope: "session"
  }
];
function readSettingValue(ctx, def) {
  const project = ctx.workspaceTrusted ? readJson2(projectSettingsPath(ctx) ?? "") : null;
  const global = readJson2(globalSettingsPath(ctx));
  if (def.type === "model") {
    const provider = project?.defaultProvider ?? global?.defaultProvider;
    const id = project?.defaultModel ?? global?.defaultModel;
    if (typeof provider !== "string" || typeof id !== "string") return void 0;
    return { provider, id };
  }
  if (project && project[def.key] !== void 0) return project[def.key];
  if (global && global[def.key] !== void 0) return global[def.key];
  return void 0;
}
function validate(def, value) {
  switch (def.type) {
    case "boolean":
      return typeof value === "boolean" ? { ok: true } : { ok: false, error: `expected boolean, got ${typeof value}` };
    case "number":
      if (typeof value !== "number") {
        return { ok: false, error: `expected number, got ${typeof value}` };
      }
      if (def.min !== void 0 && value < def.min) {
        return { ok: false, error: `below min ${def.min}` };
      }
      if (def.max !== void 0 && value > def.max) {
        return { ok: false, error: `above max ${def.max}` };
      }
      return { ok: true };
    case "enum":
      return def.options?.some((o) => o.value === value) ? { ok: true } : { ok: false, error: `invalid enum value: ${String(value)}` };
    case "string":
      return typeof value === "string" ? { ok: true } : { ok: false, error: `expected string, got ${typeof value}` };
    case "model": {
      const model = value;
      return model && typeof model.provider === "string" && model.provider.length > 0 && typeof model.id === "string" && model.id.length > 0 ? { ok: true } : { ok: false, error: "expected model { provider, id }" };
    }
  }
}
function defaultWriteScope(def, ctx) {
  if (def.scope === "global") return "global";
  if (def.scope === "project") return "project";
  return ctx.workspaceTrusted && ctx.workspace ? "project" : "global";
}
function withSettingsLock(path, fn) {
  (0, import_node_fs9.mkdirSync)((0, import_node_path9.dirname)(path), { recursive: true });
  const lockPath2 = `${path}.lock`;
  let acquired = false;
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      (0, import_node_fs9.mkdirSync)(lockPath2);
      acquired = true;
      break;
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
      if (code !== "EEXIST" || attempt === 9) throw error;
      const until = Date.now() + 20;
      while (Date.now() < until) {
      }
    }
  }
  if (!acquired) throw new Error("failed to acquire settings lock");
  try {
    return fn();
  } finally {
    (0, import_node_fs9.rmSync)(lockPath2, { recursive: true, force: true });
  }
}
function atomicWriteJson(path, obj) {
  const tmp = `${path}.${process.pid}.tmp`;
  (0, import_node_fs9.writeFileSync)(tmp, `${JSON.stringify(obj, null, 2)}
`, "utf8");
  (0, import_node_fs9.renameSync)(tmp, path);
}
function buildSetting(def, ctx) {
  const setting = {
    key: def.key,
    label: def.label,
    type: def.type,
    writable: def.writable ?? true,
    source: def.source,
    scope: def.scope
  };
  if (def.description) setting.description = def.description;
  if (def.group) setting.group = def.group;
  if (def.options) setting.options = def.options;
  if (def.min !== void 0) setting.min = def.min;
  if (def.max !== void 0) setting.max = def.max;
  if (def.step !== void 0) setting.step = def.step;
  if (def.propagation) setting.propagation = def.propagation;
  if (def.source === "pi-settings-file") {
    setting.value = readSettingValue(ctx, def);
  }
  return setting;
}
function getPiSettings(ctx, key) {
  const settings = DEFS.filter((d) => !key || d.key === key).map(
    (d) => buildSetting(d, ctx)
  );
  return {
    settings,
    workspace: ctx.workspace,
    workspaceTrusted: ctx.workspaceTrusted
  };
}
function readDefaultModelSetting(ctx) {
  const def = DEFS.find((d) => d.key === "defaultModel");
  if (!def) return void 0;
  const value = readSettingValue(ctx, def);
  if (!value || typeof value !== "object") return void 0;
  const model = value;
  return typeof model.provider === "string" && typeof model.id === "string" ? { provider: model.provider, id: model.id } : void 0;
}
function settingPatch(def, value) {
  if (def.type === "model") {
    const model = value;
    return { defaultProvider: model.provider, defaultModel: model.id };
  }
  return { [def.key]: value };
}
function setPiSettingsFile(changes, ctx) {
  const writes = /* @__PURE__ */ new Map();
  for (const change of changes) {
    const def = DEFS.find((d) => d.key === change.key);
    if (!def || def.source !== "pi-settings-file") {
      return { ok: false, error: `unknown file-backed setting: ${change.key}` };
    }
    const valid = validate(def, change.value);
    if (!valid.ok) return { ok: false, error: `${change.key}: ${valid.error}` };
    const scope = change.scope ?? defaultWriteScope(def, ctx);
    if (scope === "project") {
      if (!ctx.workspace) {
        return { ok: false, error: "no workspace: cannot write a project override" };
      }
      if (!ctx.workspaceTrusted) {
        return {
          ok: false,
          error: "workspace not trusted: project overrides are disabled (like pi.dev)"
        };
      }
    }
    const path = scope === "project" ? projectSettingsPath(ctx) : globalSettingsPath(ctx);
    if (!path) return { ok: false, error: "no target file" };
    writes.set(path, { ...writes.get(path) ?? {}, ...settingPatch(def, change.value) });
  }
  try {
    for (const [path, patch] of writes) {
      withSettingsLock(path, () => {
        const current = readJson2(path) ?? {};
        atomicWriteJson(path, { ...current, ...patch });
      });
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function setPiSettingFile(key, value, ctx) {
  return setPiSettingsFile(
    [{ key, value, ...ctx.scope ? { scope: ctx.scope } : {} }],
    ctx
  );
}

// src/bridge/startup-info.ts
var import_node_os6 = require("node:os");
var import_node_path10 = require("node:path");
var import_node_fs10 = require("node:fs");
var startupDir = () => (0, import_node_path10.join)((0, import_node_os6.homedir)(), ".pi", "pi-webview");
function startupInfoFile(pid) {
  return (0, import_node_path10.join)(startupDir(), `startup-info-${pid ?? process.pid}.json`);
}
function readStartupInfo(pid) {
  try {
    const data = JSON.parse((0, import_node_fs10.readFileSync)(startupInfoFile(pid), "utf8"));
    if (typeof data !== "object" || data === null) return null;
    const info = data;
    if (!Array.isArray(info.contextFiles) || !Array.isArray(info.skills) || !Array.isArray(info.extensions)) {
      return null;
    }
    const ua = info.updateAvailable;
    let updateAvailable;
    if (ua !== void 0 && ua !== null && typeof ua === "object") {
      const coreRaw = ua.core;
      let core = null;
      if (coreRaw !== null && coreRaw !== void 0 && typeof coreRaw === "object" && typeof coreRaw.current === "string" && typeof coreRaw.latest === "string") {
        core = {
          current: coreRaw.current,
          latest: coreRaw.latest
        };
      }
      const extRaw = ua.extensions;
      const extensions = Array.isArray(extRaw) ? extRaw.filter(
        (e) => e !== null && typeof e === "object" && typeof e.name === "string" && typeof e.current === "string" && typeof e.latest === "string"
      ).map((e) => ({ name: e.name, current: e.current, latest: e.latest })) : [];
      updateAvailable = { core, extensions };
    }
    const checkedAt = info.updateCheckedAt;
    const updateCheckedAt = typeof checkedAt === "number" ? checkedAt : void 0;
    return {
      contextFiles: info.contextFiles,
      skills: info.skills,
      extensions: info.extensions,
      updateAvailable,
      updateCheckedAt
    };
  } catch {
    return null;
  }
}

// src/bridge/attachments.ts
var import_node_os7 = require("node:os");
var import_node_path11 = require("node:path");
var import_node_fs11 = require("node:fs");
var import_node_crypto2 = require("node:crypto");
function attachmentsDir() {
  return (0, import_node_path11.join)((0, import_node_os7.tmpdir)(), "pi-webview-attachments");
}
function saveAttachment(name, mimeType, dataBase64, dir = attachmentsDir()) {
  const safe = (0, import_node_path11.basename)(name).replace(/[^\w.\- ]+/g, "_") || "allegato";
  const file = `${Date.now()}-${(0, import_node_crypto2.randomBytes)(4).toString("hex")}-${safe}`;
  (0, import_node_fs11.mkdirSync)(dir, { recursive: true });
  const path = (0, import_node_path11.join)(dir, file);
  (0, import_node_fs11.writeFileSync)(path, Buffer.from(dataBase64, "base64"));
  return { path, ...mimeType ? { mimeType } : {} };
}
function pathExists(path) {
  try {
    return (0, import_node_fs11.existsSync)(path);
  } catch {
    return false;
  }
}
var MIME_BY_EXT = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".bmp": "image/bmp",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".json": "application/json",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".cjs": "text/javascript",
  ".ts": "text/typescript",
  ".tsx": "text/typescript",
  ".html": "text/html",
  ".css": "text/css",
  ".csv": "text/csv",
  ".log": "text/plain",
  ".xml": "application/xml",
  ".yaml": "application/yaml",
  ".yml": "application/yaml",
  ".zip": "application/zip"
};
function mimeFromPath(path) {
  return MIME_BY_EXT[(0, import_node_path11.extname)(path).toLowerCase()] ?? "application/octet-stream";
}
var MAX_IMAGE_BASE64_BYTES = 5 * 1024 * 1024;
function attachFromPath(path, dir = attachmentsDir()) {
  let stat2;
  try {
    stat2 = (0, import_node_fs11.statSync)(path);
  } catch {
    throw new Error(`file not found: ${path}`);
  }
  if (!stat2.isFile()) throw new Error(`not a file: ${path}`);
  const name = (0, import_node_path11.basename)(path);
  const safe = name.replace(/[^\w.\- ]+/g, "_") || "allegato";
  const file = `${Date.now()}-${(0, import_node_crypto2.randomBytes)(4).toString("hex")}-${safe}`;
  (0, import_node_fs11.mkdirSync)(dir, { recursive: true });
  const out = (0, import_node_path11.join)(dir, file);
  (0, import_node_fs11.copyFileSync)(path, out);
  const mimeType = mimeFromPath(path);
  const res = {
    path: out,
    name,
    mimeType
  };
  if (mimeType.startsWith("image/") && stat2.size <= MAX_IMAGE_BASE64_BYTES) {
    res.dataBase64 = (0, import_node_fs11.readFileSync)(out).toString("base64");
  }
  return res;
}

// src/bridge/balance.ts
var import_node_path12 = require("node:path");
var import_node_os8 = require("node:os");
var import_node_fs12 = require("node:fs");
var VENDORS = [
  {
    hosts: ["deepseek.com"],
    endpoint: (base) => `${base.origin}/user/balance`,
    parse: (payload) => {
      const infos = payload?.balance_infos;
      if (!Array.isArray(infos)) return null;
      const info = infos.find((i) => i?.currency === "USD") ?? infos[0];
      const balance = Number(info?.total_balance);
      if (!info?.currency || !Number.isFinite(balance)) return null;
      return { currency: info.currency, balance };
    }
  },
  {
    hosts: ["openrouter.ai"],
    endpoint: (base) => `${base.origin}/api/v1/credits`,
    parse: (payload) => {
      const data = payload?.data;
      if (!data) return null;
      const remaining = numberOrNull(data.remaining_credits);
      if (remaining !== null) return { currency: "USD", balance: remaining };
      const total = numberOrNull(data.total_credits);
      const usage = numberOrNull(data.total_usage);
      if (total === null || usage === null) return null;
      return { currency: "USD", balance: total - usage };
    }
  }
];
function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function agentDir() {
  return process.env.PI_AGENT_DIR ?? (0, import_node_path12.join)((0, import_node_os8.homedir)(), ".pi", "agent");
}
function readJsonObject(file) {
  try {
    if (!(0, import_node_fs12.existsSync)(file)) return null;
    const parsed = JSON.parse((0, import_node_fs12.readFileSync)(file, "utf-8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
function modelsProvider(provider) {
  const models = readJsonObject((0, import_node_path12.join)(agentDir(), "models.json"));
  const providers = models?.providers;
  if (!providers || typeof providers !== "object") return null;
  const entry = providers[provider];
  return entry && typeof entry === "object" ? entry : null;
}
function expandEnv(value) {
  const expanded = value.replace(
    /\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g,
    (_match, braced, bare) => process.env[braced ?? bare] ?? ""
  );
  return expanded.trim().length > 0 ? expanded : null;
}
function readApiKey(provider) {
  const auth = readJsonObject((0, import_node_path12.join)(agentDir(), "auth.json"));
  const stored = auth?.[provider]?.key;
  if (typeof stored === "string" && stored.length > 0) return stored;
  const configured = modelsProvider(provider)?.apiKey;
  if (typeof configured === "string" && configured.length > 0 && !configured.startsWith("!")) {
    return expandEnv(configured);
  }
  return null;
}
function configuredBaseUrl(provider) {
  const baseUrl = modelsProvider(provider)?.baseUrl;
  return typeof baseUrl === "string" ? baseUrl : void 0;
}
function parseBaseUrl(raw) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}
function vendorForHost(hostname) {
  const host = hostname.toLowerCase();
  return VENDORS.find(
    (vendor) => vendor.hosts.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
  ) ?? null;
}
function resolveBalanceTarget(provider, baseUrl) {
  const base = parseBaseUrl(baseUrl) ?? parseBaseUrl(configuredBaseUrl(provider));
  if (!base) return null;
  const vendor = vendorForHost(base.hostname);
  if (!vendor) return null;
  const key = readApiKey(provider);
  if (!key) return null;
  return { url: vendor.endpoint(base), key, parse: vendor.parse };
}
async function fetchProviderBalance(provider, baseUrl) {
  const target = resolveBalanceTarget(provider, baseUrl);
  if (!target) return null;
  try {
    const res = await fetch(target.url, {
      headers: { Authorization: `Bearer ${target.key}`, Accept: "application/json" }
    });
    if (!res.ok) return null;
    return target.parse(await res.json());
  } catch {
    return null;
  }
}

// src/bridge/open-file.ts
var import_node_child_process4 = require("node:child_process");
var import_promises = require("node:fs/promises");
var import_node_fs13 = require("node:fs");
var import_node_os9 = require("node:os");
var import_node_path13 = require("node:path");

// src/ide/local-link.ts
var DRIVE_PATH = /^[a-z]:[/\\]/i;
var UNSAFE_PATH = /^(?:[/\\]{2}|\\)|[\x00-\x1f\x7f]/;
function isLocalLinkPath(path) {
  if (typeof path !== "string" || !path.trim() || UNSAFE_PATH.test(path)) return false;
  return !(DRIVE_PATH.test(path) ? path.slice(2) : path).includes(":");
}

// src/bridge/open-file.ts
function usesWindowsPaths(value) {
  return /^(?:[a-z]:[\\/]|\\\\)/i.test(value);
}
function resolveOpenFilePath(filePath, workspace) {
  if (import_node_path13.posix.isAbsolute(filePath) || import_node_path13.win32.isAbsolute(filePath)) return filePath;
  const pathApi = usesWindowsPaths(workspace) ? import_node_path13.win32 : import_node_path13.posix;
  return pathApi.resolve(workspace, filePath);
}
function fileManagerCommand(filePath, platform = process.platform) {
  if (platform === "darwin") return { command: "open", args: ["-R", filePath] };
  if (platform === "win32") {
    return { command: "explorer.exe", args: [`/select,${filePath}`] };
  }
  return { command: "xdg-open", args: [import_node_path13.posix.dirname(filePath)] };
}
async function inspectLocalLink(path, workspace) {
  if (!isLocalLinkPath(path) || process.platform !== "win32" && usesWindowsPaths(path)) {
    throw new Error("invalid local path");
  }
  const resolved = /^~[/\\]/.test(path) ? (0, import_node_path13.resolve)((0, import_node_os9.homedir)(), path.slice(2).replace(/^[/\\]+/, "")) : (0, import_node_path13.resolve)(workspace, path);
  if (!isLocalLinkPath(resolved)) throw new Error("invalid local path");
  const canonical = await (0, import_promises.realpath)(resolved);
  if (!isLocalLinkPath(canonical)) throw new Error("invalid local path");
  const info = await (0, import_promises.stat)(canonical);
  if (!info.isFile() && !info.isDirectory())
    throw new Error("not a regular file or directory");
  return {
    path: canonical,
    directory: info.isDirectory(),
    executable: process.platform !== "win32" && (info.mode & 73) !== 0
  };
}
var DOCUMENT_EXTENSIONS = new Set(
  "txt md log csv tsv json xml yaml yml toml ini rtf pdf doc docx odt xls xlsx ods ppt pptx odp png jpg jpeg gif webp avif heic heif bmp ico tif tiff svg psd xcf mp3 wav flac ogg opus m4a aac mp4 m4v mov mkv avi webm zip tar gz bz2 xz 7z rar epub html htm".split(" ")
);
function canOpenLocalLinkNatively(target) {
  return target.directory || !target.executable && DOCUMENT_EXTENSIONS.has((0, import_node_path13.extname)(target.path).slice(1).toLowerCase());
}
function nativeOpenCommand(target, platform = process.platform) {
  if (platform === "win32") {
    return {
      command: import_node_path13.win32.join(
        process.env.SystemRoot || "C:\\Windows",
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe"
      ),
      args: [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Invoke-Item -LiteralPath $env:PIW_LOCAL_LINK_PATH -ErrorAction Stop"
      ],
      env: { ...process.env, PIW_LOCAL_LINK_PATH: target.path }
    };
  }
  if (platform === "darwin") {
    const bundle = /\.(app|bundle|plugin|kext|prefpane|workflow|action|service|saver|wdgt|qlgenerator)$/i;
    const args = !target.directory ? [target.path] : bundle.test(target.path) ? ["-R", target.path] : ["-a", "Finder", target.path];
    return { command: "open", args };
  }
  return { command: "xdg-open", args: [target.path] };
}
async function openLocalLinkNatively(target) {
  if (!canOpenLocalLinkNatively(target)) throw new Error("nativeLinkBlocked");
  const { command, args, env } = nativeOpenCommand(target);
  await new Promise((resolvePromise, reject) => {
    const child = (0, import_node_child_process4.spawn)(command, args, {
      env,
      detached: true,
      stdio: "ignore",
      windowsHide: true
    });
    const timer = setTimeout(resolvePromise, 1500);
    child.unref();
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolvePromise();
      else reject(new Error("native opener failed"));
    });
  });
}
function revealFileInSystemManager(filePath, workspace, platform = process.platform) {
  const resolved = resolveOpenFilePath(filePath, workspace);
  const stat2 = (0, import_node_fs13.statSync)(resolved);
  if (!stat2.isFile()) throw new Error("path is not a file");
  const launch = fileManagerCommand(resolved, platform);
  return new Promise((resolvePromise, reject) => {
    const child = (0, import_node_child_process4.spawn)(launch.command, launch.args, {
      detached: true,
      stdio: "ignore",
      windowsHide: true
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolvePromise(resolved);
    });
  });
}

// src/bridge/link-image.ts
var import_node_fs14 = require("node:fs");
var import_promises2 = require("node:fs/promises");

// src/ide/link-image.ts
var IMAGE_MIME2 = /* @__PURE__ */ new Map([
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["gif", "image/gif"],
  ["webp", "image/webp"],
  ["avif", "image/avif"],
  ["bmp", "image/bmp"]
]);
function linkImageMime(path) {
  const extension2 = /\.([a-z0-9]+)$/i.exec(path)?.[1];
  return extension2 && IMAGE_MIME2.get(extension2.toLowerCase());
}
function matchesImageHeader(mimeType, bytes) {
  const has = (offset, signature) => signature.every((byte, i) => bytes[offset + i] === byte);
  switch (mimeType) {
    case "image/png":
      return has(0, [137, 80, 78, 71, 13, 10, 26, 10]);
    case "image/jpeg":
      return has(0, [255, 216, 255]);
    case "image/gif":
      return has(0, [71, 73, 70, 56]) && (bytes[4] === 55 || bytes[4] === 57) && bytes[5] === 97;
    case "image/webp":
      return has(0, [82, 73, 70, 70]) && has(8, [87, 69, 66, 80]);
    case "image/avif":
      return has(4, [102, 116, 121, 112, 97, 118, 105]) && (bytes[11] === 102 || bytes[11] === 115);
    case "image/bmp":
      return has(0, [66, 77]);
    default:
      return false;
  }
}

// src/bridge/link-image.ts
var MAX_PREVIEW_BYTES = 8 * 1024 * 1024;
async function readLinkImage(path, workspace) {
  try {
    const mimeType = linkImageMime(path);
    if (!mimeType) return null;
    const target = await inspectLocalLink(path, workspace);
    if (target.directory || linkImageMime(target.path) !== mimeType) return null;
    const file = await (0, import_promises2.open)(
      target.path,
      import_node_fs14.constants.O_RDONLY | (import_node_fs14.constants.O_NONBLOCK ?? 0)
    );
    try {
      const info = await file.stat();
      const size = info.size;
      if (!info.isFile() || size === 0 || size > MAX_PREVIEW_BYTES) return null;
      const bytes = Buffer.alloc(size);
      const prefix = Math.min(size, 12);
      const { bytesRead } = await file.read(bytes, 0, prefix, 0);
      if (bytesRead !== prefix || !matchesImageHeader(mimeType, bytes.subarray(0, prefix)))
        return null;
      for (let read = prefix; read < size; ) {
        const chunk = await file.read(bytes, read, size - read, read);
        if (!chunk.bytesRead) return null;
        read += chunk.bytesRead;
      }
      return { mimeType, dataBase64: bytes.toString("base64") };
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
}

// src/bridge/lock.ts
var import_node_os10 = require("node:os");
var import_node_path14 = require("node:path");
var import_node_fs15 = require("node:fs");
function lockPath() {
  return (0, import_node_path14.join)((0, import_node_os10.homedir)(), ".pi", "pi-webview", "bridge.json");
}
function readLock() {
  try {
    const raw = (0, import_node_fs15.readFileSync)(lockPath(), "utf-8");
    const parsed = JSON.parse(raw);
    if (typeof parsed.pid === "number" && typeof parsed.port === "number" && typeof parsed.token === "string") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
function clearLock(expectedPid) {
  try {
    if (expectedPid !== void 0) {
      const lock = readLock();
      if (!lock || lock.pid !== expectedPid) return;
    }
    (0, import_node_fs15.rmSync)(lockPath(), { force: true });
  } catch {
  }
}

// src/bridge/launch-context.ts
var import_node_fs16 = require("node:fs");
var import_node_os11 = require("node:os");
function isDirectory(path) {
  try {
    return (0, import_node_fs16.statSync)(path).isDirectory();
  } catch {
    return false;
  }
}
function normalizeLaunchCwd(candidate, home = (0, import_node_os11.homedir)()) {
  return typeof candidate === "string" && candidate && isDirectory(candidate) ? candidate : home;
}

// src/bridge/folders.ts
var import_node_fs17 = require("node:fs");
var import_node_path15 = require("node:path");
function listDirectory(folder, workspace) {
  if (!folder.trim()) throw new Error("folder path is required");
  const path = (0, import_node_path15.resolve)(workspace, folder);
  const dirs = (0, import_node_fs17.readdirSync)(path, { withFileTypes: true }).filter((dir) => dir.isDirectory() && !dir.name.startsWith(".")).map((dir) => ({ name: dir.name, path: (0, import_node_path15.join)(path, dir.name) })).sort((a, b) => a.name.localeCompare(b.name));
  const parent = (0, import_node_path15.dirname)(path);
  return { path, parent: parent === path ? null : parent, dirs };
}

// src/bridge/open-browser.ts
var import_node_child_process5 = require("node:child_process");
function browserOpenCommand(url, platform = process.platform) {
  if (platform === "win32") {
    return {
      command: "cmd",
      args: ["/d", "/c", "start", '""', `"${url.replace(/"/g, "%22")}"`],
      windowsVerbatimArguments: true
    };
  }
  return platform === "darwin" ? { command: "open", args: [url] } : { command: "xdg-open", args: [url] };
}
function openBrowser(url) {
  const { command, args, windowsVerbatimArguments } = browserOpenCommand(url);
  const child = (0, import_node_child_process5.spawn)(command, args, {
    detached: true,
    stdio: "ignore",
    ...windowsVerbatimArguments ? { windowsVerbatimArguments } : {}
  });
  child.on("error", () => {
  });
  child.unref();
}

// src/bridge/browser-handoff.ts
var import_node_crypto3 = require("node:crypto");
var BrowserHandoffRegistry = class {
  values = /* @__PURE__ */ new Map();
  ttlMs;
  constructor(ttlMs = 3e4) {
    this.ttlMs = ttlMs;
  }
  create(channel, now = Date.now()) {
    this.prune(now);
    const ticket = (0, import_node_crypto3.randomBytes)(24).toString("hex");
    const expiresAt = now + this.ttlMs;
    this.values.set(ticket, { channel, createdAt: now, expiresAt });
    return { ticket, expiresAt };
  }
  consume(ticket, now = Date.now()) {
    const handoff = this.values.get(ticket);
    this.values.delete(ticket);
    if (!handoff || handoff.expiresAt <= now) return null;
    return handoff.channel;
  }
  removeChannel(channel) {
    for (const [ticket, handoff] of this.values) {
      if (handoff.channel === channel) this.values.delete(ticket);
    }
  }
  prune(now = Date.now()) {
    for (const [ticket, handoff] of this.values) {
      if (handoff.expiresAt <= now) this.values.delete(ticket);
    }
  }
};

// src/bridge/browser-workspace.ts
function browserDefaultWorkspace(client, userHome) {
  return client === "browser" ? userHome : void 0;
}
function browserNewSessionWorkspace(client, userHome, launchWorkspace) {
  return launchWorkspace ?? browserDefaultWorkspace(client, userHome);
}

// src/bridge/debug-log.ts
var SENSITIVE_KEY = /(?:token|ticket|capability|authorization|cookie|password|secret)/i;
var PRIVATE_PAYLOAD_KEY = /^(?:content|html|imageDataUrl|dataBase64|actions|actionResults|selector)$/i;
var SENSITIVE_QUERY_VALUE = /([?&](?:token|handoff|ticket|capability|authorization|password|secret)=)[^&\s"']*/gi;
function redactDebugFrame(frame) {
  return JSON.stringify(frame, (key, value) => {
    if (SENSITIVE_KEY.test(key) || PRIVATE_PAYLOAD_KEY.test(key)) {
      return "<redacted>";
    }
    return typeof value === "string" ? value.replace(SENSITIVE_QUERY_VALUE, "$1<redacted>") : value;
  });
}

// src/bridge/browser-control.ts
var import_node_crypto4 = require("node:crypto");
var BrowserToolBroker = class {
  pending = /* @__PURE__ */ new Map();
  request(operation, emit, signal, timeoutMs = 12e4, actions, selector, editor, script, domMode, onCancel, expectedHost) {
    return new Promise((resolve5) => {
      const requestId = (0, import_node_crypto4.randomUUID)();
      const finish = (value) => {
        const pending2 = this.pending.get(requestId);
        if (!pending2) return;
        this.pending.delete(requestId);
        clearTimeout(pending2.timer);
        pending2.removeAbort?.();
        resolve5(value);
      };
      const timer = setTimeout(() => {
        onCancel?.(requestId);
        finish({
          ok: false,
          operation,
          outcome: "unknown",
          error: "Browser tool timed out: the page may have applied the request anyway. Check the current page state before retrying."
        });
      }, timeoutMs);
      const pending = { resolve: finish, timer };
      if (signal) {
        const onAbort = () => {
          onCancel?.(requestId);
          finish({
            ok: false,
            operation,
            outcome: "unknown",
            error: "Browser tool was aborted: the page may have applied the request anyway. Check the current page state before retrying."
          });
        };
        signal.addEventListener("abort", onAbort, { once: true });
        pending.removeAbort = () => signal.removeEventListener("abort", onAbort);
      }
      this.pending.set(requestId, pending);
      if (signal?.aborted) {
        finish({ ok: false, operation, error: "Browser tool was aborted." });
        return;
      }
      emit({
        requestId,
        operation,
        ...actions ? { actions } : {},
        ...selector ? { selector } : {},
        ...editor ? { editor } : {},
        ...script ? { script } : {},
        ...domMode ? { domMode } : {},
        ...expectedHost ? { expectedHost } : {}
      });
    });
  }
  resolve(requestId, payload) {
    const pending = this.pending.get(requestId);
    if (!pending) return false;
    pending.resolve(payload);
    return true;
  }
  dispose() {
    for (const pending of [...this.pending.values()]) {
      pending.resolve({ ok: false, error: "Browser session disconnected." });
    }
  }
};

// src/ide/browser-tools.ts
var MAX_ACTIONS = 20;
var MAX_SELECTOR_LENGTH = 2e3;
var MAX_TEXT_LENGTH = 1e5;
var MAX_SCROLL_DELTA = 1e5;
var MAX_POINTER_COORDINATE = 1e5;
var MAX_CLASS_TOKENS = 100;
var MAX_CLASS_TOKEN_LENGTH = 256;
var MAX_STYLE_CHANGES = 100;
var MAX_STYLE_PROPERTY_LENGTH = 128;
var MAX_STYLE_VALUE_LENGTH = 2e3;
var MAX_NAVIGATION_URL_LENGTH = 8192;
var CLICK_DEFAULT_ACTIONS = /* @__PURE__ */ new Set(["native", "suppress"]);
var SCROLL_POSITIONS = /* @__PURE__ */ new Set([
  "start",
  "center",
  "end",
  "nearest"
]);
function boundedString(value, name, maxLength, allowEmpty = false) {
  if (typeof value !== "string" || !allowEmpty && value.length === 0) {
    throw new Error(`${name} must be ${allowEmpty ? "a string" : "a non-empty string"}.`);
  }
  if (value.length > maxLength) throw new Error(`${name} is too long.`);
  return value;
}
function normalizeBrowserExpectedHost(value) {
  if (value === void 0) return void 0;
  if (typeof value !== "string" || !/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/i.test(value)) {
    throw new Error(
      "expectedHost must be a bare host name, for example one.example.com."
    );
  }
  return value.toLowerCase();
}
function normalizeBrowserElementSelector(value) {
  return boundedString(value, "selector", MAX_SELECTOR_LENGTH);
}
function stringArray(value, name, maxItems, normalize2) {
  if (value === void 0) return void 0;
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new Error(`${name} must be an array with at most ${maxItems} items.`);
  }
  return value.map((item, index) => normalize2(item, `${name}[${index}]`));
}
function classToken(value, name) {
  const token = boundedString(value, name, MAX_CLASS_TOKEN_LENGTH);
  if (/\s/.test(token)) throw new Error(`${name} must be one CSS class token.`);
  return token;
}
function styleProperty(value, name) {
  const property = boundedString(value, name, MAX_STYLE_PROPERTY_LENGTH);
  if (!/^(?:--[a-z0-9_-]+|-?[a-z][a-z0-9-]*)$/i.test(property)) {
    throw new Error(`${name} is not a valid CSS property name.`);
  }
  return property;
}
function styleValues(value, name) {
  if (value === void 0) return void 0;
  if (!Array.isArray(value) || value.length > MAX_STYLE_CHANGES) {
    throw new Error(`${name} must be an array with at most ${MAX_STYLE_CHANGES} items.`);
  }
  return value.map((item, index) => {
    if (!item || typeof item !== "object") {
      throw new Error(`${name}[${index}] must be an object.`);
    }
    const candidate = item;
    if (candidate.priority !== void 0 && candidate.priority !== "important") {
      throw new Error(`${name}[${index}].priority must be important when provided.`);
    }
    return {
      property: styleProperty(candidate.property, `${name}[${index}].property`),
      value: boundedString(
        candidate.value,
        `${name}[${index}].value`,
        MAX_STYLE_VALUE_LENGTH,
        true
      ),
      ...candidate.priority === "important" ? { priority: "important" } : {}
    };
  });
}
function scrollPosition(value, name) {
  if (value === void 0) return void 0;
  if (typeof value !== "string" || !SCROLL_POSITIONS.has(value)) {
    throw new Error(`${name} must be start, center, end or nearest.`);
  }
  return value;
}
function navigationUrl(value, name) {
  const input = boundedString(value, name, MAX_NAVIGATION_URL_LENGTH);
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error(`${name} must be an absolute URL.`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${name} must use http:// or https://.`);
  }
  return url.toString();
}
function clickDefaultAction(value, name) {
  if (value === void 0) return void 0;
  if (typeof value !== "string" || !CLICK_DEFAULT_ACTIONS.has(value)) {
    throw new Error(`${name} must be native or suppress.`);
  }
  return value;
}
function pointerCoordinate(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > MAX_POINTER_COORDINATE) {
    throw new Error(`${name} must be a finite number between 0 and 100000.`);
  }
  return value;
}
function optionalScrollDelta(value, name) {
  if (value === void 0) return void 0;
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > MAX_SCROLL_DELTA) {
    throw new Error(`${name} must be a finite number between -100000 and 100000.`);
  }
  return value;
}
function normalizeBrowserPageActions(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ACTIONS) {
    throw new Error(`actions must contain between 1 and ${MAX_ACTIONS} items.`);
  }
  return value.map((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new Error(`actions[${index}] must be an object.`);
    }
    const action = entry;
    switch (action.type) {
      case "click": {
        if (action.target !== void 0 && action.target !== "selector" && action.target !== "visual") {
          throw new Error(
            `actions[${index}].target must be selector or visual when provided.`
          );
        }
        const defaultAction = clickDefaultAction(
          action.defaultAction,
          `actions[${index}].defaultAction`
        );
        return {
          type: "click",
          selector: boundedString(
            action.selector,
            `actions[${index}].selector`,
            MAX_SELECTOR_LENGTH
          ),
          ...action.target ? { target: action.target } : {},
          ...defaultAction ? { defaultAction } : {},
          ...action.allowAmbiguous === true ? { allowAmbiguous: true } : {}
        };
      }
      case "click_at": {
        const defaultAction = clickDefaultAction(
          action.defaultAction,
          `actions[${index}].defaultAction`
        );
        return {
          type: "click_at",
          x: pointerCoordinate(action.x, `actions[${index}].x`),
          y: pointerCoordinate(action.y, `actions[${index}].y`),
          ...defaultAction ? { defaultAction } : {}
        };
      }
      case "focus":
        return {
          type: "focus",
          selector: boundedString(
            action.selector,
            `actions[${index}].selector`,
            MAX_SELECTOR_LENGTH
          ),
          ...action.allowAmbiguous === true ? { allowAmbiguous: true } : {}
        };
      case "type":
        return {
          type: "type",
          selector: boundedString(
            action.selector,
            `actions[${index}].selector`,
            MAX_SELECTOR_LENGTH
          ),
          text: boundedString(
            action.text,
            `actions[${index}].text`,
            MAX_TEXT_LENGTH,
            true
          ),
          ...typeof action.clear === "boolean" ? { clear: action.clear } : {},
          ...action.allowAmbiguous === true ? { allowAmbiguous: true } : {}
        };
      case "select":
        return {
          type: "select",
          selector: boundedString(
            action.selector,
            `actions[${index}].selector`,
            MAX_SELECTOR_LENGTH
          ),
          value: boundedString(
            action.value,
            `actions[${index}].value`,
            MAX_TEXT_LENGTH,
            true
          ),
          ...action.allowAmbiguous === true ? { allowAmbiguous: true } : {}
        };
      case "scroll": {
        const selector = action.selector === void 0 ? void 0 : boundedString(
          action.selector,
          `actions[${index}].selector`,
          MAX_SELECTOR_LENGTH
        );
        const deltaX = optionalScrollDelta(action.deltaX, `actions[${index}].deltaX`);
        const deltaY = optionalScrollDelta(action.deltaY, `actions[${index}].deltaY`);
        const block = scrollPosition(action.block, `actions[${index}].block`);
        const inline = scrollPosition(action.inline, `actions[${index}].inline`);
        const intoView = deltaX === void 0 && deltaY === void 0;
        if (intoView && !selector) {
          throw new Error(
            `actions[${index}] scroll requires a selector or deltaX/deltaY.`
          );
        }
        if (!intoView && (block !== void 0 || inline !== void 0)) {
          throw new Error(
            `actions[${index}] block and inline apply only to selector-only scrolling.`
          );
        }
        return {
          type: "scroll",
          ...selector ? { selector } : {},
          ...deltaX !== void 0 ? { deltaX } : {},
          ...deltaY !== void 0 ? { deltaY } : {},
          ...intoView && block ? { block } : {},
          ...intoView && inline ? { inline } : {}
        };
      }
      case "reload":
        return { type: "reload" };
      case "navigate":
        return {
          type: "navigate",
          url: navigationUrl(action.url, `actions[${index}].url`)
        };
      case "class": {
        const add = stringArray(
          action.add,
          `actions[${index}].add`,
          MAX_CLASS_TOKENS,
          classToken
        );
        const remove = stringArray(
          action.remove,
          `actions[${index}].remove`,
          MAX_CLASS_TOKENS,
          classToken
        );
        if ((add?.length ?? 0) === 0 && (remove?.length ?? 0) === 0) {
          throw new Error(`actions[${index}] class requires add or remove tokens.`);
        }
        return {
          type: "class",
          selector: boundedString(
            action.selector,
            `actions[${index}].selector`,
            MAX_SELECTOR_LENGTH
          ),
          ...add?.length ? { add } : {},
          ...remove?.length ? { remove } : {},
          ...action.allowAmbiguous === true ? { allowAmbiguous: true } : {}
        };
      }
      case "style": {
        const set = styleValues(action.set, `actions[${index}].set`);
        const remove = stringArray(
          action.remove,
          `actions[${index}].remove`,
          MAX_STYLE_CHANGES,
          styleProperty
        );
        if ((set?.length ?? 0) === 0 && (remove?.length ?? 0) === 0) {
          throw new Error(`actions[${index}] style requires set or remove entries.`);
        }
        return {
          type: "style",
          selector: boundedString(
            action.selector,
            `actions[${index}].selector`,
            MAX_SELECTOR_LENGTH
          ),
          ...set?.length ? { set } : {},
          ...remove?.length ? { remove } : {},
          ...action.allowAmbiguous === true ? { allowAmbiguous: true } : {}
        };
      }
      default:
        throw new Error(`actions[${index}].type is not supported.`);
    }
  });
}
var MAX_SCRIPT_LENGTH = 2e4;
var MIN_SCRIPT_TIMEOUT_MS = 100;
var MAX_SCRIPT_TIMEOUT_MS = 1e4;
var DEFAULT_SCRIPT_TIMEOUT_MS = 5e3;
var MAX_EDITOR_TEXT_LENGTH = 4e5;
var MAX_EDITOR_EDITS = 50;
var EDITOR_ID_PATTERN = /^f\d{1,9}:(?:value-api|offset-document|model-registry|dom-field):\d{1,4}$/;
var EDITOR_HASH_PATTERN = /^fnv1a32:[0-9a-f]{8}:\d{1,9}$/;
var MAX_EDITOR_LINE = 5e6;
var MAX_EDITOR_COLUMN = 1e6;
function normalizeBrowserEditorHash(value, name = "hash") {
  if (typeof value !== "string" || !EDITOR_HASH_PATTERN.test(value)) {
    throw new Error(
      `${name} must be an editor content hash reported by the editor tool.`
    );
  }
  return value;
}
function editorCoordinate(value, name, max) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${name} must be an integer between 1 and ${max}.`);
  }
  return value;
}
function normalizeEditorEdits(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_EDITOR_EDITS) {
    throw new Error(`edits must contain between 1 and ${MAX_EDITOR_EDITS} items.`);
  }
  return value.map((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new Error(`edits[${index}] must be an object.`);
    }
    const edit = entry;
    const fromLine = editorCoordinate(
      edit.fromLine,
      `edits[${index}].fromLine`,
      MAX_EDITOR_LINE
    );
    const fromColumn = editorCoordinate(
      edit.fromColumn,
      `edits[${index}].fromColumn`,
      MAX_EDITOR_COLUMN
    );
    const toLine = editorCoordinate(
      edit.toLine,
      `edits[${index}].toLine`,
      MAX_EDITOR_LINE
    );
    const toColumn = editorCoordinate(
      edit.toColumn,
      `edits[${index}].toColumn`,
      MAX_EDITOR_COLUMN
    );
    if (toLine < fromLine || toLine === fromLine && toColumn < fromColumn) {
      throw new Error(`edits[${index}] end position precedes its start position.`);
    }
    return {
      fromLine,
      fromColumn,
      toLine,
      toColumn,
      text: boundedString(
        edit.text,
        `edits[${index}].text`,
        MAX_EDITOR_TEXT_LENGTH,
        true
      )
    };
  });
}
function normalizeBrowserEditorRequest(value) {
  if (!value || typeof value !== "object") {
    throw new Error("editor must be an object.");
  }
  const request = value;
  const action = request.action;
  if (action === "list") {
    const filters = request.filters;
    if (filters === void 0) return { action: "list" };
    if (!filters || typeof filters !== "object") {
      throw new Error("editor.filters must be an object.");
    }
    const candidate = filters;
    for (const key of ["visibleOnly", "editableOnly"]) {
      if (candidate[key] !== void 0 && typeof candidate[key] !== "boolean") {
        throw new Error(`editor.filters.${key} must be a boolean.`);
      }
    }
    return {
      action: "list",
      filters: {
        ...candidate.visibleOnly === true ? { visibleOnly: true } : {},
        ...candidate.editableOnly === true ? { editableOnly: true } : {}
      }
    };
  }
  if (action !== "read" && action !== "replace" && action !== "apply") {
    throw new Error("editor.action must be list, read, replace or apply.");
  }
  const editorId = request.editorId;
  if (typeof editorId !== "string" || !EDITOR_ID_PATTERN.test(editorId)) {
    throw new Error(
      "editor.editorId must be an editor identifier reported by this tool."
    );
  }
  if (action === "read") return { action: "read", editorId };
  const expectedHash = normalizeBrowserEditorHash(
    request.expectedHash,
    "editor.expectedHash"
  );
  if (action === "replace") {
    return {
      action: "replace",
      editorId,
      text: boundedString(request.text, "editor.text", MAX_EDITOR_TEXT_LENGTH, true),
      expectedHash
    };
  }
  return {
    action: "apply",
    editorId,
    expectedHash,
    edits: normalizeEditorEdits(request.edits)
  };
}
function normalizeBrowserScriptRequest(value) {
  if (!value || typeof value !== "object") {
    throw new Error("script must be an object.");
  }
  const request = value;
  const code = boundedString(request.code, "script.code", MAX_SCRIPT_LENGTH);
  if (code.trim().length === 0) {
    throw new Error("script.code must contain JavaScript source.");
  }
  const timeoutMs = request.timeoutMs === void 0 ? DEFAULT_SCRIPT_TIMEOUT_MS : request.timeoutMs;
  if (typeof timeoutMs !== "number" || !Number.isInteger(timeoutMs) || timeoutMs < MIN_SCRIPT_TIMEOUT_MS || timeoutMs > MAX_SCRIPT_TIMEOUT_MS) {
    throw new Error(
      `script.timeoutMs must be an integer between ${MIN_SCRIPT_TIMEOUT_MS} and ${MAX_SCRIPT_TIMEOUT_MS}.`
    );
  }
  return { code, timeoutMs };
}

// src/bridge/bind.ts
var import_node_net = require("node:net");
var LOOPBACK_IP = "127.0.0.1";
var ALL_IPV4_INTERFACES = "0.0.0.0";
function normalizeBindIp(value) {
  const ip = value?.trim() || LOOPBACK_IP;
  if ((0, import_node_net.isIP)(ip) !== 4) {
    throw new Error(`invalid IPv4 bind address: ${value ?? ""}`);
  }
  return ip;
}
function bindHosts(ip) {
  if (ip === LOOPBACK_IP || ip === ALL_IPV4_INTERFACES) return [ip];
  return [LOOPBACK_IP, ip];
}
function isLoopbackAddress(address) {
  if (!address) return false;
  return address === LOOPBACK_IP || address === "::1" || address === `::ffff:${LOOPBACK_IP}`;
}
function firstForwardedValue(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.split(",", 1)[0]?.trim() || void 0;
}
function effectiveClientAddress(peerAddress, forwardedFor) {
  if (!isLoopbackAddress(peerAddress)) return peerAddress;
  return firstForwardedValue(forwardedFor) ?? peerAddress;
}
function isRemoteConnection(authority, peerAddress, forwardedFor) {
  if (!isLoopbackAddress(effectiveClientAddress(peerAddress, forwardedFor))) return true;
  if (!authority) return false;
  try {
    const host = new URL(`ws://${authority}`).hostname.replace(/\.$/, "");
    return host !== "localhost" && host !== "[::1]" && !isLoopbackAddress(host);
  } catch {
    return false;
  }
}
function websocketProtocol(peerAddress, forwardedProto) {
  return isLoopbackAddress(peerAddress) && firstForwardedValue(forwardedProto)?.toLowerCase() === "https" ? "wss" : "ws";
}
function isDirectLocalRequest(authority, peerAddress, hasForwardedHeaders) {
  if (hasForwardedHeaders || !isLoopbackAddress(peerAddress)) return false;
  if (!authority) return false;
  try {
    const hostname = new URL(`http://${authority}`).hostname.replace(/\.$/, "").toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

// src/bridge/index.ts
var MAX_LOG_BYTES = 2 * 1024 * 1024;
function bridgeLog(msg) {
  try {
    const dir = (0, import_node_path16.join)((0, import_node_os12.homedir)(), ".pi", "pi-webview");
    (0, import_node_fs18.mkdirSync)(dir, { recursive: true });
    (0, import_node_fs18.appendFileSync)((0, import_node_path16.join)(dir, "companion.log"), `${(/* @__PURE__ */ new Date()).toISOString()} ${msg}
`);
  } catch {
  }
}
function resetBridgeLogIfOversized() {
  try {
    const file = (0, import_node_path16.join)((0, import_node_os12.homedir)(), ".pi", "pi-webview", "companion.log");
    if ((0, import_node_fs18.statSync)(file).size > MAX_LOG_BYTES) (0, import_node_fs18.writeFileSync)(file, "");
  } catch {
  }
}
var notifySeq = 0;
function packageVersion() {
  let dir = (0, import_node_path16.dirname)(process.argv[1] ?? process.cwd());
  for (let i = 0; i < 4; i++) {
    try {
      const json = JSON.parse((0, import_node_fs18.readFileSync)((0, import_node_path16.join)(dir, "package.json"), "utf-8"));
      if (typeof json.version === "string") return json.version;
    } catch {
    }
    dir = (0, import_node_path16.dirname)(dir);
  }
  return null;
}
function parseArgs(argv) {
  const opts = {
    debug: false,
    mockIde: false,
    serve: null,
    open: false,
    port: null,
    token: null,
    bindIp: LOOPBACK_IP,
    piCommand: "pi",
    piArgs: [],
    idleTimeoutMs: 6e4
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "--debug":
        opts.debug = true;
        break;
      case "--mock-ide":
        opts.mockIde = true;
        break;
      case "--open":
        opts.open = true;
        break;
      case "--serve":
        opts.serve = argv[++i] ?? null;
        break;
      case "--port":
        opts.port = Number(argv[++i]);
        break;
      case "--token":
        opts.token = argv[++i] ?? null;
        break;
      case "--ip":
      case "--host":
        opts.bindIp = normalizeBindIp(argv[++i]);
        break;
      case "--pi":
        opts.piCommand = argv[++i] ?? "pi";
        break;
      case "--no-extensions":
      case "--no-mcp":
        opts.piArgs.push(arg);
        break;
      case "--no-idle":
        opts.idleTimeoutMs = 0;
        break;
      case "--idle-timeout":
        opts.idleTimeoutMs = Number(argv[++i]) * 1e3;
        break;
      default:
        console.error(`[bridge] unknown argument: ${arg}`);
        process.exit(2);
    }
  }
  return opts;
}
var MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".map": "application/json",
  ".wasm": "application/wasm"
};
function webUiVersion(root) {
  try {
    const stat2 = (0, import_node_fs18.statSync)((0, import_node_path16.join)(root, "index.html"));
    return `${Math.trunc(stat2.mtimeMs)}-${stat2.size}`;
  } catch {
    return "";
  }
}
function serveStatic(root, req, res) {
  let url;
  let pathname;
  try {
    url = new URL(req.url ?? "/", "http://localhost");
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end("bad request");
    return;
  }
  if (pathname === "/") pathname = "/index.html";
  if (pathname === "/favicon.ico") pathname = "/icon.png";
  const normalizedRoot = (0, import_node_path16.normalize)(root);
  const filePath = (0, import_node_path16.normalize)((0, import_node_path16.join)(normalizedRoot, pathname));
  if (filePath !== normalizedRoot && !filePath.startsWith(normalizedRoot + import_node_path16.sep)) {
    res.writeHead(403).end("forbidden");
    return;
  }
  if (!(0, import_node_fs18.existsSync)(filePath) || !(0, import_node_fs18.statSync)(filePath).isFile()) {
    res.writeHead(404).end("not found");
    return;
  }
  const headers = {
    "Content-Type": MIME[(0, import_node_path16.extname)(filePath)] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  };
  if (pathname === "/index.html") {
    headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
  } else if (pathname.startsWith("/assets/")) {
    headers["Cache-Control"] = "public, max-age=31536000, immutable";
  } else {
    headers["Cache-Control"] = "no-cache";
  }
  res.writeHead(200, headers);
  (0, import_node_fs18.createReadStream)(filePath).pipe(res);
}
function parseIntent(url, launchIntents) {
  const sessionId = url.searchParams.get("sessionId");
  if (sessionId) {
    const sessionPath = sessionPathForId(sessionId);
    return sessionPath ? { kind: "session", sessionPath, sessionId } : { kind: "invalid-session", sessionId };
  }
  const legacySessionPath = url.searchParams.get("session");
  if (legacySessionPath) return { kind: "session", sessionPath: legacySessionPath };
  if (url.searchParams.get("new") === "1") {
    const launchId = url.searchParams.get("launchId");
    const launchWorkspace = launchId ? launchIntents.get(launchId)?.cwd ?? normalizeLaunchCwd(void 0) : void 0;
    const workspaceDir2 = browserNewSessionWorkspace(
      url.searchParams.get("client"),
      (0, import_node_os12.homedir)(),
      launchWorkspace
    );
    return workspaceDir2 ? { kind: "new", workspaceDir: workspaceDir2 } : { kind: "new" };
  }
  const workspaceDir = browserDefaultWorkspace(url.searchParams.get("client"), (0, import_node_os12.homedir)());
  return workspaceDir ? { kind: "default", workspaceDir } : { kind: "default" };
}
function main() {
  resetBridgeLogIfOversized();
  process.on("unhandledRejection", (reason) => {
    const message = reason instanceof Error ? reason.stack ?? reason.message : String(reason);
    console.error(`[bridge] unhandledRejection: ${message}`);
    bridgeLog(`unhandledRejection: ${message}`);
  });
  const opts = parseArgs(process.argv.slice(2));
  const log = opts.debug ? (msg) => console.error(`[bridge] ${msg}`) : () => {
  };
  const pi = resolvePi();
  if (!pi.found) {
    console.error(
      `[bridge] comando '${pi.command}' non trovato nel PATH.
  Installa pi: npm install -g --ignore-scripts @earendil-works/pi-coding-agent`
    );
    process.exit(1);
  }
  const piCommand = opts.piCommand === "pi" && pi.path ? pi.path : opts.piCommand;
  const token = opts.token ?? (0, import_node_crypto5.randomBytes)(16).toString("hex");
  const launchIntents = /* @__PURE__ */ new Map();
  const mockIde = opts.mockIde ? createMockIde((m) => console.error(m)) : null;
  const configStore = new ConfigStore();
  const browserControls = /* @__PURE__ */ new Map();
  let availableCliFlagsPromise = null;
  const availableCliFlags = () => {
    if (!availableCliFlagsPromise) {
      availableCliFlagsPromise = fetchAvailableCliFlags(piCommand, (message) => {
        bridgeLog(message);
        log(message);
      });
    }
    return availableCliFlagsPromise;
  };
  let stderrWindowStart = 0;
  let stderrCount = 0;
  function stderrAllowed() {
    const now = Date.now();
    if (now - stderrWindowStart > 5e3) {
      stderrWindowStart = now;
      stderrCount = 0;
    }
    return stderrCount++ < 25;
  }
  const handleHttp = async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/internal/browser-tool" && req.method === "POST") {
      if (!isLoopbackAddress(req.socket.remoteAddress)) {
        res.writeHead(403).end("forbidden");
        return;
      }
      const capability = req.headers["x-pi-webview-browser-capability"];
      const channel = typeof capability === "string" ? browserControls.get(capability) : void 0;
      if (!channel) {
        res.writeHead(401).end("unauthorized");
        return;
      }
      try {
        let body = "";
        for await (const chunk of req) {
          body += chunk.toString();
          if (body.length > 2 * 1024 * 1024) throw new Error("request too large");
        }
        const data = JSON.parse(body);
        if (data.operation !== "dom" && data.operation !== "screenshot" && data.operation !== "action" && data.operation !== "editor" && data.operation !== "script") {
          res.writeHead(400).end("invalid browser operation");
          return;
        }
        const actions = data.operation === "action" ? normalizeBrowserPageActions(data.actions) : void 0;
        const selector = data.operation === "dom" && data.selector !== void 0 ? normalizeBrowserElementSelector(data.selector) : void 0;
        const editor = data.operation === "editor" ? normalizeBrowserEditorRequest(data.editor) : void 0;
        const script = data.operation === "script" ? normalizeBrowserScriptRequest(data.script) : void 0;
        if (data.domMode !== void 0 && data.domMode !== "compact" && data.domMode !== "full") {
          res.writeHead(400).end("invalid dom mode");
          return;
        }
        const domMode = data.domMode;
        const expectedHost = normalizeBrowserExpectedHost(data.expectedHost);
        const controller = new AbortController();
        req.once("aborted", () => controller.abort());
        res.once("close", () => {
          if (!res.writableEnded) controller.abort();
        });
        const result = await channel.requestBrowserTool(
          data.operation,
          controller.signal,
          actions,
          selector,
          editor,
          script,
          domMode,
          expectedHost
        );
        if (res.destroyed) return;
        res.writeHead(result.ok ? 200 : 502, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        });
        res.end(JSON.stringify(result));
      } catch (error) {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            ok: false,
            error: error instanceof Error ? error.message : String(error)
          })
        );
      }
      return;
    }
    if (url.pathname === "/health") {
      if (url.searchParams.get("token") === token) {
        res.writeHead(200).end("ok");
      } else {
        res.writeHead(401).end("unauthorized");
      }
      return;
    }
    if (url.pathname === "/launch-intent" && req.method === "POST") {
      if (req.headers["x-pi-webview-token"] !== token) {
        res.writeHead(401).end("unauthorized");
        return;
      }
      try {
        let body = "";
        for await (const chunk of req) {
          body += chunk.toString();
          if (body.length > 4096) throw new Error("request too large");
        }
        const data = JSON.parse(body);
        const id = (0, import_node_crypto5.randomBytes)(16).toString("hex");
        const now = Date.now();
        for (const [key, launch] of launchIntents) {
          if (now - launch.createdAt > 60 * 6e4) launchIntents.delete(key);
        }
        launchIntents.set(id, {
          cwd: normalizeLaunchCwd(data.cwd),
          createdAt: now
        });
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ id }));
      } catch {
        res.writeHead(400).end("invalid launch intent");
      }
      return;
    }
    if (url.pathname === "/bridge-config.json") {
      const forwarded = req.headers["x-forwarded-for"] ?? req.headers["forwarded"] ?? req.headers["x-real-ip"];
      const directLocal = isDirectLocalRequest(
        req.headers.host,
        req.socket.remoteAddress,
        Boolean(forwarded)
      );
      if (!directLocal && url.searchParams.get("token") !== token) {
        res.writeHead(401).end("unauthorized");
        return;
      }
      const authority = req.headers.host ?? `${LOOPBACK_IP}:${port}`;
      const wsProtocol = websocketProtocol(
        req.socket.remoteAddress,
        req.headers["x-forwarded-proto"]
      );
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          product: "pi-webview",
          protocolVersion: 1,
          wsUrl: `${wsProtocol}://${authority}?token=${token}`,
          ...opts.serve ? { uiVersion: webUiVersion(opts.serve) } : {}
        })
      );
      return;
    }
    if (opts.serve) {
      serveStatic(opts.serve, req, res);
      return;
    }
    res.writeHead(404).end("bridge attivo, ma --serve non specificato");
  };
  const wss = new import_websocket_server.default({ noServer: true });
  const channels = /* @__PURE__ */ new Set();
  const browserHandoffs = new BrowserHandoffRegistry();
  const createHttpServer = () => {
    const server = (0, import_node_http.createServer)((req, res) => {
      void handleHttp(req, res).catch((err) => {
        bridgeLog(
          `http handler failed: ${err instanceof Error ? err.message : String(err)}`
        );
        try {
          if (!res.headersSent) res.writeHead(400).end("bad request");
          else if (!res.writableEnded) res.end();
        } catch {
        }
      });
    });
    server.on("upgrade", (req, socket, head) => {
      try {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.searchParams.get("token") !== token) {
          socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
          socket.destroy();
          return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit("connection", ws, req);
        });
      } catch {
        socket.destroy();
      }
    });
    return server;
  };
  const hosts = /* @__PURE__ */ new Set();
  const hostsByPath = /* @__PURE__ */ new Map();
  const hostsById = /* @__PURE__ */ new Map();
  const pathKey = (path) => process.platform === "win32" ? path.toLowerCase() : path;
  const HOST_PARK_TTL_MS = 5 * 6e4;
  const HOST_DISCONNECT_GRACE_MS = 1e4;
  const helperExtensionArgs = () => {
    const base = (0, import_node_path16.dirname)(process.argv[1] ?? "");
    const candidates = [
      (0, import_node_path16.join)(base, "pi-helper-extension.mjs"),
      (0, import_node_path16.join)(base, "..", "src", "bridge", "pi-helper-extension.mjs"),
      (0, import_node_path16.join)(base, "..", "..", "src", "bridge", "pi-helper-extension.mjs")
    ];
    const found = candidates.find((candidate) => (0, import_node_fs18.existsSync)(candidate));
    return found ? ["--extension", found] : [];
  };
  function unindexHost(host) {
    if (host.sessionPath && hostsByPath.get(pathKey(host.sessionPath)) === host)
      hostsByPath.delete(pathKey(host.sessionPath));
    if (host.sessionId && hostsById.get(host.sessionId) === host)
      hostsById.delete(host.sessionId);
  }
  function reindexHost(host, previousPath, previousId) {
    if (previousPath && hostsByPath.get(pathKey(previousPath)) === host)
      hostsByPath.delete(pathKey(previousPath));
    if (previousId && hostsById.get(previousId) === host)
      hostsById.delete(previousId);
    if (!host.disposed) {
      if (host.sessionPath) hostsByPath.set(pathKey(host.sessionPath), host);
      if (host.sessionId) hostsById.set(host.sessionId, host);
    }
  }
  function findHost(path, id) {
    if (id) {
      const found = hostsById.get(id);
      if (found && !found.disposed && !found.processEnded) return found;
    }
    if (path) {
      const found = hostsByPath.get(pathKey(path));
      if (found && !found.disposed && !found.processEnded) return found;
    }
    return void 0;
  }
  function sendHostRpc(host, payload) {
    for (const viewer of host.viewers) viewer.deliver({ channel: "rpc", payload });
  }
  function broadcastHostRpc(host, payload) {
    const clock = host.live.clock();
    const frame = {
      channel: "rpc",
      payload,
      ...host.sessionPath ? { sessionPath: host.sessionPath } : {},
      ...host.sessionId ? { sessionId: host.sessionId } : {},
      ...Object.keys(clock).length > 0 ? { liveClock: clock } : {}
    };
    for (const viewer of channels) viewer.deliver(frame);
  }
  function sendHostIde(host, payload) {
    for (const viewer of host.viewers) viewer.deliver({ channel: "ide", payload });
  }
  function runtimeEventFor(host) {
    const status = host.live.runtimeStatus();
    return {
      type: "sessionRuntime",
      ...host.sessionPath ? { path: host.sessionPath } : {},
      ...host.sessionId ? { sessionId: host.sessionId } : {},
      status,
      ...host.live.hasPendingQuestion() ? { pendingQuestion: true } : {}
    };
  }
  function syncHostRuntime(host) {
    if (host.disposed) return;
    const event = runtimeEventFor(host);
    const key = JSON.stringify(event);
    if (key === host.runtimeKey) return;
    host.runtimeKey = key;
    for (const viewer of channels) viewer.deliver({ channel: "ide", payload: event });
    if (host.viewers.size === 0 && !host.live.busy()) scheduleHostIdle(host);
  }
  function cancelHostIdle(host) {
    if (host.idleTimer) {
      clearTimeout(host.idleTimer);
      host.idleTimer = null;
    }
  }
  function scheduleHostIdle(host) {
    if (host.disposed || host.viewers.size > 0 || host.live.busy()) return;
    cancelHostIdle(host);
    const delay = host.remoteRetained ? REMOTE_IDLE_MS : channels.size === 0 ? HOST_DISCONNECT_GRACE_MS : HOST_PARK_TTL_MS;
    host.idleTimer = setTimeout(() => {
      host.idleTimer = null;
      if (host.disposed || host.viewers.size > 0 || host.live.busy()) return;
      disposeHost(host);
      startIdleTimer();
    }, delay);
  }
  function disposeHost(host) {
    if (host.disposed) return;
    host.disposed = true;
    cancelHostIdle(host);
    const path = host.sessionPath;
    const sessionId = host.sessionId;
    hosts.delete(host);
    unindexHost(host);
    host.pi.dispose();
    host.browserToolBroker.dispose();
    browserControls.delete(host.controlCapability);
    for (const viewer of [...host.viewers]) host.viewers.delete(viewer);
    const idleEvent = {
      type: "sessionRuntime",
      ...path ? { path } : {},
      ...sessionId ? { sessionId } : {},
      status: "idle"
    };
    for (const viewer of channels)
      viewer.deliver({ channel: "ide", payload: idleEvent });
  }
  function makeHostPi(host, cwd, sessionPath, flags, modelArgsOverride) {
    const modelArgs = modelArgsOverride ?? (sessionPath ? sessionModelArgs(sessionPath) : []);
    const args = [
      ...helperExtensionArgs(),
      ...opts.piArgs,
      ...sessionPath ? ["--session", sessionPath] : [],
      ...modelArgs,
      ...cliFlagArgs(flags),
      ...host.trust.launchArgs()
    ];
    host.processEnded = false;
    host.lastPiCommandLine = `${piCommand} --mode rpc ${args.join(" ")}`.trim();
    const proc = new PiProcess(
      piCommand,
      {
        onEvent: (event) => {
          if (host.disposed || proc !== host.pi) return;
          const rpcEvent = event;
          host.live.record(rpcEvent);
          if (event.type === "response" && event.success) {
            const command = event.command;
            const data = event.data;
            if (command === "get_state") {
              const previousPath = host.sessionPath;
              const previousId = host.sessionId;
              if (data?.sessionId) host.sessionId = data.sessionId;
              if (typeof data?.sessionFile === "string")
                host.sessionPath = data.sessionFile;
              reindexHost(host, previousPath, previousId);
            } else if (command === "get_messages") {
              event.live = host.live.snapshot();
              event.liveClock = host.live.clock();
            } else if ((command === "switch_session" || command === "new_session") && !data?.cancelled) {
              host.sessionId = void 0;
              host.live.reset();
            }
          }
          host.extensionUiState.record(rpcEvent);
          syncHostRuntime(host);
          const payload = compactHistoryResponse(rpcEvent);
          if (rpcEvent.type === "response") sendHostRpc(host, payload);
          else broadcastHostRpc(host, payload);
        },
        onBoot: () => {
          if (host.disposed || proc !== host.pi) return;
          host.live.reset();
          host.modelFallback.reset();
          host.extensionUiState.clear();
          syncHostRuntime(host);
        },
        onExit: (_code, _signal, error, kind) => {
          if (host.disposed || proc !== host.pi) return;
          host.live.reset();
          if (kind === "config" && host.modelFallback.use()) {
            const from = host.sessionPath ? readSessionModel(host.sessionPath) : void 0;
            const to = readDefaultModelSetting({
              workspace: host.workspaceDir,
              workspaceTrusted: host.trust.isTrusted()
            });
            sendHostRpc(host, {
              type: "model_fallback",
              ...from ? { from } : {},
              ...to ? { to } : {}
            });
            restartHost(host, host.sessionPath, host.cliFlags, []);
            return;
          }
          host.processEnded = true;
          unindexHost(host);
          syncHostRuntime(host);
          if (host.viewers.size === 0) {
            disposeHost(host);
            return;
          }
          sendHostRpc(host, {
            type: "connection_closed",
            command: host.lastPiCommandLine,
            ...error ? { error } : {}
          });
        },
        onStderr: (line) => {
          if (host.disposed || proc !== host.pi) return;
          if (!line.trim()) return;
          console.error(`[pi:err] ${line}`);
          if (stderrAllowed()) broadcastHostRpc(host, { type: "pi_stderr", line });
        },
        onNotify: (n) => {
          if (host.disposed || proc !== host.pi) return;
          const seq = ++notifySeq;
          console.error(`[bridge] notify #${seq} title=${n.title}`);
          bridgeLog(
            `bridge notify #${seq} title=${n.title} body=${(n.body ?? "").slice(0, 60)}`
          );
          broadcastHostRpc(host, { type: "pi_notify", title: n.title, body: n.body });
        },
        log
      },
      {
        cwd,
        env: {
          ...process.env,
          PI_WEBVIEW: "1",
          PI_WEBVIEW_BROWSER_CONTROL_URL: `http://${LOOPBACK_IP}:${port}/internal/browser-tool`,
          PI_WEBVIEW_BROWSER_CONTROL_CAPABILITY: host.controlCapability
        },
        args
      }
    );
    host.pi = proc;
    host.trust.setWorkspace(cwd);
    host.trust.onLaunched();
  }
  function restartHost(host, sessionPath, flags, modelArgsOverride) {
    const previousPath = host.sessionPath;
    const previousId = host.sessionId;
    host.cliFlags = { ...flags };
    host.extensionUiState.clear();
    sendHostRpc(host, { type: "connection_closed", reason: "restart" });
    void host.pi.disposeAndWait().then(() => {
      if (host.disposed) return;
      host.sessionId = void 0;
      host.sessionPath = sessionPath && (0, import_node_fs18.existsSync)(sessionPath) ? sessionPath : void 0;
      reindexHost(host, previousPath, previousId);
      host.cliFlagsNeedSessionPersistence = !host.sessionPath && Object.keys(host.cliFlags).length > 0;
      makeHostPi(
        host,
        host.workspaceDir,
        host.sessionPath,
        host.cliFlags,
        modelArgsOverride
      );
      host.pi.start();
      sendHostRpc(host, { type: "pi_restarted" });
      syncHostRuntime(host);
    });
  }
  function createSessionHost(input) {
    const flags = input.flags ?? readSessionCliFlags(input.sessionPath ?? "");
    const host = {
      workspaceDir: input.cwd,
      sessionPath: input.sessionPath,
      sessionId: input.sessionId,
      cliFlags: { ...flags },
      cliFlagsNeedSessionPersistence: input.cliFlagsNeedSessionPersistence ?? false,
      trust: new TrustRuntime(input.cwd),
      modelFallback: new ModelConfigFallback(),
      lastPiCommandLine: "",
      processEnded: false,
      live: new PersistentSession(() => {
      }),
      extensionUiState: new ExtensionUiState(),
      viewers: /* @__PURE__ */ new Set(),
      disposed: false,
      browserToolBroker: new BrowserToolBroker(),
      controlCapability: (0, import_node_crypto5.randomBytes)(24).toString("hex"),
      idleTimer: null,
      remoteRetained: input.remoteRetained ?? false,
      runtimeKey: ""
    };
    host.requestBrowserTool = (operation, signal, actions, selector, editor, script, domMode, expectedHost) => host.browserToolBroker.request(
      operation,
      ({
        requestId,
        operation: requested,
        actions: requestedActions,
        selector: requestedSelector,
        editor: requestedEditor,
        script: requestedScript,
        domMode: requestedDomMode,
        expectedHost: requestedExpectedHost
      }) => {
        sendHostIde(host, {
          type: "browser_tool_request",
          requestId,
          operation: requested,
          ...requestedActions ? { actions: requestedActions } : {},
          ...requestedSelector ? { selector: requestedSelector } : {},
          ...requestedEditor ? { editor: requestedEditor } : {},
          ...requestedScript ? { script: requestedScript } : {},
          ...requestedDomMode ? { domMode: requestedDomMode } : {},
          ...requestedExpectedHost ? { expectedHost: requestedExpectedHost } : {}
        });
      },
      signal,
      void 0,
      actions,
      selector,
      editor,
      script,
      domMode,
      (cancelledId) => sendHostIde(host, {
        type: "browser_tool_cancel",
        requestId: cancelledId
      }),
      expectedHost
    );
    hosts.add(host);
    reindexHost(host);
    makeHostPi(
      host,
      input.cwd,
      input.sessionPath,
      host.cliFlags,
      input.modelArgsOverride
    );
    host.pi.start();
    browserControls.set(host.controlCapability, host);
    syncHostRuntime(host);
    log(`host open (session=${input.sessionPath ?? "new"}, cwd=${input.cwd})`);
    return host;
  }
  const createChannel = (ws, intent, remote) => {
    let activeWs = ws;
    let disposed = false;
    let channel;
    const persistent = remote ? new PersistentSession(() => dispose()) : null;
    const deliver = (frame) => {
      if (disposed) return;
      if (activeWs?.readyState !== import_websocket.default.OPEN) return;
      if (opts.debug) log(`\u2192 ui ${redactDebugFrame(frame).slice(0, 200)}`);
      activeWs.send(JSON.stringify(frame));
    };
    const send = deliver;
    const respond = (id, payload) => send({ channel: "ide", payload: { ...payload, id } });
    const intentPath = intent.kind === "session" ? intent.sessionPath : void 0;
    const intentId = intent.kind === "session" ? intent.sessionId : void 0;
    const existingHost = findHost(intentPath, intentId);
    const initialCwd = intentPath ? getSessionInfo(intentPath).cwd ?? process.cwd() : "workspaceDir" in intent && intent.workspaceDir ? intent.workspaceDir : process.cwd();
    let activeHost = existingHost ?? createSessionHost({
      cwd: initialCwd,
      sessionPath: intentPath,
      sessionId: intentId,
      remoteRetained: remote
    });
    if (remote) activeHost.remoteRetained = true;
    const bindHost = (next) => {
      if (next === activeHost) {
        cancelHostIdle(next);
        return;
      }
      activeHost.viewers.delete(channel);
      if (activeHost.viewers.size === 0 && !activeHost.live.busy())
        scheduleHostIdle(activeHost);
      activeHost = next;
      activeHost.viewers.add(channel);
      cancelHostIdle(activeHost);
      if (remote) activeHost.remoteRetained = true;
    };
    const handleSwitchSession = (payload) => {
      const path = payload.sessionPath;
      const responseId = payload.id ?? "";
      if (!path) {
        deliver({
          channel: "rpc",
          payload: {
            type: "response",
            command: "switch_session",
            id: responseId,
            success: false,
            error: "switch_session requires a sessionPath"
          }
        });
        return;
      }
      const host = activeHost;
      let target = findHost(path);
      if (!target) {
        let cwd = host.workspaceDir;
        try {
          cwd = getSessionInfo(path).cwd ?? cwd;
        } catch {
        }
        target = createSessionHost({
          cwd,
          sessionPath: path,
          remoteRetained: remote
        });
      }
      bindHost(target);
      const live = target.live.snapshot();
      deliver({
        channel: "rpc",
        payload: {
          type: "response",
          command: "switch_session",
          id: responseId,
          success: true,
          data: { cancelled: false },
          ...live.length > 0 ? { reattached: true } : {}
        }
      });
      for (const event of target.extensionUiState.events())
        deliver({ channel: "rpc", payload: event });
    };
    const handleNewSession = (payload) => {
      const host = activeHost;
      const next = createSessionHost({
        cwd: host.workspaceDir,
        flags: host.cliFlags,
        remoteRetained: remote,
        cliFlagsNeedSessionPersistence: Object.keys(host.cliFlags).length > 0
      });
      bindHost(next);
      deliver({
        channel: "rpc",
        payload: {
          type: "response",
          command: "new_session",
          id: payload.id ?? "",
          success: true,
          data: { cancelled: false }
        }
      });
    };
    const handleForkClone = async (payload) => {
      const command = payload.type === "clone" ? "clone" : "fork";
      const responseId = payload.id ?? "";
      const host = activeHost;
      try {
        const sourcePath = host.sessionPath;
        if (!sourcePath) {
          throw new Error(
            "This session has not been saved yet. Send a message before cloning or forking it."
          );
        }
        const result = command === "clone" ? await forkSessionAt(sourcePath, { position: "at" }) : await forkSessionAt(sourcePath, {
          entryId: String(payload.entryId ?? ""),
          position: "before"
        });
        if (result.cancelled || !result.path) {
          deliver({
            channel: "rpc",
            payload: {
              type: "response",
              command,
              id: responseId,
              success: true,
              data: {
                cancelled: true,
                ...result.text !== void 0 ? { text: result.text } : {}
              }
            }
          });
          return;
        }
        let cwd = host.workspaceDir;
        try {
          cwd = getSessionInfo(result.path).cwd ?? cwd;
        } catch {
        }
        const target = findHost(result.path) ?? createSessionHost({
          cwd,
          sessionPath: result.path,
          flags: host.cliFlags,
          remoteRetained: remote
        });
        bindHost(target);
        const live = target.live.snapshot();
        deliver({
          channel: "rpc",
          payload: {
            type: "response",
            command,
            id: responseId,
            success: true,
            data: {
              cancelled: false,
              ...result.text !== void 0 ? { text: result.text } : {}
            },
            ...live.length > 0 ? { reattached: true } : {}
          }
        });
        for (const event of target.extensionUiState.events())
          deliver({ channel: "rpc", payload: event });
      } catch (err) {
        deliver({
          channel: "rpc",
          payload: {
            type: "response",
            command,
            id: responseId,
            success: false,
            error: err instanceof Error ? err.message : String(err)
          }
        });
      }
    };
    const stageCliFlags = (host, next, requestedPath) => {
      const sessionPath = requestedPath ?? host.sessionPath;
      if (sessionPath) writeSessionCliFlags(sessionPath, next);
      const previousPath = host.sessionPath;
      host.cliFlags = { ...next };
      host.sessionPath = sessionPath;
      reindexHost(host, previousPath);
      host.cliFlagsNeedSessionPersistence = !sessionPath && Object.keys(host.cliFlags).length > 0;
      return sessionPath;
    };
    const handleIde = (req) => {
      const host = activeHost;
      const handleMockOrUnsupported = (request) => {
        if (mockIde) {
          mockIde.handle(request, (out) => {
            const text = JSON.stringify(out);
            log(`\u2192 ui ${text.slice(0, 200)}`);
            if (activeWs?.readyState === import_websocket.default.OPEN) activeWs.send(text);
          });
          return;
        }
        respond(request.id ?? "", {
          ok: false,
          error: `unsupported IDE request in standalone bridge: ${request.type}`
        });
      };
      switch (req.type) {
        case "getConfig": {
          respond(req.id ?? "", { ok: true, data: configStore.get() });
          return;
        }
        case "setConfig": {
          configStore.patch(req.patch);
          log(`config updated: ${JSON.stringify(req.patch)}`);
          respond(req.id ?? "", { ok: true, data: configStore.get() });
          return;
        }
        case "storeSession": {
          if (host.cliFlagsNeedSessionPersistence) {
            writeSessionCliFlags(req.path, host.cliFlags);
            host.cliFlagsNeedSessionPersistence = false;
          }
          const previousPath = host.sessionPath;
          host.sessionPath = req.path;
          reindexHost(host, previousPath);
          respond(req.id ?? "", { ok: true });
          return;
        }
        case "getSessionSettings": {
          respond(req.id ?? "", {
            ok: true,
            data: readSessionSettings(req.sessionPath ?? "")
          });
          return;
        }
        case "setSessionSettings": {
          const path = req.sessionPath ?? "";
          writeSessionSettings(path, req.settings ?? {});
          respond(req.id ?? "", { ok: true, data: readSessionSettings(path) });
          return;
        }
        case "getStartupInfo": {
          respond(req.id ?? "", {
            ok: true,
            data: {
              info: readStartupInfo(host.pi.pid),
              statusSnapshot: host.extensionUiState.statuses()
            }
          });
          return;
        }
        case "getWorkspace": {
          respond(req.id ?? "", { ok: true, data: { workspace: host.workspaceDir } });
          return;
        }
        case "getVersion": {
          respond(req.id ?? "", {
            ok: true,
            data: { source: "piw", version: packageVersion() }
          });
          return;
        }
        case "getCliFlags": {
          const sessionPath = req.sessionPath ?? host.sessionPath;
          if (sessionPath && sessionPath !== host.sessionPath) {
            const previousPath = host.sessionPath;
            host.sessionPath = sessionPath;
            reindexHost(host, previousPath);
          }
          void availableCliFlags().then(
            (available) => respond(req.id ?? "", {
              ok: true,
              data: {
                available,
                values: sessionPath && (0, import_node_fs18.existsSync)(sessionPath) ? readSessionCliFlags(sessionPath) : { ...host.cliFlags }
              }
            })
          );
          return;
        }
        case "setCliFlags": {
          const next = req.flags ?? {};
          const sessionPath = stageCliFlags(host, next, req.sessionPath);
          respond(req.id ?? "", { ok: true, data: { flags: next } });
          restartHost(host, sessionPath, next);
          return;
        }
        case "getBalance": {
          void fetchProviderBalance(req.provider, req.baseUrl).then(
            (b) => respond(req.id ?? "", { ok: true, data: b ?? null })
          );
          return;
        }
        case "getCompactionSettings": {
          respond(req.id ?? "", { ok: true, data: readCompactionSettings() });
          return;
        }
        case "getThinkingSettings": {
          respond(req.id ?? "", {
            ok: true,
            data: readThinkingSettings(host.workspaceDir)
          });
          return;
        }
        case "listDir": {
          try {
            respond(req.id ?? "", {
              ok: true,
              data: listDirectory(req.path, host.workspaceDir)
            });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `folder listing failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "searchSessions": {
          try {
            const whitelist = Array.isArray(req.workspaces) ? req.workspaces.filter(
              (entry) => typeof entry === "string" && !!entry.trim()
            ) : void 0;
            respond(req.id ?? "", {
              ok: true,
              data: searchSessions({
                query: typeof req.query === "string" ? req.query : "",
                category: typeof req.category === "string" ? req.category : "all",
                workspaces: whitelist,
                maxResults: req.maxResults
              })
            });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `search failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "listSessionTools": {
          try {
            const whitelist = Array.isArray(req.workspaces) ? req.workspaces.filter(
              (entry) => typeof entry === "string" && !!entry.trim()
            ) : void 0;
            respond(req.id ?? "", {
              ok: true,
              data: { tools: listSessionTools({ workspaces: whitelist }) }
            });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `tool list failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "getSessionEntryIndex": {
          void findSessionEntryIndex(req.path, req.entryId).then((data) => {
            if (data) respond(req.id ?? "", { ok: true, data });
            else respond(req.id ?? "", { ok: false, error: "entry not found" });
          }).catch((err) => {
            respond(req.id ?? "", {
              ok: false,
              error: `entry index failed: ${err instanceof Error ? err.message : String(err)}`
            });
          });
          return;
        }
        case "listChildSessions": {
          try {
            respond(req.id ?? "", {
              ok: true,
              data: {
                children: listChildSessions(
                  typeof req.parentPath === "string" ? req.parentPath : ""
                )
              }
            });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `child sessions failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "getHistoryWindow": {
          void readSessionHistoryWindow(req.path, {
            limit: req.limit,
            before: req.before
          }).then((data) => {
            if (data) respond(req.id ?? "", { ok: true, data });
            else respond(req.id ?? "", { ok: false, error: "history unavailable" });
          }).catch((err) => {
            respond(req.id ?? "", {
              ok: false,
              error: `history read failed: ${err instanceof Error ? err.message : String(err)}`
            });
          });
          return;
        }
        case "getSessionUserMessages": {
          void readSessionUserMessages(req.path).then((data) => {
            if (data) respond(req.id ?? "", { ok: true, data });
            else respond(req.id ?? "", { ok: false, error: "user messages unavailable" });
          }).catch((err) => {
            respond(req.id ?? "", {
              ok: false,
              error: `user message index failed: ${err instanceof Error ? err.message : String(err)}`
            });
          });
          return;
        }
        case "listWorkspaceDir": {
          try {
            respond(req.id ?? "", {
              ok: true,
              data: listWorkspaceDirectory(req.path, host.workspaceDir)
            });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `workspace listing failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "readWorkspaceFile": {
          try {
            respond(req.id ?? "", {
              ok: true,
              data: readWorkspaceFile(req.path, host.workspaceDir)
            });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `workspace read failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "setWorkspace": {
          let targetPath;
          try {
            targetPath = listDirectory(req.path, host.workspaceDir).path;
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `workspace folder unavailable: ${err instanceof Error ? err.message : String(err)}`
            });
            return;
          }
          let sessionPath;
          const moving = req.action === "move";
          if (moving && !req.sessionPath) {
            respond(req.id ?? "", {
              ok: false,
              error: "workspace move requires a session path"
            });
            return;
          }
          if (moving && req.sessionPath) {
            const source = findHost(req.sessionPath);
            const sourceHost = source ?? host;
            const savedPath = sourceHost.sessionPath;
            const savedCwd = sourceHost.workspaceDir;
            const savedFlags = sourceHost.cliFlags;
            const sourceWasActive = sourceHost === host;
            disposeHost(sourceHost);
            try {
              const res = moveSession(req.sessionPath, targetPath);
              sessionPath = res.path;
            } catch (err) {
              const reason = err instanceof Error ? err.message : String(err);
              if (sourceWasActive) {
                const fallback = createSessionHost({
                  cwd: savedCwd,
                  sessionPath: savedPath,
                  flags: savedFlags,
                  remoteRetained: remote
                });
                bindHost(fallback);
              }
              respond(req.id ?? "", {
                ok: false,
                error: `move into the new folder failed: ${reason}`
              });
              return;
            }
          } else if (req.action === "fork" && req.sessionPath) {
            try {
              const res = forkSession(req.sessionPath, targetPath);
              sessionPath = res.path;
            } catch (err) {
              respond(req.id ?? "", {
                ok: false,
                error: `fork into the new folder failed: ${err instanceof Error ? err.message : String(err)}`
              });
              return;
            }
          } else if (req.action === "resume") {
            if (!req.sessionPath) {
              respond(req.id ?? "", {
                ok: false,
                error: "workspace resume requires a session path"
              });
              return;
            }
            sessionPath = req.sessionPath;
          }
          const bindTarget = moving || req.action === "resume" ? sessionPath : void 0;
          let nextHost = bindTarget ? findHost(bindTarget) : void 0;
          if (!nextHost) {
            nextHost = createSessionHost({
              cwd: targetPath,
              sessionPath: bindTarget,
              remoteRetained: remote
            });
          }
          bindHost(nextHost);
          const live = nextHost.live.snapshot();
          respond(req.id ?? "", {
            ok: true,
            data: {
              workspace: targetPath,
              sessionPath,
              ...live.length > 0 ? { reattached: true } : {}
            }
          });
          return;
        }
        case "listSessions": {
          const whitelist = Array.isArray(req.workspaces) ? req.workspaces.filter(
            (entry) => typeof entry === "string" && !!entry.trim()
          ) : void 0;
          const sessions = whitelist ? listSessions(void 0, void 0, whitelist) : req.workspace ? listSessions(void 0, req.workspace) : listSessions(void 0);
          respond(req.id ?? "", {
            ok: true,
            data: { sessions, workspace: host.workspaceDir }
          });
          return;
        }
        case "getSettings": {
          respond(req.id ?? "", {
            ok: true,
            data: getPiSettings(
              {
                workspace: host.workspaceDir,
                workspaceTrusted: host.trust.isTrusted()
              },
              req.key
            )
          });
          return;
        }
        case "applySettings": {
          const ctx = {
            workspace: host.workspaceDir,
            workspaceTrusted: host.trust.isTrusted()
          };
          if (req.settings.length > 0) {
            const result = setPiSettingsFile(req.settings, ctx);
            if (!result.ok) {
              respond(req.id ?? "", {
                ok: false,
                error: result.error ?? "apply_settings failed"
              });
              return;
            }
          }
          const flagsProvided = req.flags !== void 0;
          const nextFlags = flagsProvided ? req.flags : host.cliFlags;
          const sessionPath = flagsProvided ? stageCliFlags(host, nextFlags, req.sessionPath) : host.sessionPath;
          respond(req.id ?? "", { ok: true, data: { needsRestart: true } });
          restartHost(host, sessionPath, nextFlags);
          return;
        }
        case "setSetting":
        case "setSettings": {
          const ctx = {
            workspace: host.workspaceDir,
            workspaceTrusted: host.trust.isTrusted()
          };
          const res = req.type === "setSettings" ? setPiSettingsFile(req.settings, ctx) : setPiSettingFile(req.key, req.value, { ...ctx, scope: req.scope });
          if (!res.ok) {
            respond(req.id ?? "", { ok: false, error: res.error ?? "set_settings failed" });
            return;
          }
          respond(req.id ?? "", { ok: true, data: { needsRestart: true } });
          restartHost(
            host,
            host.sessionPath,
            host.sessionPath ? readSessionCliFlags(host.sessionPath) : host.cliFlags
          );
          return;
        }
        case "getTrust": {
          respond(req.id ?? "", { ok: true, data: host.trust.result() });
          return;
        }
        case "applyTrustOption": {
          try {
            respond(req.id ?? "", { ok: true, data: host.trust.apply(req.option) });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `trust option failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "saveAttachment": {
          try {
            const res = saveAttachment(req.name, req.mimeType, req.dataBase64);
            respond(req.id ?? "", { ok: true, data: res });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `attachment save failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "attachPath": {
          try {
            respond(req.id ?? "", { ok: true, data: attachFromPath(req.path) });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `attach failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "pickFile": {
          respond(req.id ?? "", {
            ok: false,
            error: "pickFile: solo nell'IDE (VS Code)"
          });
          return;
        }
        case "pathExists": {
          respond(req.id ?? "", { ok: true, data: { exists: pathExists(req.path) } });
          return;
        }
        case "readLinkImage": {
          void readLinkImage(req.path, host.workspaceDir).then(
            (data) => respond(req.id ?? "", { ok: true, data })
          );
          return;
        }
        case "openLocalLink": {
          void inspectLocalLink(req.path, host.workspaceDir).then(openLocalLinkNatively).then(() => respond(req.id ?? "", { ok: true })).catch(
            (err) => respond(req.id ?? "", {
              ok: false,
              error: err instanceof Error && err.message === "nativeLinkBlocked" ? "nativeLinkBlocked" : "openLocalLinkFailed"
            })
          );
          return;
        }
        case "openFile": {
          void revealFileInSystemManager(req.path, host.workspaceDir).then((path) => respond(req.id ?? "", { ok: true, data: { path } })).catch(
            (err) => respond(req.id ?? "", {
              ok: false,
              error: err instanceof Error ? err.message : String(err)
            })
          );
          return;
        }
        case "getSessionInfo": {
          try {
            respond(req.id ?? "", { ok: true, data: getSessionInfo(req.path) });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `session info unavailable: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "renameSession": {
          try {
            renameSessionFile(req.path, req.name);
            respond(req.id ?? "", { ok: true, data: { path: req.path, name: req.name } });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `rename failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "deleteSession": {
          try {
            for (const candidate of [...hosts]) {
              if (candidate.sessionPath !== req.path) continue;
              const wasActive = candidate === activeHost;
              const workspace = candidate.workspaceDir;
              const flags = candidate.cliFlags;
              disposeHost(candidate);
              if (wasActive) {
                const replacement = createSessionHost({
                  cwd: workspace,
                  flags,
                  remoteRetained: remote,
                  cliFlagsNeedSessionPersistence: Object.keys(flags).length > 0
                });
                bindHost(replacement);
              }
            }
            deleteSessionFile(req.path);
            respond(req.id ?? "", { ok: true });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `deletion failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        // restart pi with the current session + flags (same path as the CLI
        // flags "Applica"): the webview gets connection_closed(reason restart)
        // + pi_restarted and re-initializes transparently
        case "restartPi": {
          respond(req.id ?? "", { ok: true });
          restartHost(
            host,
            host.sessionPath,
            host.sessionPath ? readSessionCliFlags(host.sessionPath) : host.cliFlags
          );
          return;
        }
        // standalone: the webview shows browser notifications itself — nothing to do
        case "notifyDesktop": {
          respond(req.id ?? "", { ok: true });
          return;
        }
        // debug: webview-side notify counter (double-notification investigation)
        case "debugNotify": {
          bridgeLog(`webview pi_notify #${String(req.count ?? "?")}`);
          respond(req.id ?? "", { ok: true });
          return;
        }
        case "browserToolResponse": {
          let accepted = false;
          for (const candidate of hosts) {
            if (candidate.browserToolBroker.resolve(req.requestId, req.result)) {
              accepted = true;
              break;
            }
          }
          respond(req.id ?? "", {
            ok: accepted,
            ...accepted ? {} : { error: "browser tool request is no longer pending" }
          });
          return;
        }
        case "createBrowserHandoff": {
          respond(req.id ?? "", {
            ok: true,
            data: browserHandoffs.create(channel)
          });
          return;
        }
        case "forkSession": {
          try {
            const res = forkSession(req.sourcePath, host.workspaceDir);
            respond(req.id ?? "", { ok: true, data: res });
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `fork failed: ${err instanceof Error ? err.message : String(err)}`
            });
          }
          return;
        }
        case "attachSelection":
        case "showQuickPick":
        case "showInputBox":
        case "showMessage":
        case "clipboardWrite":
        case "workspaceInfo":
        case "openNewChat":
        case "reloadWebview": {
          handleMockOrUnsupported(req);
          return;
        }
        default: {
          const exhaustive = req;
          void exhaustive;
          handleMockOrUnsupported(req);
          return;
        }
      }
    };
    const handleSocketMessage = (data) => {
      let frame;
      try {
        frame = JSON.parse(data.toString());
      } catch {
        log("non-JSON frame from client, ignored");
        return;
      }
      if (frame.channel === "rpc") {
        const payload = frame.payload;
        if (payload.type === "extension_ui_response") {
          activeHost.live.answered(payload.id);
          syncHostRuntime(activeHost);
        }
        if (payload.type === "switch_session") {
          handleSwitchSession(payload);
          return;
        }
        if (payload.type === "new_session") {
          handleNewSession(payload);
          return;
        }
        if (payload.type === "fork" || payload.type === "clone") {
          const forkPayload = frame.payload;
          void handleForkClone(forkPayload);
          return;
        }
        activeHost.pi.send(frame.payload);
        return;
      }
      if (frame.channel === "ide") {
        handleIde(frame.payload);
        return;
      }
      log("unknown channel, ignored");
    };
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      persistent?.dispose();
      activeHost?.viewers.delete(channel);
      if (activeHost && activeHost.viewers.size === 0 && !activeHost.live.busy())
        scheduleHostIdle(activeHost);
      browserHandoffs.removeChannel(channel);
      channels.delete(channel);
      startIdleTimer();
    };
    const bindSocket = (socket, resumed) => {
      socket.on("message", (data) => {
        if (!disposed && socket === activeWs) handleSocketMessage(data);
      });
      socket.on("close", () => {
        if (disposed || socket !== activeWs) return;
        activeWs = null;
        if (!persistent || activeHost.processEnded) return dispose();
        persistent.detach();
        log("remote client detached; retaining session host");
      });
      socket.on("error", () => socket.terminate());
      if (!persistent) return;
      persistent.attach();
      send({ channel: "ide", payload: { type: "persistent_session", resumed } });
      let awaitingPong = false;
      socket.on("pong", () => {
        awaitingPong = false;
      });
      const heartbeat = setInterval(() => {
        if (socket.readyState !== import_websocket.default.OPEN) return;
        if (awaitingPong) return socket.terminate();
        awaitingPong = true;
        socket.ping();
      }, 3e4);
      socket.once("close", () => clearInterval(heartbeat));
    };
    const attach = (nextWs, handoff) => {
      if (disposed) {
        nextWs.close(1011, "channel closed");
        return;
      }
      const previous = activeWs;
      activeWs = nextWs;
      browserHandoffs.removeChannel(channel);
      bindSocket(nextWs, true);
      if (handoff) send({ channel: "ide", payload: { type: "browser_handoff_adopted" } });
      if (activeHost.live.snapshot().length > 0)
        send({ channel: "ide", payload: { type: "session_reattached" } });
      for (const payload of activeHost.extensionUiState.events())
        send({ channel: "rpc", payload });
      if (previous?.readyState === import_websocket.default.OPEN) {
        if (handoff) previous.close(1e3, "handoff");
        else previous.close(4001, "session taken over");
      }
      log("channel reattached");
    };
    channel = {
      matches: (id, path) => !!persistent && (!!id && id === activeHost.sessionId || !!path && path === activeHost.sessionPath),
      get detached() {
        return activeWs === null;
      },
      deliver,
      attach,
      dispose
    };
    activeHost.viewers.add(channel);
    cancelHostIdle(activeHost);
    channels.add(channel);
    bindSocket(ws, false);
    if (activeHost.live.snapshot().length > 0)
      deliver({ channel: "ide", payload: { type: "session_reattached" } });
    for (const candidate of hosts)
      deliver({ channel: "ide", payload: runtimeEventFor(candidate) });
    log(`client connected (total channels: ${channels.size}, hosts: ${hosts.size})`);
    return channel;
  };
  let activeConnections = 0;
  let idleTimer = null;
  const startIdleTimer = () => {
    if (opts.idleTimeoutMs <= 0 || activeConnections > 0 || channels.size > 0 || [...hosts].some((host) => host.live.busy()))
      return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      console.log(`[bridge] no client for ${opts.idleTimeoutMs / 1e3}s \u2014 shutting down`);
      shutdown(0);
    }, opts.idleTimeoutMs);
  };
  const cancelIdleTimer = () => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };
  wss.on("connection", (ws, req) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    activeConnections++;
    cancelIdleTimer();
    ws.on("close", () => {
      activeConnections--;
      if (activeConnections === 0) startIdleTimer();
    });
    const handoffTicket = url.searchParams.get("handoff");
    if (handoffTicket) {
      const handoffChannel = browserHandoffs.consume(handoffTicket);
      if (!handoffChannel || !channels.has(handoffChannel)) {
        ws.close(1008, "invalid or expired handoff");
        return;
      }
      handoffChannel.attach(ws, true);
      return;
    }
    const remote = isRemoteConnection(
      req.headers.host,
      req.socket.remoteAddress,
      req.headers["x-forwarded-for"]
    );
    const sessionId = url.searchParams.get("sessionId");
    if (remote && sessionId) {
      for (const existing of channels) {
        if (existing.matches(sessionId)) return existing.attach(ws, false);
      }
    }
    const intent = parseIntent(url, launchIntents);
    if (remote && intent.kind === "session") {
      for (const existing of channels) {
        if (existing.matches(null, intent.sessionPath)) return existing.attach(ws, false);
      }
    }
    if (intent.kind === "invalid-session") {
      ws.send(
        JSON.stringify({
          channel: "rpc",
          payload: {
            type: "connection_closed",
            reason: "invalid_session",
            sessionId: intent.sessionId
          }
        }),
        () => ws.close()
      );
      return;
    }
    createChannel(ws, intent, remote);
  });
  let port = opts.port ?? 0;
  const bindAddresses = bindHosts(opts.bindIp);
  const servers = bindAddresses.map(() => createHttpServer());
  const listen = (server, host, requestedPort) => new Promise((resolve5, reject) => {
    const onError = (error) => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.off("error", onError);
      const address = server.address();
      resolve5(typeof address === "object" && address ? address.port : requestedPort);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(requestedPort, host);
  });
  const startServers = async () => {
    port = await listen(servers[0], bindAddresses[0], port);
    for (let i = 1; i < servers.length; i++) {
      await listen(servers[i], bindAddresses[i], port);
    }
    const wsUrl = `ws://${LOOPBACK_IP}:${port}?token=${token}`;
    console.log(`BRIDGE_READY ${wsUrl}`);
    console.log(opts.serve ? `UI:  http://${LOOPBACK_IP}:${port}/` : `WS:  ${wsUrl}`);
    console.log(`BIND: ${bindAddresses.join(", ")}`);
    if (opts.serve && opts.open) openBrowser(`http://${LOOPBACK_IP}:${port}/`);
    startIdleTimer();
  };
  const shutdown = (code) => {
    for (const ch of channels) ch.dispose();
    for (const host of [...hosts]) disposeHost(host);
    wss.close();
    for (const server of servers) {
      if (server.listening) server.close();
    }
    clearLock(process.pid);
    process.exit(code);
  };
  process.on("SIGINT", () => shutdown(0));
  process.on("SIGTERM", () => shutdown(0));
  void startServers().catch((error) => {
    console.error(
      `[bridge] bind fallito (${bindAddresses.join(", ")}): ${error instanceof Error ? error.message : String(error)}`
    );
    shutdown(1);
  });
}
main();
