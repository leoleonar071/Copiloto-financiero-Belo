// https://docs.expo.dev/guides/using-eslint/
module.exports = {
  extends: "expo",
  ignorePatterns: ["/dist/*", "/backend/*"],
  settings: {
    "import/resolver": {
      typescript: {
        alwaysTryTypes: true,
        project: "./tsconfig.json",
      },
    },
  },
  rules: {
    "import/no-unresolved": ["error", { ignore: ["^@/"] }],
    // eslint-plugin-react-hooks v7 (shipped with eslint-config-expo 58) added the React
    // Compiler rules below. They flag pre-existing patterns in this codebase that predate
    // the SDK 58 upgrade, so they are reported as warnings until addressed in a dedicated
    // refactor rather than blocking `npm run lint`.
    "react-hooks/refs": "warn",
    "react-hooks/set-state-in-effect": "warn",
    "react-hooks/immutability": "warn",
  },
};
