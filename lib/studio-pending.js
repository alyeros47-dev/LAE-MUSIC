'use strict';

// Revisit a bounded page of older paid requests even when the phone disconnects.
// Only use provider task IDs attached to an active reservation. Provisional IDs
// cannot safely be retried. Settlement checks the final state under a row lock.
function worker(pool, recheck = require('../musicapi-sonic').recheckPrepaid) {
  let cursor = '', busy = false;
  return async function tick() {
    if (busy) return;
    busy = true;
    try {
      const { rows } = await pool.query(`
        SELECT t.task_id,t.creator_id,t.status,t.usable_output_seen
        FROM sonic_test_tasks t
        JOIN prepaid_usage u ON u.artist_id=t.creator_id AND u.task_reference=t.task_id
        WHERE t.status IN ('pending','running') AND u.state='reserved'
          AND t.created_at < now()-interval '3 minutes'
          AND t.task_id NOT LIKE 'sonic-%' AND t.task_id ~ '^[a-zA-Z0-9_-]{8,128}$'
          AND t.task_id > $1
        ORDER BY t.task_id LIMIT 6`, [cursor]);
      for (const task of rows) {
        cursor = task.task_id;
        try {
          await recheck(pool, task);
        } catch (error) {
          // An unavailable provider is never proof of a failed generation.
          console.warn('Studio status check deferred.');
          if ([401,403,429].includes(error.status)) break;
        }
      }
      if (rows.length < 6) cursor = '';
    } finally {
      busy = false;
    }
  };
}

function start(pool, env) {
  if (!pool || !env.MUSICAPI_API_KEY || env.STUDIO_PENDING_WORKER_ENABLED === 'false' ||
      env.LAE_REVIEW_ENVIRONMENT || env.LAE_REVIEW_TEST_ACCESS || env.NODE_ENV === 'test' ||
      !(env.RENDER === 'true' || env.NODE_ENV === 'production')) return;
  const tick = worker(pool);
  const timer = setInterval(() => tick().catch(() => console.warn('Studio status scan deferred.')), 180000);
  timer.unref();
  return timer;
}
module.exports = { worker, start };
