import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // The dev badge would be captured in every frame of an MP4 rendered under `npm run dev`.
  devIndicators: false,
  // Load the Edge-TTS WebSocket client natively; bundling breaks `ws`'s optional native addons.
  serverExternalPackages: ['msedge-tts'],
};

export default nextConfig;
