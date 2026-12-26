import * as Phaser from 'phaser';
import type { Game } from '../core/game';
import { Gallery } from '../core/boss';
import { inCircle } from '../core/geometry';
import { drawBlastZone, drawGauge, drawOwner, drawReticle, reticleBox, type Point } from './effects';
import { toAim, toScreen, type Layout } from './layout';
import type { StreetScene } from './scene';

/** 雙人時兩個人的代表色；計分板的顏色在 style.css 的 --p1、--p2 */
export const PLAYER_TINTS = [0xff9a3d, 0x3fe0d0];

/** 一位真人玩家在畫布上的東西：砲台、準星、火箭環、飛行中的導彈。 */
export class Gunner {
  aim: Point = { x: 0, y: 0 };
  /** 彩票飛往計分板的位置（像素） */
  goal: Point = { x: 0, y: 0 };
  recoil = 0;
  private readonly turret: Phaser.GameObjects.Image;
  private readonly base: Phaser.GameObjects.Image;
  private readonly muzzle: Phaser.GameObjects.Image;
  private readonly missile: Phaser.GameObjects.Image;
  private readonly reticle: Phaser.GameObjects.Graphics;
  private readonly gauge: Phaser.GameObjects.Graphics;
  private trail = 0;

  constructor(private readonly scene: StreetScene, readonly index: number, depth: { turret: number; reticle: number; missile: number }) {
    const image = (key: string, at: number) => scene.add.image(0, 0, key).setDepth(at).setVisible(false);
    this.turret = image(scene.turretKey('pistol'), depth.turret).setOrigin(0.5, 200 / 256);
    this.base = image(scene.baseKey(), depth.turret + 1);
    this.muzzle = image('bang', depth.turret - 1);
    this.missile = image('rocket', depth.missile);
    this.reticle = scene.add.graphics().setDepth(depth.reticle);
    this.gauge = scene.add.graphics().setDepth(depth.turret + 2);
  }

  /** 砲台轉軸的位置：單人在正中央，雙人各在自己那一半的中間 */
  get stand() {
    const { layout, duo } = this.scene;
    const scale = this.scene.turretScale();
    return { x: layout.width * (duo ? 0.25 + this.index * 0.5 : 0.5), y: layout.height - 46 * scale * 1.2, scale };
  }

  get tip(): Point {
    const { x, y, scale } = this.stand;
    const reach = 100 * scale;
    return { x: x + Math.sin(this.turret.rotation) * reach, y: y - Math.cos(this.turret.rotation) * reach };
  }

  hide(): void {
    for (const part of [this.turret, this.base, this.muzzle, this.missile]) part.setVisible(false);
    this.reticle.clear();
    this.gauge.clear();
  }

  /** 瞄準或飛行中的爆炸圈，以及會被炸到的怪 */
  zone(game: Game, layout: Layout) {
    const { launcher } = game.players[this.index]!;
    if (!launcher.aiming && !launcher.flight) return undefined;
    const { radius } = launcher;
    const { u, v } = launcher.flight ?? toAim(layout, this.aim.x, this.aim.y);
    return {
      ...toScreen(layout, u, v), radius: radius * layout.k, left: launcher.aimLeft / game.config.rocket.aimSeconds,
      caught: inCircle(game.targets, u, v, radius, game.config.camera).map((t) => t.id),
    };
  }

  draw(game: Game, zone: ReturnType<Gunner['zone']>, dt: number): void {
    const { scene, aim, index } = this;
    const player = game.players[index]!;
    const { launcher } = player;
    const now = scene.time.now;
    // 射氣球、打章魚燒和花燈龍一律用普通槍，不耗子彈
    const free = game.jackpot.active || (game.boss.active && game.boss instanceof Gallery);
    const weapon = free ? 'pistol' : player.weapon;
    const evolved = !free && game.evolved(player);
    this.recoil = Math.max(0, this.recoil - dt * 9);
    this.turret.setVisible(true);
    this.base.setVisible(true);
    this.muzzle.setVisible(this.recoil > 0.35);
    this.reticle.clear();
    this.gauge.clear();
    const { x, y, scale } = this.stand;
    const angle = Phaser.Math.Clamp(Math.atan2(aim.x - x, y - aim.y), -1.45, 1.45);
    const back = this.recoil * 9 * scale;
    this.turret
      .setTexture(launcher.aiming || launcher.flight ? scene.turretKey('rocket') : scene.turretKey(weapon, evolved))
      .setRotation(angle)
      .setPosition(x - Math.sin(angle) * back, y + Math.cos(angle) * back)
      .setScale(0.62 * scale);
    this.base.setTexture(scene.baseKey()).setPosition(x, y).setScale(0.5 * scale);
    const { tip } = this;
    this.muzzle.setPosition(tip.x, tip.y).setScale(0.42 * scale * (0.6 + this.recoil)).setRotation(this.recoil * 3);
    drawGauge(this.gauge, { x, y }, scale, launcher.charge / game.config.rocket.need, 0.5 + Math.sin(now * 0.012) / 2);
    this.drawMissile(game, dt);
    const k = scene.lineScale();
    const own = scene.duo ? PLAYER_TINTS[index]! : undefined;
    if (zone) {
      drawBlastZone(this.reticle, zone, zone.radius, k, zone.left, now * 0.0015, own);
      if (own) drawOwner(this.reticle, { x: zone.x + zone.radius * 0.8, y: zone.y - zone.radius * 0.8 }, k, own, index);
      return;
    }
    // 點珍奶魔王時不用瞄準
    if (game.boss.active && !free) return;
    drawReticle(this.reticle, aim, k, weapon, player.weaponLeft / player.weaponSeconds, player.ledger.ammo === 0 && !free, scene.reticle, now * 0.0015, evolved, own);
    const { hw, hh } = reticleBox(weapon, evolved);
    if (own) drawOwner(this.reticle, { x: aim.x + (hw + 6) * k, y: aim.y - (hh + 6) * k }, k, own, index);
  }

  private drawMissile(game: Game, dt: number): void {
    const { scene, missile } = this;
    const { layout } = scene;
    const { flight } = game.players[this.index]!.launcher;
    missile.setVisible(flight !== undefined);
    if (!flight) return;
    const t = Phaser.Math.Clamp(1 - flight.left / game.config.rocket.flight, 0, 1);
    const from = this.stand;
    const to = toScreen(layout, flight.u, flight.v);
    const lift = layout.height * 0.34;
    const at = (n: number) => ({ x: from.x + (to.x - from.x) * n, y: from.y + (to.y - from.y) * n - Math.sin(n * Math.PI) * lift });
    const [p, next] = [at(t), at(t + 0.02)];
    const size = Phaser.Math.Linear(0.62 * from.scale, 0.34 * scene.lineScale(), t);
    missile.setPosition(p.x, p.y).setRotation(Math.atan2(next.y - p.y, next.x - p.x) + Math.PI / 2).setScale(size);
    this.trail += dt;
    if (this.trail < 0.03) return;
    this.trail = 0;
    scene.burst('smoke', 1, p.x, p.y, size * 0.9);
  }
}
