/**
 * The host side of the worker thread: a promise for every command; a worker that does not answer is replaced.
 *
 * @license GPL-3.0-or-later
 */
const {Worker} = require('node:worker_threads');
const path = require('node:path');

const TIMEOUT = 60000;

class Runner {
    constructor(file = path.join(__dirname, 'worker.js')) {
        this.file = file;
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
    }

    /** Reject everything that waits. */
    fail(err) {
        for (const p of this.pending.values()) {
            clearTimeout(p.timer);
            p.reject(err);
        }
        this.pending.clear();
    }

    /**
     * Send a command.
     *
     * @param {string} cmd
     * @param {object} [args]
     * @returns {Promise<*>}
     */
    call(cmd, args = {}) {
        return new Promise((resolve, reject) => {
            const id = this.next++;
            const timer = setTimeout(() => {
                // Runaway: start a new worker; the caller loads the program again.
                this.pending.delete(id);
                this.worker.terminate();
                this.fail(new Error('timeout'));
                this.start();
                this.onRestart && this.onRestart();
                reject(new Error('timeout'));
            }, TIMEOUT);
            timer.unref();
            this.pending.set(id, {resolve, reject, timer});
            this.worker.postMessage({id, cmd, ...args});
        });
    }

    stop() {
        this.fail(new Error('stopped'));
        return this.worker.terminate();
    }
}

module.exports = {Runner};
