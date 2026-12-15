/**
 * Worker thread: runs the commands of ops.js so that a long run never blocks the editor. The host sends
 * {id, cmd, ...args} and gets {id, ok, result|error} back, in order.
 *
 * @license GPL-3.0-or-later
 */
import {parentPort} from 'node:worker_threads';
import {dispatch} from './ops.js';

parentPort.on('message', async(m) => {
    try {
        const result = await dispatch(m);
        parentPort.postMessage({id: m.id, ok: true, result});
    } catch (err) {
        parentPort.postMessage({id: m.id, ok: false, error: String(err && err.message || err)});
    }
});
