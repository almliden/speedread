import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../src/core/player/clock';
import { Player, type PlayerState } from '../../src/core/player/player';
import { tokenize } from '../../src/core/tokenizer/tokenize';

/** Every word is shown for 100 ms. */
function setup(text = 'one two three four') {
  const clock = new FakeClock();
  const player = new Player(tokenize(text, 'markdown'), () => 100, clock);
  const shown: number[] = [];
  const states: PlayerState[] = [];
  player.onWord.on((i) => shown.push(i));
  player.onStateChange.on((s) => states.push(s));
  return { clock, player, shown, states };
}

describe('Player', () => {
  it('shows each word in turn and then finishes', () => {
    const { clock, player, shown, states } = setup();
    player.start();
    clock.advance(1000);
    expect(shown).toEqual([0, 1, 2, 3]);
    expect(states).toEqual(['playing', 'finished']);
    expect(player.index).toBe(3);
  });

  it('starts from a given word', () => {
    const { clock, player, shown } = setup();
    player.start(2);
    clock.advance(1000);
    expect(shown).toEqual([2, 3]);
  });

  it('pauses and resumes on the same word', () => {
    const { clock, player, shown } = setup();
    player.start();
    clock.advance(150); // now on word 1
    player.pause();
    clock.advance(1000);
    expect(shown).toEqual([0, 1]);

    player.resume();
    clock.advance(1000);
    expect(shown).toEqual([0, 1, 1, 2, 3]);
  });

  it('seeks while paused without starting', () => {
    const { clock, player, shown } = setup();
    player.start();
    player.pause();
    player.seek(3);
    clock.advance(1000);
    expect(player.state).toBe('paused');
    expect(shown).toEqual([0, 3]);
  });

  it('stop cancels the timer', () => {
    const { clock, player, shown } = setup();
    player.start();
    player.stop();
    clock.advance(1000);
    expect(shown).toEqual([0]);
    expect(player.state).toBe('idle');
  });

  it('passes words-since-resume to the duration function (for ramp-up)', () => {
    const clock = new FakeClock();
    const seen: number[] = [];
    const player = new Player(tokenize('a b c', 'markdown'), (_t, n) => (seen.push(n), 100), clock);
    player.start();
    clock.advance(150);
    player.pause();
    player.resume();
    expect(seen).toEqual([0, 1, 0]);
  });

  it('finishes immediately when there is nothing to read', () => {
    const { player, states } = setup('');
    player.start();
    expect(states).toEqual(['finished']);
  });
});
