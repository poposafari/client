import Phaser from 'phaser';
import i18next from 'i18next';
import InputTextPlugin from 'phaser3-rex-plugins/plugins/inputtext-plugin.js';
import BBCodeTextPlugin from 'phaser3-rex-plugins/plugins/bbcodetext-plugin.js';
import UIPlugin from 'phaser3-rex-plugins/templates/ui/ui-plugin.js';
import { GameScene } from './scenes/game.scene';
import { initI18n } from './i18n';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.WEBGL,
  parent: 'app',
  scale: {
    width: 1920,
    height: 1080,
    mode: Phaser.Scale.FIT,
  },
  input: {
    keyboard: true,
  },
  plugins: {
    global: [
      {
        key: 'rexInputTextPlugin',
        plugin: InputTextPlugin,
        start: true,
      },
      {
        key: 'rexBBCodeTextPlugin',
        plugin: BBCodeTextPlugin,
        start: true,
      },
    ],
    scene: [
      {
        key: 'rexUI',
        plugin: UIPlugin,
        mapping: 'rexUI',
      },
    ],
  },
  dom: {
    createContainer: true,
  },
  pixelArt: true,
  scene: [GameScene],
};

const hasWebgl = () => {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
  } catch {
    return false;
  }
};

const showWebglUnavailable = () => {
  const message = document.createElement('p');
  message.className = 'webgl-unavailable';
  message.textContent = i18next.t('error:WEBGL_UNAVAILABLE');
  document.getElementById('app')?.appendChild(message);
};

const start = async () => {
  console.info(`[poposafari] ${__BUILD_VERSION__} (build ${__BUILD_SHA__}) @ ${__BUILD_AT__}`);
  await initI18n();

  if (!hasWebgl()) {
    showWebglUnavailable();
    return;
  }

  const game = new Phaser.Game(config);
};

start();
