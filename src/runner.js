/**
 * The host side of the worker thread: a promise for every command; a worker that does not answer is replaced. A worker
 * that does not answer a first ping (a debugger can hold a thread back) is given up: the commands then run in the host.
 *
 * @license GPL-3.0-or-later
 */
const {Worker} = require('node:worker_threads');
const path = require('node:path');

const TIMEOUT = 60000;

class Runner {
    /**
     * @param {string} [file] the worker script
     * @param {{pingTimeout: number, ops: {dispatch: Function}}} [opts] how long the first ping may take (ms); the commands
     *     to run in the host when the worker is given up (default ops.js)
     */
    constructor(file = path.join(__dirname, 'worker.js'), opts = {}) {
        this.file = file;
        this.pingTimeout = opts.pingTimeout || 5000;
        this.ops = opts.ops || null;
        this.inline = false;
        this.start();
    }

    start() {
        this.pending = new Map();
        this.next = 1;
        this.worker = new Worker(this.file);
        this.worker.unref(); // A worker must not keep the host process alive.
        this.worker.on('message', (m) => {
            const p = this.pending.get(m.id);
            if (p) {
                this.pending.delete(m.id);
                clearTimeout(p.timer);
                if (m.ok) {
                    p.resolve(m.result);
                } else {
                    p.reject(new Error(m.error));
                }
            }
        });
        this.worker.on('error', (err) => this.fail(err));
        // The first answer: until it comes (or the worker is given up) every command waits.
        this.ready = this.send('ping', {}, this.pingTimeout).then(() => true, () => {
            this.worker.terminate();
            this.inline = true;
            console.error('Algorithm Flowchart: the worker thread did not answer, the algorithm runs in the editor process.');
            return false;
        });
    }

    /** Reject everything that waits. */
    fail(err) {
        for (const p of this.pending.values()) {
            clearTimeout(p.timer);
            p.reject(err);
        }
        this.pending.clear();
    }

    send(cmd, args, limit) {
        return new Promise((resolve, reject) => {
            const id = this.next++;
            const timer = setTimeout(() => {
                this.pending.delete(id);
                reject(new Error('timeout'));
            }, limit);
            timer.unref();
            this.pending.set(id, {resolve, reject, timer});
            this.worker.postMessage({id, cmd, ...args});
        });
    }

    /**
     * Send a command.
     *
     * @param {string} cmd
     * @param {object} [args]
     * @returns {Promise<*>}
     */
    call(cmd, args = {}) {
        return this.ready.then(() => {
            if (this.inline) {
                // eslint-disable-next-line global-require
                return (this.ops || require('./ops.js')).dispatch({cmd, ...args});
            }
            return this.send(cmd, args, TIMEOUT).catch((err) => {
                if (err.message !== 'timeout') {
                    throw err;
                }
                // Runaway: start a new worker; the caller loads the program again.
                this.worker.terminate();
                this.fail(err);
                this.start();
                this.onRestart && this.onRestart();
                throw err;
            });
        });
    }

    stop() {
        this.fail(new Error('stopped'));
        return this.worker.terminate();
    }
}

module.exports = {Runner};
