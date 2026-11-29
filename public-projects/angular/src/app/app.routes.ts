import { Component } from '@angular/core';
import { Routes } from '@angular/router';

@Component({
  template: '<h1>Angular static site</h1><p>This page is prerendered at build time.</p>',
})
class HomePage {}

@Component({
  template: '<h1>Angular getting started</h1><p>This guide has its own prerendered HTML.</p>',
})
class GettingStartedPage {}

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'guide/getting-started', component: GettingStartedPage },
];
