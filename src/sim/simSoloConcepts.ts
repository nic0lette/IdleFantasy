/**
 * Round 2: Headless Fun-Factor Experiment for Solo Vow Boss Fights
 * Fixes two huge flaws revealed in Round 1:
 *   1. Spamming was accidentally getting free chain credit -> now true 1->2->3 order matters
 *      (Parry is always reactive & fast-forwards straight to Step 3: DETONATE!)
 *   2. Long independent cooldowns caused ~90% dead-time -> Round 2 adds "momentum_combo"
 *      using snappy Rhythm Beats (low GCD, short recharge) so fights feel ACTIVE, not waiting!
 */

type Model = 'baseline' | 'stagger_plates' | 'hybrid_order' | 'momentum_combo';
type Style = 'idle' | 'spam' | 'chained';

interface TrialMetrics {
  won: boolean;
  killTimeSec: number;
  peakHitPct: number;
  burstRatio: number;
  deadTimePct: number;
  spikesPerFight: number;
  chainsCompleted: number;
  parries: number;
  bossHp: number;
  apm: number;
}

function runSoloBossModel(model: Model, style: Style, seed = 42): TrialMetrics {
  let s = seed >>> 0;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const heroMaxHp = 780;
  let heroHp = heroMaxHp;
  const atk = 78;

  const bossMaxHp =
    model === 'baseline' ? 14500 : model === 'stagger_plates' ? 10500 : model === 'hybrid_order' ? 11500 : 12000;
  let bossHp = bossMaxHp;

  const usesPlates = model !== 'baseline';
  const maxPlates = 3;
  let plates = usesPlates ? maxPlates : 0;
  let staggerTimer = 0;

  let exposed = 0;
  let comboStep: number = 0; // 0 = Prime (Relic), 1 = Crack (Companion), 2 = DETONATE (Blade!)
  let chainTimer = 0;
  let chainsCompleted = 0;
  let parries = 0;

  // Cooldowns: [0: Blade, 1: Parry, 2: Relic, 3: Companion]
  const baseCd =
    model === 'baseline'
      ? [4.0, 3.5, 5.5, 5.8]
      : model === 'stagger_plates'
        ? [3.4, 3.2, 4.4, 4.6]
        : model === 'hybrid_order'
          ? [2.8, 3.0, 4.0, 4.2]
          : [1.5, 2.8, 2.0, 2.2]; // momentum_combo: crisp, juicy tap cadence!
  const cd = [0, 0, 0, 0];
  let gcd = 0;

  let autoTimer = 0.6;
  let bossAtkTimer = 2.0;
  let teleCd = 3.2;
  let teleElapsed = 0;
  let teleActive = false;
  const teleDur = 2.9;
  const parryWin = 1.05;

  let t = 0;
  const dt = 0.05;
  const maxT = 95;
  let deadTicks = 0;
  let totalTicks = 0;
  let actions = 0;
  let spikes = 0;
  let peakHit = 0;
  let normalHitSum = 0;
  let normalHitCount = 0;

  const dealHit = (raw: number, isBasic: boolean, isSpike = false) => {
    let dmg = raw;
    if (usesPlates) {
      if (staggerTimer > 0) dmg *= 2.4;
      else if (plates > 0) dmg *= isBasic ? 0.3 : 0.6;
    } else if (isBasic) {
      dmg *= staggerTimer > 0 ? 0.9 : 0.32;
    }
    if (exposed > 0) dmg *= 1.45;
    dmg = Math.round(Math.max(1, dmg));
    bossHp = Math.max(0, bossHp - dmg);
    if (dmg > peakHit) peakHit = dmg;
    if (isBasic) {
      normalHitSum += dmg;
      normalHitCount += 1;
    }
    if (isSpike) spikes += 1;
  };

  const crackPlates = (count: number) => {
    if (!usesPlates || staggerTimer > 0) return;
    plates = Math.max(0, plates - count);
    if (plates === 0) {
      staggerTimer = 4.6;
      teleActive = false;
      teleCd = 6.2;
      spikes += 1;
      for (let i = 0; i < 4; i++) cd[i] *= 0.25; // Instant rushdown!
      if (model === 'hybrid_order' || model === 'momentum_combo') {
        comboStep = 2; // FREE DETONATE READY!
        chainTimer = 6.5;
      }
    }
  };

  const castBlade = () => {
    cd[0] = baseCd[0];
    if (model === 'momentum_combo') gcd = 0.65;
    actions += 1;

    if (model === 'baseline') {
      let detMult = 1;
      const wasDet = exposed > 0;
      if (wasDet) {
        exposed = 0; // Old bug: strips EXPOSE before damage!
        detMult = 1.85;
      }
      dealHit(atk * 2.9 * detMult, false, wasDet);
      return;
    }

    if (model === 'stagger_plates') {
      const isBurst = staggerTimer > 0;
      dealHit(atk * 2.5 * (isBurst ? 1.75 : 1.0), false, isBurst);
      if (!isBurst) crackPlates(0.5);
      return;
    }

    // hybrid_order / momentum_combo: Blade is the BIG STEP 3 FINISHER!
    const isMega = comboStep === 2;
    const isStaggerHit = staggerTimer > 0;
    const mult = isMega ? (model === 'momentum_combo' ? 3.8 : 3.2) : isStaggerHit ? 1.8 : 1.0;
    const powerBase = model === 'momentum_combo' ? 1.55 : 2.1;
    // EXPOSE stays active during detonation!
    dealHit(atk * powerBase * mult, false, isMega);
    if (isMega) {
      exposed = 0;
      comboStep = 0;
      chainTimer = 0;
      chainsCompleted += 1;
      // Big juicy flow refund into next chain!
      cd[2] = Math.max(0, cd[2] - 1.2);
      cd[3] = Math.max(0, cd[3] - 1.2);
      if (staggerTimer > 0) crackPlates(0); // keep beating down during stun
    } else if (!isStaggerHit) {
      // Off-order Blade resets chain momentum slightly (light quick slash)
      comboStep = 0;
      crackPlates(0.35);
    }
  };

  const castParry = () => {
    cd[1] = baseCd[1];
    actions += 1;
    const isPerfect = teleActive && teleElapsed >= teleDur - parryWin;
    if (isPerfect) {
      parries += 1;
      teleActive = false;
      teleCd = 5.2;
      exposed = 7.5;
      if (model === 'baseline') {
        dealHit(atk * 4.6, false, true);
      } else if (model === 'stagger_plates') {
        crackPlates(2);
        dealHit(atk * 3.0, false, true);
      } else {
        // Perfect Parry cracks 2 plates AND skips straight to Step 3: DETONATE!
        comboStep = 2;
        chainTimer = 6.5;
        cd[0] = 0; // INSTANT Finisher ready!
        crackPlates(2);
        dealHit(atk * 2.4, false, true);
      }
    }
  };

  const castRelic = () => {
    cd[2] = baseCd[2];
    if (model === 'momentum_combo') gcd = 0.65;
    actions += 1;
    exposed = 8.0;
    if (teleActive) {
      teleActive = false;
      teleCd = 5.0;
      spikes += 1;
      if (usesPlates) crackPlates(1.5);
    } else if (usesPlates) {
      crackPlates(1);
    }

    if (model === 'hybrid_order' || model === 'momentum_combo') {
      // Relic is ideal STEP 1 (Prime!)
      if (comboStep === 0) {
        comboStep = 1;
        chainTimer = 6.5;
        cd[3] = Math.max(0, cd[3] - 1.1); // Lighting up Companion!
      } else if (comboStep === 1) {
        comboStep = 2;
        chainTimer = 6.5;
        cd[0] = Math.max(0, cd[0] - 1.1);
      }
      dealHit(atk * 1.4, false, false);
      return;
    }
    dealHit(atk * 1.7, false, false);
  };

  const castCompanion = () => {
    cd[3] = baseCd[3];
    if (model === 'momentum_combo') gcd = 0.65;
    actions += 1;

    if (model === 'baseline') {
      dealHit(atk * 2.0, false, false);
      return;
    }
    if (usesPlates) crackPlates(1);

    if (model === 'hybrid_order' || model === 'momentum_combo') {
      // Companion is ideal STEP 2 (Crack!) after Relic!
      if (comboStep === 1) {
        comboStep = 2;
        chainTimer = 6.5;
        cd[0] = 0; // INSTANT Step 3 DETONATE glow on Blade!
        exposed = Math.max(exposed, 6.5);
        dealHit(atk * 1.9, false, false);
      } else {
        // Out of order: still useful chip + small stagger, keeps/sets step 1
        comboStep = Math.max(comboStep, 1) as 0 | 1 | 2;
        chainTimer = 5.5;
        dealHit(atk * 1.2, false, false);
      }
      return;
    }
    exposed = Math.max(exposed, 6.0);
    dealHit(atk * 1.8, false, false);
  };

  while (t < maxT && bossHp > 0 && heroHp > 0) {
    totalTicks += 1;
    gcd = Math.max(0, gcd - dt);
    for (let i = 0; i < 4; i++) cd[i] = Math.max(0, cd[i] - dt);
    exposed = Math.max(0, exposed - dt);
    if (chainTimer > 0) {
      chainTimer = Math.max(0, chainTimer - dt);
      if (chainTimer === 0) comboStep = 0;
    }
    if (staggerTimer > 0) {
      staggerTimer = Math.max(0, staggerTimer - dt);
      if (staggerTimer === 0 && usesPlates) plates = maxPlates;
    }

    if (gcd > 0.05 || (cd[0] > 0.05 && cd[2] > 0.05 && cd[3] > 0.05)) deadTicks += 1;

    autoTimer -= dt;
    if (autoTimer <= 0) {
      autoTimer = 1.1;
      dealHit(atk * 0.9, true, false);
    }

    if (style === 'spam' && gcd <= 0) {
      // Blindly taps Blade -> Relic -> Companion (ignores order & parry)
      if (cd[0] <= 0) castBlade();
      else if (cd[2] <= 0) castRelic();
      else if (cd[3] <= 0) castCompanion();
    } else if (style === 'chained') {
      // Always reactive Parry on crimson flash (ignores GCD — snappy!)
      if (teleActive && teleElapsed >= teleDur - parryWin && cd[1] <= 0) {
        castParry();
      } else if (gcd <= 0) {
        if (model === 'baseline') {
          if (exposed <= 0 && cd[2] <= 0) castRelic();
          else if (exposed > 0 && cd[0] <= 0) castBlade();
          else if (cd[3] <= 0) castCompanion();
        } else if (model === 'stagger_plates') {
          if (staggerTimer > 0 && cd[0] <= 0) castBlade();
          else if (cd[2] <= 0) castRelic();
          else if (cd[3] <= 0) castCompanion();
          else if (plates > 0 && cd[0] <= 0) castBlade();
        } else {
          // Follows the glowing 1 -> 2 -> 3 chain!
          if (comboStep === 2 && cd[0] <= 0) castBlade();
          else if (comboStep === 1 && cd[3] <= 0) castCompanion();
          else if (comboStep === 0 && cd[2] <= 0) castRelic();
          else if (staggerTimer > 0 && cd[0] <= 0) castBlade();
        }
      }
    }

    if (staggerTimer <= 0) {
      if (teleActive) {
        teleElapsed += dt;
        if (teleElapsed >= teleDur) {
          teleActive = false;
          teleCd = 5.0;
          heroHp = Math.max(0, heroHp - Math.round(heroMaxHp * 0.42));
        }
      } else {
        teleCd -= dt;
        if (teleCd <= 0) {
          teleActive = true;
          teleElapsed = 0;
        }
        bossAtkTimer -= dt;
        if (bossAtkTimer <= 0) {
          bossAtkTimer = 2.1;
          heroHp = Math.max(0, heroHp - 38);
        }
      }
    }
    t += dt;
  }

  const avgNormal = normalHitCount > 0 ? normalHitSum / normalHitCount : 1;
  return {
    won: bossHp <= 0,
    killTimeSec: Number(t.toFixed(1)),
    peakHitPct: Number(((peakHit / bossMaxHp) * 100).toFixed(1)),
    burstRatio: Number((peakHit / Math.max(1, avgNormal)).toFixed(1)),
    deadTimePct: Number(((deadTicks / Math.max(1, totalTicks)) * 100).toFixed(1)),
    spikesPerFight: spikes,
    chainsCompleted,
    parries,
    bossHp: bossMaxHp,
    apm: Number(((actions / Math.max(1, t)) * 60).toFixed(1)),
  };
}

