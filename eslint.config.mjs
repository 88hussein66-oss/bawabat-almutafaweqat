import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'dev-dist/**/*',
      'node_modules/**/*',
      'android-studio/**/*',
      'android/**/*',
      'ios/**/*',
      'flutterflow/**/*',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
