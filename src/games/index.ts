import { registerAdapter } from '../engine/registry';
import { blackBoyGo } from './black-boy-go/adapter';
import { shinCaoRunners } from './shin-cao-runners/adapter';

// To add a game: create src/games/<game>/adapter.ts, then add ONE import and ONE line here.
export function registerAllGames(): void {
  registerAdapter(blackBoyGo);
  registerAdapter(shinCaoRunners);
}
