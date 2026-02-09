import * as migration_20260105_010048 from './20260105_010048';
import * as migration_20260209_120426 from './20260209_120426';

export const migrations = [
  {
    up: migration_20260105_010048.up,
    down: migration_20260105_010048.down,
    name: '20260105_010048',
  },
  {
    up: migration_20260209_120426.up,
    down: migration_20260209_120426.down,
    name: '20260209_120426'
  },
];
