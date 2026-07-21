import * as migration_20260105_010048 from './20260105_010048';
import * as migration_20260209_120426 from './20260209_120426';
import * as migration_20260619_054023 from './20260619_054023';
import * as migration_20260716_232825 from './20260716_232825';

export const migrations = [
  {
    up: migration_20260105_010048.up,
    down: migration_20260105_010048.down,
    name: '20260105_010048',
  },
  {
    up: migration_20260209_120426.up,
    down: migration_20260209_120426.down,
    name: '20260209_120426',
  },
  {
    up: migration_20260619_054023.up,
    down: migration_20260619_054023.down,
    name: '20260619_054023',
  },
  {
    up: migration_20260716_232825.up,
    down: migration_20260716_232825.down,
    name: '20260716_232825'
  },
];
