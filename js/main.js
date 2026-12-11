import { h, render } from './core/reactive.js';
import App from './ui/App.js';

const root = document.getElementById('root');
if (root) {
  render(h(App, null), root);
}
