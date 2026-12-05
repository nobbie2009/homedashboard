// Run with: node server/test/chores.test.js
// Exercises grantChoreStars/revokeChoreStars in isolation. No server, no disk writes.
import assert from 'node:assert/strict';
import { grantChoreStars, revokeChoreStars } from '../choreLogic.js';

function makeConfig() {
    return {
        chores: {
            tasks: [{ id: 't1', label: 'Test', difficulty: 2 }],
            kids: [{ id: 'k1', name: 'Kind' }]
        },
        rewards: {
            mode: 'individual', targetStars: 20, currentReward: '',
            kidStars: {}, sharedStars: 0
        }
    };
}

// grantChoreStars adds correct stars in individual mode
{
    const cfg = makeConfig();
    const rd = { completions: [] };
    const { entry, rewards } = grantChoreStars(cfg, rd, { taskId: 't1', kidId: 'k1', source: 'dashboard' });
    assert.equal(entry.stars, 2);
    assert.equal(entry.source, 'dashboard');
    assert.equal(entry.mode, 'individual');
    assert.equal(rewards.kidStars.k1, 2);
    assert.equal(rd.completions.length, 1);
    console.log('OK  grantChoreStars individual');
}

// grantChoreStars adds to sharedStars in shared mode
{
    const cfg = makeConfig();
    cfg.rewards.mode = 'shared';
    const rd = { completions: [] };
    grantChoreStars(cfg, rd, { taskId: 't1', kidId: 'k1' });
    assert.equal(cfg.rewards.sharedStars, 2);
    console.log('OK  grantChoreStars shared');
}

// grantChoreStars throws on unknown task
{
    const cfg = makeConfig();
    const rd = { completions: [] };
    assert.throws(() => grantChoreStars(cfg, rd, { taskId: 'nope', kidId: 'k1' }));
    console.log('OK  grantChoreStars throws on unknown task');
}

// revokeChoreStars rolls back correctly
{
    const cfg = makeConfig();
    const rd = { completions: [] };
    const { entry } = grantChoreStars(cfg, rd, { taskId: 't1', kidId: 'k1' });
    revokeChoreStars(cfg, rd, entry.id);
    assert.equal(cfg.rewards.kidStars.k1, 0);
    assert.equal(rd.completions.length, 0);
    console.log('OK  revokeChoreStars individual');
}

// revokeChoreStars respects entry's mode even if config flipped
{
    const cfg = makeConfig();
    const rd = { completions: [] };
    const { entry } = grantChoreStars(cfg, rd, { taskId: 't1', kidId: 'k1' });
    cfg.rewards.mode = 'shared';
    cfg.rewards.sharedStars = 100;
    revokeChoreStars(cfg, rd, entry.id);
    assert.equal(cfg.rewards.kidStars.k1, 0);
    assert.equal(cfg.rewards.sharedStars, 100);
    console.log('OK  revokeChoreStars uses entry mode not current mode');
}

// revokeChoreStars silent no-op on unknown id
{
    const cfg = makeConfig();
    const rd = { completions: [] };
    revokeChoreStars(cfg, rd, 'doesnotexist');
    console.log('OK  revokeChoreStars no-op on unknown id');
}

