// A cartoon boxing match on the mound. The server times every punch, so both screens agree on what landed.
// Jab: quick, and interrupts a haymaker. Haymaker: slow and heavy, breaks a block. Block: stops jabs and leaves the puncher off balance.
export const JAB = { land: 170, total: 400, dmg: 8 }, HOOK = { land: 520, total: 980, dmg: 24 };
const STUN = 620, HURT = 240, BLOCK_HOLD = 1500, BLOCK_REST = 450;

export class Brawl {
  // timers come from the room so a closed room stops its fight
  constructor({ after, now, say, done, power = [1, 1], ms = 20000 }) {
    Object.assign(this, { after, now, say, done, power, hp: [100, 100], f: [0, 1].map(() => ({ until: 0, block: 0, rest: 0, seq: 0 })), over: false, end: now() + ms });
    after(ms, () => this.finish());
  }
  act(i, a) {
    const t = this.now(), me = this.f[i]; if (this.over || t < me.until) return;
    if (a === 'block') { if (me.block > t || t < me.rest) return; me.block = t + BLOCK_HOLD; me.rest = me.block + BLOCK_REST; return this.say({ act: 'block', seat: i, hold: BLOCK_HOLD }); }
    if (a === 'drop') { if (me.block > t) { me.rest = t + BLOCK_REST; me.block = 0; this.say({ act: 'drop', seat: i }); } return; }
    const K = a === 'jab' ? JAB : a === 'hook' ? HOOK : null; if (!K) return;
    if (me.block > t) me.rest = t + BLOCK_REST; me.block = 0; me.until = t + K.total; const seq = ++me.seq; this.say({ act: a, seat: i });
    this.after(K.land, () => { if (!this.over && me.seq === seq) this.land(i, a, K); });
  }
  land(i, a, K) {
    const t = this.now(), me = this.f[i], o = 1 - i, you = this.f[o]; let dmg = K.dmg * this.power[i];
    if (you.block > t) {
      if (a === 'jab') { me.until = t + STUN; me.seq++; return this.say({ act: 'blocked', seat: i, stun: STUN }); }
      dmg *= 0.6; you.block = 0; you.rest = t + 900;
    }
    this.hp[o] = Math.max(0, Math.round(this.hp[o] - dmg)); you.seq++; you.until = Math.max(t + HURT * (a === 'hook' ? 2 : 1), 0); this.say({ act: 'hit', seat: o, by: a, hp: this.hp });
    if (this.hp[o] <= 0) this.finish();
  }
  finish() { if (this.over) return; this.over = true; const [a, b] = this.hp; this.done(a > b ? 0 : b > a ? 1 : -1, this.hp); }
}
