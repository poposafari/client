import { IGamePhase } from '@poposafari/core';
import { GameScene } from '@poposafari/scenes';
import type { CostumeData } from '@poposafari/types';
import { ANIMATION, BGM, DEPTH, MAP, PC_BG_CNT, SFX, TEXTURE, TILE } from '@poposafari/types';
import {
  createAnimationFromFrameNames,
  createSpriteAnimation,
  getSpriteAnimationFrames,
} from '@poposafari/utils';
import { LoadingUi } from './loading.ui';
import { WelcomePhase } from '../welcome/welcome.phase';
import {
  p001Config,
  p002Config,
  p003Config,
  p004Config,
  p005Config,
  p006Config,
  p007Config,
  p008Config,
  p009Config,
} from '../overworld';
import {
  PET_EMOTION_IDS,
  petEmotionAnimKey,
  petEmotionFramePair,
} from '../overworld/objects/pet-emotion';
import { BALL_IDS, ballOpenTexture, ballThrowTexture } from '../battle/ball-rules';

import {
  MAP_MASTER_IDS,
  P001_POKEMON_NPC,
  STARTER_POKEDEX_IDS,
} from '@poposafari/core/master.data.ts';
import {
  s000Config,
  s001Config,
  s002Config,
  s003Config,
  s004Config,
  s005Config,
  s006Config,
  s007Config,
  s008Config,
  s009Config,
  s010Config,
  s011Config,
  s012Config,
  s013Config,
  s014Config,
  s015Config,
  s016Config,
  s017Config,
  s018Config,
  s019Config,
  s020Config,
  s021Config,
  s022Config,
  s023Config,
  s024Config,
  s025Config,
  s026Config,
  s027Config,
  s028Config,
  s029Config,
  s030Config,
  s031Config,
  s032Config,
  s033Config,
  s034Config,
  s035Config,
  s036Config,
  s037Config,
  s038Config,
  s039Config,
  s040Config,
  s041Config,
  s042Config,
  s043Config,
  s044Config,
  s045Config,
  s046Config,
} from '../overworld/maps/safari';
import {
  FOG_TEXTURE_KEYS,
  RAIN_ANIM_KEY,
  RAIN_TEXTURE_KEY,
  SAND_TEXTURE_KEYS,
  SAND_TILE_TEXTURE_KEY,
  SNOW_TEXTURE_KEYS,
  SNOW_TILE_TEXTURE_KEY,
} from '@poposafari/utils/weather-overlay';

const MAX_NPC = 34;
const MAX_DOOR = 19;
const MAX_NPC_1 = 1;
const SPECIAL_NPC_1_INDICES = new Set<number>([0]);

/** id like "skin_0" | "outfit_0" | "hair_0" -> numeric suffix "0" */
function idToSuffix(id: string): string {
  const match = id.match(/\d+/);
  return match ? match[0] : id;
}

export class LoadingPhase implements IGamePhase {
  private ui!: LoadingUi;

  constructor(private scene: GameScene) {}

  async enter(): Promise<void> {
    this.ui = new LoadingUi(this.scene);
    this.ui.show();

    await this.loadAssets();
    this.createSprite();
    // this.applyCustomCursor();

    this.scene.switchPhase(new WelcomePhase(this.scene));
  }

