import { registerRootComponent } from 'expo';
import React from 'react';
import { App } from './src/App.js';
import { ErrorBoundary } from './src/ErrorBoundary.js';

function Root(): React.ReactElement {
  return React.createElement(ErrorBoundary, null, React.createElement(App));
}

registerRootComponent(Root);
