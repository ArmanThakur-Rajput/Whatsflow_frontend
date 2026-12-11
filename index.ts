import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import App from './App';
import CallPopupRoot from './src/callpopup/CallPopupRoot';

registerRootComponent(App);

// Incoming-call popup (Android). Rendered by the native CallPopupActivity.
AppRegistry.registerComponent('CallPopup', () => CallPopupRoot);
