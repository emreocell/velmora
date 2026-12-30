import { describe, expect, it } from 'vitest';
import { Bindings, COMMANDS, DEFAULT_CODES, refusal } from './bindings';
import { KeyNames, padName } from './keyNames';
import { FrameMeter } from './meter';

const all = (b: Bindings): string[] => COMMANDS.map((c) => b.codeOf(c));

describe('tuş bağlama', () => {
  it('çakışan tuş yer değiştirir, hiçbir iş tuşsuz kalmaz', () => {
    const b = new Bindings();
    expect(b.assign('fire', 'KeyF')).toBe('photo');
    expect([b.codeOf('fire'), b.codeOf('photo'), b.commandOf('KeyF'), b.commandOf('Digit1')]).toEqual(['KeyF', 'Digit1', 'fire', 'photo']);
    expect(new Set(all(b)).size).toBe(COMMANDS.length);
    // Satırın kendi dönüşü de aynı kuralla: öteki iş eski tuşuna kavuşur.
    b.assign('fire', DEFAULT_CODES.fire); expect(b.untouched).toBe(true);
  });
  it('boş tuş ve fare düğmesi kimseyi yerinden etmez', () => {
    const b = new Bindings(); expect(b.assign('bag', 'Mouse3')).toBeNull(); expect(b.commandOf('Mouse3')).toBe('bag'); expect(b.commandOf('KeyB')).toBeUndefined();
  });
  it('yasak ve tanınmayan tuş atanmaz', () => {
    const b = new Bindings();
    for (const code of ['Escape', 'F5', 'F11', 'F12', 'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight', '', 'Unidentified', 'BrowserBack']) { expect(refusal(code), code).not.toBeNull(); b.assign('fire', code); }
    expect(b.untouched).toBe(true);
    for (const code of ['KeyF', 'F6', 'Mouse1', 'Mouse4', 'AltLeft', 'Numpad5', 'IntlBackslash']) expect(refusal(code), code).toBeNull();
  });
  it('oklar ikinci hareket setidir; başka işe verilen ok setten çıkar', () => {
    const b = new Bindings(); expect(b.actionOf('ArrowUp')).toBe('forward');
    b.assign('forward', 'KeyI'); expect([b.actionOf('KeyI'), b.actionOf('ArrowUp'), b.actionOf('KeyW')]).toEqual(['forward', 'forward', undefined]);
    b.assign('map', 'ArrowUp'); expect([b.commandOf('ArrowUp'), b.actionOf('ArrowUp'), b.actionOf('ArrowDown')]).toEqual(['map', undefined, 'back']);
    b.reset(); expect(b.actionOf('ArrowUp')).toBe('forward');
  });
  it('iki Shift tek tuştur', () => {
    const b = new Bindings(); expect(b.actionOf('ShiftRight')).toBe('dash'); expect(b.assign('jump', 'ShiftRight')).toBe('dash'); expect(b.actionOf('ShiftLeft')).toBe('jump');
  });
  it('kayıt gidip gelir, yalnız değişeni taşır', () => {
    const a = new Bindings(), b = new Bindings(); expect(a.save()).toBeUndefined();
    a.assign('fire', 'KeyF'); a.assign('attack', 'Mouse4'); a.assign('jump', 'KeyW'); expect(Object.keys(a.save()!)).toHaveLength(5);
    b.load(JSON.parse(JSON.stringify(a.save()))); expect(all(b)).toEqual(all(a));
  });
  it('bozuk, eski ya da eksik kayıt varsayılana düşer', () => {
    const b = new Bindings();
    for (const kept of [null, undefined, 3, 'KeyF', [], { fire: 7 }, { fire: 'Escape' }, { fire: 'saçma' }, { uçan: 'KeyF' }, { constructor: 'KeyF' }]) { b.load(kept); expect(b.untouched, JSON.stringify(kept)).toBe(true); }
    b.load({ fire: 'KeyX', frost: 'KeyX', wind: null, storm: 'KeyZ' });
    expect([b.codeOf('fire'), b.codeOf('frost'), b.codeOf('wind'), b.codeOf('storm')]).toEqual(['KeyX', 'Digit2', 'Digit3', 'KeyZ']);
    // Eski kayıt sonradan eklenen bir işin tuşunu almış olabilir.
    b.load({ fire: 'KeyF' }); expect(new Set(all(b)).size).toBe(COMMANDS.length);
  });
});

describe('tuş adları', () => {
  const press = (code: string, key: string) => ({ code, key, shiftKey: false, altKey: false, ctrlKey: false });
  it('harf düzenden gelir: F klavyede KeyF tuşunun üstünde A yazar', () => {
    const n = new KeyNames(); expect(n.of('KeyF', 'tr')).toBe('F');
    n.hear(press('KeyF', 'a')); n.hear(press('KeyS', 'i')); n.hear(press('KeyD', 'ı')); expect([n.of('KeyF', 'tr'), n.of('KeyS', 'tr'), n.of('KeyD', 'tr')]).toEqual(['A', 'İ', 'I']);
    const next = new KeyNames(); next.load(n.save()); expect(next.of('KeyF', 'tr')).toBe('A');
  });
  it('fare, boşluk ve sayı takımı kendi adıyla yazılır; bozuk ad atlanır', () => {
    const n = new KeyNames(); n.load({ KeyF: 'uzun', Escape: 'x', KeyG: 5 });
    expect(['Mouse0', 'Mouse2', 'Mouse1', 'Mouse3', 'Mouse4', 'Space', 'Digit4', 'Numpad4', 'KeyF', 'KeyG'].map((c) => n.of(c, 'tr'))).toEqual(['Sol tık', 'Sağ tık', 'Orta tık', 'Yan tuş 1', 'Yan tuş 2', 'Boşluk', '4', 'Num 4', 'F', 'G']);
  });
  it('kol düğmesi kolun kendi işaretiyle yazılır', () => {
    expect(padName('jump', 'Xbox 360 Controller')).not.toBe(padName('jump', 'DualSense (Vendor: 054c)')); expect(padName('forward', '')).toBe('L ↑');
  });
});

describe('kare sayacı', () => {
  it('ortalama yalnız son 1 saniyeye bakar', () => {
    const m = new FrameMeter(); expect([m.mean(), m.slowest()]).toEqual([0, 0]);
    for (let i = 0; i < 100; i++) m.push(50); for (let i = 0; i < 100; i++) m.push(10);
    expect(m.mean()).toBeCloseTo(10); m.clear(); expect(m.mean()).toBe(0);
  });
  it('en yavaş yüzde bir, son 10 saniyenin en uzun kareleridir', () => {
    const m = new FrameMeter(); m.push(900); for (let i = 0; i < 1100; i++) m.push(i === 500 ? 80 : i === 600 ? 60 : 10);
    // 10 sn yaklaşık 990 karedir: en yavaş on karenin ikisi uzun.
    expect(m.slowest()).toBeCloseTo((80 + 60 + 8 * 10) / 10, 0);
  });
  it('geçmişi dolunca eskisinin üstüne yazar', () => { const m = new FrameMeter(); for (let i = 0; i < 9000; i++) m.push(2); expect(m.mean()).toBeCloseTo(2); expect(m.slowest()).toBeCloseTo(2); });
});
