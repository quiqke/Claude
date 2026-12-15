import { Config } from '@remotion/cli/config';
// WebGL в headless: swiftshader (CPU) работает везде; на машине с GPU — 'angle' или 'vulkan'.
Config.setChromiumOpenGlRenderer('swiftshader');
Config.setVideoImageFormat('jpeg');
Config.setConcurrency(1);   // WebGL-сцены тяжёлые: 1 вкладка на кадр, параллелить кусками (--frames)
