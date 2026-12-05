// Shared by export and doctor so preflight checks the same encoder configurations.
export function videoConfigs({ width, height, fps, bitrate }) {
  const level = width * height <= 1920 * 1088 && fps <= 30 ? '28' : '33';
  return [`avc1.6400${level}`, `avc1.4D00${level}`, `avc1.4200${level}`].map(codec => ({
    codec, width, height, bitrate, framerate: fps, avc: { format: 'avc' }, latencyMode: 'quality',
  }));
}
export const audioConfig = () => ({codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:1,bitrate:128000});