const models: Model[] = ['baseline', 'stagger_plates', 'hybrid_order', 'momentum_combo'];
console.log('\n=== SOLO BOSS FUN-FACTOR SIMULATION ROUND 2 (BOSS 1: KAELEN) ===\n');
console.log(
  'MODEL           | STYLE   | WIN | TIME  | PEAK% HP | BURSTx | DEAD% | CHAINS | PARRY | APM',
);
console.log(
  '----------------+---------+-----+-------+----------+--------+-------+--------+-------+-----',
);

for (const model of models) {
  const idle = runSoloBossModel(model, 'idle', 42);
  const spam = runSoloBossModel(model, 'spam', 42);
  const chain = runSoloBossModel(model, 'chained', 42);
  const dpsSpam = (spam.won ? spam.bossHp : spam.bossHp * 0.5) / Math.max(1, spam.killTimeSec);
  const dpsChain = (chain.won ? chain.bossHp : chain.bossHp * 0.5) / Math.max(1, chain.killTimeSec);
  const gainPct = (((dpsChain - dpsSpam) / Math.max(1, dpsSpam)) * 100).toFixed(0);

  for (const [label, r] of [
    ['idle', idle],
    ['spam', spam],
    ['chained', chain],
  ] as const) {
    console.log(
      `${model.padEnd(15)} | ${label.padEnd(7)} | ${r.won ? 'YES' : 'NO '} | ${String(r.killTimeSec).padStart(4)}s | ${String(r.peakHitPct).padStart(6)}%  | ${String(r.burstRatio).padStart(5)}x | ${String(r.deadTimePct).padStart(4)}% | ${String(r.chainsCompleted).padStart(6)} | ${String(r.parries).padStart(5)} | ${String(r.apm).padStart(4)}`,
    );
  }
  console.log(`   -> Chained vs Spam speed/DPS gain: +${gainPct}%\n`);
}
