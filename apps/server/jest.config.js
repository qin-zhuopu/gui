module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  collectCoverageFrom: ['src/**/*.(t|j)s'],
  coverageDirectory: './coverage',
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@gui/dag-engine$': '<rootDir>/../../packages/dag-engine/src/index.ts',
    '^@gui/dag-engine/(.*)$': '<rootDir>/../../packages/dag-engine/src/$1',
  },
}
