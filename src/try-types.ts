// Item 2: open this file in VS Code, put the cursor inside the options object
// below and press Ctrl+Space (⌃Space on macOS). The editor lists fromUrl's
// options with their descriptions, read from the package's own type
// definitions. Nothing here runs.
import { COPCTilesetProvider } from 'copc-tileset-provider';

export async function tryTypes(): Promise<void> {
  await COPCTilesetProvider.fromUrl('https://s3.amazonaws.com/hobu-lidar/autzen-classified.copc.laz', {});
}
