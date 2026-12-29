/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest/presets/default-esm',
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  testMatch: ['<rootDir>/tests/unit/**/*.spec.ts'],
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
    '^@gym-erp/contracts$': '<rootDir>/packages/contracts/src/index.ts',
    '^@gym-erp/config$': '<rootDir>/packages/config/src/index.ts',
    '^@gym-erp/validation$': '<rootDir>/packages/validation/src/index.ts',
    '^@gym-erp/database$': '<rootDir>/packages/database/src/index.ts',
    '^@gym-erp/server/platform$': '<rootDir>/packages/server/src/platform.ts',
    '^@gym-erp/server/gym$': '<rootDir>/packages/server/src/gym.ts',
    '^@gym-erp/server/worker$': '<rootDir>/packages/server/src/worker.ts',
    '^@gym-erp/testing$': '<rootDir>/packages/testing/src/index.ts'
  },
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        useESM: true,
        tsconfig: {
          target: 'ES2023',
          lib: ['ES2023'],
          module: 'ESNext',
          moduleResolution: 'Bundler',
          baseUrl: '.',
          paths: {
            '@gym-erp/contracts': ['packages/contracts/src/index.ts'],
            '@gym-erp/config': ['packages/config/src/index.ts'],
            '@gym-erp/validation': ['packages/validation/src/index.ts'],
            '@gym-erp/database': ['packages/database/src/index.ts'],
            '@gym-erp/server/platform': ['packages/server/src/platform.ts'],
            '@gym-erp/server/gym': ['packages/server/src/gym.ts'],
            '@gym-erp/server/worker': ['packages/server/src/worker.ts'],
            '@gym-erp/testing': ['packages/testing/src/index.ts']
          },
          esModuleInterop: true,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          strict: true,
          skipLibCheck: true
        }
      }
    ]
  }
};
