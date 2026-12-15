import React from 'react';
import { Composition } from 'remotion';
import { RobloxScene } from './scenes/RobloxScene';
import { VibrantDemo } from './scenes/VibrantDemo';

export const Root: React.FC = () => (
  <>
    <Composition id="RobloxScene" component={RobloxScene} durationInFrames={150} fps={30} width={1920} height={1080} defaultProps={{ quality: 'final' as const }} />
    <Composition id="VibrantDemo" component={VibrantDemo} durationInFrames={900} fps={30} width={1920} height={1080} defaultProps={{ quality: 'final' as const }} />
  </>
);