  private applyCustomCursor(): void {
    this.scene.input.setDefaultCursor('none');

    const cursor = this.scene.add
      .image(0, 0, TEXTURE.CURSOR_MOUSE)
      .setOrigin(0, 0.5)
      .setScale(1.2)
      .setAngle(100)
      .setScrollFactor(0)
      .setDepth(DEPTH.CURSOR)
      .setVisible(false);

    this.scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      cursor.setVisible(true).setPosition(p.x + 8, p.y + 5);
    });
  }

  exit(): void {
    this.ui.hide();
    this.ui.destroy();
  }

  private loadMasterData(): void {
    const item = this.scene.cache.json.get('item');
    const pokemon = this.scene.cache.json.get('pokemon');
    const costume = this.scene.cache.json.get('costume');
    const mapArea = this.scene.cache.json.get('map-area');

    const map: Record<string, unknown> = {};
    for (const id of MAP_MASTER_IDS) {
      const entry = this.scene.cache.json.get(`map.${id}`);
      if (entry) map[id] = entry;
    }

    this.scene.getMasterData().loadJsonDataFromCache(costume, item, pokemon, mapArea, map);
  }

  /** 1차: JSON만 로드(0→50%). 2차: Master 반영 후 포켓몬+나머지(50→100%). */
  private async loadAssets(): Promise<void> {
    return new Promise((resolve) => {
      let phase: 1 | 2 = 1;

      this.scene.load.on('progress', (value: number) => {
        const normalized = phase === 1 ? value * 0.5 : 0.5 + value * 0.5;
        this.ui.setPercentText(normalized);
      });

      this.scene.load.on('fileprogress', (file: Phaser.Loader.File) => {
        this.ui.setAssetText(file.key);
      });

      this.scene.load.on('complete', () => {
        if (phase === 1) {
          phase = 2;
          this.loadMasterData();
          this.loadPokemonAssets();
          this.loadItemAssets();
          this.loadImageAndSprite();
          this.loadWeatherAssets();
          this.loadMap();
          this.loadAudio();
          this.scene.load.start();
        } else {
          this.scene.load.off('progress');
          this.scene.load.off('fileprogress');
          this.scene.load.off('complete');
          resolve();
        }
      });

      this.loadJson();
      this.scene.load.start();
    });
  }

  private loadJson() {
    this.scene.loadJson('item', 'master', 'item');
    this.scene.loadJson('pokemon', 'master', 'pokemon');
    this.scene.loadJson('costume', 'master', 'costume');
    this.scene.loadJson('map-area', 'master', 'map-area');
    for (const id of MAP_MASTER_IDS) {
      this.scene.loadJson(`map.${id}`, 'master/map', id);
    }
  }

  private loadPokemonAssets(): void {
    const path = 'ui/pokemons';
    this.scene.load.multiatlas('pokemon.front', `${path}/pokemon.front.json`, path);
    this.scene.load.multiatlas('pokemon.icon', `${path}/pokemon.icon.json`, path);
    this.scene.load.multiatlas('pokemon.overworld', `${path}/pokemon.overworld.json`, path);
    this.scene.load.multiatlas(
      'pokemon.overworld_swimming',
      `${path}/pokemon.overworld_swimming.json`,
      path,
    );
    this.scene.loadAtlas('pokemon_call', path, 'pokemon_call', 'pokemon_call');
    this.scene.loadAtlas('pokemon_recall', path, 'pokemon_recall', 'pokemon_recall');

    for (const id of STARTER_POKEDEX_IDS) {
      if (!this.scene.cache.audio.has(id)) {
        this.scene.loadAudio(id, 'audio/pokemon', id, 'ogg');
      }
    }

    for (const id of P001_POKEMON_NPC) {
      if (!this.scene.cache.audio.has(id)) {
        this.scene.loadAudio(id, 'audio/pokemon', id, 'ogg');
      }
    }

    this.scene.loadAtlas(TEXTURE.OVERWORLD_SHINY, path, 'overworld_shiny', 'overworld_shiny');
  }

  private loadItemAssets(): void {
    for (const item of this.scene.getMasterData().getItemDataKeys()) {
      if (item.startsWith('move_')) {
        const moveName = item.split('_')[1];
        let moveKey = 'normal';

        switch (moveName) {
          case 'fly':
            moveKey = 'flying';
            break;
          case 'surf':
          case 'waterfall':
          case 'dive':
            moveKey = 'water';
            break;
          case 'rock-smash':
            moveKey = 'fighting';
            break;
          case 'ancient-power':
          case 'rollout':
            moveKey = 'rock';
            break;
          case 'dragon-pulse':
          case 'dragon-cheer':
            moveKey = 'dragon';
            break;
          case 'taunt':
            moveKey = 'dark';
            break;
          case 'twin-beam':
          case 'psyshield-bash':
            moveKey = 'psychic';
            break;
          case 'rage-fist':
            moveKey = 'ghost';
            break;
          case 'barb-barrage':
            moveKey = 'poison';
            break;
        }
        this.scene.loadImage(`move_${moveName}`, 'ui/items', `move_${moveKey}`);
      } else if (this.scene.getMasterData().getItemData(item)?.category === 'gummi') {
        this.scene.loadImage(item, 'ui/items/gummies', item);
      } else if (item.endsWith('-ball')) {
        this.scene.loadImage(item, 'ui/items/balls', item);
      } else {
        this.scene.loadImage(item, 'ui/items', item);
      }
    }
  }

  // private loadPokemonAssets(): void {
  //   console.log('이거 설마? 2번 호출되나?');
  //   let pokedex = '0000';
  //   let form = '';
  //   this.scene.loadImage(`pokemon.front.${pokedex}`, 'ui/pokemon/front', `${pokedex}`);
  //   this.scene.loadAtlas(
  //     `pokemon.icon.${pokedex}`,
  //     'ui/pokemon/icon',
  //     `${pokedex}`,
  //     'pokemon_icon',
  //   );
  //   this.scene.loadAtlas(
  //     `pokemon.overworld.${pokedex}`,
  //     'ui/pokemon/overworld',
  //     `${pokedex}`,
  //     `pokemon_overworld_0`,
  //   );

  //   for (const pokemon of this.scene.getMasterData().getPokemonDataKeys()) {
  //     const firstUnderscoreIndex = pokemon.indexOf('_');
  //     let pokedex = pokemon;
  //     form = '';
  //     if (firstUnderscoreIndex !== -1) {
  //       pokedex = pokemon.substring(0, firstUnderscoreIndex);
  //       form = '_' + pokemon.substring(firstUnderscoreIndex + 1);
  //     }

  //     this.scene.loadImage(`pokemon.front.${pokedex}${form}`, 'ui/pokemon/front', `${pokemon}`);
  //     this.scene.loadImage(
  //       `pokemon.front.${pokedex}s${form}`,
  //       'ui/pokemon/front/shiny',
  //       `${pokemon}`,
  //     );

  //     if (femalePokemonFrontPokedex.includes(pokedex)) {
  //       this.scene.loadImage(
  //         `pokemon.front.${pokedex}${form}_female`,
  //         'ui/pokemon/front',
  //         `${pokemon}`,
  //       );
  //       this.scene.loadImage(
  //         `pokemon.front.${pokedex}s${form}_female`,
  //         'ui/pokemon/front/shiny',
  //         `${pokemon}`,
  //       );
  //     }

  //     this.scene.loadAtlas(
  //       `pokemon.icon.${pokedex}${form}`,
  //       'ui/pokemon/icon',
  //       `${pokemon}`,
  //       'pokemon_icon',
  //     );
  //     this.scene.loadAtlas(
  //       `pokemon.icon.${pokedex}s${form}`,
  //       'ui/pokemon/icon/shiny',
  //       `${pokemon}`,
  //       'pokemon_icon',
  //     );

  //     if (femalePokemonIconPokedex.includes(pokedex)) {
  //       this.scene.loadAtlas(
  //         `pokemon.icon.${pokedex}${form}_female`,
  //         'ui/pokemon/icon',
  //         `${pokemon}`,
  //         'pokemon_icon',
  //       );
  //       this.scene.loadAtlas(
  //         `pokemon.icon.${pokedex}s${form}_female`,
  //         'ui/pokemon/icon/shiny',
  //         `${pokemon}`,
  //         'pokemon_icon',
  //       );
  //     }

  //     if (
  //       !pokemon.includes('mega') &&
  //       !pokemon.includes('primal') &&
  //       !pokemon.includes('sunshine') &&
  //       !pokemon.includes('zen') &&
  //       !pokemon.includes('ash') &&
  //       !pokemon.includes('blade') &&
  //       !pokemon.includes('complete') &&
  //       !pokemon.includes('school') &&
  //       !pokemon.includes('ultra') &&
  //       !pokemon.includes('gulping') &&
  //       !pokemon.includes('gorging') &&
  //       !pokemon.includes('noice') &&
  //       !pokemon.includes('dada') &&
  //       !pokemon.includes('stella')
  //     ) {
  //       if (pokemonCryNames.includes(pokedex))
  //         this.scene.loadAudio(`${pokedex}`, 'audio/pokemon', `${pokedex}`, 'ogg');

  //       if (bigSizePokemonOverworldPokedex.includes(pokedex)) {
  //         this.scene.loadAtlas(
  //           `pokemon.overworld.${pokedex}${form}`,
  //           'ui/pokemon/overworld',
  //           `${pokemon}`,
  //           `pokemon_overworld_1`,
  //         );
  //         this.scene.loadAtlas(
  //           `pokemon.overworld.${pokedex}s${form}`,
  //           'ui/pokemon/overworld/shiny',
  //           `${pokemon}`,
  //           `pokemon_overworld_1`,
  //         );

  //         if (femalePokemonOverworldPokedex.includes(pokedex)) {
  //           this.scene.loadAtlas(
  //             `pokemon.overworld.${pokedex}${form}_female`,
  //             'ui/pokemon/overworld',
  //             `${pokemon}`,
  //             `pokemon_overworld_1`,
  //           );
  //           this.scene.loadAtlas(
  //             `pokemon.overworld.${pokedex}s${form}_female`,
  //             'ui/pokemon/overworld/shiny',
  //             `${pokemon}`,
  //             `pokemon_overworld_1`,
  //           );
  //         }
  //       } else {
  //         this.scene.loadAtlas(
  //           `pokemon.overworld.${pokedex}${form}`,
  //           'ui/pokemon/overworld',
  //           `${pokemon}`,
  //           `pokemon_overworld_0`,
  //         );
  //         this.scene.loadAtlas(
  //           `pokemon.overworld.${pokedex}s${form}`,
  //           'ui/pokemon/overworld/shiny',
  //           `${pokemon}`,
  //           `pokemon_overworld_0`,
  //         );

  //         if (femalePokemonOverworldPokedex.includes(pokedex)) {
  //           this.scene.loadAtlas(
  //             `pokemon.overworld.${pokedex}${form}_female`,
  //             'ui/pokemon/overworld',
  //             `${pokemon}`,
  //             `pokemon_overworld_0`,
  //           );
  //           this.scene.loadAtlas(
  //             `pokemon.overworld.${pokedex}s${form}_female`,
  //             'ui/pokemon/overworld/shiny',
  //             `${pokemon}`,
  //             `pokemon_overworld_0`,
  //           );
  //         }
  //       }
  //     }
  //   }
  // }

  /** pokemon.icon 텍스처의 _0, _1 프레임을 그룹별로 애니메이션 등록 (Texture Packer 패킹 결과 기준) */
  private createPokemonIconAnimations(): void {
    const textureKey = 'pokemon.icon';
    const texture = this.scene.textures.get(textureKey);
    if (!texture || !texture.getFrameNames) return;

    const frameNames = texture.getFrameNames();
    const byBase = new Map<string, string[]>();

    for (const name of frameNames) {
      const match = name.match(/^(.+)_[01]$/);
      const base = match ? match[1] : name;
      if (!byBase.has(base)) byBase.set(base, []);
      byBase.get(base)!.push(name);
    }

    for (const [base, frames] of byBase) {
      const sorted = frames.sort((a, b) => a.localeCompare(b));
      const animKey = `pokemon.icon.${base}`;
      createAnimationFromFrameNames(this.scene, textureKey, animKey, sorted, 6, -1);
    }
  }

  /** pokemon.overworld: 0~3=DOWN, 4~7=LEFT, 8~11=RIGHT, 12~15=UP. 방향별 애니메이션 등록 */
  private createPokemonOverworldAnimations(): void {
    this.createPokemonOverworldAnimationsFor('pokemon.overworld', 'pokemon.overworld');
    this.createPokemonOverworldAnimationsFor(
      'pokemon.overworld_swimming',
      'pokemon.overworld_swimming',
    );
  }

  private createPokemonOverworldAnimationsFor(textureKey: string, animKeyPrefix: string): void {
    const texture = this.scene.textures.get(textureKey);
    if (!texture?.getFrameNames) return;

    const frameNames = texture.getFrameNames();
    const byBase = new Map<string, Map<number, string>>();

    for (const name of frameNames) {
      const match = name.match(/^(.+)_(\d+)(?:\.png)?$/);
      if (!match) continue;
      const base = match[1];
      const index = parseInt(match[2], 10);
      if (index < 0 || index > 15) continue;
      if (!byBase.has(base)) byBase.set(base, new Map());
      byBase.get(base)!.set(index, name);
    }

    const directionRanges = [
      ['down', 0, 3],
      ['left', 4, 7],
      ['right', 8, 11],
      ['up', 12, 15],
    ] as const;

    for (const [base, indexToFrame] of byBase) {
      for (const [dir, start, end] of directionRanges) {
        const frames: string[] = [];
        for (let i = start; i <= end; i++) {
          const frame = indexToFrame.get(i);
          if (!frame) break;
          frames.push(frame);
        }
        if (frames.length === end - start + 1) {
          const animKey = `${animKeyPrefix}.${base}.${dir}`;
          createAnimationFromFrameNames(this.scene, textureKey, animKey, frames, 8, -1);
        }
      }
    }
  }

  private createPokemonCallAnimation(): void {
    const key = 'pokemon_call.play';
    if (this.scene.anims.exists(key)) return;
    const frames = [
      'pokemon_call-0',
      'pokemon_call-1',
      'pokemon_call-2',
      'pokemon_call-3',
      'pokemon_call-4',
    ];
    createAnimationFromFrameNames(this.scene, 'pokemon_call', key, frames, 16, 0);
  }

  private createPokemonRecallAnimation(): void {
    const key = 'pokemon_recall.play';
    if (this.scene.anims.exists(key)) return;
    const frames = [
      'pokemon_recall-0',
      'pokemon_recall-1',
      'pokemon_recall-2',
      'pokemon_recall-3',
      'pokemon_recall-4',
    ];
    createAnimationFromFrameNames(this.scene, 'pokemon_recall', key, frames, 16, 0);
  }

  private loadWeatherAssets(): void {
    this.scene.loadAtlas(
      RAIN_TEXTURE_KEY,
      'ui/weather',
      RAIN_TEXTURE_KEY,
      RAIN_TEXTURE_KEY,
      'ui/weather',
    );

    for (const key of FOG_TEXTURE_KEYS) {
      this.scene.loadImage(key, 'ui/weather', key);
    }

    for (const key of SNOW_TEXTURE_KEYS) {
      this.scene.loadImage(key, 'ui/weather', key);
    }

    this.scene.loadImage(SNOW_TILE_TEXTURE_KEY, 'ui/weather', SNOW_TILE_TEXTURE_KEY);

    for (const key of SAND_TEXTURE_KEYS) {
      this.scene.loadImage(key, 'ui/weather', key);
    }

    this.scene.loadImage(SAND_TILE_TEXTURE_KEY, 'ui/weather', SAND_TILE_TEXTURE_KEY);
  }

  private createWeatherAnimations(): void {
    if (this.scene.anims.exists(RAIN_ANIM_KEY)) return;
    const frames = ['rain-0', 'rain-1', 'rain-2', 'rain-3'];
    createAnimationFromFrameNames(this.scene, RAIN_TEXTURE_KEY, RAIN_ANIM_KEY, frames, 16, 0);
  }

  private loadPlayerCostumeAssets(): void {
    const costume = this.scene.getMasterData().getCostume();
    const backBase = 'ui/players/back';
    const overworldBase = 'ui/players/overworld';

    // --- back ---
    for (const skinId of costume.skin) {
      const s = idToSuffix(skinId);
      this.scene.loadAtlas(
        `player_back_m_skin_${s}`,
        `${backBase}/skin`,
        `m_skin_${s}`,
        ANIMATION.PLAYER_BACK_SKIN,
        backBase,
      );
      this.scene.loadAtlas(
        `player_back_f_skin_${s}`,
        `${backBase}/skin`,
        `f_skin_${s}`,
        ANIMATION.PLAYER_BACK_SKIN,
        backBase,
      );
    }
    for (const g of ['m', 'f'] as const) {
      const genderKey = g === 'm' ? 'male' : 'female';
      const data = costume[genderKey];
      for (const outfitId of data.outfits) {
        const s = idToSuffix(outfitId);
        this.scene.loadAtlas(
          `player_back_${g}_outfit_${s}`,
          `${backBase}/outfit`,
          `${g}_outfit_${s}`,
          ANIMATION.PLAYER_BACK_SKIN,
          backBase,
        );
      }
      for (const row of data.hairs) {
        const [hairId, ...colors] = row;
        const hairSuffix = idToSuffix(hairId);
        for (const color of colors) {
          this.scene.loadAtlas(
            `player_back_${g}_hair_${hairSuffix}_${color}`,
            `${backBase}/hair`,
            `${g}_hair_${hairSuffix}_${color}`,
            ANIMATION.PLAYER_BACK_SKIN,
            backBase,
          );
        }
      }
    }

    // --- overworld (skin: no m/f in filename; outfit/hair: m/f) ---
    for (const skinId of costume.skin) {
      const s = idToSuffix(skinId);
      this.scene.loadAtlas(
        `player_overworld_skin_${s}`,
        `${overworldBase}/skin`,
        skinId,
        ANIMATION.PLAYER_OVERWORLD_SKIN,
        overworldBase,
      );
    }
    for (const g of ['m', 'f'] as const) {
      const genderKey = g === 'm' ? 'male' : 'female';
      const data = costume[genderKey];
      for (const outfitId of data.outfits) {
        const s = idToSuffix(outfitId);
        this.scene.loadAtlas(
          `player_overworld_${g}_outfit_${s}`,
          `${overworldBase}/outfit`,
          `${g}_outfit_${s}`,
          ANIMATION.PLAYER_OVERWORLD_SKIN,
          overworldBase,
        );
      }
      for (const row of data.hairs) {
        const [hairId, ...colors] = row;
        const hairSuffix = idToSuffix(hairId);
        for (const color of colors) {
          this.scene.loadAtlas(
            `player_overworld_${g}_hair_${hairSuffix}_${color}`,
            `${overworldBase}/hair`,
            `${g}_hair_${hairSuffix}_${color}`,
            ANIMATION.PLAYER_OVERWORLD_SKIN,
            overworldBase,
          );
        }
      }
    }
  }

  private loadImageAndSprite() {
    this.scene.loadImage(TEXTURE.BG_1, 'ui/bgs', 'bg_1');
    this.scene.loadImage(TEXTURE.BG_2, 'ui/bgs', 'bg_2');
    this.scene.loadImage(TEXTURE.BG_3, 'ui/bgs', 'bg_3');
    this.scene.loadImage(TEXTURE.BG_4, 'ui/bgs', 'bg_4');
    this.scene.loadImage(TEXTURE.BG_5, 'ui/bgs', 'bg_5');
    this.scene.loadImage(TEXTURE.BG_6, 'ui/bgs', 'bg_6');
    this.scene.loadImage(TEXTURE.BG_7, 'ui/bgs', 'bg_7');
    this.scene.loadImage(TEXTURE.BG_8, 'ui/bgs', 'bg_8');
    this.scene.loadImage(TEXTURE.BG_9, 'ui/bgs', 'bg_9');
    this.scene.loadImage(TEXTURE.BG_10, 'ui/bgs', 'bg_10');
    this.scene.loadImage(TEXTURE.BG_11, 'ui/bgs', 'bg_11');
    this.scene.loadImage(TEXTURE.BG_12, 'ui/bgs', 'bg_12');

    this.scene.loadImage(TEXTURE.BG_BLACK, 'ui/bgs', 'bg_black');
    this.scene.loadImage(TEXTURE.BG_PC, 'ui/bgs', 'bg_pc');
    this.scene.loadImage(TEXTURE.BG_EVOLVE, 'ui/bgs', 'bg_evolve');
    this.scene.loadImage(TEXTURE.BG_BAG_M, 'ui/bag', 'bg_m');
    this.scene.loadImage(TEXTURE.BG_BAG_F, 'ui/bag', 'bg_f');
    this.scene.loadImage(TEXTURE.BG_MART, 'ui/bgs', 'bg_mart');
    this.scene.loadImage(TEXTURE.BG_MART_SELL, 'ui/bgs', 'bg_sell');
    this.scene.loadImage(TEXTURE.BG_POKE_RADER, 'ui/bgs', 'bg_poke-rader');
    this.scene.loadImage(TEXTURE.BG_MAP, 'ui/map', 'bg_map');
    this.scene.loadImage(TEXTURE.MAP_ISLAND, 'ui/map', 'island');
    this.scene.loadImage(TEXTURE.MAP_TITLE, 'ui/map', 'map_title');
    this.scene.loadImage(TEXTURE.MAP_CURSOR, 'ui/map', 'map_cursor');
    this.scene.loadImage(TEXTURE.MAP_POINT_0, 'ui/map', 'map_point_0');
    this.scene.loadImage(TEXTURE.MAP_POINT_0_SEL, 'ui/map', 'map_point_0_sel');
    this.scene.loadImage(TEXTURE.MAP_POINT_1, 'ui/map', 'map_point_1');
    this.scene.loadImage(TEXTURE.MAP_POINT_1_SEL, 'ui/map', 'map_point_1_sel');
    this.scene.loadAtlas(TEXTURE.MAP_CURSOR_SEL, 'ui/map', 'map_cursor_sel', 'map_cursor_sel');
    this.scene.loadAtlas(TEXTURE.MAP_PLAYER, 'ui/map', 'map_player', 'map_player');

    this.scene.loadImage(TEXTURE.BG_POKEDEX, 'ui/pokedex', 'bg_pokedex');
    this.scene.loadImage(TEXTURE.BG_POKEDEX_0, 'ui/pokedex', 'bg_pokedex_0');
    this.scene.loadImage(TEXTURE.BG_POKEDEX_1, 'ui/pokedex', 'bg_pokedex_1');
    this.scene.loadImage(TEXTURE.POKEDEX_TITLE, 'ui/pokedex', 'pokedex-title');
    this.scene.loadImage(TEXTURE.POKEDEX_TITLE_INFO, 'ui/pokedex', 'title-0');
    this.scene.loadImage(TEXTURE.POKEDEX_TITLE_AREA, 'ui/pokedex', 'title-1');
    this.scene.loadImage(TEXTURE.POKEDEX_TITLE_FORMS, 'ui/pokedex', 'title-2');
    this.scene.loadImage(TEXTURE.OWNED, 'ui/pokedex', 'owned');

    this.scene.loadImage(TEXTURE.LIGHT, 'ui', 'light');

    this.scene.loadImage(TEXTURE.BG_HM, 'ui/hm', 'bg_hm');
    this.scene.loadImage(TEXTURE.PARTICLE_HM_0, 'ui/hm', 'particle_hm_0');
    this.scene.loadImage(TEXTURE.PARTICLE_HM_1, 'ui/hm', 'particle_hm_1');

    this.scene.loadImage(TEXTURE.LOGO_DISCORD, 'ui', 'logo_discord');
    this.scene.loadImage(TEXTURE.LOGO_GITHUB, 'ui', 'logo_github');

    // for (let i = 0; i <= PC_BG_CNT; i++) {
    //   this.scene.loadImage(`pc_bg_${i}`, 'ui/pc', `box_${i}`);
    // }

    this.scene.loadImage(TEXTURE.BALL_BURST_DAZZLE, 'ui/battle', TEXTURE.BALL_BURST_DAZZLE);
    this.scene.loadImage(TEXTURE.BALL_BURST_RING, 'ui/battle', TEXTURE.BALL_BURST_RING);
    this.scene.loadImage(TEXTURE.BALL_BURST_PARTICLE_S, 'ui/battle', TEXTURE.BALL_BURST_PARTICLE_S);
    this.scene.loadImage(TEXTURE.BALL_BURST_PARTICLE, 'ui/battle', TEXTURE.BALL_BURST_PARTICLE);
    this.scene.loadImage(TEXTURE.BALL_BURST_RAY, 'ui/battle', TEXTURE.BALL_BURST_RAY);

    this.scene.loadImage(`pc_safari-ball`, 'ui/pc', 'pc_safari-ball');
    this.scene.loadImage(`pc_ultra-ball`, 'ui/pc', 'pc_ultra-ball');
    this.scene.loadImage(`pc_master-ball`, 'ui/pc', 'pc_master-ball');
    this.scene.loadAtlas(TEXTURE.PC_FINGER_0, 'ui/pc', 'pc_finger_0', 'pc_finger_0');
    this.scene.loadAtlas(TEXTURE.PC_FINGER_1, 'ui/pc', 'pc_finger_1', 'pc_finger_1');
    this.scene.loadAtlas(TEXTURE.PC_BGS, 'ui/pc', 'pc_bgs', 'pc_bgs');
    this.scene.loadImage(TEXTURE.PC_INFO, 'ui/pc', 'pc_info');
    this.scene.loadImage(TEXTURE.PARTICLE_EVOL, 'ui/pc', 'particle_evol');

    this.scene.loadImage(TEXTURE.BLANK, 'ui', 'blank');

    this.scene.loadImage(TEXTURE.WINDOW_1, 'ui/windows', 'window_1');
    this.scene.loadImage(TEXTURE.WINDOW_2, 'ui/windows', 'window_2');
    this.scene.loadImage(TEXTURE.WINDOW_3, 'ui/windows', 'window_3');
    this.scene.loadImage(TEXTURE.WINDOW_GUIDE, 'ui/windows', 'window_guide');
    this.scene.loadAtlas(TEXTURE.SEL, 'ui', 'sel', 'sel');
    this.scene.loadImage(TEXTURE.WINDOW_WHITE, 'ui/windows', 'window_white');
    this.scene.loadImage(TEXTURE.WINDOW_CURSOR, 'ui/windows', 'window_cursor');
    this.scene.loadImage(TEXTURE.WINDOW_CURSOR_R, 'ui/windows', 'window_cursor_r');
    this.scene.loadImage(TEXTURE.WINDOW_CURSOR_Y, 'ui/windows', 'window_cursor_y');
    this.scene.loadImage(TEXTURE.WINDOW_HUD, 'ui/windows', 'window_hud');
    this.scene.loadImage(TEXTURE.WINDOW_NOTICE_0, 'ui/windows', 'window_notice_0');
    this.scene.loadImage(TEXTURE.WINDOW_NOTICE_1, 'ui/windows', 'window_notice_1');
    this.scene.loadImage(TEXTURE.WINDOW_NOTICE_2, 'ui/windows', 'window_notice_2');
    this.scene.loadImage(TEXTURE.WINDOW_PC, 'ui/windows', 'window_pc');
    this.scene.loadImage(TEXTURE.WINDOW_EXP, 'ui/windows', 'window_exp');
    this.scene.loadImage(TEXTURE.WINDOW_MAP, 'ui/windows', 'window_map');
    this.scene.loadImage(TEXTURE.WINDOW_COMMON, 'ui/windows', 'window_common');
    this.scene.loadImage(TEXTURE.WINDOW_UNCOMMON, 'ui/windows', 'window_uncommon');
    this.scene.loadImage(TEXTURE.WINDOW_RARE, 'ui/windows', 'window_rare');
    this.scene.loadImage(TEXTURE.WINDOW_SUPER_RARE, 'ui/windows', 'window_super-rare');
    this.scene.loadImage(TEXTURE.WINDOW_ULTRA_RARE, 'ui/windows', 'window_ultra-rare');
    this.scene.loadImage(TEXTURE.WINDOW_EPIC, 'ui/windows', 'window_epic');
    this.scene.loadImage(TEXTURE.WINDOW_UNIQUE, 'ui/windows', 'window_unique');
    this.scene.loadImage(TEXTURE.WINDOW_LEGENDARY, 'ui/windows', 'window_legendary');
    this.scene.loadImage(TEXTURE.WINDOW_SYS, 'ui/windows', 'window_sys');

    this.scene.loadImage(TEXTURE.KEYCAP, 'ui', 'keycap');

    this.scene.loadImage(TEXTURE.SLIDER, 'ui', 'slider');
    this.scene.loadImage(TEXTURE.SLIDER_BG, 'ui', 'slider_b');

    this.scene.loadImage(TEXTURE.ICON_CHECK, 'ui/icons', 'icon_check');
    this.scene.loadImage(TEXTURE.ICON_RUNNING, 'ui/icons', 'icon_running');
    this.scene.loadImage(TEXTURE.ICON_CANCEL, 'ui/icons', 'icon_cancel');
    this.scene.loadImage(TEXTURE.ICON_POKEDEX, 'ui/icons', 'icon_pokedex');
    this.scene.loadImage(TEXTURE.ICON_PC, 'ui/icons', 'icon_pc');
    this.scene.loadImage(TEXTURE.ICON_BAG_M, 'ui/icons', 'icon_bag_m');
    this.scene.loadImage(TEXTURE.ICON_BAG_F, 'ui/icons', 'icon_bag_f');
    this.scene.loadImage(TEXTURE.ICON_OPTION, 'ui/icons', 'icon_option');
    this.scene.loadImage(TEXTURE.ICON_EXIT_0, 'ui/icons', 'icon_exit_0');
    this.scene.loadImage(TEXTURE.ICON_EXIT_1, 'ui/icons', 'icon_exit_1');
    this.scene.loadImage(TEXTURE.ICON_MENU, 'ui/icons', 'icon_menu');
    this.scene.loadImage(TEXTURE.ICON_TALK, 'ui/icons', 'icon_talk');
    this.scene.loadImage(TEXTURE.ICON_LOCATION, 'ui/icons', 'icon_location');
    this.scene.loadImage(TEXTURE.ICON_MONEY, 'ui/icons', 'icon_money');
    this.scene.loadImage(TEXTURE.ICON_XY, 'ui/icons', 'icon_xy');
    this.scene.loadImage(TEXTURE.ICON_CANDY, 'ui/icons', 'icon_candy');
    this.scene.loadImage(TEXTURE.ICON_DAWN, 'ui/icons', 'icon_dawn');
    this.scene.loadImage(TEXTURE.ICON_DAY, 'ui/icons', 'icon_day');
    this.scene.loadImage(TEXTURE.ICON_DUSK, 'ui/icons', 'icon_dusk');
    this.scene.loadImage(TEXTURE.ICON_NIGHT, 'ui/icons', 'icon_night');
    this.scene.loadImage(TEXTURE.ICON_DAWN_1, 'ui/icons', 'icon_dawn_1');
    this.scene.loadImage(TEXTURE.ICON_DAY_1, 'ui/icons', 'icon_day_1');
    this.scene.loadImage(TEXTURE.ICON_DUSK_1, 'ui/icons', 'icon_dusk_1');
    this.scene.loadImage(TEXTURE.ICON_NIGHT_1, 'ui/icons', 'icon_night_1');
    this.scene.loadImage(TEXTURE.ICON_MOON_0, 'ui/icons', 'icon_moon_0');
    this.scene.loadImage(TEXTURE.ICON_MOON_1, 'ui/icons', 'icon_moon_1');
    this.scene.loadImage(TEXTURE.ICON_MOON_2, 'ui/icons', 'icon_moon_2');
    this.scene.loadImage(TEXTURE.ICON_MOON_3, 'ui/icons', 'icon_moon_3');
    this.scene.loadImage(TEXTURE.ICON_MOON_4, 'ui/icons', 'icon_moon_4');
    this.scene.loadImage(TEXTURE.ICON_MOON_5, 'ui/icons', 'icon_moon_5');
    this.scene.loadImage(TEXTURE.ICON_MOON_6, 'ui/icons', 'icon_moon_6');
    this.scene.loadImage(TEXTURE.ICON_MOON_7, 'ui/icons', 'icon_moon_7');
    this.scene.loadImage(TEXTURE.HUD_CIRCLE, 'ui/icons', 'hud_circle');
    this.scene.loadImage(TEXTURE.ICON_SHINY, 'ui/icons', 'icon_shiny');
    this.scene.loadImage(TEXTURE.ICON_OWNED, 'ui/icons', 'icon_owned');
    this.scene.loadImage(TEXTURE.ICON_LV, 'ui/icons', 'icon_lv');
    this.scene.loadImage(TEXTURE.ICON_EXCLAMATION, 'ui/icons', 'icon_exclamation');
    this.scene.loadImage(TEXTURE.ICON_REGISTER, 'ui/icons', 'icon_register');
    this.scene.loadImage(TEXTURE.ICON_RATE_UP, 'ui', 'up_rate');
    this.scene.loadImage(TEXTURE.ICON_RATE_DOWN, 'ui', 'down_rate');
    this.scene.loadImage(TEXTURE.ICON_DISCORD, 'ui/icons', 'icon_discord');
    this.scene.loadImage(TEXTURE.ICON_GOOGLE, 'ui/icons', 'icon_google');
    this.scene.loadImage(TEXTURE.ICON_POKE_RADER, 'ui/icons', 'icon_poke-rader');
    this.scene.loadImage(TEXTURE.ICON_MAP, 'ui/icons', 'icon_map');

    this.scene.loadImage(TEXTURE.ICON_SUNNY, 'ui/weather', 'icon_sunny');
    this.scene.loadImage(TEXTURE.ICON_RAINY, 'ui/weather', 'icon_rainy');
    this.scene.loadImage(TEXTURE.ICON_STORMY, 'ui/weather', 'icon_stormy');
    this.scene.loadImage(TEXTURE.ICON_FOGGY, 'ui/weather', 'icon_foggy');
    this.scene.loadImage(TEXTURE.ICON_SNOWY, 'ui/weather', 'icon_snowy');
    this.scene.loadImage(TEXTURE.ICON_BLIZZARD, 'ui/weather', 'icon_blizzard');
    this.scene.loadImage(TEXTURE.ICON_SANDWIND, 'ui/weather', 'icon_sandwind');
    this.scene.loadImage(TEXTURE.ICON_SANDSTORM, 'ui/weather', 'icon_sandstorm');

    this.scene.loadImage(TEXTURE.OVERWORLD_SHADOW, 'ui', 'overworld_shadow');
    this.scene.loadImage(TEXTURE.OVERWORLD_FOOTPRINT_0, 'ui', 'overworld_footprint_0');
    this.scene.loadImage(TEXTURE.OVERWORLD_FOOTPRINT_1, 'ui', 'overworld_footprint_1');
    this.scene.loadAtlas(
      TEXTURE.OVERWORLD_FOOTPRINT_2,
      'ui',
      'overworld_footprint_2',
      'overworld_footprint_2',
    );
    this.scene.loadImage(TEXTURE.CURSOR_FINGER, 'ui', 'cursor_finger');
    this.scene.loadImage(TEXTURE.CURSOR_BLACK, 'ui', 'cursor_b');
    this.scene.loadImage(TEXTURE.CURSOR_MOUSE, 'ui', 'cursor_mouse');

    this.scene.loadAtlas(TEXTURE.EMO, 'ui', 'emo', 'emo');
    this.scene.loadAtlas(TEXTURE.PET_EMO, 'ui/pokemons', 'pet_emo', 'pet_emo');
    this.scene.loadAtlas(TEXTURE.SPARKLE, 'ui', 'sparkle', 'sparkle');
    this.scene.loadAtlas(TEXTURE.OVERWORLD_GRASS_1, 'ui', 'overworld_grass_1', 'overworld_grass_1');
    this.scene.loadAtlas(
      TEXTURE.OVERWORLD_GRASS_1_B,
      'ui',
      'overworld_grass_1_b',
      'overworld_grass_1_b',
    );
    this.scene.loadAtlas(TEXTURE.BASE_SURF, 'ui', 'base_surf', 'base_surf');
    this.scene.loadAtlas(TEXTURE.OVERWORLD_GRASS_2, 'ui', 'overworld_grass_2', 'overworld_grass_2');
    this.scene.loadAtlas(
      TEXTURE.OVERWORLD_GRASS_2_B,
      'ui',
      'overworld_grass_2_b',
      'overworld_grass_2_b',
    );

    this.scene.loadAtlas(TEXTURE.TYPES, 'ui', TEXTURE.TYPES, TEXTURE.TYPES);
    this.scene.loadAtlas(TEXTURE.TYPES_EMPTY, 'ui', TEXTURE.TYPES_EMPTY, TEXTURE.TYPES_EMPTY);

    for (const ballId of BALL_IDS) {
      const throwKey = ballThrowTexture(ballId);
      const openKey = ballOpenTexture(ballId);
      this.scene.loadAtlas(throwKey, 'ui/battle/ball', throwKey, throwKey);
      this.scene.loadImage(openKey, 'ui/battle/ball', openKey);
    }

    this.scene.loadImage(TEXTURE.GROUND_ITEM, 'ui', 'ground_item');

    this.scene.loadImage('pocket_m_pokeball', 'ui/bag', 'pocket_m_pokeball');
    this.scene.loadImage('pocket_m_candy', 'ui/bag', 'pocket_m_candy');
    this.scene.loadImage('pocket_m_etc', 'ui/bag', 'pocket_m_etc');
    this.scene.loadImage('pocket_m_sellable', 'ui/bag', 'pocket_m_sellable');
    this.scene.loadImage('pocket_m_tms_hms', 'ui/bag', 'pocket_m_tms_hms');
    this.scene.loadImage('pocket_m_key', 'ui/bag', 'pocket_m_key');

    this.scene.loadImage('pocket_f_pokeball', 'ui/bag', 'pocket_f_pokeball');
    this.scene.loadImage('pocket_f_candy', 'ui/bag', 'pocket_f_candy');
    this.scene.loadImage('pocket_f_etc', 'ui/bag', 'pocket_f_etc');
    this.scene.loadImage('pocket_f_sellable', 'ui/bag', 'pocket_f_sellable');
    this.scene.loadImage('pocket_f_tms_hms', 'ui/bag', 'pocket_f_tms_hms');
    this.scene.loadImage('pocket_f_key', 'ui/bag', 'pocket_f_key');

    this.scene.loadImage('icon_pocket_pokeball', 'ui/bag', 'icon_pocket_pokeball');
    this.scene.loadImage('icon_pocket_candy', 'ui/bag', 'icon_pocket_candy');
    this.scene.loadImage('icon_pocket_etc', 'ui/bag', 'icon_pocket_etc');
    this.scene.loadImage('icon_pocket_sellable', 'ui/bag', 'icon_pocket_sellable');
    this.scene.loadImage('icon_pocket_tms_hms', 'ui/bag', 'icon_pocket_tms_hms');
    this.scene.loadImage('icon_pocket_key', 'ui/bag', 'icon_pocket_key');
    this.scene.loadImage(TEXTURE.REG, 'ui/bag', 'reg');

    this.loadBattleAssets();

    this.loadLocationAssets();

    this.loadPlayerCostumeAssets();

    //npc
    for (let i = 0; i <= MAX_NPC; i++) {
      this.scene.loadAtlas(`npc${i}`, 'ui/npcs', `npc${i}`, ANIMATION.NPC, 'ui/npcs');
    }

    for (let i = 0; i <= MAX_NPC_1; i++) {
      const key = `npc_1_${i}`;
      this.scene.loadAtlas(key, 'ui/npcs/npc_1', key, 'npc_1', 'ui/npcs/npc_1');
    }

    //door
    for (let i = 0; i <= MAX_DOOR; i++) {
      this.scene.loadAtlas(`door${i}`, 'ui/doors', `door_${i}`, ANIMATION.DOOR, 'ui/doors');
    }
  }

  private loadLocationAssets() {
    const areas = [
      'beach_0',
      'beach_1',
      'cave_0',
      'cave_1',
      'default',
      'desert',
      'field',
      'forest_0',
      'forest_1',
      'mountain_0',
      'mountain_1',
      'plaza',
      'river_0',
      'river_1',
      'sky',
      'snow_0',
      'snow_1',
      'underwater_0',
      'underwater_1',
      'volcanic_0',
      'volcanic_1',
    ];
    for (const a of areas) {
      const key = `location_${a}`;
      this.scene.loadImage(key, 'ui/area', key);
    }
  }

  private loadBattleAssets() {
    const areas = ['field', 'forest', 'rocky', 'sand', 'snow', 'ice', 'water'] as const;
    const times = ['day', 'dusk', 'night'] as const;
    for (const a of areas) {
      for (const t of times) {
        this.scene.loadImage(`bg_${a}_${t}`, 'ui/battle', `bg_${a}_${t}`);
        this.scene.loadImage(`pb_${a}_${t}`, 'ui/battle', `pb_${a}_${t}`);
        this.scene.loadImage(`eb_${a}_${t}`, 'ui/battle', `eb_${a}_${t}`);
      }
    }
    this.scene.loadImage('bg_cave_day', 'ui/battle', 'bg_cave_day');
    this.scene.loadImage('pb_cave_day', 'ui/battle', 'pb_cave_day');
    this.scene.loadImage('eb_cave_day', 'ui/battle', 'eb_cave_day');

    // HUD / 박스
    this.scene.loadImage('databox_safari', 'ui/battle', 'databox_safari');
    this.scene.loadImage('databox_normal_foe', 'ui/battle', 'databox_normal_foe');
    this.scene.loadImage('battle_bar', 'ui/battle', 'battle_bar');

    // 그림자
    this.scene.loadImage('battle_shadow_0', 'ui/battle', 'battle_shadow_0');
    this.scene.loadImage('battle_shadow_1', 'ui/battle', 'battle_shadow_1');
    this.scene.loadImage('battle_shadow_2', 'ui/battle', 'battle_shadow_2');

    // 사파리볼 / 파티클 / 이모트
    this.scene.loadImage(TEXTURE.SAFARI_STAR, 'ui/battle', 'safari_star');
    this.scene.loadImage('safari_bait', 'ui/battle', 'safari_bait');
    this.scene.loadImage('safari_rock', 'ui/battle', 'safari_rock');
    this.scene.loadImage('safari_anger', 'ui/battle', 'safari_anger');
  }

  private loadMap() {
    this.scene.loadImage(TILE.INDOOR_FLOOR, 'ui/maps/indoor', 'floor');
    this.scene.loadImage(TILE.INDOOR_OBJECT, 'ui/maps/indoor', 'object');
    this.scene.loadImage(TILE.INDOOR_EVENT, 'ui/maps/indoor', 'event');

    this.scene.loadImage(TILE.OUTDOOR_FLOOR, 'ui/maps/outdoor', 'floor');
    this.scene.loadImage(TILE.OUTDOOR_OBJECT, 'ui/maps/outdoor', 'object');
    this.scene.loadImage(TILE.OUTDOOR_EDGE, 'ui/maps/outdoor', 'edge');
    this.scene.loadImage(TILE.OUTDOOR_OBJECT_URBAN, 'ui/maps/outdoor', 'object_urban');
    this.scene.loadImage(TILE.OUTDOOR_URBAN, 'ui/maps/outdoor', 'urban');
    this.scene.loadImage(TILE.OUTDOOR_EVENT, 'ui/maps/outdoor', 'event');
    this.scene.loadImage(TILE.OUTDOOR_EVENT_0, 'ui/maps/outdoor', 'event');
    this.scene.loadImage(TILE.OUTDOOR_EVENT_1, 'ui/maps/outdoor', 'event');

    //plaza
    this.scene.loadMap(MAP.PLAZA_001, 'ui/maps', MAP.PLAZA_001);
    this.scene.loadMap(MAP.PLAZA_002, 'ui/maps', MAP.PLAZA_002);
    this.scene.loadMap(MAP.PLAZA_003, 'ui/maps', MAP.PLAZA_003);
    this.scene.loadMap(MAP.PLAZA_004, 'ui/maps', MAP.PLAZA_004);
    this.scene.loadMap(MAP.PLAZA_005, 'ui/maps', MAP.PLAZA_005);
    this.scene.loadMap(MAP.PLAZA_006, 'ui/maps', MAP.PLAZA_006);
    this.scene.loadMap(MAP.PLAZA_007, 'ui/maps', MAP.PLAZA_007);
    this.scene.loadMap(MAP.PLAZA_008, 'ui/maps', MAP.PLAZA_008);
    this.scene.loadMap(MAP.PLAZA_009, 'ui/maps', MAP.PLAZA_009);

    this.scene.loadMap(MAP.SAFARI_000, 'ui/maps', MAP.SAFARI_000);
    this.scene.loadMap(MAP.SAFARI_001, 'ui/maps', MAP.SAFARI_001);
    this.scene.loadMap(MAP.SAFARI_002, 'ui/maps', MAP.SAFARI_002);
    this.scene.loadMap(MAP.SAFARI_003, 'ui/maps', MAP.SAFARI_003);
    this.scene.loadMap(MAP.SAFARI_004, 'ui/maps', MAP.SAFARI_004);
    this.scene.loadMap(MAP.SAFARI_005, 'ui/maps', MAP.SAFARI_005);
    this.scene.loadMap(MAP.SAFARI_006, 'ui/maps', MAP.SAFARI_006);
    this.scene.loadMap(MAP.SAFARI_007, 'ui/maps', MAP.SAFARI_007);
    this.scene.loadMap(MAP.SAFARI_008, 'ui/maps', MAP.SAFARI_008);
    this.scene.loadMap(MAP.SAFARI_009, 'ui/maps', MAP.SAFARI_009);
    this.scene.loadMap(MAP.SAFARI_010, 'ui/maps', MAP.SAFARI_010);
    this.scene.loadMap(MAP.SAFARI_011, 'ui/maps', MAP.SAFARI_011);
    this.scene.loadMap(MAP.SAFARI_012, 'ui/maps', MAP.SAFARI_012);
    this.scene.loadMap(MAP.SAFARI_013, 'ui/maps', MAP.SAFARI_013);
    this.scene.loadMap(MAP.SAFARI_014, 'ui/maps', MAP.SAFARI_014);
    this.scene.loadMap(MAP.SAFARI_015, 'ui/maps', MAP.SAFARI_015);
    this.scene.loadMap(MAP.SAFARI_016, 'ui/maps', MAP.SAFARI_016);
    this.scene.loadMap(MAP.SAFARI_017, 'ui/maps', MAP.SAFARI_017);
    this.scene.loadMap(MAP.SAFARI_018, 'ui/maps', MAP.SAFARI_018);
    this.scene.loadMap(MAP.SAFARI_019, 'ui/maps', MAP.SAFARI_019);
    this.scene.loadMap(MAP.SAFARI_020, 'ui/maps', MAP.SAFARI_020);
    this.scene.loadMap(MAP.SAFARI_021, 'ui/maps', MAP.SAFARI_021);
    this.scene.loadMap(MAP.SAFARI_022, 'ui/maps', MAP.SAFARI_022);
    this.scene.loadMap(MAP.SAFARI_023, 'ui/maps', MAP.SAFARI_023);
    this.scene.loadMap(MAP.SAFARI_024, 'ui/maps', MAP.SAFARI_024);
    this.scene.loadMap(MAP.SAFARI_025, 'ui/maps', MAP.SAFARI_025);
    this.scene.loadMap(MAP.SAFARI_026, 'ui/maps', MAP.SAFARI_026);
    this.scene.loadMap(MAP.SAFARI_027, 'ui/maps', MAP.SAFARI_027);
    this.scene.loadMap(MAP.SAFARI_028, 'ui/maps', MAP.SAFARI_028);
    this.scene.loadMap(MAP.SAFARI_029, 'ui/maps', MAP.SAFARI_029);
    this.scene.loadMap(MAP.SAFARI_030, 'ui/maps', MAP.SAFARI_030);
    this.scene.loadMap(MAP.SAFARI_031, 'ui/maps', MAP.SAFARI_031);
    this.scene.loadMap(MAP.SAFARI_032, 'ui/maps', MAP.SAFARI_032);
    this.scene.loadMap(MAP.SAFARI_033, 'ui/maps', MAP.SAFARI_033);
    this.scene.loadMap(MAP.SAFARI_034, 'ui/maps', MAP.SAFARI_034);
    this.scene.loadMap(MAP.SAFARI_035, 'ui/maps', MAP.SAFARI_035);
    this.scene.loadMap(MAP.SAFARI_036, 'ui/maps', MAP.SAFARI_036);
    this.scene.loadMap(MAP.SAFARI_037, 'ui/maps', MAP.SAFARI_037);
    this.scene.loadMap(MAP.SAFARI_038, 'ui/maps', MAP.SAFARI_038);
    this.scene.loadMap(MAP.SAFARI_039, 'ui/maps', MAP.SAFARI_039);
    this.scene.loadMap(MAP.SAFARI_040, 'ui/maps', MAP.SAFARI_040);
    this.scene.loadMap(MAP.SAFARI_041, 'ui/maps', MAP.SAFARI_041);
    this.scene.loadMap(MAP.SAFARI_042, 'ui/maps', MAP.SAFARI_042);
    this.scene.loadMap(MAP.SAFARI_043, 'ui/maps', MAP.SAFARI_043);
    this.scene.loadMap(MAP.SAFARI_044, 'ui/maps', MAP.SAFARI_044);
    this.scene.loadMap(MAP.SAFARI_045, 'ui/maps', MAP.SAFARI_045);
    this.scene.loadMap(MAP.SAFARI_046, 'ui/maps', MAP.SAFARI_046);

    // this.scene.loadMap(MAP.PLAZA_002, 'ui/maps', MAP.PLAZA_002);
    // this.scene.loadMap(MAP.PLAZA_003, 'ui/maps', MAP.PLAZA_003);
    // this.scene.loadMap(MAP.PLAZA_004, 'ui/maps', MAP.PLAZA_004);
    // this.scene.loadMap(MAP.PLAZA_005, 'ui/maps', MAP.PLAZA_005);
    // this.scene.loadMap(MAP.PLAZA_006, 'ui/maps', MAP.PLAZA_006);
    // this.scene.loadMap(MAP.PLAZA_007, 'ui/maps', MAP.PLAZA_007);
    // this.scene.loadMap(MAP.PLAZA_008, 'ui/maps', MAP.PLAZA_008);
    // this.scene.loadMap(MAP.PLAZA_009, 'ui/maps', MAP.PLAZA_009);
    // this.scene.loadMap(MAP.PLAZA_010, 'ui/maps', MAP.PLAZA_010);
    // this.scene.loadMap(MAP.PLAZA_011, 'ui/maps', MAP.PLAZA_011);
    // this.scene.loadMap(MAP.PLAZA_012, 'ui/maps', MAP.PLAZA_012);
    // this.scene.loadMap(MAP.PLAZA_013, 'ui/maps', MAP.PLAZA_013);
    // this.scene.loadMap(MAP.PLAZA_014, 'ui/maps', MAP.PLAZA_014);
    // this.scene.loadMap(MAP.PLAZA_015, 'ui/maps', MAP.PLAZA_015);
    // this.scene.loadMap(MAP.PLAZA_016, 'ui/maps', MAP.PLAZA_016);
    // this.scene.loadMap(MAP.PLAZA_017, 'ui/maps', MAP.PLAZA_017);
    // this.scene.loadMap(MAP.PLAZA_019, 'ui/maps', MAP.PLAZA_019);
    // this.scene.loadMap(MAP.PLAZA_020, 'ui/maps', MAP.PLAZA_020);
    // this.scene.loadMap(MAP.PLAZA_021, 'ui/maps', MAP.PLAZA_021);
    // this.scene.loadMap(MAP.PLAZA_022, 'ui/maps', MAP.PLAZA_022);
    // this.scene.loadMap(MAP.PLAZA_023, 'ui/maps', MAP.PLAZA_023);

    // register maps
    const mapRegistry = this.scene.getMapRegistry();
    mapRegistry.register(p001Config);
    mapRegistry.register(p002Config);
    mapRegistry.register(p003Config);
    mapRegistry.register(p004Config);
    mapRegistry.register(p005Config);
    mapRegistry.register(p006Config);
    mapRegistry.register(p007Config);
    mapRegistry.register(p008Config);
    mapRegistry.register(p009Config);

    mapRegistry.register(s000Config);
    mapRegistry.register(s001Config);
    mapRegistry.register(s002Config);
    mapRegistry.register(s003Config);
    mapRegistry.register(s004Config);
    mapRegistry.register(s005Config);
    mapRegistry.register(s006Config);
    mapRegistry.register(s007Config);
    mapRegistry.register(s008Config);
    mapRegistry.register(s009Config);
    mapRegistry.register(s010Config);
    mapRegistry.register(s011Config);
    mapRegistry.register(s012Config);
    mapRegistry.register(s013Config);
    mapRegistry.register(s014Config);
    mapRegistry.register(s015Config);
    mapRegistry.register(s016Config);
    mapRegistry.register(s017Config);
    mapRegistry.register(s018Config);
    mapRegistry.register(s019Config);
    mapRegistry.register(s020Config);
    mapRegistry.register(s021Config);
    mapRegistry.register(s022Config);
    mapRegistry.register(s023Config);
    mapRegistry.register(s024Config);
    mapRegistry.register(s025Config);
    mapRegistry.register(s026Config);
    mapRegistry.register(s027Config);
    mapRegistry.register(s028Config);
    mapRegistry.register(s029Config);
    mapRegistry.register(s030Config);
    mapRegistry.register(s031Config);
    mapRegistry.register(s032Config);
    mapRegistry.register(s033Config);
    mapRegistry.register(s034Config);
    mapRegistry.register(s035Config);
    mapRegistry.register(s036Config);
    mapRegistry.register(s037Config);
    mapRegistry.register(s038Config);
    mapRegistry.register(s039Config);
    mapRegistry.register(s040Config);
    mapRegistry.register(s041Config);
    mapRegistry.register(s042Config);
    mapRegistry.register(s043Config);
    mapRegistry.register(s044Config);
    mapRegistry.register(s045Config);
    mapRegistry.register(s046Config);
  }

  private loadAudio() {
    this.scene.loadAudio(SFX.OPEN_0, 'audio/se', 'open_0', 'ogg');
    this.scene.loadAudio(SFX.CURSOR_0, 'audio/se', 'cursor_0', 'ogg');
    this.scene.loadAudio(SFX.CURSOR_1, 'audio/se', 'cursor_1', 'ogg');
    this.scene.loadAudio(SFX.BUZZER, 'audio/se', 'buzzer', 'ogg');
    this.scene.loadAudio(SFX.DOOR_0, 'audio/se', 'door_0', 'ogg');
    this.scene.loadAudio(SFX.DOOR_1, 'audio/se', 'door_1', 'ogg');
    this.scene.loadAudio(SFX.DOOR_2, 'audio/se', 'door_2', 'ogg');
    this.scene.loadAudio(SFX.CONGRATULATIONS, 'audio/se', 'cong', 'ogg');
    this.scene.loadAudio(SFX.GET_0, 'audio/se', 'get_0', 'ogg');

    this.scene.loadAudio(SFX.EMO, 'audio/se', 'emo', 'ogg');
    this.scene.loadAudio(SFX.THROW, 'audio/se', 'throw', 'ogg');
    this.scene.loadAudio(SFX.BALL_ENTER, 'audio/se', 'ball_enter', 'ogg');
    this.scene.loadAudio(SFX.BALL_EXIT, 'audio/se', 'ball_exit', 'ogg');
    this.scene.loadAudio(SFX.BALL_DROP, 'audio/se', 'ball_drop', 'ogg');
    this.scene.loadAudio(SFX.BALL_SHAKE, 'audio/se', 'ball_shake', 'ogg');
    this.scene.loadAudio(SFX.BALL_CATCH, 'audio/se', 'ball_catch', 'ogg');
    this.scene.loadAudio(SFX.FLEE, 'audio/se', 'flee', 'ogg');
    this.scene.loadAudio(SFX.REWARD, 'audio/se', 'reward', 'ogg');
    this.scene.loadAudio(SFX.EVOL_0, 'audio/se', 'evol_0', 'ogg');
    this.scene.loadAudio(SFX.EVOL_1, 'audio/se', 'evol_1', 'ogg');
    this.scene.loadAudio(SFX.HATCH, 'audio/se', 'hatch', 'wav');
    this.scene.loadAudio(SFX.PC_ACCESS, 'audio/se', 'pc_access', 'ogg');
    this.scene.loadAudio(SFX.PC_CLOSE, 'audio/se', 'pc_close', 'ogg');
    this.scene.loadAudio(SFX.PC_PICK_UP, 'audio/se', 'pc_pick_up', 'ogg');
    this.scene.loadAudio(SFX.PC_PUT_DOWN, 'audio/se', 'pc_put_down', 'ogg');
    this.scene.loadAudio(SFX.BAG_CURSOR, 'audio/se', 'bag_cursor', 'ogg');
    this.scene.loadAudio(SFX.BICYCLE, 'audio/se', 'bicycle', 'ogg');
    this.scene.loadAudio(SFX.MART, 'audio/se', 'mart', 'ogg');
    this.scene.loadAudio(SFX.EXP_GAIN, 'audio/se', 'exp_gain', 'ogg');
    this.scene.loadAudio(SFX.EXP_FULL, 'audio/se', 'exp_full', 'ogg');
    this.scene.loadAudio(SFX.JUMP, 'audio/se', 'jump', 'ogg');
    this.scene.loadAudio(SFX.LEVEL_UP, 'audio/se', 'level_up', 'ogg');
    this.scene.loadAudio(SFX.RAIN, 'audio/se', 'rain', 'ogg');
    this.scene.loadAudio(SFX.STORM, 'audio/se', 'storm', 'ogg');
    this.scene.loadAudio(SFX.WIND, 'audio/se', 'wind', 'ogg');
    this.scene.loadAudio(SFX.THUNDER, 'audio/se', 'thunder', 'wav');
    this.scene.loadAudio(SFX.STEP_GRASS, 'audio/se', 'step_grass', 'wav');
    this.scene.loadAudio(SFX.STEP_ROAD, 'audio/se', 'step_road', 'wav');
    this.scene.loadAudio(SFX.STEP_DIRT, 'audio/se', 'step_dirt', 'wav');
    this.scene.loadAudio(SFX.STEP_SNOW, 'audio/se', 'step_snow', 'ogg');
    this.scene.loadAudio(SFX.STEP_WATER, 'audio/se', 'step_water', 'ogg');
    this.scene.loadAudio(SFX.SHINY, 'audio/se', 'shiny', 'wav');

    this.scene.loadAudio(BGM.BATTLE_0, 'audio/bgm', 'battle_0', 'ogg');
    this.scene.loadAudio(BGM.BATTLE_1, 'audio/bgm', 'battle_1', 'ogg');
    this.scene.loadAudio(BGM.BATTLE_2, 'audio/bgm', 'battle_2', 'ogg');
    this.scene.loadAudio(BGM.BATTLE_STRONG, 'audio/bgm', 'battle_strong', 'ogg');
    this.scene.loadAudio(BGM.BATTLE_VICTORY, 'audio/bgm', 'battle_victory', 'ogg');
    this.scene.loadAudio(BGM.P001_0, 'audio/bgm', 'p001_0', 'ogg');
    this.scene.loadAudio(BGM.P001_1, 'audio/bgm', 'p001_1', 'ogg');
    this.scene.loadAudio(BGM.P001_2, 'audio/bgm', 'p001_2', 'ogg');
    this.scene.loadAudio(BGM.P001_3, 'audio/bgm', 'p001_3', 'ogg');
    this.scene.loadAudio(BGM.P001_4, 'audio/bgm', 'p001_4', 'ogg');
    this.scene.loadAudio(BGM.P001_5, 'audio/bgm', 'p001_5', 'ogg');
    this.scene.loadAudio(BGM.P001_6, 'audio/bgm', 'p001_6', 'ogg');
    this.scene.loadAudio(BGM.P001_7, 'audio/bgm', 'p001_7', 'ogg');
    this.scene.loadAudio(BGM.P001_8, 'audio/bgm', 'p001_8', 'ogg');
    this.scene.loadAudio(BGM.P001_9, 'audio/bgm', 'p001_9', 'ogg');
    this.scene.loadAudio(BGM.P001_10, 'audio/bgm', 'p001_10', 'ogg');
    this.scene.loadAudio(BGM.P001_11, 'audio/bgm', 'p001_11', 'ogg');
    this.scene.loadAudio(BGM.P001_12, 'audio/bgm', 'p001_12', 'ogg');
    this.scene.loadAudio(BGM.P001_13, 'audio/bgm', 'p001_13', 'ogg');
    this.scene.loadAudio(BGM.P001_14, 'audio/bgm', 'p001_14', 'ogg');
    this.scene.loadAudio(BGM.P001_15, 'audio/bgm', 'p001_15', 'ogg');
    this.scene.loadAudio(BGM.P009, 'audio/bgm', 'p009', 'wav');
    this.scene.loadAudio(BGM.POKEMART, 'audio/bgm', 'pokemart', 'ogg');
    this.scene.loadAudio(BGM.S000, 'audio/bgm', 's000', 'ogg');
    this.scene.loadAudio(BGM.S001, 'audio/bgm', 's001', 'ogg');
    this.scene.loadAudio(BGM.S002, 'audio/bgm', 's002', 'ogg');
    this.scene.loadAudio(BGM.S003, 'audio/bgm', 's003', 'ogg');
    this.scene.loadAudio(BGM.S004, 'audio/bgm', 's004', 'ogg');
    this.scene.loadAudio(BGM.S005, 'audio/bgm', 's005', 'ogg');
    this.scene.loadAudio(BGM.S006, 'audio/bgm', 's006', 'ogg');
    this.scene.loadAudio(BGM.S007, 'audio/bgm', 's007', 'ogg');
    this.scene.loadAudio(BGM.S008_S011, 'audio/bgm', 's008_s011', 'ogg');
    this.scene.loadAudio(BGM.S012, 'audio/bgm', 's012', 'ogg');
    this.scene.loadAudio(BGM.S013_S014, 'audio/bgm', 's013_s014', 'ogg');
    this.scene.loadAudio(BGM.S015_S020, 'audio/bgm', 's015_s020', 'ogg');
    this.scene.loadAudio(BGM.S021, 'audio/bgm', 's021', 'ogg');
    this.scene.loadAudio(BGM.S022, 'audio/bgm', 's022', 'ogg');
    this.scene.loadAudio(BGM.S023, 'audio/bgm', 's023', 'ogg');
    this.scene.loadAudio(BGM.S024_S031, 'audio/bgm', 's024_s031', 'ogg');
    this.scene.loadAudio(BGM.S032_S038, 'audio/bgm', 's032_s038', 'ogg');
    this.scene.loadAudio(BGM.S039_S040, 'audio/bgm', 's039_s040', 'ogg');
    this.scene.loadAudio(BGM.S041, 'audio/bgm', 's041', 'ogg');
    this.scene.loadAudio(BGM.S042_S045, 'audio/bgm', 's042_s045', 'ogg');
    this.scene.loadAudio(BGM.S046, 'audio/bgm', 's046', 'ogg');
  }

  private createSprite() {
    this.createPlayerOverworldSprite();
    this.createPlayerBackSprite();
    this.createNpcSprite();
    this.createNpcWalkAnimations();
    this.createNpc1Sprite();
    this.createDoorSprite();
    this.createPokemonIconAnimations();
    this.createPokemonOverworldAnimations();
    this.createPokemonCallAnimation();
    this.createPokemonRecallAnimation();
    this.createEmoSprite();
    this.createPetEmoSprite();
    this.createBaseSurfAnimations();
    this.createWeatherAnimations();
    createSpriteAnimation(this.scene, TEXTURE.OVERWORLD_SHINY, ANIMATION.OVERWORLD_SHINY);
    createSpriteAnimation(this.scene, TEXTURE.OVERWORLD_GRASS_1, ANIMATION.OVERWORLD_GRASS_1);
    createSpriteAnimation(this.scene, TEXTURE.OVERWORLD_GRASS_1_B, ANIMATION.OVERWORLD_GRASS_1_B);
    createSpriteAnimation(this.scene, TEXTURE.OVERWORLD_GRASS_2, ANIMATION.OVERWORLD_GRASS_2);
    createSpriteAnimation(this.scene, TEXTURE.OVERWORLD_GRASS_2_B, ANIMATION.OVERWORLD_GRASS_2_B);

    createAnimationFromFrameNames(
      this.scene,
      TEXTURE.MAP_CURSOR_SEL,
      ANIMATION.MAP_CURSOR_SEL,
      [
        'map_cursor_sel-0',
        'map_cursor_sel-1',
        'map_cursor_sel-2',
        'map_cursor_sel-3',
        'map_cursor_sel-4',
        'map_cursor_sel-5',
      ],
      8,
      -1,
    );

    createAnimationFromFrameNames(
      this.scene,
      TEXTURE.MAP_PLAYER,
      ANIMATION.MAP_PLAYER,
      [
        'map_player-0',
        'map_player-1',
        'map_player-2',
        'map_player-3',
        'map_player-4',
        'map_player-5',
      ],
      8,
      -1,
    );

    createAnimationFromFrameNames(
      this.scene,
      TEXTURE.SEL,
      ANIMATION.SEL,
      ['sel-0', 'sel-1', 'sel-2', 'sel-3'],
      6,
      -1,
    );

    this.scene.anims.create({
      key: TEXTURE.OVERWORLD_FOOTPRINT_2,
      frames: this.scene.anims.generateFrameNames(TEXTURE.OVERWORLD_FOOTPRINT_2, {
        prefix: 'overworld_footprint_2-',
        start: 0,
        end: 2,
      }),
      frameRate: 5,
      repeat: -1,
    });
  }

  private createBaseSurfAnimations(): void {
    const ranges: Array<{ anim: ANIMATION; start: number; end: number }> = [
      { anim: ANIMATION.BASE_SURF_DOWN, start: 0, end: 3 },
      { anim: ANIMATION.BASE_SURF_LEFT, start: 4, end: 7 },
      { anim: ANIMATION.BASE_SURF_RIGHT, start: 8, end: 11 },
      { anim: ANIMATION.BASE_SURF_UP, start: 12, end: 15 },
    ];
    for (const { anim, start, end } of ranges) {
      if (this.scene.anims.exists(anim)) continue;
      const frames: string[] = [];
      for (let i = start; i <= end; i++) frames.push(`base_surf-${i}`);
      createAnimationFromFrameNames(this.scene, TEXTURE.BASE_SURF, anim, frames, 8, -1);
    }
  }

  private createPetEmoSprite() {
    for (const id of PET_EMOTION_IDS) {
      const frames = petEmotionFramePair(id);
      createAnimationFromFrameNames(
        this.scene,
        TEXTURE.PET_EMO,
        petEmotionAnimKey(id),
        frames,
        4,
        -1,
      );
    }
  }

  private createEmoSprite() {
    const FRAMES_PER_ROW = 4;
    const ROWS = 4;
    for (let row = 0; row < ROWS; row++) {
      const frameNames: string[] = [];
      for (let col = 0; col < FRAMES_PER_ROW; col++) {
        frameNames.push(`emo-${row * FRAMES_PER_ROW + col}`);
      }

      createAnimationFromFrameNames(this.scene, TEXTURE.EMO, `emo_${row}`, frameNames, 8, 0);
    }
  }

  private createDoorSprite() {
    for (let i = 0; i <= MAX_DOOR; i++) {
      createSpriteAnimation(this.scene, `door${i}`, ANIMATION.DOOR);
    }
  }

  private getOverworldTextureKeys(): string[] {
    const c = this.scene.getMasterData().getCostume();
    const keys: string[] = [];
    for (const skinId of c.skin) keys.push(`player_overworld_skin_${idToSuffix(skinId)}`);
    for (const g of ['m', 'f'] as const) {
      const data = c[g === 'm' ? 'male' : 'female'];
      for (const outfitId of data.outfits)
        keys.push(`player_overworld_${g}_outfit_${idToSuffix(outfitId)}`);
      for (const row of data.hairs) {
        const [hairId, ...colors] = row;
        const s = idToSuffix(hairId);
        for (const color of colors) keys.push(`player_overworld_${g}_hair_${s}_${color}`);
      }
    }
    return keys;
  }

  private getBackTextureKeys(): string[] {
    const c = this.scene.getMasterData().getCostume();
    const keys: string[] = [];
    for (const skinId of c.skin) {
      keys.push(
        `player_back_m_skin_${idToSuffix(skinId)}`,
        `player_back_f_skin_${idToSuffix(skinId)}`,
      );
    }
    for (const g of ['m', 'f'] as const) {
      const data = c[g === 'm' ? 'male' : 'female'];
      for (const outfitId of data.outfits)
        keys.push(`player_back_${g}_outfit_${idToSuffix(outfitId)}`);
      for (const row of data.hairs) {
        const [hairId, ...colors] = row;
        const s = idToSuffix(hairId);
        for (const color of colors) keys.push(`player_back_${g}_hair_${s}_${color}`);
      }
    }
    return keys;
  }

  private createPlayerOverworldSprite() {
    const overworldTextures = this.getOverworldTextureKeys();

    for (const texture of overworldTextures) {
      createSpriteAnimation(this.scene, texture, ANIMATION.PLAYER_OVERWORLD_SKIN);

      const frames = getSpriteAnimationFrames(this.scene, texture, ANIMATION.PLAYER_OVERWORLD_SKIN);

      //walk frames
      const walkDown = [
        [frames[1], frames[0]],
        [frames[3], frames[2]],
      ];
      const walkLeft = [
        [frames[5], frames[4]],
        [frames[7], frames[6]],
      ];
      const walkRight = [
        [frames[9], frames[8]],
        [frames[11], frames[10]],
      ];
      const walkUp = [
        [frames[13], frames[12]],
        [frames[15], frames[14]],
      ];

      //running frames
      const runningDown = [
        [frames[17], frames[16]],
        [frames[19], frames[18]],
        [frames[18], frames[18]],
      ];
      const runningLeft = [
        [frames[21], frames[20]],
        [frames[23], frames[22]],
        [frames[22], frames[22]],
      ];
      const runningRight = [
        [frames[25], frames[24]],
        [frames[27], frames[26]],
        [frames[26], frames[26]],
      ];
      const runningUp = [
        [frames[29], frames[28]],
        [frames[31], frames[30]],
        [frames[30], frames[30]],
      ];

      //ride frames
      const rideDown = [
        [frames[34], frames[34]],
        [frames[33], frames[32]],
        [frames[34], frames[34]],
        [frames[35], frames[34]],
        [frames[34], frames[34]],
      ];
      const rideLeft = [
        [frames[38], frames[38]],
        [frames[37], frames[36]],
        [frames[38], frames[38]],
        [frames[39], frames[38]],
        [frames[38], frames[38]],
      ];
      const rideRight = [
        [frames[42], frames[42]],
        [frames[41], frames[40]],
        [frames[42], frames[42]],
        [frames[43], frames[42]],
        [frames[42], frames[42]],
      ];
      const rideUp = [
        [frames[46], frames[46]],
        [frames[45], frames[44]],
        [frames[46], frames[46]],
        [frames[47], frames[46]],
        [frames[46], frames[46]],
      ];

      //surf frames
      const surfDown = [
        [frames[49], frames[48]],
        [frames[51], frames[50]],
      ];
      const surfLeft = [
        [frames[53], frames[52]],
        [frames[55], frames[54]],
      ];
      const surfRight = [
        [frames[57], frames[56]],
        [frames[59], frames[58]],
      ];
      const surfUp = [
        [frames[61], frames[60]],
        [frames[63], frames[62]],
      ];

      //fishing frames
      const fishingDown = [
        [frames[65], frames[64]],
        [frames[67], frames[66]],
      ];
      const fishingLeft = [
        [frames[69], frames[68]],
        [frames[71], frames[70]],
      ];
      const fishingRight = [
        [frames[73], frames[72]],
        [frames[75], frames[74]],
      ];
      const fishingUp = [
        [frames[77], frames[76]],
        [frames[79], frames[78]],
      ];

      // ==================================================================================
      // Walk Animations
      // ==================================================================================
      createSpriteAnimation(
        this.scene,
        texture + '_walk' + '_down_0',
        ANIMATION.PLAYER_OVERWORLD_WALK_DOWN + '_0',
        walkDown[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_walk' + '_down_1',
        ANIMATION.PLAYER_OVERWORLD_WALK_DOWN + '_1',
        walkDown[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_walk' + '_left_0',
        ANIMATION.PLAYER_OVERWORLD_WALK_LEFT + '_0',
        walkLeft[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_walk' + '_left_1',
        ANIMATION.PLAYER_OVERWORLD_WALK_LEFT + '_1',
        walkLeft[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_walk' + '_right_0',
        ANIMATION.PLAYER_OVERWORLD_WALK_RIGHT + '_0',
        walkRight[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_walk' + '_right_1',
        ANIMATION.PLAYER_OVERWORLD_WALK_RIGHT + '_1',
        walkRight[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_walk' + '_up_0',
        ANIMATION.PLAYER_OVERWORLD_WALK_UP + '_0',
        walkUp[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_walk' + '_up_1',
        ANIMATION.PLAYER_OVERWORLD_WALK_UP + '_1',
        walkUp[1],
      );

      // ==================================================================================
      // Running Animations
      // ==================================================================================
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_down_0',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_DOWN + '_0',
        runningDown[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_down_1',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_DOWN + '_1',
        runningDown[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_down_2',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_DOWN + '_2',
        runningDown[2],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_left_0',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_LEFT + '_0',
        runningLeft[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_left_1',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_LEFT + '_1',
        runningLeft[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_left_2',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_LEFT + '_2',
        runningLeft[2],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_right_0',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_RIGHT + '_0',
        runningRight[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_right_1',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_RIGHT + '_1',
        runningRight[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_right_2',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_RIGHT + '_2',
        runningRight[2],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_up_0',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_UP + '_0',
        runningUp[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_up_1',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_UP + '_1',
        runningUp[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_running' + '_up_2',
        ANIMATION.PLAYER_OVERWORLD_RUNNING_UP + '_2',
        runningUp[2],
      );

      // ==================================================================================
      // Ride Animations
      // ==================================================================================
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_down_0',
        ANIMATION.PLAYER_OVERWORLD_RIDE_DOWN + '_0',
        rideDown[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_down_1',
        ANIMATION.PLAYER_OVERWORLD_RIDE_DOWN + '_1',
        rideDown[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_down_2',
        ANIMATION.PLAYER_OVERWORLD_RIDE_DOWN + '_2',
        rideDown[2],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_down_3',
        ANIMATION.PLAYER_OVERWORLD_RIDE_DOWN + '_3',
        rideDown[3],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_down_4',
        ANIMATION.PLAYER_OVERWORLD_RIDE_DOWN + '_4',
        rideDown[4],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_left_0',
        ANIMATION.PLAYER_OVERWORLD_RIDE_LEFT + '_0',
        rideLeft[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_left_1',
        ANIMATION.PLAYER_OVERWORLD_RIDE_LEFT + '_1',
        rideLeft[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_left_2',
        ANIMATION.PLAYER_OVERWORLD_RIDE_LEFT + '_2',
        rideLeft[2],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_left_3',
        ANIMATION.PLAYER_OVERWORLD_RIDE_LEFT + '_3',
        rideLeft[3],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_left_4',
        ANIMATION.PLAYER_OVERWORLD_RIDE_LEFT + '_4',
        rideLeft[4],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_right_0',
        ANIMATION.PLAYER_OVERWORLD_RIDE_RIGHT + '_0',
        rideRight[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_right_1',
        ANIMATION.PLAYER_OVERWORLD_RIDE_RIGHT + '_1',
        rideRight[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_right_2',
        ANIMATION.PLAYER_OVERWORLD_RIDE_RIGHT + '_2',
        rideRight[2],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_right_3',
        ANIMATION.PLAYER_OVERWORLD_RIDE_RIGHT + '_3',
        rideRight[3],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_right_4',
        ANIMATION.PLAYER_OVERWORLD_RIDE_RIGHT + '_4',
        rideRight[4],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_up_0',
        ANIMATION.PLAYER_OVERWORLD_RIDE_UP + '_0',
        rideUp[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_up_1',
        ANIMATION.PLAYER_OVERWORLD_RIDE_UP + '_1',
        rideUp[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_up_2',
        ANIMATION.PLAYER_OVERWORLD_RIDE_UP + '_2',
        rideUp[2],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_up_3',
        ANIMATION.PLAYER_OVERWORLD_RIDE_UP + '_3',
        rideUp[3],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_ride' + '_up_4',
        ANIMATION.PLAYER_OVERWORLD_RIDE_UP + '_4',
        rideUp[4],
      );

      // ==================================================================================
      // Surf Animations
      // ==================================================================================
      createSpriteAnimation(
        this.scene,
        texture + '_surf' + '_down_0',
        ANIMATION.PLAYER_OVERWORLD_SURF_DOWN + '_0',
        surfDown[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_surf' + '_down_1',
        ANIMATION.PLAYER_OVERWORLD_SURF_DOWN + '_1',
        surfDown[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_surf' + '_left_0',
        ANIMATION.PLAYER_OVERWORLD_SURF_LEFT + '_0',
        surfLeft[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_surf' + '_left_1',
        ANIMATION.PLAYER_OVERWORLD_SURF_LEFT + '_1',
        surfLeft[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_surf' + '_right_0',
        ANIMATION.PLAYER_OVERWORLD_SURF_RIGHT + '_0',
        surfRight[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_surf' + '_right_1',
        ANIMATION.PLAYER_OVERWORLD_SURF_RIGHT + '_1',
        surfRight[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_surf' + '_up_0',
        ANIMATION.PLAYER_OVERWORLD_SURF_UP + '_0',
        surfUp[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_surf' + '_up_1',
        ANIMATION.PLAYER_OVERWORLD_SURF_UP + '_1',
        surfUp[1],
      );

      // ==================================================================================
      // Fishing Animations
      // ==================================================================================
      createSpriteAnimation(
        this.scene,
        texture + '_fishing' + '_down_0',
        ANIMATION.PLAYER_OVERWORLD_FISHING_DOWN + '_0',
        fishingDown[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_fishing' + '_down_1',
        ANIMATION.PLAYER_OVERWORLD_FISHING_DOWN + '_1',
        fishingDown[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_fishing' + '_left_0',
        ANIMATION.PLAYER_OVERWORLD_FISHING_LEFT + '_0',
        fishingLeft[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_fishing' + '_left_1',
        ANIMATION.PLAYER_OVERWORLD_FISHING_LEFT + '_1',
        fishingLeft[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_fishing' + '_right_0',
        ANIMATION.PLAYER_OVERWORLD_FISHING_RIGHT + '_0',
        fishingRight[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_fishing' + '_right_1',
        ANIMATION.PLAYER_OVERWORLD_FISHING_RIGHT + '_1',
        fishingRight[1],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_fishing' + '_up_0',
        ANIMATION.PLAYER_OVERWORLD_FISHING_UP + '_0',
        fishingUp[0],
      );
      createSpriteAnimation(
        this.scene,
        texture + '_fishing' + '_up_1',
        ANIMATION.PLAYER_OVERWORLD_FISHING_UP + '_1',
        fishingUp[1],
      );
    }
  }

  private createPlayerBackSprite() {
    const textures = this.getBackTextureKeys();

    for (const texture of textures) {
      createSpriteAnimation(this.scene, texture, ANIMATION.PLAYER_BACK_SKIN);
    }
  }

  private createNpcSprite() {
    for (let i = 0; i <= MAX_NPC; i++) {
      createSpriteAnimation(this.scene, `npc${i}`, ANIMATION.NPC);
    }
  }

  private createNpc1Sprite(): void {
    const directionRanges = [
      ['down', 0, 3],
      ['left', 4, 7],
      ['right', 8, 11],
      ['up', 12, 15],
    ] as const;

    for (let i = 0; i <= MAX_NPC_1; i++) {
      const textureKey = `npc_1_${i}`;
      const texture = this.scene.textures.get(textureKey);
      if (!texture?.getFrameNames) continue;
      const frameNames = texture.getFrameNames();
      const framePrefix = 'npc_1';

      if (SPECIAL_NPC_1_INDICES.has(i)) {
        // p001_0(특별한 npc) 방향 없이 단일 몸 흔들기 애니메이션
        const frames: string[] = [];
        for (let idx = 0; ; idx++) {
          const frameName = `${framePrefix}-${idx}`;
          if (!frameNames.includes(frameName)) break;
          frames.push(frameName);
        }
        if (frames.length === 0) continue;

        const animKey = textureKey;
        if (this.scene.anims.exists(animKey)) continue;
        createAnimationFromFrameNames(this.scene, textureKey, animKey, frames, 3, -1);
        continue;
      }

      // 상하좌우 walk 애니메이션
      for (const [dir, start, end] of directionRanges) {
        const frames: string[] = [];
        for (let idx = start; idx <= end; idx++) {
          const frameName = `${framePrefix}-${idx}`;
          if (!frameNames.includes(frameName)) break;
          frames.push(frameName);
        }
        if (frames.length !== end - start + 1) continue;
        const animKey = `${textureKey}_walk_${dir}`;
        if (this.scene.anims.exists(animKey)) continue;
        createAnimationFromFrameNames(this.scene, textureKey, animKey, frames, 8, -1);
      }
    }
  }

  private createNpcWalkAnimations(): void {
    const directionRanges = [
      ['down', 0, 3],
      ['left', 4, 7],
      ['right', 8, 11],
      ['up', 12, 15],
    ] as const;

    for (let i = 0; i <= MAX_NPC; i++) {
      const textureKey = `npc${i}`;
      const texture = this.scene.textures.get(textureKey);
      if (!texture?.getFrameNames) continue;
      const frameNames = texture.getFrameNames();

      for (const [dir, start, end] of directionRanges) {
        const frames: string[] = [];
        for (let idx = start; idx <= end; idx++) {
          const frameName = `npc-${idx}`;
          if (!frameNames.includes(frameName)) break;
          frames.push(frameName);
        }
        if (frames.length !== end - start + 1) continue;
        const animKey = `${textureKey}_walk_${dir}`;
        if (this.scene.anims.exists(animKey)) continue;
        createAnimationFromFrameNames(this.scene, textureKey, animKey, frames, 8, -1);
      }
    }
  }

  private createPokemonIconSprite() {}

  private createPokemonOverworldSprite() {}

  onRefreshLanguage(): void {
    this.ui.onRefreshLanguage();
  }
}
